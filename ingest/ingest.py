"""Split saved UW pages into pieces, embed them with Gemini, and store them in Supabase.

Run from the ingest folder (with .venv on):  python3 ingest.py
Needs a file ingest/.env with SUPABASE_URL, SUPABASE_SECRET_KEY and GEMINI_API_KEY.
"""
import json
import math
import os
import re
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types
from supabase import create_client

HERE = Path(__file__).parent
CLEAN_DIR = HERE / "data" / "clean"

CHUNK_WORDS = 400      # about one long paragraph or short section per piece
OVERLAP_WORDS = 50     # repeat a little so sentences cut at a border aren't lost
EMBED_MODEL = "gemini-embedding-001"
EMBED_DIMS = 1536      # must match vector(1536) in the chunks table
BATCH = 10             # pieces sent to Gemini at once (small, to stay under free limits)

COURSE_RE = re.compile(r"\b(?:COMP SCI|CS)(?:/[A-Z& ]+?)?\s*(\d{3})\b")


def split_sections(text: str) -> list[str]:
    """Split a page at the '## ' heading marks scrape.py added."""
    parts = re.split(r"\n(?=## )", text)
    return [p.strip() for p in parts if p.strip()]


def split_words(section: str) -> list[str]:
    """Cut a long section into ~400-word pieces with 50 words of overlap."""
    words = section.split()
    if len(words) <= CHUNK_WORDS:
        return [section]
    pieces, start = [], 0
    while start < len(words):
        pieces.append(" ".join(words[start:start + CHUNK_WORDS]))
        if start + CHUNK_WORDS >= len(words):
            break
        start += CHUNK_WORDS - OVERLAP_WORDS
    return pieces


def make_chunks(text: str) -> list[str]:
    """Group small sections together and split big ones, so pieces are a useful size."""
    chunks, buffer = [], ""
    for section in split_sections(text):
        words = len(section.split())
        if words > CHUNK_WORDS:
            # Long section: save what we have, then split it and repeat its heading
            # on every piece so each one still says what it's about.
            if buffer:
                chunks.append(buffer)
                buffer = ""
            first_line = section.splitlines()[0]
            heading = first_line if first_line.startswith("## ") else ""
            pieces = split_words(section)
            chunks.append(pieces[0])
            chunks.extend(f"{heading}\n{p}" if heading else p for p in pieces[1:])
        elif len(buffer.split()) + words <= CHUNK_WORDS:
            buffer = (buffer + "\n\n" + section).strip()   # small section: keep grouping
        else:
            chunks.append(buffer)
            buffer = section
    if buffer:
        chunks.append(buffer)
    return chunks

# A course title line on the Guide, like "COMP SCI 400 — PROGRAMMING III"
# or "COMP SCI/MATH 240 — INTRODUCTION TO DISCRETE MATHEMATICS".
COURSE_TITLE_RE = re.compile(r"^[A-Z][A-Z &]*(?:/[A-Z &]+)*\s\d{3}\s*[—–-]\s*\S", re.M)


def split_courses(text: str) -> list[str]:
    """On a Guide course-list page, make one piece per course.

    Returns [] if the page doesn't look like a course list, so the caller
    can fall back to normal chunking.
    """
    starts = [m.start() for m in COURSE_TITLE_RE.finditer(text)]
    if len(starts) < 20:
        return []
    pieces = []
    for a, b in zip(starts, starts[1:] + [len(text)]):
        course = text[a:b].strip()
        pieces.extend(split_words(course))  # a very long course entry still gets split
    return pieces

def course_code(text: str):
    """Find the first CS course number in a piece, like 'CS 400', or None."""
    m = COURSE_RE.search(text)
    return f"CS {m.group(1)}" if m else None


def normalize(vec: list[float]) -> list[float]:
    """Make the vector length 1. Suggested when asking Gemini for fewer than 3072 numbers."""
    n = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / n for x in vec]


def embed(client, texts: list[str], title: str) -> list[list[float]]:
    """Turn pieces of text into lists of numbers. Retries if we hit the free rate limit."""
    for attempt in range(5):
        try:
            result = client.models.embed_content(
                model=EMBED_MODEL,
                contents=texts,
                config=types.EmbedContentConfig(
                    task_type="RETRIEVAL_DOCUMENT",
                    output_dimensionality=EMBED_DIMS,
                    title=title or None,
                ),
            )
            return [normalize(e.values) for e in result.embeddings]
        except Exception as e:
            wait = 60
            print(f"   Gemini error ({e}). Waiting {wait}s and retrying...")
            time.sleep(wait)
    raise RuntimeError("Gemini kept failing. Check your GEMINI_API_KEY and try again later.")


def main() -> None:
    load_dotenv(HERE / ".env")
    for name in ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "GEMINI_API_KEY"]:
        if not os.getenv(name):
            raise SystemExit(f"Missing {name} in ingest/.env")

    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    gemini = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    files = sorted(CLEAN_DIR.glob("*.json"))
    if not files:
        raise SystemExit("No pages in data/clean. Run scrape.py first.")

    total = 0
    for f in files:
        page = json.loads(f.read_text())
        url, title = page["url"], page.get("title", "")
        chunks = []
        if "guide.wisc.edu/courses/" in url:
            chunks = split_courses(page["text"])  # one piece per course
            if not chunks:
                print("   (couldn't find course titles, using normal splitting)")
        if not chunks:
            chunks = make_chunks(page["text"])
        print(f"{f.name}: {len(chunks)} pieces")

        # Remove this page's old pieces first, so running the script twice doesn't make copies.
        db.table("chunks").delete().eq("source_url", url).execute()

        for i in range(0, len(chunks), BATCH):
            batch = chunks[i:i + BATCH]
            vectors = embed(gemini, batch, title)
            rows = [{
                "content": text,
                "source_url": url,
                "source_type": "official",
                "course_code": course_code(text),
                "embedding": vec,
            } for text, vec in zip(batch, vectors)]
            db.table("chunks").insert(rows).execute()
            total += len(rows)
            time.sleep(15)  # be gentle with the free tier

    print(f"\nDone. Stored {total} pieces from {len(files)} pages in the chunks table.")


if __name__ == "__main__":
    main()
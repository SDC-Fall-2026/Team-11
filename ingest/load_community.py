"""Load ingest/data/community.csv into the chunks table as 'community' rows.
Safe to rerun: it deletes old community rows first."""
import csv
import math
import os

from dotenv import load_dotenv
from google import genai
from google.genai import types
from supabase import create_client

HERE = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(HERE, ".env"))

sb = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
gem = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

CSV_PATH = os.path.join(HERE, "data", "community.csv")
SKIP_SITES = ("ratemyprofessors.com",)  # generic search page, not a real source


def clean(value):
    value = (value or "").strip()
    return "" if value.lower() in ("", "unknown") else value


def build_row(row):
    code = row["course_code"].strip()
    urls = [u.strip() for u in row["source_urls"].split("|") if u.strip()]
    urls = [u for u in urls if not any(s in u for s in SKIP_SITES)]

    lines = [
        f"Student reviews of {code} (Reddit, Madgrades, student course blogs). "
        "These are opinions from past students, not official rules."
    ]
    if clean(row["wish_knew"]):
        lines.append(f"What students wish they knew: {clean(row['wish_knew'])}")
    if clean(row["difficulty"]):
        lines.append(f"How hard students say it is: {clean(row['difficulty'])}")
    if clean(row["hours_per_week"]):
        lines.append(f"Hours per week students report: {clean(row['hours_per_week'])}")
    if clean(row["tips"]):
        lines.append(f"Tips: {clean(row['tips'])}")
    if clean(row["grade_info"]):
        lines.append(f"Grades: {clean(row['grade_info'])}")
    if clean(row["source_dates"]):
        lines.append(f"Reviews from: {clean(row['source_dates'])}")
    if urls:
        lines.append("Sources: " + ", ".join(urls))

    return {
        "content": "\n".join(lines),
        "source_url": urls[0] if urls else "",
        "source_type": "community",
        "course_code": code,
    }


def embed(texts):
    result = gem.models.embed_content(
        model="gemini-embedding-001",
        contents=texts,
        config=types.EmbedContentConfig(
            task_type="RETRIEVAL_DOCUMENT", output_dimensionality=1536
        ),
    )
    vectors = []
    for e in result.embeddings:
        length = math.sqrt(sum(x * x for x in e.values))
        vectors.append([x / length for x in e.values])
    return vectors


def main():
    with open(CSV_PATH, newline="", encoding="utf-8") as f:
        rows = [build_row(r) for r in csv.DictReader(f) if r.get("course_code")]
    print(f"Read {len(rows)} courses from the CSV.")

    vectors = embed([r["content"] for r in rows])
    for r, v in zip(rows, vectors):
        r["embedding"] = v

    sb.table("chunks").delete().eq("source_type", "community").execute()
    sb.table("chunks").insert(rows).execute()
    print(f"Saved {len(rows)} community chunks.")


if __name__ == "__main__":
    main()
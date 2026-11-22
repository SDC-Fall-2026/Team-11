"""Ask a question and print the 5 stored pieces that match it best.

Run from the ingest folder (with .venv on):
    python3 test_search.py "What do I need before CS 400?"
"""
import math
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types
from supabase import create_client

HERE = Path(__file__).parent


def embed_question(client, question: str) -> list[float]:
    """Turn the question into 1536 numbers, the same way the pages were embedded."""
    result = client.models.embed_content(
        model="gemini-embedding-001",
        contents=question,
        config=types.EmbedContentConfig(
            task_type="RETRIEVAL_QUERY",   # a question, not a document
            output_dimensionality=1536,
        ),
    )
    vec = result.embeddings[0].values
    n = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / n for x in vec]


def main() -> None:
    load_dotenv(HERE / ".env")
    question = " ".join(sys.argv[1:]) or "What do I need before CS 400?"

    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    gemini = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    vec = embed_question(gemini, question)
    rows = db.rpc("match_chunks", {"query_embedding": vec, "match_count": 5}).execute().data

    print(f"\nQuestion: {question}\n")
    for i, r in enumerate(rows, 1):
        preview = " ".join(r["content"].split())[:300]
        print(f"#{i}  similarity {r['similarity']:.3f}  {r['course_code'] or ''}  {r['source_url']}")
        print(f"    {preview}...\n")


if __name__ == "__main__":
    main()
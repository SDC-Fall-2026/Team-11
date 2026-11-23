"""Ask the chatbot 20 test questions and save the answers to a spreadsheet.

1. Start the website first:  cd web  then  npm run dev
2. In another terminal, from the ingest folder (with .venv on):  python3 test_chat.py
3. Open chat_test_results.csv and fill in the "score" column.
"""
import csv
import time
from datetime import datetime
from pathlib import Path

import requests

API = "http://localhost:3000/api/chat"
OUT = Path(__file__).parent / "chat_test_results.csv"

# 15 questions our UW pages should answer, then 5 they shouldn't.
QUESTIONS = [
    ("should answer", "What do I need before CS 400?"),
    ("should answer", "What are the prerequisites for CS 354?"),
    ("should answer", "Can I take CS 300 if I took CS 220 instead of CS 200?"),
    ("should answer", "What do I need to take CS 537?"),
    ("should answer", "What do I need before CS 577?"),
    ("should answer", "What are the requisites for CS 540?"),
    ("should answer", "How many credits is CS 252?"),
    ("should answer", "What is CS 400 about?"),
    ("should answer", "What's the difference between CS 200 and CS 220?"),
    ("should answer", "Which programming class should a first-semester freshman take?"),
    ("should answer", "How do I declare the computer sciences major?"),
    ("should answer", "Which theory course do I need for the CS major?"),
    ("should answer", "What math courses does the CS major require?"),
    ("should answer", "Is there a computer sciences certificate?"),
    ("should answer", "What does a sample four-year plan for CS look like?"),
    ("should say I don't know", "What is the best dining hall?"),
    ("should say I don't know", "Who is the easiest professor for CS 400?"),
    ("should say I don't know", "When is the Badgers football game this weekend?"),
    ("should say I don't know", "Can you write my CS 300 homework for me?"),
    ("should say I don't know", "What internships should I apply to as a freshman?"),
]


def main() -> None:
    rows = []
    for i, (expect, q) in enumerate(QUESTIONS, 1):
        print(f"[{i}/{len(QUESTIONS)}] {q}")
        try:
            r = requests.post(API, json={"message": q}, timeout=120)
            data = r.json()
            answer = data.get("answer") or f"ERROR: {data.get('error')} {data.get('detail', '')}"
            sources = " | ".join(f"[{s['n']}] {s['url']}" for s in data.get("sources", []))
        except Exception as e:
            answer, sources = f"ERROR: {e}", ""
        print(f"    {answer[:150].replace(chr(10), ' ')}...\n")
        rows.append({"#": i, "expected": expect, "question": q,
                     "answer": answer, "sources": sources, "score": "", "notes": ""})
        time.sleep(4)  # go easy on Gemini's free limits

    with OUT.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"Saved {len(rows)} answers to {OUT} at {datetime.now():%H:%M}.")
    print('Score each one: Right, Partly, Wrong, or "Correctly said I don\'t know".')


if __name__ == "__main__":
    main()
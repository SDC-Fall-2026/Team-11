"""Print the official requisites for our 15 v1 courses from the saved Guide page."""
import json
import re
from pathlib import Path

PAGE = Path(__file__).parent / "data" / "clean" / "guide-wisc-edu-courses-comp_sci.json"
COURSES = ["200", "220", "240", "252", "300", "320", "354", "400",
           "407", "506", "532", "537", "540", "564", "577"]

text = json.loads(PAGE.read_text())["text"]
text = text.replace("\u200b", "")  # remove invisible zero-width spaces
for num in COURSES:
    # find this course's title line, then the "Requisites:" text after it
    m = re.search(rf"^[A-Z &/]*COMP SCI[A-Z &/]* {num}\s*—(.*?)(?=^[A-Z][A-Z &/]* \d{{3}}\s*—|\Z)",
                  text, re.M | re.S)
    if not m:
        print(f"CS {num}: not found on the page\n")
        continue
    block = " ".join(m.group(1).split())
    req = re.search(r"Requisites:\s*(.*?)(?:Course Designation:|Repeatable for Credit:|Last Taught:|$)", block)
    print(f"CS {num}: {req.group(1).strip() if req else 'no requisites listed'}\n")
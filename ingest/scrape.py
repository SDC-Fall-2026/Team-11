"""Download official UW CS pages and save just the readable text.

Run from the ingest folder:  python3 scrape.py
Reads links from urls.txt and saves one file per page in data/clean/.
"""
import json
import re
import time
from datetime import date
from pathlib import Path

import requests
from bs4 import BeautifulSoup

HERE = Path(__file__).parent
URLS_FILE = HERE / "urls.txt"
OUT_DIR = HERE / "data" / "clean"

# Tell the website who is asking. Polite scrapers identify themselves.
HEADERS = {"User-Agent": "PeerConnect student project (UW-Madison SDC Team 11)"}
DELAY_SECONDS = 1.5  # wait between pages so we don't hammer UW's servers

# Parts of a page that are menus, ads or code, not content.
JUNK_TAGS = ["script", "style", "noscript", "nav", "header", "footer",
             "form", "svg", "iframe"]
# Where the main content usually lives on guide.wisc.edu and cs.wisc.edu.
MAIN_SELECTORS = "main, #textcontainer, .page_content, #content, article"


def slug_for(url: str) -> str:
    """Turn a link into a safe file name, like guide-wisc-edu-courses-comp_sci."""
    name = re.sub(r"^https?://(www\.)?", "", url).strip("/")
    return re.sub(r"[^A-Za-z0-9_]+", "-", name)[:120]


def clean_text(html: str) -> tuple[str, str]:
    """Return (page title, readable text) from raw HTML."""
    soup = BeautifulSoup(html, "html.parser")
    title = soup.title.get_text(strip=True) if soup.title else ""

    for tag in soup(JUNK_TAGS):
        tag.decompose()

    main = soup.select_one(MAIN_SELECTORS) or soup.body or soup

    # Mark headings with "## " so later we can split pages at section breaks.
    for h in main.find_all(["h1", "h2", "h3", "h4"]):
        h.insert_before("\n## ")

    text = main.get_text("\n", strip=True)
    text = text.replace("\xa0", " ")  # non-breaking spaces -> normal spaces
    text = text.replace("\u200b", "")  # remove invisible zero-width spaces
    text = re.sub(r"(^|\n)##\n", r"\1## ", text)  # join "##" with its heading
    text = re.sub(r"\n{3,}", "\n\n", text)      # squash big gaps
    return title, text.strip()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    urls = [u.strip() for u in URLS_FILE.read_text().splitlines()
            if u.strip() and not u.startswith("#")]
    print(f"Fetching {len(urls)} pages...\n")

    saved, failed = 0, []
    for i, url in enumerate(urls, 1):
        try:
            resp = requests.get(url, headers=HEADERS, timeout=20)
            resp.raise_for_status()
            title, text = clean_text(resp.text)
            record = {"url": url, "title": title, "text": text,
                      "fetched_at": date.today().isoformat()}
            out = OUT_DIR / f"{slug_for(url)}.json"
            out.write_text(json.dumps(record, indent=2, ensure_ascii=False))
            words = len(text.split())
            flag = "  <-- very short, check this one" if words < 150 else ""
            print(f"[{i}/{len(urls)}] saved {words:>6} words  {url}{flag}")
            saved += 1
        except Exception as e:  # keep going if one page fails
            print(f"[{i}/{len(urls)}] FAILED  {url}  ({e})")
            failed.append(url)
        time.sleep(DELAY_SECONDS)

    print(f"\nDone. Saved {saved}, failed {len(failed)}. Files are in {OUT_DIR}")


if __name__ == "__main__":
    main()
"""Grabs today's YouVersion verse of the day and writes it to votd.txt for Nightbot.

Same API calls as the DailyVerse app (VerseRepo.kt):
  /v1/verse_of_the_days/{day}  ->  passage id like "ISA.12.2"
  /v1/bibles/{id}/passages/{usfm}?format=text  ->  the verse text
"""

import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

BASE = "https://api.youversion.com/v1"
KEY = os.environ.get("YVP_APP_KEY", "").strip()
BIBLE_ID = int(os.environ.get("BIBLE_ID", "111"))  # 111 = NIV, same default as the app
LABEL = os.environ.get("BIBLE_LABEL", "NIV")  # shown after every verse, NIV asks for this
TZ = ZoneInfo(os.environ.get("VOTD_TZ", "America/Vancouver"))
MAX_LEN = 395  # Nightbot's plain urlfetch wants under 400 characters


def get_json(url):
    req = urllib.request.Request(url, headers={
        "X-YVP-App-Key": KEY,
        "Accept": "application/json",
        "User-Agent": "DailyVerseNightbot/1.0",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def clean(content):
    s = re.sub(r"<[^>]+>", " ", content)
    s = html.unescape(s).replace(" ", " ")
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^\d{1,3}\s+", "", s)
    # inline verse numbers in multi-verse passages
    s = re.sub(r"(?<=[.;:,!?”\"'])\s*\d{1,3}\s+(?=[A-Z“\"'])", " ", s)
    return s.strip()


def main():
    if not KEY:
        sys.exit("YVP_APP_KEY secret is missing")

    day = datetime.now(TZ).timetuple().tm_yday
    usfm = get_json(f"{BASE}/verse_of_the_days/{day}")["passage_id"]
    ref_id = urllib.parse.quote(usfm, safe="")
    passage = get_json(f"{BASE}/bibles/{BIBLE_ID}/passages/{ref_id}?format=text")

    text = clean(passage.get("content", ""))
    # NIV opens/closes spoken words with their own quote marks, which would double up
    text = text.strip("\"“” ").replace("“", "'").replace("”", "'")
    if not text:
        sys.exit(f"Empty passage text for {usfm}")
    reference = (passage.get("reference") or usfm).strip()

    line = f'{reference} - "{text}" ({LABEL})'
    if len(line) > MAX_LEN:
        room = MAX_LEN - len(f'{reference} - "..." ({LABEL})')
        line = f'{reference} - "{text[:room].rstrip()}..." ({LABEL})'

    with open("votd.txt", "w", encoding="utf-8") as f:
        f.write(line)
    print(line)


if __name__ == "__main__":
    main()

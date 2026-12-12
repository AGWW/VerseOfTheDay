# VerseOfTheDay

Keeps `votd.txt` updated with today's YouVersion verse of the day so Nightbot can post it with `!verse`.

A GitHub Action runs every night just after midnight Vancouver time, grabs the verse the same way the DailyVerse app does, and commits it here.

Nightbot command

```
!commands edit !verse $(urlfetch https://raw.githubusercontent.com/AGWW/VerseOfTheDay/main/votd.txt)
```

Needs a repo secret called `YVP_APP_KEY` with the YouVersion Platform app key. Bible version is NIV (id 111) unless you set a `BIBLE_ID` env var in the workflow.

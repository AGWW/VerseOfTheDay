# VerseOfTheDay

Bible verse commands for Nightbot on Twitch.

## Why I made this

I mod for a few Christian channels on Twitch and I wanted chat to be able to pull up a verse whenever they like. Sometimes that's today's verse, sometimes just a random one to start a conversation.

The catch was the translation. Most people in these chats read the NIV, and the NIV is copyrighted, so a lot of the free Bible APIs out there don't have it. They mostly stick to public domain versions like the KJV. YouVersion's Platform API is one of the official ways Biblica lets developers use the NIV, so I built this on top of that. Every verse comes straight from their API with my own app key. Nothing is scraped or copied from anywhere else.

There are two commands.

- `!dailyverse` posts YouVersion's verse of the day
- `!verse` posts a random New Testament verse in NIV

## How it works

Every night just after midnight Vancouver time, a GitHub Action runs `scripts/fetch_votd.py`. It asks the YouVersion Platform API for today's verse, cleans up the text and saves it to `votd.txt`. Nightbot replies have to stay under 400 characters, so longer passages get cut off with "..." at the end. Every verse ends with "(NIV)" since that's what the NIV asks for when it gets quoted like this. There's a second run a few hours later in case the first one gets skipped.

The commands themselves go through a Cloudflare Worker in `worker/worker.js`.

`/daily` just serves whatever's in `votd.txt`. The main route is a bit more fun. YouVersion hand picks a verse for every day of the year, and those all make sense on their own, so the Worker grabs a random day's pick and keeps it only if it's from the New Testament. If YouVersion can't be reached it falls back to a totally random NT verse. That's why the verse counts for every chapter are sitting in there.

It only answers Nightbot calls from the channel I allow. Anyone opening the link in a browser gets a blank page.

## Setting it up

1. Get a YouVersion Platform app key from https://platform.youversion.com
2. Add it to this repo as a secret called `YVP_APP_KEY` so the nightly Action can use it
3. Make a Cloudflare Worker from `worker/worker.js`. Give it `YVP_APP_KEY` as a secret and `ALLOWED_CHANNEL` as a text variable with your Twitch channel name
4. Point the Nightbot commands at your Worker

```
!commands add !verse $(urlfetch https://YOUR-WORKER.workers.dev/)
!commands add !dailyverse $(urlfetch https://YOUR-WORKER.workers.dev/daily)
```

Both use NIV (id 111). For the daily one you can set a `BIBLE_ID` env var in the workflow. For `!verse`, change `BIBLE_ID` near the top of the Worker.

It uses the same YouVersion calls as my [DailyVerse](https://github.com/AGWW/DailyVerse) Android app.

## Copyright

Scripture quotations taken from The Holy Bible, New International Version® NIV®. Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.™ Used by permission. All rights reserved worldwide.

// Cloudflare Worker for Nightbot's !verse
// Picks a random New Testament verse from YouVersion's verse of the day picks and gets the NIV text.
// Settings > Variables and Secrets needs
//   YVP_APP_KEY      (Secret)  your YouVersion Platform app key
//   ALLOWED_CHANNEL  (Text)    Twitch channel name(s) Nightbot is allowed to call from, comma separated
//
//   /       random NIV New Testament verse from YouVersion's daily picks  (!verse)
//   /daily  today's YouVersion verse        (!dailyverse)

const BIBLE_ID = 111; // NIV
const LABEL = "NIV"; // shown after every verse, NIV asks for this
const DAILY_URL = "https://raw.githubusercontent.com/AGWW/VerseOfTheDay/main/votd.txt";
const NT = [["MAT",[25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20]],["MRK",[45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20]],["LUK",[80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53]],["JHN",[51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25]],["ACT",[26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31]],["ROM",[32,29,31,25,21,23,25,39,33,21,36,21,14,23,33,27]],["1CO",[31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24]],["2CO",[24,17,18,18,21,18,16,24,15,18,33,21,14]],["GAL",[24,21,29,31,26,18]],["EPH",[23,22,21,32,33,24]],["PHP",[30,30,21,23]],["COL",[29,23,25,18]],["1TH",[10,20,13,18,28]],["2TH",[12,17,18]],["1TI",[20,15,16,16,25,21]],["2TI",[18,26,17,22]],["TIT",[16,15,15]],["PHM",[25]],["HEB",[14,18,19,16,14,20,28,13,28,39,40,29,25]],["JAS",[27,26,18,17,20]],["1PE",[25,25,22,19,14]],["2PE",[21,22,18]],["1JN",[10,29,24,21,21]],["2JN",[13]],["3JN",[14]],["JUD",[25]],["REV",[20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21]]]; // [book, [verses per chapter]]

// flatten so every verse has the same chance of being picked
const TOTAL = NT.reduce((n, [, ch]) => n + ch.reduce((a, b) => a + b, 0), 0);

function randomRef() {
  let i = Math.floor(Math.random() * TOTAL);
  for (const [book, chapters] of NT) {
    for (let c = 0; c < chapters.length; c++) {
      if (i < chapters[c]) return `${book}.${c + 1}.${i + 1}`;
      i -= chapters[c];
    }
  }
  return "JHN.3.16";
}

// YouVersion hand-picks a verse for every day of the year. Those all make sense on their own,
// so !verse picks a random day and uses that day's verse, keeping only New Testament ones.
const NT_BOOKS = new Set(NT.map(([b]) => b));
const votdCache = new Map(); // day -> passage id, kept while the Worker stays warm

async function randomVotdRef(key) {
  for (let tries = 0; tries < 8; tries++) {
    const day = 1 + Math.floor(Math.random() * 365);
    let usfm = votdCache.get(day);
    if (!usfm) {
      const r = await fetch(`https://api.youversion.com/v1/verse_of_the_days/${day}`, {
        headers: { "X-YVP-App-Key": key, Accept: "application/json" },
      });
      if (!r.ok) continue;
      usfm = (await r.json()).passage_id;
      if (!usfm) continue;
      votdCache.set(day, usfm);
    }
    if (NT_BOOKS.has(usfm.split(".")[0])) return usfm;
  }
  return randomRef(); // fallback if YouVersion's list can't be reached
}

function clean(s) {
  s = s.replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/ /g, " ").replace(/\s+/g, " ").trim()
    .replace(/^\d{1,3}\s+/, "");
  // NIV wraps spoken words in their own quote marks, which would double up with ours
  s = s.replace(/^["“”\s]+|["“”\s]+$/g, "").replace(/[“”]/g, "'");
  return s.trim();
}

async function getVerse(key, usfm) {
  const r = await fetch(
    `https://api.youversion.com/v1/bibles/${BIBLE_ID}/passages/${encodeURIComponent(usfm)}?format=text`,
    { headers: { "X-YVP-App-Key": key, Accept: "application/json" } }
  );
  if (!r.ok) return null;
  const j = await r.json();
  const text = clean(j.content || "");
  return text ? { text, reference: (j.reference || usfm).trim() } : null;
}

export default {
  async fetch(request, env) {
    const reply = (msg) =>
      new Response(msg, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

    // Only answer Nightbot in the allowed channel. Anyone opening the link in a browser gets a blank page.
    const allowed = (env.ALLOWED_CHANNEL || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
    const channel = new URLSearchParams(request.headers.get("Nightbot-Channel") || "").get("name") || "";
    if (!allowed.length || !allowed.includes(channel.toLowerCase())) {
      return new Response("", { status: 404 });
    }

    // !dailyverse  ->  /daily  (today's YouVersion verse, saved nightly by the GitHub Action)
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/daily") {
      const r = await fetch(DAILY_URL, { cf: { cacheTtl: 300 } });
      return reply(r.ok ? (await r.text()).trim() : "Couldn't grab today's verse right now, try again in a bit.");
    }

    if (!env.YVP_APP_KEY) return reply("Verse setup is missing its YouVersion key.");

    // NIV leaves out a few verses (like Matthew 18:11), so try again if one comes back empty
    for (let tries = 0; tries < 4; tries++) {
      const v = await getVerse(env.YVP_APP_KEY, await randomVotdRef(env.YVP_APP_KEY));
      if (!v) continue;
      let line = `${v.reference} - "${v.text}" (${LABEL})`;
      if (line.length > 395) {
        const room = 395 - `${v.reference} - "..." (${LABEL})`.length;
        line = `${v.reference} - "${v.text.slice(0, room).trimEnd()}..." (${LABEL})`;
      }
      return reply(line);
    }
    return reply("Couldn't grab a verse right now, try again in a bit.");
  },
};

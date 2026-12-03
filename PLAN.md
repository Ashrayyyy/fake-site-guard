# Fake Site Guard: Project Plan (Version 2)

> **Source of truth (from Dec 3, 2026):** Ashray's planning note "Fake Site Guard - Project Idea" (Obsidian). This file is built from it. The Notion page "Fake Site Guard — SLAY HACKS 2026 Plan" is updated alongside so both of us stay in the loop. **Teammate:** if this file and Notion disagree, this file wins; tell Ashray so Notion gets fixed.
> The message format between the extension and the backend lives in [`API.md`](API.md).
> Last updated: Dec 3, 2026 (Notion in sync).

## What we're building

A Chrome extension, built **Singapore-first**, that warns people **before** they give their password, NRIC or card details to a fake bank or government website. It uses AI to read the page (its text and, if the user allows it, a screenshot) and catch brand-new scam sites that blocklists don't know about yet.

- **Pitch (current, Dec 3):** *Chrome's AI scam check is for users who opt in and share more browsing data. Ours checks locally first, explains every warning in your language, and we measured what the AI adds.*
- **Old pitch (replaced Dec 3):** ~~*Blocklists catch yesterday's scams. We catch today's.*~~ The Critical Review recommends rewording this, because it now sounds like Chrome's own pitch.
- **Old video one-liner (replaced Dec 3):** ~~*Chrome tells you the connection is encrypted. We tell you whether the website is who it says it is.*~~

### The core idea: "claims vs reality"

Instead of asking "is this site on a bad list?", we ask:

> **Who does this page claim to be, and is this actually their website?**

Example: the page says *"Bank of Example, log in to your account"* and has a password box, but the address is `bankofexample-secure-login.com`, registered 2 days ago. The real Bank of Example is `bankofexample.com`. **Warning.**

### How Chrome's own protection compares

| Chrome feature | What it does | Gap |
|---|---|---|
| "Not secure" label | Connection isn't encrypted (HTTP) | Says nothing about who the site is. Most scams use HTTPS |
| Safe Browsing ("Deceptive site ahead") | Checks a list of known scam sites | Brand-new sites slip through |
| Lookalike URL warnings | Flags lookalikes of some popular sites | Only some sites |
| AI scam detection (since late Oct 2026, server-side Gemini) | Looks at the brand a page claims to be, the page's intent and a scam-likelihood score. Also has a lower-level "suspicious site" warning below the red full-page one | Only for **Enhanced Protection** users (opt-in, sends Chrome more browsing data). Not confirmed whether it covers fake bank or Singpass login pages |
| **Fake Site Guard** | Checks the trusted list **inside the extension first** (nothing is sent for trusted pages). **Explains every warning** in the user's language. AI reports, plain code decides. **We measured what the AI adds** (`rules_only` vs `full`) | Singapore only |

Chrome now does its own "claims vs reality" check with AI, so we never say we're the only ones doing it.

### Related work (be honest about it)

- **Chrome's Gemini scam detection** (row above): same "who does this page claim to be?" idea, for Enhanced Protection users.
- **sg-phishguard** (GitHub): a Singapore rules-only extension. Singapore brands, `*.gov.sg`, lookalikes, optional domain age, explained warnings in English, Chinese and Malay. No AI, no screenshots. So our trusted list, lookalike and domain-age half **won't earn originality points on its own**.
- **Other LLM / screenshot phishing extensions** exist: PhishGuard, PhishOff, Marlint, Phish Detector.

What is distinctive about ours:
- **The discipline:** AI reports, plain code decides. Fixed tactic list. The AI alone never reaches **danger**.
- **The measured evaluation:** `rules_only` vs `full` on the same pages.
- **Local-first privacy:** trusted pages are recognised inside the extension and nothing is sent.
- **Singapore languages, including Tamil.**

> Open question for the team (from the review): the evaluation is now our strongest differentiator, but the Dec 4 cut list shrinks it second. Consider moving it lower.

## Hackathon facts

| What | When |
|---|---|
| Build days | Dec 1–5 |
| Video, screenshots, write-up | Dec 6 |
| **Submission deadline (submit by noon)** | **Dec 7** |
| Judging | Dec 8–14 |
| Winners announced | Dec 16 |

- **Team:** Ashray (extension) + teammate (backend). Both first-time hackathon participants, so we target **Best Beginner Hack ($500)** and stay eligible for the main prizes.
- **Devpost:** https://slayy-hacks.devpost.com/

| Judging criterion | Weight | How we score well |
|---|---|---|
| Innovation & Originality | 25% | AI reports, plain code decides, and we measured what the AI adds (`rules_only` vs `full`) |
| Technical Implementation | 25% | Extension and backend working together, end to end |
| Real-World Impact | 20% | People lose money to fake bank and tax sites every day |
| AI Integration & Responsible Use | 15% | AI reads text + screenshot, spots scam tactics, explains in several languages; plain code decides; we measure rules-only vs rules + AI; privacy by design |
| UX & Presentation | 15% | A clear, friendly warning screen and a strong 2–4 minute video |

## Who does what

| | **Ashray** | **Teammate** |
|---|---|---|
| Main job | Chrome extension (`extension/`, JavaScript, Manifest V3) | Python backend (`backend/`, FastAPI) |
| Also owns | Fake test sites (`test-sites/`), settings popup, demo video, screenshots | Deployment (Render), README, Devpost write-up, evaluation script and results |
| Both | Git/GitHub, `API.md`, connecting the halves, reviewing each other's pull requests | |

## Folder layout

```
fake-site-guard/
├── PLAN.md          this file
├── API.md           the contract between extension and backend
├── README.md        public description + install/setup instructions
├── extension/       Chrome extension (Ashray)
├── backend/         FastAPI server (teammate)
└── test-sites/      made-up demo websites, run ONLY locally (Ashray)
```

## How the pieces fit together

```
  The user opens a web page in Chrome
                 │
                 ▼
┌───────────────────────────────────────────┐
│  CHROME EXTENSION (Ashray, JavaScript)    │
│  1. LOCAL check (nothing leaves the PC):  │
│     trusted address? Stop. No warning.    │
│  2. Worth checking? Password, card, NRIC  │
│     or OTP box, or bank/gov-style text    │
│  3. Opt-in only: screenshot, and only if  │
│     no input box has anything typed in    │
│  4. Send URL, title, trimmed text, form   │
│     hints and the screenshot              │
└────────────────────┬──────────────────────┘
                     │  POST /check  (JSON, see API.md)
                     ▼
┌───────────────────────────────────────────┐
│  PYTHON BACKEND (Teammate, FastAPI)       │
│  1. Official domain?            → safe    │
│  2. Lookalike check (rapidfuzz)           │
│  3. Domain age (WHOIS). Unknown is NOT    │
│     the same as new                       │
│  4. ONE Gemini call: claimed org, scam    │
│     tactics, what it asks for             │
│  5. Plain-code rules → verdict + reasons  │
│  6. Reasons in the user's language        │
└────────────────────┬──────────────────────┘
                     │  JSON answer
                     ▼
  Plain-language warning + tactics, in the user's language
  [Take me to the real site] [I understand the risk, continue anyway]
```

**Design principle: AI reports, plain code decides.** The AI only answers "who does this page claim to be?" and reports tactics from a fixed list. Readable Python rules make the decision. Scam tactics alone can raise a page to **suspicious**, never to **danger**.

## Version 2 scope (decided Dec 2)

**Build order:** the text-only check comes first, so we always have a working submission. Screenshot, scam tactics, translation and measurement are layered on top.

### Singapore-first

- Trusted list: Singpass, `*.gov.sg` (one suffix rule) and about 3–5 major Singapore banks, plus our three made-up demo organizations. It's a data file (`backend/official_sites.json`, copied to `extension/trusted_domains.json`), so adding a country later is a data change. **The extension and the backend must use the same list.**
- The **real** Singpass page is legitimate and on the trusted list. The threat is a **fake** Singpass page on a lookalike address.
- **Matching rule:** the hostname must equal a trusted domain, or end with `.` + a trusted domain. `x.gov.sg` matches; `gov.sg.evil.com` and `gov-sg-login.com` do not. Never use "does the address contain it".
- **Real domains are verified by hand** on each organization's official website. Never from memory (ours or an AI's). A wrong domain means a false alarm in the demo.
- We say plainly that overseas sites aren't covered.

### What the AI does

1. Reads page text + optional screenshot in **one** Gemini call and reports: claimed organization, scam tactics (fixed list in `API.md`), and what the page asks for (password, card, NRIC, OTP).
2. Catches scams that hide their name in an image (once the user clicks the screenshot button).
3. Catches scams with no login form (e.g. "your refund is frozen, call now").
4. Explains in several languages: English and Chinese first, Malay and Tamil if time allows. English reasons are always built by code; translations only rewrite them.
5. **Plain code still decides.**
6. **We measure it:** ~20 test pages run with `mode: "rules_only"` vs `mode: "full"`.
   - **Evaluation note:** the no-login refund page served at `example-revenue-refund.com` is a lookalike of `example-revenue.com` and names Example Revenue Authority, so the non-AI rules already give it **danger** in both `rules_only` and `full` mode. It shows **no AI difference**. The pages that show what the AI adds are the ones the rules can't catch: the image-only fake bank (with a screenshot) and the evaluation's "Example Savings Co-op" pages (an organisation **not** on our list, asking for a card number, with 2+ scam tactics: `rules_only` → safe, `full` → suspicious). In the video, don't present the refund page as "the AI caught this".

### Verdict rules (backend, Step 10)

Order matters: the official-domain rule runs first and ends the check.

| Situation | Verdict |
|---|---|
| Address is an official domain from our list | **safe** (stop here) |
| Page claims to be organization X (text or screenshot) with confidence ≥ 0.7, and the address is not X's official domain | **danger** |
| Address is a lookalike of an official domain | **danger** |
| Domain < 30 days old **and** the page asks for password, card, NRIC or OTP | **suspicious** |
| Domain age unknown | no change on its own (many `.sg` domains hide the date) |
| Not official and AI found **2+ scam tactics** (no login form needed) | **suspicious** (never danger) |
| (stretch) Not official and visual comparison says it imitates the reference | at least **suspicious** (never danger alone) |
| None of the above | **safe** |

### Screenshot rules (must-haves)

- Decide "trusted or not" **inside the extension before capturing anything**. Trusted pages are never screenshotted or sent.
- **Opt-in every time:** only when the user clicks "Check this page with a screenshot" in the popup.
- **Skip the screenshot if any input, textarea or select already has a value.** A typed NRIC would be visible.
- **Shrink** to a small JPEG (~800px wide) before sending.
- **Never store or log it** on the backend.
- **Permission:** `activeTab` (granted only when the user acts on the extension), not `<all_urls>`. Re-check Chrome's docs for `chrome.tabs.captureVisibleTab` when building.

### What we will and won't claim about vision

We test only on made-up brands (Bank of Example, ExamplePass, Example Revenue Authority). We say the screenshot check **reads a page's name and layout from an image**. We **don't** claim it recognises real banks' logos.

## Day-by-day plan (updated Dec 2)

| Day | Ashray (extension) | Teammate (backend) | Done |
|---|---|---|---|
| **Dec 1** | Repo and extension skeleton (Steps 1–3) | Python project and first FastAPI server | [ ] |
| **Dec 2** | Step 1b: `PLAN.md`/`API.md` to v2. Step 3b: local trusted list + wider trigger. Step 4: background script with v2 mock | Singapore official sites list (verify by hand). Official-domain, lookalike and domain-age checks (unknown age ≠ warning) | [ ] |
| **Dec 3** | Step 5: warning screen v2 (reasons, tactics, language, buttons shown) | Text-only Gemini check (Step 9), then verdict rules (Step 10). **The safe baseline** | [ ] |
| **Dec 4** | Step 6: working buttons + user-allowed list. Step 6b: settings popup + opt-in screenshot. Step 7: fake test sites incl. image-only and no-login pages | One Gemini call with screenshot + tactics (10b). Translated reasons (10c). Tests. **Evening: connect halves (Step 8) + decision gate** | [ ] |
| **Dec 5** | Step 9: point at online backend, fix bugs, run evaluation together. **Feature freeze tonight** | Evaluation script + results (11b). Deploy to Render. **Feature freeze tonight** | [ ] |
| **Dec 6** | Step 10: record video, take screenshots | README + Devpost text, only measured numbers | [ ] |
| **Dec 7** | **Submit by noon.** Both check the submission together | | [ ] |

> **Note:** the main Notion page says "working buttons" on Dec 3, but Ashray's guide makes the buttons work in Step 6 on Dec 4. This file follows the guide: Dec 3 = buttons shown, Dec 4 = buttons work.

**Feature freeze** = no new features, only bug fixes and polish.

### Decision gate (evening of Dec 4)

If we're behind, cut in this order:

1. Malay and Tamil warnings (keep English and Chinese).
2. Shrink the evaluation set from ~20 pages to ~12.
3. Simplify the scam-tactics display to a plain list.
4. Vision stays **only if** it works end to end on the image-only test page; otherwise ship text-only and call vision a "next step".

A working text-only version is always the fallback.

**Optional extra (only if ahead):** a badge on the extension icon + "Click the extension icon to look closer" when the text check is unsure. No extra permission needed.

### Stretch (only if ahead after Dec 4): compare with a reference screenshot

- After the AI names the organization, **our code** looks it up in `official_sites.json`. If a saved reference screenshot exists, a second Gemini call asks: does this page imitate the reference?
- The AI never supplies the real address or the reference.
- Only our made-up organizations have references. We never screenshot real bank pages.
- Each reference has `captured_on`; older than 90 days or missing means skipped. A missing reference never changes the verdict.
- "Imitates the reference" raises a non-official page to at least suspicious, **never danger alone**.
- Not doing: fetching real bank sites live (bot blocking, headless browser, slow).
- Who: Ashray takes reference screenshots (Step 7b), teammate builds the comparison (Step 10d), morning of Dec 5.

## Responsible AI

- **Privacy by design, local first:** trusted pages are recognised inside the extension and nothing is sent. Only unfamiliar pages that ask for a password, card, NRIC or OTP, or talk like a bank or agency, are checked. We send the address, title and a trimmed text snippet. We **never** send what the user types.
- **Screenshots are opt-in:** user click only, never on trusted pages, shrunk, skipped if any input has a value, never stored.
- **Explainable:** every warning shows its reasons in plain language.
- **The AI doesn't decide alone.**
- **User stays in control:** "Take me to the real site" and "I understand the risk, continue anyway".
- **Fails safely:** if the backend or AI is down, the extension stays quiet (see `API.md`).
- **Honest about limits:**
  - Scams on a **real** Singpass page (e.g. tricking someone into approving a login) can't be seen.
  - We don't claim to recognise real banks' logos.
  - Translations are AI-written and may be imperfect; English reasons are always shown too.
  - Singapore domains often hide registration dates, so "age unknown" is never "new".
  - Overseas sites aren't covered.
  - The screenshot check only runs on click, so the automatic text check does most of the work.

## Safety rules for testing

- **Never visit real scam sites** on our own computers.
- Made-up organizations only: **Bank of Example** (`bankofexample.com`), **ExamplePass** (stand-in for Singpass, `examplepass.com`), **Example Revenue Authority** (`example-revenue.com`). Never copy a real organization's logo, text or design, including Singpass.
- Fake pages run **only locally** (hosts file → `127.0.0.1`). Never on Render, GitHub Pages or any public site.
- The backend can be tested with fake addresses typed in as text.

## How we work together

- **Daily 15-minute sync (evening):** demo what you built, explain your code to the other person, agree on tomorrow.
- **Git:** never work on `main`; one branch per feature; pull requests reviewed by the other person; small clear commits; **never commit `.env`**.
- **Changing `API.md`:** tell the other person first and update it together.
- **Learning rules for AI:** explain first, then code; write the important parts yourself; never paste code you don't understand; quiz yourself; keep a learning log (3 things a day).

## Submission checklist

- [ ] Project name and overview
- [ ] Problem and solution (who it's for, how it helps)
- [ ] AI implementation (models and tools, incl. screenshot, scam-tactic and translation steps)
- [ ] Working demo link + extension install instructions
- [ ] Screenshots (warning screen, safe site, `/docs` page, code)
- [ ] GitHub repo with README and setup instructions (public, no `.env` or API key)
- [ ] Demo video (2–4 minutes, YouTube unlisted)
- [ ] Both team members added to the Devpost submission
- [ ] Checked the deadline timezone on Devpost
- [ ] Evaluation results (rules only vs rules + AI), only measured numbers
- [ ] Privacy note: what is sent, when, and that screenshots are opt-in

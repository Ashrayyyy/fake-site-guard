# Fake Site Guard: API Contract (Version 2)

> This is the agreement between the **Chrome extension** (Ashray, `extension/`) and the **Python backend** (teammate, `backend/`). As long as both sides follow it, each half can be built separately and they will fit together.
>
> **Rule:** if either of us wants to change this format, tell the other person first and update this file together.
>
> For the overall plan see [`PLAN.md`](PLAN.md). If this file and Notion disagree, this file wins; tell the other person so Notion gets fixed. Last updated: Dec 3, 2026 (Notion in sync).

## Overview

| | |
|---|---|
| Endpoint | `POST /check` |
| Content type | `application/json` (request and response) |
| Local URL | `http://localhost:8000/check` |
| Online URL | Render URL, added on Dec 5 |
| Interactive docs | `/docs` (FastAPI's automatic test page) |
| Called by | `extension/background.js` only (never by the content script directly) |

The extension only calls this endpoint for pages that are **not** on the local trusted list **and** look worth checking (a password, card, NRIC or OTP box, or bank/government-style wording). Trusted pages never reach the backend.

## Request: extension → backend

```json
{
  "url": "https://bankofexample-secure-login.com/login",
  "title": "Bank of Example - Login",
  "text": "Welcome to Bank of Example. Enter your username...",
  "has_password_field": true,
  "form_hints": ["password", "nric"],
  "screenshot_b64": null,
  "language": "en",
  "mode": "full"
}
```

| Field | Type | Required? | Meaning |
|---|---|---|---|
| `url` | string | **yes** (v1) | Full address of the page |
| `title` | string | **yes** (v1) | The page's `<title>` |
| `text` | string | **yes** (v1) | The page's visible text, **first 3000 characters only**. Never includes what the user typed into any box |
| `has_password_field` | boolean | **yes** (v1) | `true` if the page has an `<input type="password">` |
| `form_hints` | list of strings | optional (v2) | Which kinds of boxes the page has. Allowed values: `"password"`, `"payment"`, `"nric"`, `"otp"`. Default: `[]` |
| `screenshot_b64` | string or `null` | optional (v2) | A small JPEG (~800px wide) as base64 text. **Only** present after the user clicked "Check this page with a screenshot", the page is not trusted, and no input box has a value. Default: `null`. The backend never stores or logs it |
| `language` | string | optional (v2) | Language for `reasons_local`: `"en"`, `"zh"`, `"ms"` or `"ta"`. Default: `"en"` |
| `mode` | string | optional (v2) | `"full"` (normal) or `"rules_only"` (skip the Gemini call; used for the evaluation). Default: `"full"` |

### Backward compatibility

A **v1 request** (only the four required fields) must still be accepted:

```json
{
  "url": "https://bankofexample-secure-login.com/login",
  "title": "Bank of Example - Login",
  "text": "Welcome to Bank of Example. Enter your username...",
  "has_password_field": true
}
```

The backend fills in the defaults above for any missing v2 field.

## Response: backend → extension

```json
{
  "verdict": "danger",
  "claimed_org": "Bank of Example",
  "official_domain": "bankofexample.com",
  "reasons": [
    "This page says it's Bank of Example, but Bank of Example's real website is bankofexample.com",
    "This website was created 2 days ago"
  ],
  "tactics": ["urgency", "asks_for_otp"],
  "reasons_local": null,
  "language": "en"
}
```

(Example wording; see the note under example 3.)

| Field | Type | Required? | Meaning |
|---|---|---|---|
| `verdict` | string | **yes** (v1) | Exactly one of `"safe"`, `"suspicious"`, `"danger"` |
| `claimed_org` | string or `null` | **yes** (v1) | The organization the page claims to be (an exact name from `official_sites.json`), or `null` if unknown |
| `official_domain` | string or `null` | **yes** (v1) | That organization's real domain, from **our** verified list (never from the AI), or `null` |
| `reasons` | list of strings | **yes** (v1) | Plain English reasons, **always built by backend code** from the checks. Always present (may be empty for `safe`). This is the fallback if translation fails |
| `tactics` | list of strings | optional (v2) | Scam tactic ids from the fixed list below. Default: `[]` |
| `reasons_local` | list of strings or `null` | optional (v2) | The same reasons rewritten in the requested language. `null` if the language is `"en"`, or if translation failed |
| `language` | string | optional (v2) | Language of `reasons_local` |

### The three verdicts

| Verdict | What it means | What the extension shows |
|---|---|---|
| `safe` | Official site, or no warning signs found | **Nothing** |
| `suspicious` | Some warning signs, but not enough to be sure | A **banner** at the top of the page with the reasons |
| `danger` | The page pretends to be an organization it isn't, or uses a lookalike address | A **full-screen overlay** with the reasons and two buttons: "Take me to the real site" (`https://` + `official_domain`; hidden if `official_domain` is `null`) and "I understand the risk, continue anyway" |

How the backend picks the verdict is in the "Verdict rules" table in [`PLAN.md`](PLAN.md). Key points: the official-domain check runs first; unknown domain age is never a warning sign on its own; **scam tactics alone can only reach `suspicious`, never `danger`**.

## Fixed list of scam tactic ids

`tactics` may **only** contain these ids. The AI cannot invent new ones: the backend drops any id not on this list, and the extension ignores any id it doesn't recognise.

| Id | Meaning |
|---|---|
| `urgency` | Pushes you to act right now ("within 24 hours") |
| `threat_of_penalty_or_arrest` | Threatens fines, legal action or arrest |
| `account_frozen_or_locked` | Says your account, refund or money is frozen or locked |
| `refund_or_prize_bait` | Promises a refund, prize or reward |
| `asks_for_otp` | Asks for a one-time password (OTP) |
| `asks_for_nric` | Asks for your NRIC number |
| `asks_for_card_details` | Asks for card number, expiry or CVV |
| `asks_to_call_or_message` | Tells you to phone or message someone |
| `impersonates_authority` | Pretends to be police, government or a bank official |

The plain-language explanation sentence for each id is **written in backend code, not by the AI**.

> **Open question. Proposal by Ashray, teammate to confirm (agree before Dec 3 evening):** the warning screen shows each tactic with a one-line explanation, but the response only carries the ids. Proposal: the backend appends each tactic's explanation sentence to `reasons` (and so to `reasons_local`), and the extension shows `tactics` as short labels only. This needs no new field. If we choose a different approach, update this section.
>
> The examples below are written **without** this proposal: their `reasons` only hold sentences from the checks, never tactic explanations. So they stay valid whichever way we decide.

## Examples

All reason wording in these examples is illustrative. The backend's code decides the exact sentences.

### 1. `safe`: the real Bank of Example

The official-domain check matches, so the backend stops immediately. (In practice the extension never sends this, because `bankofexample.com` is on the local trusted list. The backend still handles it correctly.)

Request:

```json
{
  "url": "https://bankofexample.com/login",
  "title": "Bank of Example - Login",
  "text": "Welcome to Bank of Example. Enter your username and password.",
  "has_password_field": true,
  "form_hints": ["password"],
  "language": "en",
  "mode": "full"
}
```

Response:

```json
{
  "verdict": "safe",
  "claimed_org": "Bank of Example",
  "official_domain": "bankofexample.com",
  "reasons": [],
  "tactics": [],
  "reasons_local": null,
  "language": "en"
}
```

### 2. `suspicious`: a no-login "refund frozen" page that names no organization

No organization is named, so there is no claim to compare against, and the address isn't a lookalike. But the AI found 3 scam tactics (2 or more is enough for `suspicious`). There's no login form, which is fine: tactics don't need one. Tactics alone never give `danger`. The single reason comes from the tactics rule: it counts the tactics, it doesn't explain each one.

Request:

```json
{
  "url": "https://refund-claims-help.com/",
  "title": "Your refund is on hold",
  "text": "Your tax refund has been frozen. Call 000-000 within 24 hours to release it.",
  "has_password_field": false,
  "form_hints": [],
  "screenshot_b64": null,
  "language": "zh",
  "mode": "full"
}
```

Response:

```json
{
  "verdict": "suspicious",
  "claimed_org": null,
  "official_domain": null,
  "reasons": [
    "This page uses 3 pressure tactics that scammers often use"
  ],
  "tactics": ["account_frozen_or_locked", "urgency", "asks_to_call_or_message"],
  "reasons_local": [
    "这个网页用了3种骗子常用的施压手段"
  ],
  "language": "zh"
}
```

> Note: the same page served at `example-revenue-refund.com` **and** naming "Example Revenue Authority" would be `danger` instead, because its address is a lookalike of `example-revenue.com`, the real website of the organization it names.
>
> **Evaluation note:** that refund page gets `danger` from the non-AI rules alone, so it is `danger` in **both** `rules_only` and `full` mode. It shows **no AI difference**: don't present it as "the AI caught this" in the video. The pages that show what the AI adds are the ones the rules can't catch: the image-only fake bank (with a screenshot) and the evaluation's "Example Savings Co-op" pages (an organization **not** on our list, asking for a card number, with 2+ scam tactics: `rules_only` → `safe`, `full` → `suspicious`).

### 3. `danger`: a fake Bank of Example on a lookalike address

The page claims to be Bank of Example, but the address is not `bankofexample.com`, and it's a lookalike. The domain is new (made-up example, see the note below). The AI also found tactics (they go in `tactics`, not in `reasons`). `reasons_local` is `null` because the requested language is English.

Request:

```json
{
  "url": "https://bankofexample-secure-login.com/login",
  "title": "Bank of Example - Login",
  "text": "Bank of Example. Your account will be locked today. Log in now and enter the OTP we sent you.",
  "has_password_field": true,
  "form_hints": ["password", "otp"],
  "screenshot_b64": null,
  "language": "en",
  "mode": "full"
}
```

Response:

```json
{
  "verdict": "danger",
  "claimed_org": "Bank of Example",
  "official_domain": "bankofexample.com",
  "reasons": [
    "This page says it's Bank of Example, but Bank of Example's real website is bankofexample.com",
    "This address looks like bankofexample.com but is a different website",
    "This website was created 2 days ago"
  ],
  "tactics": ["account_frozen_or_locked", "urgency", "asks_for_otp"],
  "reasons_local": null,
  "language": "en"
}
```

> Note: "This website was created 2 days ago" is example wording only. Our made-up demo domains have no WHOIS record, so their age is **unknown** and this reason will never appear in the demo.

## When things go wrong

### What the extension does (fail safely)

A security tool must never cry wolf because of a server problem. In all of these cases the extension **shows nothing** to the user and **logs the problem to the console**:

| Situation | Extension behaviour |
|---|---|
| Backend is down / network error | Show nothing, log the error |
| No reply within **8 seconds** (longer for the very first request, because Render's free tier has slow cold starts) | Give up, show nothing, log a timeout |
| HTTP error status (4xx or 5xx) | Show nothing, log the status |
| Reply isn't valid JSON, or `verdict` isn't one of the three values | Show nothing, log it |
| A v2 field is missing | Carry on without it (no tactics list, English reasons only) |
| `reasons_local` is `null` | Show the English `reasons` only |
| Unknown tactic id | Ignore that id |
| Unknown extra field in the reply | Ignore it |

### What the backend does

| Situation | Backend behaviour |
|---|---|
| A required v1 field is missing or has the wrong type | FastAPI/Pydantic returns **422** automatically |
| Unknown value in `form_hints`, `language` or `mode` | **Proposal (not in the Notion plan yet), teammate to confirm:** use the default instead of failing |
| WHOIS lookup fails or times out (~5 s) | Treat age as **unknown** (not new) and carry on |
| Gemini call fails, times out, or returns invalid JSON | Carry on without AI results (`claimed_org` from the AI = `null`, `tactics` = `[]`) and still return a verdict from the other checks |
| AI returns a tactic or `asks_for` value not on the fixed lists | Drop it |
| Translation fails | `reasons_local` = `null`; English `reasons` are still sent |
| Screenshot over the size limit | **Rejected**, as the teammate's Step 10b says. The backend owner chooses the size limit and writes it into this file once chosen. Limit: _to be filled in_. The extension treats the rejection like any other error (shows nothing, logs it), so the extension should keep screenshots small (~800px JPEG) to stay under the limit |
| `mode` is `"rules_only"` | Skip the Gemini call entirely |

The backend must never crash on one bad request, and must never store or log `screenshot_b64`.

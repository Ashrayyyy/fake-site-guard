// warning.js: draws the warning screen (danger overlay / suspicious banner).
// Loaded BEFORE content.js (see manifest.json). Entry point: showWarning(response).
//
// SECURITY RULES in this file:
//  - Everything is drawn inside a CLOSED Shadow DOM, so the page can't restyle,
//    read, click or delete our warning.
//  - Text that came from the server is ONLY ever set with textContent, never
//    innerHTML, so it can never run as code.

// ---------- Fixed text ----------

// Interface wording. English only for now (see notes: other languages later).
const UI_TEXT = {
  dangerTitle: "This might be a fake website",
  bannerTitle: "Be careful with this page",
  claimsToBe: "This page says it is",
  realSiteIs: "The real website is",
  whyHeading: "Why we think so",
  tricksHeading: "Tricks we noticed",
  goToRealSite: "Take me to the real site",
  continueAnyway: "I understand the risk, continue anyway",
  close: "Close",
  brand: "Fake Site Guard",
};

// One plain sentence per tactic id (wording from API.md's tactic table).
// API.md's open question: the server may supply these later. Unknown ids are ignored.
const TACTIC_TEXT = {
  urgency: "Pushes you to act right now",
  threat_of_penalty_or_arrest: "Threatens fines, legal action or arrest",
  account_frozen_or_locked: "Says your account, refund or money is frozen or locked",
  refund_or_prize_bait: "Promises a refund, prize or reward",
  asks_for_otp: "Asks for a one-time password (OTP)",
  asks_for_nric: "Asks for your NRIC number",
  asks_for_card_details: "Asks for card number, expiry or CVV",
  asks_to_call_or_message: "Tells you to phone or message someone",
  impersonates_authority: "Pretends to be police, government or a bank official",
};

// The language value from the server -> the HTML lang code that picks fonts.
const LANG_CODES = { en: "en", zh: "zh-Hans", ms: "ms", ta: "ta" };

// ---------- Styles ----------

const WARNING_CSS = `
  * { box-sizing: border-box; }

  .root {
    font-family: "Segoe UI", system-ui, -apple-system, "Noto Sans",
      "Noto Sans SC", "Microsoft YaHei", "PingFang SC",
      "Noto Sans Tamil", "Nirmala UI", "Latha", Arial, sans-serif;
    font-size: 20px;
    line-height: 1.55;
    color: #1f2937;
  }

  /* ---------- Danger: full-screen overlay ---------- */
  .overlay {
    position: fixed;
    inset: 0;
    display: flex;
    padding: 16px;
    overflow: hidden;
    background: rgba(15, 23, 42, 0.92);
  }
  .card {
    display: flex;
    flex-direction: column;
    margin: auto;
    width: 100%;
    max-width: 680px;
    max-height: 100%;
    background: #ffffff;
    border-top: 8px solid #d97706;
    border-radius: 16px;
    overflow: hidden;
  }
  /* Only this part can scroll, and only if the window is really too small.
     The buttons below it never scroll away. */
  .card-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 24px 32px 8px;
  }
  .brand { margin: 0 0 4px; font-size: 16px; color: #374151; }
  h1 { margin: 0 0 12px; font-size: 30px; line-height: 1.3; color: #111827; }
  h2 { margin: 16px 0 8px; font-size: 22px; line-height: 1.3; color: #111827; }
  p  { margin: 0 0 8px; }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0 32px;
    padding: 12px 16px;
    background: #f1f5f9;
    border-radius: 12px;
  }
  .facts p { margin: 0; }
  .facts strong { color: #111827; overflow-wrap: anywhere; }

  ul { margin: 0; padding-left: 1.4em; }
  li { margin-bottom: 12px; }
  li:last-child { margin-bottom: 0; }
  .main { display: block; font-weight: 500; }
  .sub  { display: block; margin-top: 2px; font-size: 16px; line-height: 1.45; color: #475569; }

  .buttons {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 32px 24px;
    border-top: 1px solid #e2e8f0;
  }
  button {
    width: 100%;
    min-height: 60px;
    padding: 12px 20px;
    font: inherit;
    font-size: 20px;
    font-weight: 600;
    line-height: 1.3;
    border-radius: 12px;
    cursor: pointer;
  }
  button:focus-visible { outline: 4px solid #f59e0b; outline-offset: 2px; }
  .primary   { background: #1e40af; color: #ffffff; border: 2px solid #1e40af; }
  .primary:hover { background: #1e3a8a; }
  .secondary { background: #ffffff; color: #1f2937; border: 2px solid #64748b; }
  .secondary:hover { background: #f1f5f9; }

  /* Wide windows: reasons and tricks side by side, buttons in one row. */
  @media (min-width: 860px) {
    .card { max-width: 1000px; }
    .overlay .details.two {
      display: grid;
      grid-template-columns: 3fr 2fr;
      gap: 0 40px;
    }
    .overlay .buttons { flex-direction: row; }
    .overlay .buttons button { width: auto; flex: 1 1 0; }
  }

  /* Short windows (small laptops): tighten spacing, keep text readable. */
  @media (max-height: 800px) {
    .root { font-size: 18px; }
    .card-body { padding: 16px 28px 4px; }
    h1 { margin-bottom: 8px; font-size: 26px; }
    h2 { margin: 12px 0 6px; font-size: 20px; }
    li { margin-bottom: 8px; }
    .sub { font-size: 15px; }
    .buttons { padding: 12px 28px 16px; gap: 8px; }
    button { min-height: 52px; font-size: 18px; }
  }

  /* ---------- Suspicious: top banner ---------- */
  .banner {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    max-height: 50vh;
    overflow-y: auto;
    padding: 16px 20px;
    background: #fffbeb;
    border-bottom: 4px solid #d97706;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
  }
  .banner-text { flex: 1; min-width: 0; }
  .banner h1 { margin: 0 0 8px; font-size: 24px; }
  .banner h2 { margin: 12px 0 4px; font-size: 20px; }
  .banner li { margin-bottom: 8px; }
  .banner button { width: auto; min-height: 48px; padding: 8px 20px; }

  @media (max-width: 480px) {
    .root { font-size: 18px; }
    .overlay { padding: 8px; }
    .card-body { padding: 16px 20px 4px; }
    .buttons { padding: 12px 20px 16px; }
    h1 { font-size: 24px; }
    .banner { flex-direction: column; }
    .banner button { width: 100%; }
  }
`;

// ---------- Checking the server's answer ----------

// True only for text like "bankofexample.com" or "gov.sg": letters, digits, hyphens
// and dots, no slashes, spaces, colons or "@".
function isPlainHostname(value) {
  return (
    typeof value === "string" &&
    /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(value)
  );
}

// Returns a clean, safe copy of the response, or null if we should show nothing.
// Follows API.md "When things go wrong": ignore unknown fields and unknown tactic ids.
function cleanResponse(response) {
  if (!response || typeof response !== "object") {
    return null;
  }
  if (!["safe", "suspicious", "danger"].includes(response.verdict)) {
    return null;
  }

  const onlyStrings = function (list) {
    return Array.isArray(list)
      ? list.filter(function (item) { return typeof item === "string" && item !== ""; })
      : [];
  };

  const localReasons = onlyStrings(response.reasons_local);

  return {
    verdict: response.verdict,
    claimed_org: typeof response.claimed_org === "string" ? response.claimed_org : null,
    // We NAVIGATE to this value, so accept only a plain hostname like "bankofexample.com".
    // Anything else ("evil.com/x", "javascript:...") is treated as missing.
    official_domain: isPlainHostname(response.official_domain) ? response.official_domain : null,
    reasons: onlyStrings(response.reasons),
    reasons_local: localReasons.length > 0 ? localReasons : null,
    tactics: onlyStrings(response.tactics).filter(function (id) {
      return Object.prototype.hasOwnProperty.call(TACTIC_TEXT, id);
    }),
    language: Object.prototype.hasOwnProperty.call(LANG_CODES, response.language)
      ? response.language
      : "en",
  };
}

// ---------- Building the pieces (textContent only!) ----------

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== undefined) {
    el.textContent = text; // never innerHTML
  }
  return el;
}

// One list item: big main text, optional smaller line underneath.
function makeReasonItem(mainText, subText) {
  const li = makeEl("li");
  if (mainText) {
    li.appendChild(makeEl("span", "main", mainText));
  }
  if (subText) {
    // Smaller grey line under the main text; if there's no main text, show it normally.
    li.appendChild(makeEl("span", mainText ? "sub" : "main", subText));
  }
  return li;
}

// The loop that adds the reasons to the list.
//  - reasons_local present: show those first (big), English underneath (small).
//  - otherwise: English only.
function buildReasonsList(data) {
  const list = makeEl("ul");
  const local = data.reasons_local;

  if (!local) {
    data.reasons.forEach(function (english) {
      list.appendChild(makeReasonItem(english, null));
    });
    return list;
  }

  // Pair each translation with the English reason in the same position.
  const paired = local.length === data.reasons.length;
  local.forEach(function (translated, i) {
    list.appendChild(makeReasonItem(translated, paired ? data.reasons[i] : null));
  });
  // If the counts don't match we can't pair them, so list the English separately.
  if (!paired) {
    data.reasons.forEach(function (english) {
      list.appendChild(makeReasonItem(null, english));
    });
  }
  return list;
}

function buildTacticsList(data) {
  const list = makeEl("ul");
  data.tactics.forEach(function (id) {
    list.appendChild(makeReasonItem(TACTIC_TEXT[id], null));
  });
  return list;
}

// The "why" and "tricks" sections, shared by the overlay and the banner.
// With both sections present, wide windows show them side by side (see CSS ".two").
function appendDetails(parent, data) {
  const hasReasons = data.reasons.length > 0 || data.reasons_local !== null;
  const hasTactics = data.tactics.length > 0;
  const details = makeEl("div", hasReasons && hasTactics ? "details two" : "details");

  if (hasReasons) {
    const section = makeEl("div", "section");
    section.appendChild(makeEl("h2", "", UI_TEXT.whyHeading));
    section.appendChild(buildReasonsList(data));
    details.appendChild(section);
  }
  if (hasTactics) {
    const section = makeEl("div", "section");
    section.appendChild(makeEl("h2", "", UI_TEXT.tricksHeading));
    section.appendChild(buildTacticsList(data));
    details.appendChild(section);
  }
  parent.appendChild(details);
}

// "This page says it is <strong>Bank of Example</strong>"
function makeFactLine(label, value) {
  const p = makeEl("p");
  p.appendChild(document.createTextNode(label + " "));
  p.appendChild(makeEl("strong", "", value));
  return p;
}

function buildDangerOverlay(data) {
  const overlay = makeEl("div", "overlay");
  overlay.setAttribute("role", "alertdialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "warning-title");

  // The card has two parts: a body that may scroll on tiny windows, and the
  // buttons, which stay pinned at the bottom so they are always visible.
  const card = makeEl("div", "card");
  const body = makeEl("div", "card-body");
  body.appendChild(makeEl("p", "brand", UI_TEXT.brand));

  const title = makeEl("h1", "", UI_TEXT.dangerTitle);
  title.id = "warning-title";
  body.appendChild(title);

  if (data.claimed_org || data.official_domain) {
    const facts = makeEl("div", "facts");
    if (data.claimed_org) {
      facts.appendChild(makeFactLine(UI_TEXT.claimsToBe, data.claimed_org));
    }
    if (data.official_domain) {
      facts.appendChild(makeFactLine(UI_TEXT.realSiteIs, data.official_domain));
    }
    body.appendChild(facts);
  }

  appendDetails(body, data);
  card.appendChild(body);

  const buttons = makeEl("div", "buttons");
  if (data.official_domain) {
    // API.md: hide "Take me to the real site" when official_domain is null.
    const goButton = makeEl("button", "primary", UI_TEXT.goToRealSite);
    goButton.addEventListener("click", function () {
      goToRealSite(data.official_domain);
    });
    buttons.appendChild(goButton);
  }
  const continueButton = makeEl("button", "secondary", UI_TEXT.continueAnyway);
  continueButton.addEventListener("click", continueAnyway);
  buttons.appendChild(continueButton);
  card.appendChild(buttons);

  overlay.appendChild(card);
  return overlay;
}

function buildSuspiciousBanner(data) {
  const banner = makeEl("div", "banner");
  banner.setAttribute("role", "alert");

  const text = makeEl("div", "banner-text");
  text.appendChild(makeEl("h1", "", UI_TEXT.bannerTitle));
  appendDetails(text, data);
  banner.appendChild(text);

  // Just closes the banner, so it can't cover the top of the page forever.
  const close = makeEl("button", "secondary", UI_TEXT.close);
  close.addEventListener("click", removeWarning);
  banner.appendChild(close);
  return banner;
}

// ---------- Showing and removing ----------

let warningHost = null;

function removeWarning() {
  if (warningHost) {
    warningHost.remove();
    warningHost = null;
  }
}

// Hide the warning for a moment (while the popup takes a screenshot) and bring it back.
function hideWarningTemporarily() {
  if (warningHost) {
    warningHost.style.setProperty("visibility", "hidden", "important");
  }
}

function restoreWarning() {
  if (warningHost) {
    warningHost.style.setProperty("visibility", "visible", "important");
  }
}

// ---------- Button click handlers ----------

// "Take me to the real site": leave this page for https://<official_domain>.
// The domain was already checked by isPlainHostname() in cleanResponse().
function goToRealSite(officialDomain) {
  location.assign("https://" + officialDomain);
}

// "I understand the risk, continue anyway": close the warning now, then ask
// background.js to remember this site (it saves it to the user-allowed list).
function continueAnyway() {
  removeWarning(); // the user sees the page straight away

  chrome.runtime
    .sendMessage({ type: "ALLOW_SITE" })
    .then(function (reply) {
      if (!reply || !reply.ok) {
        console.log("Fake Site Guard: could not remember this choice.");
      }
    })
    .catch(function (error) {
      console.log("Fake Site Guard: could not remember this choice.", error);
    });
}

// Entry point. Pass in the (untrusted) response from background.js.
function showWarning(response) {
  const data = cleanResponse(response);
  if (!data || data.verdict === "safe") {
    return; // nothing to show
  }
  removeWarning(); // never stack two warnings

  const isDanger = data.verdict === "danger";

  // The host: a plain element on the page. "all: initial" stops the page's CSS
  // leaking in; the rest places it. Everything visible lives in the shadow root.
  const host = document.createElement("fake-site-guard-warning");
  host.style.cssText = isDanger
    ? "all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; display: block !important;"
    : "all: initial !important; position: fixed !important; top: 0 !important; left: 0 !important; right: 0 !important; z-index: 2147483647 !important; display: block !important;";

  const shadow = host.attachShadow({ mode: "closed" }); // closed: page can't reach in

  const style = document.createElement("style");
  style.textContent = WARNING_CSS;

  const root = makeEl("div", "root");
  root.lang = LANG_CODES[data.language]; // picks the right font for zh / ms / ta
  root.appendChild(isDanger ? buildDangerOverlay(data) : buildSuspiciousBanner(data));

  shadow.appendChild(style);
  shadow.appendChild(root);
  document.documentElement.appendChild(host);
  warningHost = host;
}

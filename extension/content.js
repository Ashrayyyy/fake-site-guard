// content.js: runs inside every web page the browser opens.
// Two LOCAL checks, before anything is sent anywhere:
//   1. Is this a trusted site?  If yes, do nothing at all.
//   2. Is this page worth checking?  (form hints + bank/gov-style wording)
// PRIVACY RULE: nothing is ever collected from what the user typed. The only
// place that reads a ".value" is isFieldFilled(), which just asks "empty or not"
// and never stores, logs or sends it. Everything else reads only things the page
// itself wrote: attributes, labels, visible text.

// ---------- Check 1: trusted list ----------

// True only if hostname EQUALS a trusted domain, or ENDS WITH "." + a trusted domain.
// Never use "contains": gov.sg.evil.com contains "gov.sg" but belongs to evil.com.
function isTrusted(hostname, trustedDomains) {
  // Hostnames are case-insensitive, and may end with a stray "." (e.g. "gov.sg.")
  const host = hostname.toLowerCase().replace(/\.$/, "");

  return trustedDomains.some(function (domain) {
    const d = domain.toLowerCase();
    return host === d || host.endsWith("." + d);
  });
}

// Reads trusted_domains.json from inside the extension. Throws if it fails.
async function loadTrustedDomains() {
  const response = await fetch(chrome.runtime.getURL("trusted_domains.json"));
  if (!response.ok) {
    throw new Error("HTTP " + response.status);
  }
  return await response.json();
}

// ---------- Check 2: worth checking? ----------

// Collects every input / textarea / select on the page, including ones hidden
// inside shadow trees (Reddit's login form lives in one).
function collectFields(root) {
  let fields = Array.from(root.querySelectorAll("input, textarea, select"));
  for (const el of root.querySelectorAll("*")) {
    if (el.shadowRoot) {
      fields = fields.concat(collectFields(el.shadowRoot));
    }
  }
  return fields;
}

// Everything the PAGE wrote about a field, as one lowercase string.
// Deliberately does NOT include the field's value (what the user typed).
function describeField(field) {
  const labelText = Array.from(field.labels || [])
    .map(function (label) { return label.textContent; })
    .join(" ");
  return [
    field.name,
    field.id,
    field.placeholder,
    field.getAttribute("aria-label"),
    field.getAttribute("autocomplete"),
    labelText,
  ].join(" ").toLowerCase();
}

// "(?<![a-z])" and "(?![a-z])" mean "not part of a longer word", but still
// allow "_" and digits, so "login_otp" and "otp1" both count as "otp".
const OTP_PATTERN = /(?<![a-z])(otp|one[-_ ]?time|verification[-_ ]?code|sms[-_ ]?code|2fa)(?![a-z])/;
const PAYMENT_PATTERN = /(card[-_ ]?(number|no)|credit[-_ ]?card|cvv|cvc|expiry|expiration)/;
const NRIC_PATTERN = /(nric|national[-_ ]?id|identity[-_ ]?(card|number)|ic[-_ ]?(no|number))/;

// Returns a list drawn from "password", "payment", "nric", "otp".
function getFormHints() {
  const hints = new Set();

  for (const field of collectFields(document)) {
    const text = describeField(field);
    const autocomplete = (field.getAttribute("autocomplete") || "").toLowerCase();

    if (field.type === "password") {
      hints.add("password");
    }
    if (autocomplete === "one-time-code" || OTP_PATTERN.test(text)) {
      hints.add("otp");
    }
    if (autocomplete.startsWith("cc-") || PAYMENT_PATTERN.test(text)) {
      hints.add("payment");
    }
    if (NRIC_PATTERN.test(text)) {
      hints.add("nric");
    }
  }
  return Array.from(hints);
}

// Turn the keyword list into one regex that matches whole words/phrases only.
function buildKeywordRegex(keywords) {
  const escaped = keywords.map(function (word) {
    return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // make symbols literal
  });
  return new RegExp("(?<![a-z0-9])(" + escaped.join("|") + ")(?![a-z0-9])", "i");
}
const KEYWORD_REGEX = buildKeywordRegex(BANK_GOV_KEYWORDS);

// Does the page's title or visible text contain a bank/gov-style keyword?
// Returns the matched keyword, or null.
function findBankGovKeyword() {
  // innerText = text a person can see. It does not contain typed input values.
  const pageText = document.title + " " + (document.body ? document.body.innerText : "");
  const match = pageText.match(KEYWORD_REGEX);
  return match ? match[1] : null;
}

// Runs the heuristic once and returns the result.
function analysePage() {
  const formHints = getFormHints();
  const keyword = findBankGovKeyword();
  return {
    form_hints: formHints,
    talks_like_bank_or_gov: keyword !== null,
    matched_keyword: keyword, // for our own debugging only; not part of API.md
    worth_checking: formHints.length > 0 || keyword !== null,
  };
}

// ---------- Building the request (format: API.md) ----------

const MAX_TEXT_CHARS = 3000;

// The page's visible text, first 3000 characters. PRIVACY: we read a COPY of the
// page with every place a user can type removed, so typed text can never be
// included (inputs, textareas, selects, and rich-text editors).
function getVisibleText() {
  if (!document.body) {
    return "";
  }
  const copy = document.body.cloneNode(true);
  copy
    .querySelectorAll(
      'input, textarea, select, script, style, noscript, [contenteditable]:not([contenteditable="false"])'
    )
    .forEach(function (el) { el.remove(); });

  const text = (copy.textContent || "").replace(/\s+/g, " ").trim();
  return text.slice(0, MAX_TEXT_CHARS);
}

const LANGUAGES = ["en", "zh", "ms", "ta"];

// The language the user picked in the popup (saved in chrome.storage.local).
async function getChosenLanguage() {
  try {
    const stored = await chrome.storage.local.get("language");
    return LANGUAGES.includes(stored.language) ? stored.language : "en";
  } catch (error) {
    return "en";
  }
}

// Builds the JSON body described in API.md. Never touches any ".value".
function buildRequest(formHints, language = "en", screenshotB64 = null) {
  return {
    url: location.href,
    title: document.title,
    text: getVisibleText(),
    has_password_field: formHints.includes("password"),
    form_hints: formHints,
    screenshot_b64: screenshotB64, // null unless the user just clicked the popup button
    language: language,
    mode: "full",
  };
}

// Sends the request to background.js, shows the warning and returns the response
// (or null on any problem).
// options.screenshotB64: a picture to include (only after the user's click)
// options.userRequested: true = the user asked for this check, so background.js
//                        skips its 10-minute cache and the allowed-by-user list.
async function sendForCheck(formHints, options = {}) {
  const language = await getChosenLanguage();
  const request = buildRequest(formHints, language, options.screenshotB64 || null);
  console.log("Fake Site Guard: sending to background", {
    url: request.url,
    form_hints: request.form_hints,
    language: request.language,
    text_length: request.text.length,
    screenshot_kb: request.screenshot_b64 ? Math.round(request.screenshot_b64.length / 1024) : null,
  });

  try {
    const response = await chrome.runtime.sendMessage({
      type: "CHECK_PAGE",
      request: request,
      userRequested: options.userRequested === true,
    });
    console.log("Fake Site Guard: response from background:", response);

    if (cleanResponse(response)) {
      removeWarning(); // the newest answer replaces any older warning
      showWarning(response); // danger = overlay, suspicious = banner, safe = nothing
      return response;
    }
    restoreWarning();
    return null;
  } catch (error) {
    // Fail safely: show nothing new, just log (API.md "When things go wrong").
    console.log("Fake Site Guard: could not reach background, staying quiet.", error);
    restoreWarning();
    return null;
  }
}

// ---------- Screenshot safety (the popup asks us before it captures) ----------

// Inputs whose "value" is not something the user typed.
const NON_TEXT_INPUT_TYPES = [
  "hidden", "button", "submit", "reset", "image",
  "checkbox", "radio", "file", "range", "color",
];

// PRIVACY NOTE: this is the ONE place in the extension that reads a ".value".
// It only asks "is it empty or not". The value is never stored, logged or sent.
function isFieldFilled(field) {
  // A field that is not drawn on the page (display:none, e.g. a captcha's hidden
  // token box) can never appear in a screenshot, so it doesn't count.
  if (field.getClientRects().length === 0) {
    return false;
  }

  // Chrome hides an autofilled value from scripts, but a screenshot would show it.
  try {
    if (field.matches(":-webkit-autofill")) {
      return true;
    }
  } catch (error) { /* selector not supported: carry on */ }

  if (field.tagName === "SELECT") {
    // Filled = the user changed it. The first option (a placeholder like
    // "Select...") and the page's own default choice don't count.
    return Array.from(field.selectedOptions).some(function (option) {
      return !option.defaultSelected && option.index > 0;
    });
  }
  if (field.tagName === "INPUT" && NON_TEXT_INPUT_TYPES.includes(field.type)) {
    return false;
  }
  return field.value !== ""; // input or textarea
}

// True if ANY input, textarea or select (also inside shadow trees) has a value,
// or any rich-text editor has text. Then we must NOT take a screenshot.
function anyFieldFilled() {
  return listFilledFields().length > 0;
}

// Describes each filled field by KIND only (tag, type, name, id). Never its value.
// Used for the check above and for the console message when a picture is refused.
function listFilledFields() {
  const found = collectFields(document)
    .filter(isFieldFilled)
    .map(function (field) {
      return { kind: field.tagName + "/" + (field.type || ""), name: field.name, id: field.id };
    });

  const editors = document.querySelectorAll('[contenteditable]:not([contenteditable="false"])');
  Array.from(editors).forEach(function (editor) {
    if (editor.getClientRects().length > 0 && editor.textContent.trim() !== "") {
      found.push({ kind: "contenteditable/" + editor.tagName, name: "", id: editor.id });
    }
  });
  return found;
}

// True if this page is on the built-in trusted list. Throws if the list can't load.
async function isThisPageTrusted() {
  return isTrusted(location.hostname, await loadTrustedDomains());
}

// Gives the browser time to actually repaint before the popup captures the tab.
function waitForRepaint() {
  return new Promise(function (resolve) {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        setTimeout(resolve, 50);
      });
    });
  });
}

// Popup step 1: "may I take a picture of this page?"
async function prepareForScreenshot() {
  try {
    if (await isThisPageTrusted()) {
      return { ok: false, reason: "trusted" };
    }
  } catch (error) {
    return { ok: false, reason: "error" }; // can't confirm it is untrusted: don't capture
  }
  const filled = listFilledFields();
  if (filled.length > 0) {
    console.log("Fake Site Guard: no screenshot, these fields are filled in (kinds only):", filled);
    return { ok: false, reason: "filled" };
  }

  // Hide our own warning so the picture shows the page, not our overlay.
  // It comes back by itself after 8 seconds if anything goes wrong.
  hideWarningTemporarily();
  setTimeout(restoreWarning, 8000);
  await waitForRepaint();
  return { ok: true };
}

// Popup step 2: "here is the picture, please check again".
async function submitScreenshot(screenshotB64) {
  if (typeof screenshotB64 !== "string" || screenshotB64 === "") {
    restoreWarning();
    return { ok: false, reason: "error" };
  }
  // Check AGAIN: the user may have typed something while we were capturing.
  try {
    if (await isThisPageTrusted()) {
      restoreWarning();
      return { ok: false, reason: "trusted" };
    }
  } catch (error) {
    restoreWarning();
    return { ok: false, reason: "error" };
  }
  if (anyFieldFilled()) {
    restoreWarning();
    return { ok: false, reason: "filled" };
  }

  const response = await sendForCheck(getFormHints(), {
    screenshotB64: screenshotB64,
    userRequested: true,
  });
  const clean = cleanResponse(response);
  // No usable answer = the backend was down, too slow or sent something invalid.
  return clean ? { ok: true, verdict: clean.verdict } : { ok: false, reason: "unavailable" };
}

// Messages from the popup (only extension code can send these).
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message.type === "SCREENSHOT_PREPARE") {
    prepareForScreenshot().then(sendResponse);
    return true; // reply comes later
  }
  if (message.type === "SCREENSHOT_SUBMIT") {
    submitScreenshot(message.screenshot_b64).then(sendResponse);
    return true;
  }
  return false;
});

// ---------- Putting it together ----------

// Re-check every 500 ms for up to ~5 s, because single-page apps (like Reddit)
// draw their forms late. Stops as soon as the page is worth checking.
let attempts = 0;
const maxAttempts = 10;

function checkPage() {
  attempts = attempts + 1;
  const result = analysePage();

  if (result.worth_checking) {
    console.log("Worth checking:", result);
    sendForCheck(result.form_hints);
    return;
  }
  if (attempts >= maxAttempts) {
    console.log("Not worth checking:", result);
    return;
  }
  setTimeout(checkPage, 500);
}

async function main() {
  let trustedDomains;
  try {
    trustedDomains = await loadTrustedDomains();
  } catch (error) {
    // Fail safely: if we can't load the list, stay quiet and log it.
    console.log("Fake Site Guard: could not load trusted list, doing nothing.", error);
    return;
  }

  if (isTrusted(location.hostname, trustedDomains)) {
    console.log("Fake Site Guard: trusted site, doing nothing.");
    return; // send nothing, screenshot nothing, run no more checks
  }

  checkPage();
}

main();

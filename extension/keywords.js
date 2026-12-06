// keywords.js: words that make a page "talk like a bank or government agency".
// First version, to be tuned on Dec 4. Matching ignores upper/lower case and
// only matches whole words ("bank" matches "Bank login" but not "embankment").
// Loaded BEFORE content.js (see manifest.json), so content.js can use this list.

const BANK_GOV_KEYWORDS = [
  "bank",
  "internet banking",
  "login",
  "log in",
  "refund",
  "CPF",
  "IRAS",
  "Singpass",
  "MyInfo",
  "account suspended",
  "account locked",
  "verify your identity",
];

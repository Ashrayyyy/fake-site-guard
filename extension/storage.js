// storage.js: helpers for the two things we remember. Loaded by background.js
// with importScripts(). Only the background script reads and writes these, so
// there is a single writer and no two tabs can overwrite each other's changes.
//
//   1. "Allowed by the user": sites the user clicked "continue anyway" on.
//      Saved in chrome.storage.local (kept until deleted).
//      This is NOT the same as trusted_domains.json, which is verified by hand
//      and shipped with the extension.
//   2. A cache of recent answers, per hostname, for 10 minutes.
//      Saved in chrome.storage.session (cleared when the browser closes).

const ALLOWED_KEY = "userAllowedDomains";
const CACHE_KEY = "verdictCache";
const CACHE_MINUTES = 10;
const CACHE_TTL_MS = CACHE_MINUTES * 60 * 1000;

// Hostnames are case-insensitive and may end with a stray "."
function normaliseHostname(hostname) {
  return String(hostname).toLowerCase().replace(/\.$/, "");
}

// ---------- "Allowed by the user" list ----------

async function getAllowedDomains() {
  const stored = await chrome.storage.local.get(ALLOWED_KEY);
  const list = stored[ALLOWED_KEY];
  return Array.isArray(list) ? list : [];
}

// Exact match only: allowing www.shop.com does not allow other hostnames.
async function isUserAllowed(hostname) {
  const allowed = await getAllowedDomains();
  return allowed.includes(normaliseHostname(hostname));
}

async function addAllowedDomain(hostname) {
  const host = normaliseHostname(hostname);
  const allowed = await getAllowedDomains();
  if (!allowed.includes(host)) {
    allowed.push(host);
    await chrome.storage.local.set({ [ALLOWED_KEY]: allowed });
  }
}

// ---------- 10-minute cache ----------

async function readCache() {
  const stored = await chrome.storage.session.get(CACHE_KEY);
  return stored[CACHE_KEY] || {};
}

// Returns the saved response for this hostname, or null if there is none
// or it is older than 10 minutes.
async function getCachedResponse(hostname) {
  const cache = await readCache();
  const entry = cache[normaliseHostname(hostname)];
  if (!entry) {
    return null;
  }
  if (Date.now() - entry.savedAt > CACHE_TTL_MS) {
    return null; // too old: ask the backend again
  }
  return entry.response;
}

async function saveCachedResponse(hostname, response) {
  const cache = await readCache();

  // Tidy up: drop anything that has already expired so the cache can't grow forever.
  for (const host of Object.keys(cache)) {
    if (Date.now() - cache[host].savedAt > CACHE_TTL_MS) {
      delete cache[host];
    }
  }

  cache[normaliseHostname(hostname)] = { response: response, savedAt: Date.now() };
  await chrome.storage.session.set({ [CACHE_KEY]: cache });
}

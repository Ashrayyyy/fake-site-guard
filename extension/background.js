// background.js: the service worker. The ONLY place that will talk to the backend
// (see API.md: "Called by extension/background.js only").
// It POSTs the page details to the backend (BACKEND_URL). Set USE_MOCK = true to
// use made-up answers instead. If the backend is down, slow or wrong, it replies
// "nothing" so the user never sees a false alarm.

importScripts("storage.js"); // allowed-by-user list + 10-minute cache helpers

// One place to change when the real backend moves (local now, Render later).
// If you change the address, also change host_permissions in manifest.json.
const BACKEND_URL = "http://localhost:8000/check";

// true  = use the made-up answers below (no server needed, good for the video)
// false = send a real POST request to BACKEND_URL
const USE_MOCK = false;

// API.md: if the backend doesn't answer within 8 seconds, give up and show nothing.
const TIMEOUT_MS = 8000;

// Fake delay so the content script sees what a real network wait feels like.
const MOCK_DELAY_MS = 800;

// Copied from API.md example 3 (danger), plus v2 fields. reasons_local is null
// because the default language is English; askBackend() fills it in for other languages.
const MOCK_RESPONSE = {
  verdict: "danger",
  claimed_org: "Bank of Example",
  official_domain: "bankofexample.com",
  reasons: [
    "This page says it's Bank of Example, but Bank of Example's real website is bankofexample.com",
    "This address looks like bankofexample.com but is a different website",
    "This website was created 2 days ago",
  ],
  tactics: ["account_frozen_or_locked", "urgency", "asks_for_otp"],
  reasons_local: null,
  language: "en",
};

// TEST DATA ONLY: our own wording of the three mock reasons, so the language
// setting can be tried end to end. Not verified translations (the real backend
// does the translating, see API.md).
const MOCK_TRANSLATIONS = {
  zh: [
    "这个网页说它是Bank of Example，但Bank of Example的真正网站是bankofexample.com",
    "这个网址看起来像bankofexample.com，但其实是另一个网站",
    "这个网站是2天前创建的",
  ],
  ms: [
    "Halaman ini mengaku sebagai Bank of Example, tetapi laman web sebenar Bank of Example ialah bankofexample.com",
    "Alamat ini kelihatan seperti bankofexample.com tetapi ialah laman web yang berbeza",
    "Laman web ini dicipta 2 hari lalu",
  ],
  ta: [
    "இந்தப் பக்கம் தன்னை Bank of Example என்று கூறுகிறது, ஆனால் உண்மையான இணையதளம் bankofexample.com",
    "இந்த முகவரி bankofexample.com போல் தெரிகிறது, ஆனால் வேறு இணையதளம்",
    "இந்த இணையதளம் 2 நாட்களுக்கு முன் உருவாக்கப்பட்டது",
  ],
};

// What we reply when the user has already allowed this site: "safe" = show nothing.
const ALLOWED_RESPONSE = {
  verdict: "safe",
  claimed_org: null,
  official_domain: null,
  reasons: [],
  tactics: [],
  reasons_local: null,
  language: "en",
};

// Returns a Promise that finishes after `ms` milliseconds.
function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

// The made-up backend: an always-"danger" answer after a short fake delay.
async function mockBackend(request) {
  await sleep(MOCK_DELAY_MS);

  const translated = MOCK_TRANSLATIONS[request.language];
  if (!translated) {
    return MOCK_RESPONSE;
  }
  return Object.assign({}, MOCK_RESPONSE, {
    reasons_local: translated,
    language: request.language,
  });
}

const VERDICTS = ["safe", "suspicious", "danger"];

// The real backend: POST the request as JSON and return the parsed answer.
// ANY problem throws an Error with a plain-words message. The listener below
// turns that into "show nothing and log it", and nothing is saved in the cache.
async function realBackend(request) {
  let response;
  try {
    response = await fetch(BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS), // cancels the request after 8 seconds
    });
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("no reply within " + TIMEOUT_MS / 1000 + " seconds");
    }
    throw new Error("could not reach the backend (" + error.message + ")");
  }

  if (!response.ok) {
    throw new Error("backend answered with an error, HTTP " + response.status);
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("no reply within " + TIMEOUT_MS / 1000 + " seconds");
    }
    throw new Error("the reply was not valid JSON");
  }

  if (!data || typeof data !== "object" || !VERDICTS.includes(data.verdict)) {
    throw new Error("the reply did not contain a valid verdict");
  }
  return data;
}

// PRIVACY: never log request.screenshot_b64 or the page text, and never save the
// screenshot anywhere. Only its size is logged.
async function askBackend(request) {
  console.log(
    "Fake Site Guard (background): asking the", USE_MOCK ? "MOCK" : "real backend",
    "| language =", request.language,
    "| screenshot:", request.screenshot_b64 ? Math.round(request.screenshot_b64.length / 1024) + " KB" : "none"
  );
  return USE_MOCK ? mockBackend(request) : realBackend(request);
}

// The order matters:
//   1. User already allowed this site?  -> "safe", don't ask anyone.
//   2. Answered in the last 10 minutes? -> reuse that answer.
//   3. Otherwise ask the backend, then remember the answer.
// If the USER asked for this check (the screenshot button), steps 1 and 2 are
// skipped: they clicked on purpose, so they get a fresh answer.
async function getVerdict(request, sender, userRequested) {
  const hostname = new URL(sender.url || request.url).hostname;
  // The answer's wording depends on the language, so the cache is per site AND language.
  const cacheKey = hostname + "|" + (request.language || "en");

  if (!userRequested) {
    if (await isUserAllowed(hostname)) {
      console.log("Fake Site Guard (background):", hostname, "is allowed by the user, not checking.");
      return ALLOWED_RESPONSE;
    }

    const cached = await getCachedResponse(cacheKey);
    if (cached) {
      console.log("Fake Site Guard (background):", hostname, "answered recently, using cache.");
      return cached;
    }
  }

  console.log("Fake Site Guard (background): asking the backend about", hostname);
  const response = await askBackend(request);
  await saveCachedResponse(cacheKey, response); // the response only, never the screenshot
  return response;
}

// Listen for messages from content scripts.
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message.type === "CHECK_PAGE") {
    getVerdict(message.request, sender, message.userRequested === true)
      .then(sendResponse)
      .catch(function (error) {
        // Fail safely: reply with null so the page stays quiet. Never a false alarm.
        console.log("Fake Site Guard (background): backend problem, showing nothing:", error.message);
        sendResponse(null);
      });
    return true; // IMPORTANT: we will reply later, so keep the channel open
  }

  if (message.type === "ALLOW_SITE") {
    // The user clicked "continue anyway". We take the hostname from the tab
    // Chrome says sent the message, not from the message itself.
    addAllowedDomain(new URL(sender.url).hostname)
      .then(function () { sendResponse({ ok: true }); })
      .catch(function (error) {
        console.log("Fake Site Guard (background): could not save allowed site", error);
        sendResponse({ ok: false });
      });
    return true;
  }

  return false; // not our message; we won't reply
});

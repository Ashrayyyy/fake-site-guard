// popup.js: the settings popup.
//   1. Language choice, saved in chrome.storage.local under "language".
//   2. "Check this page with a screenshot": the ONLY place a screenshot is ever taken.
//
// PRIVACY RULES for the screenshot (PLAN.md "Screenshot rules"):
//   - Taken only inside the button's click handler, never automatically.
//   - The page itself decides if it is allowed (trusted page? anything typed in?).
//   - Shrunk to ~800 px wide JPEG before it leaves this file.
//   - Kept only in local variables: never saved, never logged (only its size).

const LANGUAGES = ["en", "zh", "ms", "ta"];
const TARGET_WIDTH = 800;   // pixels wide after shrinking
const JPEG_QUALITY = 0.6;   // "medium". The standard canvas scale is 0 to 1.

const checkButton = document.getElementById("check");
const statusLine = document.getElementById("status");

// ---------- Language setting ----------

async function loadLanguage() {
  const stored = await chrome.storage.local.get("language");
  const chosen = LANGUAGES.includes(stored.language) ? stored.language : "en";
  document.querySelector('input[name="language"][value="' + chosen + '"]').checked = true;
}

document.querySelectorAll('input[name="language"]').forEach(function (radio) {
  radio.addEventListener("change", function () {
    chrome.storage.local.set({ language: radio.value });
  });
});

// ---------- Screenshot ----------

function setStatus(text) {
  statusLine.textContent = text; // textContent only
}

// Shrinks a data URL picture to about 800 px wide and returns it as plain
// base64 text (the part after "data:image/jpeg;base64,").
async function shrinkToBase64(dataUrl) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();

  const scale = Math.min(1, TARGET_WIDTH / image.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);

  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff"; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const jpegUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  return jpegUrl.slice(jpegUrl.indexOf(",") + 1);
}

// Plain-words messages for each reason the page can refuse.
const REFUSALS = {
  trusted: "This is a trusted website, so no picture was taken or sent.",
  filled: "Something is already typed on this page, so no picture was taken. Clear it and try again.",
  error: "We can't check this page. Try a normal website page.",
  reload: "Please reload this page (press F5), then try again.",
  unavailable: "Our checking service did not answer, so nothing was checked and no warning is shown.",
};

async function checkWithScreenshot() {
  checkButton.disabled = true;
  setStatus("Checking…");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Step 1: ask the page whether a picture is allowed. It checks that the site
    // is not trusted and that no input box has anything typed in.
    let ready;
    try {
      ready = await chrome.tabs.sendMessage(tab.id, { type: "SCREENSHOT_PREPARE" });
    } catch (error) {
      console.log("Fake Site Guard: could not reach the page:", error.message);
      // "Receiving end does not exist" = no content script in this tab yet. That
      // happens for tabs opened before the extension was added or refreshed.
      const noContentScript = String(error.message).includes("Receiving end does not exist");
      setStatus(noContentScript ? REFUSALS.reload : REFUSALS.error);
      return;
    }
    if (!ready || !ready.ok) {
      setStatus(REFUSALS[ready && ready.reason] || REFUSALS.error);
      return;
    }

    // Step 2: take the picture. This line only runs because the user clicked.
    let dataUrl;
    try {
      dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    } catch (error) {
      console.log("Fake Site Guard: capture was refused:", error.message);
      setStatus("Chrome did not allow a picture of this page.");
      return;
    }

    // Step 3: shrink it, then hand it to the page. Nothing is saved anywhere.
    const screenshotB64 = await shrinkToBase64(dataUrl);
    dataUrl = null;
    console.log("Fake Site Guard: screenshot ready,", Math.round(screenshotB64.length / 1024), "KB of text");

    const result = await chrome.tabs.sendMessage(tab.id, {
      type: "SCREENSHOT_SUBMIT",
      screenshot_b64: screenshotB64,
    });

    if (!result || !result.ok) {
      setStatus(REFUSALS[result && result.reason] || REFUSALS.error);
    } else if (result.verdict === "safe") {
      setStatus("We checked this page and found no warning signs.");
    } else {
      setStatus("Done. A warning is shown on the page.");
    }
  } catch (error) {
    console.log("Fake Site Guard: screenshot check failed:", error);
    setStatus(REFUSALS.error);
  } finally {
    checkButton.disabled = false;
  }
}

checkButton.addEventListener("click", checkWithScreenshot);
loadLanguage();

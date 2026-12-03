# extension/

The Chrome extension (Manifest V3, JavaScript). Owner: **Ashray**.

What goes here:

- `manifest.json`: describes the extension to Chrome (name, permissions, which scripts run).
- `content.js`: runs inside each web page. Checks the local trusted list, decides if a page is worth checking, collects the URL, title and trimmed text (never what the user typed), and shows the warning screen.
- `background.js`: the service worker. The only part that talks to the backend (`POST /check`, see `../API.md`).
- `trusted_domains.json`: the local trusted list. Must match the backend's `official_sites.json`.
- `popup.html` / `popup.js`: settings popup (language choice, "Check this page with a screenshot" button).

To try it: open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick this folder.

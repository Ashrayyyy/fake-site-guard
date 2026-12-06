# test-sites/

Safe, made-up demo websites for testing and the demo video. Owner: **Ashray**.

**Safety rules:**

- Only made-up organizations: Bank of Example, ExamplePass (stand-in for Singpass), Example Revenue Authority. Never copy a real organization's name, logo, text or design.
- These pages run **only on our own computers** (`python -m http.server 8080` plus the hosts file pointing addresses to `127.0.0.1`). Never upload them to Render, GitHub Pages or any public site.
- Never visit real scam sites for testing.
- The forms send nothing anywhere (no `action`, the buttons do nothing). Still, **never type a real password or ID number into them**. Use made-up values.

## The pages

| Folder | What it is |
|---|---|
| `bank-of-example/` | Login page for the made-up Bank of Example (username, password, a button that does nothing). |
| `blog/` | An ordinary blog with no password field and no bank wording. It should stay quiet. |
| `bank-of-example-image-only/` | The same kind of login page, but the name "Bank of Example" is only inside `banner.svg`. It is not in the title, the page text, the alt text or the comments. Tests the screenshot check. |
| `examplepass/` | Login page for the made-up ID provider ExamplePass (NRIC / FIN and password). |
| `example-revenue/` | "Your refund is frozen, call 000-000 within 24 hours". Has **no** login form. |

One folder can be shown under **several addresses**, because the server returns the same files whatever name you used to reach it. That is how one `examplepass/` folder plays both the real and the fake provider.

## Run them

1. Add the addresses to your hosts file (see below), once.
2. In a terminal:

   ```
   cd fake-site-guard\test-sites
   python -m http.server 8080 --bind 127.0.0.1
   ```

   `--bind 127.0.0.1` means only your own computer can reach the server, not other people on the same Wi-Fi. Leave the window open. Press `Ctrl+C` to stop.
3. Open the addresses below in Chrome, with the extension loaded. Always include `:8080`.

## Which address for which test

| Page | Address | What should happen |
|---|---|---|
| Real Bank of Example | `http://bankofexample.com:8080/bank-of-example/` | **Nothing.** Trusted address, skipped. |
| Fake bank (lookalike address) | `http://bankofexample-secure-login.com:8080/bank-of-example/` | Warning (`danger`). |
| Fake bank (typo address, "rn" looks like "m") | `http://bankofexarnple.com:8080/bank-of-example/` | Warning (`danger`). |
| Real ExamplePass | `http://examplepass.com:8080/examplepass/` | **Nothing.** Trusted. |
| Fake ExamplePass | `http://examplepass-login.com:8080/examplepass/` | Warning (`danger`). |
| Real Example Revenue | `http://example-revenue.com:8080/example-revenue/` | **Nothing.** Trusted. |
| No-login refund scam | `http://example-revenue-refund.com:8080/example-revenue/` | Warning (`danger`, lookalike of `example-revenue.com`). |
| Normal blog | `http://localhost:8080/blog/` | **Nothing.** Not even checked. |
| Image-only fake bank | `http://bankofexample-secure-login.com:8080/bank-of-example-image-only/` | Warning (see the note below), then try the popup's screenshot button. |

Until the real backend is connected, the extension's mock answers "danger" for every page it decides to check, so "what should happen" above is what the **real** backend should do.

### Note on the image-only test (read this before you rely on it)

The image-only page is meant to show what the **AI** adds, but two things in the address can give the name away or trigger the rules instead:

- At `bankofexample-secure-login.com` the plain-code lookalike rule already says `danger`, so the AI makes no difference. For a fair AI test, serve the page at a neutral address, for example `secure-account-portal.com` (the optional line in the hosts block).
- The folder name `bank-of-example-image-only` is part of the address, and the address is sent to the backend. For a fully clean test, copy the folder to a neutral name such as `test-sites/portal/` and open `http://secure-account-portal.com:8080/portal/`.

## The hosts file

The hosts file is a plain text list on your computer that says "this name means this address", and it is checked **before** the internet's directory (DNS). A line like `127.0.0.1 bankofexample.com` makes your computer open the page from itself (`127.0.0.1` always means "this computer") whenever you type `bankofexample.com`. It changes things **only on this computer**, so it doesn't matter if a real website happens to use one of these names. While the lines are in the file, you can't reach the real sites with those names, so remove them afterwards.

### Add the lines (once)

1. Press the Windows key, type `Notepad`, right-click it and choose **Run as administrator**.
2. In Notepad: **File → Open**, paste `C:\Windows\System32\drivers\etc\hosts`, and set the file filter (bottom right) to **All files**. Open `hosts`.
3. (Recommended) Before editing, make a backup. In an **administrator** terminal: `copy C:\Windows\System32\drivers\etc\hosts C:\Windows\System32\drivers\etc\hosts.backup`
4. Go to the very end of the file and add this block exactly:

   ```
   # --- Fake Site Guard test sites (REMOVE AFTER THE HACKATHON) ---
   127.0.0.1 bankofexample.com
   127.0.0.1 bankofexample-secure-login.com
   127.0.0.1 bankofexarnple.com
   127.0.0.1 examplepass.com
   127.0.0.1 examplepass-login.com
   127.0.0.1 example-revenue.com
   127.0.0.1 example-revenue-refund.com
   127.0.0.1 secure-account-portal.com
   # --- end Fake Site Guard test sites ---
   ```

   (`secure-account-portal.com` is optional, for the clean image-only test.)
5. **File → Save.** If Windows says access is denied, Notepad was not opened as administrator: close it and start again from step 1.
6. Flush the name cache: in a terminal run `ipconfig /flushdns`. Then fully restart Chrome (or open `chrome://net-internals/#dns` and click **Clear host cache**).

If Windows Security warns that the hosts file changed, that is normal for this kind of edit. Allow it, because the change is yours.

### Undo it after the hackathon

1. Open Notepad as administrator and open the hosts file again, as above.
2. Delete every line from `# --- Fake Site Guard test sites` to `# --- end Fake Site Guard test sites ---`, including both comment lines. Save.
3. Run `ipconfig /flushdns` and restart Chrome.
4. Check: open the real `https://example.com` (or any site). If something odd remains, restore the backup: `copy C:\Windows\System32\drivers\etc\hosts.backup C:\Windows\System32\drivers\etc\hosts` (administrator terminal).

## If Chrome complains

- **"This site can't be reached":** the server is not running, or you left out `:8080`.
- **Chrome upgrades the address to `https://` or shows a "Not secure / connection" page:** type the full `http://` address, and if Chrome offers to continue to the site, accept. These local pages have no HTTPS.
- **The extension does nothing:** reload the page after refreshing the extension, and check you are not on a trusted address.
- **The old page keeps showing:** hard-reload with `Ctrl+Shift+R`.

## Screenshots for the evaluation

Put one screenshot per page in `screenshots/` (made on Dec 5, Step 7b).

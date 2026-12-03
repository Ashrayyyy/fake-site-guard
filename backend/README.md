# backend/

The Python backend (FastAPI). Owner: **teammate**.

What goes here:

- `main.py`: the FastAPI app with the `POST /check` endpoint (format in `../API.md`).
- `official_sites.json`: verified official domains for Singapore organizations plus our made-up demo organizations. Every real domain is checked by hand.
- The checks: official domain, lookalike (rapidfuzz), domain age (WHOIS), one Gemini call, then plain-code verdict rules (see `../PLAN.md`).
- `requirements.txt`: the Python packages to install.
- `.env`: holds the Gemini API key. **Never commit it** (it's in `.gitignore`).

Setup and run instructions will be added here as the backend is built (create a venv, `pip install -r requirements.txt`, run with uvicorn, open `http://localhost:8000/docs`).

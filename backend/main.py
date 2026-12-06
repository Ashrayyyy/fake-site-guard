from pydantic import BaseModel, Field
from typing import Optional, List, Literal
from fastapi import FastAPI
from pathlib import Path
import json
import tldextract
from main import find_org_from_url

app = FastAPI()

SITES_PATH = Path(__file__).parent / "official_sites.json"

class CheckRequest(BaseModel):
    url: str
    title: str
    text: str
    has_password_field: bool
    form_hints: List[str] = Field(default_factory=list)
    screenshot_b64: Optional[str] = None
    language: Literal["en", "zh", "ms", "ta"] = "en"
    mode: Literal["full", "rules_only"] = "full"


class CheckResponse(BaseModel):
    verdict: Literal["safe", "suspicious", "danger"]
    claimed_org: Optional[str] = None
    official_domain: Optional[str] = None
    reasons: List[str] = Field(default_factory=list)
    tactics: List[str] = Field(default_factory=list)
    reasons_local: Optional[List[str]] = None
    language: Optional[str] = None

@app.get("/")
def read_root():
    return {"status": "Fake Site Guard backend is running"}

@app.post("/check")
def check(request: CheckRequest) -> CheckResponse:
    # For now, hard-code the "danger" example from API.md
    return CheckResponse(
        verdict="danger",
        claimed_org="Bank of Example",
        official_domain="bankofexample.com",
        reasons=[
            "This page says it's Bank of Example, but Bank of Example's real website is bankofexample.com",
            "This address looks like bankofexample.com but is a different website",
            "This website was created 2 days ago"
        ],
        tactics=["account_frozen_or_locked", "urgency", "asks_for_otp"],
        reasons_local=None,
        language="en"
    )

def load_official_sites():
    with open(SITES_PATH, encoding="utf-8") as f:
        return json.load(f)


OFFICIAL_SITES = load_official_sites()

ORG_LOOKUP = {}
for org in OFFICIAL_SITES["organizations"]:
    for label in [org["name"]] + org["aliases"]:
        ORG_LOOKUP[label.lower()] = org

def find_org_from_url(url: str) -> Optional[dict]:
    """
    Returns the organization dict from official_sites.json if the URL
    matches an official domain (including subdomains) or the .gov.sg suffix rule.
    Returns None otherwise.
    """
    # 1. Extract parts with tldextract
    ext = tldextract.extract(url)
    registered_domain = ext.registered_domain  # e.g. "bankofexample.com"
    suffix = ext.suffix  # e.g. "com", "gov.sg"

    # 2. Check regular official domains (exact match on registered_domain)
    for org in OFFICIAL_SITES["organizations"]:
        for official_domain in org.get("official_domains", []):
            if registered_domain == official_domain:
                return org

    # 3. Check Singapore government suffix rule
    if suffix == "gov.sg":
        for org in OFFICIAL_SITES["organizations"]:
            if org.get("type") == "government" and org.get("suffix_rule") == ".gov.sg":
                return org

    # 4. No match
    return None

tests = [
    ("https://bankofexample.com/login", "Bank of Example"),
    ("https://login.bankofexample.com", "Bank of Example"),
    ("https://bankofexample.com.evil-site.xyz", None),
    ("https://bankofexample-secure-login.com", None),
    ("https://example.gov.sg", "Singapore Government"),
    ("https://sub.example.gov.sg", "Singapore Government"),
    ("https://something.gov.sg.evil-site.xyz", None),
    ("https://gov-sg-login.com", None),
]

for url, expected in tests:
    result = find_org_from_url(url)
    name = result["name"] if result else None
    status = "✓" if name == expected else "✗"
    print(f"{status} {url} -> {name} (expected: {expected})")
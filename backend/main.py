from pydantic import BaseModel, Field
from typing import Optional, List, Literal, Tuple
from fastapi import FastAPI
from pathlib import Path
import json
import tldextract
from rapidfuzz import fuzz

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


def find_lookalike(registered_domain: str, threshold: int = 85) -> Optional[Tuple[dict, int]]:
    """
    Check if a registered domain looks similar to any official domain.
    Returns (org_dict, similarity_score) if a match is found above threshold, else None.
    
    Only compares against organizations that have verified official_domains.
    Uses two rapidfuzz scorers:
    - WRatio: catches misspellings (bankofexarnple.com vs bankofexample.com)
    - partial_ratio: catches brand + extra words (bankofexample-secure-login.com)
    """
    # Ignore very short domains to avoid false positives (like apple.com matching bankofexample.com)
    if len(registered_domain) < 10:
        return None

    best_match = None
    best_score = 0
    best_org = None

    for org in OFFICIAL_SITES["organizations"]:
        for official_domain in org.get("official_domains", []):
            # Skip empty domains (unverified real orgs)
            if not official_domain:
                continue
            
            # Skip if the domain is an exact match (exact match is handled by find_org_from_url)
            if registered_domain == official_domain:
                continue
            
            # Score 1: WRatio for misspellings
            score1 = fuzz.WRatio(registered_domain, official_domain)
            # Score 2: partial_ratio for brand + extra words
            score2 = fuzz.partial_ratio(registered_domain, official_domain)
            
            # Use the higher of the two scores
            score = max(score1, score2)
            
            if score > best_score:
                best_score = score
                best_match = official_domain
                best_org = org

    if best_score >= threshold and best_org:
        return (best_org, best_score)
    return None
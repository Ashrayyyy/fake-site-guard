from pydantic import BaseModel, Field
from typing import Optional, List, Literal
from fastapi import FastAPI
from pathlib import Path
import json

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
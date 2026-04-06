import json
import time
import logging
from typing import List, Optional, Union

import httpx
from openai import OpenAI

from app.core.config import get_settings

logger = logging.getLogger(__name__)

TINYFISH_BASE_URL = "https://agent.tinyfish.ai/v1"


def generate_search_plan(query: str) -> dict:
    """Use OpenAI to convert a natural language lead query into a URL + TinyFish goal."""
    settings = get_settings()
    client = OpenAI(api_key=settings.openai_api_key)

    response = client.chat.completions.create(
        model="gpt-4o",
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a lead-generation assistant. Given a user's description of the leads they want, "
                    "produce a JSON object with two fields:\n"
                    '  "url": a Google search URL or directory URL that is a good starting point to find these leads\n'
                    '  "goal": a detailed instruction for a web scraping agent. The goal MUST include these steps:\n'
                    "    1. Visit the starting URL and collect a list of people/leads (name, company, job title, website).\n"
                    "    2. For EACH person found, do a Google search like: \"<person name> <company name> email\" or "
                    "visit their company website's team/about page to find their email address.\n"
                    "    3. Also check the person's LinkedIn, Twitter/X bio, or personal website if found — "
                    "emails are often listed there.\n"
                    "    4. Return final results as a JSON array of objects with keys: "
                    "name, email, company, job_title, website, phone.\n"
                    "    The agent should try hard to find an email for every lead. If it truly cannot find one, "
                    "set email to null.\n\n"
                    "Return ONLY valid JSON, no markdown fences."
                ),
            },
            {
                "role": "user",
                "content": query,
            },
        ],
        max_tokens=1024,
    )

    text = response.choices[0].message.content or "{}"
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

    return json.loads(text)


def start_async_run(url: str, goal: str) -> str:
    """Start a TinyFish async automation run, return the run_id."""
    settings = get_settings()

    response = httpx.post(
        f"{TINYFISH_BASE_URL}/automation/run-async",
        headers={
            "X-API-Key": settings.tinyfish_api_key,
            "Content-Type": "application/json",
        },
        json={"url": url, "goal": goal},
        timeout=30.0,
    )
    response.raise_for_status()
    data = response.json()
    return data["run_id"]


def poll_run(run_id: str, max_wait: float = 900.0) -> dict:
    """Poll a TinyFish run with exponential backoff until it completes, fails, or is cancelled.

    Starts at 5s intervals, backs off to a max of 30s between polls.
    Total wait capped at max_wait (default 15 minutes).
    """
    settings = get_settings()
    terminal_statuses = {"COMPLETED", "FAILED", "CANCELLED"}

    interval = 5.0
    max_interval = 30.0
    elapsed = 0.0

    while elapsed < max_wait:
        response = httpx.get(
            f"{TINYFISH_BASE_URL}/runs/{run_id}",
            headers={"X-API-Key": settings.tinyfish_api_key},
            timeout=15.0,
        )
        response.raise_for_status()
        data = response.json()

        if data.get("status") in terminal_statuses:
            return data

        logger.debug("TinyFish run %s still %s after %.0fs", run_id, data.get("status"), elapsed)
        time.sleep(interval)
        elapsed += interval
        interval = min(interval * 1.5, max_interval)

    raise TimeoutError(f"TinyFish run {run_id} did not complete within {max_wait:.0f}s")


def _normalize_lead(item: dict) -> Optional[dict]:
    """Extract a normalized lead dict from a raw item, returning None if empty."""
    lead = {
        "name": item.get("name") or item.get("full_name") or item.get("Name"),
        "email": item.get("email") or item.get("email_address") or item.get("Email"),
        "company": (
            item.get("company") or item.get("organization")
            or item.get("company_name") or item.get("Company")
        ),
        "job_title": (
            item.get("job_title") or item.get("title") or item.get("position")
            or item.get("role") or item.get("Job Title") or item.get("Title")
        ),
        "website": (
            item.get("website") or item.get("url") or item.get("company_website")
            or item.get("Website") or item.get("company_url")
        ),
        "phone": item.get("phone") or item.get("phone_number") or item.get("telephone") or item.get("Phone"),
    }
    if lead["name"] or lead["email"] or lead["company"]:
        return lead
    return None


def _extract_list_from_obj(obj: dict) -> list:
    """Find the first list value inside a dict that looks like lead data."""
    for key in ("leads", "results", "contacts", "people", "data",
                "Leads", "Results", "Contacts", "People", "Data",
                "items", "records", "entries"):
        if key in obj and isinstance(obj[key], list):
            return obj[key]
    for val in obj.values():
        if isinstance(val, list) and len(val) > 0:
            return val
    return []


def parse_leads_from_result(result: Optional[Union[dict, list, str]]) -> List[dict]:
    """Parse TinyFish result into a list of lead dicts."""
    if result is None:
        return []

    if isinstance(result, str):
        try:
            result = json.loads(result)
        except json.JSONDecodeError:
            pass

    if isinstance(result, list):
        leads_list = result
    elif isinstance(result, dict):
        leads_list = _extract_list_from_obj(result)
        if not leads_list:
            leads_list = [result]
    else:
        return []

    parsed = []
    for item in leads_list:
        if not isinstance(item, dict):
            continue
        lead = _normalize_lead(item)
        if lead:
            parsed.append(lead)

    return parsed


def extract_leads_with_llm(raw_text: str) -> List[dict]:
    """Use OpenAI to extract structured leads from raw/unstructured TinyFish output."""
    settings = get_settings()
    client = OpenAI(api_key=settings.openai_api_key)

    truncated = raw_text[:8000]

    response = client.chat.completions.create(
        model="gpt-4o",
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a data extraction assistant. The user will provide raw text output from a web scraping agent. "
                    "Extract every person/lead you can find and return a JSON array of objects. "
                    "Each object should have these keys (use null for missing values): "
                    "name, email, company, job_title, website, phone.\n\n"
                    "Return ONLY a valid JSON array. If no leads can be found, return []."
                ),
            },
            {"role": "user", "content": truncated},
        ],
        max_tokens=4096,
    )

    text = response.choices[0].message.content or "[]"
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

    try:
        items = json.loads(text)
    except json.JSONDecodeError:
        logger.warning("LLM lead extraction returned invalid JSON: %s", text[:200])
        return []

    if not isinstance(items, list):
        items = [items] if isinstance(items, dict) else []

    parsed = []
    for item in items:
        if isinstance(item, dict):
            lead = _normalize_lead(item)
            if lead:
                parsed.append(lead)
    return parsed


def search_leads(query: str) -> dict:
    """
    Full pipeline: generate search plan -> run TinyFish -> poll -> parse results.
    Falls back to LLM extraction when structured parsing finds nothing.
    Returns {"run_id": str, "leads": list[dict], "source_url": str}.
    """
    plan = generate_search_plan(query)
    url = plan.get("url", "")
    goal = plan.get("goal", "")

    if not url or not goal:
        raise ValueError("OpenAI did not produce a valid search plan")

    logger.info("TinyFish search: url=%s goal=%s", url, goal[:100])

    run_id = start_async_run(url, goal)
    logger.info("TinyFish run started: %s", run_id)

    result = poll_run(run_id)

    if result.get("status") != "COMPLETED":
        error_msg = "unknown error"
        if result.get("error"):
            error_msg = result["error"].get("message", str(result["error"]))
        raise RuntimeError(f"TinyFish run failed: {error_msg}")

    raw_result = result.get("result")
    logger.info("TinyFish raw result type=%s preview=%s", type(raw_result).__name__, str(raw_result)[:500])

    leads = parse_leads_from_result(raw_result)

    if not leads and raw_result:
        raw_text = raw_result if isinstance(raw_result, str) else json.dumps(raw_result)
        logger.info("Structured parsing found 0 leads, falling back to LLM extraction")
        leads = extract_leads_with_llm(raw_text)

    logger.info("Final lead count: %d", len(leads))
    return {"run_id": run_id, "leads": leads, "source_url": url}

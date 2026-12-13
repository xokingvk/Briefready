"""BriefReady production API: Gemini template generation + file-based submission storage + Admin API."""
import os
from pathlib import Path
from dotenv import load_dotenv

# Load local BACKEND/.env (and any CWD .env) during development; Render supplies env vars directly.
load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv()

import re
import time
import json
import hmac
import base64
import hashlib
import random
import threading
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

from google import genai
from google.genai import types
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response, StreamingResponse
from pydantic import BaseModel, Field, field_validator, model_validator

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
TEXT_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None
if not GEMINI_API_KEY:
    print("[BriefReady] Warning: GEMINI_API_KEY is not set. Template generation is disabled until configured.")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

try:
    from .question_service import (
        build_structured_requirements,
        format_category_display,
        format_features_list,
        generate_dynamic_questions,
    )
    from .template_job_service import (
        DEFAULT_GEMINI_WORKERS,
        get_template_job_snapshot,
        iter_job_sse_events,
        retry_failed_template_slot,
        start_or_resume_template_job,
    )
    from .pdf_receipt_service import generate_submission_receipt_pdf
    from .admin_service import (
        SUBMISSION_STORAGE_DIR,
        compute_dashboard_stats,
        generate_and_store_summary,
        get_saved_template_html,
        get_storage_status,
        get_submission_by_reference_id,
        get_submission_for_receipt,
        list_all_submissions,
        render_fallback_submission_svg,
        resolve_submission_image_path,
        save_submission,
        update_submission_delivery_status,
    )
except ImportError:
    from question_service import (
        build_structured_requirements,
        format_category_display,
        format_features_list,
        generate_dynamic_questions,
    )
    from template_job_service import (
        DEFAULT_GEMINI_WORKERS,
        get_template_job_snapshot,
        iter_job_sse_events,
        retry_failed_template_slot,
        start_or_resume_template_job,
    )
    from pdf_receipt_service import generate_submission_receipt_pdf
    from admin_service import (
        SUBMISSION_STORAGE_DIR,
        compute_dashboard_stats,
        generate_and_store_summary,
        get_saved_template_html,
        get_storage_status,
        get_submission_by_reference_id,
        get_submission_for_receipt,
        list_all_submissions,
        render_fallback_submission_svg,
        resolve_submission_image_path,
        save_submission,
        update_submission_delivery_status,
    )

import re
import time
import json
import html as html_lib
import random
from concurrent.futures import ThreadPoolExecutor, as_completed


def _extract_json(text):
    """Extract a JSON object even if Gemini wraps it in Markdown fences."""
    text = (text or "").strip()
    text = re.sub(r"\A```(?:json)?\s*|\s*```\Z", "", text, flags=re.IGNORECASE).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("Gemini did not return a valid JSON object for the design directions.")
    return json.loads(text[start:end + 1])


def _is_retryable_gemini_error(exc):
    message = str(exc).lower()
    return any(token in message for token in (
        "429", "resource_exhausted", "rate limit", "too many requests",
        "503", "service unavailable", "unavailable", "deadline exceeded",
        "temporarily unavailable", "internal server error"
    ))


def _retry_wait(attempt):
    # Bounded exponential backoff with small jitter.
    return min(90, 15 * (2 ** attempt)) + random.uniform(0, 2)


def generate_design_directions(project_brief, max_retries=4):
    """Ask Gemini to invent five distinct design directions suited to this brief."""
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is not configured on the backend.")
    prompt = f"""
You are an expert brand strategist and senior UI/UX designer.
Analyse the project brief and propose exactly FIVE distinct website design directions.

PROJECT BRIEF:
{project_brief}

Return ONLY a valid JSON object in this exact structure:
{{
  "design_directions": [
    {{
      "name": "Short memorable template name",
      "style": "A clear visual design direction",
      "description": "A concise explanation of the visual approach and why it suits this project"
    }}
  ]
}}

Rules:
- Return exactly five directions.
- Make all five genuinely different in layout, visual identity, typography, mood and component treatment.
- Tailor the directions to the actual business, audience and goals in the brief.
- Do not blindly reuse generic categories such as minimalist, luxury or corporate unless they genuinely suit the brief.
- Use concise names (2–5 words).
- Do not include Markdown fences or text outside the JSON.
"""
    for attempt in range(max_retries):
        try:
            try:
                response = client.models.generate_content(
                    model=TEXT_MODEL,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json"
                    ),
                )
            except TypeError:
                response = client.models.generate_content(model=TEXT_MODEL, contents=prompt)
            data = _extract_json(response.text)
            directions = data.get("design_directions")
            if not isinstance(directions, list) or len(directions) != 5:
                raise ValueError("Gemini must return exactly five design directions.")

            cleaned = []
            for item in directions:
                if not isinstance(item, dict):
                    raise ValueError("A design direction was not a JSON object.")
                name = str(item.get("name", "")).strip()
                style = str(item.get("style", "")).strip()
                description = str(item.get("description", "")).strip()
                if not name or not style or not description:
                    raise ValueError("Each design direction needs a name, style and description.")
                cleaned.append({
                    "name": name[:80],
                    "style": style[:240],
                    "description": description[:500]
                })
            return cleaned
        except Exception as exc:
            if _is_retryable_gemini_error(exc) and attempt < max_retries - 1:
                wait_seconds = _retry_wait(attempt)
                print(f"Style planning temporarily unavailable; retrying in {wait_seconds:.1f}s...")
                time.sleep(wait_seconds)
            else:
                raise


def generate_single_template(project_brief, index, direction, max_retries=4):
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is not configured on the backend.")
    prompt = f"""
You are a senior UI/UX designer and frontend developer.
Create a complete, polished, responsive website homepage as a standalone HTML document.

PROJECT BRIEF:
{project_brief}

YOUR ASSIGNED DESIGN DIRECTION:
Name: {direction['name']}
Visual style: {direction['style']}
Design rationale: {direction['description']}

Requirements:
- Return a complete HTML document beginning with <!DOCTYPE html>.
- Put all CSS inside a <style> element.
- Use semantic HTML and responsive CSS.
- Include navigation, a strong hero section, relevant content sections,
  clear call-to-action buttons, and a footer.
- Use realistic copy, labels and content relevant to the project brief, not lorem ipsum.
- Make the visual identity clearly match the assigned design direction.
- Make this version visually distinct; do not produce a generic template.
- Use CSS gradients, shapes, inline SVG, or well-designed visual placeholders where appropriate.
- Do not call image-generation services.
- Do not use external JavaScript libraries or frameworks.
- Add small vanilla JavaScript interactions only where useful.
- Ensure the page works as a standalone HTML document.
- Return ONLY HTML source code, without Markdown fences or explanations.
"""
    for attempt in range(max_retries):
        try:
            response = client.models.generate_content(model=TEXT_MODEL, contents=prompt)
            website_html = (response.text or "").strip()
            website_html = re.sub(
                r"\A```(?:html)?\s*|\s*```\Z", "", website_html, flags=re.IGNORECASE
            ).strip()
            lowered = website_html.lower()
            if "<html" not in lowered or "<body" not in lowered:
                raise ValueError(f"Template {index} did not contain a complete HTML page.")
            return {
                "id": index,
                "name": direction["name"],
                "style": direction["style"],
                "description": direction["description"],
                "html": website_html
            }
        except Exception as exc:
            if _is_retryable_gemini_error(exc) and attempt < max_retries - 1:
                wait_seconds = _retry_wait(attempt)
                print(f"Template {index} temporarily unavailable; retrying in {wait_seconds:.1f}s...")
                time.sleep(wait_seconds)
            else:
                raise


def generate_templates(project_brief, max_workers=None):
    """Generate five website templates using bounded parallel Gemini requests."""
    if not isinstance(project_brief, str) or not project_brief.strip():
        raise ValueError("Please provide a non-empty project brief.")

    if max_workers is None:
        max_workers = DEFAULT_GEMINI_WORKERS

    print("Analysing your brief and planning five design directions...")
    directions = generate_design_directions(project_brief)
    print("\nGemini proposed these design directions:")
    for i, direction in enumerate(directions, start=1):
        print(f"{i}. {direction['name']}: {direction['style']}")
        print(f"   {direction['description']}")

    templates_by_index = {}
    worker_count = min(max(1, int(max_workers)), len(directions))
    print(f"\nGenerating {len(directions)} websites using {worker_count} parallel workers...")

    with ThreadPoolExecutor(max_workers=worker_count) as executor:
        future_to_index = {
            executor.submit(generate_single_template, project_brief, index, direction): index
            for index, direction in enumerate(directions, start=1)
        }
        for future in as_completed(future_to_index):
            index = future_to_index[future]
            template = future.result()
            templates_by_index[index] = template
            print(f"Website {index}/5 completed: {template['name']} ({len(template['html'])} HTML characters)")

    templates = [templates_by_index[index] for index in sorted(templates_by_index)]
    if len(templates) != 5:
        raise RuntimeError(f"Expected five templates, generated {len(templates)}.")
    print("\nAll five website templates generated successfully!")
    return templates

print("BriefReady dynamic HTML generation engine is ready!")

# Firebase Firestore storage startup check (singleton initialization)
startup_storage_status = get_storage_status()
if startup_storage_status.get("warning"):
    print(f"[BriefReady] Warning: {startup_storage_status['warning']}")
else:
    print(f"Firebase Firestore storage ready (collection: '{startup_storage_status.get('collection', 'submissions')}').")


app = FastAPI(title="BriefReady API", version="2.1.0")

# Production Vercel origin + local Vite development origins.
# Additional comma-separated origins can be supplied via FRONTEND_ORIGINS on Render.
DEFAULT_ALLOWED_ORIGINS = [
    "https://briefready-teal-xi.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]


def _parse_allowed_origins(raw_value: str | None) -> list[str]:
    origins = list(DEFAULT_ALLOWED_ORIGINS)
    if raw_value:
        for token in re.split(r"[,\s]+", raw_value.strip()):
            cleaned = token.strip().strip("\"'").rstrip("/")
            if cleaned and cleaned != "*" and cleaned not in origins:
                origins.append(cleaned)
    return origins


allowed_origins = _parse_allowed_origins(os.getenv("FRONTEND_ORIGINS"))
frontend_origin_regex = os.getenv("FRONTEND_ORIGIN_REGEX", "").strip() or None
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=frontend_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Temporary cache for the five generated templates, keyed by frontend session_id.
GENERATED_TEMPLATES_CACHE = {}
CACHE_LOCK = threading.Lock()
MAX_CACHED_SESSIONS = 100


class BriefRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    project_idea: str = Field(min_length=1, max_length=5000)
    answers: dict[str, Any] = Field(default_factory=dict)
    ai_questions: list[dict[str, Any]] = Field(default_factory=list, max_length=10)
    ai_answers: dict[str, Any] | list[dict[str, Any]] = Field(default_factory=dict)

    @field_validator("project_idea")
    @classmethod
    def project_idea_not_blank(cls, value):
        if not value.strip():
            raise ValueError("Project description cannot be empty.")
        return value.strip()


def build_complete_brief(request: BriefRequest) -> str:
    answers = request.answers or {}
    structured = build_structured_requirements(
        project_idea=request.project_idea,
        answers=answers,
        ai_questions=request.ai_questions,
        ai_answers=request.ai_answers,
    )
    overview = structured["project_overview"]
    design = structured["design_preferences"]
    colors = design["color_scheme"]
    features = structured["requested_sections"]
    discovery = structured["ai_discovery_answers"]

    discovery_block = (
        "\n".join(
            f"- {item['question']}: {item['display_answer']}"
            for item in discovery
            if not item.get("skipped")
        )
        if discovery
        else "No follow-up answers recorded."
    )
    if not discovery_block.strip():
        discovery_block = "Follow-up questions were skipped by user."

    legacy_audience = overview.get("target_audience")
    audience_line = (
        f"\nTARGET AUDIENCE:\n{legacy_audience}\n"
        if legacy_audience
        else ""
    )

    return f"""
PROJECT DESCRIPTION:
{overview['original_idea']}

PROJECT NAME:
{overview['project_name']}

BUSINESS CATEGORY:
{overview['website_category']}
{audience_line}
VISUAL STYLE:
{design['visual_style']}

BRAND COLOURS:
Palette: {colors.get('name', 'Not specified')}
Primary: {colors.get('primary', 'Not specified')}
Secondary: {colors.get('secondary', 'Not specified')}

REQUESTED HOMEPAGE SECTIONS & FEATURES:
{', '.join(str(item) for item in features) if features else 'Not specified'}

PROJECT DISCOVERY ANSWERS:
{discovery_block}

IMPORTANT:
Respect the supplied brand colours, project identity, discovery answers and requested homepage sections.
Generate five visually different designs tailored accurately to this specific project.
Do not invent business features (such as ecommerce carts or payments) that contradict the brief.
"""


@app.post("/api/questions/generate")
def generate_questions_api(request: BriefRequest):
    """Generate 3-4 tailored multiple-choice follow-up questions with Groq AI."""
    questions = generate_dynamic_questions(
        project_idea=request.project_idea,
        answers=request.answers,
        groq_api_key=GROQ_API_KEY,
        groq_model=GROQ_MODEL,
    )
    return {
        "success": True,
        "session_id": request.session_id,
        "count": len(questions),
        "questions": questions,
    }


@app.post("/api/requirements/finalize")
def finalize_requirements_api(request: BriefRequest):
    """Combine Part A basic answers and Part B AI answers into structured requirements."""
    structured = build_structured_requirements(
        project_idea=request.project_idea,
        answers=request.answers,
        ai_questions=request.ai_questions,
        ai_answers=request.ai_answers,
    )
    return {
        "success": True,
        "session_id": request.session_id,
        "requirements": structured,
    }


@app.get("/")
def home():
    return {"message": "BriefReady backend is running!", "status": "healthy", "version": app.version}


@app.get("/health")
def health():
    storage_status = get_storage_status()
    return {
        "status": "ok",
        "service": "briefready-api",
        "gemini_configured": bool(GEMINI_API_KEY),
        "groq_configured": bool(GROQ_API_KEY),
        "firestore_configured": bool(storage_status.get("configured")),
        "storage_backend": "firestore",
        "storage_ready": bool(storage_status.get("ready")),
    }


class TemplateJobRequest(BriefRequest):
    force_restart: bool = False


@app.post("/api/templates/jobs")
def start_template_job_api(request: TemplateJobRequest):
    """Start (or resume) an asynchronous progressive Gemini template generation job."""
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="Gemini template generation is unavailable: GEMINI_API_KEY is not configured.",
        )

    complete_brief = build_complete_brief(request)
    snapshot, deduplicated = start_or_resume_template_job(
        session_id=request.session_id,
        project_brief=complete_brief,
        directions_fn=generate_design_directions,
        generate_single_fn=generate_single_template,
        cache_dict=GENERATED_TEMPLATES_CACHE,
        cache_lock=CACHE_LOCK,
        max_cached_sessions=MAX_CACHED_SESSIONS,
        force_restart=request.force_restart,
    )
    return {
        "success": True,
        "deduplicated": deduplicated,
        "job": snapshot,
    }


@app.get("/api/templates/jobs/{job_id}")
def get_template_job_api(job_id: str):
    """Return current template generation job status, stage, metrics, and completed templates."""
    snapshot = get_template_job_snapshot(job_id)
    return {
        "success": True,
        "job": snapshot,
    }


@app.get("/api/templates/jobs/{job_id}/stream")
def stream_template_job_api(job_id: str):
    """Stream real-time Server-Sent Events (SSE) for template generation progress."""
    return StreamingResponse(
        iter_job_sse_events(job_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/templates/jobs/{job_id}/templates/{template_id}/retry")
def retry_template_slot_api(job_id: str, template_id: int):
    """Retry a single failed template slot without discarding completed templates."""
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="Gemini template generation is unavailable: GEMINI_API_KEY is not configured.",
        )
    snapshot = retry_failed_template_slot(
        job_id=job_id,
        template_id=template_id,
        directions_fn=generate_design_directions,
        generate_single_fn=generate_single_template,
        cache_dict=GENERATED_TEMPLATES_CACHE,
        cache_lock=CACHE_LOCK,
        max_cached_sessions=MAX_CACHED_SESSIONS,
    )
    return {
        "success": True,
        "job": snapshot,
    }


@app.post("/api/templates/generate")
def generate_templates_api(request: BriefRequest):
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="Gemini template generation is unavailable: GEMINI_API_KEY is not configured.",
        )
    try:
        complete_brief = build_complete_brief(request)
        results = generate_templates(complete_brief, max_workers=DEFAULT_GEMINI_WORKERS)
        with CACHE_LOCK:
            if request.session_id not in GENERATED_TEMPLATES_CACHE and len(GENERATED_TEMPLATES_CACHE) >= MAX_CACHED_SESSIONS:
                # Remove the oldest inserted session to keep notebook memory bounded.
                oldest_session_id = next(iter(GENERATED_TEMPLATES_CACHE))
                GENERATED_TEMPLATES_CACHE.pop(oldest_session_id, None)
            GENERATED_TEMPLATES_CACHE[request.session_id] = results

        return {
            "success": True,
            "session_id": request.session_id,
            "count": len(results),
            "templates": results
        }
    except Exception as error:
        print("========== TEMPLATE GENERATION ERROR ==========")
        traceback.print_exc()
        print("================================================")
        raise HTTPException(status_code=500, detail=f"Generation failed: {str(error)}")

print("FastAPI generation endpoint is ready.")

import re


class UserDetails(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=320)
    notes: str = Field(default="", max_length=5000)

    @field_validator("full_name")
    @classmethod
    def name_not_blank(cls, value):
        if not value.strip():
            raise ValueError("Contact full name is required.")
        return value.strip()

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        value = value.strip()
        if not re.match(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$", value):
            raise ValueError("A valid email address is required.")
        return value


class ColorScheme(BaseModel):
    name: str = Field(default="Custom Palette", max_length=100)
    primary: str = Field(default="#3B5BDB", max_length=100)
    secondary: str = Field(default="#EEF2FF", max_length=100)


class ProjectDetails(BaseModel):
    project_name: str = Field(min_length=1, max_length=200)
    website_category: str = Field(default="", max_length=250)
    original_idea: str = Field(default="", max_length=5000)
    target_audience: str = Field(default="", max_length=2000)
    project_goal: str | None = Field(default=None, max_length=2000)
    visual_style: str = Field(default="", max_length=120)
    color_scheme: ColorScheme = Field(default_factory=ColorScheme)
    other_preferences: str | None = Field(default=None, max_length=2000)
    selected_features: list[str] = Field(default_factory=list, max_length=30)


class SelectedTemplateDetails(BaseModel):
    id: str | int
    name: str = Field(min_length=1, max_length=150)
    style: str = Field(default="", max_length=300)
    description: str = Field(default="", max_length=1000)
    image_file: str = Field(default="", max_length=300)
    local_image_path: str = Field(default="", max_length=500)
    source_image_path: str = Field(default="", max_length=1000)


class FinalSubmissionRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    reference_id: str | None = Field(default=None, max_length=64)
    submitted_at: str = Field(min_length=10, max_length=64)
    user: UserDetails
    project: ProjectDetails
    answers: dict[str, Any] = Field(default_factory=dict)
    ai_questions: list[dict[str, Any]] = Field(default_factory=list, max_length=10)
    ai_answers: dict[str, Any] | list[dict[str, Any]] = Field(default_factory=dict)
    final_requirements: dict[str, Any] | None = Field(default=None)
    generation_job_id: str | None = Field(default=None, max_length=64)
    generation_metadata: dict[str, Any] | None = Field(default=None)
    selected_templates: list[SelectedTemplateDetails] = Field(min_length=1, max_length=20)
    generated_templates: list[dict[str, Any]] = Field(default_factory=list, max_length=10)

    @field_validator("reference_id")
    @classmethod
    def safe_reference_id(cls, value):
        if value is None or not str(value).strip():
            return None
        cleaned = str(value).strip()
        if not re.match(r"^[A-Za-z0-9_-]{3,64}$", cleaned):
            raise ValueError("Reference ID may contain only letters, numbers, underscores and hyphens.")
        return cleaned

    @field_validator("submitted_at")
    @classmethod
    def valid_submitted_at(cls, value):
        try:
            datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValueError("submitted_at must be an ISO 8601 timestamp.") from exc
        return value

    @model_validator(mode="after")
    def non_empty_project_name(self):
        if not self.project.project_name.strip():
            raise ValueError("Project name is required.")
        return self


@app.post("/api/projects/submit")
def submit_project_api(request: FinalSubmissionRequest):
    with CACHE_LOCK:
        cached_templates = GENERATED_TEMPLATES_CACHE.get(request.session_id)

    templates = cached_templates or request.generated_templates or []

    try:
        saved = save_submission(
            payload_data=request.model_dump(),
            generated_templates=templates,
        )

        with CACHE_LOCK:
            GENERATED_TEMPLATES_CACHE.pop(request.session_id, None)

        return {
            "success": True,
            "reference_id": saved["reference_id"],
            "session_id": request.session_id,
            "status": "submitted",
            "storage_type": saved.get("storage_type", "firestore"),
            "duplicate_prevented": bool(saved.get("duplicate_prevented", False)),
            "saved_template_count": saved["saved_template_count"],
            "saved_image_count": saved["saved_image_count"],
            "files": saved["files"],
            "message": "Project submission was saved to Firestore successfully.",
        }

    except HTTPException:
        raise

    except Exception as error:
        print("========== FINAL SUBMISSION ERROR ==========")
        traceback.print_exc()
        print("=============================================")
        raise HTTPException(
            status_code=500,
            detail=f"Final submission failed: {str(error)}"
        )


print("Final submission + Firebase Firestore storage endpoint is ready.")


@app.get("/api/projects/{reference_id}/receipt")
def download_submission_receipt_pdf(reference_id: str, session_id: str = ""):
    """Generate and return a printable PDF receipt from the persisted Firestore submission."""
    submission = get_submission_for_receipt(reference_id, session_id=session_id)
    try:
        pdf_bytes = generate_submission_receipt_pdf(submission)
    except Exception as exc:
        print(f"[BriefReady] PDF receipt generation failed for {reference_id}: {type(exc).__name__}")
        raise HTTPException(
            status_code=500,
            detail="Unable to generate the PDF receipt right now. Please try again.",
        ) from exc

    safe_ref = submission["reference_id"]
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="BriefReady-Receipt-{safe_ref}.pdf"',
            "Cache-Control": "no-store",
        },
    )


# ==============================================================================
# Demo Role-Based Auth & Admin Endpoint Authorization
# NOTE: Demo credentials are temporary hackathon scaffolding. Before public
# deployment with real user data, replace with database-backed users and hashed
# passwords (e.g. bcrypt/argon2).
# ==============================================================================

_TOKEN_SECRET_MATERIAL = (
    os.getenv("AUTH_SECRET")
    or f"briefready-demo-auth::{os.getenv('GROQ_API_KEY', '')}::{os.getenv('GEMINI_API_KEY', '')}"
)
_AUTH_SIGNING_KEY = hashlib.sha256(_TOKEN_SECRET_MATERIAL.encode("utf-8")).digest()

_DEMO_USERS = {
    "admin": {
        "username": "admin",
        "password": os.getenv("DEMO_ADMIN_PASSWORD", "123"),
        "role": "admin",
        "display_name": "Admin",
    },
    "user": {
        "username": "user",
        "password": os.getenv("DEMO_USER_PASSWORD", "123"),
        "role": "user",
        "display_name": "User",
    },
}


def _create_auth_token(username: str, role: str, ttl_seconds: int = 86400 * 7) -> str:
    payload = {
        "sub": username,
        "role": role,
        "exp": int(time.time()) + ttl_seconds,
    }
    payload_b64 = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("ascii").rstrip("=")
    sig = hmac.new(_AUTH_SIGNING_KEY, payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{payload_b64}.{sig_b64}"


def _verify_auth_token(token: str) -> dict[str, Any]:
    parts = (token or "").split(".")
    if len(parts) != 2:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")

    payload_b64, sig_b64 = parts
    expected_sig = hmac.new(
        _AUTH_SIGNING_KEY, payload_b64.encode("ascii"), hashlib.sha256
    ).digest()
    expected_b64 = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")

    if not hmac.compare_digest(sig_b64, expected_b64):
        raise HTTPException(status_code=401, detail="Invalid authentication signature.")

    padded = payload_b64 + "=" * (-len(payload_b64) % 4)
    try:
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="Malformed authentication token.")

    if int(payload.get("exp", 0)) < int(time.time()):
        raise HTTPException(status_code=401, detail="Session token has expired. Please log in again.")

    return payload


def require_admin(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=401,
            detail="Admin authentication is required for this operation.",
        )
    token = authorization.split(" ", 1)[1].strip()
    payload = _verify_auth_token(token)
    if payload.get("role") != "admin":
        raise HTTPException(
            status_code=403,
            detail="Forbidden: admin privileges are required.",
        )
    return payload


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=200)


@app.post("/api/auth/login")
def auth_login(request: LoginRequest):
    normalized = request.username.strip().lower()
    account = _DEMO_USERS.get(normalized)
    if not account or not hmac.compare_digest(account["password"], request.password):
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    token = _create_auth_token(account["username"], account["role"])
    return {
        "success": True,
        "username": account["username"],
        "role": account["role"],
        "display_name": account["display_name"],
        "token": token,
    }


class SummaryGenerateRequest(BaseModel):
    regenerate: bool = False


class DeliveryUpdateRequest(BaseModel):
    status: str = Field(min_length=1, max_length=32)


@app.get("/api/admin/status")
def admin_status():
    """Return integration & Firestore storage availability without exposing any API secrets."""
    storage_status = get_storage_status()
    try:
        submissions = list_all_submissions() if storage_status.get("ready") else []
    except HTTPException:
        submissions = []
    stats = compute_dashboard_stats(submissions)

    return {
        "demo_mode": True,
        "authenticated": False,
        "auth_notice": (
            "Demo role-based UI preview. Replace demo credentials with server-side "
            "authentication before deploying publicly with real user data."
        ),
        "backend_status": "healthy",
        "storage": {
            "type": storage_status.get("type", "firestore"),
            "storage_dir": storage_status["storage_dir"],
            "collection": storage_status.get("collection", "submissions"),
            "project_id": storage_status.get("project_id"),
            "ready": storage_status["ready"],
            "ephemeral": storage_status["ephemeral"],
            "warning": storage_status["warning"],
            "message": storage_status.get("message")
            or (
                f"Firebase Firestore connected (collection: '{storage_status.get('collection', 'submissions')}')."
                if storage_status["ready"]
                else (storage_status["warning"] or "Firebase Firestore unavailable.")
            ),
            "total_submission_count": stats["total_submissions"],
        },
        "integrations": {
            "groq": {
                "configured": bool(GROQ_API_KEY),
                "status": "connected" if GROQ_API_KEY else "missing_key",
                "model": GROQ_MODEL if GROQ_API_KEY else None,
                "message": (
                    f"Groq AI is configured and ready using model {GROQ_MODEL}."
                    if GROQ_API_KEY
                    else "GROQ_API_KEY is missing in backend environment variables."
                ),
            },
            "gemini": {
                "configured": bool(GEMINI_API_KEY),
                "status": "connected" if GEMINI_API_KEY else "missing_key",
                "model": TEXT_MODEL if GEMINI_API_KEY else None,
                "message": (
                    f"Gemini template generation is configured using model {TEXT_MODEL}."
                    if GEMINI_API_KEY
                    else "GEMINI_API_KEY is not set in backend environment variables. Template generation is inactive."
                ),
            },
            "summary_generation": {
                "available": bool(GROQ_API_KEY),
                "status": "ready" if GROQ_API_KEY else "unavailable",
                "generated_count": stats["ai_summaries_available"],
                "total_count": stats["total_submissions"],
                "message": (
                    f"{stats['ai_summaries_available']} of {stats['total_submissions']} submissions have AI summaries."
                    if GROQ_API_KEY
                    else "Summary generation is unavailable until GROQ_API_KEY is configured."
                ),
            },
        },
    }


@app.get("/api/admin/submissions")
def admin_list_submissions():
    """List all submissions from Firebase Firestore with live stats."""
    submissions = list_all_submissions()
    stats = compute_dashboard_stats(submissions)
    return {
        "success": True,
        "count": len(submissions),
        "stats": stats,
        "submissions": submissions,
    }


@app.get("/api/admin/submissions/{reference_id}")
def admin_get_submission(reference_id: str):
    """Fetch complete structured details for a single submission."""
    submission = get_submission_by_reference_id(reference_id)
    return {
        "success": True,
        "submission": submission,
    }


@app.post("/api/admin/submissions/{reference_id}/summary")
def admin_generate_submission_summary(
    reference_id: str,
    body: SummaryGenerateRequest | None = None,
):
    """Generate (or regenerate) a Groq AI summary for a submission."""
    regenerate = bool(body.regenerate) if body else False
    return generate_and_store_summary(
        reference_id,
        groq_api_key=GROQ_API_KEY,
        groq_model=GROQ_MODEL,
        regenerate=regenerate,
    )


@app.patch("/api/admin/submissions/{reference_id}/delivery")
def admin_update_submission_delivery(
    reference_id: str,
    body: DeliveryUpdateRequest,
    _admin: dict[str, Any] = Depends(require_admin),
):
    """Admin-only endpoint to update a submission's delivery status (pending/delivered)."""
    return update_submission_delivery_status(reference_id, body.status)


@app.get("/api/admin/submissions/{reference_id}/images/{filename}")
def admin_get_submission_image(reference_id: str, filename: str):
    """Serve design images safely, falling back to Firestore metadata SVG cards if local files rotated."""
    try:
        image_path = resolve_submission_image_path(reference_id, filename)
        media_types = {
            ".svg": "image/svg+xml",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".gif": "image/gif",
        }
        media_type = media_types.get(image_path.suffix.lower(), "application/octet-stream")
        return FileResponse(path=image_path, media_type=media_type)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
        fallback_svg = render_fallback_submission_svg(reference_id, filename)
        if fallback_svg:
            return Response(content=fallback_svg, media_type="image/svg+xml")
        raise


@app.get("/api/admin/submissions/{reference_id}/templates/{template_id}/preview")
def admin_get_generated_template_preview(reference_id: str, template_id: str):
    """Serve stored HTML design preview from the submission's templates/ directory."""
    html_content = get_saved_template_html(reference_id, template_id)
    return HTMLResponse(content=html_content)


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)

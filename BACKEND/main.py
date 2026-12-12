"""BriefReady production API: Gemini template generation + Firebase persistence + Admin API."""
import os
from pathlib import Path
from dotenv import load_dotenv

# Load local BACKEND/.env (and any CWD .env) during development; Render supplies env vars directly.
load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv()

import re
import time
import json
import random
import threading
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

from google import genai
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field, field_validator, model_validator

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
TEXT_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None
if not GEMINI_API_KEY:
    print("[BriefReady] Warning: GEMINI_API_KEY is not set. Template generation is disabled until configured.")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

try:
    from .admin_service import (
        SUBMISSION_LOGS_DIR,
        compute_dashboard_stats,
        generate_and_store_summary,
        get_firestore_template_html,
        get_submission_by_reference_id,
        list_all_submissions,
        resolve_submission_image_path,
    )
except ImportError:
    from admin_service import (
        SUBMISSION_LOGS_DIR,
        compute_dashboard_stats,
        generate_and_store_summary,
        get_firestore_template_html,
        get_submission_by_reference_id,
        list_all_submissions,
        resolve_submission_image_path,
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


def generate_templates(project_brief, max_workers=2):
    """Generate five website templates using two parallel Gemini requests."""
    if not isinstance(project_brief, str) or not project_brief.strip():
        raise ValueError("Please provide a non-empty project brief.")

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

# Firebase Admin SDK configuration (Firestore only)
db = None
firebase_error = None
firebase_service_account_text = os.getenv("FIREBASE_SERVICE_ACCOUNT")

if firebase_service_account_text:
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        firebase_service_account = json.loads(firebase_service_account_text)
        if firebase_admin._apps:
            firebase_app = firebase_admin.get_app()
        else:
            firebase_credential = credentials.Certificate(firebase_service_account)
            firebase_app = firebase_admin.initialize_app(firebase_credential)

        db = firestore.client(app=firebase_app)
    except json.JSONDecodeError:
        firebase_error = "FIREBASE_SERVICE_ACCOUNT must contain valid service-account JSON."
        print(f"[BriefReady] Warning: {firebase_error}")
    except Exception as exc:
        firebase_error = f"Firebase initialization failed: {type(exc).__name__}"
        print(f"[BriefReady] Warning: {firebase_error}")
else:
    firebase_error = "FIREBASE_SERVICE_ACCOUNT is not set; reading local submission-logs only."
    print(f"[BriefReady] Info: {firebase_error}")
import re


def _safe_path_part(value, label):
    value = str(value or "").strip()
    safe = re.sub(r"[^a-zA-Z0-9_-]", "_", value)
    if not safe:
        raise ValueError(f"Invalid {label}.")
    return safe[:100]


def upload_templates_to_firebase(session_id, reference_id, templates):
    """Save five generated HTML templates in Firestore using small chunks."""

    if not isinstance(templates, list) or len(templates) != 5:
        raise ValueError("Exactly five generated templates are required.")

    safe_session_id = _safe_path_part(session_id, "session_id")
    safe_reference_id = _safe_path_part(reference_id, "reference_id")

    saved_templates = []
    chunk_size = 400 * 1024  # 400 KiB per Firestore document

    try:
        for index, template in enumerate(templates, start=1):
            html_content = template.get("html")

            if not isinstance(html_content, str) or "<html" not in html_content.lower():
                raise ValueError(f"Template {index} does not contain valid HTML.")

            template_id = str(template.get("id") or index)
            safe_template_id = _safe_path_part(template_id, "template id")

            template_ref = (
                db.collection("submission_logs")
                .document(safe_reference_id)
                .collection("generated_templates")
                .document(safe_template_id)
            )

            html_bytes = html_content.encode("utf-8")
            chunks = [
                html_bytes[i:i + chunk_size]
                for i in range(0, len(html_bytes), chunk_size)
            ]

            # Save template metadata.
            template_ref.set({
                "template_id": template_id,
                "name": str(template.get("name", f"Template {index}"))[:150],
                "style": str(template.get("style", ""))[:300],
                "description": str(template.get("description", ""))[:1000],
                "session_id": safe_session_id,
                "reference_id": safe_reference_id,
                "content_type": "text/html; charset=utf-8",
                "chunk_count": len(chunks),
                "size_bytes": len(html_bytes),
            })

            # Save HTML content in separate chunk documents.
            for chunk_index, chunk in enumerate(chunks):
                template_ref.collection("chunks").document(
                    f"chunk_{chunk_index:04d}"
                ).set({
                    "index": chunk_index,
                    "content": chunk.decode("utf-8"),
                })

            saved_templates.append({
                "template_id": template_id,
                "name": str(template.get("name", f"Template {index}"))[:150],
                "style": str(template.get("style", ""))[:300],
                "description": str(template.get("description", ""))[:1000],
                "chunk_count": len(chunks),
                "size_bytes": len(html_bytes),
            })

        return saved_templates

    except Exception:
        # Remove documents created for this submission if saving fails.
        for item in saved_templates:
            template_ref = (
                db.collection("submission_logs")
                .document(safe_reference_id)
                .collection("generated_templates")
                .document(_safe_path_part(item["template_id"], "template id"))
            )

            for chunk_doc in template_ref.collection("chunks").stream():
                chunk_doc.reference.delete()

            template_ref.delete()

        raise


print("Firestore template storage helper is ready.")


app = FastAPI(title="BriefReady Gemini + Firebase API", version="2.0.0")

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

    @field_validator("project_idea")
    @classmethod
    def project_idea_not_blank(cls, value):
        if not value.strip():
            raise ValueError("Project description cannot be empty.")
        return value.strip()


def build_complete_brief(request: BriefRequest) -> str:
    answers = request.answers
    color_scheme = answers.get("color_scheme", {})
    if not isinstance(color_scheme, dict):
        color_scheme = {}
    features = answers.get("core_features", [])
    if not isinstance(features, list):
        features = [str(features)]

    return f"""
PROJECT DESCRIPTION:
{request.project_idea}

PROJECT NAME:
{answers.get('project_name', 'Not specified')}

BUSINESS CATEGORY:
{answers.get('website_category', 'Not specified')}

TARGET AUDIENCE:
{answers.get('target_audience', 'Not specified')}

VISUAL STYLE:
{answers.get('visual_style', 'Not specified')}

BRAND COLOURS:
Palette: {color_scheme.get('name', 'Not specified')}
Primary: {color_scheme.get('primary', 'Not specified')}
Secondary: {color_scheme.get('secondary', 'Not specified')}

REQUIRED WEBSITE FEATURES:
{', '.join(str(item) for item in features)}

IMPORTANT:
Respect the supplied brand colours, project identity, target audience and requested features.
Generate five visually different designs for the same project.
Do not invent business information that was not provided.
"""


@app.get("/")
def home():
    return {"message": "BriefReady backend is running!", "status": "healthy", "version": app.version}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "briefready-api",
        "gemini_configured": bool(GEMINI_API_KEY),
        "groq_configured": bool(GROQ_API_KEY),
        "firebase_configured": bool(db),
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
        results = generate_templates(complete_brief, max_workers=2)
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
    website_category: str = Field(default="", max_length=100)
    original_idea: str = Field(default="", max_length=5000)
    target_audience: str = Field(default="", max_length=2000)
    visual_style: str = Field(default="", max_length=100)
    color_scheme: ColorScheme = Field(default_factory=ColorScheme)
    selected_features: list[str] = Field(default_factory=list, max_length=30)


class SelectedTemplateDetails(BaseModel):
    id: str | int
    name: str = Field(min_length=1, max_length=150)
    style: str = Field(default="", max_length=300)
    image_file: str = Field(default="", max_length=300)
    local_image_path: str = Field(default="", max_length=500)
    source_image_path: str = Field(default="", max_length=1000)


class FinalSubmissionRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    reference_id: str = Field(min_length=3, max_length=64)
    submitted_at: str = Field(min_length=10, max_length=64)
    user: UserDetails
    project: ProjectDetails
    selected_templates: list[SelectedTemplateDetails] = Field(min_length=1, max_length=20)
    generated_templates: list[dict[str, Any]] = Field(default_factory=list, max_length=10)

    @field_validator("reference_id")
    @classmethod
    def safe_reference_id(cls, value):
        if not re.match(r"^[A-Za-z0-9_-]{3,64}$", value):
            raise ValueError("Reference ID may contain only letters, numbers, underscores and hyphens.")
        return value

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
    if db is None:
        raise HTTPException(
            status_code=503,
            detail="Firestore is not configured on the backend.",
        )
    from firebase_admin import firestore as admin_firestore

    with CACHE_LOCK:
        templates = GENERATED_TEMPLATES_CACHE.get(request.session_id)

    if not templates and request.generated_templates:
        templates = request.generated_templates

    if not templates:
        raise HTTPException(
            status_code=409,
            detail="Generated templates were not found for this session. Please generate the templates again before submitting."
        )
    if len(templates) != 5:
        raise HTTPException(status_code=409, detail="The session does not contain all five generated templates.")

    uploaded_files = []
    firestore_doc_ref = db.collection("submission_logs").document(request.reference_id)
    created_firestore_doc = False

    try:
        # Upload all five HTML documents first. The helper rolls back partial uploads on failure.
      
        uploaded_files = upload_templates_to_firebase(
            request.session_id, request.reference_id, templates
        )

        uploaded_by_id = {
            str(item["template_id"]): item for item in uploaded_files
        }

        selected_template_records = []
        for selected in request.selected_templates:
            selected_data = selected.model_dump()
            generated_meta = uploaded_by_id.get(str(selected.id))

            if generated_meta:
                selected_data["chunk_count"] = generated_meta["chunk_count"]

            selected_template_records.append(selected_data)

        firestore_payload = {
            "reference_id": request.reference_id,
            "submitted_at": request.submitted_at,
            "created_at": admin_firestore.SERVER_TIMESTAMP,
            "session_id": request.session_id,
            "status": "submitted",
            "user": request.user.model_dump(),
            "project": request.project.model_dump(),
            "selected_templates": selected_template_records,
        }

        # Create the main submission document.
        firestore_doc_ref.create(firestore_payload)
        created_firestore_doc = True

        # Template metadata and HTML chunks have already been saved
        # by upload_templates_to_firebase() in Firestore.

        with CACHE_LOCK:
            GENERATED_TEMPLATES_CACHE.pop(request.session_id, None)

        return {
            "success": True,
            "reference_id": request.reference_id,
            "session_id": request.session_id,
            "status": "submitted",
            "uploaded_template_count": len(uploaded_files),
            "storage_type": "firestore",
            "firestore_collection": "submission_logs",
            "message": "Project submission and all five HTML templates were saved successfully in Firestore."
        }

    except HTTPException:
        raise

    except Exception as error:
        print("========== FINAL SUBMISSION ERROR ==========")
        traceback.print_exc()
        print("=============================================")

        # Remove template chunks and metadata if submission fails.
        try:
            template_docs = firestore_doc_ref.collection(
                "generated_templates"
            ).stream()

            for template_doc in template_docs:
                chunks = template_doc.reference.collection("chunks").stream()

                for chunk in chunks:
                    chunk.reference.delete()

                template_doc.reference.delete()

            if created_firestore_doc:
                firestore_doc_ref.delete()

        except Exception:
            traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=f"Final submission failed: {str(error)}"
        )


print("Final submission + Firestore persistence endpoint is ready.")


# ==============================================================================
# Admin Panel API Endpoints
# NOTE: Demo-only unauthenticated admin routes for hackathon showcase.
# Add proper authentication & authorization (e.g., Firebase Auth / JWT + admin
# role checks) before deploying to a public production environment.
# ==============================================================================


class SummaryGenerateRequest(BaseModel):
    regenerate: bool = False


@app.get("/api/admin/status")
def admin_status():
    """Return integration & storage availability without exposing any API secrets."""
    submissions = list_all_submissions(db=db)
    stats = compute_dashboard_stats(submissions)

    return {
        "demo_mode": True,
        "authenticated": False,
        "auth_notice": (
            "Demo-only unauthenticated admin interface. User submission data remains "
            "restricted to the backend; add authentication before public deployment."
        ),
        "backend_status": "healthy",
        "storage": {
            "firestore_configured": bool(db),
            "firestore_message": (
                "Connected to Cloud Firestore (submission_logs)."
                if db is not None
                else (firebase_error or "Firestore is not configured.")
            ),
            "local_logs_available": SUBMISSION_LOGS_DIR.is_dir(),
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
    """List all submissions from Firestore and/or local submission-logs/ with live stats."""
    submissions = list_all_submissions(db=db)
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
    submission = get_submission_by_reference_id(reference_id, db=db)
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
        db=db,
        groq_api_key=GROQ_API_KEY,
        groq_model=GROQ_MODEL,
        regenerate=regenerate,
    )


@app.get("/api/admin/submissions/{reference_id}/images/{filename}")
def admin_get_submission_image(reference_id: str, filename: str):
    """Safely serve a generated design image from submission-logs/<reference_id>/images/."""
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


@app.get("/api/admin/submissions/{reference_id}/templates/{template_id}/preview")
def admin_get_generated_template_preview(reference_id: str, template_id: str):
    """Serve stored HTML design preview from Firestore generated_templates subcollection."""
    html_content = get_firestore_template_html(reference_id, template_id, db=db)
    return HTMLResponse(content=html_content)


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)

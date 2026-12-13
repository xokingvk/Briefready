"""Firebase Firestore submission storage, metadata helpers, and Groq AI summary service."""
from __future__ import annotations

import html as html_lib
import hmac
import json
import os
import random
import re
import shutil
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from google.api_core.exceptions import AlreadyExists
from groq import Groq

try:
    from .firebase_service import (
        FIRESTORE_COLLECTION,
        get_firestore_client,
        get_firestore_status,
    )
    from .question_service import (
        build_structured_requirements,
        normalize_ai_discovery_responses,
    )
except ImportError:
    from firebase_service import (
        FIRESTORE_COLLECTION,
        get_firestore_client,
        get_firestore_status,
    )
    from question_service import (
        build_structured_requirements,
        normalize_ai_discovery_responses,
    )

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_IMAGES_DIR = PROJECT_ROOT / "public" / "images"
SUBMISSION_STORAGE_DIR = PROJECT_ROOT / "submission-logs"

IS_RENDER_ENV = bool(os.getenv("RENDER") or os.getenv("RENDER_SERVICE_ID"))
STORAGE_WRITE_LOCK = threading.Lock()

REFERENCE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{3,64}$")
TEMPLATE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
IMAGE_FILENAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,150}$")
ALLOWED_IMAGE_EXTENSIONS = {".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif"}


def get_storage_status() -> dict[str, Any]:
    """Return Firebase Firestore storage readiness without exposing credentials."""
    fs_status = get_firestore_status()
    return {
        "type": "firestore",
        "storage_dir": f"firestore/{fs_status['collection']}",
        "collection": fs_status["collection"],
        "project_id": fs_status.get("project_id"),
        "configured": fs_status["configured"],
        "is_render": IS_RENDER_ENV,
        "ready": fs_status["ready"],
        "ephemeral": False,
        "warning": None if fs_status["ready"] else fs_status.get("error"),
        "message": fs_status.get("message"),
    }


def ensure_writable_storage_dir() -> Path:
    """Create local submission-logs cache directory if missing and return its path."""
    SUBMISSION_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    return SUBMISSION_STORAGE_DIR


def validate_reference_id(reference_id: str) -> str:
    value = str(reference_id or "").strip()
    if not REFERENCE_ID_PATTERN.match(value):
        raise HTTPException(
            status_code=400,
            detail="Invalid reference ID. Only letters, numbers, hyphens, and underscores (3-64 chars) are allowed.",
        )
    return value


def validate_template_id(template_id: str) -> str:
    value = str(template_id or "").strip()
    if not TEMPLATE_ID_PATTERN.match(value):
        raise HTTPException(status_code=400, detail="Invalid template ID.")
    return value


def validate_image_filename(filename: str) -> str:
    value = str(filename or "").strip()
    if (
        not value
        or value.startswith(".")
        or ".." in value
        or "/" in value
        or "\\" in value
        or not IMAGE_FILENAME_PATTERN.match(value)
    ):
        raise HTTPException(status_code=400, detail="Invalid image filename.")

    ext = Path(value).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported image file type.")
    return value


def _safe_str(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _parse_iso_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _generate_unique_reference_id(storage_dir: Path, preferred_ref: str | None = None) -> str:
    """Return a unique, safe reference_id that does not overwrite any existing submission."""
    if preferred_ref and REFERENCE_ID_PATTERN.match(preferred_ref.strip()):
        candidate = preferred_ref.strip()
        if not (storage_dir / candidate).exists():
            return candidate

    year = datetime.now(timezone.utc).year
    for _ in range(50):
        candidate = f"BR-{year}-{random.randint(1000, 9999)}"
        if not (storage_dir / candidate).exists():
            return candidate

    return f"BR-{year}-{int(datetime.now(timezone.utc).timestamp())}"


def _build_template_preview_svg(
    *,
    template_name: str,
    template_style: str,
    template_description: str,
    project_name: str,
    primary_color: str,
    secondary_color: str,
) -> str:
    """Create a clean SVG design preview card for generated HTML templates."""
    primary = primary_color if re.match(r"^#[0-9A-Fa-f]{6}$", primary_color or "") else "#3B5BDB"
    secondary = (
        secondary_color if re.match(r"^#[0-9A-Fa-f]{6}$", secondary_color or "") else "#EEF2FF"
    )
    esc_project = html_lib.escape((project_name or "BriefReady Project")[:48])
    esc_name = html_lib.escape((template_name or "Design Concept")[:48])
    esc_style = html_lib.escape((template_style or "Custom Layout")[:52])
    esc_desc = html_lib.escape((template_description or "Generated website design direction")[:96])

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500" fill="none">
  <rect width="800" height="500" rx="12" fill="#FAFAF8"/>
  <rect x="24" y="24" width="752" height="452" rx="10" fill="#FFFFFF" stroke="#E6E8EC" stroke-width="2"/>
  <rect x="24" y="24" width="752" height="52" rx="10" fill="{secondary}"/>
  <circle cx="56" cy="50" r="6" fill="{primary}"/>
  <text x="74" y="55" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="600" fill="#1C1E21">{esc_project}</text>
  <rect x="640" y="37" width="112" height="26" rx="6" fill="{primary}"/>
  <text x="696" y="54" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="600" fill="#FFFFFF">Get Started</text>
  <rect x="56" y="108" width="210" height="24" rx="6" fill="{secondary}"/>
  <text x="68" y="124" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="600" fill="{primary}">{esc_style}</text>
  <text x="56" y="168" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#1C1E21">{esc_name}</text>
  <text x="56" y="198" font-family="Inter, Arial, sans-serif" font-size="14" fill="#555B64">{esc_desc}</text>
  <rect x="56" y="232" width="144" height="38" rx="8" fill="{primary}"/>
  <rect x="212" y="232" width="124" height="38" rx="8" fill="#FFFFFF" stroke="#D9DCE2" stroke-width="1.5"/>
  <rect x="56" y="302" width="216" height="136" rx="8" fill="#FAFAF8" stroke="#E6E8EC"/>
  <rect x="292" y="302" width="216" height="136" rx="8" fill="#FAFAF8" stroke="#E6E8EC"/>
  <rect x="528" y="302" width="216" height="136" rx="8" fill="{secondary}" stroke="#E6E8EC"/>
  <rect x="74" y="324" width="44" height="8" rx="4" fill="{primary}"/>
  <rect x="310" y="324" width="44" height="8" rx="4" fill="{primary}"/>
  <rect x="546" y="324" width="44" height="8" rx="4" fill="{primary}"/>
</svg>
"""


def _format_submission_readme(payload: dict[str, Any]) -> str:
    user = payload.get("user") or {}
    project = payload.get("project") or {}
    colors = project.get("color_scheme") or {}
    features = project.get("selected_features") or []
    templates = payload.get("selected_templates") or []
    ai_summary = payload.get("ai_summary")

    feature_lines = (
        "\n".join(f"- {f}" for f in features) if features else "- None selected"
    )

    if templates:
        tpl_blocks = []
        for tpl in templates:
            name = _safe_str(tpl.get("name")) or "Untitled Template"
            style = _safe_str(tpl.get("style")) or "Custom Style"
            local_img = _safe_str(tpl.get("local_image_path"))
            line = f"### {name} ({style})"
            if local_img:
                line += f"\n- Image file: `{local_img}`\n\n![{name}]({local_img})"
            tpl_blocks.append(line)
        template_lines = "\n\n".join(tpl_blocks)
    else:
        template_lines = "_No templates selected._"

    notes_text = _safe_str(user.get("notes")) or "None"
    goal_text = _safe_str(project.get("project_goal")) or "Not provided"
    summary_section = ""
    if isinstance(ai_summary, dict) and _safe_str(ai_summary.get("summary")):
        summary_section = f"\n---\n\n## AI Summary\n\n{_safe_str(ai_summary.get('summary'))}\n"

    return (
        f"# Project Brief — {_safe_str(project.get('project_name')) or 'Untitled Project'}\n\n"
        f"**Reference ID:** `{payload['reference_id']}`  \n"
        f"**Submitted At:** {payload['submitted_at']}\n\n"
        "---\n\n"
        "## User Contact Details\n\n"
        f"- **Name:** {_safe_str(user.get('full_name')) or 'Not provided'}\n"
        f"- **Email:** {_safe_str(user.get('email')) or 'Not provided'}\n"
        f"- **Notes:** {notes_text}\n\n"
        "---\n\n"
        "## Project Requirements\n\n"
        f"- **Project Name:** {_safe_str(project.get('project_name')) or 'Untitled Project'}\n"
        f"- **Website Category:** {_safe_str(project.get('website_category')) or 'Not specified'}\n"
        f"- **Visual Style:** {_safe_str(project.get('visual_style')) or 'Not specified'}\n"
        f"- **Primary Colour:** `{_safe_str(colors.get('primary')) or 'Not specified'}`\n"
        f"- **Secondary Colour:** `{_safe_str(colors.get('secondary')) or 'Not specified'}` "
        f"({_safe_str(colors.get('name')) or 'Custom'})\n\n"
        "### Original Idea\n"
        f"> {_safe_str(project.get('original_idea')) or 'Not provided'}\n\n"
        "### Target Audience\n"
        f"{_safe_str(project.get('target_audience')) or 'Not provided'}\n\n"
        "### Project Goal\n"
        f"{goal_text}\n\n"
        "### Selected Features\n"
        f"{feature_lines}\n\n"
        "---\n\n"
        "## Selected Homepage Templates\n\n"
        f"{template_lines}\n"
        f"{summary_section}"
    )


def _update_submissions_index(storage_dir: Path, payload: dict[str, Any]) -> None:
    index_path = storage_dir / "README.md"
    user = payload.get("user") or {}
    project = payload.get("project") or {}
    ref_id = payload["reference_id"]
    row = (
        f"| `{ref_id}` | {_safe_str(user.get('full_name')) or '—'} | "
        f"{_safe_str(user.get('email')) or '—'} | "
        f"{_safe_str(project.get('project_name')) or 'Untitled'} | "
        f"{len(payload.get('selected_templates') or [])} | "
        f"[View Brief](./{ref_id}/README.md) |"
    )

    header = (
        "# BriefReady Submission Logs\n\n"
        "Structured project brief submissions, generated design previews, and AI summaries.\n\n"
        "| Reference ID | Name | Email | Project | Templates | Details |\n"
        "| :--- | :--- | :--- | :--- | :---: | :--- |\n"
    )

    if not index_path.is_file():
        index_path.write_text(f"{header}{row}\n", encoding="utf-8")
        return

    existing = index_path.read_text(encoding="utf-8")
    if ref_id not in existing:
        index_path.write_text(f"{existing.rstrip()}\n{row}\n", encoding="utf-8")


def _find_existing_submission_by_session(db: Any, session_id: str) -> dict[str, Any] | None:
    """Prevent accidental duplicate submissions when the same session_id retries."""
    cleaned = _safe_str(session_id)
    if not cleaned:
        return None
    try:
        query = db.collection(FIRESTORE_COLLECTION).where("session_id", "==", cleaned).limit(1)
        for snap in query.stream():
            data = snap.to_dict() or {}
            if isinstance(data, dict) and data.get("reference_id"):
                return data
    except Exception:
        return None
    return None


def _save_local_preview_artifacts(
    *,
    reference_id: str,
    record: dict[str, Any],
    generated_templates: list[dict[str, Any]],
) -> list[str]:
    """Best-effort local cache of HTML/SVG design previews for the active instance."""
    saved_files: list[str] = []
    try:
        storage_dir = ensure_writable_storage_dir()
        target_dir = (storage_dir / reference_id).resolve()
        if target_dir.parent != storage_dir.resolve():
            return saved_files

        images_dir = target_dir / "images"
        templates_dir = target_dir / "templates"
        images_dir.mkdir(parents=True, exist_ok=True)

        project_data = record.get("project") or {}
        colors_data = project_data.get("color_scheme") or {}

        for idx, gen in enumerate(generated_templates, start=1):
            if not isinstance(gen, dict):
                continue
            gen_id = validate_template_id(str(gen.get("id") or idx))
            html_content = gen.get("html")
            if isinstance(html_content, str) and "<html" in html_content.lower():
                templates_dir.mkdir(parents=True, exist_ok=True)
                html_filename = f"template-{gen_id}.html"
                (templates_dir / html_filename).write_text(html_content, encoding="utf-8")
                saved_files.append(f"templates/{html_filename}")

                svg_filename = f"template-{gen_id}.svg"
                svg_content = _build_template_preview_svg(
                    template_name=_safe_str(gen.get("name")) or f"Template {gen_id}",
                    template_style=_safe_str(gen.get("style")),
                    template_description=_safe_str(gen.get("description")),
                    project_name=_safe_str(project_data.get("project_name")),
                    primary_color=_safe_str(colors_data.get("primary")),
                    secondary_color=_safe_str(colors_data.get("secondary")),
                )
                (images_dir / svg_filename).write_text(svg_content, encoding="utf-8")
                saved_files.append(f"images/{svg_filename}")

        for tpl in record.get("selected_templates") or []:
            if not isinstance(tpl, dict):
                continue
            image_file = _safe_str(tpl.get("image_file"))
            if not image_file:
                continue
            try:
                safe_img = validate_image_filename(image_file)
            except HTTPException:
                continue
            dest = images_dir / safe_img
            if dest.is_file():
                continue

            copied = False
            candidate_src = (PUBLIC_IMAGES_DIR / safe_img).resolve()
            if (
                PUBLIC_IMAGES_DIR.is_dir()
                and candidate_src.parent == PUBLIC_IMAGES_DIR.resolve()
                and candidate_src.is_file()
            ):
                shutil.copy2(candidate_src, dest)
                copied = True

            if not copied and dest.suffix.lower() == ".svg":
                svg_content = _build_template_preview_svg(
                    template_name=_safe_str(tpl.get("name")) or "Design Concept",
                    template_style=_safe_str(tpl.get("style")),
                    template_description=_safe_str(tpl.get("description")),
                    project_name=_safe_str(project_data.get("project_name")),
                    primary_color=_safe_str(colors_data.get("primary")),
                    secondary_color=_safe_str(colors_data.get("secondary")),
                )
                dest.write_text(svg_content, encoding="utf-8")
            saved_files.append(f"images/{safe_img}")
    except Exception as exc:
        # Ephemeral local preview cache failures must not block confirmed Firestore persistence.
        print(f"[BriefReady] Warning: failed to cache local preview files for {reference_id}: {type(exc).__name__}")
    return saved_files


def _build_firestore_submission_document(
    *,
    reference_id: str,
    payload_data: dict[str, Any],
    generated_templates: list[dict[str, Any]],
) -> dict[str, Any]:
    """Assemble a clean, metadata-only Firestore document in the submissions schema."""
    user_data = payload_data.get("user") or {}
    project_data = payload_data.get("project") or {}
    colors_data = project_data.get("color_scheme") or {}
    selected_templates = list(payload_data.get("selected_templates") or [])
    all_generated = list(generated_templates or [])

    submitted_at = _safe_str(payload_data.get("submitted_at")) or datetime.now(
        timezone.utc
    ).isoformat()
    user_name = _safe_str(user_data.get("full_name"))
    user_email = _safe_str(user_data.get("email"))
    contact_notes = _safe_str(user_data.get("notes"))

    project_name = _safe_str(project_data.get("project_name"))
    project_category = _safe_str(project_data.get("website_category"))
    original_idea = _safe_str(project_data.get("original_idea"))
    target_audience = _safe_str(project_data.get("target_audience"))
    project_goal = _safe_str(project_data.get("project_goal")) or None
    visual_style = _safe_str(project_data.get("visual_style"))
    color_name = _safe_str(colors_data.get("name"))
    primary_color = _safe_str(colors_data.get("primary"))
    secondary_color = _safe_str(colors_data.get("secondary"))
    other_preferences = _safe_str(project_data.get("other_preferences")) or None
    features_raw = project_data.get("selected_features")
    selected_features = (
        [str(f).strip() for f in features_raw if str(f).strip()]
        if isinstance(features_raw, list)
        else []
    )

    # Index generated template metadata only (never store large HTML blobs or raw images in Firestore).
    generated_by_id: dict[str, dict[str, Any]] = {}
    generated_meta: list[dict[str, Any]] = []
    images_meta_by_file: dict[str, dict[str, Any]] = {}

    for idx, gen in enumerate(all_generated, start=1):
        if not isinstance(gen, dict):
            continue
        gen_id = validate_template_id(str(gen.get("id") or idx))
        gen_name = _safe_str(gen.get("name")) or f"Template {gen_id}"
        gen_style = _safe_str(gen.get("style"))
        gen_desc = _safe_str(gen.get("description"))
        svg_filename = f"template-{gen_id}.svg"
        html_filename = f"template-{gen_id}.html"
        has_html = isinstance(gen.get("html"), str) and "<html" in gen["html"].lower()

        gen_entry = {
            "id": gen_id,
            "template_id": gen_id,
            "name": gen_name,
            "template_name": gen_name,
            "style": gen_style,
            "description": gen_desc,
            "template_description": gen_desc,
            "html_file": f"templates/{html_filename}" if has_html else "",
            "template_filename": html_filename if has_html else svg_filename,
            "image_file": svg_filename,
            "local_image_path": f"./images/{svg_filename}",
            "image_url": f"/api/admin/submissions/{reference_id}/images/{svg_filename}",
            "preview_url": f"/api/admin/submissions/{reference_id}/templates/{gen_id}/preview"
            if has_html
            else "",
            "is_selected": False,
        }
        generated_by_id[gen_id] = gen_entry
        generated_meta.append(gen_entry)
        images_meta_by_file[svg_filename] = {
            "filename": svg_filename,
            "template_id": gen_id,
            "template_name": gen_name,
            "template_filename": svg_filename,
            "template_description": gen_desc,
            "title": gen_name,
            "style": gen_style,
            "url": f"/api/admin/submissions/{reference_id}/images/{svg_filename}",
            "image_url": f"/api/admin/submissions/{reference_id}/images/{svg_filename}",
            "preview_url": gen_entry["preview_url"],
            "is_selected": False,
        }

    normalized_selected: list[dict[str, Any]] = []
    selected_id_set: set[str] = set()
    selected_file_set: set[str] = set()

    for idx, tpl in enumerate(selected_templates, start=1):
        tpl_dict = dict(tpl) if isinstance(tpl, dict) else {}
        tpl_id = str(tpl_dict.get("id") or idx)
        safe_tpl_id = re.sub(r"[^A-Za-z0-9_-]", "_", tpl_id) or str(idx)
        matched_gen = generated_by_id.get(safe_tpl_id)

        source_path = _safe_str(tpl_dict.get("source_image_path"))
        image_file = _safe_str(tpl_dict.get("image_file"))
        if not image_file and source_path:
            image_file = Path(source_path).name
        if image_file:
            try:
                image_file = validate_image_filename(image_file)
            except HTTPException:
                image_file = ""
        if not image_file:
            image_file = f"template-{safe_tpl_id}.svg"

        tpl_name = _safe_str(tpl_dict.get("name")) or (
            matched_gen["name"] if matched_gen else f"Template {safe_tpl_id}"
        )
        tpl_style = _safe_str(tpl_dict.get("style")) or (
            matched_gen["style"] if matched_gen else ""
        )
        tpl_desc = _safe_str(tpl_dict.get("description")) or (
            matched_gen["description"] if matched_gen else ""
        )
        image_url = f"/api/admin/submissions/{reference_id}/images/{image_file}"
        preview_url = matched_gen["preview_url"] if matched_gen else ""

        selected_id_set.add(safe_tpl_id)
        selected_file_set.add(image_file)

        if image_file not in images_meta_by_file:
            images_meta_by_file[image_file] = {
                "filename": image_file,
                "template_id": safe_tpl_id,
                "template_name": tpl_name,
                "template_filename": image_file,
                "template_description": tpl_desc,
                "title": tpl_name,
                "style": tpl_style,
                "url": image_url,
                "image_url": image_url,
                "preview_url": preview_url,
                "is_selected": True,
            }

        normalized_selected.append(
            {
                "id": tpl_dict.get("id", safe_tpl_id),
                "template_id": safe_tpl_id,
                "name": tpl_name,
                "template_name": tpl_name,
                "style": tpl_style,
                "description": tpl_desc,
                "template_description": tpl_desc,
                "image_file": image_file,
                "template_filename": image_file,
                "local_image_path": f"./images/{image_file}",
                "source_image_path": source_path,
                "image_url": image_url,
                "preview_url": preview_url,
                "is_selected": True,
            }
        )

    for gen_entry in generated_meta:
        gen_entry["is_selected"] = (
            gen_entry["id"] in selected_id_set
            or gen_entry["image_file"] in selected_file_set
        )
    for img_entry in images_meta_by_file.values():
        img_entry["is_selected"] = (
            img_entry["template_id"] in selected_id_set
            or img_entry["filename"] in selected_file_set
        )

    ai_summary = _normalize_ai_summary(payload_data.get("ai_summary"))
    delivery_record = {"status": "pending", "delivered_at": None}

    answers_dict = (
        payload_data.get("answers")
        if isinstance(payload_data.get("answers"), dict)
        else {}
    )
    raw_ai_questions = (
        payload_data.get("ai_questions")
        if isinstance(payload_data.get("ai_questions"), list)
        else []
    )
    normalized_ai_answers = normalize_ai_discovery_responses(
        raw_ai_questions,
        payload_data.get("ai_answers"),
    )
    final_requirements = payload_data.get("final_requirements")
    if not isinstance(final_requirements, dict):
        final_requirements = build_structured_requirements(
            project_idea=original_idea,
            answers=answers_dict,
            ai_questions=raw_ai_questions,
            ai_answers=payload_data.get("ai_answers"),
        )

    return {
        "reference_id": reference_id,
        "submitted_at": submitted_at,
        "session_id": _safe_str(payload_data.get("session_id")),
        "status": "submitted",
        "source": "firestore",
        "user": {
            "full_name": user_name,
            "email": user_email,
            "notes": contact_notes,
        },
        "user_name": user_name,
        "user_email": user_email,
        "contact_notes": contact_notes,
        "project": {
            "project_name": project_name,
            "website_category": project_category,
            "original_idea": original_idea,
            "target_audience": target_audience,
            "project_goal": project_goal,
            "visual_style": visual_style,
            "color_scheme": {
                "name": color_name,
                "primary": primary_color,
                "secondary": secondary_color,
            },
            "other_preferences": other_preferences,
            "selected_features": selected_features,
        },
        "project_name": project_name,
        "project_category": project_category,
        "original_idea": original_idea,
        "target_audience": target_audience,
        "project_goals": project_goal,
        "visual_style": visual_style,
        "primary_color": primary_color,
        "secondary_color": secondary_color,
        "selected_features": selected_features,
        "questionnaire_answers": answers_dict,
        "basic_answers": answers_dict,
        "ai_questions": raw_ai_questions,
        "ai_answers": normalized_ai_answers,
        "final_requirements": final_requirements,
        "generation_job_id": _safe_str(payload_data.get("generation_job_id")) or None,
        "generation_metadata": (
            payload_data.get("generation_metadata")
            if isinstance(payload_data.get("generation_metadata"), dict)
            else None
        ),
        "delivery": delivery_record,
        "delivery_status": "pending",
        "delivery_timestamp": None,
        "selected_templates": normalized_selected,
        "generated_templates": generated_meta,
        "images": list(images_meta_by_file.values()),
        "ai_summary": ai_summary,
    }


def save_submission(
    payload_data: dict[str, Any],
    generated_templates: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Persist a complete submission into Firebase Firestore and confirm before returning."""
    db = get_firestore_client()
    all_generated = list(generated_templates or [])

    with STORAGE_WRITE_LOCK:
        # Guard against accidental double-submit retries of the same session.
        existing_doc = _find_existing_submission_by_session(
            db, _safe_str(payload_data.get("session_id"))
        )
        if existing_doc:
            ref_id = _safe_str(existing_doc.get("reference_id"))
            return {
                "reference_id": ref_id,
                "storage_type": "firestore",
                "duplicate_prevented": True,
                "files": [
                    img.get("filename")
                    for img in (existing_doc.get("images") or [])
                    if isinstance(img, dict) and img.get("filename")
                ],
                "saved_template_count": len(existing_doc.get("generated_templates") or []),
                "saved_image_count": len(existing_doc.get("images") or []),
            }

        preferred_ref = _safe_str(payload_data.get("reference_id"))
        year = datetime.now(timezone.utc).year
        candidates: list[str] = []
        if preferred_ref and REFERENCE_ID_PATTERN.match(preferred_ref):
            candidates.append(preferred_ref)
        for _ in range(25):
            candidates.append(f"BR-{year}-{random.randint(1000, 9999)}")
        candidates.append(f"BR-{year}-{int(datetime.now(timezone.utc).timestamp())}")

        created_ref_id = None
        created_record = None
        collection_ref = db.collection(FIRESTORE_COLLECTION)

        for candidate_ref in candidates:
            record = _build_firestore_submission_document(
                reference_id=candidate_ref,
                payload_data=payload_data,
                generated_templates=all_generated,
            )
            try:
                collection_ref.document(candidate_ref).create(record)
                created_ref_id = candidate_ref
                created_record = record
                break
            except AlreadyExists:
                continue

        if not created_ref_id or created_record is None:
            raise HTTPException(
                status_code=500,
                detail="Unable to allocate a unique reference ID in Firestore.",
            )

    local_files = _save_local_preview_artifacts(
        reference_id=created_ref_id,
        record=created_record,
        generated_templates=all_generated,
    )

    return {
        "reference_id": created_ref_id,
        "storage_type": "firestore",
        "duplicate_prevented": False,
        "files": local_files,
        "saved_template_count": len(created_record.get("generated_templates") or []),
        "saved_image_count": len(created_record.get("images") or []),
    }


def save_submission_to_disk(
    payload_data: dict[str, Any],
    generated_templates: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Backward-compatible wrapper now backed primarily by Firestore."""
    return save_submission(
        payload_data=payload_data,
        generated_templates=generated_templates,
    )


def _parse_submission_readme(md_text: str) -> dict[str, Any]:
    """Parse structured fields from a submission's README.md file."""
    if not md_text:
        return {}

    parsed: dict[str, Any] = {
        "user": {},
        "project": {},
        "selected_templates": [],
    }

    title_match = re.search(r"^#\s+Project Brief\s+[—-]\s+(.+)$", md_text, re.MULTILINE)
    if title_match:
        parsed["project"]["project_name"] = title_match.group(1).strip()

    ref_match = re.search(r"\*\*Reference ID:\*\*\s*`([^`]+)`", md_text)
    if ref_match:
        parsed["reference_id"] = ref_match.group(1).strip()

    submitted_match = re.search(r"\*\*Submitted At:\*\*\s*([^\r\n]+)", md_text)
    if submitted_match:
        parsed["submitted_at"] = submitted_match.group(1).strip()

    name_match = re.search(r"-\s*\*\*Name:\*\*\s*([^\r\n]+)", md_text)
    if name_match:
        val = name_match.group(1).strip()
        if val.lower() != "not provided":
            parsed["user"]["full_name"] = val

    email_match = re.search(r"-\s*\*\*Email:\*\*\s*([^\r\n]+)", md_text)
    if email_match:
        val = email_match.group(1).strip()
        if val.lower() != "not provided":
            parsed["user"]["email"] = val

    notes_match = re.search(r"-\s*\*\*Notes:\*\*\s*([^\r\n]+)", md_text)
    if notes_match:
        val = notes_match.group(1).strip()
        if val.lower() not in {"none", "not provided", "—", "-"}:
            parsed["user"]["notes"] = val

    proj_name_match = re.search(r"-\s*\*\*Project Name:\*\*\s*([^\r\n]+)", md_text)
    if proj_name_match:
        parsed["project"]["project_name"] = proj_name_match.group(1).strip()

    cat_match = re.search(r"-\s*\*\*Website Category:\*\*\s*([^\r\n]+)", md_text)
    if cat_match:
        val = cat_match.group(1).strip()
        if val.lower() != "not specified":
            parsed["project"]["website_category"] = val

    style_match = re.search(r"-\s*\*\*Visual Style:\*\*\s*([^\r\n]+)", md_text)
    if style_match:
        val = style_match.group(1).strip()
        if val.lower() != "not specified":
            parsed["project"]["visual_style"] = val

    primary_match = re.search(r"-\s*\*\*Primary Colour:\*\*\s*`([^`]+)`", md_text)
    secondary_match = re.search(
        r"-\s*\*\*Secondary Colour:\*\*\s*`([^`]+)`(?:\s*\(([^)]+)\))?", md_text
    )
    if primary_match or secondary_match:
        parsed["project"]["color_scheme"] = {
            "primary": primary_match.group(1).strip() if primary_match else "",
            "secondary": secondary_match.group(1).strip() if secondary_match else "",
            "name": (
                secondary_match.group(2).strip()
                if secondary_match and secondary_match.group(2)
                else "Custom Palette"
            ),
        }

    idea_match = re.search(
        r"###\s+Original Idea\s*\r?\n((?:>.*\r?\n?)+)", md_text
    )
    if idea_match:
        idea_lines = [
            re.sub(r"^>\s?", "", line).strip()
            for line in idea_match.group(1).splitlines()
        ]
        idea_text = " ".join(line for line in idea_lines if line)
        if idea_text.lower() != "not provided":
            parsed["project"]["original_idea"] = idea_text

    audience_match = re.search(
        r"###\s+Target Audience(?:\s*&\s*Goal)?\s*\r?\n([\s\S]*?)(?=\r?\n###\s+|\r?\n---|\Z)",
        md_text,
    )
    if audience_match:
        aud_text = audience_match.group(1).strip()
        if aud_text.lower() != "not provided":
            parsed["project"]["target_audience"] = aud_text

    goal_match = re.search(
        r"###\s+Project Goal\s*\r?\n([\s\S]*?)(?=\r?\n###\s+|\r?\n---|\Z)",
        md_text,
    )
    if goal_match:
        goal_text = goal_match.group(1).strip()
        if goal_text.lower() != "not provided":
            parsed["project"]["project_goal"] = goal_text

    features_match = re.search(
        r"###\s+Selected Features\s*\r?\n([\s\S]*?)(?=\r?\n---|\r?\n##\s+|\Z)",
        md_text,
    )
    if features_match:
        features = []
        for line in features_match.group(1).splitlines():
            stripped = line.strip()
            if stripped.startswith("- "):
                feat = stripped[2:].strip()
                if feat.lower() != "none selected":
                    features.append(feat)
        parsed["project"]["selected_features"] = features

    tpl_matches = re.finditer(
        r"###\s+([^\r\n(]+?)\s*\(([^)]+)\)\s*\r?\n-\s*Image file:\s*`([^`]+)`",
        md_text,
    )
    for match in tpl_matches:
        image_rel = match.group(3).strip()
        filename = Path(image_rel).name
        parsed["selected_templates"].append(
            {
                "name": match.group(1).strip(),
                "style": match.group(2).strip(),
                "image_file": filename,
                "local_image_path": image_rel,
            }
        )

    return parsed


def _read_json_safe(file_path: Path) -> dict[str, Any] | None:
    if not file_path.is_file():
        return None
    try:
        data = json.loads(file_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _list_submission_images(
    submission_dir: Path,
    reference_id: str,
    templates: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    images_dir = submission_dir / "images"
    if not images_dir.is_dir():
        return []

    resolved_images_dir = images_dir.resolve()
    meta_by_file: dict[str, dict[str, Any]] = {}
    for tpl in templates:
        if not isinstance(tpl, dict):
            continue
        fname = _safe_str(tpl.get("image_file")) or Path(
            _safe_str(tpl.get("local_image_path"))
        ).name
        if fname and fname not in meta_by_file:
            meta_by_file[fname] = tpl

    items: list[dict[str, Any]] = []
    for entry in sorted(images_dir.iterdir(), key=lambda p: p.name.lower()):
        if not entry.is_file():
            continue
        try:
            resolved = entry.resolve()
            if resolved.parent != resolved_images_dir:
                continue
            safe_name = validate_image_filename(entry.name)
        except HTTPException:
            continue

        meta = meta_by_file.get(safe_name, {})
        tpl_id = _safe_str(meta.get("id"))
        tpl_name = _safe_str(meta.get("name")) or safe_name
        tpl_style = _safe_str(meta.get("style"))
        tpl_desc = _safe_str(meta.get("description"))
        url = f"/api/admin/submissions/{reference_id}/images/{safe_name}"

        items.append(
            {
                "filename": safe_name,
                "template_id": tpl_id,
                "template_name": tpl_name,
                "template_filename": safe_name,
                "template_description": tpl_desc,
                "title": tpl_name,
                "style": tpl_style,
                "url": url,
                "image_url": url,
                "size_bytes": entry.stat().st_size,
            }
        )
    return items


def _list_local_generated_templates(
    submission_dir: Path,
    reference_id: str,
    combined: dict[str, Any],
) -> list[dict[str, Any]]:
    templates_dir = submission_dir / "templates"
    if not templates_dir.is_dir():
        return []

    meta_by_id: dict[str, dict[str, Any]] = {}
    for item in combined.get("generated_templates") or []:
        if isinstance(item, dict) and item.get("id") is not None:
            meta_by_id[str(item.get("id"))] = item

    resolved_dir = templates_dir.resolve()
    items: list[dict[str, Any]] = []
    for entry in sorted(templates_dir.iterdir(), key=lambda p: p.name.lower()):
        if not entry.is_file() or entry.suffix.lower() != ".html":
            continue
        if entry.resolve().parent != resolved_dir:
            continue
        match = re.match(r"^template-(.+)\.html$", entry.name)
        tpl_id = match.group(1) if match else entry.stem
        try:
            tpl_id = validate_template_id(tpl_id)
        except HTTPException:
            continue

        meta = meta_by_id.get(tpl_id, {})
        tpl_name = _safe_str(meta.get("name")) or f"Template {tpl_id}"
        tpl_style = _safe_str(meta.get("style"))
        tpl_desc = _safe_str(meta.get("description"))
        preview_url = f"/api/admin/submissions/{reference_id}/templates/{tpl_id}/preview"

        items.append(
            {
                "id": tpl_id,
                "template_id": tpl_id,
                "name": tpl_name,
                "template_name": tpl_name,
                "template_filename": entry.name,
                "style": tpl_style,
                "description": tpl_desc,
                "template_description": tpl_desc,
                "size_bytes": entry.stat().st_size,
                "preview_url": preview_url,
                "preview_available": True,
            }
        )
    return items


def _normalize_ai_summary(raw_summary: Any) -> dict[str, Any]:
    if isinstance(raw_summary, dict) and _safe_str(raw_summary.get("summary")):
        return {
            "available": True,
            "status": _safe_str(raw_summary.get("status")) or "generated",
            "summary": _safe_str(raw_summary.get("summary")),
            "model": _safe_str(raw_summary.get("model")) or None,
            "provider": _safe_str(raw_summary.get("provider")) or "groq",
            "generated_at": _safe_str(raw_summary.get("generated_at")) or None,
        }
    return {
        "available": False,
        "status": "not_generated",
        "summary": None,
        "model": None,
        "provider": None,
        "generated_at": None,
    }


def _normalize_delivery(raw_delivery: Any) -> dict[str, Any]:
    if isinstance(raw_delivery, dict):
        status = _safe_str(raw_delivery.get("status")).lower()
        if status == "delivered":
            return {
                "status": "delivered",
                "delivered_at": _safe_str(raw_delivery.get("delivered_at")) or None,
            }
    return {
        "status": "pending",
        "delivered_at": None,
    }


def _merge_dicts(primary: dict[str, Any], fallback: dict[str, Any]) -> dict[str, Any]:
    merged = dict(fallback or {})
    for key, val in (primary or {}).items():
        if isinstance(val, dict) and isinstance(merged.get(key), dict):
            merged[key] = _merge_dicts(val, merged[key])
        elif val not in (None, "", []):
            merged[key] = val
        elif key not in merged:
            merged[key] = val
    return merged


def _build_normalized_submission(reference_id: str, local_dir: Path) -> dict[str, Any]:
    local_json = _read_json_safe(local_dir / "user-details.json") or {}
    parsed_readme: dict[str, Any] = {}
    readme_path = local_dir / "README.md"
    if readme_path.is_file():
        try:
            parsed_readme = _parse_submission_readme(readme_path.read_text(encoding="utf-8"))
        except Exception:
            parsed_readme = {}
    local_ai_summary = _read_json_safe(local_dir / "ai-summary.json")

    combined = _merge_dicts(local_json, parsed_readme)

    user_raw = combined.get("user") if isinstance(combined.get("user"), dict) else {}
    project_raw = (
        combined.get("project") if isinstance(combined.get("project"), dict) else {}
    )
    color_raw = (
        project_raw.get("color_scheme")
        if isinstance(project_raw.get("color_scheme"), dict)
        else {}
    )

    features_raw = project_raw.get("selected_features")
    if isinstance(features_raw, list):
        selected_features = [str(f).strip() for f in features_raw if str(f).strip()]
    elif features_raw:
        selected_features = [str(features_raw).strip()]
    else:
        selected_features = []

    templates_raw = combined.get("selected_templates")
    selected_templates = templates_raw if isinstance(templates_raw, list) else []

    generated_templates = _list_local_generated_templates(local_dir, reference_id, combined)
    images = _list_submission_images(
        local_dir,
        reference_id,
        [*selected_templates, *(combined.get("generated_templates") or [])],
    )
    image_by_file = {img["filename"]: img for img in images}
    gen_by_id = {str(gen["id"]): gen for gen in generated_templates}
    gen_by_name = {
        _safe_str(gen.get("name")).lower(): gen
        for gen in generated_templates
        if _safe_str(gen.get("name"))
    }

    selected_id_set = {
        _safe_str(t.get("id"))
        for t in selected_templates
        if isinstance(t, dict) and t.get("id") not in (None, "")
    }
    selected_name_set = {
        _safe_str(t.get("name")).lower()
        for t in selected_templates
        if isinstance(t, dict) and _safe_str(t.get("name"))
    }
    selected_file_set = {
        _safe_str(t.get("image_file")) or Path(_safe_str(t.get("local_image_path"))).name
        for t in selected_templates
        if isinstance(t, dict)
    }
    selected_file_set.discard("")

    # Enrich images with preview_url (when HTML template exists) and is_selected flag.
    for img in images:
        matched_gen = None
        if img.get("template_id") and str(img["template_id"]) in gen_by_id:
            matched_gen = gen_by_id[str(img["template_id"])]
        else:
            stem_match = re.match(r"^template-(.+)\.[^.]+$", img["filename"])
            if stem_match and stem_match.group(1) in gen_by_id:
                matched_gen = gen_by_id[stem_match.group(1)]
            elif _safe_str(img.get("template_name")).lower() in gen_by_name:
                matched_gen = gen_by_name[_safe_str(img.get("template_name")).lower()]

        if matched_gen:
            img["template_id"] = img["template_id"] or matched_gen["id"]
            img["template_name"] = img["template_name"] if img["template_name"] != img["filename"] else matched_gen["name"]
            img["title"] = img["template_name"]
            img["style"] = img["style"] or matched_gen["style"]
            img["template_description"] = img["template_description"] or matched_gen["description"]
            img["preview_url"] = matched_gen["preview_url"]
            img["preview_available"] = True
        else:
            img["preview_url"] = ""
            img["preview_available"] = False

        img["is_selected"] = (
            img["filename"] in selected_file_set
            or (bool(img.get("template_id")) and str(img["template_id"]) in selected_id_set)
            or (_safe_str(img.get("template_name")).lower() in selected_name_set)
        )

    # Enrich generated_templates with matching image_url and is_selected flag.
    for gen in generated_templates:
        expected_svg = f"template-{gen['id']}.svg"
        matched_img = image_by_file.get(expected_svg)
        gen["image_file"] = matched_img["filename"] if matched_img else ""
        gen["image_url"] = matched_img["url"] if matched_img else ""
        gen["image_available"] = bool(matched_img)
        gen["is_selected"] = (
            str(gen["id"]) in selected_id_set
            or _safe_str(gen.get("name")).lower() in selected_name_set
            or (bool(gen["image_file"]) and gen["image_file"] in selected_file_set)
        )

    normalized_templates = []
    for tpl in selected_templates:
        if not isinstance(tpl, dict):
            continue
        tpl_id = _safe_str(tpl.get("id"))
        tpl_name = _safe_str(tpl.get("name")) or "Untitled Template"
        tpl_style = _safe_str(tpl.get("style"))

        matched_gen = gen_by_id.get(tpl_id) or gen_by_name.get(tpl_name.lower())
        image_file = _safe_str(tpl.get("image_file")) or Path(
            _safe_str(tpl.get("local_image_path"))
        ).name
        if not image_file and tpl_id:
            candidate_name = f"template-{tpl_id}.svg"
            if candidate_name in image_by_file:
                image_file = candidate_name

        matched_img = image_by_file.get(image_file)
        if not matched_img and tpl_id:
            for img in images:
                if str(img.get("template_id")) == tpl_id:
                    matched_img = img
                    image_file = img["filename"]
                    break

        resolved_image_url = matched_img["url"] if matched_img else ""
        resolved_preview_url = matched_gen["preview_url"] if matched_gen else ""
        resolved_desc = (
            _safe_str(tpl.get("description"))
            or (matched_gen["description"] if matched_gen else "")
        )

        normalized_templates.append(
            {
                "id": tpl.get("id", tpl_id),
                "template_id": tpl_id or (matched_gen["id"] if matched_gen else ""),
                "name": tpl_name,
                "template_name": tpl_name,
                "style": tpl_style or (matched_gen["style"] if matched_gen else ""),
                "description": resolved_desc,
                "template_description": resolved_desc,
                "image_file": image_file,
                "template_filename": image_file or (matched_gen["template_filename"] if matched_gen else ""),
                "image_url": resolved_image_url,
                "preview_url": resolved_preview_url,
                "image_available": bool(resolved_image_url),
                "preview_available": bool(resolved_preview_url),
                "is_selected": True,
            }
        )

    raw_ai_summary = local_ai_summary or combined.get("ai_summary")
    ai_summary = _normalize_ai_summary(raw_ai_summary)
    delivery = _normalize_delivery(combined.get("delivery"))

    return {
        "reference_id": reference_id,
        "submitted_at": _safe_str(combined.get("submitted_at")),
        "status": _safe_str(combined.get("status")) or "submitted",
        "delivery": delivery,
        "source": "filesystem",
        "has_readme": readme_path.is_file(),
        "has_user_details_json": (local_dir / "user-details.json").is_file(),
        "user": {
            "full_name": _safe_str(user_raw.get("full_name")),
            "email": _safe_str(user_raw.get("email")),
            "notes": _safe_str(user_raw.get("notes")),
        },
        "project": {
            "project_name": _safe_str(project_raw.get("project_name")),
            "website_category": _safe_str(project_raw.get("website_category")),
            "original_idea": _safe_str(project_raw.get("original_idea")),
            "target_audience": _safe_str(project_raw.get("target_audience")),
            "project_goal": _safe_str(project_raw.get("project_goal")),
            "visual_style": _safe_str(project_raw.get("visual_style")),
            "color_scheme": {
                "name": _safe_str(color_raw.get("name")),
                "primary": _safe_str(color_raw.get("primary")),
                "secondary": _safe_str(color_raw.get("secondary")),
            },
            "other_preferences": _safe_str(project_raw.get("other_preferences")),
            "selected_features": selected_features,
        },
        "questionnaire_answers": combined.get("questionnaire_answers")
        if isinstance(combined.get("questionnaire_answers"), dict)
        else {},
        "selected_templates": normalized_templates,
        "generated_templates": generated_templates,
        "images": images,
        "ai_summary": ai_summary,
    }


def _has_local_html_template(reference_id: str, template_id: str) -> bool:
    if not REFERENCE_ID_PATTERN.match(reference_id) or not TEMPLATE_ID_PATTERN.match(str(template_id)):
        return False
    templates_dir = (SUBMISSION_STORAGE_DIR / reference_id / "templates").resolve()
    target = (templates_dir / f"template-{template_id}.html").resolve()
    return templates_dir.is_dir() and target.parent == templates_dir and target.is_file()


def _normalize_firestore_submission(raw_doc: dict[str, Any]) -> dict[str, Any]:
    """Normalize a Firestore document into the admin API submission schema."""
    ref_id = _safe_str(raw_doc.get("reference_id"))
    user_raw = raw_doc.get("user") if isinstance(raw_doc.get("user"), dict) else {}
    project_raw = (
        raw_doc.get("project") if isinstance(raw_doc.get("project"), dict) else {}
    )
    color_raw = (
        project_raw.get("color_scheme")
        if isinstance(project_raw.get("color_scheme"), dict)
        else {}
    )

    user_name = _safe_str(user_raw.get("full_name") or raw_doc.get("user_name"))
    user_email = _safe_str(user_raw.get("email") or raw_doc.get("user_email"))
    user_notes = _safe_str(user_raw.get("notes") or raw_doc.get("contact_notes"))

    features_raw = project_raw.get("selected_features") or raw_doc.get("selected_features")
    if isinstance(features_raw, list):
        selected_features = [str(f).strip() for f in features_raw if str(f).strip()]
    elif features_raw:
        selected_features = [str(features_raw).strip()]
    else:
        selected_features = []

    raw_delivery = raw_doc.get("delivery")
    if not isinstance(raw_delivery, dict) and raw_doc.get("delivery_status"):
        raw_delivery = {
            "status": raw_doc.get("delivery_status"),
            "delivered_at": raw_doc.get("delivery_timestamp"),
        }
    delivery = _normalize_delivery(raw_delivery)

    ai_summary = _normalize_ai_summary(raw_doc.get("ai_summary"))

    raw_generated = (
        raw_doc.get("generated_templates")
        if isinstance(raw_doc.get("generated_templates"), list)
        else []
    )
    raw_selected = (
        raw_doc.get("selected_templates")
        if isinstance(raw_doc.get("selected_templates"), list)
        else []
    )
    raw_images = (
        raw_doc.get("images") if isinstance(raw_doc.get("images"), list) else []
    )

    normalized_generated: list[dict[str, Any]] = []
    gen_by_id: dict[str, dict[str, Any]] = {}
    for idx, gen in enumerate(raw_generated, start=1):
        if not isinstance(gen, dict):
            continue
        tpl_id = _safe_str(gen.get("id") or gen.get("template_id") or idx)
        tpl_name = _safe_str(gen.get("template_name") or gen.get("name")) or f"Template {tpl_id}"
        tpl_style = _safe_str(gen.get("style"))
        tpl_desc = _safe_str(gen.get("template_description") or gen.get("description"))
        image_file = _safe_str(gen.get("image_file")) or f"template-{tpl_id}.svg"
        html_available = _has_local_html_template(ref_id, tpl_id)
        preview_url = (
            f"/api/admin/submissions/{ref_id}/templates/{tpl_id}/preview"
            if html_available
            else ""
        )
        image_url = f"/api/admin/submissions/{ref_id}/images/{image_file}"

        entry = {
            "id": tpl_id,
            "template_id": tpl_id,
            "name": tpl_name,
            "template_name": tpl_name,
            "template_filename": _safe_str(gen.get("template_filename")) or image_file,
            "style": tpl_style,
            "description": tpl_desc,
            "template_description": tpl_desc,
            "image_file": image_file,
            "image_url": image_url,
            "image_available": bool(image_file),
            "preview_url": preview_url,
            "preview_available": html_available,
            "is_selected": bool(gen.get("is_selected")),
        }
        gen_by_id[tpl_id] = entry
        normalized_generated.append(entry)

    normalized_selected: list[dict[str, Any]] = []
    for idx, tpl in enumerate(raw_selected, start=1):
        if not isinstance(tpl, dict):
            continue
        tpl_id = _safe_str(tpl.get("template_id") or tpl.get("id") or idx)
        matched_gen = gen_by_id.get(tpl_id)
        tpl_name = _safe_str(tpl.get("template_name") or tpl.get("name")) or (
            matched_gen["name"] if matched_gen else "Untitled Template"
        )
        tpl_style = _safe_str(tpl.get("style")) or (
            matched_gen["style"] if matched_gen else ""
        )
        tpl_desc = _safe_str(tpl.get("template_description") or tpl.get("description")) or (
            matched_gen["description"] if matched_gen else ""
        )
        image_file = _safe_str(tpl.get("image_file") or tpl.get("template_filename")) or Path(
            _safe_str(tpl.get("local_image_path"))
        ).name or f"template-{tpl_id}.svg"
        image_url = f"/api/admin/submissions/{ref_id}/images/{image_file}" if image_file else ""
        html_available = _has_local_html_template(ref_id, tpl_id)
        preview_url = (
            f"/api/admin/submissions/{ref_id}/templates/{tpl_id}/preview"
            if html_available
            else ""
        )

        normalized_selected.append(
            {
                "id": tpl.get("id", tpl_id),
                "template_id": tpl_id,
                "name": tpl_name,
                "template_name": tpl_name,
                "style": tpl_style,
                "description": tpl_desc,
                "template_description": tpl_desc,
                "image_file": image_file,
                "template_filename": image_file,
                "image_url": image_url,
                "preview_url": preview_url,
                "image_available": bool(image_url),
                "preview_available": html_available,
                "is_selected": True,
            }
        )

    normalized_images: list[dict[str, Any]] = []
    seen_img_files: set[str] = set()
    for img in raw_images:
        if not isinstance(img, dict):
            continue
        filename = _safe_str(img.get("filename") or img.get("template_filename"))
        if not filename or filename in seen_img_files:
            continue
        seen_img_files.add(filename)
        tpl_id = _safe_str(img.get("template_id"))
        html_available = bool(tpl_id and _has_local_html_template(ref_id, tpl_id))
        img_url = f"/api/admin/submissions/{ref_id}/images/{filename}"
        normalized_images.append(
            {
                "filename": filename,
                "template_id": tpl_id,
                "template_name": _safe_str(img.get("template_name") or img.get("title")) or filename,
                "template_filename": filename,
                "template_description": _safe_str(img.get("template_description")),
                "title": _safe_str(img.get("title") or img.get("template_name")) or filename,
                "style": _safe_str(img.get("style")),
                "url": img_url,
                "image_url": img_url,
                "preview_url": (
                    f"/api/admin/submissions/{ref_id}/templates/{tpl_id}/preview"
                    if html_available
                    else ""
                ),
                "preview_available": html_available,
                "is_selected": bool(img.get("is_selected")),
            }
        )

    # Guarantee every selected template is represented in normalized_images.
    for sel in normalized_selected:
        if sel["image_file"] and sel["image_file"] not in seen_img_files:
            seen_img_files.add(sel["image_file"])
            normalized_images.append(
                {
                    "filename": sel["image_file"],
                    "template_id": sel["template_id"],
                    "template_name": sel["template_name"],
                    "template_filename": sel["image_file"],
                    "template_description": sel["template_description"],
                    "title": sel["template_name"],
                    "style": sel["style"],
                    "url": sel["image_url"],
                    "image_url": sel["image_url"],
                    "preview_url": sel["preview_url"],
                    "preview_available": sel["preview_available"],
                    "is_selected": True,
                }
            )

    return {
        "reference_id": ref_id,
        "submitted_at": _safe_str(raw_doc.get("submitted_at")),
        "status": _safe_str(raw_doc.get("status")) or "submitted",
        "delivery": delivery,
        "source": "firestore",
        "user": {
            "full_name": user_name,
            "email": user_email,
            "notes": user_notes,
        },
        "project": {
            "project_name": _safe_str(project_raw.get("project_name") or raw_doc.get("project_name")),
            "website_category": _safe_str(
                project_raw.get("website_category") or raw_doc.get("project_category")
            ),
            "original_idea": _safe_str(
                project_raw.get("original_idea") or raw_doc.get("original_idea")
            ),
            "target_audience": _safe_str(
                project_raw.get("target_audience") or raw_doc.get("target_audience")
            ),
            "project_goal": _safe_str(
                project_raw.get("project_goal") or raw_doc.get("project_goals")
            ),
            "visual_style": _safe_str(
                project_raw.get("visual_style") or raw_doc.get("visual_style")
            ),
            "color_scheme": {
                "name": _safe_str(color_raw.get("name")),
                "primary": _safe_str(
                    color_raw.get("primary") or raw_doc.get("primary_color")
                ),
                "secondary": _safe_str(
                    color_raw.get("secondary") or raw_doc.get("secondary_color")
                ),
            },
            "other_preferences": _safe_str(project_raw.get("other_preferences")),
            "selected_features": selected_features,
        },
        "questionnaire_answers": (
            raw_doc.get("questionnaire_answers")
            if isinstance(raw_doc.get("questionnaire_answers"), dict)
            else {}
        ),
        "basic_answers": (
            raw_doc.get("basic_answers")
            if isinstance(raw_doc.get("basic_answers"), dict)
            else (
                raw_doc.get("questionnaire_answers")
                if isinstance(raw_doc.get("questionnaire_answers"), dict)
                else {}
            )
        ),
        "ai_questions": (
            raw_doc.get("ai_questions")
            if isinstance(raw_doc.get("ai_questions"), list)
            else []
        ),
        "ai_answers": (
            raw_doc.get("ai_answers")
            if isinstance(raw_doc.get("ai_answers"), list)
            else normalize_ai_discovery_responses(
                raw_doc.get("ai_questions")
                if isinstance(raw_doc.get("ai_questions"), list)
                else [],
                raw_doc.get("ai_answers"),
            )
        ),
        "final_requirements": (
            raw_doc.get("final_requirements")
            if isinstance(raw_doc.get("final_requirements"), dict)
            else None
        ),
        "generation_job_id": _safe_str(raw_doc.get("generation_job_id")) or None,
        "generation_metadata": (
            raw_doc.get("generation_metadata")
            if isinstance(raw_doc.get("generation_metadata"), dict)
            else None
        ),
        "selected_templates": normalized_selected,
        "generated_templates": normalized_generated,
        "images": normalized_images,
        "ai_summary": ai_summary,
    }


def list_all_submissions() -> list[dict[str, Any]]:
    """Load all submissions directly from Firebase Firestore."""
    db = get_firestore_client()
    submissions: list[dict[str, Any]] = []
    for snap in db.collection(FIRESTORE_COLLECTION).stream():
        raw = snap.to_dict() or {}
        if not isinstance(raw, dict):
            continue
        if not raw.get("reference_id"):
            raw["reference_id"] = snap.id
        submissions.append(_normalize_firestore_submission(raw))

    def _sort_key(item: dict[str, Any]) -> tuple[float, str]:
        dt = _parse_iso_datetime(item.get("submitted_at"))
        ts = dt.timestamp() if dt else 0.0
        return (ts, item.get("reference_id", ""))

    submissions.sort(key=_sort_key, reverse=True)
    return submissions


def get_submission_by_reference_id(reference_id: str) -> dict[str, Any]:
    ref_id = validate_reference_id(reference_id)
    db = get_firestore_client()
    snap = db.collection(FIRESTORE_COLLECTION).document(ref_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")
    raw = snap.to_dict() or {}
    if not raw.get("reference_id"):
        raw["reference_id"] = snap.id
    return _normalize_firestore_submission(raw)


def get_submission_for_receipt(
    reference_id: str,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Fetch a saved Firestore submission strictly for receipt generation after verifying session ownership."""
    ref_id = validate_reference_id(reference_id)
    db = get_firestore_client()
    snap = db.collection(FIRESTORE_COLLECTION).document(ref_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")
    raw = snap.to_dict() or {}
    if not raw.get("reference_id"):
        raw["reference_id"] = snap.id

    stored_session = _safe_str(raw.get("session_id"))
    provided_session = _safe_str(session_id)
    if stored_session:
        if not provided_session or not hmac.compare_digest(stored_session, provided_session):
            raise HTTPException(
                status_code=403,
                detail="Session verification failed for this submission receipt.",
            )

    return _normalize_firestore_submission(raw)


def get_saved_template_html(reference_id: str, template_id: str) -> str:
    ref_id = validate_reference_id(reference_id)
    tpl_id = validate_template_id(template_id)

    templates_dir = (SUBMISSION_STORAGE_DIR / ref_id / "templates").resolve()
    if not templates_dir.is_dir():
        raise HTTPException(status_code=404, detail="Generated template preview not found.")

    target = (templates_dir / f"template-{tpl_id}.html").resolve()
    if target.parent != templates_dir or not target.is_file():
        raise HTTPException(status_code=404, detail="Generated template preview not found.")

    return target.read_text(encoding="utf-8")


def compute_dashboard_stats(submissions: list[dict[str, Any]]) -> dict[str, int]:
    now_utc = datetime.now(timezone.utc)
    today_date = now_utc.date()
    todays_count = 0
    recent_count = 0
    ai_summary_count = 0
    pending_count = 0
    delivered_count = 0

    for item in submissions:
        dt = _parse_iso_datetime(item.get("submitted_at"))
        if dt is not None:
            sub_date = dt.astimezone(timezone.utc).date()
            if sub_date == today_date:
                todays_count += 1
            delta_days = (today_date - sub_date).days
            if 0 <= delta_days <= 7:
                recent_count += 1
        if item.get("ai_summary", {}).get("available"):
            ai_summary_count += 1
        delivery_status = item.get("delivery", {}).get("status", "pending")
        if delivery_status == "delivered":
            delivered_count += 1
        else:
            pending_count += 1

    return {
        "total_submissions": len(submissions),
        "pending_submissions": pending_count,
        "delivered_submissions": delivered_count,
        "todays_submissions": todays_count,
        "recent_submissions": recent_count,
        "ai_summaries_available": ai_summary_count,
        "recent_window_days": 7,
    }


def update_submission_delivery_status(reference_id: str, requested_status: str) -> dict[str, Any]:
    """Update a submission's delivery status and timestamp inside Firestore."""
    ref_id = validate_reference_id(reference_id)
    normalized_status = _safe_str(requested_status).lower()
    if normalized_status not in {"pending", "delivered"}:
        raise HTTPException(
            status_code=400,
            detail="Delivery status must be 'pending' or 'delivered'.",
        )

    db = get_firestore_client()
    doc_ref = db.collection(FIRESTORE_COLLECTION).document(ref_id)

    with STORAGE_WRITE_LOCK:
        snap = doc_ref.get()
        if not snap.exists:
            raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")

        delivered_at = (
            datetime.now(timezone.utc).isoformat()
            if normalized_status == "delivered"
            else None
        )
        delivery_record = {
            "status": normalized_status,
            "delivered_at": delivered_at,
        }

        doc_ref.update(
            {
                "delivery": delivery_record,
                "delivery_status": normalized_status,
                "delivery_timestamp": delivered_at,
            }
        )

        # Best-effort sync to any local submission-logs directory if present.
        details_path = (SUBMISSION_STORAGE_DIR / ref_id / "user-details.json").resolve()
        if (
            SUBMISSION_STORAGE_DIR.is_dir()
            and details_path.is_file()
            and details_path.parent.parent == SUBMISSION_STORAGE_DIR.resolve()
        ):
            existing_json = _read_json_safe(details_path)
            if isinstance(existing_json, dict):
                existing_json["delivery"] = delivery_record
                details_path.write_text(json.dumps(existing_json, indent=2), encoding="utf-8")

    return {
        "success": True,
        "reference_id": ref_id,
        "delivery": delivery_record,
        "persisted_to": ["firestore"],
    }


def resolve_submission_image_path(reference_id: str, filename: str) -> Path:
    ref_id = validate_reference_id(reference_id)
    safe_name = validate_image_filename(filename)

    images_dir = (SUBMISSION_STORAGE_DIR / ref_id / "images").resolve()
    if images_dir.is_dir():
        target = (images_dir / safe_name).resolve()
        if target.parent == images_dir and target.is_file():
            return target

    if PUBLIC_IMAGES_DIR.is_dir():
        public_target = (PUBLIC_IMAGES_DIR / safe_name).resolve()
        if public_target.parent == PUBLIC_IMAGES_DIR.resolve() and public_target.is_file():
            return public_target

    raise HTTPException(status_code=404, detail="Submission image not found.")


def render_fallback_submission_svg(reference_id: str, filename: str) -> str | None:
    """Reconstruct a lightweight SVG preview from Firestore metadata when ephemeral local files are absent."""
    safe_name = validate_image_filename(filename)
    if Path(safe_name).suffix.lower() != ".svg":
        return None

    submission = get_submission_by_reference_id(reference_id)
    project = submission.get("project") or {}
    colors = project.get("color_scheme") or {}

    matched_meta = None
    for item in [
        *(submission.get("images") or []),
        *(submission.get("selected_templates") or []),
        *(submission.get("generated_templates") or []),
    ]:
        if not isinstance(item, dict):
            continue
        item_file = _safe_str(
            item.get("filename") or item.get("image_file") or item.get("template_filename")
        )
        if item_file == safe_name:
            matched_meta = item
            break

    if not matched_meta:
        return None

    return _build_template_preview_svg(
        template_name=_safe_str(
            matched_meta.get("template_name")
            or matched_meta.get("name")
            or matched_meta.get("title")
        )
        or safe_name,
        template_style=_safe_str(matched_meta.get("style")),
        template_description=_safe_str(
            matched_meta.get("template_description") or matched_meta.get("description")
        ),
        project_name=_safe_str(project.get("project_name")),
        primary_color=_safe_str(colors.get("primary")),
        secondary_color=_safe_str(colors.get("secondary")),
    )


def _build_groq_prompt(submission: dict[str, Any]) -> str:
    user = submission.get("user", {})
    project = submission.get("project", {})
    colors = project.get("color_scheme", {})
    features = project.get("selected_features") or []
    templates = submission.get("selected_templates") or []

    def val_or_missing(v: Any) -> str:
        text = _safe_str(v)
        return text if text else "Not provided"

    template_names = (
        ", ".join(
            f"{t.get('name', 'Unnamed')} ({t.get('style', 'No style')})"
            for t in templates
        )
        if templates
        else "Not provided"
    )
    feature_text = ", ".join(features) if features else "Not provided"
    ai_answers = submission.get("ai_answers") or []
    discovery_lines = (
        "\n".join(
            f"  - {item.get('question', 'Follow-up')}: {item.get('display_answer', 'Not provided')}"
            for item in ai_answers
            if isinstance(item, dict)
        )
        if ai_answers
        else "  - Not provided"
    )

    return (
        "Summarize the following BriefReady website project submission for an admin reviewer.\n\n"
        f"Reference ID: {submission.get('reference_id')}\n"
        f"Project Name: {val_or_missing(project.get('project_name'))}\n"
        f"Website Category: {val_or_missing(project.get('website_category'))}\n"
        f"Original Project Idea: {val_or_missing(project.get('original_idea'))}\n"
        f"Target Audience: {val_or_missing(project.get('target_audience'))}\n"
        f"Project Goal: {val_or_missing(project.get('project_goal'))}\n"
        f"Visual Style: {val_or_missing(project.get('visual_style'))}\n"
        f"Colour Palette Name: {val_or_missing(colors.get('name'))}\n"
        f"Primary Colour: {val_or_missing(colors.get('primary'))}\n"
        f"Secondary Colour: {val_or_missing(colors.get('secondary'))}\n"
        f"Other Design Preferences: {val_or_missing(project.get('other_preferences'))}\n"
        f"Selected Features: {feature_text}\n"
        f"AI Discovery Answers:\n{discovery_lines}\n"
        f"Selected Design References: {template_names}\n"
        f"Additional User Notes: {val_or_missing(user.get('notes'))}\n"
    )


def generate_and_store_summary(
    reference_id: str,
    *,
    groq_api_key: str | None,
    groq_model: str,
    regenerate: bool = False,
) -> dict[str, Any]:
    submission = get_submission_by_reference_id(reference_id)

    existing_summary = submission.get("ai_summary", {})
    if existing_summary.get("available") and not regenerate:
        return {
            "success": True,
            "reference_id": submission["reference_id"],
            "cached": True,
            "ai_summary": existing_summary,
        }

    if not groq_api_key:
        raise HTTPException(
            status_code=503,
            detail="Groq AI is not configured. Set GROQ_API_KEY in the backend environment to generate project summaries.",
        )

    prompt = _build_groq_prompt(submission)

    try:
        groq_client = Groq(api_key=groq_api_key, timeout=25.0)
        completion = groq_client.chat.completions.create(
            model=groq_model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an assistant helping a product admin quickly understand client website submissions. "
                        "Write one concise, clear paragraph (2 to 4 sentences) summarizing the project based strictly on the provided fields. "
                        "Do not fabricate or assume missing features, goals, or requirements. "
                        "If important details (such as a separate project goal, additional preferences, or notes) are marked 'Not provided', "
                        "explicitly mention that those details were not provided rather than guessing. "
                        "Output only plain prose without markdown headings, bullet lists, or preamble."
                    ),
                },
                {
                    "role": "user",
                    "content": prompt,
                },
            ],
            temperature=0.2,
            max_tokens=450,
        )
        summary_text = ""
        if completion and completion.choices:
            summary_text = _safe_str(completion.choices[0].message.content)
        if not summary_text:
            raise ValueError("Groq returned an empty summary response.")
    except HTTPException:
        raise
    except Exception as exc:
        print(f"[BriefReady Admin] Groq summary generation error for {reference_id}: {type(exc).__name__}")
        raise HTTPException(
            status_code=502,
            detail=f"Groq summary generation failed ({type(exc).__name__}). Please verify Groq availability and try again.",
        )

    summary_record = {
        "available": True,
        "status": "generated",
        "summary": summary_text,
        "model": groq_model,
        "provider": "groq",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    ref_id = submission["reference_id"]
    db = get_firestore_client()
    try:
        db.collection(FIRESTORE_COLLECTION).document(ref_id).update(
            {"ai_summary": summary_record}
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save AI summary to Firestore ({type(exc).__name__}).",
        )

    persisted_to = ["firestore"]
    local_dir = (SUBMISSION_STORAGE_DIR / ref_id).resolve()
    if (
        SUBMISSION_STORAGE_DIR.is_dir()
        and local_dir.parent == SUBMISSION_STORAGE_DIR.resolve()
        and local_dir.is_dir()
    ):
        try:
            (local_dir / "ai-summary.json").write_text(
                json.dumps(summary_record, indent=2),
                encoding="utf-8",
            )
            persisted_to.append("filesystem")
        except Exception:
            pass

    return {
        "success": True,
        "reference_id": ref_id,
        "cached": False,
        "persisted_to": persisted_to,
        "ai_summary": summary_record,
    }


def migrate_local_submissions_to_firestore(dry_run: bool = False) -> dict[str, Any]:
    """Safely migrate existing local submission-logs folders into Firestore without deleting local files."""
    if not SUBMISSION_STORAGE_DIR.is_dir():
        return {
            "migrated": [],
            "skipped_existing": [],
            "errors": [],
            "scanned": 0,
            "dry_run": dry_run,
        }

    db = None if dry_run else get_firestore_client()
    migrated: list[str] = []
    skipped_existing: list[str] = []
    errors: list[dict[str, str]] = []
    scanned = 0

    for entry in sorted(SUBMISSION_STORAGE_DIR.iterdir(), key=lambda p: p.name):
        if not entry.is_dir() or not REFERENCE_ID_PATTERN.match(entry.name):
            continue
        if not (
            (entry / "user-details.json").is_file()
            or (entry / "README.md").is_file()
            or (entry / "images").is_dir()
        ):
            continue

        scanned += 1
        ref_id = entry.name
        try:
            normalized = _build_normalized_submission(ref_id, entry)
            project_raw = normalized.get("project") or {}
            user_raw = normalized.get("user") or {}
            colors_raw = project_raw.get("color_scheme") or {}
            delivery_raw = normalized.get("delivery") or {"status": "pending", "delivered_at": None}

            # Store metadata only (strip any large binary/HTML fields)
            clean_selected = [
                {
                    "id": tpl.get("id", tpl.get("template_id")),
                    "template_id": _safe_str(tpl.get("template_id") or tpl.get("id")),
                    "name": _safe_str(tpl.get("name")),
                    "template_name": _safe_str(tpl.get("template_name") or tpl.get("name")),
                    "style": _safe_str(tpl.get("style")),
                    "description": _safe_str(tpl.get("description")),
                    "template_description": _safe_str(
                        tpl.get("template_description") or tpl.get("description")
                    ),
                    "image_file": _safe_str(tpl.get("image_file")),
                    "template_filename": _safe_str(
                        tpl.get("template_filename") or tpl.get("image_file")
                    ),
                    "image_url": _safe_str(tpl.get("image_url")),
                    "preview_url": "",
                    "is_selected": True,
                }
                for tpl in (normalized.get("selected_templates") or [])
            ]
            clean_generated = [
                {
                    "id": _safe_str(gen.get("id")),
                    "template_id": _safe_str(gen.get("template_id") or gen.get("id")),
                    "name": _safe_str(gen.get("name")),
                    "template_name": _safe_str(gen.get("template_name") or gen.get("name")),
                    "style": _safe_str(gen.get("style")),
                    "description": _safe_str(gen.get("description")),
                    "template_description": _safe_str(
                        gen.get("template_description") or gen.get("description")
                    ),
                    "image_file": _safe_str(gen.get("image_file")),
                    "template_filename": _safe_str(gen.get("template_filename")),
                    "image_url": _safe_str(gen.get("image_url")),
                    "preview_url": "",
                    "is_selected": bool(gen.get("is_selected")),
                }
                for gen in (normalized.get("generated_templates") or [])
            ]
            clean_images = [
                {
                    "filename": _safe_str(img.get("filename")),
                    "template_id": _safe_str(img.get("template_id")),
                    "template_name": _safe_str(img.get("template_name")),
                    "template_filename": _safe_str(img.get("template_filename")),
                    "template_description": _safe_str(img.get("template_description")),
                    "title": _safe_str(img.get("title")),
                    "style": _safe_str(img.get("style")),
                    "url": _safe_str(img.get("url")),
                    "image_url": _safe_str(img.get("image_url")),
                    "is_selected": bool(img.get("is_selected")),
                }
                for img in (normalized.get("images") or [])
            ]

            firestore_doc = {
                "reference_id": ref_id,
                "submitted_at": normalized.get("submitted_at")
                or datetime.now(timezone.utc).isoformat(),
                "session_id": _safe_str(
                    (_read_json_safe(entry / "user-details.json") or {}).get("session_id")
                ),
                "status": normalized.get("status") or "submitted",
                "source": "firestore",
                "migrated_from": "submission-logs",
                "user": user_raw,
                "user_name": _safe_str(user_raw.get("full_name")),
                "user_email": _safe_str(user_raw.get("email")),
                "contact_notes": _safe_str(user_raw.get("notes")),
                "project": project_raw,
                "project_name": _safe_str(project_raw.get("project_name")),
                "project_category": _safe_str(project_raw.get("website_category")),
                "original_idea": _safe_str(project_raw.get("original_idea")),
                "target_audience": _safe_str(project_raw.get("target_audience")),
                "project_goals": _safe_str(project_raw.get("project_goal")) or None,
                "visual_style": _safe_str(project_raw.get("visual_style")),
                "primary_color": _safe_str(colors_raw.get("primary")),
                "secondary_color": _safe_str(colors_raw.get("secondary")),
                "selected_features": list(project_raw.get("selected_features") or []),
                "questionnaire_answers": normalized.get("questionnaire_answers") or {},
                "delivery": delivery_raw,
                "delivery_status": delivery_raw.get("status", "pending"),
                "delivery_timestamp": delivery_raw.get("delivered_at"),
                "selected_templates": clean_selected,
                "generated_templates": clean_generated,
                "images": clean_images,
                "ai_summary": normalized.get("ai_summary")
                or _normalize_ai_summary(None),
            }

            if dry_run:
                migrated.append(ref_id)
                continue

            doc_ref = db.collection(FIRESTORE_COLLECTION).document(ref_id)
            if doc_ref.get().exists:
                skipped_existing.append(ref_id)
                continue
            try:
                doc_ref.create(firestore_doc)
                migrated.append(ref_id)
            except AlreadyExists:
                skipped_existing.append(ref_id)
        except Exception as exc:
            errors.append({"reference_id": ref_id, "error": str(exc)})

    return {
        "migrated": migrated,
        "skipped_existing": skipped_existing,
        "errors": errors,
        "scanned": scanned,
        "dry_run": dry_run,
    }

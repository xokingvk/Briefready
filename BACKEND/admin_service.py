"""Admin data aggregation, local submission-log parsing, and Groq AI summary service."""
from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from groq import Groq

PROJECT_ROOT = Path(__file__).resolve().parent.parent
_env_logs_dir = os.getenv("SUBMISSION_LOGS_DIR", "").strip()
SUBMISSION_LOGS_DIR = Path(_env_logs_dir) if _env_logs_dir else (PROJECT_ROOT / "submission-logs")

REFERENCE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{3,64}$")
IMAGE_FILENAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,150}$")
ALLOWED_IMAGE_EXTENSIONS = {".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif"}


def validate_reference_id(reference_id: str) -> str:
    value = str(reference_id or "").strip()
    if not REFERENCE_ID_PATTERN.match(value):
        raise HTTPException(
            status_code=400,
            detail="Invalid reference ID. Only letters, numbers, hyphens, and underscores (3-64 chars) are allowed.",
        )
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


def _parse_submission_readme(md_text: str) -> dict[str, Any]:
    """Parse structured fields from a submission-logs/<ref>/README.md file."""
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


def _list_submission_images(submission_dir: Path, reference_id: str, templates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    images_dir = submission_dir / "images"
    if not images_dir.is_dir():
        return []

    resolved_images_dir = images_dir.resolve()
    title_by_file: dict[str, str] = {}
    style_by_file: dict[str, str] = {}
    for tpl in templates:
        if not isinstance(tpl, dict):
            continue
        fname = _safe_str(tpl.get("image_file")) or Path(_safe_str(tpl.get("local_image_path"))).name
        if fname:
            title_by_file[fname] = _safe_str(tpl.get("name")) or fname
            style_by_file[fname] = _safe_str(tpl.get("style"))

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

        items.append(
            {
                "filename": safe_name,
                "title": title_by_file.get(safe_name, safe_name),
                "style": style_by_file.get(safe_name, ""),
                "url": f"/api/admin/submissions/{reference_id}/images/{safe_name}",
                "size_bytes": entry.stat().st_size,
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


def _build_normalized_submission(
    reference_id: str,
    firestore_doc: dict[str, Any] | None = None,
    local_dir: Path | None = None,
) -> dict[str, Any]:
    local_json: dict[str, Any] = {}
    parsed_readme: dict[str, Any] = {}
    local_ai_summary: dict[str, Any] | None = None

    if local_dir and local_dir.is_dir():
        local_json = _read_json_safe(local_dir / "user-details.json") or {}
        readme_path = local_dir / "README.md"
        if readme_path.is_file():
            try:
                parsed_readme = _parse_submission_readme(
                    readme_path.read_text(encoding="utf-8")
                )
            except Exception:
                parsed_readme = {}
        local_ai_summary = _read_json_safe(local_dir / "ai-summary.json")

    local_merged = _merge_dicts(local_json, parsed_readme)
    combined = _merge_dicts(firestore_doc or {}, local_merged)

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

    images = (
        _list_submission_images(local_dir, reference_id, selected_templates)
        if local_dir
        else []
    )
    image_url_by_file = {img["filename"]: img["url"] for img in images}

    normalized_templates = []
    for tpl in selected_templates:
        if not isinstance(tpl, dict):
            continue
        image_file = _safe_str(tpl.get("image_file")) or Path(
            _safe_str(tpl.get("local_image_path"))
        ).name
        resolved_image_url = image_url_by_file.get(image_file)
        if not resolved_image_url:
            src_path = _safe_str(tpl.get("source_image_path"))
            if src_path.startswith("/images/"):
                resolved_image_url = src_path
        normalized_templates.append(
            {
                "id": tpl.get("id", ""),
                "name": _safe_str(tpl.get("name")) or "Untitled Template",
                "style": _safe_str(tpl.get("style")),
                "image_file": image_file,
                "image_url": resolved_image_url or "",
                "chunk_count": tpl.get("chunk_count"),
            }
        )

    # Prefer Firestore ai_summary if available, otherwise local ai-summary.json or inline field.
    raw_ai_summary = (
        (firestore_doc or {}).get("ai_summary")
        or local_ai_summary
        or combined.get("ai_summary")
    )
    ai_summary = _normalize_ai_summary(raw_ai_summary)

    submitted_at = _safe_str(combined.get("submitted_at"))
    if not submitted_at and combined.get("created_at"):
        created_dt = _parse_iso_datetime(combined.get("created_at"))
        if created_dt:
            submitted_at = created_dt.isoformat()

    if firestore_doc and local_dir:
        source = "firestore+local"
    elif firestore_doc:
        source = "firestore"
    else:
        source = "local"

    return {
        "reference_id": reference_id,
        "submitted_at": submitted_at,
        "status": _safe_str(combined.get("status")) or "submitted",
        "source": source,
        "has_readme": bool(local_dir and (local_dir / "README.md").is_file()),
        "has_user_details_json": bool(
            local_dir and (local_dir / "user-details.json").is_file()
        ),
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
        "selected_templates": normalized_templates,
        "images": images,
        "ai_summary": ai_summary,
    }


def list_all_submissions(db: Any = None) -> list[dict[str, Any]]:
    """Load and merge submissions from Firestore and local submission-logs/."""
    firestore_by_ref: dict[str, dict[str, Any]] = {}
    if db is not None:
        try:
            for doc in db.collection("submission_logs").stream():
                data = doc.to_dict() or {}
                ref_id = _safe_str(data.get("reference_id")) or doc.id
                if REFERENCE_ID_PATTERN.match(ref_id):
                    firestore_by_ref[ref_id] = data
        except Exception as exc:
            print(f"[BriefReady Admin] Firestore read warning: {exc}")

    local_dirs_by_ref: dict[str, Path] = {}
    if SUBMISSION_LOGS_DIR.is_dir():
        for entry in SUBMISSION_LOGS_DIR.iterdir():
            if not entry.is_dir():
                continue
            if not REFERENCE_ID_PATTERN.match(entry.name):
                continue
            # Only treat folder as a submission if it has expected files.
            if (
                (entry / "user-details.json").is_file()
                or (entry / "README.md").is_file()
                or (entry / "images").is_dir()
            ):
                local_dirs_by_ref[entry.name] = entry

    all_refs = set(firestore_by_ref.keys()) | set(local_dirs_by_ref.keys())
    submissions = [
        _build_normalized_submission(
            ref_id,
            firestore_doc=firestore_by_ref.get(ref_id),
            local_dir=local_dirs_by_ref.get(ref_id),
        )
        for ref_id in all_refs
    ]

    def _sort_key(item: dict[str, Any]) -> tuple[float, str]:
        dt = _parse_iso_datetime(item.get("submitted_at"))
        ts = dt.timestamp() if dt else 0.0
        return (ts, item.get("reference_id", ""))

    submissions.sort(key=_sort_key, reverse=True)
    return submissions


def _list_firestore_generated_templates(reference_id: str, db: Any) -> list[dict[str, Any]]:
    if db is None:
        return []
    try:
        docs = (
            db.collection("submission_logs")
            .document(reference_id)
            .collection("generated_templates")
            .stream()
        )
        items: list[dict[str, Any]] = []
        for doc in docs:
            data = doc.to_dict() or {}
            tpl_id = _safe_str(data.get("template_id")) or doc.id
            if not tpl_id:
                continue
            items.append(
                {
                    "id": tpl_id,
                    "name": _safe_str(data.get("name")) or f"Template {tpl_id}",
                    "style": _safe_str(data.get("style")),
                    "description": _safe_str(data.get("description")),
                    "chunk_count": data.get("chunk_count", 0),
                    "size_bytes": data.get("size_bytes", 0),
                    "preview_url": f"/api/admin/submissions/{reference_id}/templates/{tpl_id}/preview",
                }
            )
        items.sort(key=lambda item: str(item.get("id", "")))
        return items
    except Exception as exc:
        print(f"[BriefReady Admin] Firestore generated_templates warning for {reference_id}: {exc}")
        return []


def get_firestore_template_html(reference_id: str, template_id: str, db: Any = None) -> str:
    ref_id = validate_reference_id(reference_id)
    tpl_id = validate_reference_id(template_id) if len(str(template_id or "").strip()) >= 3 else re.sub(
        r"[^A-Za-z0-9_-]", "", str(template_id or "").strip()
    )
    if not tpl_id:
        raise HTTPException(status_code=400, detail="Invalid template ID.")
    if db is None:
        raise HTTPException(status_code=503, detail="Firestore is not configured.")

    tpl_ref = (
        db.collection("submission_logs")
        .document(ref_id)
        .collection("generated_templates")
        .document(tpl_id)
    )
    snap = tpl_ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Generated template preview not found.")

    chunks = sorted(
        (doc.to_dict() or {} for doc in tpl_ref.collection("chunks").stream()),
        key=lambda c: int(c.get("index", 0)),
    )
    html_content = "".join(str(c.get("content", "")) for c in chunks)
    if not html_content.strip():
        raise HTTPException(status_code=404, detail="Template HTML content is empty.")
    return html_content


def get_submission_by_reference_id(reference_id: str, db: Any = None) -> dict[str, Any]:
    ref_id = validate_reference_id(reference_id)

    firestore_doc = None
    if db is not None:
        try:
            snap = db.collection("submission_logs").document(ref_id).get()
            if snap.exists:
                firestore_doc = snap.to_dict() or {}
        except Exception as exc:
            print(f"[BriefReady Admin] Firestore single-doc read warning for {ref_id}: {exc}")

    local_dir: Path | None = None
    if SUBMISSION_LOGS_DIR.is_dir():
        candidate = (SUBMISSION_LOGS_DIR / ref_id).resolve()
        if candidate.parent == SUBMISSION_LOGS_DIR.resolve() and candidate.is_dir():
            if (
                (candidate / "user-details.json").is_file()
                or (candidate / "README.md").is_file()
                or (candidate / "images").is_dir()
            ):
                local_dir = candidate

    if firestore_doc is None and local_dir is None:
        raise HTTPException(
            status_code=404,
            detail=f"Submission '{ref_id}' was not found.",
        )

    submission = _build_normalized_submission(
        ref_id,
        firestore_doc=firestore_doc,
        local_dir=local_dir,
    )
    submission["generated_templates"] = (
        _list_firestore_generated_templates(ref_id, db) if firestore_doc is not None else []
    )
    return submission


def compute_dashboard_stats(submissions: list[dict[str, Any]]) -> dict[str, int]:
    now_utc = datetime.now(timezone.utc)
    today_date = now_utc.date()
    todays_count = 0
    recent_count = 0
    ai_summary_count = 0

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

    return {
        "total_submissions": len(submissions),
        "todays_submissions": todays_count,
        "recent_submissions": recent_count,
        "ai_summaries_available": ai_summary_count,
        "recent_window_days": 7,
    }


def resolve_submission_image_path(reference_id: str, filename: str) -> Path:
    ref_id = validate_reference_id(reference_id)
    safe_name = validate_image_filename(filename)

    images_dir = (SUBMISSION_LOGS_DIR / ref_id / "images").resolve()
    if not images_dir.is_dir():
        raise HTTPException(status_code=404, detail="Submission images directory not found.")

    target = (images_dir / safe_name).resolve()
    if target.parent != images_dir or not target.is_file():
        raise HTTPException(status_code=404, detail="Submission image not found.")

    return target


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
        f"Selected Design References: {template_names}\n"
        f"Additional User Notes: {val_or_missing(user.get('notes'))}\n"
    )


def generate_and_store_summary(
    reference_id: str,
    *,
    db: Any,
    groq_api_key: str | None,
    groq_model: str,
    regenerate: bool = False,
) -> dict[str, Any]:
    submission = get_submission_by_reference_id(reference_id, db=db)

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
        groq_client = Groq(api_key=groq_api_key)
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
        # Never leak secrets in error details or logs.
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

    persisted_to = []

    if db is not None:
        try:
            db.collection("submission_logs").document(submission["reference_id"]).set(
                {"ai_summary": summary_record},
                merge=True,
            )
            persisted_to.append("firestore")
        except Exception as exc:
            print(f"[BriefReady Admin] Firestore summary save warning for {reference_id}: {exc}")

    local_dir = (SUBMISSION_LOGS_DIR / submission["reference_id"]).resolve()
    if (
        SUBMISSION_LOGS_DIR.is_dir()
        and local_dir.parent == SUBMISSION_LOGS_DIR.resolve()
        and local_dir.is_dir()
    ):
        try:
            (local_dir / "ai-summary.json").write_text(
                json.dumps(summary_record, indent=2),
                encoding="utf-8",
            )
            persisted_to.append("local")
        except Exception as exc:
            print(f"[BriefReady Admin] Local summary save warning for {reference_id}: {exc}")

    return {
        "success": True,
        "reference_id": submission["reference_id"],
        "cached": False,
        "persisted_to": persisted_to,
        "ai_summary": summary_record,
    }


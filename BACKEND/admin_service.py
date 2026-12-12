"""File-based submission storage, markdown/JSON parsing, and Groq AI summary service."""
from __future__ import annotations

import html as html_lib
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
from groq import Groq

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
    """Ensure the relative submission-logs directory exists and is writable."""
    storage_path = SUBMISSION_STORAGE_DIR
    try:
        storage_path.mkdir(parents=True, exist_ok=True)
        probe_file = storage_path / ".briefready_write_probe"
        probe_file.write_text("ok", encoding="utf-8")
        probe_file.unlink(missing_ok=True)
        return {
            "storage_dir": "submission-logs",
            "is_render": IS_RENDER_ENV,
            "ready": True,
            "ephemeral": IS_RENDER_ENV,
            "warning": (
                "Render Free uses ephemeral filesystem storage; submissions may be cleared after restarts or redeployments."
                if IS_RENDER_ENV
                else None
            ),
        }
    except Exception as exc:
        return {
            "storage_dir": "submission-logs",
            "is_render": IS_RENDER_ENV,
            "ready": False,
            "ephemeral": IS_RENDER_ENV,
            "warning": f"Storage directory 'submission-logs' is not writable ({type(exc).__name__}).",
        }


def ensure_writable_storage_dir() -> Path:
    """Create submission-logs if missing and return its path."""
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


def save_submission_to_disk(
    payload_data: dict[str, Any],
    generated_templates: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Persist a complete submission into SUBMISSION_STORAGE_DIR/<reference_id>/."""
    storage_dir = ensure_writable_storage_dir()

    with STORAGE_WRITE_LOCK:
        reference_id = _generate_unique_reference_id(
            storage_dir,
            preferred_ref=payload_data.get("reference_id"),
        )

        target_dir = (storage_dir / reference_id).resolve()
        if target_dir.parent != storage_dir.resolve():
            raise HTTPException(status_code=400, detail="Invalid submission target directory.")

        images_dir = target_dir / "images"
        templates_dir = target_dir / "templates"
        images_dir.mkdir(parents=True, exist_ok=False)

        user_data = payload_data.get("user") or {}
        project_data = payload_data.get("project") or {}
        colors_data = project_data.get("color_scheme") or {}
        selected_templates = list(payload_data.get("selected_templates") or [])
        all_generated = list(generated_templates or [])

        saved_images: list[str] = []
        saved_html_templates: list[dict[str, Any]] = []

        # Index generated HTML templates by ID so selected templates can reference them cleanly.
        generated_by_id: dict[str, dict[str, Any]] = {}
        for idx, gen in enumerate(all_generated, start=1):
            if not isinstance(gen, dict):
                continue
            gen_id = validate_template_id(str(gen.get("id") or idx))
            generated_by_id[gen_id] = gen
            html_content = gen.get("html")
            if isinstance(html_content, str) and "<html" in html_content.lower():
                templates_dir.mkdir(parents=True, exist_ok=True)
                html_filename = f"template-{gen_id}.html"
                (templates_dir / html_filename).write_text(html_content, encoding="utf-8")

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
                if svg_filename not in saved_images:
                    saved_images.append(svg_filename)

                saved_html_templates.append(
                    {
                        "id": gen_id,
                        "name": _safe_str(gen.get("name")) or f"Template {gen_id}",
                        "style": _safe_str(gen.get("style")),
                        "description": _safe_str(gen.get("description")),
                        "html_file": f"templates/{html_filename}",
                        "image_file": svg_filename,
                        "local_image_path": f"./images/{svg_filename}",
                    }
                )

        # Normalize selected templates and ensure each selected template also has an image in images/.
        normalized_selected: list[dict[str, Any]] = []
        for idx, tpl in enumerate(selected_templates, start=1):
            tpl_dict = dict(tpl) if isinstance(tpl, dict) else {}
            tpl_id = str(tpl_dict.get("id") or idx)
            safe_tpl_id = re.sub(r"[^A-Za-z0-9_-]", "_", tpl_id) or str(idx)

            image_file = _safe_str(tpl_dict.get("image_file"))
            source_path = _safe_str(tpl_dict.get("source_image_path"))

            # 1) Copy static image from public/images if referenced and present.
            if not image_file and source_path:
                image_file = Path(source_path).name

            if image_file:
                try:
                    image_file = validate_image_filename(image_file)
                except HTTPException:
                    image_file = ""

            if image_file and not (images_dir / image_file).is_file():
                candidate_src = (PUBLIC_IMAGES_DIR / image_file).resolve()
                if (
                    PUBLIC_IMAGES_DIR.is_dir()
                    and candidate_src.parent == PUBLIC_IMAGES_DIR.resolve()
                    and candidate_src.is_file()
                ):
                    shutil.copy2(candidate_src, images_dir / image_file)
                    if image_file not in saved_images:
                        saved_images.append(image_file)

            # 2) If generated template already created template-<id>.svg, link it.
            gen_svg = f"template-{safe_tpl_id}.svg"
            if (not image_file or not (images_dir / image_file).is_file()) and (images_dir / gen_svg).is_file():
                image_file = gen_svg

            # 3) Otherwise create a clean SVG preview card for the selected template in images/.
            if not image_file or not (images_dir / image_file).is_file():
                image_file = f"template-{safe_tpl_id}.svg"
                svg_content = _build_template_preview_svg(
                    template_name=_safe_str(tpl_dict.get("name")) or f"Template {safe_tpl_id}",
                    template_style=_safe_str(tpl_dict.get("style")),
                    template_description=_safe_str(
                        tpl_dict.get("description")
                        or generated_by_id.get(safe_tpl_id, {}).get("description")
                    ),
                    project_name=_safe_str(project_data.get("project_name")),
                    primary_color=_safe_str(colors_data.get("primary")),
                    secondary_color=_safe_str(colors_data.get("secondary")),
                )
                (images_dir / image_file).write_text(svg_content, encoding="utf-8")
                if image_file not in saved_images:
                    saved_images.append(image_file)

            normalized_selected.append(
                {
                    "id": tpl_dict.get("id", safe_tpl_id),
                    "name": _safe_str(tpl_dict.get("name")) or f"Template {safe_tpl_id}",
                    "style": _safe_str(tpl_dict.get("style")),
                    "image_file": image_file,
                    "local_image_path": f"./images/{image_file}",
                    "source_image_path": source_path,
                }
            )

        record = {
            "reference_id": reference_id,
            "submitted_at": _safe_str(payload_data.get("submitted_at"))
            or datetime.now(timezone.utc).isoformat(),
            "session_id": _safe_str(payload_data.get("session_id")),
            "status": "submitted",
            "user": {
                "full_name": _safe_str(user_data.get("full_name")),
                "email": _safe_str(user_data.get("email")),
                "notes": _safe_str(user_data.get("notes")),
            },
            "project": {
                "project_name": _safe_str(project_data.get("project_name")),
                "website_category": _safe_str(project_data.get("website_category")),
                "original_idea": _safe_str(project_data.get("original_idea")),
                "target_audience": _safe_str(project_data.get("target_audience")),
                "project_goal": project_data.get("project_goal") or None,
                "visual_style": _safe_str(project_data.get("visual_style")),
                "color_scheme": {
                    "name": _safe_str(colors_data.get("name")),
                    "primary": _safe_str(colors_data.get("primary")),
                    "secondary": _safe_str(colors_data.get("secondary")),
                },
                "other_preferences": project_data.get("other_preferences") or None,
                "selected_features": list(project_data.get("selected_features") or []),
            },
            "questionnaire_answers": payload_data.get("answers")
            if isinstance(payload_data.get("answers"), dict)
            else {},
            "delivery": {
                "status": "pending",
                "delivered_at": None,
            },
            "selected_templates": normalized_selected,
            "generated_templates": saved_html_templates,
        }

        ai_summary = payload_data.get("ai_summary")
        if isinstance(ai_summary, dict) and _safe_str(ai_summary.get("summary")):
            (target_dir / "ai-summary.json").write_text(
                json.dumps(ai_summary, indent=2),
                encoding="utf-8",
            )
            record["ai_summary"] = ai_summary

        (target_dir / "user-details.json").write_text(
            json.dumps(record, indent=2),
            encoding="utf-8",
        )
        (target_dir / "README.md").write_text(
            _format_submission_readme(record),
            encoding="utf-8",
        )
        _update_submissions_index(storage_dir, record)

        return {
            "reference_id": reference_id,
            "folder": str(target_dir),
            "files": [
                "user-details.json",
                "README.md",
                *[f"images/{name}" for name in saved_images],
                *[tpl["html_file"] for tpl in saved_html_templates],
            ],
            "saved_template_count": len(saved_html_templates),
            "saved_image_count": len(saved_images),
        }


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


def list_all_submissions() -> list[dict[str, Any]]:
    """Load all submissions directly from SUBMISSION_STORAGE_DIR."""
    if not SUBMISSION_STORAGE_DIR.is_dir():
        return []

    submissions: list[dict[str, Any]] = []
    for entry in SUBMISSION_STORAGE_DIR.iterdir():
        if not entry.is_dir():
            continue
        if not REFERENCE_ID_PATTERN.match(entry.name):
            continue
        if (
            (entry / "user-details.json").is_file()
            or (entry / "README.md").is_file()
            or (entry / "images").is_dir()
        ):
            submissions.append(_build_normalized_submission(entry.name, entry))

    def _sort_key(item: dict[str, Any]) -> tuple[float, str]:
        dt = _parse_iso_datetime(item.get("submitted_at"))
        ts = dt.timestamp() if dt else 0.0
        return (ts, item.get("reference_id", ""))

    submissions.sort(key=_sort_key, reverse=True)
    return submissions


def get_submission_by_reference_id(reference_id: str) -> dict[str, Any]:
    ref_id = validate_reference_id(reference_id)
    if not SUBMISSION_STORAGE_DIR.is_dir():
        raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")

    candidate = (SUBMISSION_STORAGE_DIR / ref_id).resolve()
    if candidate.parent != SUBMISSION_STORAGE_DIR.resolve() or not candidate.is_dir():
        raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")

    if not (
        (candidate / "user-details.json").is_file()
        or (candidate / "README.md").is_file()
        or (candidate / "images").is_dir()
    ):
        raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")

    return _build_normalized_submission(ref_id, candidate)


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
    """Update a submission's delivery status and timestamp inside user-details.json."""
    ref_id = validate_reference_id(reference_id)
    normalized_status = _safe_str(requested_status).lower()
    if normalized_status not in {"pending", "delivered"}:
        raise HTTPException(
            status_code=400,
            detail="Delivery status must be 'pending' or 'delivered'.",
        )

    if not SUBMISSION_STORAGE_DIR.is_dir():
        raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")

    with STORAGE_WRITE_LOCK:
        target_dir = (SUBMISSION_STORAGE_DIR / ref_id).resolve()
        if target_dir.parent != SUBMISSION_STORAGE_DIR.resolve() or not target_dir.is_dir():
            raise HTTPException(status_code=404, detail=f"Submission '{ref_id}' was not found.")

        details_path = target_dir / "user-details.json"
        if details_path.is_file():
            existing_json = _read_json_safe(details_path)
            if existing_json is None:
                raise HTTPException(
                    status_code=500,
                    detail="Submission user-details.json is corrupted and could not be parsed.",
                )
            record = dict(existing_json)
        elif (target_dir / "README.md").is_file() or (target_dir / "images").is_dir():
            # Preserve parsed structure if only README.md existed previously.
            normalized = _build_normalized_submission(ref_id, target_dir)
            record = {
                "reference_id": normalized["reference_id"],
                "submitted_at": normalized["submitted_at"],
                "status": normalized["status"],
                "user": normalized["user"],
                "project": normalized["project"],
                "selected_templates": normalized["selected_templates"],
            }
        else:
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
        record["delivery"] = delivery_record

        details_path.write_text(json.dumps(record, indent=2), encoding="utf-8")

    return {
        "success": True,
        "reference_id": ref_id,
        "delivery": delivery_record,
    }


def resolve_submission_image_path(reference_id: str, filename: str) -> Path:
    ref_id = validate_reference_id(reference_id)
    safe_name = validate_image_filename(filename)

    images_dir = (SUBMISSION_STORAGE_DIR / ref_id / "images").resolve()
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

    local_dir = (SUBMISSION_STORAGE_DIR / submission["reference_id"]).resolve()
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
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail=f"Failed to save AI summary to submission folder ({type(exc).__name__}).",
            )

    return {
        "success": True,
        "reference_id": submission["reference_id"],
        "cached": False,
        "persisted_to": ["filesystem"],
        "ai_summary": summary_record,
    }

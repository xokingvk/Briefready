"""Professional multi-page PDF receipt generator powered by persisted Firestore submissions."""
from __future__ import annotations

import html as html_lib
import io
import re
from datetime import datetime, timezone
from typing import Any

from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# BriefReady visual identity tokens
BR_CHARCOAL = colors.HexColor("#1C1E21")
BR_MUTED = colors.HexColor("#555B64")
BR_SUBTLE = colors.HexColor("#6E747E")
BR_BORDER = colors.HexColor("#E2E4E9")
BR_SURFACE = colors.HexColor("#FAFAF8")
BR_BLUE = colors.HexColor("#3B5BDB")
BR_BLUE_LIGHT = colors.HexColor("#EEF2FF")
BR_GREEN = colors.HexColor("#2F6F5E")
BR_GREEN_LIGHT = colors.HexColor("#EDF5F2")

LEGACY_LABELS = {
    "ecommerce": "E-commerce Store",
    "saas": "SaaS / Software Product",
    "portfolio": "Portfolio / Creative Studio",
    "service": "Company / Service Business",
    "editorial": "Editorial / Publication",
    "minimal-editorial": "Minimal & Editorial",
    "modern-saas": "Modern Structured SaaS",
    "warm-crafted": "Warm & Crafted",
    "bold-contrast": "Bold & High-Contrast",
    "hero-cta": "Hero Banner & Primary CTA",
    "catalog-showcase": "Product or Service Showcase",
    "how-it-works": "How It Works / Process Steps",
    "testimonials": "Customer Reviews & Social Proof",
    "pricing": "Pricing Tiers or Packages",
    "about-story": "Brand Story / About Section",
    "contact-form": "Contact & Inquiry Form",
    "newsletter": "Newsletter / Email Capture",
}


def _safe_text(value: Any, fallback: str = "Not provided") -> str:
    if value is None:
        return fallback
    text = str(value).strip()
    return text if text else fallback


def _esc(value: Any, fallback: str = "Not provided") -> str:
    return html_lib.escape(_safe_text(value, fallback)).replace("\n", "<br/>")


def _format_label(value: Any, fallback: str = "Not provided") -> str:
    raw = _safe_text(value, "")
    if not raw:
        return fallback
    return LEGACY_LABELS.get(raw, raw)


def _format_timestamp(iso_str: Any) -> str:
    raw = _safe_text(iso_str, "")
    if not raw:
        return "Not provided"
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%b %d, %Y at %H:%M UTC")
    except ValueError:
        return raw


def _hex_or_default(value: Any, default_hex: str) -> str:
    raw = _safe_text(value, "")
    return raw if re.match(r"^#[0-9A-Fa-f]{6}$", raw) else default_hex


def _build_color_swatch_card(label: str, hex_value: str, palette_name: str) -> Drawing:
    clean_hex = _hex_or_default(hex_value, "#3B5BDB")
    d = Drawing(220, 34)
    d.add(
        Rect(
            0,
            2,
            28,
            28,
            rx=4,
            ry=4,
            fillColor=colors.HexColor(clean_hex),
            strokeColor=BR_BORDER,
            strokeWidth=0.8,
        )
    )
    d.add(
        String(
            38,
            19,
            f"{label}: {clean_hex}",
            fontName="Helvetica-Bold",
            fontSize=9.5,
            fillColor=BR_CHARCOAL,
        )
    )
    d.add(
        String(
            38,
            6,
            palette_name or "Custom Palette",
            fontName="Helvetica",
            fontSize=8,
            fillColor=BR_SUBTLE,
        )
    )
    return d


def generate_submission_receipt_pdf(submission: dict[str, Any]) -> bytes:
    """Render a multi-page printable PDF receipt strictly from saved Firestore submission data."""
    ref_id = _safe_text(submission.get("reference_id"), "BR-UNKNOWN")
    submitted_display = _format_timestamp(submission.get("submitted_at"))
    user = submission.get("user") or {}
    project = submission.get("project") or {}
    colors_data = project.get("color_scheme") or {}
    features = project.get("selected_features") or []
    ai_answers = submission.get("ai_answers") or []
    selected_templates = submission.get("selected_templates") or []
    final_req = submission.get("final_requirements") or {}
    delivery = submission.get("delivery") or {}

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.65 * inch,
        title=f"BriefReady Submission Receipt - {ref_id}",
        author="BriefReady",
    )

    base = getSampleStyleSheet()
    styles = {
        "brand": ParagraphStyle(
            "Brand",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=15,
            textColor=colors.white,
            leading=18,
        ),
        "brandSub": ParagraphStyle(
            "BrandSub",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9,
            textColor=colors.HexColor("#DCE4FF"),
            leading=12,
        ),
        "refRight": ParagraphStyle(
            "RefRight",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            textColor=colors.white,
            alignment=TA_RIGHT,
            leading=13,
        ),
        "refRightSub": ParagraphStyle(
            "RefRightSub",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            textColor=colors.HexColor("#DCE4FF"),
            alignment=TA_RIGHT,
            leading=12,
        ),
        "sectionHeading": ParagraphStyle(
            "SectionHeading",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.5,
            textColor=BR_BLUE,
            spaceBefore=12,
            spaceAfter=6,
            leading=15,
            keepWithNext=True,
        ),
        "label": ParagraphStyle(
            "FieldLabel",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            textColor=BR_SUBTLE,
            leading=11,
        ),
        "value": ParagraphStyle(
            "FieldValue",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.8,
            textColor=BR_CHARCOAL,
            leading=14,
        ),
        "questionTitle": ParagraphStyle(
            "QuestionTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=9.5,
            textColor=BR_CHARCOAL,
            leading=13,
        ),
        "questionAnswer": ParagraphStyle(
            "QuestionAnswer",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            textColor=BR_MUTED,
            leading=13.5,
        ),
        "muted": ParagraphStyle(
            "Muted",
            parent=base["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=9.5,
            textColor=BR_SUBTLE,
            leading=13,
        ),
    }

    content_width = doc.width
    story: list[Any] = []

    # 1. Brand Header Banner
    header_table = Table(
        [
            [
                [
                    Paragraph("BriefReady", styles["brand"]),
                    Paragraph("Project Submission Receipt", styles["brandSub"]),
                ],
                [
                    Paragraph(f"Ref: {_esc(ref_id)}", styles["refRight"]),
                    Paragraph(f"Submitted: {_esc(submitted_display)}", styles["refRightSub"]),
                ],
            ]
        ],
        colWidths=[content_width * 0.52, content_width * 0.48],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BR_BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (-1, -1), 12),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                ("ROUNDEDCORNERS", [6, 6, 6, 6]),
            ]
        )
    )
    story.append(header_table)
    story.append(Spacer(1, 12))

    # 2. Project Overview & Submitter Summary
    story.append(Paragraph("Project Overview", styles["sectionHeading"]))

    project_name = _safe_text(project.get("project_name"), "Untitled Project")
    category_display = _format_label(
        (final_req.get("project_overview") or {}).get("website_category")
        or project.get("website_category")
    )
    delivery_status = _safe_text(delivery.get("status"), "pending").capitalize()

    overview_rows = [
        [
            Paragraph("Project Name", styles["label"]),
            Paragraph(_esc(project_name), styles["value"]),
            Paragraph("Reference ID", styles["label"]),
            Paragraph(_esc(ref_id), styles["value"]),
        ],
        [
            Paragraph("Website Category", styles["label"]),
            Paragraph(_esc(category_display), styles["value"]),
            Paragraph("Delivery Status", styles["label"]),
            Paragraph(_esc(delivery_status), styles["value"]),
        ],
        [
            Paragraph("Submitted By", styles["label"]),
            Paragraph(_esc(user.get("full_name")), styles["value"]),
            Paragraph("Contact Email", styles["label"]),
            Paragraph(_esc(user.get("email")), styles["value"]),
        ],
        [
            Paragraph("Submitted At", styles["label"]),
            Paragraph(_esc(submitted_display), styles["value"]),
            Paragraph("Notes", styles["label"]),
            Paragraph(_esc(user.get("notes"), "None"), styles["value"]),
        ],
    ]
    overview_table = Table(
        overview_rows,
        colWidths=[
            content_width * 0.17,
            content_width * 0.33,
            content_width * 0.17,
            content_width * 0.33,
        ],
    )
    overview_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BR_SURFACE),
                ("GRID", (0, 0), (-1, -1), 0.5, BR_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(overview_table)
    story.append(Spacer(1, 8))

    idea_block = Table(
        [
            [Paragraph("Original Project Idea", styles["label"])],
            [Paragraph(_esc(project.get("original_idea")), styles["value"])],
        ],
        colWidths=[content_width],
    )
    idea_block.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                ("BOX", (0, 0), (-1, -1), 0.6, BR_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (0, 0), 7),
                ("BOTTOMPADDING", (0, 0), (0, 0), 2),
                ("TOPPADDING", (0, 1), (0, 1), 2),
                ("BOTTOMPADDING", (0, 1), (0, 1), 8),
            ]
        )
    )
    story.append(idea_block)

    # 3. Design Preferences & Colour Palette
    story.append(Paragraph("Design Preferences", styles["sectionHeading"]))
    visual_direction = _format_label(
        (final_req.get("design_preferences") or {}).get("visual_style")
        or project.get("visual_style")
    )
    palette_name = _safe_text(colors_data.get("name"), "Custom Palette")
    primary_swatch = _build_color_swatch_card(
        "Primary", colors_data.get("primary"), palette_name
    )
    secondary_swatch = _build_color_swatch_card(
        "Secondary", colors_data.get("secondary"), palette_name
    )

    design_table = Table(
        [
            [
                Paragraph("Visual Direction", styles["label"]),
                Paragraph(_esc(visual_direction), styles["value"]),
            ],
            [primary_swatch, secondary_swatch],
        ],
        colWidths=[content_width * 0.5, content_width * 0.5],
    )
    design_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                ("BOX", (0, 0), (-1, -1), 0.6, BR_BORDER),
                ("LINEBELOW", (0, 0), (-1, 0), 0.5, BR_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(design_table)

    # 4. Selected Homepage Sections & Features
    story.append(
        Paragraph("Requested Homepage Sections & Features", styles["sectionHeading"])
    )
    if isinstance(features, list) and features:
        feature_lines = "<br/>".join(
            f"&bull;&nbsp; {_esc(_format_label(feat))}" for feat in features
        )
        story.append(Paragraph(feature_lines, styles["value"]))
    else:
        story.append(Paragraph("No homepage sections specified.", styles["muted"]))

    # 5. Groq Discovery Questions & User Answers (including Custom 'Other' answers)
    story.append(
        Paragraph("Tailored Project Discovery Answers", styles["sectionHeading"])
    )
    if isinstance(ai_answers, list) and ai_answers:
        for idx, item in enumerate(ai_answers, start=1):
            if not isinstance(item, dict):
                continue
            q_text = _safe_text(item.get("question"), f"Question {idx}")
            is_skipped = bool(item.get("skipped"))
            ans_display = (
                "Skipped by user"
                if is_skipped
                else _safe_text(item.get("display_answer"), "Not provided")
            )
            other_note = _safe_text(item.get("other_text"), "")

            card_rows = [
                [Paragraph(f"Q{idx}. {_esc(q_text)}", styles["questionTitle"])],
                [
                    Paragraph(
                        f"Answer: {_esc(ans_display)}",
                        styles["muted"] if is_skipped else styles["questionAnswer"],
                    )
                ],
            ]
            if other_note and other_note not in ans_display:
                card_rows.append(
                    [
                        Paragraph(
                            f"Custom Detail (Other): {_esc(other_note)}",
                            styles["questionAnswer"],
                        )
                    ]
                )

            q_card = Table(card_rows, colWidths=[content_width])
            q_card.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), BR_SURFACE),
                        ("BOX", (0, 0), (-1, -1), 0.5, BR_BORDER),
                        ("LEFTPADDING", (0, 0), (-1, -1), 10),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                        ("TOPPADDING", (0, 0), (-1, -1), 5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.append(KeepTogether([q_card, Spacer(1, 5)]))
    else:
        story.append(
            Paragraph(
                "No tailored AI discovery answers recorded for this submission.",
                styles["muted"],
            )
        )

    # 6. Final Structured Project Requirements
    story.append(
        Paragraph("Final Structured Project Requirements", styles["sectionHeading"])
    )
    req_points: list[str] = [
        f"Project: {project_name} ({category_display})",
        f"Visual Identity: {visual_direction} using {palette_name} palette "
        f"({_hex_or_default(colors_data.get('primary'), '#3B5BDB')} / "
        f"{_hex_or_default(colors_data.get('secondary'), '#EEF2FF')})",
    ]
    if features:
        req_points.append(
            "Requested Sections: "
            + ", ".join(_format_label(f) for f in features)
        )
    if project.get("target_audience"):
        req_points.append(f"Target Audience: {_safe_text(project.get('target_audience'))}")
    if project.get("project_goal"):
        req_points.append(f"Project Goal: {_safe_text(project.get('project_goal'))}")
    highlights = final_req.get("summary_highlights") if isinstance(final_req, dict) else []
    if isinstance(highlights, list):
        for hl in highlights:
            if hl:
                req_points.append(str(hl))

    story.append(
        Paragraph(
            "<br/>".join(f"&bull;&nbsp; {_esc(line)}" for line in req_points),
            styles["value"],
        )
    )

    # 7. Selected Homepage Templates
    story.append(
        Paragraph(
            f"Selected Homepage Templates ({len(selected_templates)})",
            styles["sectionHeading"],
        )
    )
    if isinstance(selected_templates, list) and selected_templates:
        for idx, tpl in enumerate(selected_templates, start=1):
            if not isinstance(tpl, dict):
                continue
            tpl_name = _safe_text(tpl.get("template_name") or tpl.get("name"), f"Template {idx}")
            tpl_style = _safe_text(tpl.get("style"), "Custom Design")
            tpl_desc = _safe_text(
                tpl.get("template_description") or tpl.get("description"),
                "",
            )
            tpl_rows = [
                [
                    Paragraph(
                        f"{idx}. {_esc(tpl_name)} &mdash; <font color='#3B5BDB'>{_esc(tpl_style)}</font>",
                        styles["questionTitle"],
                    )
                ]
            ]
            if tpl_desc:
                tpl_rows.append([Paragraph(_esc(tpl_desc), styles["questionAnswer"])])

            tpl_box = Table(tpl_rows, colWidths=[content_width])
            tpl_box.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                        ("BOX", (0, 0), (-1, -1), 0.5, BR_BORDER),
                        ("LEFTPADDING", (0, 0), (-1, -1), 10),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(KeepTogether([tpl_box, Spacer(1, 5)]))
    else:
        story.append(
            Paragraph("No homepage templates selected.", styles["muted"])
        )

    story.append(Spacer(1, 10))
    story.append(HRFlowable(width="100%", thickness=0.6, color=BR_BORDER))
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            f"Generated cleanly from BriefReady persistent Firestore record ({_esc(ref_id)}).",
            styles["muted"],
        )
    )

    def _draw_footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(BR_SUBTLE)
        canvas.drawString(
            doc_obj.leftMargin,
            0.42 * inch,
            f"BriefReady Submission Receipt · Reference {ref_id}",
        )
        canvas.drawRightString(
            doc_obj.pagesize[0] - doc_obj.rightMargin,
            0.42 * inch,
            f"Page {doc_obj.page}",
        )
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buffer.getvalue()


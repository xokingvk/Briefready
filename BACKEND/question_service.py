"""Groq-powered dynamic follow-up question generator and structured brief builder."""
from __future__ import annotations

import json
import re
from typing import Any

from fastapi import HTTPException
from groq import Groq

MIN_AI_QUESTIONS = 3
MAX_AI_QUESTIONS = 4
MIN_OPTIONS_PER_QUESTION = 2
MAX_OPTIONS_PER_QUESTION = 7


def _safe_str(value: Any, max_len: int = 2000) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    return text[:max_len]


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse a JSON object cleanly even if wrapped in code fences or extra text."""
    text = (raw_text or "").strip()
    text = re.sub(r"\A```(?:json)?\s*|\s*```\Z", "", text, flags=re.IGNORECASE).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("Groq response did not contain a valid JSON object.")
    parsed = json.loads(text[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("Groq response root must be a JSON object.")
    return parsed


def format_category_display(answers: dict[str, Any]) -> str:
    category = _safe_str(answers.get("website_category"), 150)
    category_other = _safe_str(answers.get("website_category_other"), 200)
    if category.lower() == "other" and category_other:
        return f"Other — {category_other}"
    return category or category_other or "Not specified"


def format_features_list(answers: dict[str, Any]) -> list[str]:
    raw_features = answers.get("core_features")
    features = (
        [str(item).strip() for item in raw_features if str(item).strip()]
        if isinstance(raw_features, list)
        else []
    )
    other_text = _safe_str(answers.get("core_features_other"), 300)
    cleaned: list[str] = []
    for item in features:
        if item.lower() == "other":
            if other_text:
                cleaned.append(f"Other: {other_text}")
        else:
            cleaned.append(item)
    if other_text and not any(item.lower().startswith("other") for item in cleaned):
        cleaned.append(f"Other: {other_text}")
    return cleaned


def _normalize_question_type(raw_type: Any) -> str:
    cleaned = _safe_str(raw_type, 40).lower().replace("-", "_")
    if cleaned in {"multiple_choice", "multi_choice", "multiple", "checkbox", "multi_select"}:
        return "multiple_choice"
    return "single_choice"


def validate_and_normalize_ai_questions(raw_payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Strictly validate Groq-generated MCQ questions before returning to frontend."""
    raw_questions = raw_payload.get("questions")
    if not isinstance(raw_questions, list) or len(raw_questions) < MIN_AI_QUESTIONS:
        raise ValueError(
            f"Expected at least {MIN_AI_QUESTIONS} generated follow-up questions."
        )

    validated: list[dict[str, Any]] = []
    seen_prompts: set[str] = set()

    for idx, item in enumerate(raw_questions[:MAX_AI_QUESTIONS], start=1):
        if not isinstance(item, dict):
            continue

        prompt_text = _safe_str(item.get("question"), 220)
        if len(prompt_text) < 6:
            continue

        norm_prompt = prompt_text.lower()
        if norm_prompt in seen_prompts:
            continue
        seen_prompts.add(norm_prompt)

        q_type = _normalize_question_type(item.get("type"))
        allow_other = bool(item.get("allow_other", True))
        # AI follow-up questions default to optional so users can skip if unsure.
        required = bool(item.get("required", False))

        raw_options = item.get("options")
        if not isinstance(raw_options, list):
            continue

        options: list[str] = []
        seen_opts: set[str] = set()
        has_other = False
        for opt in raw_options:
            opt_text = _safe_str(opt, 100)
            if not opt_text:
                continue
            if opt_text.lower() == "other":
                has_other = True
                continue
            if opt_text.lower() in seen_opts:
                continue
            seen_opts.add(opt_text.lower())
            options.append(opt_text)
            if len(options) >= (MAX_OPTIONS_PER_QUESTION - 1 if allow_other else MAX_OPTIONS_PER_QUESTION):
                break

        if allow_other or has_other:
            allow_other = True
            options.append("Other")

        if len(options) < MIN_OPTIONS_PER_QUESTION:
            continue

        validated.append(
            {
                "id": f"ai_q{len(validated) + 1}",
                "question": prompt_text,
                "type": q_type,
                "options": options,
                "allow_other": allow_other,
                "required": required,
            }
        )

    if len(validated) < MIN_AI_QUESTIONS:
        raise ValueError(
            "Groq did not return enough valid multiple-choice follow-up questions."
        )

    return validated[:MAX_AI_QUESTIONS]


def _build_question_generation_prompt(
    project_idea: str,
    answers: dict[str, Any],
) -> str:
    project_name = _safe_str(answers.get("project_name"), 160) or "Untitled Project"
    category_display = format_category_display(answers)
    visual_style = _safe_str(answers.get("visual_style"), 120) or "Not specified"
    color_scheme = answers.get("color_scheme") if isinstance(answers.get("color_scheme"), dict) else {}
    features = format_features_list(answers)
    features_text = ", ".join(features) if features else "None selected yet"

    return (
        "Analyze the following website project and generate 3 to 4 tailored follow-up multiple-choice questions.\n\n"
        f"Original Project Idea: {_safe_str(project_idea, 2500)}\n"
        f"Project Name: {project_name}\n"
        f"Website Category: {category_display}\n"
        f"Visual Direction: {visual_style}\n"
        f"Preferred Colours: {color_scheme.get('name', 'Custom')} "
        f"(Primary: {color_scheme.get('primary', 'Unspecified')}, Secondary: {color_scheme.get('secondary', 'Unspecified')})\n"
        f"Requested Homepage Sections/Features: {features_text}\n\n"
        "Return ONLY valid JSON matching this exact structure:\n"
        "{\n"
        '  "questions": [\n'
        "    {\n"
        '      "id": "ai_q1",\n'
        '      "question": "Short, non-technical question tailored to this specific website",\n'
        '      "type": "single_choice",\n'
        '      "options": ["Clear Option 1", "Clear Option 2", "Clear Option 3", "Other"],\n'
        '      "allow_other": true,\n'
        '      "required": false\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        "Strict Rules:\n"
        "- Generate 3 or 4 genuinely useful questions specific to THIS project's domain, audience, content, or workflow.\n"
        "- Support ANY website category, including niche, hybrid, or custom 'Other' descriptions.\n"
        "- NEVER assume the site is an online store or needs products, shopping carts, payments, or logins unless relevant to this specific project.\n"
        "- Do NOT ask again for project name, website category, visual style, colours, or homepage sections already chosen above.\n"
        "- Write in warm, plain language for non-technical users (avoid developer jargon).\n"
        "- Use 'single_choice' when one choice fits best or 'multiple_choice' when users may want several options.\n"
        "- Provide 3 to 5 clear options per question, including 'Other' with \"allow_other\": true wherever custom details may help.\n"
        "- Set \"required\": false on optional discovery questions.\n"
        "- Output valid JSON only with no Markdown fences or commentary.\n"
    )


def generate_dynamic_questions(
    *,
    project_idea: str,
    answers: dict[str, Any],
    groq_api_key: str | None,
    groq_model: str,
) -> list[dict[str, Any]]:
    """Call Groq to generate 3-4 validated MCQ follow-up questions tailored to any category."""
    cleaned_idea = _safe_str(project_idea, 3000)
    if len(cleaned_idea) < 5:
        raise HTTPException(
            status_code=400,
            detail="Please provide more detail about your project idea before generating questions.",
        )

    if not groq_api_key:
        raise HTTPException(
            status_code=503,
            detail="Groq AI is not configured on the backend. Set GROQ_API_KEY to generate tailored follow-up questions.",
        )

    prompt = _build_question_generation_prompt(cleaned_idea, answers or {})

    try:
        groq_client = Groq(api_key=groq_api_key, timeout=25.0)
        completion = groq_client.chat.completions.create(
            model=groq_model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an expert product discovery consultant for BriefReady. "
                        "Your job is to ask 3 to 4 crisp, plain-English multiple-choice questions "
                        "that uncover missing business, audience, content, or functional requirements "
                        "for ANY type of website project. Respond strictly with valid JSON."
                    ),
                },
                {
                    "role": "user",
                    "content": prompt,
                },
            ],
            temperature=0.35,
            max_tokens=900,
            response_format={"type": "json_object"},
        )
        content = ""
        if completion and completion.choices:
            content = _safe_str(completion.choices[0].message.content, 12000)
        if not content:
            raise ValueError("Groq returned an empty response.")

        parsed = _extract_json_object(content)
        return validate_and_normalize_ai_questions(parsed)
    except HTTPException:
        raise
    except Exception as exc:
        print(f"[BriefReady] Groq dynamic question generation error: {type(exc).__name__}")
        raise HTTPException(
            status_code=502,
            detail="We couldn't generate your tailored follow-up questions right now. Please try again.",
        ) from exc


def normalize_ai_discovery_responses(
    ai_questions: list[dict[str, Any]] | None,
    ai_answers: dict[str, Any] | list[dict[str, Any]] | None,
) -> list[dict[str, Any]]:
    """Combine AI questions and user responses (including Other custom text) cleanly."""
    questions = [q for q in (ai_questions or []) if isinstance(q, dict)]
    answers_map: dict[str, Any] = {}

    if isinstance(ai_answers, dict):
        answers_map = ai_answers
    elif isinstance(ai_answers, list):
        for entry in ai_answers:
            if isinstance(entry, dict) and entry.get("question_id"):
                answers_map[str(entry["question_id"])] = entry

    items: list[dict[str, Any]] = []
    for idx, q in enumerate(questions, start=1):
        qid = _safe_str(q.get("id")) or f"ai_q{idx}"
        qtext = _safe_str(q.get("question"))
        qtype = _normalize_question_type(q.get("type"))
        raw_ans = answers_map.get(qid)

        selected_options: list[str] = []
        other_text = ""
        skipped = False

        if isinstance(raw_ans, dict):
            skipped = bool(raw_ans.get("skipped"))
            other_text = _safe_str(
                raw_ans.get("other_text")
                or raw_ans.get("otherText")
                or raw_ans.get("customText"),
                400,
            )
            sel = raw_ans.get("selected_options")
            if sel is None:
                sel = raw_ans.get("selected")
            if sel is None:
                sel = raw_ans.get("value")
            if isinstance(sel, list):
                selected_options = [_safe_str(v, 150) for v in sel if _safe_str(v, 150)]
            elif _safe_str(sel, 150):
                selected_options = [_safe_str(sel, 150)]
        elif isinstance(raw_ans, list):
            selected_options = [_safe_str(v, 150) for v in raw_ans if _safe_str(v, 150)]
        elif isinstance(raw_ans, str) and raw_ans.strip():
            selected_options = [_safe_str(raw_ans, 150)]
        else:
            skipped = True

        if not selected_options and not other_text:
            skipped = True

        formatted_parts: list[str] = []
        for opt in selected_options:
            if opt.lower() == "other":
                formatted_parts.append(f"Other: {other_text}" if other_text else "Other")
            else:
                formatted_parts.append(opt)
        if other_text and not any(opt.lower() == "other" for opt in selected_options):
            formatted_parts.append(f"Other: {other_text}")

        display_answer = ", ".join(formatted_parts) if formatted_parts else "Skipped"

        items.append(
            {
                "question_id": qid,
                "question": qtext,
                "type": qtype,
                "options": list(q.get("options") or []),
                "selected_options": selected_options,
                "other_text": other_text,
                "skipped": skipped,
                "display_answer": display_answer,
            }
        )

    return items


def build_structured_requirements(
    *,
    project_idea: str,
    answers: dict[str, Any],
    ai_questions: list[dict[str, Any]] | None = None,
    ai_answers: dict[str, Any] | list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Merge Part A basic answers and Part B AI discovery answers into structured requirements."""
    answers = answers if isinstance(answers, dict) else {}
    color_scheme = (
        answers.get("color_scheme")
        if isinstance(answers.get("color_scheme"), dict)
        else {}
    )
    project_name = _safe_str(answers.get("project_name"), 200) or "Untitled Project"
    category_display = format_category_display(answers)
    visual_style = _safe_str(answers.get("visual_style"), 120) or "Not specified"
    features = format_features_list(answers)
    ai_discovery = normalize_ai_discovery_responses(ai_questions, ai_answers)

    primary = _safe_str(color_scheme.get("primary"), 40) or "#3B5BDB"
    secondary = _safe_str(color_scheme.get("secondary"), 40) or "#EEF2FF"
    palette_name = _safe_str(color_scheme.get("name"), 100) or "Custom Palette"

    discovery_summary_lines = [
        f"{item['question']} -> {item['display_answer']}"
        for item in ai_discovery
        if not item["skipped"]
    ]

    return {
        "project_overview": {
            "project_name": project_name,
            "website_category": category_display,
            "raw_category": _safe_str(answers.get("website_category"), 120),
            "category_other": _safe_str(answers.get("website_category_other"), 200),
            "original_idea": _safe_str(project_idea, 3000),
            # Preserve legacy audience/goal if supplied by an older client
            "target_audience": _safe_str(answers.get("target_audience"), 1500),
            "project_goal": _safe_str(answers.get("project_goal"), 1500),
        },
        "design_preferences": {
            "visual_style": visual_style,
            "color_scheme": {
                "name": palette_name,
                "primary": primary,
                "secondary": secondary,
            },
        },
        "requested_sections": features,
        "ai_discovery_answers": ai_discovery,
        "summary_highlights": discovery_summary_lines,
    }


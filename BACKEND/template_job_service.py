"""Asynchronous progressive Gemini template generation jobs with SSE/polling and metrics."""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any, Callable

from fastapi import HTTPException

try:
    from .firebase_service import get_firestore_client
except ImportError:
    from firebase_service import get_firestore_client

TOTAL_TEMPLATE_SLOTS = 5
MAX_TRACKED_JOBS = 100
DEFAULT_GEMINI_WORKERS = max(
    1, min(5, int(os.getenv("GEMINI_MAX_WORKERS", "3") or "3"))
)

STAGE_LABELS = {
    "preparing": "Preparing project requirements",
    "initializing": "Initializing template generation",
    "generating": "Generating homepage templates",
    "processing": "Processing generated previews",
    "finalizing": "Finalizing templates",
    "completed": "All templates ready",
    "partial": "Generation finished with some failed templates",
    "failed": "Template generation failed",
}

GENERATION_JOBS: dict[str, dict[str, Any]] = {}
SESSION_BRIEF_INDEX: dict[tuple[str, str], str] = {}
JOBS_LOCK = threading.Lock()


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _brief_hash(project_brief: str) -> str:
    return hashlib.sha256((project_brief or "").encode("utf-8")).hexdigest()[:24]


def _extract_html_metadata(html_text: str) -> dict[str, Any]:
    """Extract lightweight visual metadata (sections & colour palette) from generated HTML."""
    sections: list[str] = []
    seen_sec: set[str] = set()
    for match in re.finditer(
        r"<(?:h1|h2|h3)\b[^>]*>(.*?)</(?:h1|h2|h3)>",
        html_text or "",
        flags=re.IGNORECASE | re.DOTALL,
    ):
        cleaned = re.sub(r"<[^>]+>", "", match.group(1)).strip()
        cleaned = re.sub(r"\s+", " ", cleaned)
        if cleaned and len(cleaned) <= 72 and cleaned.lower() not in seen_sec:
            seen_sec.add(cleaned.lower())
            sections.append(cleaned)
            if len(sections) >= 6:
                break

    palette: list[str] = []
    seen_hex: set[str] = set()
    for hex_match in re.finditer(r"#[0-9A-Fa-f]{6}\b", html_text or ""):
        code = hex_match.group(0).upper()
        if code not in seen_hex:
            seen_hex.add(code)
            palette.append(code)
            if len(palette) >= 6:
                break

    return {
        "layoutSections": sections,
        "palette": palette,
    }


def _compute_honest_progress(job: dict[str, Any]) -> int:
    """Compute progress strictly from backend stage & completed templates (never 100% before done)."""
    status = job["status"]
    stage = job["stage"]
    slots = job["slots"]
    total = max(len(slots), 1)
    completed = sum(1 for s in slots if s["status"] == "completed")
    processing = sum(1 for s in slots if s["status"] == "processing_preview")
    failed = sum(1 for s in slots if s["status"] == "failed")

    if status == "completed" and completed == total:
        return 100
    if status == "failed" and completed == 0:
        return 0
    if status == "partial":
        # Completed subset finished with failures -> keep strictly < 100
        return min(95, 15 + round((completed / total) * 80))

    if stage == "preparing":
        return 5
    if stage == "initializing":
        return 15
    if stage == "finalizing":
        return 96 if (completed + failed) == total else 94

    # Generating / processing waves: 15% .. 94%
    weighted = (completed + processing * 0.5) / total
    return min(94, 15 + round(weighted * 78))


def _serialize_job(job: dict[str, Any], *, include_html: bool = True) -> dict[str, Any]:
    """Serialize thread-safe snapshot of job state for SSE, polling, or metadata."""
    slots = job["slots"]
    completed_count = sum(1 for s in slots if s["status"] == "completed")
    failed_count = sum(1 for s in slots if s["status"] == "failed")
    total_count = len(slots)

    serialized_slots = []
    completed_templates = []
    for s in slots:
        slot_view = {
            "id": s["id"],
            "name": s["name"],
            "style": s["style"],
            "description": s["description"],
            "status": s["status"],
            "error": s.get("error"),
            "started_at": s.get("started_at"),
            "completed_at": s.get("completed_at"),
            "duration_ms": s.get("duration_ms"),
            "layoutSections": s.get("layoutSections", []),
            "palette": s.get("palette", []),
        }
        if include_html and s["status"] == "completed" and s.get("html"):
            slot_view["html"] = s["html"]
            completed_templates.append(
                {
                    "id": s["id"],
                    "name": s["name"],
                    "style": s["style"],
                    "description": s["description"],
                    "html": s["html"],
                    "layoutSections": s.get("layoutSections", []),
                    "palette": s.get("palette", []),
                }
            )
        serialized_slots.append(slot_view)

    return {
        "job_id": job["job_id"],
        "session_id": job["session_id"],
        "status": job["status"],
        "stage": job["stage"],
        "stage_label": STAGE_LABELS.get(job["stage"], job["stage"]),
        "progress_percent": _compute_honest_progress(job),
        "completed_count": completed_count,
        "failed_count": failed_count,
        "total_count": total_count,
        "error": job.get("error"),
        "created_at": job["created_at"],
        "updated_at": job["updated_at"],
        "completed_at": job.get("completed_at"),
        "metrics": dict(job.get("metrics") or {}),
        "generation_metadata": {
            "job_id": job["job_id"],
            "status": job["status"],
            "worker_count": job.get("worker_count", DEFAULT_GEMINI_WORKERS),
            "created_at": job["created_at"],
            "completed_at": job.get("completed_at"),
            "metrics": dict(job.get("metrics") or {}),
            "templates": [
                {
                    "id": s["id"],
                    "name": s["name"],
                    "style": s["style"],
                    "status": s["status"],
                    "completed_at": s.get("completed_at"),
                    "duration_ms": s.get("duration_ms"),
                    "error": s.get("error"),
                }
                for s in slots
            ],
        },
        "slots": serialized_slots,
        "templates": completed_templates,
        "version": job["version"],
    }


def _persist_job_metadata_to_firestore(job_snapshot: dict[str, Any]) -> None:
    """Best-effort mirror of lightweight generation metadata (no HTML/image binaries) to Firestore."""
    try:
        db = get_firestore_client()
    except HTTPException:
        return
    except Exception:
        return

    try:
        meta = job_snapshot.get("generation_metadata") or {}
        doc_payload = {
            **meta,
            "session_id": job_snapshot.get("session_id"),
            "completed_count": job_snapshot.get("completed_count"),
            "failed_count": job_snapshot.get("failed_count"),
            "total_count": job_snapshot.get("total_count"),
            "updated_at": job_snapshot.get("updated_at"),
        }
        db.collection("generation_jobs").document(job_snapshot["job_id"]).set(
            doc_payload, merge=True
        )
    except Exception:
        # Never break active generation if Firestore job-telemetry write fails
        pass


def _notify_job(job: dict[str, Any]) -> None:
    cond: threading.Condition = job["_condition"]
    with cond:
        job["version"] += 1
        job["updated_at"] = _utc_now_iso()
        cond.notify_all()


def _refresh_session_cache(
    job: dict[str, Any],
    cache_dict: dict[str, Any],
    cache_lock: threading.Lock,
    max_cached_sessions: int,
) -> None:
    completed = [
        {
            "id": s["id"],
            "name": s["name"],
            "style": s["style"],
            "description": s["description"],
            "html": s["html"],
            "layoutSections": s.get("layoutSections", []),
            "palette": s.get("palette", []),
        }
        for s in job["slots"]
        if s["status"] == "completed" and s.get("html")
    ]
    if not completed:
        return
    session_id = job["session_id"]
    with cache_lock:
        if session_id not in cache_dict and len(cache_dict) >= max_cached_sessions:
            oldest = next(iter(cache_dict))
            cache_dict.pop(oldest, None)
        cache_dict[session_id] = completed


def _execute_slot_generation(
    *,
    job: dict[str, Any],
    slot_index: int,
    generate_single_fn: Callable[[str, int, dict[str, Any]], dict[str, Any]],
    cache_dict: dict[str, Any],
    cache_lock: threading.Lock,
    max_cached_sessions: int,
) -> None:
    slot = job["slots"][slot_index]
    direction = {
        "name": slot["name"],
        "style": slot["style"],
        "description": slot["description"],
    }

    with JOBS_LOCK:
        slot["status"] = "generating"
        slot["error"] = None
        slot["started_at"] = _utc_now_iso()
    _notify_job(job)

    started_perf = time.perf_counter()
    try:
        result = generate_single_fn(job["project_brief"], slot["id"], direction)

        with JOBS_LOCK:
            slot["status"] = "processing_preview"
            if job["stage"] == "generating":
                job["stage"] = "processing"
        _notify_job(job)

        html_content = result.get("html", "")
        parsed_meta = _extract_html_metadata(html_content)
        duration_ms = int((time.perf_counter() - started_perf) * 1000)

        with JOBS_LOCK:
            slot["status"] = "completed"
            slot["html"] = html_content
            slot["layoutSections"] = parsed_meta["layoutSections"]
            slot["palette"] = parsed_meta["palette"]
            slot["duration_ms"] = duration_ms
            slot["completed_at"] = _utc_now_iso()
            slot["error"] = None
            if job["stage"] == "processing":
                any_generating = any(s["status"] == "generating" for s in job["slots"])
                if any_generating:
                    job["stage"] = "generating"
        _refresh_session_cache(job, cache_dict, cache_lock, max_cached_sessions)
        _notify_job(job)
    except Exception as exc:
        duration_ms = int((time.perf_counter() - started_perf) * 1000)
        with JOBS_LOCK:
            slot["status"] = "failed"
            slot["error"] = str(exc) or "Template generation failed."
            slot["duration_ms"] = duration_ms
            slot["completed_at"] = _utc_now_iso()
        _notify_job(job)


def _finalize_job_status(job: dict[str, Any], job_start_perf: float | None = None) -> None:
    with JOBS_LOCK:
        slots = job["slots"]
        completed = sum(1 for s in slots if s["status"] == "completed")
        failed = sum(1 for s in slots if s["status"] == "failed")
        total = len(slots)

        if completed == total:
            job["status"] = "completed"
            job["stage"] = "completed"
            job["error"] = None
        elif completed > 0 and failed > 0:
            job["status"] = "partial"
            job["stage"] = "partial"
            job["error"] = f"{failed} of {total} templates could not be generated. You can retry the failed templates or proceed with the completed designs."
        else:
            job["status"] = "failed"
            job["stage"] = "failed"
            first_err = next((s.get("error") for s in slots if s.get("error")), None)
            job["error"] = first_err or "Template generation failed."

        job["completed_at"] = _utc_now_iso()
        if job_start_perf is not None:
            job["metrics"]["total_ms"] = int((time.perf_counter() - job_start_perf) * 1000)
        durations = [s["duration_ms"] for s in slots if isinstance(s.get("duration_ms"), int)]
        if durations:
            job["metrics"]["avg_template_ms"] = int(sum(durations) / len(durations))
        snapshot = _serialize_job(job, include_html=False)

    _notify_job(job)
    threading.Thread(
        target=_persist_job_metadata_to_firestore,
        args=(snapshot,),
        daemon=True,
    ).start()


def _run_generation_job(
    *,
    job: dict[str, Any],
    directions_fn: Callable[[str], list[dict[str, Any]]],
    generate_single_fn: Callable[[str, int, dict[str, Any]], dict[str, Any]],
    cache_dict: dict[str, Any],
    cache_lock: threading.Lock,
    max_cached_sessions: int,
) -> None:
    job_start_perf = time.perf_counter()
    try:
        with JOBS_LOCK:
            job["stage"] = "initializing"
            job["status"] = "running"
        _notify_job(job)

        dir_start = time.perf_counter()
        directions = directions_fn(job["project_brief"])
        dir_ms = int((time.perf_counter() - dir_start) * 1000)

        with JOBS_LOCK:
            job["metrics"]["directions_ms"] = dir_ms
            for idx, direction in enumerate(directions[:TOTAL_TEMPLATE_SLOTS]):
                job["slots"][idx]["name"] = direction["name"]
                job["slots"][idx]["style"] = direction["style"]
                job["slots"][idx]["description"] = direction["description"]
            job["stage"] = "generating"
        _notify_job(job)

        worker_count = min(
            max(1, int(job.get("worker_count") or DEFAULT_GEMINI_WORKERS)),
            len(job["slots"]),
        )
        with ThreadPoolExecutor(max_workers=worker_count) as executor:
            futures = [
                executor.submit(
                    _execute_slot_generation,
                    job=job,
                    slot_index=idx,
                    generate_single_fn=generate_single_fn,
                    cache_dict=cache_dict,
                    cache_lock=cache_lock,
                    max_cached_sessions=max_cached_sessions,
                )
                for idx in range(len(job["slots"]))
            ]
            for future in as_completed(futures):
                future.result()

        with JOBS_LOCK:
            job["stage"] = "finalizing"
        _notify_job(job)

        _finalize_job_status(job, job_start_perf=job_start_perf)
    except Exception as exc:
        with JOBS_LOCK:
            job["status"] = "failed"
            job["stage"] = "failed"
            job["error"] = str(exc) or "Template generation failed."
            job["completed_at"] = _utc_now_iso()
            job["metrics"]["total_ms"] = int((time.perf_counter() - job_start_perf) * 1000)
            for s in job["slots"]:
                if s["status"] in ("queued", "generating"):
                    s["status"] = "failed"
                    s["error"] = job["error"]
            snapshot = _serialize_job(job, include_html=False)
        _notify_job(job)
        threading.Thread(
            target=_persist_job_metadata_to_firestore,
            args=(snapshot,),
            daemon=True,
        ).start()


def start_or_resume_template_job(
    *,
    session_id: str,
    project_brief: str,
    directions_fn: Callable[[str], list[dict[str, Any]]],
    generate_single_fn: Callable[[str, int, dict[str, Any]], dict[str, Any]],
    cache_dict: dict[str, Any],
    cache_lock: threading.Lock,
    max_cached_sessions: int,
    force_restart: bool = False,
) -> tuple[dict[str, Any], bool]:
    """Start an async generation job or return existing job for (session_id, brief)."""
    brief_sig = _brief_hash(project_brief)

    with JOBS_LOCK:
        existing_id = SESSION_BRIEF_INDEX.get((session_id, brief_sig))
        if existing_id and existing_id in GENERATION_JOBS and not force_restart:
            existing_job = GENERATION_JOBS[existing_id]
            if existing_job["status"] != "failed":
                return _serialize_job(existing_job, include_html=True), True

        # Evict oldest jobs if bounded limit reached
        while len(GENERATION_JOBS) >= MAX_TRACKED_JOBS:
            oldest_id = next(iter(GENERATION_JOBS))
            old_job = GENERATION_JOBS.pop(oldest_id, None)
            if old_job:
                SESSION_BRIEF_INDEX.pop(
                    (old_job["session_id"], old_job["brief_hash"]), None
                )

        job_id = f"job_{uuid.uuid4().hex[:16]}"
        now = _utc_now_iso()
        slots = [
            {
                "id": idx,
                "name": f"Design Concept {idx}",
                "style": "Waiting for direction...",
                "description": "",
                "status": "queued",
                "html": None,
                "layoutSections": [],
                "palette": [],
                "error": None,
                "started_at": None,
                "completed_at": None,
                "duration_ms": None,
            }
            for idx in range(1, TOTAL_TEMPLATE_SLOTS + 1)
        ]

        job: dict[str, Any] = {
            "job_id": job_id,
            "session_id": session_id,
            "brief_hash": brief_sig,
            "project_brief": project_brief,
            "status": "running",
            "stage": "preparing",
            "error": None,
            "created_at": now,
            "updated_at": now,
            "completed_at": None,
            "worker_count": DEFAULT_GEMINI_WORKERS,
            "metrics": {"worker_count": DEFAULT_GEMINI_WORKERS},
            "slots": slots,
            "version": 1,
            "_condition": threading.Condition(),
        }
        GENERATION_JOBS[job_id] = job
        SESSION_BRIEF_INDEX[(session_id, brief_sig)] = job_id
        initial_snapshot = _serialize_job(job, include_html=True)

    worker_thread = threading.Thread(
        target=_run_generation_job,
        kwargs={
            "job": job,
            "directions_fn": directions_fn,
            "generate_single_fn": generate_single_fn,
            "cache_dict": cache_dict,
            "cache_lock": cache_lock,
            "max_cached_sessions": max_cached_sessions,
        },
        daemon=True,
    )
    worker_thread.start()
    return initial_snapshot, False


def get_template_job_snapshot(job_id: str) -> dict[str, Any]:
    with JOBS_LOCK:
        job = GENERATION_JOBS.get(job_id)
        if not job:
            raise HTTPException(
                status_code=404,
                detail="Template generation job was not found or has expired.",
            )
        return _serialize_job(job, include_html=True)


def retry_failed_template_slot(
    *,
    job_id: str,
    template_id: int,
    directions_fn: Callable[[str], list[dict[str, Any]]],
    generate_single_fn: Callable[[str, int, dict[str, Any]], dict[str, Any]],
    cache_dict: dict[str, Any],
    cache_lock: threading.Lock,
    max_cached_sessions: int,
) -> dict[str, Any]:
    with JOBS_LOCK:
        job = GENERATION_JOBS.get(job_id)
        if not job:
            raise HTTPException(
                status_code=404,
                detail="Template generation job was not found or has expired.",
            )

        # If whole-job directions never completed, restart the full job cleanly.
        needs_directions = any(
            s.get("style") == "Waiting for direction..." for s in job["slots"]
        )
        if needs_directions:
            job["status"] = "running"
            job["stage"] = "initializing"
            job["error"] = None
            job["completed_at"] = None
            for s in job["slots"]:
                s["status"] = "queued"
                s["error"] = None
            snapshot = _serialize_job(job, include_html=True)
        else:
            slot_idx = next(
                (i for i, s in enumerate(job["slots"]) if int(s["id"]) == int(template_id)),
                None,
            )
            if slot_idx is None:
                raise HTTPException(status_code=404, detail="Template slot not found.")

            slot = job["slots"][slot_idx]
            if slot["status"] in ("queued", "generating", "processing_preview"):
                return _serialize_job(job, include_html=True)

            slot["status"] = "queued"
            slot["error"] = None
            slot["completed_at"] = None
            job["status"] = "running"
            job["stage"] = "generating"
            job["error"] = None
            job["completed_at"] = None
            snapshot = _serialize_job(job, include_html=True)

    _notify_job(job)

    if needs_directions:
        threading.Thread(
            target=_run_generation_job,
            kwargs={
                "job": job,
                "directions_fn": directions_fn,
                "generate_single_fn": generate_single_fn,
                "cache_dict": cache_dict,
                "cache_lock": cache_lock,
                "max_cached_sessions": max_cached_sessions,
            },
            daemon=True,
        ).start()
    else:
        def _run_retry():
            _execute_slot_generation(
                job=job,
                slot_index=slot_idx,
                generate_single_fn=generate_single_fn,
                cache_dict=cache_dict,
                cache_lock=cache_lock,
                max_cached_sessions=max_cached_sessions,
            )
            with JOBS_LOCK:
                still_running = any(
                    s["status"] in ("queued", "generating", "processing_preview")
                    for s in job["slots"]
                )
            if not still_running:
                _finalize_job_status(job)

        threading.Thread(target=_run_retry, daemon=True).start()

    return snapshot


def iter_job_sse_events(job_id: str):
    """Yield Server-Sent Events whenever the tracked generation job updates."""
    with JOBS_LOCK:
        job = GENERATION_JOBS.get(job_id)
        if not job:
            err_payload = json.dumps(
                {"error": "Template generation job was not found or has expired."}
            )
            yield f"event: error\ndata: {err_payload}\n\n"
            return
        last_version = job["version"]
        initial_data = json.dumps(_serialize_job(job, include_html=True))

    yield f"event: snapshot\ndata: {initial_data}\n\n"

    cond: threading.Condition = job["_condition"]
    while True:
        with cond:
            if job["status"] in ("completed", "partial", "failed") and job["version"] == last_version:
                break
            cond.wait(timeout=10.0)
            current_version = job["version"]

        if current_version == last_version:
            yield ": keepalive\n\n"
            continue

        last_version = current_version
        with JOBS_LOCK:
            payload = _serialize_job(job, include_html=True)
            is_terminal = payload["status"] in ("completed", "partial", "failed")

        yield f"event: update\ndata: {json.dumps(payload)}\n\n"
        if is_terminal:
            break


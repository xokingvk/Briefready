"""Secure Firebase Admin SDK singleton and Firestore client provider."""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any

import firebase_admin
from fastapi import HTTPException
from firebase_admin import credentials, firestore

FIRESTORE_COLLECTION = (
    os.getenv("FIRESTORE_COLLECTION", "submissions").strip() or "submissions"
)

_FIREBASE_LOCK = threading.Lock()
_FIREBASE_STATE: dict[str, Any] = {
    "initialized": False,
    "project_id": None,
    "error": None,
}
_FIRESTORE_CLIENT = None


def _parse_service_account_json(raw_json: str) -> dict[str, Any]:
    """Parse FIREBASE_SERVICE_ACCOUNT_JSON securely without exposing secrets in errors."""
    cleaned = (raw_json or "").strip()
    # Strip wrapping single quotes if pasted into an env UI with outer quotes
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ("'", '"'):
        inner = cleaned[1:-1].strip()
        if inner.startswith("{"):
            cleaned = inner

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise ValueError("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.") from exc

    if not isinstance(data, dict):
        raise ValueError("FIREBASE_SERVICE_ACCOUNT_JSON must be a JSON object.")

    required_fields = ("type", "project_id", "private_key", "client_email")
    missing = [field for field in required_fields if not str(data.get(field) or "").strip()]
    if missing:
        raise ValueError(
            f"FIREBASE_SERVICE_ACCOUNT_JSON is missing required field(s): {', '.join(missing)}."
        )

    # Render and shell env files sometimes store escaped \\n sequences inside private_key
    private_key = str(data.get("private_key", ""))
    if "\\n" in private_key and "\n" not in private_key:
        data["private_key"] = private_key.replace("\\n", "\n")

    return data


def _load_service_account_credentials() -> tuple[credentials.Certificate, str]:
    raw_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if raw_json:
        info = _parse_service_account_json(raw_json)
        return credentials.Certificate(info), str(info.get("project_id") or "")

    # Optional local development file path fallback (never required on Render)
    local_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip()
    if local_path:
        resolved = Path(local_path).expanduser().resolve()
        if not resolved.is_file():
            raise ValueError("Configured FIREBASE_SERVICE_ACCOUNT_PATH file does not exist.")
        raw_file = resolved.read_text(encoding="utf-8")
        info = _parse_service_account_json(raw_file)
        return credentials.Certificate(info), str(info.get("project_id") or "")

    raise RuntimeError(
        "FIREBASE_SERVICE_ACCOUNT_JSON is not configured in the backend environment."
    )


def initialize_firebase() -> dict[str, Any]:
    """Initialize Firebase Admin SDK at most once and return safe status metadata."""
    global _FIRESTORE_CLIENT

    with _FIREBASE_LOCK:
        if firebase_admin._apps:
            if _FIRESTORE_CLIENT is None:
                _FIRESTORE_CLIENT = firestore.client()
            app = firebase_admin.get_app()
            project_id = (
                _FIREBASE_STATE.get("project_id")
                or getattr(app, "project_id", None)
                or (app.options.get("projectId") if isinstance(app.options, dict) else None)
            )
            _FIREBASE_STATE.update(
                {
                    "initialized": True,
                    "project_id": project_id,
                    "error": None,
                }
            )
            return dict(_FIREBASE_STATE)

        try:
            cert, project_id = _load_service_account_credentials()
            firebase_admin.initialize_app(cert)
            _FIRESTORE_CLIENT = firestore.client()
            _FIREBASE_STATE.update(
                {
                    "initialized": True,
                    "project_id": project_id or None,
                    "error": None,
                }
            )
        except Exception as exc:
            _FIRESTORE_CLIENT = None
            _FIREBASE_STATE.update(
                {
                    "initialized": False,
                    "project_id": None,
                    "error": str(exc) or type(exc).__name__,
                }
            )

        return dict(_FIREBASE_STATE)


def get_firestore_client():
    """Return the active Firestore client or raise a clear HTTP 503 if unavailable."""
    status = initialize_firebase()
    if not status.get("initialized") or _FIRESTORE_CLIENT is None:
        detail = (
            status.get("error")
            or "Firebase Firestore is not configured on the backend."
        )
        raise HTTPException(
            status_code=503,
            detail=f"Firestore unavailable: {detail}",
        )
    return _FIRESTORE_CLIENT


def get_firestore_status() -> dict[str, Any]:
    """Return safe, non-secret Firestore configuration and connection metadata."""
    env_configured = bool(
        os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
        or os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip()
    )
    status = initialize_firebase()
    ready = bool(status.get("initialized") and _FIRESTORE_CLIENT is not None)
    return {
        "type": "firestore",
        "configured": env_configured,
        "ready": ready,
        "collection": FIRESTORE_COLLECTION,
        "project_id": status.get("project_id"),
        "ephemeral": False,
        "error": None if ready else status.get("error"),
        "message": (
            f"Firebase Firestore connected (collection: '{FIRESTORE_COLLECTION}')."
            if ready
            else (
                status.get("error")
                or "Set FIREBASE_SERVICE_ACCOUNT_JSON in backend environment variables."
            )
        ),
    }


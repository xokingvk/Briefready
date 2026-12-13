"""One-time safe migration utility: copy local submission-logs folders into Firebase Firestore.

Local files are NEVER modified or deleted. Existing Firestore documents with the same
reference_id are skipped so repeated runs are idempotent.

Usage:
  python BACKEND/migrate_to_firestore.py --dry-run
  python BACKEND/migrate_to_firestore.py
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")
load_dotenv()

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from admin_service import migrate_local_submissions_to_firestore  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Safely migrate local submission-logs/ submissions into Firebase Firestore."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Inspect local submission folders without writing to Firestore.",
    )
    args = parser.parse_args()

    result = migrate_local_submissions_to_firestore(dry_run=args.dry_run)
    mode_label = "DRY RUN" if result["dry_run"] else "LIVE MIGRATION"
    print(f"[BriefReady Firestore Migration — {mode_label}]")
    print(f"Scanned local folders : {result['scanned']}")
    print(f"Migrated              : {len(result['migrated'])} -> {result['migrated']}")
    print(f"Skipped (already exist): {len(result['skipped_existing'])} -> {result['skipped_existing']}")
    print(f"Errors                : {len(result['errors'])}")
    for err in result["errors"]:
        print(f"  - {err['reference_id']}: {err['error']}")

    return 1 if result["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())


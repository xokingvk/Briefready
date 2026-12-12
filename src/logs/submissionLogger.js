
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { buildSupabasePayload } from './supabaseMapper';

const STORAGE_KEY = 'briefready_submission_logs';
const FIRESTORE_COLLECTION = 'submission_logs';

export function getSubmissionLogs() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Remove undefined values before sending data to Firestore.
function removeUndefined(value) {
  if (Array.isArray(value)) {
    return value.map(removeUndefined);
  }

  if (value && typeof value === 'object' &&
      !(value instanceof Date) &&
      typeof value !== 'function') {
    const cleaned = {};

    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) {
        cleaned[key] = removeUndefined(item);
      }
    }

    return cleaned;
  }

  return value;
}

async function saveSubmissionToFirestore(userLog, submission) {
  const firestorePayload = removeUndefined({
    ...userLog,
    session_id: String(submission?.sessionId || 'mock-session'),
    status: String(submission?.status || 'submitted'),
    created_at: serverTimestamp(),
  });

  await setDoc(
    doc(db, FIRESTORE_COLLECTION, userLog.reference_id),
    firestorePayload
  );

  return {
    savedToFirestore: true,
    collection: FIRESTORE_COLLECTION,
    documentId: userLog.reference_id,
    error: null,
  };
}

export async function recordSubmissionLog(submission) {
  const userLog = buildSupabasePayload(submission);

  console.info(`[BriefReady] Logged submission ${userLog.reference_id}`, userLog);

  try {
    const existing = getSubmissionLogs();
    const next = [userLog, ...existing].slice(0, 25);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore local storage errors.
  }

  let firestoreSave = {
    savedToFirestore: false,
    collection: FIRESTORE_COLLECTION,
    documentId: userLog.reference_id,
    error: null,
  };

  try {
    firestoreSave = await saveSubmissionToFirestore(userLog, submission);
    console.info('[BriefReady] Firestore save successful:', firestoreSave);
  } catch (error) {
    console.error('[BriefReady] Firestore save failed:', error);

    firestoreSave.error = error?.message || 'Firestore save failed.';
  }

  let diskSave = { savedToDisk: false, folder: null, files: [] };

  if (import.meta.env.DEV) {
    try {
      const response = await fetch('/__submission-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userLog),
      });

      if (response.ok) {
        diskSave = await response.json();
      }
    } catch {
      // Non-fatal fallback.
    }
  }

  return {
    logEntry: userLog,
    diskSave,
    firestoreSave,
  };
}

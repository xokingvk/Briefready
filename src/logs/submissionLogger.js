import { buildSupabasePayload } from './supabaseMapper';

const STORAGE_KEY = 'briefready_submission_logs';

export function getSubmissionLogs() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function recordSubmissionLog(submission) {
  const userLog = buildSupabasePayload(submission);

  try {
    const existing = getSubmissionLogs();
    const next = [userLog, ...existing].slice(0, 25);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore local storage errors.
  }

  return {
    logEntry: userLog,
  };
}

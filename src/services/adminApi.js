import { apiFetchJson, resolveApiAssetUrl } from '../config/api';
import { getStoredAuthToken } from '../context/AuthContext';
import { BASIC_QUESTIONS, LEGACY_OPTION_LABELS } from '../mock/questions';

export function resolveBackendUrl(path) {
  return resolveApiAssetUrl(path);
}

export async function fetchAdminSubmissions() {
  return apiFetchJson('/api/admin/submissions');
}

export async function fetchAdminSubmission(referenceId) {
  return apiFetchJson(`/api/admin/submissions/${encodeURIComponent(referenceId)}`);
}

export async function generateSubmissionSummary(referenceId, { regenerate = false } = {}) {
  return apiFetchJson(
    `/api/admin/submissions/${encodeURIComponent(referenceId)}/summary`,
    {
      method: 'POST',
      timeoutMs: 45000,
      body: JSON.stringify({ regenerate }),
    }
  );
}

export async function fetchAdminStatus() {
  return apiFetchJson('/api/admin/status');
}

export async function updateSubmissionDeliveryStatus(referenceId, status) {
  const token = getStoredAuthToken();
  return apiFetchJson(
    `/api/admin/submissions/${encodeURIComponent(referenceId)}/delivery`,
    {
      method: 'PATCH',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ status }),
    }
  );
}

export function getDeliveryStatus(submission) {
  const raw = submission?.delivery?.status;
  return raw === 'delivered' ? 'delivered' : 'pending';
}

const OPTION_LABEL_MAP = BASIC_QUESTIONS.reduce(
  (acc, question) => {
    if (Array.isArray(question.options)) {
      const merged = { ...(LEGACY_OPTION_LABELS[question.id] || {}) };
      question.options.forEach((opt) => {
        merged[opt.value] = opt.label;
      });
      acc[question.id] = merged;
    }
    return acc;
  },
  { ...LEGACY_OPTION_LABELS }
);

export function formatCategoryLabel(value) {
  if (!value) return 'Not provided';
  return OPTION_LABEL_MAP.website_category?.[value] || value;
}

export function formatVisualStyleLabel(value) {
  if (!value) return 'Not provided';
  return OPTION_LABEL_MAP.visual_style?.[value] || value;
}

export function formatFeatureLabel(value) {
  if (!value) return '';
  return OPTION_LABEL_MAP.core_features?.[value] || value;
}

export function formatSubmissionDate(isoString, { includeTime = false } = {}) {
  if (!isoString) return 'Not provided';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  if (includeTime) {
    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function valueOrNotProvided(value) {
  if (value === null || value === undefined) return 'Not provided';
  const text = String(value).trim();
  return text ? text : 'Not provided';
}

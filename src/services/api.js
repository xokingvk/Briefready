import { apiFetchJson } from '../config/api';
import { BASIC_QUESTIONS, LEGACY_OPTION_LABELS } from '../mock/questions';

const SIMULATED_DELAY_MS = 140;
export const MIN_PROJECT_IDEA_LENGTH = 5;

export function validateProjectIdea(projectIdea) {
  const trimmed = String(projectIdea || '').trim();
  if (!trimmed) {
    return 'Please describe your project idea before continuing.';
  }
  const letterCount = (trimmed.match(/[A-Za-z]/g) || []).length;
  if (trimmed.length < MIN_PROJECT_IDEA_LENGTH || letterCount < 3) {
    return 'Please provide a bit more detail about your project idea (at least 5 characters, e.g. "A bakery storefront website").';
  }
  return '';
}

export function buildAiContextSignature(projectIdea, answers = {}) {
  const payload = {
    idea: String(projectIdea || '').trim(),
    project_name: String(answers.project_name || '').trim(),
    website_category: String(answers.website_category || '').trim(),
    website_category_other: String(answers.website_category_other || '').trim(),
    visual_style: String(answers.visual_style || '').trim(),
    color_scheme: answers.color_scheme || null,
    core_features: Array.isArray(answers.core_features) ? answers.core_features : [],
    core_features_other: String(answers.core_features_other || '').trim(),
  };
  return JSON.stringify(payload);
}

const delay = (ms = SIMULATED_DELAY_MS, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Request cancelled.');
      err.name = 'AbortError';
      reject(err);
      return;
    }

    const timer = setTimeout(() => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      const err = new Error('Request cancelled.');
      err.name = 'AbortError';
      reject(err);
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });

const generateSessionId = () =>
  `br_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Starts a new BriefReady project session from the user's validated idea.
 */
export async function submitProjectIdea(projectIdea, { signal } = {}) {
  const trimmed = String(projectIdea || '').trim();
  const validationMessage = validateProjectIdea(trimmed);
  if (validationMessage) {
    throw new Error(validationMessage);
  }

  await delay(100, signal);

  return {
    sessionId: generateSessionId(),
    projectIdea: trimmed,
    totalQuestions: BASIC_QUESTIONS.length,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Retrieves one of the 4 fixed basic questions cleanly (backward-compatible helper).
 */
export async function getNextQuestion({
  questionIndex = 0,
  projectIdea = '',
  signal,
  timeoutMs = 15000,
} = {}) {
  const validationMessage = projectIdea ? validateProjectIdea(projectIdea) : '';
  if (validationMessage) {
    throw new Error(validationMessage);
  }

  let timeoutId = null;
  const timeoutPromise = new Promise((_, reject) => {
    if (typeof timeoutMs === 'number' && timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        reject(new Error('Question loading timed out. Please try again.'));
      }, timeoutMs);
    }
  });

  try {
    await Promise.race([delay(60, signal), timeoutPromise]);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }

  if (questionIndex < 0 || questionIndex >= BASIC_QUESTIONS.length) {
    throw new Error('Requested question index is out of range.');
  }

  const baseQuestion = BASIC_QUESTIONS[questionIndex];
  return {
    question: baseQuestion,
    index: questionIndex,
    totalQuestions: BASIC_QUESTIONS.length,
    hasPrevious: questionIndex > 0,
    hasNext: questionIndex < BASIC_QUESTIONS.length - 1,
  };
}

/**
 * Calls FastAPI + Groq backend to generate 3-4 tailored multiple-choice discovery questions
 * based on the user's project idea and Q1-Q4 answers.
 */
export async function generateDynamicQuestions({
  sessionId,
  projectIdea,
  answers = {},
  signal,
} = {}) {
  const data = await apiFetchJson('/api/questions/generate', {
    method: 'POST',
    timeoutMs: 35000,
    signal,
    body: JSON.stringify({
      session_id: sessionId || generateSessionId(),
      project_idea: projectIdea,
      answers,
    }),
  });

  if (!data?.success || !Array.isArray(data?.questions) || data.questions.length === 0) {
    throw new Error("We couldn't generate tailored follow-up questions. Please try again.");
  }

  return data.questions;
}

/**
 * Combines fixed Part A answers and AI Part B answers via backend to build structured requirements.
 */
export async function finalizeProjectRequirements({
  sessionId,
  projectIdea,
  answers = {},
  aiQuestions = [],
  aiAnswers = {},
  signal,
} = {}) {
  const data = await apiFetchJson('/api/requirements/finalize', {
    method: 'POST',
    timeoutMs: 15000,
    signal,
    body: JSON.stringify({
      session_id: sessionId || 'active-session',
      project_idea: projectIdea,
      answers,
      ai_questions: aiQuestions,
      ai_answers: aiAnswers,
    }),
  });

  if (!data?.success || !data?.requirements) {
    throw new Error('Unable to prepare your structured project requirements.');
  }

  return data.requirements;
}

export async function submitAnswer({ sessionId, questionId, answer }) {
  if (!questionId) {
    throw new Error('Question identifier is required.');
  }

  return {
    saved: true,
    sessionId: sessionId || 'active-session',
    questionId,
    answer,
    updatedAt: new Date().toISOString(),
  };
}

export function formatAnswerCategory(answers = {}) {
  const raw = answers.website_category || '';
  const custom = answers.website_category_other || '';
  if (raw === 'Other' && custom) {
    return `Other — ${custom}`;
  }
  return LEGACY_OPTION_LABELS.website_category?.[raw] || raw || custom || 'Not provided';
}

export function formatAnswerVisualStyle(answers = {}) {
  const raw = answers.visual_style || '';
  return LEGACY_OPTION_LABELS.visual_style?.[raw] || raw || 'Not provided';
}

export function formatAnswerFeatures(answers = {}) {
  const rawList = Array.isArray(answers.core_features) ? answers.core_features : [];
  const otherText = String(answers.core_features_other || '').trim();
  const mapped = [];
  rawList.forEach((val) => {
    if (String(val).toLowerCase() === 'other') {
      if (otherText) {
        mapped.push(`Other: ${otherText}`);
      }
    } else {
      mapped.push(LEGACY_OPTION_LABELS.core_features?.[val] || val);
    }
  });
  if (otherText && !mapped.some((m) => m.toLowerCase().startsWith('other'))) {
    mapped.push(`Other: ${otherText}`);
  }
  return mapped;
}

/**
 * Formats combined basic + AI discovery answers via backend (with clean display fallback if needed).
 */
export async function getRequirementSummary({
  sessionId,
  projectIdea,
  answers = {},
  aiQuestions = [],
  aiAnswers = {},
  signal,
}) {
  let structured = null;
  try {
    structured = await finalizeProjectRequirements({
      sessionId,
      projectIdea,
      answers,
      aiQuestions,
      aiAnswers,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    structured = null;
  }

  const categoryDisplay =
    structured?.project_overview?.website_category || formatAnswerCategory(answers);
  const styleDisplay =
    structured?.design_preferences?.visual_style || formatAnswerVisualStyle(answers);
  const colorScheme =
    structured?.design_preferences?.color_scheme || answers.color_scheme || null;
  const featureLabels =
    structured?.requested_sections || formatAnswerFeatures(answers);

  const discoveryItems =
    structured?.ai_discovery_answers ||
    aiQuestions.map((q) => {
      const ans = aiAnswers[q.id];
      const sel = Array.isArray(ans?.selected)
        ? ans.selected
        : ans?.selected
          ? [ans.selected]
          : [];
      const custom = String(ans?.otherText || '').trim();
      const parts = sel.map((opt) =>
        String(opt).toLowerCase() === 'other' ? (custom ? `Other: ${custom}` : 'Other') : opt
      );
      if (custom && !sel.some((o) => String(o).toLowerCase() === 'other')) {
        parts.push(`Other: ${custom}`);
      }
      return {
        questionId: q.id,
        question: q.question,
        type: q.type,
        skipped: ans?.skipped || parts.length === 0,
        display_answer: parts.length > 0 ? parts.join(', ') : 'Skipped',
      };
    });

  return {
    sessionId: sessionId || 'active-session',
    originalIdea: projectIdea || '',
    projectName: answers.project_name || 'Untitled Project',
    categoryDisplay,
    styleDisplay,
    colorScheme,
    features: featureLabels,
    discoveryItems,
    structuredRequirements: structured,
  };
}

/**
 * Calls FastAPI + Gemini to generate 5 homepage templates from combined Part A + Part B answers.
 */
export async function generateTemplates({
  sessionId,
  projectIdea,
  answers = {},
  aiQuestions = [],
  aiAnswers = {},
} = {}) {
  const data = await apiFetchJson('/api/templates/generate', {
    method: 'POST',
    timeoutMs: 120000,
    body: JSON.stringify({
      session_id: sessionId,
      project_idea: projectIdea,
      answers,
      ai_questions: aiQuestions,
      ai_answers: aiAnswers,
    }),
  });

  if (!data.success || !Array.isArray(data.templates)) {
    throw new Error('Invalid template response from backend.');
  }

  return {
    sessionId: data.session_id || sessionId,
    isMockData: false,
    templates: data.templates,
  };
}

export async function selectTemplate({
  sessionId,
  templateId,
  templateIds,
} = {}) {
  const ids = Array.isArray(templateIds)
    ? templateIds
    : templateId
      ? [templateId]
      : [];

  if (ids.length === 0) {
    throw new Error('Please select at least one template.');
  }

  return {
    selected: true,
    sessionId: sessionId || 'active-session',
    templateId: ids[0],
    templateIds: ids,
  };
}

/**
 * Submits the final project brief to the FastAPI backend (/api/projects/submit)
 * for persistent storage in Firebase Firestore.
 */
export async function submitFinalProject({
  sessionId,
  projectIdea,
  answers = {},
  aiQuestions = [],
  aiAnswers = {},
  finalRequirements = null,
  selectedTemplates = [],
  selectedTemplate = null,
  generatedTemplates = [],
  contactInfo,
}) {
  if (!contactInfo?.fullName?.trim() || !contactInfo?.email?.trim()) {
    throw new Error('Full name and email address are required before submitting.');
  }

  const templatesList =
    Array.isArray(selectedTemplates) && selectedTemplates.length > 0
      ? selectedTemplates
      : selectedTemplate
        ? [selectedTemplate]
        : [];

  if (templatesList.length === 0) {
    throw new Error('Please select at least one homepage template before submitting.');
  }

  const referenceCode = `BR-${new Date().getFullYear()}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;
  const submittedAt = new Date().toISOString();
  const resolvedSessionId = sessionId || `br_${Date.now().toString(36)}`;
  const categoryDisplay = formatAnswerCategory(answers);
  const featureList = formatAnswerFeatures(answers);

  const payload = {
    session_id: resolvedSessionId,
    reference_id: referenceCode,
    submitted_at: submittedAt,
    user: {
      full_name: contactInfo.fullName.trim(),
      email: contactInfo.email.trim(),
      notes: (contactInfo.notes || '').trim(),
    },
    project: {
      project_name: (answers.project_name || 'Untitled Project').trim() || 'Untitled Project',
      website_category: categoryDisplay === 'Not provided' ? '' : categoryDisplay,
      original_idea: projectIdea || '',
      target_audience: answers.target_audience || '',
      project_goal: answers.project_goal || null,
      visual_style: answers.visual_style || '',
      color_scheme: {
        name: answers.color_scheme?.name || 'Custom Palette',
        primary: answers.color_scheme?.primary || '#3B5BDB',
        secondary: answers.color_scheme?.secondary || '#EEF2FF',
      },
      other_preferences: answers.other_preferences || null,
      selected_features: featureList,
    },
    answers,
    ai_questions: Array.isArray(aiQuestions) ? aiQuestions : [],
    ai_answers: aiAnswers || {},
    final_requirements: finalRequirements || null,
    selected_templates: templatesList.map((tpl) => {
      const previewImg = tpl.previewImage || '';
      const fileName = previewImg ? previewImg.split('/').pop() : '';
      return {
        id: tpl.id,
        name: tpl.name || 'Custom Design',
        style: tpl.style || tpl.styleTag || '',
        description: tpl.description || '',
        image_file: fileName,
        local_image_path: fileName ? `./images/${fileName}` : '',
        source_image_path: previewImg,
      };
    }),
    generated_templates: Array.isArray(generatedTemplates)
      ? generatedTemplates
        .filter((tpl) => tpl && typeof tpl.html === 'string' && tpl.html.length > 0)
        .map((tpl, idx) => ({
          id: tpl.id ?? idx + 1,
          name: tpl.name || `Template ${idx + 1}`,
          style: tpl.style || tpl.styleTag || '',
          description: tpl.description || '',
          html: tpl.html,
        }))
      : [],
  };

  const backendResult = await apiFetchJson('/api/projects/submit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    status: backendResult.status || 'submitted',
    isMockSubmission: false,
    referenceId: backendResult.reference_id || referenceCode,
    sessionId: backendResult.session_id || resolvedSessionId,
    submittedAt,
    projectIdea,
    answers,
    aiQuestions,
    aiAnswers,
    finalRequirements,
    selectedTemplate: templatesList[0],
    selectedTemplates: templatesList,
    contactInfo,
    storage_type: backendResult.storage_type || 'firestore',
    saved_template_count: backendResult.saved_template_count || 0,
    saved_image_count: backendResult.saved_image_count || 0,
    files: backendResult.files || [],
    message: backendResult.message,
  };
}

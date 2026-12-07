import { MOCK_QUESTIONS } from '../mock/questions';
import { MOCK_TEMPLATES } from '../mock/templates';
import { recordSubmissionLog } from '../logs/submissionLogger';

const SIMULATED_DELAY_MS = 280;

const delay = (ms = SIMULATED_DELAY_MS) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const generateMockSessionId = () =>
  `br_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Starts a new BriefReady project session from the user's initial idea.
 * Future backend integration: POST /api/projects/idea
 */
export async function submitProjectIdea(projectIdea) {
  await delay(240);
  const trimmed = (projectIdea || '').trim();

  if (!trimmed) {
    throw new Error('Please provide a project idea to begin.');
  }

  return {
    sessionId: generateMockSessionId(),
    projectIdea: trimmed,
    totalQuestions: MOCK_QUESTIONS.length,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Retrieves the next guided requirement question by index.
 * Future backend integration: POST /api/projects/:sessionId/questions/next
 */
export async function getNextQuestion({ questionIndex = 0, projectIdea = '' } = {}) {
  await delay(180);

  if (questionIndex < 0 || questionIndex >= MOCK_QUESTIONS.length) {
    throw new Error('Requested question index is out of range.');
  }

  const baseQuestion = MOCK_QUESTIONS[questionIndex];

  // Lightly contextualize the first question hint if the user already described their idea
  const contextualDescription =
    questionIndex === 0 && projectIdea
      ? `${baseQuestion.description} (Based on: "${projectIdea.slice(0, 72)}${projectIdea.length > 72 ? '...' : ''
      }")`
      : baseQuestion.description;

  return {
    question: {
      ...baseQuestion,
      description: contextualDescription,
    },
    index: questionIndex,
    totalQuestions: MOCK_QUESTIONS.length,
    hasPrevious: questionIndex > 0,
    hasNext: questionIndex < MOCK_QUESTIONS.length - 1,
  };
}

/**
 * Persists an answer for a specific question in the current session.
 * Future backend integration: POST /api/projects/:sessionId/answers
 */
export async function submitAnswer({ sessionId, questionId, answer }) {
  await delay(140);

  if (!questionId) {
    throw new Error('Question identifier is required.');
  }

  return {
    saved: true,
    sessionId: sessionId || 'mock-session',
    questionId,
    answer,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Formats collected answers into an organized requirement summary.
 * Future backend integration: GET /api/projects/:sessionId/summary
 */
export async function getRequirementSummary({ sessionId, projectIdea, answers = {} }) {
  await delay(260);

  const sectionOrder = [
    'Project Basics',
    'Brand & Visual Style',
    'Structure & Features',
    'Contact Information',
  ];

  const groupedSections = sectionOrder.map((sectionName) => {
    const items = MOCK_QUESTIONS.filter((q) => q.section === sectionName).map((q) => {
      const rawValue = answers[q.id];
      let displayValue = 'Not provided';

      if (q.type === 'single-choice') {
        const matched = q.options?.find((opt) => opt.value === rawValue);
        displayValue = matched ? matched.label : rawValue || 'Not provided';
      } else if (q.type === 'multiple-choice') {
        const selectedArr = Array.isArray(rawValue) ? rawValue : [];
        displayValue = selectedArr.map((val) => {
          const matched = q.options?.find((opt) => opt.value === val);
          return matched ? matched.label : val;
        });
      } else if (q.type === 'color-picker') {
        displayValue = rawValue?.primary
          ? `${rawValue.name || 'Custom Palette'} (Primary ${rawValue.primary} · Secondary ${rawValue.secondary || '#EEF2FF'})`
          : 'Not provided';
      } else if (q.type === 'contact') {
        displayValue = rawValue?.fullName
          ? `${rawValue.fullName} (${rawValue.email || 'No email'})`
          : 'Not provided';
      } else if (typeof rawValue === 'string' && rawValue.trim()) {
        displayValue = rawValue.trim();
      }

      return {
        questionId: q.id,
        question: q.question,
        type: q.type,
        rawValue,
        displayValue,
      };
    });

    return {
      title: sectionName,
      items,
    };
  });

  const colorAnswer = answers.color_scheme || null;
  const featureValues = Array.isArray(answers.core_features) ? answers.core_features : [];
  const featureQuestion = MOCK_QUESTIONS.find((q) => q.id === 'core_features');
  const featureLabels = featureValues.map((val) => {
    const match = featureQuestion?.options?.find((opt) => opt.value === val);
    return match ? match.label : val;
  });

  return {
    sessionId: sessionId || 'mock-session',
    originalIdea: projectIdea || '',
    sections: groupedSections,
    colorScheme: colorAnswer,
    features: featureLabels,
    contactInfo: answers.contact_details || { fullName: '', email: '', notes: '' },
  };
}

/**
 * Generates 4 mock homepage design templates ordered by relevance to the user's answers.
 * Future backend integration: POST /api/projects/:sessionId/templates/generate
 */

export async function generateTemplates({
  sessionId,
  projectIdea,
  answers = {},
} = {}) {
  const apiUrl = import.meta.env.VITE_API_URL;

  if (!apiUrl) {
    throw new Error('Backend URL is missing. Set VITE_API_URL in your .env file.');
  }

  try {
    const response = await fetch(
      `${apiUrl.replace(/\/$/, '')}/api/templates/generate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          session_id: sessionId,
          project_idea: projectIdea,
          answers,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || `Backend request failed (${response.status}).`);
    }

    if (!data.success || !Array.isArray(data.templates)) {
      throw new Error('Invalid template response from backend.');
    }

    return {
      sessionId: data.session_id || sessionId,
      isMockData: false,
      templates: data.templates,
    };
  } catch (error) {
    console.error('BriefReady generation failed:', error);
    throw error;
  }
}


/**
 * Records the user's selected homepage template(s).
 * Future backend integration: POST /api/projects/:sessionId/templates/select
 */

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
    sessionId: sessionId || 'mock-session',
    templateId: ids[0],
    templateIds: ids,
  };
}


/**
 * Simulates final project brief submission.
 * Future backend integration: POST /api/projects/:sessionId/submit
 */
export async function submitFinalProject({
  sessionId,
  projectIdea,
  answers,
  selectedTemplates = [],
  selectedTemplate = null,
  contactInfo,
}) {
  await delay(380);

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

    const submissionRecord = {
      status: 'submitted',
      isMockSubmission: true,
      referenceId: referenceCode,
      sessionId: sessionId || 'mock-session',
      submittedAt: new Date().toISOString(),
      projectIdea,
      answers,
      selectedTemplate: templatesList[0],
      selectedTemplates: templatesList,
      contactInfo,
    };

    const { logEntry, diskSave, firestoreSave } = await recordSubmissionLog(submissionRecord);

    return {
      ...submissionRecord,
      isMockSubmission: !firestoreSave?.savedToFirestore,
      logEntry,
      diskSave,
      firestoreSave,
    };
  }


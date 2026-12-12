import { apiFetchJson } from '../config/api';
import { MOCK_QUESTIONS } from '../mock/questions';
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
  try {
    const data = await apiFetchJson('/api/templates/generate', {
      method: 'POST',
      body: JSON.stringify({
        session_id: sessionId,
        project_idea: projectIdea,
        answers,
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
 * Submits the final project brief to the FastAPI backend (/api/projects/submit)
 * for persistent Firestore storage (and generated HTML template archival).
 */
export async function submitFinalProject({
  sessionId,
  projectIdea,
  answers = {},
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
      website_category: answers.website_category || '',
      original_idea: projectIdea || '',
      target_audience: answers.target_audience || '',
      visual_style: answers.visual_style || '',
      color_scheme: {
        name: answers.color_scheme?.name || 'Custom Palette',
        primary: answers.color_scheme?.primary || '#3B5BDB',
        secondary: answers.color_scheme?.secondary || '#EEF2FF',
      },
      selected_features: Array.isArray(answers.core_features)
        ? answers.core_features
        : [],
    },
    selected_templates: templatesList.map((tpl) => {
      const previewImg = tpl.previewImage || '';
      const fileName = previewImg ? previewImg.split('/').pop() : '';
      return {
        id: tpl.id,
        name: tpl.name || 'Custom Design',
        style: tpl.style || tpl.styleTag || '',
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

  try {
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
      selectedTemplate: templatesList[0],
      selectedTemplates: templatesList,
      contactInfo,
      storage_type: backendResult.storage_type || 'firestore',
      uploaded_template_count: backendResult.uploaded_template_count || 0,
      firestoreSave: {
        savedToFirestore: backendResult.storage_type === 'firestore',
        collection: backendResult.firestore_collection || 'submission_logs',
        documentId: backendResult.reference_id || referenceCode,
      },
      message: backendResult.message,
    };
  } catch (error) {
    // Allow local dev fallback only if running Vite dev server without backend Firebase credentials.
    if (import.meta.env.DEV && /firestore is not configured/i.test(error?.message || '')) {
      const fallbackRecord = {
        status: 'submitted',
        isMockSubmission: true,
        referenceId: referenceCode,
        sessionId: resolvedSessionId,
        submittedAt,
        projectIdea,
        answers,
        selectedTemplate: templatesList[0],
        selectedTemplates: templatesList,
        contactInfo,
      };
      const { logEntry, diskSave, firestoreSave } = await recordSubmissionLog(fallbackRecord);
      return {
        ...fallbackRecord,
        isMockSubmission: !firestoreSave?.savedToFirestore,
        logEntry,
        diskSave,
        firestoreSave,
      };
    }

    throw error;
  }
}


import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { BASIC_QUESTIONS } from '../mock/questions';

export const SESSION_STORAGE_KEY = 'briefready_active_session';
export const SUBMISSION_LOGS_STORAGE_KEY = 'briefready_submission_logs';

const EMPTY_CONTACT = {
  fullName: '',
  email: '',
  notes: '',
};

export function clearPersistedProjectStorage() {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
  try {
    window.localStorage.removeItem(SUBMISSION_LOGS_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function loadInitialState() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const ProjectContext = createContext(null);

export function ProjectProvider({ children }) {
  const saved = loadInitialState();

  const [sessionId, setSessionId] = useState(saved?.sessionId ?? null);
  const [projectIdea, setProjectIdea] = useState(saved?.projectIdea ?? '');
  const [answers, setAnswers] = useState(saved?.answers ?? {});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(
    saved?.currentQuestionIndex ?? 0
  );
  const [questionPhase, setQuestionPhase] = useState(
    saved?.questionPhase === 'ai' ? 'ai' : 'basic'
  );
  const [aiQuestions, setAiQuestions] = useState(
    Array.isArray(saved?.aiQuestions) ? saved.aiQuestions : []
  );
  const [aiAnswers, setAiAnswers] = useState(saved?.aiAnswers ?? {});
  const [aiQuestionIndex, setAiQuestionIndex] = useState(
    saved?.aiQuestionIndex ?? 0
  );
  const [aiContextSignature, setAiContextSignature] = useState(
    saved?.aiContextSignature ?? ''
  );
  const [finalRequirements, setFinalRequirements] = useState(
    saved?.finalRequirements ?? null
  );
  const [selectedTemplates, setSelectedTemplates] = useState(
    Array.isArray(saved?.selectedTemplates) ? saved.selectedTemplates : []
  );
  const [generatedTemplates, setGeneratedTemplates] = useState(
    Array.isArray(saved?.generatedTemplates) ? saved.generatedTemplates : []
  );
  const [templateJobId, setTemplateJobId] = useState(saved?.templateJobId ?? null);
  const [templateBriefSignature, setTemplateBriefSignature] = useState(
    saved?.templateBriefSignature ?? ''
  );
  const [generationMetadata, setGenerationMetadata] = useState(
    saved?.generationMetadata ?? null
  );
  const [contactInfo, setContactInfo] = useState(
    saved?.contactInfo ?? { ...EMPTY_CONTACT }
  );
  const [submissionResult, setSubmissionResult] = useState(
    saved?.submissionResult ?? null
  );

  // Persist active workflow state in sessionStorage so refreshes or back navigation preserve progress.
  // When completely empty, remove the key so no stale session lingers.
  useEffect(() => {
    const hasActiveData =
      Boolean(sessionId) ||
      Boolean(projectIdea) ||
      Object.keys(answers).length > 0 ||
      aiQuestions.length > 0 ||
      Object.keys(aiAnswers).length > 0 ||
      Boolean(finalRequirements) ||
      selectedTemplates.length > 0 ||
      generatedTemplates.length > 0 ||
      Boolean(templateJobId) ||
      Boolean(generationMetadata) ||
      Boolean(contactInfo?.fullName || contactInfo?.email || contactInfo?.notes) ||
      Boolean(submissionResult);

    const payloadToPersist = {
      sessionId,
      projectIdea,
      answers,
      currentQuestionIndex,
      questionPhase,
      aiQuestions,
      aiAnswers,
      aiQuestionIndex,
      aiContextSignature,
      finalRequirements,
      selectedTemplates,
      generatedTemplates,
      templateJobId,
      templateBriefSignature,
      generationMetadata,
      contactInfo,
      submissionResult,
    };

    try {
      if (!hasActiveData) {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        return;
      }
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(payloadToPersist)
      );
    } catch {
      // Fallback if 5 full HTML docs exceed browser sessionStorage quota:
      // preserve templateJobId so /templates resumes live from backend seamlessly.
      try {
        window.sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({
            ...payloadToPersist,
            generatedTemplates: generatedTemplates.map(({ html: _html, ...meta }) => meta),
          })
        );
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
    }
  }, [
    sessionId,
    projectIdea,
    answers,
    currentQuestionIndex,
    questionPhase,
    aiQuestions,
    aiAnswers,
    aiQuestionIndex,
    aiContextSignature,
    finalRequirements,
    selectedTemplates,
    generatedTemplates,
    templateJobId,
    templateBriefSignature,
    generationMetadata,
    contactInfo,
    submissionResult,
  ]);

  const resetProjectWorkflow = useCallback(() => {
    setSessionId(null);
    setProjectIdea('');
    setAnswers({});
    setCurrentQuestionIndex(0);
    setQuestionPhase('basic');
    setAiQuestions([]);
    setAiAnswers({});
    setAiQuestionIndex(0);
    setAiContextSignature('');
    setFinalRequirements(null);
    setSelectedTemplates([]);
    setGeneratedTemplates([]);
    setTemplateJobId(null);
    setTemplateBriefSignature('');
    setGenerationMetadata(null);
    setContactInfo({ ...EMPTY_CONTACT });
    setSubmissionResult(null);
    clearPersistedProjectStorage();
  }, []);

  const startNewProjectWorkflow = useCallback(({ sessionId: newId, projectIdea: idea }) => {
    clearPersistedProjectStorage();
    setSessionId(newId);
    setProjectIdea(idea);
    setAnswers({});
    setCurrentQuestionIndex(0);
    setQuestionPhase('basic');
    setAiQuestions([]);
    setAiAnswers({});
    setAiQuestionIndex(0);
    setAiContextSignature('');
    setFinalRequirements(null);
    setSelectedTemplates([]);
    setGeneratedTemplates([]);
    setTemplateJobId(null);
    setTemplateBriefSignature('');
    setGenerationMetadata(null);
    setContactInfo({ ...EMPTY_CONTACT });
    setSubmissionResult(null);
  }, []);

  const initializeSession = useCallback(
    ({ sessionId: newId, projectIdea: idea }) => {
      startNewProjectWorkflow({ sessionId: newId, projectIdea: idea });
    },
    [startNewProjectWorkflow]
  );

  const updateProjectIdea = useCallback((idea) => {
    setProjectIdea(idea);
  }, []);

  const saveAnswer = useCallback((questionId, value, extras = null) => {
    setAnswers((prev) => {
      const next = {
        ...prev,
        [questionId]: value,
      };
      if (extras && typeof extras === 'object') {
        Object.assign(next, extras);
      }
      return next;
    });
  }, []);

  const saveAiAnswer = useCallback((questionId, entry) => {
    setAiAnswers((prev) => ({
      ...prev,
      [questionId]: entry,
    }));
  }, []);

  const clearAiDiscoveryState = useCallback(() => {
    setAiQuestions([]);
    setAiAnswers({});
    setAiQuestionIndex(0);
    setAiContextSignature('');
    setFinalRequirements(null);
  }, []);

  const updateContactInfo = useCallback((nextContact) => {
    setContactInfo(nextContact);
  }, []);

  const toggleTemplateSelection = useCallback((template) => {
    setSelectedTemplates((prev) => {
      const exists = prev.some((item) => item.id === template.id);
      if (exists) {
        return prev.filter((item) => item.id !== template.id);
      }
      return [...prev, template];
    });
  }, []);

  const value = {
    sessionId,
    projectIdea,
    answers,
    currentQuestionIndex,
    questionPhase,
    aiQuestions,
    aiAnswers,
    aiQuestionIndex,
    aiContextSignature,
    finalRequirements,
    totalBasicQuestions: BASIC_QUESTIONS.length,
    totalQuestions: BASIC_QUESTIONS.length + aiQuestions.length,
    selectedTemplates,
    generatedTemplates,
    templateJobId,
    templateBriefSignature,
    generationMetadata,
    selectedTemplate: selectedTemplates[0] || null,
    contactInfo,
    submissionResult,
    initializeSession,
    startNewProjectWorkflow,
    updateProjectIdea,
    saveAnswer,
    saveAiAnswer,
    setAnswers,
    setCurrentQuestionIndex,
    setQuestionPhase,
    setAiQuestions,
    setAiAnswers,
    setAiQuestionIndex,
    setAiContextSignature,
    setFinalRequirements,
    clearAiDiscoveryState,
    setSelectedTemplates,
    setGeneratedTemplates,
    setTemplateJobId,
    setTemplateBriefSignature,
    setGenerationMetadata,
    toggleTemplateSelection,
    updateContactInfo,
    setSubmissionResult,
    resetProjectWorkflow,
    resetProject: resetProjectWorkflow,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProject must be used within a ProjectProvider.');
  }
  return context;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { MOCK_QUESTIONS } from '../mock/questions';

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
  const [selectedTemplates, setSelectedTemplates] = useState(
    Array.isArray(saved?.selectedTemplates) ? saved.selectedTemplates : []
  );
  const [generatedTemplates, setGeneratedTemplates] = useState(
    Array.isArray(saved?.generatedTemplates) ? saved.generatedTemplates : []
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
      selectedTemplates.length > 0 ||
      generatedTemplates.length > 0 ||
      Boolean(contactInfo?.fullName || contactInfo?.email || contactInfo?.notes) ||
      Boolean(submissionResult);

    try {
      if (!hasActiveData) {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        return;
      }
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          sessionId,
          projectIdea,
          answers,
          currentQuestionIndex,
          selectedTemplates,
          generatedTemplates,
          contactInfo,
          submissionResult,
        })
      );
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, [
    sessionId,
    projectIdea,
    answers,
    currentQuestionIndex,
    selectedTemplates,
    generatedTemplates,
    contactInfo,
    submissionResult,
  ]);

  const resetProjectWorkflow = useCallback(() => {
    setSessionId(null);
    setProjectIdea('');
    setAnswers({});
    setCurrentQuestionIndex(0);
    setSelectedTemplates([]);
    setGeneratedTemplates([]);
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
    setSelectedTemplates([]);
    setGeneratedTemplates([]);
    setContactInfo({ ...EMPTY_CONTACT });
    setSubmissionResult(null);
  }, []);

  const initializeSession = useCallback(({ sessionId: newId, projectIdea: idea }) => {
    startNewProjectWorkflow({ sessionId: newId, projectIdea: idea });
  }, [startNewProjectWorkflow]);

  const updateProjectIdea = useCallback((idea) => {
    setProjectIdea(idea);
  }, []);

  const saveAnswer = useCallback((questionId, value) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }));

    if (questionId === 'contact_details' && value) {
      setContactInfo({
        fullName: value.fullName || '',
        email: value.email || '',
        notes: value.notes || '',
      });
    }
  }, []);

  const updateContactInfo = useCallback((nextContact) => {
    setContactInfo(nextContact);
    setAnswers((prev) => ({
      ...prev,
      contact_details: nextContact,
    }));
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
    totalQuestions: MOCK_QUESTIONS.length,
    selectedTemplates,
    generatedTemplates,
    selectedTemplate: selectedTemplates[0] || null,
    contactInfo,
    submissionResult,
    initializeSession,
    startNewProjectWorkflow,
    updateProjectIdea,
    saveAnswer,
    setCurrentQuestionIndex,
    setSelectedTemplates,
    setGeneratedTemplates,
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

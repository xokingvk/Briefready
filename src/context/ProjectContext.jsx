import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { MOCK_QUESTIONS } from '../mock/questions';

const SESSION_STORAGE_KEY = 'briefready_active_session';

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
    saved?.contactInfo ?? {
      fullName: '',
      email: '',
      notes: '',
    }
  );
  const [submissionResult, setSubmissionResult] = useState(
    saved?.submissionResult ?? null
  );

  // Persist workflow state in sessionStorage so refreshes or HMR never lose progress
  useEffect(() => {
    try {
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

  const initializeSession = useCallback(({ sessionId: newId, projectIdea: idea }) => {
    setSessionId(newId);
    setProjectIdea(idea);
    setSubmissionResult(null);
  }, []);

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

  const resetProject = useCallback(() => {
    setSessionId(null);
    setProjectIdea('');
    setAnswers({});
    setCurrentQuestionIndex(0);
    setSelectedTemplates([]);
    setGeneratedTemplates([]);
    setContactInfo({ fullName: '', email: '', notes: '' });
    setSubmissionResult(null);
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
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
    updateProjectIdea,
    saveAnswer,
    setCurrentQuestionIndex,
    setSelectedTemplates,
    setGeneratedTemplates,
    toggleTemplateSelection,
    updateContactInfo,
    setSubmissionResult,
    resetProject,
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

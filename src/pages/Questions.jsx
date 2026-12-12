import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import WorkflowHeader from '../components/common/WorkflowHeader';
import ProgressBar from '../components/questionnaire/ProgressBar';
import QuestionCard from '../components/questionnaire/QuestionCard';
import { useProject } from '../context/ProjectContext';
import { MOCK_QUESTIONS } from '../mock/questions';
import {
  getNextQuestion,
  submitAnswer,
  submitProjectIdea,
  validateProjectIdea,
} from '../services/api';

const QUESTION_LOAD_FALLBACK_ERROR =
  "We couldn't generate your next question. Please try again.";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateAnswer(question, value) {
  if (!question || !question.required) return '';

  switch (question.type) {
    case 'text':
    case 'textarea':
      if (!value || !String(value).trim()) {
        return 'Please enter a response before continuing.';
      }
      return '';
    case 'single-choice':
      if (!value) {
        return 'Please select an option to continue.';
      }
      return '';
    case 'multiple-choice': {
      const min = question.minSelections || 1;
      if (!Array.isArray(value) || value.length < min) {
        return `Please select at least ${min} option${min > 1 ? 's' : ''}.`;
      }
      return '';
    }
    case 'color-picker':
      if (
        !value?.primary ||
        !/^#[0-9A-Fa-f]{6}$/.test(value.primary) ||
        !value?.secondary ||
        !/^#[0-9A-Fa-f]{6}$/.test(value.secondary)
      ) {
        return 'Please choose valid 6-digit hex codes for both primary and secondary colours.';
      }
      return '';
    case 'contact':
      if (!value?.fullName?.trim()) {
        return 'Please enter your full name.';
      }
      if (!value?.email?.trim() || !EMAIL_REGEX.test(value.email.trim())) {
        return 'Please enter a valid email address.';
      }
      return '';
    default:
      return '';
  }
}

export default function Questions() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    sessionId,
    projectIdea,
    answers,
    currentQuestionIndex,
    totalQuestions,
    initializeSession,
    saveAnswer,
    setCurrentQuestionIndex,
  } = useProject();

  const incomingIdea = location.state?.projectIdea || '';
  const isNewProject = Boolean(location.state?.isNewProject);
  const editQuestionId = location.state?.editQuestionId;
  const returnToReview = Boolean(location.state?.returnToReview);

  const activeIdea = incomingIdea || projectIdea;
  const activeIdeaError = activeIdea ? validateProjectIdea(activeIdea) : '';
  const incomingNavigationToken = `${location.key || 'default'}::${incomingIdea}`;

  const [questionData, setQuestionData] = useState(null);
  const [draftValue, setDraftValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const [loading, setLoading] = useState(Boolean(activeIdea && !activeIdeaError));
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [inlineIdea, setInlineIdea] = useState(() =>
    activeIdeaError && activeIdea ? activeIdea : ''
  );
  const [inlineIdeaError, setInlineIdeaError] = useState(() => activeIdeaError);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  const handledNewProjectTokenRef = useRef('');
  const lastCompletedKeyRef = useRef('');
  const requestSeqRef = useRef(0);

  const hasUnhandledNewProject =
    isNewProject && handledNewProjectTokenRef.current !== incomingNavigationToken;
  const needsSessionInit = Boolean(
    incomingIdea &&
      !activeIdeaError &&
      (hasUnhandledNewProject || incomingIdea !== projectIdea || !sessionId)
  );

  // Initialize session once when arriving with a new or changed valid idea
  useEffect(() => {
    if (!needsSessionInit) return;

    const controller = new AbortController();
    let active = true;

    async function ensureSession() {
      try {
        setLoading(true);
        setLoadError('');
        setValidationError('');
        setQuestionData(null);

        const session = await submitProjectIdea(incomingIdea, {
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) return;

        handledNewProjectTokenRef.current = incomingNavigationToken;
        lastCompletedKeyRef.current = '';
        initializeSession({
          sessionId: session.sessionId,
          projectIdea: session.projectIdea,
        });
        setCurrentQuestionIndex(0);

        if (isNewProject) {
          navigate(location.pathname, {
            replace: true,
            state: { projectIdea: session.projectIdea },
          });
        }
      } catch (err) {
        if (!active || err?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        setLoadError(err?.message || QUESTION_LOAD_FALLBACK_ERROR);
        setLoading(false);
      }
    }

    ensureSession();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    needsSessionInit,
    incomingIdea,
    incomingNavigationToken,
    isNewProject,
    location.pathname,
    navigate,
    initializeSession,
    setCurrentQuestionIndex,
    retryCount,
  ]);

  // Keep inline validation synced when arriving directly with a short/invalid idea
  useEffect(() => {
    if (activeIdea && activeIdeaError) {
      setInlineIdea(activeIdea);
      setInlineIdeaError(activeIdeaError);
      setLoading(false);
    }
  }, [activeIdea, activeIdeaError]);

  // Jump to requested question when coming from Review "Edit"
  useEffect(() => {
    if (editQuestionId) {
      const targetIndex = MOCK_QUESTIONS.findIndex((q) => q.id === editQuestionId);
      if (targetIndex >= 0) {
        setCurrentQuestionIndex(targetIndex);
      }
    }
  }, [editQuestionId, setCurrentQuestionIndex]);

  // Fetch the active question once session is ready; prevent duplicate or stale updates
  useEffect(() => {
    if (!activeIdea || activeIdeaError) {
      setLoading(false);
      return;
    }

    if (needsSessionInit || !sessionId) {
      return;
    }

    const requestKey = `${sessionId}:${currentQuestionIndex}:${retryCount}`;
    if (
      lastCompletedKeyRef.current === requestKey &&
      questionData?.index === currentQuestionIndex
    ) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const requestSeq = ++requestSeqRef.current;

    async function fetchQuestion() {
      try {
        setLoading(true);
        setLoadError('');

        const response = await getNextQuestion({
          sessionId,
          questionIndex: currentQuestionIndex,
          projectIdea: activeIdea,
          signal: controller.signal,
          timeoutMs: 15000,
        });

        if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }

        lastCompletedKeyRef.current = requestKey;
        setQuestionData(response);

        const q = response.question;
        const existingAnswer = answersRef.current[q.id];

        if (existingAnswer !== undefined) {
          setDraftValue(existingAnswer);
        } else if (q.type === 'multiple-choice') {
          setDraftValue([]);
        } else if (q.type === 'color-picker') {
          const firstPreset = q.presets?.[0];
          setDraftValue(
            firstPreset
              ? {
                  name: firstPreset.name,
                  primary: firstPreset.primary,
                  secondary: firstPreset.secondary,
                }
              : { name: 'Indigo & Slate', primary: '#3B5BDB', secondary: '#EEF2FF' }
          );
        } else if (q.type === 'contact') {
          setDraftValue({ fullName: '', email: '', notes: '' });
        } else {
          setDraftValue('');
        }
        setValidationError('');
        setLoading(false);
      } catch (err) {
        if (
          requestSeq !== requestSeqRef.current ||
          err?.name === 'AbortError' ||
          controller.signal.aborted
        ) {
          return;
        }
        lastCompletedKeyRef.current = '';
        setLoadError(err?.message || QUESTION_LOAD_FALLBACK_ERROR);
        setLoading(false);
      }
    }

    fetchQuestion();
    return () => {
      controller.abort();
    };
    // Intentionally excludes `answers` and `questionData` so typing never triggers re-fetches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdea, activeIdeaError, needsSessionInit, sessionId, currentQuestionIndex, retryCount]);

  const handleStartFromEmpty = async (e) => {
    e.preventDefault();
    const trimmed = inlineIdea.trim();
    const ideaValidationMsg = validateProjectIdea(trimmed);
    if (ideaValidationMsg) {
      setInlineIdeaError(ideaValidationMsg);
      return;
    }

    try {
      setInlineIdeaError('');
      setLoadError('');
      setLoading(true);
      const session = await submitProjectIdea(trimmed);
      handledNewProjectTokenRef.current = incomingNavigationToken;
      lastCompletedKeyRef.current = '';
      initializeSession({
        sessionId: session.sessionId,
        projectIdea: session.projectIdea,
      });
      setCurrentQuestionIndex(0);
      navigate(location.pathname, {
        replace: true,
        state: { projectIdea: session.projectIdea },
      });
    } catch (err) {
      setInlineIdeaError(err?.message || 'Unable to start project.');
      setLoading(false);
    }
  };

  const handleRetryQuestion = () => {
    if (loading) return;
    lastCompletedKeyRef.current = '';
    setLoadError('');
    setLoading(true);
    setRetryCount((count) => count + 1);
  };

  const handleDraftChange = (nextValue) => {
    setDraftValue(nextValue);
    if (validationError) {
      setValidationError('');
    }
  };

  const handlePrevious = () => {
    if (questionData?.question) {
      saveAnswer(questionData.question.id, draftValue);
    }
    setValidationError('');
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const persistCurrentAnswer = async () => {
    const currentQuestion = questionData?.question;
    if (!currentQuestion) return false;

    const err = validateAnswer(currentQuestion, draftValue);
    if (err) {
      setValidationError(err);
      return false;
    }

    setSaving(true);
    try {
      await submitAnswer({
        sessionId,
        questionId: currentQuestion.id,
        answer: draftValue,
      });
      saveAnswer(currentQuestion.id, draftValue);
      return true;
    } catch (submitErr) {
      setValidationError(submitErr.message || 'Could not save your answer.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async (e) => {
    e.preventDefault();
    const ok = await persistCurrentAnswer();
    if (!ok) return;

    if (currentQuestionIndex < totalQuestions - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else {
      navigate('/review');
    }
  };

  const handleSaveAndReturnToReview = async () => {
    const ok = await persistCurrentAnswer();
    if (ok) {
      navigate('/review');
    }
  };

  const isColorPickerStep = questionData?.question?.type === 'color-picker';
  const showIdeaEntry = !activeIdea || Boolean(activeIdeaError);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <WorkflowHeader currentStep="questions" />

      <main
        className={`mx-auto w-full flex-1 px-4 py-10 sm:px-6 sm:py-14 ${
          isColorPickerStep ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {/* Empty or Invalid Idea State */}
        {showIdeaEntry && !loading ? (
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_4px_rgba(16,24,40,0.03)] sm:p-8">
            <h1 className="text-xl font-semibold text-[#1C1E21] sm:text-2xl">
              {activeIdeaError ? 'Tell us a bit more about your idea' : 'Start with your website idea'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
              {activeIdeaError
                ? 'Your project description needs a few more details before we can begin the guided questionnaire.'
                : 'It looks like you haven\u2019t entered a project idea yet. Describe what you want to build below to start the guided questionnaire.'}
            </p>

            <form onSubmit={handleStartFromEmpty} className="mt-5 space-y-3">
              <textarea
                rows={4}
                value={inlineIdea}
                onChange={(e) => {
                  setInlineIdea(e.target.value);
                  if (inlineIdeaError && !validateProjectIdea(e.target.value)) {
                    setInlineIdeaError('');
                  }
                }}
                placeholder="I want to build an e-commerce website for clothing..."
                className="w-full resize-none rounded-lg border border-[#D9DCE2] bg-white p-3.5 text-sm leading-relaxed text-[#1C1E21] placeholder:text-[#8B929C] focus:border-[#3B5BDB] focus:outline-none"
              />
              {inlineIdeaError && (
                <p role="alert" className="text-sm font-medium text-[#C92A2A]">
                  {inlineIdeaError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Link
                  to="/"
                  className="text-sm font-medium text-[#555B64] hover:text-[#1C1E21]"
                >
                  &larr; Back to Home
                </Link>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#324EC2]"
                >
                  Start Questionnaire
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          </div>
        ) : (
          <>
            {/* Idea context pill — always visible while questionnaire is active or loading */}
            <div className="mb-6 flex flex-col gap-1 rounded-lg border border-[#E6E8EC] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E747E]">
                  Project Idea
                </span>
                <p className="truncate text-sm font-medium text-[#1C1E21]">
                  {activeIdea}
                </p>
              </div>
              <Link
                to="/"
                className="shrink-0 text-xs font-medium text-[#3B5BDB] hover:underline"
              >
                Change idea
              </Link>
            </div>

            {loadError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center shadow-[0_1px_4px_rgba(16,24,40,0.03)]"
              >
                <AlertCircle
                  className="mx-auto h-8 w-8 text-[#C92A2A]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-lg font-semibold text-[#1C1E21]">
                  {QUESTION_LOAD_FALLBACK_ERROR}
                </h2>
                {loadError !== QUESTION_LOAD_FALLBACK_ERROR && (
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-[#555B64]">
                    {loadError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleRetryQuestion}
                  disabled={loading}
                  className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#3B5BDB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#324EC2] disabled:opacity-60"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : loading || !questionData ? (
              <div
                aria-busy="true"
                className="rounded-xl border border-[#E6E8EC] bg-white p-8 shadow-[0_1px_4px_rgba(16,24,40,0.03)]"
              >
                <div className="flex items-center gap-3 text-sm font-medium text-[#555B64]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
                  Loading next question...
                </div>
                <div className="mt-6 space-y-3">
                  <div className="h-5 w-2/3 rounded bg-[#F0F1F4]" />
                  <div className="h-4 w-1/2 rounded bg-[#F5F6F8]" />
                  <div className="mt-6 h-20 w-full rounded-lg bg-[#F5F6F8]" />
                </div>
              </div>
            ) : (
              <form onSubmit={handleNext} noValidate>
                <ProgressBar
                  current={questionData.index}
                  total={questionData.totalQuestions}
                  section={questionData.question.section}
                />

                <QuestionCard
                  question={questionData.question}
                  value={draftValue}
                  onChange={handleDraftChange}
                  error={validationError}
                  projectName={answers.project_name || ''}
                  websiteCategory={answers.website_category || ''}
                />

                {/* Navigation Controls */}
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    {questionData.hasPrevious ? (
                      <button
                        type="button"
                        onClick={handlePrevious}
                        disabled={saving}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1E21] transition-colors hover:border-[#C5CAD3] hover:bg-[#FAFAF8] disabled:opacity-50 sm:w-auto"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </button>
                    ) : (
                      <Link
                        to="/"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#555B64] transition-colors hover:text-[#1C1E21] sm:w-auto"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Back to Home
                      </Link>
                    )}
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    {returnToReview && (
                      <button
                        type="button"
                        onClick={handleSaveAndReturnToReview}
                        disabled={saving}
                        className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#3B5BDB]/30 bg-[#EEF2FF] px-4 py-2.5 text-sm font-medium text-[#3B5BDB] transition-colors hover:bg-[#E0E7FF] disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Save &amp; Back to Review
                      </button>
                    )}

                    <motion.button
                      type="submit"
                      disabled={saving}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] disabled:opacity-60"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Saving...
                        </>
                      ) : questionData.hasNext ? (
                        <>
                          Next Question
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Review Requirements
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </motion.button>
                  </div>
                </div>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}


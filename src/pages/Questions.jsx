import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RefreshCw,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import WorkflowHeader from '../components/common/WorkflowHeader';
import ProgressBar from '../components/questionnaire/ProgressBar';
import QuestionCard from '../components/questionnaire/QuestionCard';
import { useProject } from '../context/ProjectContext';
import { BASIC_QUESTIONS, COLOR_PALETTE_PRESETS } from '../mock/questions';
import {
  buildAiContextSignature,
  generateDynamicQuestions,
  submitProjectIdea,
  validateProjectIdea,
} from '../services/api';

const DEFAULT_COLOR_SCHEME = {
  name: COLOR_PALETTE_PRESETS[0].name,
  primary: COLOR_PALETTE_PRESETS[0].primary,
  secondary: COLOR_PALETTE_PRESETS[0].secondary,
};

const AI_GENERATION_FALLBACK_ERROR =
  "We couldn't generate your tailored follow-up questions. Please try again.";

function hasSelectedOther(questionType, value) {
  if (questionType === 'single-choice' || questionType === 'single_choice') {
    return String(value || '').trim().toLowerCase() === 'other';
  }
  if (questionType === 'multiple-choice' || questionType === 'multiple_choice') {
    return (
      Array.isArray(value) &&
      value.some((item) => String(item).trim().toLowerCase() === 'other')
    );
  }
  return false;
}

function validateStepAnswer(question, value, otherValue, colorValue) {
  if (!question) return '';
  const allowOther = Boolean(question.allowOther || question.allow_other);
  const pickedOther = allowOther && hasSelectedOther(question.type, value);

  if (question.type === 'text' || question.type === 'textarea') {
    if (question.required && (!value || !String(value).trim())) {
      return 'Please enter a response before continuing.';
    }
    return '';
  }

  if (question.type === 'single-choice' || question.type === 'single_choice') {
    if (question.required && !value) {
      return 'Please select an option to continue.';
    }
    if (pickedOther && !String(otherValue || '').trim()) {
      return 'Please enter details for "Other" before continuing.';
    }
    return '';
  }

  if (question.type === 'multiple-choice' || question.type === 'multiple_choice') {
    const selectedArr = Array.isArray(value) ? value : [];
    const min = question.minSelections || (question.required ? 1 : 0);
    if (selectedArr.length < min) {
      return `Please select at least ${min} option${min > 1 ? 's' : ''}.`;
    }
    if (pickedOther && !String(otherValue || '').trim()) {
      return 'Please describe your custom "Other" option before continuing.';
    }
    return '';
  }

  if (question.type === 'visual-direction') {
    if (question.required && !value) {
      return 'Please choose a visual direction to continue.';
    }
    if (
      !colorValue?.primary ||
      !/^#[0-9A-Fa-f]{6}$/.test(colorValue.primary) ||
      !colorValue?.secondary ||
      !/^#[0-9A-Fa-f]{6}$/.test(colorValue.secondary)
    ) {
      return 'Please choose valid 6-digit hex colours for your palette.';
    }
    return '';
  }

  return '';
}

export default function Questions() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    sessionId,
    projectIdea,
    answers,
    currentQuestionIndex,
    questionPhase,
    aiQuestions,
    aiAnswers,
    aiQuestionIndex,
    aiContextSignature,
    initializeSession,
    saveAnswer,
    saveAiAnswer,
    setCurrentQuestionIndex,
    setQuestionPhase,
    setAiQuestions,
    setAiAnswers,
    setAiQuestionIndex,
    setAiContextSignature,
    setFinalRequirements,
  } = useProject();

  const incomingIdea = location.state?.projectIdea || '';
  const isNewProject = Boolean(location.state?.isNewProject);
  const editBasicQuestionId =
    location.state?.editBasicQuestionId || location.state?.editQuestionId;
  const editAiQuestionIndex = location.state?.editAiQuestionIndex;
  const returnToReview = Boolean(location.state?.returnToReview);

  const activeIdea = incomingIdea || projectIdea;
  const activeIdeaError = activeIdea ? validateProjectIdea(activeIdea) : '';
  const incomingNavigationToken = `${location.key || 'default'}::${incomingIdea}`;

  const [sessionLoading, setSessionLoading] = useState(
    Boolean(activeIdea && !activeIdeaError && !sessionId)
  );
  const [sessionError, setSessionError] = useState('');
  const [inlineIdea, setInlineIdea] = useState(() =>
    activeIdeaError && activeIdea ? activeIdea : ''
  );
  const [inlineIdeaError, setInlineIdeaError] = useState(() => activeIdeaError);

  const [draftValue, setDraftValue] = useState('');
  const [draftOther, setDraftOther] = useState('');
  const [draftColor, setDraftColor] = useState(DEFAULT_COLOR_SCHEME);
  const [validationError, setValidationError] = useState('');

  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState('');

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const aiAnswersRef = useRef(aiAnswers);
  aiAnswersRef.current = aiAnswers;

  const handledNewProjectTokenRef = useRef('');
  const aiAbortRef = useRef(null);
  const aiRequestInFlightRef = useRef(false);

  const hasUnhandledNewProject =
    isNewProject && handledNewProjectTokenRef.current !== incomingNavigationToken;
  const needsSessionInit = Boolean(
    incomingIdea &&
      !activeIdeaError &&
      (hasUnhandledNewProject || incomingIdea !== projectIdea || !sessionId)
  );

  // Initialize session once when arriving from Home with a valid idea
  useEffect(() => {
    if (!needsSessionInit) return;

    const controller = new AbortController();
    let active = true;

    async function ensureSession() {
      try {
        setSessionLoading(true);
        setSessionError('');
        setValidationError('');

        const session = await submitProjectIdea(incomingIdea, {
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) return;

        handledNewProjectTokenRef.current = incomingNavigationToken;
        initializeSession({
          sessionId: session.sessionId,
          projectIdea: session.projectIdea,
        });
        setCurrentQuestionIndex(0);
        setQuestionPhase('basic');
        setSessionLoading(false);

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
        setSessionError(err?.message || 'Unable to initialize your project session.');
        setSessionLoading(false);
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
    setQuestionPhase,
  ]);

  // Sync invalid direct-navigation idea error
  useEffect(() => {
    if (activeIdea && activeIdeaError) {
      setInlineIdea(activeIdea);
      setInlineIdeaError(activeIdeaError);
      setSessionLoading(false);
    }
  }, [activeIdea, activeIdeaError]);

  // Jump to requested question when coming from Review "Edit"
  useEffect(() => {
    if (editBasicQuestionId) {
      const targetIndex = BASIC_QUESTIONS.findIndex(
        (q) => q.id === editBasicQuestionId || (editBasicQuestionId === 'color_scheme' && q.id === 'visual_style')
      );
      if (targetIndex >= 0) {
        setQuestionPhase('basic');
        setCurrentQuestionIndex(targetIndex);
      }
    } else if (typeof editAiQuestionIndex === 'number' && editAiQuestionIndex >= 0) {
      setQuestionPhase('ai');
      setAiQuestionIndex(editAiQuestionIndex);
    }
  }, [
    editBasicQuestionId,
    editAiQuestionIndex,
    setQuestionPhase,
    setCurrentQuestionIndex,
    setAiQuestionIndex,
  ]);

  // Abort any background Groq call on unmount
  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  const currentBasicQuestion =
    BASIC_QUESTIONS[
      Math.min(Math.max(0, currentQuestionIndex), BASIC_QUESTIONS.length - 1)
    ];
  const currentAiQuestion =
    aiQuestions.length > 0
      ? aiQuestions[Math.min(Math.max(0, aiQuestionIndex), aiQuestions.length - 1)]
      : null;

  const activeQuestion =
    questionPhase === 'ai' ? currentAiQuestion : currentBasicQuestion;

  // Hydrate draft inputs whenever active step changes cleanly
  useEffect(() => {
    if (questionPhase === 'basic' && currentBasicQuestion) {
      const q = currentBasicQuestion;
      const savedVal = answersRef.current[q.id];

      if (q.type === 'multiple-choice') {
        setDraftValue(Array.isArray(savedVal) ? savedVal : []);
        setDraftOther(q.otherKey ? answersRef.current[q.otherKey] || '' : '');
      } else if (q.type === 'single-choice') {
        setDraftValue(typeof savedVal === 'string' ? savedVal : '');
        setDraftOther(q.otherKey ? answersRef.current[q.otherKey] || '' : '');
      } else if (q.type === 'visual-direction') {
        setDraftValue(typeof savedVal === 'string' ? savedVal : '');
        setDraftOther('');
        const savedColor = answersRef.current.color_scheme;
        setDraftColor(
          savedColor?.primary
            ? savedColor
            : { ...DEFAULT_COLOR_SCHEME }
        );
      } else {
        setDraftValue(typeof savedVal === 'string' ? savedVal : '');
        setDraftOther('');
      }
      setValidationError('');
      return;
    }

    if (questionPhase === 'ai' && currentAiQuestion) {
      const q = currentAiQuestion;
      const savedEntry = aiAnswersRef.current[q.id];
      if (savedEntry) {
        if (q.type === 'multiple_choice') {
          setDraftValue(Array.isArray(savedEntry.selected) ? savedEntry.selected : []);
        } else {
          setDraftValue(
            typeof savedEntry.selected === 'string'
              ? savedEntry.selected
              : Array.isArray(savedEntry.selected)
                ? savedEntry.selected[0] || ''
                : ''
          );
        }
        setDraftOther(savedEntry.otherText || '');
      } else {
        setDraftValue(q.type === 'multiple_choice' ? [] : '');
        setDraftOther('');
      }
      setValidationError('');
    }
  }, [questionPhase, currentQuestionIndex, aiQuestionIndex, currentBasicQuestion, currentAiQuestion]);

  const runGroqQuestionGeneration = useCallback(
    async (nextAnswers, nextSig) => {
      if (aiRequestInFlightRef.current) return;

      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;
      aiRequestInFlightRef.current = true;

      setGeneratingAi(true);
      setAiError('');
      setValidationError('');

      try {
        const generated = await generateDynamicQuestions({
          sessionId,
          projectIdea: activeIdea,
          answers: nextAnswers,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        setAiQuestions(generated);
        setAiAnswers({});
        setAiQuestionIndex(0);
        setAiContextSignature(nextSig);
        setFinalRequirements(null);
        setGeneratingAi(false);
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setAiError(err?.message || AI_GENERATION_FALLBACK_ERROR);
        setGeneratingAi(false);
      } finally {
        aiRequestInFlightRef.current = false;
      }
    },
    [
      sessionId,
      activeIdea,
      setAiQuestions,
      setAiAnswers,
      setAiQuestionIndex,
      setAiContextSignature,
      setFinalRequirements,
    ]
  );

  // If user arrives directly on /questions in 'ai' phase without cached questions, fetch once
  useEffect(() => {
    if (
      questionPhase === 'ai' &&
      !generatingAi &&
      !aiError &&
      aiQuestions.length === 0 &&
      activeIdea &&
      !activeIdeaError &&
      sessionId &&
      !needsSessionInit
    ) {
      const sig = buildAiContextSignature(activeIdea, answersRef.current);
      runGroqQuestionGeneration(answersRef.current, sig);
    }
  }, [
    questionPhase,
    generatingAi,
    aiError,
    aiQuestions.length,
    activeIdea,
    activeIdeaError,
    sessionId,
    needsSessionInit,
    runGroqQuestionGeneration,
  ]);

  const buildNextBasicAnswers = () => {
    const q = currentBasicQuestion;
    const extras = {};
    if (q.otherKey) {
      extras[q.otherKey] = hasSelectedOther(q.type, draftValue)
        ? draftOther.trim()
        : '';
    }
    if (q.type === 'visual-direction') {
      extras.color_scheme = draftColor;
    }
    saveAnswer(q.id, draftValue, extras);
    return {
      ...answersRef.current,
      [q.id]: draftValue,
      ...extras,
    };
  };

  const persistCurrentAiDraft = (skipped = false) => {
    if (!currentAiQuestion) return;
    const q = currentAiQuestion;
    const selected = skipped
      ? q.type === 'multiple_choice'
        ? []
        : ''
      : draftValue;
    const otherText =
      !skipped && hasSelectedOther(q.type, draftValue) ? draftOther.trim() : '';

    saveAiAnswer(q.id, {
      questionId: q.id,
      question: q.question,
      type: q.type,
      selected,
      otherText,
      skipped,
    });
  };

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
      setSessionError('');
      setSessionLoading(true);
      const session = await submitProjectIdea(trimmed);
      handledNewProjectTokenRef.current = incomingNavigationToken;
      initializeSession({
        sessionId: session.sessionId,
        projectIdea: session.projectIdea,
      });
      setCurrentQuestionIndex(0);
      setQuestionPhase('basic');
      setSessionLoading(false);
      navigate(location.pathname, {
        replace: true,
        state: { projectIdea: session.projectIdea },
      });
    } catch (err) {
      setInlineIdeaError(err?.message || 'Unable to start project.');
      setSessionLoading(false);
    }
  };

  const handlePrevious = () => {
    setValidationError('');
    if (questionPhase === 'basic') {
      buildNextBasicAnswers();
      if (currentQuestionIndex > 0) {
        setCurrentQuestionIndex(currentQuestionIndex - 1);
      }
      return;
    }

    if (questionPhase === 'ai') {
      if (currentAiQuestion) {
        const hasVal =
          Array.isArray(draftValue) ? draftValue.length > 0 : Boolean(draftValue);
        if (hasVal || draftOther.trim()) {
          persistCurrentAiDraft(false);
        }
      }
      if (aiQuestionIndex > 0) {
        setAiQuestionIndex(aiQuestionIndex - 1);
      } else {
        setAiError('');
        setQuestionPhase('basic');
        setCurrentQuestionIndex(BASIC_QUESTIONS.length - 1);
      }
    }
  };

  const handleSkipAiQuestion = () => {
    if (!currentAiQuestion || currentAiQuestion.required) return;
    setValidationError('');
    persistCurrentAiDraft(true);
    if (aiQuestionIndex < aiQuestions.length - 1) {
      setAiQuestionIndex(aiQuestionIndex + 1);
    } else {
      navigate('/review');
    }
  };

  const handleNext = (e) => {
    e.preventDefault();

    if (questionPhase === 'basic') {
      const err = validateStepAnswer(
        currentBasicQuestion,
        draftValue,
        draftOther,
        draftColor
      );
      if (err) {
        setValidationError(err);
        return;
      }

      const updatedAnswers = buildNextBasicAnswers();

      if (currentQuestionIndex < BASIC_QUESTIONS.length - 1) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
        return;
      }

      // Finished Q4: move to Part B (Groq follow-up questions) without duplicate requests
      const nextSig = buildAiContextSignature(activeIdea, updatedAnswers);
      setQuestionPhase('ai');

      if (aiQuestions.length >= 3 && aiContextSignature === nextSig) {
        setAiError('');
        setAiQuestionIndex(0);
      } else {
        runGroqQuestionGeneration(updatedAnswers, nextSig);
      }
      return;
    }

    if (questionPhase === 'ai' && currentAiQuestion) {
      const isOptionalAndBlank =
        !currentAiQuestion.required &&
        (Array.isArray(draftValue) ? draftValue.length === 0 : !draftValue) &&
        !draftOther.trim();

      if (isOptionalAndBlank) {
        handleSkipAiQuestion();
        return;
      }

      const err = validateStepAnswer(
        currentAiQuestion,
        draftValue,
        draftOther,
        null
      );
      if (err) {
        setValidationError(err);
        return;
      }

      persistCurrentAiDraft(false);
      if (aiQuestionIndex < aiQuestions.length - 1) {
        setAiQuestionIndex(aiQuestionIndex + 1);
      } else {
        navigate('/review');
      }
    }
  };

  const handleSaveAndReturnToReview = () => {
    if (questionPhase === 'basic') {
      const err = validateStepAnswer(
        currentBasicQuestion,
        draftValue,
        draftOther,
        draftColor
      );
      if (err) {
        setValidationError(err);
        return;
      }
      const updatedAnswers = buildNextBasicAnswers();
      const nextSig = buildAiContextSignature(activeIdea, updatedAnswers);

      // If Q1-Q4 changed, regenerate tailored Part B questions cleanly before Review
      if (aiQuestions.length >= 3 && aiContextSignature !== nextSig) {
        setQuestionPhase('ai');
        runGroqQuestionGeneration(updatedAnswers, nextSig);
        return;
      }
      navigate('/review');
      return;
    }

    if (questionPhase === 'ai' && currentAiQuestion) {
      const err = validateStepAnswer(
        currentAiQuestion,
        draftValue,
        draftOther,
        null
      );
      if (err) {
        setValidationError(err);
        return;
      }
      const isBlank =
        (Array.isArray(draftValue) ? draftValue.length === 0 : !draftValue) &&
        !draftOther.trim();
      persistCurrentAiDraft(isBlank);
      navigate('/review');
    }
  };

  const handleRetryAi = () => {
    if (generatingAi) return;
    const sig = buildAiContextSignature(activeIdea, answersRef.current);
    runGroqQuestionGeneration(answersRef.current, sig);
  };

  const canContinue = (() => {
    if (!activeQuestion) return false;
    if (questionPhase === 'basic') {
      return !validateStepAnswer(
        currentBasicQuestion,
        draftValue,
        draftOther,
        draftColor
      );
    }
    if (questionPhase === 'ai') {
      const pickedOther = hasSelectedOther(currentAiQuestion.type, draftValue);
      if (pickedOther && !draftOther.trim()) return false;
      if (currentAiQuestion.required) {
        return !validateStepAnswer(currentAiQuestion, draftValue, draftOther, null);
      }
      // For optional AI questions, require either a choice or let user use Skip / Next cleanly
      return true;
    }
    return false;
  })();

  const isVisualDirectionStep =
    questionPhase === 'basic' && currentBasicQuestion?.type === 'visual-direction';
  const showIdeaEntry = !activeIdea || Boolean(activeIdeaError);

  const previewCategory =
    answers.website_category === 'Other' && answers.website_category_other
      ? answers.website_category_other
      : answers.website_category || '';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <WorkflowHeader currentStep="questions" />

      <main
        className={`mx-auto w-full flex-1 px-4 py-10 sm:px-6 sm:py-14 ${
          isVisualDirectionStep ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {showIdeaEntry && !sessionLoading ? (
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_4px_rgba(16,24,40,0.03)] sm:p-8">
            <h1 className="text-xl font-semibold text-[#1C1E21] sm:text-2xl">
              {activeIdeaError
                ? 'Tell us a bit more about your idea'
                : 'Start with your website idea'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
              {activeIdeaError
                ? 'Your project description needs a few more details before we can start the questionnaire.'
                : 'Describe what you want to build below to begin your personalized project brief.'}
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
                placeholder="I want to build an online store for custom sneakers..."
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
            {/* Persistent Project Idea Bar */}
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

            {sessionError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center"
              >
                <AlertCircle className="mx-auto h-8 w-8 text-[#C92A2A]" />
                <h2 className="mt-3 text-lg font-semibold text-[#1C1E21]">
                  Unable to start your session
                </h2>
                <p className="mt-1 text-sm text-[#555B64]">{sessionError}</p>
                <Link
                  to="/"
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#3B5BDB] px-4 py-2 text-sm font-medium text-white"
                >
                  Return Home
                </Link>
              </div>
            ) : sessionLoading ? (
              <div className="rounded-xl border border-[#E6E8EC] bg-white p-8 shadow-[0_1px_4px_rgba(16,24,40,0.03)]">
                <div className="flex items-center gap-3 text-sm font-medium text-[#555B64]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
                  Preparing your workspace...
                </div>
              </div>
            ) : questionPhase === 'ai' && generatingAi ? (
              <>
                <ProgressBar
                  stage="ai"
                  current={0}
                  total={3}
                  section="Understanding Your Project"
                />
                <div
                  aria-busy="true"
                  className="rounded-xl border border-[#E6E8EC] bg-white p-8 shadow-[0_1px_4px_rgba(16,24,40,0.03)]"
                >
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#3B5BDB]">
                      <Sparkles className="h-4 w-4 animate-pulse" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-[#1C1E21]">
                        Preparing tailored questions for{' '}
                        {answers.project_name || 'your project'}...
                      </h2>
                      <p className="mt-1 text-sm text-[#555B64]">
                        Analyzing your project details to generate 3&ndash;4 quick multiple-choice
                        questions specific to what you are building.
                      </p>
                      <div className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[#3B5BDB]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Generating questions with Groq AI
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : questionPhase === 'ai' && aiError ? (
              <>
                <ProgressBar
                  stage="ai"
                  current={0}
                  total={3}
                  section="Understanding Your Project"
                />
                <div
                  role="alert"
                  className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center shadow-[0_1px_4px_rgba(16,24,40,0.03)]"
                >
                  <AlertCircle
                    className="mx-auto h-8 w-8 text-[#C92A2A]"
                    aria-hidden="true"
                  />
                  <h2 className="mt-3 text-lg font-semibold text-[#1C1E21]">
                    {AI_GENERATION_FALLBACK_ERROR}
                  </h2>
                  {aiError !== AI_GENERATION_FALLBACK_ERROR && (
                    <p className="mx-auto mt-1.5 max-w-md text-sm text-[#555B64]">
                      {aiError}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[#6E747E]">
                    Your answers from Step 1 are safely preserved.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAiError('');
                        setQuestionPhase('basic');
                        setCurrentQuestionIndex(BASIC_QUESTIONS.length - 1);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-sm font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      Back to Basic Details
                    </button>
                    <button
                      type="button"
                      onClick={handleRetryAi}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#3B5BDB] px-4 py-2 text-sm font-medium text-white hover:bg-[#324EC2]"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Retry
                    </button>
                  </div>
                </div>
              </>
            ) : activeQuestion ? (
              <form onSubmit={handleNext} noValidate>
                <ProgressBar
                  stage={questionPhase}
                  current={
                    questionPhase === 'ai' ? aiQuestionIndex : currentQuestionIndex
                  }
                  total={
                    questionPhase === 'ai'
                      ? aiQuestions.length
                      : BASIC_QUESTIONS.length
                  }
                  section={
                    questionPhase === 'ai'
                      ? 'Understanding Your Project'
                      : 'Basic Details'
                  }
                  isOptional={questionPhase === 'ai' && !activeQuestion.required}
                />

                <QuestionCard
                  question={activeQuestion}
                  value={draftValue}
                  onChange={(nextVal) => {
                    setDraftValue(nextVal);
                    if (validationError) setValidationError('');
                  }}
                  otherValue={draftOther}
                  onOtherChange={(nextOther) => {
                    setDraftOther(nextOther);
                    if (validationError) setValidationError('');
                  }}
                  colorValue={draftColor}
                  onColorChange={(nextColor) => {
                    setDraftColor(nextColor);
                    if (validationError) setValidationError('');
                  }}
                  error={validationError}
                  projectName={answers.project_name || ''}
                  websiteCategory={previewCategory}
                />

                {/* Navigation Controls */}
                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    {questionPhase === 'ai' || currentQuestionIndex > 0 ? (
                      <button
                        type="button"
                        onClick={handlePrevious}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1E21] transition-colors hover:border-[#C5CAD3] hover:bg-[#FAFAF8] sm:w-auto"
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
                        className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#3B5BDB]/30 bg-[#EEF2FF] px-4 py-2.5 text-sm font-medium text-[#3B5BDB] transition-colors hover:bg-[#E0E7FF]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Save &amp; Back to Review
                      </button>
                    )}

                    {questionPhase === 'ai' && !activeQuestion.required && (
                      <button
                        type="button"
                        onClick={handleSkipAiQuestion}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#555B64] transition-colors hover:bg-[#FAFAF8] hover:text-[#1C1E21]"
                      >
                        Skip
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    <motion.button
                      type="submit"
                      disabled={!canContinue}
                      whileHover={canContinue ? { y: -1 } : undefined}
                      whileTap={canContinue ? { scale: 0.98 } : undefined}
                      transition={{ duration: 0.15 }}
                      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {questionPhase === 'basic' &&
                      currentQuestionIndex === BASIC_QUESTIONS.length - 1 ? (
                        <>
                          Continue to Tailored Questions
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      ) : questionPhase === 'ai' &&
                        aiQuestionIndex === aiQuestions.length - 1 ? (
                        <>
                          Review Requirements
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Continue
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </motion.button>
                  </div>
                </div>
              </form>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

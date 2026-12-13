import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  Loader2,
  Palette,
  Sparkles,
} from 'lucide-react';
import WorkflowHeader from '../components/common/WorkflowHeader';
import ProgressBar from '../components/questionnaire/ProgressBar';
import { useProject } from '../context/ProjectContext';
import { getRequirementSummary, validateProjectIdea } from '../services/api';

export default function Review() {
  const navigate = useNavigate();
  const {
    sessionId,
    projectIdea,
    answers,
    aiQuestions,
    aiAnswers,
    setFinalRequirements,
    updateProjectIdea,
  } = useProject();

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingIdea, setEditingIdea] = useState(false);
  const [ideaDraft, setIdeaDraft] = useState(projectIdea || '');
  const [ideaError, setIdeaError] = useState('');

  useEffect(() => {
    setIdeaDraft(projectIdea || '');
  }, [projectIdea]);

  useEffect(() => {
    if (!projectIdea && Object.keys(answers).length === 0) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function loadSummary() {
      try {
        setLoading(true);
        setError('');
        const data = await getRequirementSummary({
          sessionId,
          projectIdea,
          answers,
          aiQuestions,
          aiAnswers,
          signal: controller.signal,
        });
        if (active && !controller.signal.aborted) {
          setSummary(data);
          if (data.structuredRequirements) {
            setFinalRequirements(data.structuredRequirements);
          }
          setLoading(false);
        }
      } catch (err) {
        if (active && err?.name !== 'AbortError' && !controller.signal.aborted) {
          setError(err.message || 'Failed to prepare requirement summary.');
          setLoading(false);
        }
      }
    }

    loadSummary();
    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionId, projectIdea, answers, aiQuestions, aiAnswers, setFinalRequirements]);

  const handleSaveIdea = () => {
    const trimmed = ideaDraft.trim();
    const validationMessage = validateProjectIdea(trimmed);
    if (validationMessage) {
      setIdeaError(validationMessage);
      return;
    }
    updateProjectIdea(trimmed);
    setIdeaError('');
    setEditingIdea(false);
  };

  const handleEditBasic = (questionId) => {
    navigate('/questions', {
      state: { editBasicQuestionId: questionId, returnToReview: true },
    });
  };

  const handleEditAi = (aiIdx) => {
    navigate('/questions', {
      state: { editAiQuestionIndex: aiIdx, returnToReview: true },
    });
  };

  const isEmpty = !projectIdea && Object.keys(answers).length === 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <WorkflowHeader currentStep="review" />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <ProgressBar stage="review" />

        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#3B5BDB]">
            Requirement Review
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
            Review your structured project brief
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
            Verify your project overview, design direction, and discovery answers before
            generating homepage design templates.
          </p>
        </div>

        {isEmpty && !loading ? (
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
            <h2 className="text-lg font-semibold text-[#1C1E21]">
              No requirements collected yet
            </h2>
            <p className="mt-2 text-sm text-[#555B64]">
              Start by describing your project idea and completing the short guided discovery.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                to="/"
                className="rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#324EC2]"
              >
                Start at Home
              </Link>
            </div>
          </div>
        ) : loading ? (
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-8">
            <div className="flex items-center gap-3 text-sm text-[#555B64]">
              <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
              Compiling your structured project brief...
            </div>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#C92A2A]" />
            <p className="mt-3 text-sm text-[#555B64]">{error}</p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="space-y-6"
          >
            {/* Original Project Description */}
            <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#6E747E]">
                  Original Project Description
                </h2>
                {!editingIdea && (
                  <button
                    type="button"
                    onClick={() => setEditingIdea(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-3 py-1.5 text-xs font-medium text-[#1C1E21] transition-colors hover:border-[#C5CAD3]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Idea
                  </button>
                )}
              </div>

              {editingIdea ? (
                <div className="mt-3 space-y-3">
                  <textarea
                    rows={3}
                    value={ideaDraft}
                    onChange={(e) => {
                      setIdeaDraft(e.target.value);
                      if (ideaError) setIdeaError('');
                    }}
                    className="w-full resize-none rounded-lg border border-[#D9DCE2] p-3 text-sm leading-relaxed text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none"
                  />
                  {ideaError && (
                    <p role="alert" className="text-xs font-medium text-[#C92A2A]">
                      {ideaError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIdeaDraft(projectIdea);
                        setIdeaError('');
                        setEditingIdea(false);
                      }}
                      className="cursor-pointer rounded-md border border-[#D9DCE2] px-3 py-1.5 text-xs font-medium text-[#555B64]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveIdea}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#3B5BDB] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-base leading-relaxed text-[#1C1E21]">
                  {summary?.originalIdea}
                </p>
              )}
            </section>

            {/* Project Overview (Name & Category) */}
            <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
              <h2 className="border-b border-[#F0F1F4] pb-3 text-base font-semibold text-[#1C1E21]">
                Project Overview
              </h2>
              <dl className="divide-y divide-[#F0F1F4]">
                <div className="flex items-start justify-between gap-3 py-3.5">
                  <div>
                    <dt className="text-xs font-medium text-[#6E747E]">Project Name</dt>
                    <dd className="mt-1 text-sm font-medium text-[#1C1E21]">
                      {summary?.projectName || 'Not provided'}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditBasic('project_name')}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#3B5BDB] hover:bg-[#F1F4FD]"
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                </div>
                <div className="flex items-start justify-between gap-3 pt-3.5">
                  <div>
                    <dt className="text-xs font-medium text-[#6E747E]">
                      Website Category
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-[#1C1E21]">
                      {summary?.categoryDisplay || 'Not provided'}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditBasic('website_category')}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#3B5BDB] hover:bg-[#F1F4FD]"
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                </div>
              </dl>
            </section>

            {/* Design Preferences & Requested Sections */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1E21]">
                    <Palette className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
                    Design Preferences
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleEditBasic('visual_style')}
                    className="cursor-pointer text-xs font-medium text-[#3B5BDB] hover:underline"
                  >
                    Edit
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <p className="text-xs font-medium text-[#6E747E]">Visual Direction</p>
                    <p className="mt-0.5 text-sm font-medium text-[#1C1E21]">
                      {summary?.styleDisplay || 'Not provided'}
                    </p>
                  </div>

                  {summary?.colorScheme?.primary && (
                    <div className="space-y-2 border-t border-[#F0F1F4] pt-3">
                      <div className="flex items-center justify-between text-xs font-medium text-[#555B64]">
                        <span>{summary.colorScheme.name || 'Custom Palette'}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex items-center gap-2.5 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-2.5">
                          <span
                            className="h-7 w-7 shrink-0 rounded-md border border-black/10"
                            style={{ backgroundColor: summary.colorScheme.primary }}
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-[#1C1E21]">Primary</p>
                            <p className="truncate font-mono text-[11px] text-[#6E747E]">
                              {summary.colorScheme.primary}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-2.5">
                          <span
                            className="h-7 w-7 shrink-0 rounded-md border border-black/10"
                            style={{ backgroundColor: summary.colorScheme.secondary }}
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-[#1C1E21]">Secondary</p>
                            <p className="truncate font-mono text-[11px] text-[#6E747E]">
                              {summary.colorScheme.secondary}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1E21]">
                    <Sparkles className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
                    Requested Homepage Sections
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleEditBasic('core_features')}
                    className="cursor-pointer text-xs font-medium text-[#3B5BDB] hover:underline"
                  >
                    Edit
                  </button>
                </div>

                {summary?.features?.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {summary.features.map((feat) => (
                      <span
                        key={feat}
                        className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2.5 py-1 text-xs font-medium text-[#1C1E21]"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-[#6E747E]">No sections selected.</p>
                )}
              </section>
            </div>

            {/* AI Discovery Answers */}
            <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
              <div className="flex items-center justify-between border-b border-[#F0F1F4] pb-3">
                <h2 className="text-base font-semibold text-[#1C1E21]">
                  Tailored Discovery Answers
                </h2>
                <span className="text-xs text-[#6E747E]">
                  Generated from your project context
                </span>
              </div>

              {summary?.discoveryItems?.length > 0 ? (
                <dl className="divide-y divide-[#F0F1F4]">
                  {summary.discoveryItems.map((item, idx) => (
                    <div
                      key={item.question_id || item.questionId || idx}
                      className="flex flex-col justify-between gap-3 py-4 first:pt-4 last:pb-0 sm:flex-row sm:items-start"
                    >
                      <div className="min-w-0 flex-1">
                        <dt className="text-xs font-medium text-[#6E747E]">
                          {item.question}
                        </dt>
                        <dd className="mt-1 text-sm font-medium text-[#1C1E21]">
                          {item.skipped ? (
                            <span className="italic text-[#8B929C]">Skipped</span>
                          ) : (
                            item.display_answer
                          )}
                        </dd>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleEditAi(idx)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-start rounded-md px-2.5 py-1 text-xs font-medium text-[#3B5BDB] transition-colors hover:bg-[#F1F4FD]"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-4 text-sm text-[#6E747E]">
                  No tailored follow-up answers recorded yet.
                </p>
              )}
            </section>

            {/* Footer Actions */}
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <Link
                to="/questions"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Questions
              </Link>

              <motion.button
                type="button"
                onClick={() => navigate('/templates')}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.15 }}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-6 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2]"
              >
                Generate Design References
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </motion.button>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}

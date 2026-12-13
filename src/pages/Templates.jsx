import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import WorkflowHeader from '../components/common/WorkflowHeader';
import TemplateCard from '../components/templates/TemplateCard';
import TemplatePreviewModal from '../components/templates/TemplatePreviewModal';
import { useProject } from '../context/ProjectContext';
import {
  buildTemplateBriefSignature,
  getTemplateGenerationJob,
  retryTemplateSlot,
  selectTemplate,
  startTemplateGenerationJob,
  subscribeToTemplateJob,
} from '../services/api';

const PIPELINE_STAGES = [
  { id: 'preparing', label: '1. Prepare Brief' },
  { id: 'initializing', label: '2. Plan Directions' },
  { id: 'generating', label: '3. Generate Layouts' },
  { id: 'processing', label: '4. Process Previews' },
  { id: 'finalizing', label: '5. Finalize' },
];

const DEFAULT_SLOTS = [1, 2, 3, 4, 5].map((id) => ({
  id,
  name: `Design Concept ${id}`,
  style: 'Preparing direction...',
  description: '',
  status: 'queued',
}));

function getStageStepIndex(stage) {
  switch (stage) {
    case 'preparing':
      return 0;
    case 'initializing':
      return 1;
    case 'generating':
      return 2;
    case 'processing':
      return 3;
    case 'finalizing':
      return 4;
    case 'completed':
      return 5;
    default:
      return 2;
  }
}

export default function Templates() {
  const navigate = useNavigate();
  const {
    sessionId,
    projectIdea,
    answers,
    aiQuestions,
    aiAnswers,
    selectedTemplates,
    generatedTemplates,
    templateJobId,
    templateBriefSignature,
    generationMetadata,
    setGeneratedTemplates,
    setTemplateJobId,
    setTemplateBriefSignature,
    setGenerationMetadata,
    toggleTemplateSelection,
  } = useProject();

  const currentBriefSignature = useMemo(
    () =>
      buildTemplateBriefSignature({
        projectIdea,
        answers,
        aiQuestions,
        aiAnswers,
      }),
    [projectIdea, answers, aiQuestions, aiAnswers]
  );

  const [jobState, setJobState] = useState(() => {
    if (
      generatedTemplates.length === 5 &&
      templateBriefSignature === currentBriefSignature
    ) {
      return {
        job_id: templateJobId,
        status: 'completed',
        stage: 'completed',
        stage_label: 'All templates ready',
        progress_percent: 100,
        completed_count: 5,
        failed_count: 0,
        total_count: 5,
        metrics: generationMetadata?.metrics || {},
        slots: generatedTemplates.map((t) => ({ ...t, status: 'completed' })),
      };
    }
    return null;
  });

  const [fatalError, setFatalError] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [previewTemplate, setPreviewTemplate] = useState(null);
  const [selectingId, setSelectingId] = useState(null);
  const [retryingSlotId, setRetryingSlotId] = useState(null);

  const streamCleanupRef = useRef(null);
  const jobRequestInFlightRef = useRef(false);

  const applyJobSnapshot = useCallback(
    (snapshot) => {
      if (!snapshot) return;
      setJobState(snapshot);
      if (snapshot.job_id) {
        setTemplateJobId(snapshot.job_id);
      }
      if (snapshot.generation_metadata) {
        setGenerationMetadata(snapshot.generation_metadata);
      }
      if (Array.isArray(snapshot.templates) && snapshot.templates.length > 0) {
        setGeneratedTemplates(snapshot.templates);
      }
    },
    [setTemplateJobId, setGenerationMetadata, setGeneratedTemplates]
  );

  const attachStream = useCallback(
    (jobId) => {
      streamCleanupRef.current?.();
      streamCleanupRef.current = subscribeToTemplateJob(jobId, {
        onUpdate: (snapshot) => {
          applyJobSnapshot(snapshot);
        },
        onFatalError: (err) => {
          setFatalError(err?.message || 'Lost connection while generating templates.');
        },
      });
    },
    [applyJobSnapshot]
  );

  const launchFreshGeneration = useCallback(
    async (forceRestart = false) => {
      if (!projectIdea || jobRequestInFlightRef.current) return;
      jobRequestInFlightRef.current = true;
      setFatalError('');
      setSelectionError('');
      streamCleanupRef.current?.();

      try {
        const snapshot = await startTemplateGenerationJob({
          sessionId,
          projectIdea,
          answers,
          aiQuestions,
          aiAnswers,
          forceRestart,
        });
        setTemplateBriefSignature(currentBriefSignature);
        applyJobSnapshot(snapshot);

        if (
          snapshot.status !== 'completed' &&
          snapshot.status !== 'partial' &&
          snapshot.status !== 'failed'
        ) {
          attachStream(snapshot.job_id);
        }
      } catch (err) {
        setFatalError(err?.message || 'Unable to start template generation.');
      } finally {
        jobRequestInFlightRef.current = false;
      }
    },
    [
      projectIdea,
      sessionId,
      answers,
      aiQuestions,
      aiAnswers,
      currentBriefSignature,
      setTemplateBriefSignature,
      applyJobSnapshot,
      attachStream,
    ]
  );

  useEffect(() => {
    let cancelled = false;

    if (!projectIdea) {
      setFatalError(
        'Project description is missing. Please complete the questionnaire.'
      );
      return undefined;
    }

    // Reuse completed templates if the user already finished generating for this exact brief
    if (
      generatedTemplates.length === 5 &&
      generatedTemplates.every((t) => Boolean(t?.html)) &&
      templateBriefSignature === currentBriefSignature
    ) {
      return undefined;
    }

    async function resumeOrStart() {
      // If a job ID was stored for this exact brief (e.g., user refreshed the page), resume it cleanly
      if (templateJobId && templateBriefSignature === currentBriefSignature) {
        try {
          const existingJob = await getTemplateGenerationJob(templateJobId);
          if (cancelled) return;
          applyJobSnapshot(existingJob);
          if (
            existingJob.status !== 'completed' &&
            existingJob.status !== 'partial' &&
            existingJob.status !== 'failed'
          ) {
            attachStream(existingJob.job_id);
          }
          return;
        } catch {
          // Job expired on backend (e.g. restart); start cleanly below
        }
      }

      if (!cancelled) {
        await launchFreshGeneration(false);
      }
    }

    resumeOrStart();

    return () => {
      cancelled = true;
      streamCleanupRef.current?.();
      streamCleanupRef.current = null;
    };
    // Intentionally triggers per session / brief signature without re-firing on slot updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, currentBriefSignature]);

  const handleRetrySlot = async (slotId) => {
    if (!jobState?.job_id || retryingSlotId) return;
    setRetryingSlotId(slotId);
    setFatalError('');
    try {
      const updatedJob = await retryTemplateSlot(jobState.job_id, slotId);
      applyJobSnapshot(updatedJob);
      attachStream(updatedJob.job_id);
    } catch (err) {
      setFatalError(err?.message || 'Unable to retry template generation.');
    } finally {
      setRetryingSlotId(null);
    }
  };

  const handleSelectTemplate = async (template) => {
    if (!template?.html) return;
    setSelectingId(template.id);
    setSelectionError('');
    try {
      const currentlySelected = selectedTemplates.some((t) => t.id === template.id);
      const nextIds = currentlySelected
        ? selectedTemplates.filter((t) => t.id !== template.id).map((t) => t.id)
        : [...selectedTemplates.map((t) => t.id), template.id];

      await selectTemplate({
        sessionId,
        templateIds: nextIds,
      });
      toggleTemplateSelection(template);
    } catch (err) {
      setSelectionError(err.message || 'Could not update template selection.');
    } finally {
      setSelectingId(null);
    }
  };

  const handleContinue = () => {
    if (selectedTemplates.length === 0) {
      setSelectionError(
        'Please select at least one completed homepage template before continuing.'
      );
      return;
    }
    navigate('/confirmation');
  };

  const preferredCategory = answers.website_category;
  const slots = jobState?.slots?.length ? jobState.slots : DEFAULT_SLOTS;
  const progressPercent = jobState?.progress_percent ?? 5;
  const completedCount = jobState?.completed_count ?? 0;
  const totalCount = jobState?.total_count ?? 5;
  const currentStage = jobState?.stage || 'preparing';
  const stageLabel = jobState?.stage_label || 'Preparing project requirements';
  const isRunning =
    !jobState ||
    jobState.status === 'running' ||
    (jobState.status !== 'completed' &&
      jobState.status !== 'partial' &&
      jobState.status !== 'failed');
  const activeStageStep = getStageStepIndex(currentStage);
  const totalSeconds =
    typeof jobState?.metrics?.total_ms === 'number'
      ? (jobState.metrics.total_ms / 1000).toFixed(1)
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <WorkflowHeader currentStep="templates" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E6E8EC] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#3B5BDB]">
              Design References
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
              Choose your homepage design directions
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#555B64]">
              Preview AI-generated homepage designs tailored to your project as each
              template completes, then select one or more for your brief.
            </p>
          </div>

          {projectIdea && (
            <div className="rounded-lg border border-[#E6E8EC] bg-white px-3.5 py-2 text-xs text-[#555B64] sm:max-w-xs">
              <span className="font-medium text-[#1C1E21]">Project:</span>{' '}
              <span className="line-clamp-1">{answers.project_name || projectIdea}</span>
            </div>
          )}
        </div>

        {/* Fatal / Startup Error when no templates exist */}
        {fatalError && completedCount === 0 && !isRunning ? (
          <div className="mt-10 rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#C92A2A]" />
            <h2 className="mt-3 text-lg font-semibold text-[#1C1E21]">
              Unable to generate templates
            </h2>
            <p className="mt-1 text-sm text-[#555B64]">{fatalError}</p>
            <button
              type="button"
              onClick={() => launchFreshGeneration(true)}
              className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#3B5BDB] px-4 py-2 text-sm font-medium text-white hover:bg-[#324EC2]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry Generation
            </button>
          </div>
        ) : (
          <>
            {/* Live Generation Progress Panel */}
            <section
              aria-live="polite"
              className="mt-6 rounded-xl border border-[#E6E8EC] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.03)]"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  {jobState?.status === 'completed' ? (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDF5F2] text-[#2F6F5E]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                  ) : jobState?.status === 'partial' || jobState?.status === 'failed' ? (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF5F5] text-[#C92A2A]">
                      <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#3B5BDB]">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    </span>
                  )}

                  <div>
                    <p className="text-sm font-semibold text-[#1C1E21]">
                      {stageLabel}
                    </p>
                    <p className="text-xs text-[#6E747E]">
                      {completedCount} of {totalCount} templates completed
                      {totalSeconds ? ` · Completed in ${totalSeconds}s` : ''}
                      {completedCount > 0 && isRunning
                        ? ' — You can preview and select completed designs right now'
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-[#3B5BDB]">
                    {progressPercent}%
                  </span>
                  {(jobState?.status === 'partial' || jobState?.status === 'failed') && (
                    <button
                      type="button"
                      onClick={() => launchFreshGeneration(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Regenerate All
                    </button>
                  )}
                </div>
              </div>

              {/* Overall Progress Bar (strictly < 100% until all slots succeed) */}
              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#EEF0F4]"
              >
                <motion.div
                  className={`h-full rounded-full ${jobState?.status === 'completed'
                      ? 'bg-[#2F6F5E]'
                      : jobState?.status === 'failed'
                        ? 'bg-[#C92A2A]'
                        : 'bg-[#3B5BDB]'
                    }`}
                  initial={false}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                />
              </div>

              {/* Honest Backend Stage Stepper */}
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {PIPELINE_STAGES.map((stage, idx) => {
                  const done = idx < activeStageStep || jobState?.status === 'completed';
                  const active = idx === activeStageStep && isRunning;
                  return (
                    <div
                      key={stage.id}
                      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${done
                          ? 'border-[#CFE3DC] bg-[#EDF5F2]/70 text-[#2F6F5E]'
                          : active
                            ? 'border-[#3B5BDB]/35 bg-[#EEF2FF]/70 text-[#3B5BDB]'
                            : 'border-[#E6E8EC] bg-[#FAFAF8] text-[#8B929C]'
                        }`}
                    >
                      {done ? (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : active ? (
                        <Loader2
                          className="h-3 w-3 shrink-0 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
                      )}
                      <span className="truncate">{stage.label}</span>
                    </div>
                  );
                })}
              </div>

              {jobState?.error && jobState?.status === 'partial' && (
                <p className="mt-3 text-xs font-medium text-[#9A6700]">
                  {jobState.error}
                </p>
              )}
              {fatalError && completedCount > 0 && (
                <p className="mt-3 text-xs font-medium text-[#C92A2A]">
                  {fatalError}
                </p>
              )}
            </section>

            {/* 5 Progressive Template Slots */}
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {slots.map((slot) => (
                <TemplateCard
                  key={slot.id}
                  template={slot}
                  isSelected={selectedTemplates.some((item) => item.id === slot.id)}
                  isRecommended={
                    Boolean(preferredCategory) && slot.category === preferredCategory
                  }
                  onPreview={setPreviewTemplate}
                  onSelect={handleSelectTemplate}
                  onRetry={handleRetrySlot}
                  retrying={retryingSlotId === slot.id}
                />
              ))}
            </div>

            {selectionError && (
              <p role="alert" className="mt-5 text-sm font-medium text-[#C92A2A]">
                {selectionError}
              </p>
            )}

            {/* Selection Status & Navigation Bar */}
            <div className="mt-10 flex flex-col gap-4 rounded-xl border border-[#E6E8EC] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {selectedTemplates.length > 0 ? (
                  <>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#EEF2FF] text-[#3B5BDB]">
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#1C1E21]">
                        {selectedTemplates.length} design
                        {selectedTemplates.length > 1 ? 's' : ''} selected
                      </p>
                      <p className="text-xs text-[#6E747E]">
                        {selectedTemplates.map((t) => t.name).join(', ')}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#555B64]">
                    Select one or more completed designs above to continue to final confirmation.
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
                <Link
                  to="/review"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to Review
                </Link>

                <motion.button
                  type="button"
                  onClick={handleContinue}
                  disabled={Boolean(selectingId)}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] disabled:opacity-60"
                >
                  Continue to Confirmation
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </div>
            </div>
          </>
        )}
      </main>

      <TemplatePreviewModal
        template={previewTemplate}
        isSelected={selectedTemplates.some((item) => item.id === previewTemplate?.id)}
        onClose={() => setPreviewTemplate(null)}
        onSelect={handleSelectTemplate}
      />
    </div>
  );
}

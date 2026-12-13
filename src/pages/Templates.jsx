import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import TemplateCard from '../components/templates/TemplateCard';
import TemplatePreviewModal from '../components/templates/TemplatePreviewModal';
import { useProject } from '../context/ProjectContext';
import { generateTemplates, selectTemplate } from '../services/api';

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
    setGeneratedTemplates,
    toggleTemplateSelection,
  } = useProject();

  const [templates, setTemplates] = useState(generatedTemplates || []);
  const [loading, setLoading] = useState(generatedTemplates.length === 0);
  const [error, setError] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [previewTemplate, setPreviewTemplate] = useState(null);
  const [selectingId, setSelectingId] = useState(null);

  const loadTemplates = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await generateTemplates({
        sessionId,
        projectIdea,
        answers,
        aiQuestions,
        aiAnswers,
      });
      const generated = response.templates || [];
      setTemplates(generated);
      setGeneratedTemplates(generated);
    } catch (err) {
      setError(err.message || 'Unable to load homepage templates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!projectIdea) {
      setError('Project description is missing. Please complete the questionnaire.');
      setLoading(false);
      return;
    }

    if (generatedTemplates.length > 0) {
      setTemplates(generatedTemplates);
      setLoading(false);
      return;
    }

    loadTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const handleSelectTemplate = async (template) => {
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
      setSelectionError('Please select at least one homepage template before continuing.');
      return;
    }
    navigate('/confirmation');
  };

  const preferredCategory = answers.website_category;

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
              Preview five AI-generated homepage designs tailored to your project and
              select one or more designs to include in your project brief.
            </p>
          </div>

          {projectIdea && (
            <div className="rounded-lg border border-[#E6E8EC] bg-white px-3.5 py-2 text-xs text-[#555B64] sm:max-w-xs">
              <span className="font-medium text-[#1C1E21]">Project:</span>{' '}
              <span className="line-clamp-1">{answers.project_name || projectIdea}</span>
            </div>
          )}
        </div>

        {loading ? (
          <div className="mt-10 space-y-6">
            <div className="flex items-center gap-2.5 text-sm text-[#555B64]">
              <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
              Preparing homepage design references...
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {[1, 2, 3, 4, 5].map((skeleton) => (
                <div
                  key={skeleton}
                  className="overflow-hidden rounded-xl border border-[#E6E8EC] bg-white p-5"
                >
                  <div className="aspect-[16/10] w-full animate-pulse rounded-lg bg-[#F0F1F4]" />
                  <div className="mt-4 h-5 w-1/3 animate-pulse rounded bg-[#F0F1F4]" />
                  <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-[#F4F5F7]" />
                </div>
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="mt-10 rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#C92A2A]" />
            <h2 className="mt-3 text-lg font-semibold text-[#1C1E21]">
              Failed to load templates
            </h2>
            <p className="mt-1 text-sm text-[#555B64]">{error}</p>
            <button
              type="button"
              onClick={loadTemplates}
              className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-sm font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : templates.length === 0 ? (
          <div className="mt-10 rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
            <p className="text-sm text-[#555B64]">No templates available right now.</p>
          </div>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {templates.map((template) => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  isSelected={selectedTemplates.some((item) => item.id === template.id)}
                  isRecommended={
                    Boolean(preferredCategory) && template.category === preferredCategory
                  }
                  onPreview={setPreviewTemplate}
                  onSelect={handleSelectTemplate}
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
                    Select one or more designs above to continue to final confirmation.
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


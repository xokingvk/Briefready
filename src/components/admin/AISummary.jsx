import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  formatSubmissionDate,
  generateSubmissionSummary,
} from '../../services/adminApi';

export default function AISummary({
  referenceId,
  aiSummary,
  groqConfigured = true,
  onSummaryUpdated,
}) {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [copied, setCopied] = useState(false);

  const hasSummary = Boolean(aiSummary?.available && aiSummary?.summary);

  const handleGenerate = async (regenerate = false) => {
    setError('');
    setConfirmation('');
    setGenerating(true);

    try {
      const result = await generateSubmissionSummary(referenceId, { regenerate });
      if (result?.ai_summary) {
        onSummaryUpdated?.(result.ai_summary);
        setConfirmation(
          result.cached
            ? 'Loaded saved Groq AI summary.'
            : regenerate
              ? 'AI summary regenerated and saved.'
              : 'AI summary generated and saved.'
        );
      }
    } catch (err) {
      setError(err.message || 'Unable to generate Groq AI summary right now.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!aiSummary?.summary) return;
    try {
      await navigator.clipboard.writeText(aiSummary.summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy summary to clipboard.');
    }
  };

  return (
    <section className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.03)]">
      <div className="flex flex-col gap-3 border-b border-[#F0F1F4] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#3B5BDB]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-[#1C1E21]">
                Groq AI Project Summary
              </h2>
              {hasSummary ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] px-2 py-0.5 text-[11px] font-medium text-[#2F6F5E]">
                  Ready
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md border border-[#E2E4E9] bg-[#F4F5F7] px-2 py-0.5 text-[11px] font-medium text-[#6E747E]">
                  Not generated
                </span>
              )}
            </div>
            <p className="text-xs text-[#6E747E]">
              Concise executive brief generated from verified submission data.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSummary && (
            <button
              type="button"
              onClick={handleCopy}
              disabled={generating}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8] disabled:opacity-60"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#2F6F5E]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#555B64]" aria-hidden="true" />
                  Copy Summary
                </>
              )}
            </button>
          )}

          {hasSummary ? (
            <button
              type="button"
              onClick={() => handleGenerate(true)}
              disabled={generating}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1E21] transition-colors hover:border-[#C5CAD3] hover:bg-[#FAFAF8] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#3B5BDB] ${generating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {generating ? 'Regenerating...' : 'Regenerate Summary'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleGenerate(false)}
              disabled={generating}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#3B5BDB] px-4 py-2 text-xs font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Generating Summary...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Generate AI Summary
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="mt-4">
        {generating ? (
          <div className="space-y-2.5 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[#3B5BDB]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Analyzing submission requirements with Groq...
            </div>
            <div className="h-3.5 w-full animate-pulse rounded bg-[#ECEEF2]" />
            <div className="h-3.5 w-11/12 animate-pulse rounded bg-[#ECEEF2]" />
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#ECEEF2]" />
          </div>
        ) : hasSummary ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-4"
          >
            <p className="text-sm leading-relaxed text-[#1C1E21]">
              {aiSummary.summary}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E6E8EC] pt-2.5 text-[11px] text-[#6E747E]">
              {aiSummary.model && (
                <span>
                  Model: <code className="font-mono text-[#1C1E21]">{aiSummary.model}</code>
                </span>
              )}
              {aiSummary.generated_at && (
                <span>
                  Generated: {formatSubmissionDate(aiSummary.generated_at, { includeTime: true })}
                </span>
              )}
            </div>
          </motion.div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#D9DCE2] bg-[#FAFAF8] p-4 text-sm text-[#555B64]">
            {groqConfigured
              ? 'No AI summary has been generated for this submission yet. Click "Generate AI Summary" to create a concise overview from the user’s project brief.'
              : 'Groq AI is currently not configured on the backend. Add GROQ_API_KEY in the backend environment to enable summary generation.'}
          </div>
        )}

        {confirmation && !error && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-lg border border-[#CFE3DC] bg-[#EDF5F2] px-3.5 py-2 text-xs font-medium text-[#2F6F5E]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{confirmation}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-[#C92A2A]/25 bg-[#FFF5F5] px-3.5 py-2.5 text-xs text-[#C92A2A]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </section>
  );
}


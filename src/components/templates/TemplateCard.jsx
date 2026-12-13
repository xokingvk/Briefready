import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
} from 'lucide-react';

function ScaledSrcDocIframe({ html, title }) {
  const containerRef = useRef(null);
  const [scale, setScale] = useState(0.35);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(width / 1280);
      }
    };

    updateScale();
    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative aspect-[16/10] w-full overflow-hidden bg-white"
    >
      <iframe
        title={title}
        srcDoc={html}
        sandbox="allow-scripts"
        loading="lazy"
        style={{
          width: '1280px',
          height: '800px',
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
        className="pointer-events-none absolute top-0 left-0 border-0 bg-white"
      />
    </div>
  );
}

const SLOT_STATUS_META = {
  queued: {
    label: 'Queued',
    badgeClass: 'border-[#E2E4E9] bg-white/95 text-[#6E747E]',
    subtitle: 'Waiting for an available slot...',
  },
  generating: {
    label: 'Generating',
    badgeClass: 'border-[#3B5BDB]/30 bg-[#EEF2FF] text-[#3B5BDB]',
    subtitle: 'Designing layout and writing responsive code...',
  },
  processing_preview: {
    label: 'Processing Preview',
    badgeClass: 'border-[#3B5BDB]/30 bg-[#EEF2FF] text-[#3B5BDB]',
    subtitle: 'Validating HTML & preparing preview...',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'border-[#CFE3DC] bg-[#EDF5F2] text-[#2F6F5E]',
    subtitle: '',
  },
  failed: {
    label: 'Failed',
    badgeClass: 'border-[#F5C2C2] bg-[#FFF5F5] text-[#C92A2A]',
    subtitle: 'This design encountered an error.',
  },
};

export default function TemplateCard({
  template,
  isSelected,
  isRecommended,
  onPreview,
  onSelect,
  onRetry,
  retrying = false,
}) {
  const status = template.status || (template.html ? 'completed' : 'queued');
  const isCompleted = status === 'completed' && Boolean(template.html);
  const isFailed = status === 'failed';
  const isInProgress =
    status === 'queued' || status === 'generating' || status === 'processing_preview';
  const statusMeta = SLOT_STATUS_META[status] || SLOT_STATUS_META.queued;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={isCompleted ? { y: -2 } : undefined}
      transition={{ duration: 0.2 }}
      className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${isSelected
          ? 'border-[#3B5BDB] ring-1 ring-[#3B5BDB] shadow-[0_4px_14px_rgba(59,91,219,0.08)]'
          : isFailed
            ? 'border-[#F5C2C2] shadow-[0_1px_3px_rgba(16,24,40,0.03)]'
            : 'border-[#E6E8EC] shadow-[0_1px_3px_rgba(16,24,40,0.03)] hover:border-[#C9CED8]'
        }`}
    >
      {/* Live Website Preview / Progressive Slot State */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#E6E8EC] bg-[#FAFAF8]">
        {isCompleted ? (
          <ScaledSrcDocIframe
            html={template.html}
            title={`${template.name} website preview`}
          />
        ) : isFailed ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFF5F5] text-[#C92A2A]">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-2.5 text-sm font-medium text-[#1C1E21]">
              Unable to generate this template
            </p>
            <p className="mt-1 line-clamp-2 max-w-xs text-xs text-[#555B64]">
              {template.error || 'Gemini encountered a temporary error.'}
            </p>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E6E8EC] bg-white shadow-2xs">
              {status === 'queued' ? (
                <Clock className="h-4 w-4 text-[#6E747E]" aria-hidden="true" />
              ) : (
                <Loader2
                  className="h-4 w-4 animate-spin text-[#3B5BDB]"
                  aria-hidden="true"
                />
              )}
            </div>
            <p className="mt-3 text-xs font-semibold text-[#1C1E21]">
              {statusMeta.label}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#6E747E]">
              {statusMeta.subtitle}
            </p>
            <div className="mt-4 w-44 overflow-hidden rounded-full bg-[#E8EAEE]">
              <div
                className={`h-1 rounded-full transition-all duration-300 ${status === 'processing_preview'
                    ? 'w-4/5 bg-[#3B5BDB]'
                    : status === 'generating'
                      ? 'w-1/2 bg-[#3B5BDB]'
                      : 'w-1/5 bg-[#C5CAD3]'
                  }`}
              />
            </div>
          </div>
        )}

        {/* Top-left style + status badges */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="rounded-md border border-[#E2E4E9] bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#1C1E21]">
            {template.style || template.styleTag || 'Custom Design'}
          </span>

          {isRecommended && isCompleted && (
            <span className="rounded-md bg-[#3B5BDB] px-2.5 py-1 text-[11px] font-medium text-white">
              Best Match
            </span>
          )}
        </div>

        {/* Top-right completion / selection indicator */}
        <div className="absolute top-3 right-3">
          {isSelected ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#3B5BDB] px-2.5 py-1 text-[11px] font-medium text-white shadow-2xs">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Selected
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
            >
              {isCompleted && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
              {statusMeta.label}
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-[#1C1E21]">
            {template.name || `Design Concept ${template.id}`}
          </h3>
          {typeof template.duration_ms === 'number' && isCompleted && (
            <span className="shrink-0 rounded border border-[#E6E8EC] bg-[#FAFAF8] px-1.5 py-0.5 font-mono text-[10px] text-[#6E747E]">
              {(template.duration_ms / 1000).toFixed(1)}s
            </span>
          )}
        </div>

        <p className="mt-2 flex-1 text-sm leading-relaxed text-[#555B64]">
          {template.description ||
            (isInProgress
              ? 'Custom homepage layout tailored to your brief.'
              : 'No description available.')}
        </p>

        <div className="mt-5 flex items-center gap-2.5 border-t border-[#F0F1F4] pt-4">
          {isFailed && onRetry ? (
            <button
              type="button"
              onClick={() => onRetry(template.id)}
              disabled={retrying}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2 text-sm font-medium text-[#1C1E21] hover:bg-[#FAFAF8] disabled:opacity-50"
            >
              {retrying ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              {retrying ? 'Retrying...' : 'Retry Template'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!isCompleted}
                onClick={() => onPreview(template)}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2 text-sm font-medium text-[#1C1E21] hover:bg-[#FAFAF8] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                Preview
              </button>

              <button
                type="button"
                disabled={!isCompleted}
                onClick={() => onSelect(template)}
                className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45 ${isSelected
                    ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                    : 'bg-[#3B5BDB] text-white hover:bg-[#324EC2]'
                  }`}
              >
                {isSelected ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Selected
                  </>
                ) : (
                  'Select Design'
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </motion.article>
  );
}

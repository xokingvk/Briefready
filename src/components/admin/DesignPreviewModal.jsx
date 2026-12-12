import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Check, Code2, Image as ImageIcon, Maximize2, X } from 'lucide-react';
import { resolveBackendUrl } from '../../services/adminApi';

export function ScaledHtmlPreview({ src, title }) {
  const containerRef = useRef(null);
  const [scale, setScale] = useState(0.28);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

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
        src={src}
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

export function DesignThumbnail({
  title,
  imageUrl,
  previewUrl,
  onPreview,
  showSelectedBadge = false,
}) {
  const [imgError, setImgError] = useState(false);

  const resolvedPreviewUrl = previewUrl ? resolveBackendUrl(previewUrl) : '';
  const resolvedImageUrl = imageUrl ? resolveBackendUrl(imageUrl) : '';

  const hasHtmlPreview = Boolean(resolvedPreviewUrl);
  const hasImagePreview = Boolean(resolvedImageUrl) && !imgError;

  if (!hasHtmlPreview && !hasImagePreview) {
    return (
      <div className="flex aspect-[16/10] w-full flex-col items-center justify-center border-b border-[#E6E8EC] bg-[#FAFAF8] px-4 text-center">
        <AlertCircle className="h-6 w-6 text-[#C92A2A]/80" aria-hidden="true" />
        <p className="mt-2 text-xs font-medium text-[#1C1E21]">
          {imgError ? 'Failed to load image' : 'Preview image unavailable'}
        </p>
        <p className="mt-0.5 text-[11px] text-[#6E747E]">
          The file could not be retrieved from the backend.
        </p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onPreview}
      className="group/thumb relative block w-full cursor-pointer overflow-hidden border-b border-[#E6E8EC] bg-[#FAFAF8] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
    >
      {hasHtmlPreview ? (
        <ScaledHtmlPreview src={resolvedPreviewUrl} title={`${title} design preview`} />
      ) : (
        <div className="flex aspect-[16/10] w-full items-center justify-center bg-[#FAFAF8] p-2">
          <img
            src={resolvedImageUrl}
            alt={`${title} preview`}
            onError={() => setImgError(true)}
            className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover/thumb:scale-[1.02]"
          />
        </div>
      )}

      {showSelectedBadge && (
        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-[#3B5BDB] px-2 py-0.5 text-[11px] font-medium text-white shadow-xs">
          <Check className="h-3 w-3" aria-hidden="true" />
          Selected
        </span>
      )}

      <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-[#E2E4E9] bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#1C1E21] shadow-xs transition-colors group-hover/thumb:border-[#3B5BDB] group-hover/thumb:text-[#3B5BDB]">
        <Maximize2 className="h-3 w-3" aria-hidden="true" />
        Preview
      </span>
    </button>
  );
}

export default function DesignPreviewModal({ item, onClose }) {
  const [viewMode, setViewMode] = useState('html');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!item) return;
    setImgError(false);
    setViewMode(item.previewUrl ? 'html' : 'image');

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, onClose]);

  const resolvedPreviewUrl = item?.previewUrl ? resolveBackendUrl(item.previewUrl) : '';
  const resolvedImageUrl = item?.imageUrl ? resolveBackendUrl(item.imageUrl) : '';
  const hasBoth = Boolean(resolvedPreviewUrl) && Boolean(resolvedImageUrl);

  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`${item.title} preview`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1C1E21]/65"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#E6E8EC] bg-white shadow-xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E8EC] px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-base font-semibold text-[#1C1E21]">
                    {item.title}
                  </h3>
                  {item.isSelected && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#3B5BDB]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Selected Reference
                    </span>
                  )}
                  {item.filename && (
                    <span className="rounded border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-0.5 font-mono text-[11px] text-[#6E747E]">
                      {item.filename}
                    </span>
                  )}
                </div>
                {(item.style || item.description) && (
                  <p className="mt-1 line-clamp-2 text-xs text-[#555B64]">
                    {item.style || item.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {hasBoth && (
                  <div className="inline-flex rounded-lg border border-[#D9DCE2] bg-[#FAFAF8] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('html')}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                        viewMode === 'html'
                          ? 'bg-white text-[#3B5BDB] shadow-xs'
                          : 'text-[#555B64] hover:text-[#1C1E21]'
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Live Design
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('image')}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                        viewMode === 'image'
                          ? 'bg-white text-[#3B5BDB] shadow-xs'
                          : 'text-[#555B64] hover:text-[#1C1E21]'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      Saved Image
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close design preview"
                  className="cursor-pointer rounded-lg p-1.5 text-[#555B64] hover:bg-[#F4F5F7] hover:text-[#1C1E21]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-auto bg-[#FAFAF8] p-4 sm:p-6">
              {viewMode === 'html' && resolvedPreviewUrl ? (
                <iframe
                  title={`${item.title} full design preview`}
                  src={resolvedPreviewUrl}
                  sandbox="allow-scripts"
                  className="h-[72vh] min-h-[460px] w-full rounded-lg border border-[#E6E8EC] bg-white shadow-xs"
                />
              ) : resolvedImageUrl && !imgError ? (
                <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-[#E6E8EC] bg-white p-4">
                  <img
                    src={resolvedImageUrl}
                    alt={`${item.title} full preview`}
                    onError={() => setImgError(true)}
                    className="max-h-[72vh] w-auto max-w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D9DCE2] bg-white p-8 text-center">
                  <AlertCircle className="h-8 w-8 text-[#C92A2A]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-[#1C1E21]">
                    Preview unavailable
                  </p>
                  <p className="mt-1 text-xs text-[#6E747E]">
                    The image or template file could not be loaded from the backend.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


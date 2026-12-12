import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Image as ImageIcon, Maximize2, X } from 'lucide-react';
import { resolveBackendUrl } from '../../services/adminApi';

export default function ImageGallery({
  images = [],
  selectedTemplates = [],
  generatedTemplates = [],
}) {
  const [activeImage, setActiveImage] = useState(null);

  useEffect(() => {
    if (!activeImage) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeImage]);

  // Primary gallery comes from the submission's images/ folder.
  // If none are on disk (e.g. Render + Firestore submissions), show stored Firestore HTML previews or template images.
  const imageItems =
    images.length > 0
      ? images.map((img) => ({
          kind: 'image',
          key: `img-${img.filename}`,
          title: img.title || img.filename,
          subtitle: img.style || img.filename,
          filename: img.filename,
          url: resolveBackendUrl(img.url),
        }))
      : selectedTemplates
          .filter((tpl) => tpl.image_url)
          .map((tpl, idx) => ({
            kind: 'image',
            key: `tpl-img-${tpl.id || tpl.name}-${idx}`,
            title: tpl.name || tpl.image_file || 'Design Reference',
            subtitle: tpl.style || tpl.image_file || '',
            filename: tpl.image_file || tpl.name || 'design-reference',
            url: resolveBackendUrl(tpl.image_url),
          }));

  const htmlPreviewItems =
    imageItems.length === 0 && generatedTemplates.length > 0
      ? generatedTemplates
          .filter((tpl) => tpl.preview_url)
          .map((tpl, idx) => ({
            kind: 'html',
            key: `tpl-html-${tpl.id || tpl.name}-${idx}`,
            title: tpl.name || `Template ${idx + 1}`,
            subtitle: tpl.style || 'Generated Website Design',
            filename: `template-${tpl.id || idx + 1}.html`,
            url: resolveBackendUrl(tpl.preview_url),
          }))
      : [];

  const galleryItems = imageItems.length > 0 ? imageItems : htmlPreviewItems;

  if (galleryItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D9DCE2] bg-[#FAFAF8] px-4 py-8 text-center">
        <ImageIcon className="h-7 w-7 text-[#8B929C]" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-[#1C1E21]">
          No design images stored in this submission
        </p>
        <p className="mt-1 text-xs text-[#6E747E]">
          Images saved in the submission&apos;s <code className="font-mono">images/</code> folder
          will appear here.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {galleryItems.map((item) => (
          <div
            key={item.key}
            className="group overflow-hidden rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] transition-colors hover:border-[#C5CAD3]"
          >
            <button
              type="button"
              onClick={() => setActiveImage(item)}
              className="relative block w-full cursor-pointer overflow-hidden border-b border-[#E6E8EC] bg-white text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
            >
              {item.kind === 'html' ? (
                <iframe
                  title={`${item.title} design preview`}
                  src={item.url}
                  sandbox="allow-scripts"
                  className="pointer-events-none aspect-[16/10] w-full border-0 bg-white"
                />
              ) : (
                <img
                  src={item.url}
                  alt={`${item.title} design preview`}
                  className="aspect-[16/10] w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
              )}
              <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-[#E2E4E9] bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#1C1E21] shadow-xs">
                <Maximize2 className="h-3 w-3 text-[#3B5BDB]" aria-hidden="true" />
                Preview
              </span>
            </button>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#1C1E21]">
                  {item.title}
                </p>
                <p className="truncate text-xs text-[#6E747E]">
                  {item.subtitle || item.filename}
                </p>
              </div>
              <span className="shrink-0 rounded bg-white px-2 py-0.5 font-mono text-[11px] text-[#6E747E] border border-[#E6E8EC]">
                {item.filename}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox Modal */}
      <AnimatePresence>
        {activeImage && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeImage.title} preview`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setActiveImage(null)}
              className="fixed inset-0 bg-[#1C1E21]/65"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E6E8EC] bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-[#E6E8EC] px-5 py-3.5">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-[#1C1E21]">
                    {activeImage.title}
                  </h3>
                  <p className="truncate text-xs text-[#6E747E]">
                    {activeImage.filename}
                    {activeImage.subtitle && activeImage.subtitle !== activeImage.filename
                      ? ` · ${activeImage.subtitle}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveImage(null)}
                  aria-label="Close image preview"
                  className="cursor-pointer rounded-lg p-1.5 text-[#555B64] hover:bg-[#F4F5F7] hover:text-[#1C1E21]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-auto bg-[#FAFAF8] p-4 sm:p-6">
                {activeImage.kind === 'html' ? (
                  <iframe
                    title={`${activeImage.title} full preview`}
                    src={activeImage.url}
                    sandbox="allow-scripts"
                    className="h-[70vh] w-full rounded-lg border border-[#E6E8EC] bg-white shadow-xs"
                  />
                ) : (
                  <img
                    src={activeImage.url}
                    alt={`${activeImage.title} full preview`}
                    className="mx-auto max-h-[72vh] w-auto rounded-lg border border-[#E6E8EC] bg-white object-contain shadow-xs"
                  />
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}



import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Layers, X } from 'lucide-react';

export default function TemplatePreviewModal({
  template,
  isSelected,
  onClose,
  onSelect,
}) {
  useEffect(() => {
    if (!template) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [template, onClose]);

  return (
    <AnimatePresence>
      {template && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">

          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#1C1E21]/60"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#E6E8EC] bg-white shadow-xl"
          >

            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#E6E8EC] px-5 py-4 sm:px-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-[#1C1E21]">
                    {template.name}
                  </h2>

                  <span className="rounded-md bg-[#F4F5F7] px-2.5 py-0.5 text-xs font-medium text-[#555B64]">
                    {template.style || template.styleTag || 'Custom Design'}
                  </span>
                </div>

                <p className="mt-0.5 text-xs text-[#6E747E]">
                  {template.recommendedFor || template.description || 'AI-generated website design'}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close template preview"
                className="cursor-pointer rounded-lg p-2 text-[#555B64] hover:bg-[#F4F5F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Website Preview */}
            <div className="flex-1 overflow-y-auto bg-[#FAFAF8] p-3 sm:p-5">

              <div className="overflow-hidden rounded-lg border border-[#E6E8EC] bg-white">
                {template.html ? (
                  <iframe
                    title={`${template.name} full website preview`}
                    srcDoc={template.html}
                    sandbox="allow-scripts"
                    className="h-[65vh] min-h-[450px] w-full border-0 bg-white"
                  />
                ) : (
                  <div className="flex min-h-[450px] items-center justify-center text-sm text-[#6E747E]">
                    Website preview is unavailable.
                  </div>
                )}
              </div>

              {/* Design Information */}
              <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">

                <div className="md:col-span-2">
                  <h3 className="text-sm font-semibold text-[#1C1E21]">
                    Design Overview
                  </h3>

                  <p className="mt-1.5 text-sm leading-relaxed text-[#555B64]">
                    {template.description || 'A personalized website design generated using your project requirements.'}
                  </p>

                  <h4 className="mt-5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E747E]">
                    <Layers className="h-3.5 w-3.5" />
                    Included Homepage Sections
                  </h4>

                  <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(template.layoutSections || []).map((section, index) => (
                      <li
                        key={`${section}-${index}`}
                        className="flex items-start gap-2 rounded-md border border-[#E6E8EC] bg-white px-3 py-2 text-xs font-medium text-[#1C1E21]"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B5BDB]" />
                        {section}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Colour Direction */}
                <div className="rounded-lg border border-[#E6E8EC] bg-white p-4">
                  <h3 className="text-sm font-semibold text-[#1C1E21]">
                    Colour Direction
                  </h3>

                  <p className="mt-1 text-xs text-[#6E747E]">
                    Palette used in this design.
                  </p>

                  <div className="mt-3 space-y-2">
                    {(template.palette || []).map((hex, index) => (
                      <div key={`${hex}-${index}`} className="flex items-center gap-2.5">
                        <span
                          className="h-6 w-6 rounded-md border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                        <span className="font-mono text-xs text-[#555B64]">
                          {hex}
                        </span>
                      </div>
                    ))}

                    {(!template.palette || template.palette.length === 0) && (
                      <p className="text-xs text-[#6E747E]">
                        See the live preview for the generated colour palette.
                      </p>
                    )}
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col-reverse gap-2.5 border-t border-[#E6E8EC] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">

              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-sm font-medium text-[#555B64] hover:bg-[#FAFAF8]"
              >
                Close Preview
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelect(template);
                  onClose();
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2 text-sm font-medium ${
                  isSelected
                    ? 'border border-[#3B5BDB]/30 bg-[#EEF2FF] text-[#3B5BDB]'
                    : 'bg-[#3B5BDB] text-white hover:bg-[#324EC2]'
                }`}
              >
                <Check className="h-4 w-4" />
                {isSelected ? 'Remove from Selection' : 'Add to Selection'}
              </button>

            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


import { motion } from 'framer-motion';
import { Check, Eye } from 'lucide-react';

export default function TemplateCard({
  template,
  isSelected,
  isRecommended,
  onPreview,
  onSelect,
}) {
  return (
    <motion.article
      whileHover={{ y: -2 }}
      transition={{ duration: 0.18 }}
      className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
        isSelected
          ? 'border-[#3B5BDB] ring-1 ring-[#3B5BDB] shadow-[0_4px_14px_rgba(59,91,219,0.08)]'
          : 'border-[#E6E8EC] shadow-[0_1px_3px_rgba(16,24,40,0.03)] hover:border-[#C9CED8]'
      }`}
    >
      {/* Live Website Preview */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#E6E8EC] bg-[#F4F5F7]">
        {template.html ? (
          <iframe
            title={`${template.name} website preview`}
            srcDoc={template.html}
            sandbox="allow-scripts"
            className="h-full w-full border-0 pointer-events-none"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-[#6E747E]">
            Preview unavailable
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="rounded-md border border-[#E2E4E9] bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#1C1E21]">
            {template.style || template.styleTag || 'Custom Design'}
          </span>

          {isRecommended && (
            <span className="rounded-md bg-[#3B5BDB] px-2.5 py-1 text-[11px] font-medium text-white">
              Best Match
            </span>
          )}
        </div>

        {isSelected && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#3B5BDB] px-2.5 py-1 text-[11px] font-medium text-white">
            <Check className="h-3.5 w-3.5" />
            Selected
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-[#1C1E21]">
          {template.name}
        </h3>

        <p className="mt-2 flex-1 text-sm leading-relaxed text-[#555B64]">
          {template.description}
        </p>

        <div className="mt-5 flex items-center gap-2.5 border-t border-[#F0F1F4] pt-4">
          <button
            type="button"
            onClick={() => onPreview(template)}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2 text-sm font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
          >
            <Eye className="h-4 w-4" />
            Preview
          </button>

          <button
            type="button"
            onClick={() => onSelect(template)}
            className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
              isSelected
                ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                : 'bg-[#3B5BDB] text-white hover:bg-[#324EC2]'
            }`}
          >
            {isSelected ? (
              <>
                <Check className="h-4 w-4" />
                Selected
              </>
            ) : (
              'Select Design'
            )}
          </button>
        </div>
      </div>
    </motion.article>
  );
}

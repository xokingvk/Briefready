import { motion } from 'framer-motion';
import { Calendar, ChevronRight, Mail, Sparkles, User } from 'lucide-react';
import {
  formatCategoryLabel,
  formatSubmissionDate,
  formatVisualStyleLabel,
  valueOrNotProvided,
} from '../../services/adminApi';

export default function SubmissionCard({ submission, onSelect, index = 0 }) {
  const user = submission.user || {};
  const project = submission.project || {};
  const primaryColor = project.color_scheme?.primary;
  const hasAiSummary = Boolean(submission.ai_summary?.available);

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.03, 0.24) }}
      onClick={() => onSelect(submission.reference_id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(submission.reference_id);
        }
      }}
      tabIndex={0}
      role="button"
      className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[#E6E8EC] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-[#C5CAD3] focus:border-[#3B5BDB] focus:outline-none"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-0.5 font-mono text-xs font-medium text-[#1C1E21]">
            {submission.reference_id}
          </span>

          {hasAiSummary ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] px-2 py-0.5 text-[11px] font-medium text-[#2F6F5E]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI Summary
            </span>
          ) : (
            <span className="inline-flex items-center rounded-md border border-[#E2E4E9] bg-[#F4F5F7] px-2 py-0.5 text-[11px] font-medium text-[#6E747E]">
              Pending Summary
            </span>
          )}
        </div>

        <h3 className="mt-3 text-base font-semibold text-[#1C1E21] group-hover:text-[#3B5BDB]">
          {valueOrNotProvided(project.project_name)}
        </h3>

        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#3B5BDB]">
            {formatCategoryLabel(project.website_category)}
          </span>
          <span className="rounded-md border border-[#E6E8EC] bg-[#FAFAF8] px-2 py-0.5 text-[11px] font-medium text-[#555B64]">
            {formatVisualStyleLabel(project.visual_style)}
          </span>
        </div>

        <div className="mt-4 space-y-1.5 border-t border-[#F0F1F4] pt-3 text-xs text-[#555B64]">
          <div className="flex items-center gap-2">
            <User className="h-3.5 w-3.5 shrink-0 text-[#8B929C]" aria-hidden="true" />
            <span className="truncate font-medium text-[#1C1E21]">
              {valueOrNotProvided(user.full_name)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 shrink-0 text-[#8B929C]" aria-hidden="true" />
            <span className="truncate">{valueOrNotProvided(user.email)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8B929C]" aria-hidden="true" />
            <span>{formatSubmissionDate(submission.submitted_at)}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[#F0F1F4] pt-3">
        {primaryColor ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-4 w-4 rounded-sm border border-black/15"
              style={{ backgroundColor: primaryColor }}
            />
            <span className="font-mono text-xs text-[#6E747E]">{primaryColor}</span>
          </span>
        ) : (
          <span className="text-xs text-[#8B929C]">No colour</span>
        )}

        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3B5BDB]">
          Inspect Brief
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </motion.article>
  );
}


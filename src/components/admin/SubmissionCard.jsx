import { motion } from 'framer-motion';
import { Calendar, Check, ChevronRight, Layers, Mail, Sparkles, User } from 'lucide-react';
import {
  formatCategoryLabel,
  formatSubmissionDate,
  getDeliveryStatus,
  valueOrNotProvided,
} from '../../services/adminApi';
import { DeliveryStatusBadge } from './DeliveryBadge';

export default function SubmissionCard({
  submission,
  onSelect,
  onRequestDeliveryChange,
  index = 0,
}) {
  const user = submission.user || {};
  const project = submission.project || {};
  const deliveryStatus = getDeliveryStatus(submission);
  const isDelivered = deliveryStatus === 'delivered';
  const selectedCount = Array.isArray(submission.selected_templates)
    ? submission.selected_templates.length
    : 0;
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
      className={`group flex cursor-pointer flex-col justify-between rounded-xl border bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors focus:border-[#3B5BDB] focus:outline-none ${isDelivered
          ? 'border-[#CFE3DC] hover:border-[#A9CDC0]'
          : 'border-[#E6E8EC] hover:border-[#C5CAD3]'
        }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-0.5 font-mono text-xs font-medium text-[#1C1E21]">
            {submission.reference_id}
          </span>

          <DeliveryStatusBadge status={deliveryStatus} />
        </div>

        <h3 className="mt-3 text-base font-semibold text-[#1C1E21] group-hover:text-[#3B5BDB]">
          {valueOrNotProvided(project.project_name)}
        </h3>

        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#3B5BDB]">
            {formatCategoryLabel(project.website_category)}
          </span>
          {hasAiSummary && (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] px-2 py-0.5 text-[11px] font-medium text-[#2F6F5E]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI Summary
            </span>
          )}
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
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8B929C]" aria-hidden="true" />
              <span>{formatSubmissionDate(submission.submitted_at)}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E747E]">
              <Layers className="h-3 w-3" aria-hidden="true" />
              {selectedCount} {selectedCount === 1 ? 'template' : 'templates'}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0F1F4] pt-3">
        {onRequestDeliveryChange ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestDeliveryChange(submission, isDelivered ? 'pending' : 'delivered');
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${isDelivered
                ? 'border border-[#CFE3DC] bg-[#EDF5F2] text-[#2F6F5E] hover:bg-[#DFECE7]'
                : 'bg-[#3B5BDB] text-white hover:bg-[#324EC2]'
              }`}
          >
            {isDelivered ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Delivered
              </>
            ) : (
              'Mark as Delivered'
            )}
          </button>
        ) : (
          <span />
        )}

        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3B5BDB]">
          Inspect
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </motion.article>
  );
}

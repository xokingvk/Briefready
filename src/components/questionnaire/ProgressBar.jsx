import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

const STAGES = [
  { id: 'basic', number: 1, label: 'Basic Details' },
  { id: 'ai', number: 2, label: 'Understanding Your Project' },
  { id: 'review', number: 3, label: 'Review Requirements' },
];

export default function ProgressBar({
  stage = 'basic',
  current = 0,
  total = 4,
  section = 'Basic Details',
  isOptional = false,
}) {
  const safeTotal = Math.max(total, 1);
  const percentage = Math.min(100, Math.round(((current + 1) / safeTotal) * 100));
  const activeStageIndex = Math.max(
    0,
    STAGES.findIndex((s) => s.id === stage)
  );

  return (
    <div className="mb-6 space-y-4">
      {/* 3-stage workflow tracker */}
      <nav aria-label="Questionnaire stages" className="grid grid-cols-3 gap-2">
        {STAGES.map((item, idx) => {
          const isCompleted = idx < activeStageIndex;
          const isCurrent = idx === activeStageIndex;

          return (
            <div
              key={item.id}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${isCurrent
                  ? 'border-[#3B5BDB]/40 bg-[#EEF2FF]/70 text-[#1C1E21]'
                  : isCompleted
                    ? 'border-[#CFE3DC] bg-[#EDF5F2]/60 text-[#2F6F5E]'
                    : 'border-[#E6E8EC] bg-white text-[#8B929C]'
                }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${isCurrent
                    ? 'bg-[#3B5BDB] text-white'
                    : isCompleted
                      ? 'bg-[#2F6F5E] text-white'
                      : 'bg-[#F0F1F4] text-[#6E747E]'
                  }`}
              >
                {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : item.number}
              </span>
              <span className="truncate font-medium">
                <span className="hidden sm:inline">Step {item.number} &mdash; </span>
                {item.label}
              </span>
            </div>
          );
        })}
      </nav>

      {/* Sub-step bar */}
      {stage !== 'review' && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
            <div className="flex items-center gap-2">
              <span className="uppercase tracking-wider text-[#3B5BDB]">{section}</span>
              {isOptional && (
                <span className="rounded-md border border-[#E2E4E9] bg-white px-2 py-0.5 text-[11px] font-medium text-[#6E747E]">
                  Optional
                </span>
              )}
            </div>
            <span className="text-[#6E747E]">
              Question {current + 1} of {safeTotal} ({percentage}%)
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 w-full overflow-hidden rounded-sm bg-[#E8EAEE]"
          >
            <motion.div
              className="h-full bg-[#3B5BDB]"
              initial={false}
              animate={{ width: `${percentage}%` }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

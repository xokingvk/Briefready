import { motion } from 'framer-motion';

const TONE_ICON_STYLES = {
  blue: 'bg-[#EEF2FF] text-[#3B5BDB]',
  amber: 'border border-[#E8D5A7] bg-[#FEF9EC] text-[#9A6700]',
  green: 'border border-[#CFE3DC] bg-[#EDF5F2] text-[#2F6F5E]',
  neutral: 'border border-[#E6E8EC] bg-[#FAFAF8] text-[#555B64]',
};

export default function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  loading = false,
  accent = false,
  tone,
  index = 0,
}) {
  const resolvedTone = tone || (accent ? 'blue' : 'neutral');
  const iconStyle = TONE_ICON_STYLES[resolvedTone] || TONE_ICON_STYLES.neutral;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.04 }}
      className="rounded-xl border border-[#E6E8EC] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-[#D3D7DF]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#6E747E]">{label}</p>
          {loading ? (
            <div className="mt-2.5 h-8 w-16 animate-pulse rounded-md bg-[#F0F1F4]" />
          ) : (
            <p className="mt-2 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
              {value}
            </p>
          )}
        </div>

        {Icon && (
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconStyle}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>

      {sublabel && (
        <p className="mt-3 text-xs text-[#6E747E]">{sublabel}</p>
      )}
    </motion.div>
  );
}


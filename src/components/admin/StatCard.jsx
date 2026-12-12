import { motion } from 'framer-motion';

export default function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  loading = false,
  accent = false,
  index = 0,
}) {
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
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              accent
                ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                : 'border border-[#E6E8EC] bg-[#FAFAF8] text-[#555B64]'
            }`}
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


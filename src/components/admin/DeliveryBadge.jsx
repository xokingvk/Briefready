import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Loader2, X } from 'lucide-react';

export function DeliveryStatusBadge({ status = 'pending', size = 'sm' }) {
  const isDelivered = status === 'delivered';
  const sizeClasses =
    size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';

  if (isDelivered) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] font-medium text-[#2F6F5E] ${sizeClasses}`}
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        Delivered
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-[#E8D5A7] bg-[#FEF9EC] font-medium text-[#9A6700] ${sizeClasses}`}
    >
      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      Pending
    </span>
  );
}

export function DeliveryConfirmModal({
  target,
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, loading, onCancel]);

  const markingDelivered = target?.nextStatus === 'delivered';

  return (
    <AnimatePresence>
      {target && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delivery status change"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => !loading && onCancel()}
            className="fixed inset-0 bg-[#1C1E21]/50"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-md rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    markingDelivered
                      ? 'bg-[#EDF5F2] text-[#2F6F5E]'
                      : 'bg-[#FEF9EC] text-[#9A6700]'
                  }`}
                >
                  {markingDelivered ? (
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Clock className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#1C1E21]">
                    {markingDelivered
                      ? 'Mark project as Delivered?'
                      : 'Change status back to Pending?'}
                  </h3>
                  <p className="text-xs text-[#6E747E]">
                    {target.projectName} ·{' '}
                    <span className="font-mono">{target.referenceId}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                aria-label="Cancel confirmation"
                className="cursor-pointer rounded-md p-1 text-[#6E747E] hover:bg-[#F4F5F7] hover:text-[#1C1E21] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#555B64]">
              {markingDelivered
                ? 'This will update the submission status to Delivered and record the current delivery timestamp.'
                : 'This will revert the submission status to Pending and clear the recorded delivery timestamp.'}
            </p>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-sm font-medium text-[#555B64] transition-colors hover:bg-[#FAFAF8] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-60 ${
                  markingDelivered
                    ? 'bg-[#2F6F5E] hover:bg-[#25594B]'
                    : 'bg-[#3B5BDB] hover:bg-[#324EC2]'
                }`}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {markingDelivered ? 'Confirm Delivered' : 'Confirm Pending'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


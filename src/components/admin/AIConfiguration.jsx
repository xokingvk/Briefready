import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';

function StatusBadge({ ok, okText = 'Connected', failText = 'Not Configured' }) {
  return ok ? (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] px-2.5 py-1 text-xs font-medium text-[#2F6F5E]">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {okText}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F5C2C2] bg-[#FFF5F5] px-2.5 py-1 text-xs font-medium text-[#C92A2A]">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      {failText}
    </span>
  );
}

export default function AIConfiguration({ status, loading, error }) {
  const groq = status?.integrations?.groq || {};
  const gemini = status?.integrations?.gemini || {};
  const summaryGen = status?.integrations?.summary_generation || {};
  const storage = status?.storage || {};

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="rounded-xl border border-[#E6E8EC] bg-white p-6"
          >
            <div className="h-5 w-1/3 animate-pulse rounded bg-[#F0F1F4]" />
            <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-[#F4F5F7]" />
            <div className="mt-4 h-8 w-1/2 animate-pulse rounded bg-[#F0F1F4]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#C92A2A]/25 bg-[#FFF5F5] p-4 text-sm text-[#C92A2A]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Integration Status Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Groq AI */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#3B5BDB]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1E21]">
                  Groq AI Integration
                </h2>
                <p className="text-xs text-[#6E747E]">
                  Generates executive project brief summaries
                </p>
              </div>
            </div>
            <StatusBadge ok={Boolean(groq.configured)} failText="Missing Key" />
          </div>

          <div className="mt-4 space-y-2 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-3.5 text-xs">
            <p className="text-[#555B64]">{groq.message || 'Status unavailable.'}</p>
            <div className="flex items-center justify-between border-t border-[#E6E8EC] pt-2">
              <span className="text-[#6E747E]">Configured Model</span>
              <code className="font-mono font-medium text-[#1C1E21]">
                {groq.model || 'Not configured'}
              </code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E747E]">API Key Source</span>
              <code className="font-mono text-[#555B64]">BACKEND/.env (GROQ_API_KEY)</code>
            </div>
          </div>
        </section>

        {/* Gemini AI */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] text-[#1C1E21]">
                <Cpu className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1E21]">
                  Gemini Integration
                </h2>
                <p className="text-xs text-[#6E747E]">
                  Powers user-facing website template generation
                </p>
              </div>
            </div>
            <StatusBadge ok={Boolean(gemini.configured)} failText="Missing Key" />
          </div>

          <div className="mt-4 space-y-2 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-3.5 text-xs">
            <p className="text-[#555B64]">{gemini.message || 'Status unavailable.'}</p>
            <div className="flex items-center justify-between border-t border-[#E6E8EC] pt-2">
              <span className="text-[#6E747E]">Configured Model</span>
              <code className="font-mono font-medium text-[#1C1E21]">
                {gemini.model || 'Not configured'}
              </code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E747E]">API Key Source</span>
              <code className="font-mono text-[#555B64]">BACKEND/.env (GEMINI_API_KEY)</code>
            </div>
          </div>
        </section>

        {/* Summary Generation Status */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#1C1E21]">
                Summary Generation Status
              </h2>
              <p className="text-xs text-[#6E747E]">
                Coverage across stored project submissions
              </p>
            </div>
            <StatusBadge
              ok={Boolean(summaryGen.available)}
              okText="Ready"
              failText="Unavailable"
            />
          </div>

          <div className="mt-4 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-3.5 text-xs text-[#555B64]">
            <p>{summaryGen.message || 'Checking summary coverage...'}</p>
            <div className="mt-3 flex items-center justify-between border-t border-[#E6E8EC] pt-2">
              <span className="text-[#6E747E]">Cached Summaries</span>
              <span className="font-semibold text-[#1C1E21]">
                {summaryGen.generated_count ?? 0} / {summaryGen.total_count ?? 0}
              </span>
            </div>
          </div>
        </section>

        {/* Persistence / Storage */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] text-[#1C1E21]">
                <Database className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1E21]">
                  Submission Storage
                </h2>
                <p className="text-xs text-[#6E747E]">
                  {storage.type === 'firestore'
                    ? 'Firebase Firestore database'
                    : 'File-based submission logs'}
                </p>
              </div>
            </div>
            <StatusBadge
              ok={Boolean(storage.ready)}
              okText={
                storage.type === 'firestore'
                  ? 'Connected'
                  : storage.ephemeral
                    ? 'Active (Ephemeral)'
                    : 'Active'
              }
              failText="Unavailable"
            />
          </div>

          <div className="mt-4 space-y-2 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-3.5 text-xs text-[#555B64]">
            <p>{storage.warning || storage.message || 'Checking storage...'}</p>
            <div className="flex items-center justify-between gap-3 border-t border-[#E6E8EC] pt-2">
              <span className="shrink-0 text-[#6E747E]">
                {storage.type === 'firestore' ? 'Firestore Collection' : 'Storage Directory'}
              </span>
              <code className="truncate font-mono font-medium text-[#1C1E21]">
                {storage.collection || storage.storage_dir || 'submissions'}
              </code>
            </div>
            {storage.project_id && (
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[#6E747E]">Firebase Project</span>
                <code className="truncate font-mono font-medium text-[#1C1E21]">
                  {storage.project_id}
                </code>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Security & Configuration Note */}
      <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#3B5BDB]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#1C1E21]">
              Environment-Managed Secrets &amp; Storage Notice
            </h3>
            <p className="text-xs leading-relaxed text-[#555B64]">
              All API keys (<code className="font-mono">GROQ_API_KEY</code> and{' '}
              <code className="font-mono">GEMINI_API_KEY</code>) and Firebase service account
              credentials (<code className="font-mono">FIREBASE_SERVICE_ACCOUNT_JSON</code>) are
              managed exclusively on the Python FastAPI backend via environment variables and are
              never exposed to the React frontend. Submissions and delivery states are persisted in
              Firebase Firestore (<code className="font-mono">submissions</code> collection).
            </p>
            <p className="text-xs leading-relaxed text-[#555B64]">
              This workspace uses temporary demo login credentials for hackathon demonstration.
              Add server-side authentication and authorization before deploying publicly with real
              user data.
            </p>
          </div>
        </div>
      </section>
    </motion.div>
  );
}


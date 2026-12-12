import { ChevronRight, Sparkles } from 'lucide-react';
import {
  formatCategoryLabel,
  formatSubmissionDate,
  formatVisualStyleLabel,
  valueOrNotProvided,
} from '../../services/adminApi';

export default function SubmissionTable({ submissions, onSelectSubmission }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E8EC] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.03)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E6E8EC] bg-[#FAFAF8] text-[11px] font-semibold uppercase tracking-wider text-[#6E747E]">
              <th className="px-4 py-3">Reference ID</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Project Name</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Visual Style</th>
              <th className="px-4 py-3">Primary Colour</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3">AI Summary</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F0F1F4] text-sm">
            {submissions.map((item) => {
              const user = item.user || {};
              const project = item.project || {};
              const primaryColor = project.color_scheme?.primary;
              const hasAiSummary = Boolean(item.ai_summary?.available);

              return (
                <tr
                  key={item.reference_id}
                  onClick={() => onSelectSubmission(item.reference_id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSubmission(item.reference_id);
                    }
                  }}
                  tabIndex={0}
                  className="group cursor-pointer transition-colors hover:bg-[#FAFAF8] focus:bg-[#F7F8FA] focus:outline-none"
                >
                  <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                    <span className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-1 font-mono text-xs font-medium text-[#1C1E21]">
                      {item.reference_id}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 align-middle">
                    <p className="font-medium text-[#1C1E21]">
                      {valueOrNotProvided(user.full_name)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6E747E]">
                      {valueOrNotProvided(user.email)}
                    </p>
                  </td>

                  <td className="px-4 py-3.5 align-middle">
                    <p className="font-medium text-[#1C1E21]">
                      {valueOrNotProvided(project.project_name)}
                    </p>
                  </td>

                  <td className="px-4 py-3.5 align-middle whitespace-nowrap text-xs font-medium text-[#555B64]">
                    {formatCategoryLabel(project.website_category)}
                  </td>

                  <td className="px-4 py-3.5 align-middle whitespace-nowrap text-xs text-[#555B64]">
                    {formatVisualStyleLabel(project.visual_style)}
                  </td>

                  <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                    {primaryColor ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-4 w-4 rounded-sm border border-black/15"
                          style={{ backgroundColor: primaryColor }}
                        />
                        <span className="font-mono text-xs text-[#555B64]">
                          {primaryColor}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-[#8B929C]">Not provided</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 align-middle whitespace-nowrap text-xs text-[#555B64]">
                    {formatSubmissionDate(item.submitted_at)}
                  </td>

                  <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                    {hasAiSummary ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] px-2 py-0.5 text-xs font-medium text-[#2F6F5E]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-md border border-[#E2E4E9] bg-[#F4F5F7] px-2 py-0.5 text-xs font-medium text-[#6E747E]">
                        Not generated
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right align-middle whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3B5BDB] group-hover:underline">
                      View
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}


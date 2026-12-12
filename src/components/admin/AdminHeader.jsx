import { LogOut, Menu, RefreshCw } from 'lucide-react';

export default function AdminHeader({
  title = 'Admin Dashboard',
  subtitle = 'Manage and review project submissions.',
  submissionCount,
  loading = false,
  onRefresh,
  onLogout,
  onOpenMobileMenu,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E8EC] bg-[#FAFAF8]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open admin menu"
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#D9DCE2] bg-white p-2 text-[#555B64] transition-colors hover:bg-[#F4F5F7] hover:text-[#1C1E21] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-[#1C1E21] sm:text-2xl">
                {title}
              </h1>
              {typeof submissionCount === 'number' && (
                <span className="inline-flex items-center rounded-md border border-[#E2E4E9] bg-white px-2.5 py-0.5 text-xs font-medium text-[#555B64]">
                  {submissionCount} {submissionCount === 1 ? 'submission' : 'submissions'}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#555B64] sm:text-sm">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2 text-sm font-medium text-[#1C1E21] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-[#C5CAD3] hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#555B64] ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2 text-sm font-medium text-[#555B64] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-[#C5CAD3] hover:bg-[#F7F8FA] hover:text-[#1C1E21]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}


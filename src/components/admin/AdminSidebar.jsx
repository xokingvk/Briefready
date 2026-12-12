import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import Logo from '../common/Logo';

const NAV_ITEMS = [
  {
    id: 'overview',
    label: 'Overview',
    to: '/admin',
    icon: LayoutDashboard,
  },
  {
    id: 'submissions',
    label: 'All Submissions',
    to: '/admin/submissions',
    icon: FolderKanban,
  },
  {
    id: 'recent',
    label: 'Recent Submissions',
    to: '/admin/recent',
    icon: Clock,
  },
  {
    id: 'settings',
    label: 'Settings / AI Config',
    to: '/admin/settings',
    icon: Settings,
  },
];

function SidebarContent({
  activeSection,
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  onLogout,
  submissionCount,
}) {
  return (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand header */}
        <div
          className={`flex h-16 items-center border-b border-[#E6E8EC] px-4 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed ? (
            <Logo to="/admin" />
          ) : (
            <Link
              to="/admin"
              aria-label="BriefReady Admin Overview"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3B5BDB] text-xs font-semibold text-white"
            >
              B
            </Link>
          )}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden cursor-pointer rounded-md p-1.5 text-[#6E747E] transition-colors hover:bg-[#F4F5F7] hover:text-[#1C1E21] lg:inline-flex"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="inline-flex cursor-pointer rounded-md p-1.5 text-[#6E747E] hover:bg-[#F4F5F7] hover:text-[#1C1E21] lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav aria-label="Admin navigation" className="space-y-1 p-3">
          {!collapsed && (
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8B929C]">
              Workspace
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <Link
                key={item.id}
                to={item.to}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  collapsed ? 'justify-center px-2' : ''
                } ${
                  isActive
                    ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                    : 'text-[#555B64] hover:bg-[#F7F8FA] hover:text-[#1C1E21]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-[#3B5BDB]'
                      : 'text-[#6E747E] group-hover:text-[#1C1E21]'
                  }`}
                  aria-hidden="true"
                />
                {!collapsed && (
                  <span className="flex flex-1 items-center justify-between truncate">
                    <span>{item.label}</span>
                    {item.id === 'submissions' && typeof submissionCount === 'number' && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                          isActive
                            ? 'bg-white text-[#3B5BDB]'
                            : 'bg-[#F0F1F4] text-[#555B64]'
                        }`}
                      >
                        {submissionCount}
                      </span>
                    )}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom section: Demo notice + Logout */}
      <div className="space-y-3 border-t border-[#E6E8EC] p-3">
        {!collapsed && (
          <div className="rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1E21]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#3B5BDB]" aria-hidden="true" />
              Demo Auth
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#6E747E]">
              Temporary demo login. Replace with server-side auth before public deployment.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            onLogout?.();
          }}
          title={collapsed ? 'Logout' : undefined}
          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-2 text-sm font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8] ${
            collapsed ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0 text-[#555B64]" aria-hidden="true" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );
}

export default function AdminSidebar({
  activeSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
  submissionCount,
}) {
  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#E6E8EC] bg-white transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent
            activeSection={activeSection}
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            onLogout={onLogout}
            submissionCount={submissionCount}
          />
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[#1C1E21]/40"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-full w-72 border-r border-[#E6E8EC] bg-white shadow-lg"
            >
              <SidebarContent
                activeSection={activeSection}
                collapsed={false}
                onCloseMobile={onCloseMobile}
                onLogout={onLogout}
                submissionCount={submissionCount}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}


import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Inbox,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import AdminHeader from '../components/admin/AdminHeader';
import AdminSidebar from '../components/admin/AdminSidebar';
import AIConfiguration from '../components/admin/AIConfiguration';
import { DeliveryConfirmModal, DeliveryStatusBadge } from '../components/admin/DeliveryBadge';
import SearchFilter from '../components/admin/SearchFilter';
import StatCard from '../components/admin/StatCard';
import SubmissionCard from '../components/admin/SubmissionCard';
import SubmissionDetails from '../components/admin/SubmissionDetails';
import SubmissionTable from '../components/admin/SubmissionTable';
import {
  fetchAdminStatus,
  fetchAdminSubmission,
  fetchAdminSubmissions,
  formatCategoryLabel,
  formatSubmissionDate,
  getDeliveryStatus,
  updateSubmissionDeliveryStatus,
  valueOrNotProvided,
} from '../services/adminApi';

function getActiveSection(pathname, referenceId) {
  if (referenceId || pathname.startsWith('/admin/submissions/')) {
    return 'submissions';
  }
  if (pathname === '/admin/submissions') return 'submissions';
  if (pathname === '/admin/recent') return 'recent';
  if (pathname === '/admin/settings') return 'settings';
  return 'overview';
}

function getDateFilterMatch(isoString, dateFilter) {
  if (dateFilter === 'all') return true;
  if (!isoString) return false;
  const submitted = new Date(isoString);
  if (Number.isNaN(submitted.getTime())) return false;

  const now = new Date();
  const submittedUtcDay = Date.UTC(
    submitted.getUTCFullYear(),
    submitted.getUTCMonth(),
    submitted.getUTCDate()
  );
  const todayUtcDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const diffDays = Math.round((todayUtcDay - submittedUtcDay) / 86400000);

  if (dateFilter === 'today') return diffDays === 0;
  if (dateFilter === '7d') return diffDays >= 0 && diffDays <= 7;
  if (dateFilter === '30d') return diffDays >= 0 && diffDays <= 30;
  return true;
}

export default function Admin() {
  const location = useLocation();
  const navigate = useNavigate();
  const { referenceId } = useParams();
  const { logout } = useAuth();

  const handleLogout = useCallback(() => {
    logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const activeSection = getActiveSection(location.pathname, referenceId);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [submissions, setSubmissions] = useState([]);
  const [stats, setStats] = useState({
    total_submissions: 0,
    pending_submissions: 0,
    delivered_submissions: 0,
    todays_submissions: 0,
    recent_submissions: 0,
    ai_summaries_available: 0,
    recent_window_days: 7,
  });
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');

  const [detailSubmission, setDetailSubmission] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [adminStatus, setAdminStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState('');

  // Search, filter & sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deliveryFilter, setDeliveryFilter] = useState('all');
  const [styleFilter, setStyleFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('table');

  // Delivery confirmation & notification state
  const [deliveryConfirmTarget, setDeliveryConfirmTarget] = useState(null);
  const [updatingDelivery, setUpdatingDelivery] = useState(false);
  const [deliveryMessage, setDeliveryMessage] = useState('');
  const [deliveryError, setDeliveryError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError('');
    try {
      const data = await fetchAdminStatus();
      setAdminStatus(data);
    } catch (err) {
      setStatusError(err.message || 'Failed to load AI configuration status.');
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const data = await fetchAdminSubmissions();
      setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
      if (data.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setListError(err.message || 'Unable to load submissions from the backend.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadSingleSubmission = useCallback(async (refId) => {
    if (!refId) {
      setDetailSubmission(null);
      setDetailError('');
      return;
    }
    setLoadingDetail(true);
    setDetailError('');
    try {
      const data = await fetchAdminSubmission(refId);
      setDetailSubmission(data.submission || null);
    } catch (err) {
      setDetailSubmission(null);
      setDetailError(err.message || `Failed to load submission ${refId}.`);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadSubmissions();
    loadStatus();
  }, [loadSubmissions, loadStatus]);

  useEffect(() => {
    setDeliveryMessage('');
    setDeliveryError('');
    if (referenceId) {
      loadSingleSubmission(referenceId);
    } else {
      setDetailSubmission(null);
      setDetailError('');
    }
  }, [referenceId, loadSingleSubmission]);

  const handleRequestDeliveryChange = useCallback((submission, nextStatus) => {
    setDeliveryError('');
    setDeliveryConfirmTarget({
      referenceId: submission.reference_id,
      projectName: submission.project?.project_name || 'Untitled Project',
      nextStatus,
    });
  }, []);

  const handleConfirmDeliveryChange = useCallback(async () => {
    if (!deliveryConfirmTarget) return;
    const { referenceId: targetRef, nextStatus } = deliveryConfirmTarget;

    setUpdatingDelivery(true);
    setDeliveryError('');
    setDeliveryMessage('');

    try {
      const result = await updateSubmissionDeliveryStatus(targetRef, nextStatus);
      const nextDelivery = result.delivery || { status: nextStatus, delivered_at: null };

      setDetailSubmission((prev) =>
        prev && prev.reference_id === targetRef
          ? { ...prev, delivery: nextDelivery }
          : prev
      );

      setSubmissions((prev) => {
        const updated = prev.map((item) =>
          item.reference_id === targetRef
            ? { ...item, delivery: nextDelivery }
            : item
        );
        const deliveredCount = updated.filter(
          (item) => getDeliveryStatus(item) === 'delivered'
        ).length;
        const pendingCount = updated.length - deliveredCount;
        setStats((prevStats) => ({
          ...prevStats,
          pending_submissions: pendingCount,
          delivered_submissions: deliveredCount,
        }));
        return updated;
      });

      setDeliveryMessage(
        nextStatus === 'delivered'
          ? `Submission ${targetRef} marked as Delivered.`
          : `Submission ${targetRef} reverted to Pending.`
      );
      setDeliveryConfirmTarget(null);
    } catch (err) {
      setDeliveryError(err.message || 'Unable to update delivery status.');
      setDeliveryConfirmTarget(null);
    } finally {
      setUpdatingDelivery(false);
    }
  }, [deliveryConfirmTarget]);

  const handleRefreshAll = () => {
    loadSubmissions();
    loadStatus();
    if (referenceId) {
      loadSingleSubmission(referenceId);
    }
  };

  const handleSummaryUpdated = (refId, nextSummary) => {
    setDetailSubmission((prev) =>
      prev && prev.reference_id === refId ? { ...prev, ai_summary: nextSummary } : prev
    );

    setSubmissions((prev) => {
      const updated = prev.map((item) =>
        item.reference_id === refId ? { ...item, ai_summary: nextSummary } : item
      );
      const summaryCount = updated.filter((item) => item.ai_summary?.available).length;
      setStats((prevStats) => ({
        ...prevStats,
        ai_summaries_available: summaryCount,
      }));
      return updated;
    });

    // Keep AI Config summary count in sync.
    loadStatus();
  };

  const openSubmissionDetail = (refId) => {
    navigate(`/admin/submissions/${encodeURIComponent(refId)}`);
  };

  const availableCategories = useMemo(() => {
    const set = new Set();
    submissions.forEach((s) => {
      if (s.project?.website_category) set.add(s.project.website_category);
    });
    return Array.from(set).sort();
  }, [submissions]);

  const availableStyles = useMemo(() => {
    const set = new Set();
    submissions.forEach((s) => {
      if (s.project?.visual_style) set.add(s.project.visual_style);
    });
    return Array.from(set).sort();
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matched = submissions.filter((item) => {
      const user = item.user || {};
      const project = item.project || {};

      if (query) {
        const haystack = [
          item.reference_id,
          user.full_name,
          user.email,
          project.project_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (
        categoryFilter !== 'all' &&
        (project.website_category || '') !== categoryFilter
      ) {
        return false;
      }

      if (
        deliveryFilter !== 'all' &&
        getDeliveryStatus(item) !== deliveryFilter
      ) {
        return false;
      }

      if (styleFilter !== 'all' && (project.visual_style || '') !== styleFilter) {
        return false;
      }

      if (!getDateFilterMatch(item.submitted_at, dateFilter)) {
        return false;
      }

      return true;
    });

    matched.sort((a, b) => {
      if (sortBy === 'project_name') {
        const nameA = (a.project?.project_name || '').toLowerCase();
        const nameB = (b.project?.project_name || '').toLowerCase();
        return nameA.localeCompare(nameB);
      }

      if (sortBy === 'delivery_pending' || sortBy === 'delivery_delivered') {
        const rankA = getDeliveryStatus(a) === 'pending' ? 0 : 1;
        const rankB = getDeliveryStatus(b) === 'pending' ? 0 : 1;
        if (rankA !== rankB) {
          return sortBy === 'delivery_pending' ? rankA - rankB : rankB - rankA;
        }
      }

      const timeA = new Date(a.submitted_at || 0).getTime() || 0;
      const timeB = new Date(b.submitted_at || 0).getTime() || 0;
      return sortBy === 'oldest' ? timeA - timeB : timeB - timeA;
    });

    return matched;
  }, [submissions, searchQuery, categoryFilter, deliveryFilter, styleFilter, dateFilter, sortBy]);

  const recentSubmissions = useMemo(() => {
    return submissions.slice(0, 5);
  }, [submissions]);

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setDeliveryFilter('all');
    setStyleFilter('all');
    setDateFilter('all');
    setSortBy('newest');
  };

  const groqConfigured = adminStatus?.integrations?.groq?.configured ?? true;

  const headerSubtitle =
    activeSection === 'settings'
      ? 'Review AI integrations, summary readiness, and backend status.'
      : activeSection === 'recent'
        ? 'Inspect the latest incoming client project briefs.'
        : referenceId
          ? `Reviewing full project brief ${referenceId}.`
          : 'Manage and review project submissions.';

  return (
    <div className="flex min-h-screen bg-[#FAFAF8] text-[#1C1E21]">
      <AdminSidebar
        activeSection={activeSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onLogout={handleLogout}
        submissionCount={stats.total_submissions}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          title="Admin Dashboard"
          subtitle={headerSubtitle}
          submissionCount={stats.total_submissions}
          loading={loadingList || loadingDetail || loadingStatus}
          onRefresh={handleRefreshAll}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Global backend connection error */}
          {listError && !referenceId && activeSection !== 'settings' && (
            <div
              role="alert"
              className="mb-6 flex flex-col justify-between gap-3 rounded-xl border border-[#C92A2A]/25 bg-[#FFF5F5] p-4 text-sm text-[#C92A2A] sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium">Backend connection issue</p>
                  <p className="mt-0.5 text-xs text-[#C92A2A]/90">{listError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRefreshAll}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#C92A2A]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#C92A2A] hover:bg-[#FFF5F5]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {/* Delivery update feedback banners */}
          {deliveryError && (
            <div
              role="alert"
              className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#C92A2A]/25 bg-[#FFF5F5] px-4 py-3 text-sm text-[#C92A2A]"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{deliveryError}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeliveryError('')}
                className="cursor-pointer text-xs font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {deliveryMessage && !referenceId && (
            <div
              role="status"
              className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#CFE3DC] bg-[#EDF5F2] px-4 py-3 text-sm text-[#2F6F5E]"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{deliveryMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeliveryMessage('')}
                className="cursor-pointer text-xs font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* VIEW 1: Individual Submission Detail View */}
          {referenceId ? (
            loadingDetail ? (
              <div className="space-y-4">
                <div className="h-20 animate-pulse rounded-xl border border-[#E6E8EC] bg-white" />
                <div className="h-44 animate-pulse rounded-xl border border-[#E6E8EC] bg-white" />
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="h-52 animate-pulse rounded-xl border border-[#E6E8EC] bg-white" />
                  <div className="h-52 animate-pulse rounded-xl border border-[#E6E8EC] bg-white" />
                </div>
              </div>
            ) : detailError ? (
              <div className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
                <AlertCircle className="mx-auto h-8 w-8 text-[#C92A2A]" aria-hidden="true" />
                <h2 className="mt-3 text-lg font-semibold text-[#1C1E21]">
                  Could not load submission
                </h2>
                <p className="mt-1 text-sm text-[#555B64]">{detailError}</p>
                <div className="mt-6 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/submissions')}
                    className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-sm font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
                  >
                    Back to All Submissions
                  </button>
                  <button
                    type="button"
                    onClick={() => loadSingleSubmission(referenceId)}
                    className="cursor-pointer rounded-lg bg-[#3B5BDB] px-4 py-2 text-sm font-medium text-white hover:bg-[#324EC2]"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : detailSubmission ? (
              <SubmissionDetails
                submission={detailSubmission}
                groqConfigured={groqConfigured}
                deliverySuccessMessage={deliveryMessage}
                onBack={() => navigate('/admin/submissions')}
                onSummaryUpdated={handleSummaryUpdated}
                onRequestDeliveryChange={handleRequestDeliveryChange}
              />
            ) : null
          ) : activeSection === 'settings' ? (
            /* VIEW 2: Settings / AI Configuration */
            <AIConfiguration
              status={adminStatus}
              loading={loadingStatus}
              error={statusError}
            />
          ) : activeSection === 'recent' ? (
            /* VIEW 3: Recent Submissions */
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-semibold text-[#1C1E21]">
                    Recent Submissions
                  </h2>
                  <p className="text-sm text-[#555B64]">
                    Most recently received project briefs ordered newest first.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/submissions')}
                  className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
                >
                  View All Submissions
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {loadingList ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((s) => (
                    <div
                      key={s}
                      className="h-52 animate-pulse rounded-xl border border-[#E6E8EC] bg-white"
                    />
                  ))}
                </div>
              ) : submissions.length === 0 ? (
                <EmptySubmissionsState />
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {submissions.slice(0, 9).map((item, idx) => (
                    <SubmissionCard
                      key={item.reference_id}
                      submission={item}
                      onSelect={openSubmissionDetail}
                      onRequestDeliveryChange={handleRequestDeliveryChange}
                      index={idx}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : activeSection === 'submissions' ? (
            /* VIEW 4: All Submissions */
            <div className="space-y-5">
              <SearchFilter
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                categoryFilter={categoryFilter}
                onCategoryChange={setCategoryFilter}
                deliveryFilter={deliveryFilter}
                onDeliveryChange={setDeliveryFilter}
                styleFilter={styleFilter}
                onStyleChange={setStyleFilter}
                dateFilter={dateFilter}
                onDateChange={setDateFilter}
                sortBy={sortBy}
                onSortChange={setSortBy}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                availableCategories={availableCategories}
                availableStyles={availableStyles}
                totalCount={submissions.length}
                filteredCount={filteredSubmissions.length}
                onResetFilters={resetFilters}
              />

              {loadingList ? (
                <div className="space-y-3 rounded-xl border border-[#E6E8EC] bg-white p-5">
                  {[1, 2, 3, 4].map((row) => (
                    <div
                      key={row}
                      className="h-12 animate-pulse rounded-lg bg-[#F4F5F7]"
                    />
                  ))}
                </div>
              ) : submissions.length === 0 ? (
                <EmptySubmissionsState />
              ) : filteredSubmissions.length === 0 ? (
                <div className="rounded-xl border border-[#E6E8EC] bg-white p-10 text-center">
                  <Inbox className="mx-auto h-8 w-8 text-[#8B929C]" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-semibold text-[#1C1E21]">
                    No matching submissions
                  </h3>
                  <p className="mt-1 text-sm text-[#555B64]">
                    Try adjusting your search query or clearing active filters.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-xs font-medium text-[#1C1E21] hover:bg-[#FAFAF8]"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : viewMode === 'cards' ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {filteredSubmissions.map((item, idx) => (
                    <SubmissionCard
                      key={item.reference_id}
                      submission={item}
                      onSelect={openSubmissionDetail}
                      onRequestDeliveryChange={handleRequestDeliveryChange}
                      index={idx}
                    />
                  ))}
                </div>
              ) : (
                <>
                  <div className="hidden md:block">
                    <SubmissionTable
                      submissions={filteredSubmissions}
                      onSelectSubmission={openSubmissionDetail}
                      onRequestDeliveryChange={handleRequestDeliveryChange}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:hidden">
                    {filteredSubmissions.map((item, idx) => (
                      <SubmissionCard
                        key={item.reference_id}
                        submission={item}
                        onSelect={openSubmissionDetail}
                        onRequestDeliveryChange={handleRequestDeliveryChange}
                        index={idx}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            /* VIEW 5: Overview Dashboard */
            <div className="space-y-8">
              {/* Delivery Tracking Statistics Cards */}
              <section aria-label="Overview statistics">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Total Submissions"
                    value={stats.total_submissions}
                    sublabel={`${stats.ai_summaries_available} with AI summaries`}
                    icon={FolderKanban}
                    loading={loadingList}
                    tone="blue"
                    index={0}
                  />
                  <StatCard
                    label="Pending Projects"
                    value={stats.pending_submissions ?? 0}
                    sublabel="Awaiting delivery completion"
                    icon={Clock}
                    loading={loadingList}
                    tone="amber"
                    index={1}
                  />
                  <StatCard
                    label="Delivered Projects"
                    value={stats.delivered_submissions ?? 0}
                    sublabel="Completed and delivered"
                    icon={CheckCircle2}
                    loading={loadingList}
                    tone="green"
                    index={2}
                  />
                </div>
              </section>

              {/* Recent Activity Section */}
              <motion.section
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.12 }}
                className="rounded-xl border border-[#E6E8EC] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.03)]"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#F0F1F4] px-6 py-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-base font-semibold text-[#1C1E21]">
                      Recent Activity
                    </h2>
                    <p className="text-xs text-[#6E747E]">
                      Click any submission to inspect full requirements, images, and AI summary.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/admin/submissions')}
                    className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8]"
                  >
                    Manage All Submissions
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {loadingList ? (
                  <div className="space-y-3 p-6">
                    {[1, 2, 3].map((row) => (
                      <div
                        key={row}
                        className="h-14 animate-pulse rounded-lg bg-[#F4F5F7]"
                      />
                    ))}
                  </div>
                ) : recentSubmissions.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#555B64]">
                    No submissions found yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0F1F4]">
                    {recentSubmissions.map((item) => {
                      const project = item.project || {};
                      const user = item.user || {};
                      const hasAi = Boolean(item.ai_summary?.available);

                      return (
                        <button
                          key={item.reference_id}
                          type="button"
                          onClick={() => openSubmissionDetail(item.reference_id)}
                          className="flex w-full cursor-pointer flex-col justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-[#FAFAF8] sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#1C1E21]">
                                {valueOrNotProvided(project.project_name)}
                              </span>
                              <span className="rounded border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-0.5 font-mono text-[11px] font-medium text-[#555B64]">
                                {item.reference_id}
                              </span>
                              <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#3B5BDB]">
                                {formatCategoryLabel(project.website_category)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#6E747E]">
                              Submitted by{' '}
                              <span className="font-medium text-[#1C1E21]">
                                {valueOrNotProvided(user.full_name)}
                              </span>{' '}
                              · {formatSubmissionDate(item.submitted_at, { includeTime: true })}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 self-start sm:self-center">
                            <DeliveryStatusBadge status={getDeliveryStatus(item)} />
                            {hasAi ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#CFE3DC] bg-[#EDF5F2] px-2 py-0.5 text-[11px] font-medium text-[#2F6F5E]">
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                AI Summary
                              </span>
                            ) : (
                              <span className="rounded-md border border-[#E2E4E9] bg-[#F4F5F7] px-2 py-0.5 text-[11px] font-medium text-[#6E747E]">
                                Pending AI
                              </span>
                            )}
                            <ArrowRight
                              className="h-4 w-4 text-[#8B929C]"
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.section>
            </div>
          )}
        </main>
      </div>

      <DeliveryConfirmModal
        target={deliveryConfirmTarget}
        loading={updatingDelivery}
        onConfirm={handleConfirmDeliveryChange}
        onCancel={() => setDeliveryConfirmTarget(null)}
      />
    </div>
  );
}

function EmptySubmissionsState() {
  return (
    <div className="rounded-xl border border-[#E6E8EC] bg-white p-12 text-center">
      <Inbox className="mx-auto h-9 w-9 text-[#8B929C]" aria-hidden="true" />
      <h2 className="mt-3 text-base font-semibold text-[#1C1E21]">
        No project submissions yet
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-[#555B64]">
        Completed briefs submitted through BriefReady will appear here from{' '}
        <code className="font-mono text-xs">submissions</code> in Firebase Firestore.
      </p>
    </div>
  );
}


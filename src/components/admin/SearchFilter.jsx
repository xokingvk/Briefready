import { LayoutGrid, List, Search, X } from 'lucide-react';
import { formatCategoryLabel, formatVisualStyleLabel } from '../../services/adminApi';

export default function SearchFilter({
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryChange,
  deliveryFilter = 'all',
  onDeliveryChange,
  styleFilter,
  onStyleChange,
  dateFilter,
  onDateChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  availableCategories = [],
  availableStyles = [],
  totalCount = 0,
  filteredCount = 0,
  onResetFilters,
}) {
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== 'all' ||
    deliveryFilter !== 'all' ||
    styleFilter !== 'all' ||
    dateFilter !== 'all';

  return (
    <div className="rounded-xl border border-[#E6E8EC] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.02)]">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Search bar */}
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by user name, email, project name, or reference ID..."
            aria-label="Search submissions"
            className="w-full rounded-lg border border-[#D9DCE2] bg-[#FAFAF8] py-2 pr-9 pl-9 text-sm text-[#1C1E21] placeholder:text-[#8B929C] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[#8B929C] hover:text-[#1C1E21]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Filters & sorting */}
        <div className="flex flex-wrap items-center gap-2.5">
          {onDeliveryChange && (
            <select
              value={deliveryFilter}
              onChange={(e) => onDeliveryChange(e.target.value)}
              aria-label="Filter by delivery status"
              className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-3 py-2 text-xs font-medium text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none sm:text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="delivered">Delivered</option>
            </select>
          )}

          <select
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="Filter by project category"
            className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-3 py-2 text-xs font-medium text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none sm:text-sm"
          >
            <option value="all">All Categories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {formatCategoryLabel(cat)}
              </option>
            ))}
          </select>

          <select
            value={styleFilter}
            onChange={(e) => onStyleChange(e.target.value)}
            aria-label="Filter by visual style"
            className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-3 py-2 text-xs font-medium text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none sm:text-sm"
          >
            <option value="all">All Visual Styles</option>
            {availableStyles.map((style) => (
              <option key={style} value={style}>
                {formatVisualStyleLabel(style)}
              </option>
            ))}
          </select>

          <select
            value={dateFilter}
            onChange={(e) => onDateChange(e.target.value)}
            aria-label="Filter by submission date"
            className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-3 py-2 text-xs font-medium text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none sm:text-sm"
          >
            <option value="all">Any Date</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            aria-label="Sort submissions"
            className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-3 py-2 text-xs font-medium text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none sm:text-sm"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="delivery_pending">Pending first</option>
            <option value="delivery_delivered">Delivered first</option>
            <option value="project_name">Project name</option>
          </select>

          {onViewModeChange && (
            <div className="hidden items-center rounded-lg border border-[#D9DCE2] bg-[#FAFAF8] p-0.5 md:inline-flex">
              <button
                type="button"
                onClick={() => onViewModeChange('table')}
                aria-label="Table view"
                className={`cursor-pointer rounded-md p-1.5 transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-[#3B5BDB] shadow-xs'
                    : 'text-[#6E747E] hover:text-[#1C1E21]'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('cards')}
                aria-label="Card view"
                className={`cursor-pointer rounded-md p-1.5 transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#3B5BDB] shadow-xs'
                    : 'text-[#6E747E] hover:text-[#1C1E21]'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Results count & reset */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F1F4] pt-2.5 text-xs text-[#6E747E]">
        <span>
          Showing <strong className="font-medium text-[#1C1E21]">{filteredCount}</strong> of{' '}
          <strong className="font-medium text-[#1C1E21]">{totalCount}</strong> submissions
        </span>

        {hasActiveFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="cursor-pointer font-medium text-[#3B5BDB] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}


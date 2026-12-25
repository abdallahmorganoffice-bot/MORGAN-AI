import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../shared/engine';
import type { CatalogItemType } from '../shared/types';
import { EmptyState, StatusText } from './UiHelpers';

const PAGE_SIZE = 24;

export function MarketplaceView() {
  const {
    lang,
    currency,
    categories,
    services,
    selectedCategoryId,
    navigate,
    tr,
  } = useApp();

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>(selectedCategoryId || 'all');
  const [itemTypeFilter, setItemTypeFilter] = useState<'all' | CatalogItemType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'gated'>('all');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  useEffect(() => {
    setActiveCategory(selectedCategoryId || 'all');
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategoryId]);

  const counts = useMemo(() => {
    const totalServices = services.filter((s) => (s.itemType ?? 'service') === 'service').length;
    const totalProducts = services.filter((s) => s.itemType === 'digital_product').length;
    const activeTotal = services.filter((s) => s.availability === 'ACTIVE').length;
    const gatedTotal = services.length - activeTotal;
    return { totalServices, totalProducts, activeTotal, gatedTotal };
  }, [services]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of services) {
      map.set(s.categoryId, (map.get(s.categoryId) ?? 0) + 1);
    }
    return map;
  }, [services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((srv) => {
      const kind: CatalogItemType = srv.itemType ?? 'service';
      if (itemTypeFilter !== 'all' && kind !== itemTypeFilter) return false;
      if (activeCategory !== 'all' && srv.categoryId !== activeCategory) return false;
      if (statusFilter === 'active' && srv.availability !== 'ACTIVE') return false;
      if (statusFilter === 'gated' && srv.availability === 'ACTIVE') return false;
      if (!q) return true;
      const cat = categories.find((c) => c.id === srv.categoryId);
      return (
        srv.id.toLowerCase().includes(q) ||
        srv.name.en.toLowerCase().includes(q) ||
        srv.name.ar.toLowerCase().includes(q) ||
        srv.shortDescription.en.toLowerCase().includes(q) ||
        srv.shortDescription.ar.toLowerCase().includes(q) ||
        srv.deliveryFormat.toLowerCase().includes(q) ||
        (cat?.name.en.toLowerCase().includes(q) ?? false) ||
        (cat?.name.ar.toLowerCase().includes(q) ?? false) ||
        (srv.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [services, categories, activeCategory, itemTypeFilter, statusFilter, search]);

  const displayed = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const hasMore = filtered.length > displayed.length;

  const resetAllFilters = () => {
    setSearch('');
    setActiveCategory('all');
    setItemTypeFilter('all');
    setStatusFilter('all');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          {tr('marketplaceTitle')}
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
          {tr('marketplaceSubtitle')}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span><span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{categories.length}</span> {lang === 'ar' ? 'فئة' : 'categories'}</span>
          <span aria-hidden="true">·</span>
          <span><span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{counts.totalServices}</span> {lang === 'ar' ? 'خدمة' : 'services'}</span>
          <span aria-hidden="true">·</span>
          <span><span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{counts.totalProducts}</span> {lang === 'ar' ? 'منتج رقمي' : 'digital products'}</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-400"><span className="font-mono tabular-nums">{counts.activeTotal}</span> {lang === 'ar' ? 'مفعل' : 'active'}</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700 dark:text-amber-400"><span className="font-mono tabular-nums">{counts.gatedTotal}</span> {lang === 'ar' ? 'بانتظار المزود' : 'awaiting config'}</span>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="mt-8 space-y-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder={tr('searchPlaceholder')}
              aria-label={tr('searchPlaceholder')}
              className="w-full ps-9 pe-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto">
            <select
              aria-label="Filter by category"
              value={activeCategory}
              onChange={(e) => {
                setActiveCategory(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="w-full sm:w-auto ps-3 pe-8 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer sm:max-w-[260px]"
            >
              <option value="all">{tr('allCategories')} ({services.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name[lang]} ({categoryCounts.get(c.id) ?? 0})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by availability"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'active' | 'gated');
                setVisibleCount(PAGE_SIZE);
              }}
              className="w-full sm:w-auto ps-3 pe-8 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              <option value="all">{tr('showAll')}</option>
              <option value="active">{tr('activeOnly')} ({counts.activeTotal})</option>
              <option value="gated">{tr('pendingOnly')} ({counts.gatedTotal})</option>
            </select>
          </div>
        </div>

        {/* Item Type Segmented Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: `${tr('allTypes')} (${services.length})` },
                { id: 'service', label: `${tr('servicesOnly')} (${counts.totalServices})` },
                { id: 'digital_product', label: `${tr('productsOnly')} (${counts.totalProducts})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setItemTypeFilter(opt.id);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  itemTypeFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(search || activeCategory !== 'all' || itemTypeFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {tr('clearFilters')}
            </button>
          )}
        </div>
      </div>

      {/* Results Count */}
      <div className="mt-5 mb-6 text-xs text-slate-500 dark:text-slate-400">
        {lang === 'ar' ? (
          <>
            عرض <span className="font-mono tabular-nums">{displayed.length}</span> من أصل{' '}
            <span className="font-mono tabular-nums">{filtered.length}</span> عنصر
          </>
        ) : (
          <>
            Showing <span className="font-mono tabular-nums">{displayed.length}</span> of{' '}
            <span className="font-mono tabular-nums">{filtered.length}</span> items
          </>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={tr('noResults')}
          description={
            lang === 'ar'
              ? 'جرب تعديل كلمات البحث أو مسح الفلاتر لعرض جميع الخدمات والمنتجات الرقمية.'
              : 'Try broadening your search term or clearing filters to browse all services and digital products.'
          }
          actionLabel={tr('clearFilters')}
          onAction={resetAllFilters}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayed.map((srv) => {
              const cat = categories.find((c) => c.id === srv.categoryId);
              const isActive = srv.availability === 'ACTIVE';
              const isProduct = srv.itemType === 'digital_product';
              return (
                <article
                  key={srv.id}
                  className="flex flex-col justify-between p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {isProduct ? tr('itemTypeProduct') : tr('itemTypeService')}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{cat?.name[lang] ?? 'Category'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <StatusText
                        label={
                          isActive
                            ? lang === 'ar'
                              ? 'مفعل'
                              : 'Active'
                            : lang === 'ar'
                            ? 'موقوف لحين التهيئة'
                            : 'Awaiting config'
                        }
                        tone={isActive ? 'success' : 'warning'}
                      />
                    </div>
                    <h2 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {srv.name[lang]}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {srv.shortDescription[lang]}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <bdi dir="ltr">{srv.deliveryFormat}</bdi>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{srv.estimatedDeliveryHours} {tr('hours')}</span>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white">
                      {formatMoney(srv.priceUsdCents, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('service-detail', { serviceId: srv.id })}
                      className="px-3.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {tr('viewDetails')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="px-6 py-2.5 text-sm font-medium bg-blue-800 dark:bg-blue-600 text-white rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 transition-colors cursor-pointer"
              >
                {tr('loadMore')} ({filtered.length - displayed.length})
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filtered.length)}
                className="px-5 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {tr('showAllItems')} ({filtered.length})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

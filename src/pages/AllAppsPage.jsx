import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import AppCard from '../components/AppCard';
import SkeletonGrid from '../components/SkeletonGrid';
import { appsRef, get } from '../lib/firebase';
import { updatePageSeo } from '../lib/seo';

const PAGE_SIZE = 24;
const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'games', label: 'Games' },
  { id: 'social', label: 'Social' },
  { id: 'tools', label: 'Tools' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'education', label: 'Education' },
];
const VALID_SORTS = ['latest', 'trending', 'likes', 'az'];

export default function AllAppsPage() {
  const [searchParams] = useSearchParams();
  const initCat = (searchParams.get('category') || 'all').trim().toLowerCase();
  const initSort = (searchParams.get('sort') || 'latest').trim().toLowerCase();
  const initSearch = (searchParams.get('search') || '').trim();

  const [allApps, setAllApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [currentCategory, setCurrentCategory] = useState(initCat || 'all');
  const [currentSort, setCurrentSort] = useState(VALID_SORTS.includes(initSort) ? initSort : 'latest');
  const [searchQuery, setSearchQuery] = useState(initSearch);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    updatePageSeo({
      title: 'All Android Apps & Games APK – MocoStore',
      description:
        'Browse all Android apps and games available on MocoStore. Filter by category, sort by trending or latest, and download verified APKs safely.',
      canonicalPath: '/apps',
    });
  }, []);

  useEffect(() => {
    const nextCat = (searchParams.get('category') || '').trim().toLowerCase();
    const nextSort = (searchParams.get('sort') || '').trim().toLowerCase();
    const nextSearch = (searchParams.get('search') || '').trim();

    if (nextCat) setCurrentCategory(nextCat);
    if (VALID_SORTS.includes(nextSort)) setCurrentSort(nextSort);
    if (searchParams.has('search')) setSearchQuery(nextSearch);
    setVisibleLimit(PAGE_SIZE);
  }, [searchParams]);

  const fetchAllApps = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const snapshot = await get(appsRef);
      const loaded = [];
      let order = 0;
      snapshot.forEach((child) => {
        loaded.push({ id: child.key, _order: order++, ...child.val() });
      });
      setAllApps(loaded);
    } catch (err) {
      setErrorMsg(err.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllApps();
  }, [fetchAllApps]);

  const filteredAndSorted = useMemo(() => {
    let list = allApps.slice();

    if (currentCategory !== 'all') {
      list = list.filter((app) => (app.category || '').toLowerCase() === currentCategory);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (app) =>
          (app.name || '').toLowerCase().includes(q) ||
          (app.description || '').toLowerCase().includes(q) ||
          (app.category || '').toLowerCase().includes(q) ||
          (app.developer || '').toLowerCase().includes(q)
      );
    }

    if (currentSort === 'trending') {
      list.sort((a, b) => Number(b.views || 0) - Number(a.views || 0));
    } else if (currentSort === 'likes') {
      list.sort((a, b) => Number(b.likes || 0) - Number(a.likes || 0));
    } else if (currentSort === 'az') {
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else {
      list.sort((a, b) => {
        const timeA = Number(a.createdAt || 0);
        const timeB = Number(b.createdAt || 0);
        if (timeA !== timeB) return timeB - timeA;
        return b._order - a._order;
      });
    }

    return list;
  }, [allApps, currentCategory, searchQuery, currentSort]);

  const pageTitle = useMemo(() => {
    if (currentSort === 'trending') return 'Trending Apps';
    if (currentSort === 'likes') return 'Top Rated Apps';
    if (currentCategory !== 'all') {
      return `${currentCategory.charAt(0).toUpperCase() + currentCategory.slice(1)} Apps`;
    }
    return 'All Apps';
  }, [currentSort, currentCategory]);

  const hasActiveFilters = currentCategory !== 'all' || searchQuery.trim() !== '';
  const visibleSlice = filteredAndSorted.slice(0, visibleLimit);

  const handleCategoryChange = (catId) => {
    setCurrentCategory(catId);
    setVisibleLimit(PAGE_SIZE);
  };

  const handleSortChange = (e) => {
    setCurrentSort(e.target.value);
    setVisibleLimit(PAGE_SIZE);
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    setVisibleLimit(PAGE_SIZE);
  };

  const handleClearFilters = () => {
    setCurrentCategory('all');
    setSearchQuery('');
    setVisibleLimit(PAGE_SIZE);
  };

  return (
    <Layout
      searchValue={searchQuery}
      onSearchChange={handleSearchChange}
      onSearchSubmit={handleSearchChange}
      searchPlaceholder="Search all apps..."
    >
      <main className="section">
        <div className="container">
          <div className="all-apps-toolbar">
            <div className="all-apps-heading">
              <h1>
                <i className="fas fa-th-large" /> <span id="allAppsTitle">{pageTitle}</span>
              </h1>
              <span className="apps-count-pill" id="appsCountBadge">
                {loading
                  ? 'Loading...'
                  : errorMsg
                  ? '0 Apps'
                  : `${filteredAndSorted.length} ${filteredAndSorted.length === 1 ? 'App' : 'Apps'}`}
              </span>
            </div>

            <div className="all-apps-actions">
              <div className="sort-control">
                <label htmlFor="sortSelect">
                  <i className="fas fa-sort-amount-down" /> Sort:
                </label>
                <select id="sortSelect" value={currentSort} onChange={handleSortChange}>
                  <option value="latest">Latest First</option>
                  <option value="trending">Most Popular</option>
                  <option value="likes">Most Liked</option>
                  <option value="az">Name (A–Z)</option>
                </select>
              </div>
              <Link to="/upload" className="btn-pill-sm primary">
                <i className="fas fa-plus" /> List Your App
              </Link>
            </div>
          </div>

          <div className="all-apps-filters">
            <div className="category-filter" id="categoryFilter">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-btn${currentCategory === cat.id ? ' active' : ''}`}
                  data-category={cat.id}
                  onClick={() => handleCategoryChange(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            {hasActiveFilters && (
              <button type="button" id="clearFiltersBtn" className="btn-pill-sm" onClick={handleClearFilters}>
                <i className="fas fa-times" /> Clear Filters
              </button>
            )}
          </div>

          <div className="app-grid" id="allAppsGrid">
            {loading ? (
              <SkeletonGrid count={8} />
            ) : errorMsg ? (
              <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '40px 16px', color: 'var(--text-secondary)' }}>
                <i className="fas fa-exclamation-circle" style={{ fontSize: '36px', color: '#ff4757', marginBottom: '12px', display: 'block' }} />
                Could not load apps ({errorMsg}).
              </div>
            ) : visibleSlice.length > 0 ? (
              visibleSlice.map((app) => <AppCard key={app.id} app={app} />)
            ) : (
              <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
                <i className="fas fa-box-open" style={{ fontSize: '40px', marginBottom: '12px', display: 'block' }} />
                No apps found
              </div>
            )}
          </div>

          {!loading && !errorMsg && filteredAndSorted.length > visibleLimit && (
            <div className="load-more-wrap" id="loadMoreWrap">
              <button
                type="button"
                id="loadMoreBtn"
                className="btn btn-secondary load-more-btn"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
              >
                <i className="fas fa-chevron-down" /> Load More Apps
              </button>
            </div>
          )}
        </div>
      </main>
    </Layout>
  );
}

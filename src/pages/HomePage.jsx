import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import HeroSlider from '../components/HeroSlider';
import AppCard from '../components/AppCard';
import SkeletonGrid from '../components/SkeletonGrid';
import { appsRef, get } from '../lib/firebase';
import { updatePageSeo } from '../lib/seo';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'games', label: 'Games' },
  { id: 'social', label: 'Social' },
  { id: 'tools', label: 'Tools' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'education', label: 'Education' },
];

export default function HomePage() {
  const [searchParams] = useSearchParams();
  const initialCategory = (searchParams.get('category') || 'all').trim().toLowerCase();
  const initialSearch = searchParams.get('search') || '';

  const [allApps, setAllApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentCategory, setCurrentCategory] = useState(initialCategory || 'all');
  const [searchQuery, setSearchQuery] = useState(initialSearch);

  useEffect(() => {
    updatePageSeo({
      title: 'MocoStore – Download Android Apps & Games APK Safely',
      description:
        'Discover, explore, and download top Android APK games and apps for free. Safe, fast, malware-free APK downloads with direct download links on MocoStore.',
      canonicalPath: '/',
    });
  }, []);

  useEffect(() => {
    const nextCat = (searchParams.get('category') || 'all').trim().toLowerCase();
    const nextSearch = searchParams.get('search') || '';
    if (nextCat) setCurrentCategory(nextCat);
    if (searchParams.has('search')) setSearchQuery(nextSearch);
  }, [searchParams]);

  const loadAllApps = useCallback(async () => {
    try {
      const snapshot = await get(appsRef);
      const apps = [];
      snapshot.forEach((child) => {
        apps.push({ id: child.key, ...child.val() });
      });
      setAllApps(apps);
    } catch (err) {
      console.error('Error loading apps:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllApps();
    const interval = setInterval(loadAllApps, 60000);
    return () => clearInterval(interval);
  }, [loadAllApps]);

  const filteredApps = useMemo(() => {
    let filtered = allApps;
    if (currentCategory !== 'all') {
      filtered = filtered.filter((app) => (app.category || '').toLowerCase() === currentCategory);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(
        (app) =>
          (app.name || '').toLowerCase().includes(q) ||
          (app.description || '').toLowerCase().includes(q) ||
          (app.category || '').toLowerCase().includes(q) ||
          (app.developer || '').toLowerCase().includes(q)
      );
    }
    return filtered;
  }, [allApps, currentCategory, searchQuery]);

  const trendingApps = filteredApps.slice(0, 4);
  const latestApps = filteredApps.slice(4, 16);

  const renderEmpty = () => (
    <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
      <i className="fas fa-box-open" style={{ fontSize: '40px', marginBottom: '12px', display: 'block' }} />
      No apps found
    </div>
  );

  return (
    <Layout searchValue={searchQuery} onSearchChange={setSearchQuery} onSearchSubmit={setSearchQuery}>
      <HeroSlider />

      <section className="categories">
        <div className="container">
          <div className="category-filter" id="categoryFilter">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`cat-btn${currentCategory === cat.id ? ' active' : ''}`}
                data-category={cat.id}
                onClick={() => setCurrentCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="section trending">
        <div className="container">
          <div className="section-header">
            <h2>
              <i className="fas fa-fire" /> Trending Apps
            </h2>
            <Link to="/apps?sort=trending" className="view-all">
              View All <i className="fas fa-arrow-right" />
            </Link>
          </div>
          <div className="app-grid" id="trendingGrid">
            {loading ? (
              <SkeletonGrid count={4} />
            ) : trendingApps.length > 0 ? (
              trendingApps.map((app) => <AppCard key={app.id} app={app} />)
            ) : (
              renderEmpty()
            )}
          </div>
        </div>
      </section>

      <section className="section latest">
        <div className="container">
          <div className="section-header">
            <h2>
              <i className="fas fa-star" /> Latest Apps
            </h2>
            <Link to="/apps?sort=latest" className="view-all">
              View All <i className="fas fa-arrow-right" />
            </Link>
          </div>
          <div className="app-grid" id="appGallery">
            {loading ? (
              <SkeletonGrid count={8} />
            ) : latestApps.length > 0 ? (
              latestApps.map((app) => <AppCard key={app.id} app={app} />)
            ) : (
              renderEmpty()
            )}
          </div>
        </div>
      </section>
    </Layout>
  );
}

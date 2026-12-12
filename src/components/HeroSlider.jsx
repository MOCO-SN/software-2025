import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { appsRef, get, limitToFirst, limitToLast, orderByChild, query } from '../lib/firebase';

const FALLBACK_ICON = '/assets/no_icon.gif';

export default function HeroSlider() {
  const [slides, setSlides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const sliderRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    async function loadSlides() {
      try {
        const popularQuery = query(appsRef, orderByChild('views'), limitToLast(5));
        const snapshot = await get(popularQuery);
        const list = [];
        snapshot.forEach((child) => {
          list.push({ id: child.key, ...child.val() });
        });
        list.reverse();

        if (list.length === 0) {
          const fallbackQuery = query(appsRef, limitToFirst(5));
          const fallbackSnap = await get(fallbackQuery);
          const fallbackList = [];
          fallbackSnap.forEach((child) => {
            fallbackList.push({ id: child.key, ...child.val() });
          });
          if (!cancelled) {
            setSlides(fallbackList);
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setSlides(list);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    }

    loadSlides();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider || loading || slides.length === 0) return undefined;

    let intervalId = null;
    let touchTimeoutId = null;

    const stopAuto = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startAuto = () => {
      stopAuto();
      intervalId = setInterval(() => {
        if (slider.matches(':hover')) return;
        const maxScroll = slider.scrollWidth - slider.clientWidth;
        if (maxScroll <= 10) return;

        const slideEl = slider.querySelector('.hero-slide');
        const step = slideEl ? slideEl.offsetWidth + 14 : 320;

        if (slider.scrollLeft >= maxScroll - 15) {
          slider.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          slider.scrollBy({ left: step, behavior: 'smooth' });
        }
      }, 4500);
    };

    const handleTouchEnd = () => {
      stopAuto();
      if (touchTimeoutId) clearTimeout(touchTimeoutId);
      touchTimeoutId = setTimeout(startAuto, 2500);
    };

    slider.addEventListener('mouseenter', stopAuto);
    slider.addEventListener('mouseleave', startAuto);
    slider.addEventListener('touchstart', stopAuto, { passive: true });
    slider.addEventListener('touchend', handleTouchEnd, { passive: true });

    startAuto();

    return () => {
      stopAuto();
      if (touchTimeoutId) clearTimeout(touchTimeoutId);
      slider.removeEventListener('mouseenter', stopAuto);
      slider.removeEventListener('mouseleave', startAuto);
      slider.removeEventListener('touchstart', stopAuto);
      slider.removeEventListener('touchend', handleTouchEnd);
    };
  }, [loading, slides]);

  return (
    <section className="hero">
      <div className="container">
        <div className="hero-slider" id="heroSlider" ref={sliderRef}>
          {loading ? (
            [0, 1, 2].map((idx) => (
              <div className="hero-slide" key={idx}>
                <div
                  className="skeleton skeleton-icon"
                  style={{ width: '64px', height: '64px', borderRadius: '16px', flexShrink: 0 }}
                />
                <div className="slide-info" style={{ flex: 1, minWidth: 0, paddingRight: '70px' }}>
                  <div className="skeleton skeleton-text" style={{ height: '18px', width: '70%' }} />
                  <div className="skeleton skeleton-text small" style={{ width: '50%' }} />
                </div>
              </div>
            ))
          ) : error ? (
            <div className="hero-slide">
              <div style={{ fontSize: '42px' }}>📱</div>
              <div className="slide-info">
                <h3>Welcome to MocoStore</h3>
                <p>Discover amazing Android apps</p>
              </div>
            </div>
          ) : slides.length === 0 ? (
            <div className="hero-slide">No apps yet</div>
          ) : (
            slides.map((app) => {
              const views = app.views || 0;
              const badge = views > 0 ? '🔥 Popular' : 'New';
              return (
                <div
                  className="hero-slide"
                  key={app.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/app?id=${encodeURIComponent(app.id)}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/app?id=${encodeURIComponent(app.id)}`);
                    }
                  }}
                >
                  <img
                    src={app.iconUrl || FALLBACK_ICON}
                    alt={app.name || 'App'}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = FALLBACK_ICON;
                    }}
                  />
                  <div className="slide-info">
                    <h3>{app.name || 'Untitled'}</h3>
                    <p>
                      {app.category || 'General'} • 👁 {views} views
                    </p>
                  </div>
                  <div className="slide-badge">{badge}</div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

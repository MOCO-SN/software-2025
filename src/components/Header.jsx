import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { applyAvatarFallback, getAvatarByGender } from '../lib/avatars';

export default function Header({
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = 'Search',
  searchRedirectPath = '/apps',
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { user, userAvatar, userDisplayName, userEmail, userGender, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const isControlled = typeof onSearchChange === 'function';
  const currentSearch = isControlled ? (searchValue ?? '') : localSearch;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.body.classList.toggle('nav-open', menuOpen);
    return () => {
      document.body.classList.remove('nav-open');
    };
  }, [menuOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleInputChange = (e) => {
    const next = e.target.value;
    if (isControlled) {
      onSearchChange(next);
    } else {
      setLocalSearch(next);
    }
  };

  const triggerSearch = () => {
    if (typeof onSearchSubmit === 'function') {
      onSearchSubmit(currentSearch);
      return;
    }
    const q = currentSearch.trim();
    if (q) {
      navigate(`${searchRedirectPath}?search=${encodeURIComponent(q)}`);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setMenuOpen(false);
      showToast('Signed out successfully.');
      if (location.pathname.startsWith('/upload') || location.pathname.startsWith('/dashboard')) {
        navigate('/login', { replace: true });
      }
    } catch {
      showToast('Could not sign out. Please try again.');
    }
  };

  const pathname = location.pathname;
  const isHomeActive = pathname === '/' || pathname === '/index.html';
  const isAppsActive = pathname === '/apps' || pathname === '/apps.html';
  const isBugActive =
    pathname === '/bugreport' ||
    pathname === '/bugreports' ||
    pathname === '/bugreport.html' ||
    pathname === '/bugreports.html';
  const isLoginActive = pathname === '/login' || pathname === '/login.html';

  const accountLabel = userDisplayName || 'Account';
  const fallbackAvatar = getAvatarByGender(userGender);
  const isDark = theme === 'dark';

  return (
    <>
      <header className={`header top-navbar${scrolled ? ' scrolled' : ''}`}>
        <div className="container header-inner">
          <Link to="/" className="logo">
            <img src="/icon.gif" alt="MocoStore" className="logo-icon" />
            <span className="logo-text">
              Moco<span>Store</span>
            </span>
          </Link>

          <ul className="nav-list" id="navList">
            <li>
              <Link to="/" className={isHomeActive ? 'active' : ''}>
                Home
              </Link>
            </li>
            <li>
              <Link to="/apps" className={isAppsActive ? 'active' : ''}>
                All Apps
              </Link>
            </li>
            <li>
              <Link to="/bugreport" className={isBugActive ? 'active' : ''}>
                Bug Report
              </Link>
            </li>
          </ul>

          <div className="nav-right-controls">
            <div className="nav-search">
              <input
                type="text"
                id="searchInput"
                placeholder={searchPlaceholder}
                value={currentSearch}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    triggerSearch();
                  }
                }}
              />
              <button type="button" id="searchBtn" aria-label="Search" onClick={triggerSearch}>
                <i className="fas fa-search" />
              </button>
            </div>

            {user ? (
              <div className="nav-account-pill" title={userEmail || accountLabel}>
                <Link to="/dashboard" className="nav-account-link">
                  <img
                    src={userAvatar}
                    alt={accountLabel}
                    referrerPolicy="no-referrer"
                    onError={(e) => applyAvatarFallback(e, fallbackAvatar)}
                    className="nav-account-avatar-img"
                  />
                  <span className="nav-account-name">{accountLabel}</span>
                </Link>
                <button
                  type="button"
                  id="headerLogoutBtn"
                  className="nav-logout-icon-btn"
                  title="Sign Out"
                  aria-label="Sign Out"
                  onClick={handleLogout}
                >
                  <i className="fas fa-sign-out-alt" />
                </button>
              </div>
            ) : (
              <Link to="/login" id="headerLoginBtn" className="nav-auth-btn">
                <i className="fas fa-user-circle" /> Login
              </Link>
            )}

            <button
              type="button"
              id="themeToggleBtn"
              className="theme-toggle-btn"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              <i className={`fas ${isDark ? 'fa-sun' : 'fa-moon'}`} />
            </button>

            <button
              type="button"
              className="mobile-menu-btn"
              id="mobileMenuBtn"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              aria-controls="mobileDrawer"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <i className={`fas ${menuOpen ? 'fa-times' : 'fa-bars'}`} />
            </button>
          </div>
        </div>
      </header>

      <div
        className={`nav-backdrop${menuOpen ? ' active' : ''}`}
        id="navBackdrop"
        onClick={() => setMenuOpen(false)}
      />

      <aside
        className={`mobile-drawer${menuOpen ? ' open' : ''}`}
        id="mobileDrawer"
        aria-hidden={!menuOpen}
      >
        <div className="nav-drawer-header">
          <Link to="/" className="logo" onClick={() => setMenuOpen(false)}>
            <img src="/icon.gif" alt="MocoStore" className="logo-icon" />
            <span className="logo-text">
              Moco<span>Store</span>
            </span>
          </Link>
          <button
            type="button"
            className="nav-close-btn"
            id="navCloseBtn"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <i className="fas fa-times" />
          </button>
        </div>

        <ul className="mobile-drawer-links">
          <li>
            <Link to="/" className={isHomeActive ? 'active' : ''} onClick={() => setMenuOpen(false)}>
              <i className="fas fa-home" /> Home
            </Link>
          </li>
          <li>
            <Link to="/apps" className={isAppsActive ? 'active' : ''} onClick={() => setMenuOpen(false)}>
              <i className="fas fa-th-large" /> All Apps
            </Link>
          </li>
          <li>
            <Link to="/bugreport" className={isBugActive ? 'active' : ''} onClick={() => setMenuOpen(false)}>
              <i className="fas fa-bug" /> Bug Report
            </Link>
          </li>
          <li className="nav-drawer-auth-item">
            {user ? (
              <div className="nav-drawer-account">
                <Link
                  to="/dashboard"
                  className="nav-drawer-account-link"
                  onClick={() => setMenuOpen(false)}
                >
                  <img
                    src={userAvatar}
                    alt={accountLabel}
                    referrerPolicy="no-referrer"
                    onError={(e) => applyAvatarFallback(e, fallbackAvatar)}
                    className="nav-account-avatar-img"
                  />
                  <span>{accountLabel}</span>
                </Link>
                <button type="button" className="nav-drawer-logout-btn" onClick={handleLogout}>
                  <i className="fas fa-sign-out-alt" /> Sign Out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className={isLoginActive ? 'active' : ''}
                onClick={() => setMenuOpen(false)}
              >
                <i className="fas fa-sign-in-alt" /> Developer Login
              </Link>
            )}
          </li>
        </ul>
      </aside>
    </>
  );
}

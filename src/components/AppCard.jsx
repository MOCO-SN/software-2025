import React from 'react';
import { useNavigate } from 'react-router-dom';

const FALLBACK_ICON = '/assets/no_icon.gif';

export default function AppCard({ app }) {
  const navigate = useNavigate();

  const handleOpen = () => {
    if (!app?.id) return;
    navigate(`/app?id=${encodeURIComponent(app.id)}`);
  };

  return (
    <div
      className="app-card"
      data-id={app.id}
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
    >
      {app.featured && <div className="card-badge">Featured</div>}
      <img
        src={app.iconUrl || FALLBACK_ICON}
        alt={app.name || 'App'}
        className="card-icon"
        loading="lazy"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = FALLBACK_ICON;
        }}
      />
      <div className="card-name">{app.name || 'Untitled'}</div>
      <div className="card-category">
        <i className="fas fa-tag" /> {app.category || 'General'}
      </div>
      <div className="card-footer">
        <div className="card-views">
          <i className="fas fa-eye" /> {app.views || 0}
        </div>
        <div className="card-likes">
          <i className="fas fa-heart" /> {app.likes || 0}
        </div>
      </div>
    </div>
  );
}

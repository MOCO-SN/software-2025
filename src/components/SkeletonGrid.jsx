import React from 'react';

export default function SkeletonGrid({ count = 6 }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div className="skeleton-card" key={idx}>
          <div className="skeleton skeleton-icon" />
          <div className="skeleton skeleton-text" />
          <div className="skeleton skeleton-text short" />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px' }}>
            <div className="skeleton skeleton-text small" />
            <div className="skeleton skeleton-text small" style={{ width: '30%' }} />
          </div>
        </div>
      ))}
    </>
  );
}

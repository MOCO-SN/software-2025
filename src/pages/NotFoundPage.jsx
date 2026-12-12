import React from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';

export default function NotFoundPage() {
  return (
    <Layout searchRedirectPath="/apps">
      <main className="section">
        <div className="container">
          <div className="app-detail-error">
            <i className="fas fa-compass" style={{ fontSize: '48px', color: 'var(--accent)', marginBottom: '16px' }} />
            <h2 style={{ marginBottom: '8px', color: 'var(--text-primary)' }}>Page Not Found</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
              The page you are looking for doesn&apos;t exist on MocoStore.
            </p>
            <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <i className="fas fa-home" /> Back to Home
            </Link>
          </div>
        </div>
      </main>
    </Layout>
  );
}

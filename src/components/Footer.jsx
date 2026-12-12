import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer glass">
      <div className="container footer-inner">
        <div className="footer-brand">
          <div className="footer-logo-row">
            <img src="/icon.gif" alt="MocoStore" className="footer-icon" />
            <span>MocoStore</span>
          </div>
          <p>Discover the best Android apps. Download safely &amp; fast.</p>
          <div className="social-links">
            <a href="https://mocosn.in" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
              <i className="fab fa-github" />
            </a>
            <a href="https://mocosn.in" target="_blank" rel="noopener noreferrer" aria-label="Twitter">
              <i className="fab fa-twitter" />
            </a>
            <a href="https://mocosn.in" target="_blank" rel="noopener noreferrer" aria-label="YouTube">
              <i className="fab fa-youtube" />
            </a>
          </div>
        </div>

        <div className="footer-links">
          <h4>Quick Links</h4>
          <ul>
            <li>
              <Link to="/">Home</Link>
            </li>
            <li>
              <Link to="/apps">All Apps</Link>
            </li>
            <li>
              <Link to="/dashboard">Developer Dashboard</Link>
            </li>
            <li>
              <Link to="/upload">List Your App</Link>
            </li>
            <li>
              <Link to="/bugreport">Bug Report</Link>
            </li>
            <li>
              <Link to="/contact">Contact Us</Link>
            </li>
          </ul>
        </div>

        <div className="footer-credit">
          <p>
            Developed with ❤️ by <strong>Sachin Patel</strong>
          </p>
          <p>EC(VLSI), Bihar Engineering University, Patna</p>
          <p>&copy; 2026 MocoStore. MIT License</p>
        </div>
      </div>
    </footer>
  );
}

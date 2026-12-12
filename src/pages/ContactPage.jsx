import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { contactMessagesRef, onValue, push, set } from '../lib/firebase';
import { updatePageSeo } from '../lib/seo';
import { useToast } from '../context/ToastContext';

export default function ContactPage() {
  const { showToast } = useToast();
  const [messages, setMessages] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    updatePageSeo({
      title: 'Contact Us – MocoStore',
      description: 'Send a message to the MocoStore team or view community messages.',
      canonicalPath: '/contact',
      robots: 'noindex, nofollow',
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onValue(contactMessagesRef, (snapshot) => {
      const list = [];
      snapshot.forEach((child) => {
        list.push({ id: child.key, ...child.val() });
      });
      list.reverse();
      setMessages(list);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      showToast('Please fill all fields!');
      return;
    }

    setSending(true);
    try {
      const msgRef = push(contactMessagesRef);
      await set(msgRef, {
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
        timestamp: Date.now(),
      });
      setName('');
      setEmail('');
      setMessage('');
      setModalOpen(false);
      showToast('Message sent successfully!');
    } catch (err) {
      showToast(`Error: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Layout searchRedirectPath="/apps">
      <main className="section">
        <div className="container">
          <div className="upload-container contact-board">
            <div className="bug-page-header">
              <div>
                <h2>
                  <i className="fas fa-envelope" /> Contact Messages
                </h2>
                <p className="upload-subtitle" style={{ marginBottom: 0 }}>
                  Reach out to the MocoStore team or browse recent community messages.
                </p>
              </div>
              <button type="button" className="btn-pill-sm primary" onClick={() => setModalOpen(true)}>
                <i className="fas fa-paper-plane" /> Contact Us
              </button>
            </div>

            <div className="contact-messages-list">
              {messages.length === 0 ? (
                <div className="bug-empty-state">
                  <i className="fas fa-comments" />
                  <h3>No messages yet</h3>
                  <p>Click &ldquo;Contact Us&rdquo; to send the first message.</p>
                </div>
              ) : (
                messages.map((item) => (
                  <article className="contact-message-card" key={item.id}>
                    <p>
                      <strong>Name:</strong> {item.name}
                    </p>
                    <p>
                      <strong>Email:</strong> {item.email}
                    </p>
                    <p>
                      <strong>Message:</strong> {item.message}
                    </p>
                    <p className="contact-timestamp">
                      {item.timestamp ? new Date(item.timestamp).toLocaleString() : ''}
                    </p>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      <div
        className={`modal-overlay${modalOpen ? ' active' : ''}`}
        aria-hidden={!modalOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget) setModalOpen(false);
        }}
      >
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="contactModalTitle">
          <button
            type="button"
            className="modal-close"
            aria-label="Close contact form"
            onClick={() => setModalOpen(false)}
          >
            <i className="fas fa-times" />
          </button>
          <div className="modal-content">
            <h2 className="modal-name" id="contactModalTitle">
              <i className="fas fa-paper-plane" style={{ color: 'var(--accent)' }} /> Contact Us
            </h2>
            <form className="upload-form" onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="contactName">Your Name *</label>
                <input
                  type="text"
                  id="contactName"
                  placeholder="Your Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="contactEmail">Your Email *</label>
                <input
                  type="email"
                  id="contactEmail"
                  placeholder="Your Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="contactMsg">Your Message *</label>
                <textarea
                  id="contactMsg"
                  rows="4"
                  placeholder="Your Message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={sending}>
                  <i className="fas fa-paper-plane" /> {sending ? 'Sending...' : 'Send Message'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}

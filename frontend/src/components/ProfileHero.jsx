import React, { useState, useEffect } from 'react';
import {
  TELEGRAM_URL,
  TELEGRAM_CHANNEL_HANDLE,
  DISPATCH_CADENCE,
  LAUNCH_DATE_ISO,
  HIGHLIGHTS,
} from '../constants.js';

export default function ProfileHero({
  totalBites = 100,
  onSelectHighlight,
}) {
  const [copySuccess, setCopySuccess] = useState(false);
  const [showQrPopover, setShowQrPopover] = useState(false);

  useEffect(() => {
    if (!showQrPopover) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setShowQrPopover(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showQrPopover]);

  // Calculate real days running from launch date
  const daysRunning = Math.max(
    1,
    Math.floor((Date.now() - new Date(LAUNCH_DATE_ISO).getTime()) / (1000 * 60 * 60 * 24))
  );

  async function handleCopyChannelLink() {
    try {
      await navigator.clipboard.writeText(TELEGRAM_URL);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {}
  }

  return (
    <header className="profile-hero-section">
      <div className="profile-hero-top">
        {/* Profile Avatar with signature neo-brutalist ink ring */}
        <div className="profile-avatar-outer">
          <div className="profile-avatar-inner">
            <img
              src={`${import.meta.env.BASE_URL}bitbytes-logo.jpg`}
              alt="csbites"
              className="profile-avatar-glyph brand-logo-img"
            />
          </div>
        </div>

        {/* Profile Identity & Stats */}
        <div className="profile-info-column">
          <div className="profile-handle-row">
            <h1 className="profile-handle">csbites</h1>
          </div>

          {/* Real stats row (only real numbers) */}
          <div className="profile-stats-row">
            <div className="stat-item">
              <span className="stat-num">{totalBites}</span>
              <span className="stat-label">bites</span>
            </div>
            <div className="stat-item">
              <span className="stat-num">{daysRunning}+</span>
              <span className="stat-label">days running</span>
            </div>
          </div>
        </div>
      </div>

      {/* Human Bio (casual, no buzzwords) */}
      <div className="profile-bio-box">
        <p className="profile-bio-text">
          Bite-sized CS and systems engineering mental models, published when a new lesson passes grounding review.
          Zero corporate fluff — designed for engineering students scrolling between lectures.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="profile-actions-bar">
        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary-follow"
        >
          Follow on Telegram <i className="fa-brands fa-telegram" aria-hidden="true"></i>
        </a>

        <button
          type="button"
          className="btn-secondary-copy"
          onClick={handleCopyChannelLink}
        >
          {copySuccess ? '✓ Copied' : 'Copy link'}
        </button>

        {/* Desktop QR Button (hidden on mobile) */}
        <button
          type="button"
          className="btn-desktop-scan"
          onClick={() => setShowQrPopover(!showQrPopover)}
          aria-label="Show QR code to read on phone"
          aria-expanded={showQrPopover}
        >
          Show QR
        </button>
      </div>

      {/* Centered Desktop QR Modal */}
      {showQrPopover && (
        <div
          className="qr-popover-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-dialog-title"
          onClick={() => setShowQrPopover(false)}
        >
          <div className="qr-popover-card" onClick={(e) => e.stopPropagation()}>
            <div className="qr-popover-header">
              <span id="qr-dialog-title">Scan to read on your phone</span>
              <button
                type="button"
                className="qr-close-btn"
                onClick={() => setShowQrPopover(false)}
                aria-label="Close QR dialog"
              >
                ✕
              </button>
            </div>
            <img
              src={`${import.meta.env.BASE_URL}telegram_qr.png`}
              alt="Telegram Channel QR Code"
              className="qr-popover-image"
              width="160"
              height="160"
            />
            <span className="qr-popover-sub">t.me/csbites</span>
          </div>
        </div>
      )}

      {/* Research Check Schedule Banner */}
      <div className="drop-schedule-banner">
        <span className="cadence-label">{DISPATCH_CADENCE}</span>
      </div>

      {/* Pinned Story Highlights */}
      <div className="highlights-row-strip" aria-label="Pinned Collections">
        {HIGHLIGHTS.map((h) => (
          <button
            key={h.id}
            type="button"
            className="highlight-item-btn"
            onClick={() => onSelectHighlight(h)}
          >
            <div
              className="highlight-ring"
              style={{ borderColor: h.color }}
            >
              <span className="highlight-icon">
                <i className={h.icon} aria-hidden="true"></i>
              </span>
            </div>
            <span className="highlight-title">{h.title}</span>
          </button>
        ))}
      </div>
    </header>
  );
}

import React, { useEffect, useMemo, useState } from 'react';

const MAX_REEL_STEPS = 7;

export default function StreakCelebrationModal({ streakCount = 2, onClose }) {
  const safeCount = Math.max(2, Number(streakCount) || 2);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const reelNumbers = useMemo(() => {
    const start = Math.max(1, safeCount - (MAX_REEL_STEPS - 1));
    const nums = [];
    for (let n = start; n <= safeCount; n++) {
      nums.push(n);
    }
    return nums;
  }, [safeCount]);

  const [rolling, setRolling] = useState(prefersReducedMotion);
  const [settled, setSettled] = useState(prefersReducedMotion);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose?.();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (prefersReducedMotion) return undefined;
    const rollTimer = setTimeout(() => setRolling(true), 70);
    const settleTimer = setTimeout(() => setSettled(true), 780);
    return () => {
      clearTimeout(rollTimer);
      clearTimeout(settleTimer);
    };
  }, [prefersReducedMotion]);

  const finalIndex = Math.max(0, reelNumbers.length - 1);

  return (
    <div
      className="streak-celebration-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="streak-celebration-heading"
      onClick={() => onClose?.()}
    >
      <div
        className={`streak-celebration-card ${settled ? 'is-settled' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Decorative top-right firework bursts */}
        <svg
          className="streak-sparkles-svg"
          viewBox="0 0 140 120"
          fill="none"
          aria-hidden="true"
        >
          <g className="sparkle-rays">
            <line x1="68" y1="14" x2="68" y2="28" />
            <line x1="94" y1="20" x2="85" y2="32" />
            <line x1="112" y1="42" x2="99" y2="48" />
            <line x1="42" y1="22" x2="51" y2="33" />
            <line x1="28" y1="46" x2="40" y2="50" />
            <line x1="106" y1="70" x2="94" y2="66" />
          </g>
          <g className="sparkle-dots">
            <circle cx="80" cy="12" r="2.2" />
            <circle cx="110" cy="28" r="2.5" />
            <circle cx="54" cy="16" r="2" />
            <circle cx="34" cy="34" r="2.2" />
            <circle cx="120" cy="58" r="2.2" />
          </g>
        </svg>

        {/* Bottom-right stylized white-outlined flame */}
        <svg
          className="streak-flame-svg"
          viewBox="0 0 160 175"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="streakFlameFill" x1="80" y1="15" x2="80" y2="170" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF7A2F" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#FF5200" stopOpacity="0.72" />
            </linearGradient>
          </defs>
          {/* Outer glowing flame */}
          <path
            className="streak-flame-outer"
            d="M95 14C96 36 81 51 74 63C66 53 64 41 65 33C42 46 26 71 26 101C26 141 56 168 92 168C128 168 152 141 152 103C152 67 129 36 95 14Z"
            fill="url(#streakFlameFill)"
            stroke="#FFF9F3"
            strokeWidth="7"
            strokeLinejoin="round"
          />
          {/* Nested inner flame silhouette */}
          <path
            className="streak-flame-inner"
            d="M96 103C96 113 89 120 85 125C82 120 81 114 81 110C70 117 63 128 63 141C63 158 76 169 92 169C109 169 121 157 121 140C121 124 111 112 96 103Z"
            fill="none"
            stroke="#FFF9F3"
            strokeWidth="6.5"
            strokeLinejoin="round"
          />
        </svg>

        {/* Left Content Column */}
        <div className="streak-celebration-left">
          <div className="streak-counter-stage">
            {/* Dashed circular burst flash when counter lands */}
            <svg
              className="streak-number-burst"
              viewBox="0 0 110 110"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="55"
                cy="55"
                r="42"
                stroke="#FFF7ED"
                strokeWidth="3"
                strokeDasharray="6 10"
                strokeLinecap="round"
              />
            </svg>

            <div className="streak-odometer-window" aria-live="polite">
              <div
                className="streak-odometer-reel"
                style={{
                  transform: rolling
                    ? `translateY(-${finalIndex * 68}px)`
                    : 'translateY(0px)',
                }}
              >
                {reelNumbers.map((num) => (
                  <span key={num} className="streak-odometer-digit">
                    {num}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <h2 id="streak-celebration-heading" className="streak-celebration-label">
            day streak
          </h2>

          <button
            type="button"
            className="streak-celebration-cta"
            onClick={() => onClose?.()}
            aria-label={`Let's go! Continue ${safeCount} day streak`}
          >
            Let&apos;s go!
          </button>
        </div>
      </div>
    </div>
  );
}

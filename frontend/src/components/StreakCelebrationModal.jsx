import React, { useEffect, useMemo, useRef, useState } from 'react';

const MAX_REEL_STEPS = 7;

export function StreakWidgetCard({
  streakCount = 1,
  variant = 'modal',
  rolling = true,
  settled = true,
  cardRef = null,
  className = '',
  style = undefined,
  onActionClick,
  showActiveTag = false,
  headingId,
}) {
  const safeCount = Math.max(1, Number(streakCount) || 1);
  const stepHeight = variant === 'sidebar' ? 46 : 68;

  const reelNumbers = useMemo(() => {
    const start = Math.max(0, safeCount - (MAX_REEL_STEPS - 1));
    const nums = [];
    for (let n = start; n <= safeCount; n++) {
      nums.push(n);
    }
    return nums;
  }, [safeCount]);

  const finalIndex = Math.max(0, reelNumbers.length - 1);
  const gradId = variant === 'sidebar' ? 'streakFlameFillSidebar' : 'streakFlameFillModal';

  return (
    <div
      ref={cardRef}
      style={style}
      className={`streak-celebration-card ${variant === 'sidebar' ? 'is-sidebar-docked' : ''} ${settled ? 'is-settled' : ''} ${className}`.trim()}
      onClick={variant === 'modal' ? (e) => e.stopPropagation() : undefined}
    >
      {showActiveTag && <span className="streak-tag streak-widget-active-tag">ACTIVE</span>}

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
          <linearGradient id={gradId} x1="80" y1="15" x2="80" y2="170" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF7A2F" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#FF5200" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <path
          className="streak-flame-outer"
          d="M95 14C96 36 81 51 74 63C66 53 64 41 65 33C42 46 26 71 26 101C26 141 56 168 92 168C128 168 152 141 152 103C152 67 129 36 95 14Z"
          fill={`url(#${gradId})`}
          stroke="#FFF9F3"
          strokeWidth="7"
          strokeLinejoin="round"
        />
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
                  ? `translateY(-${finalIndex * stepHeight}px)`
                  : 'translateY(0px)',
              }}
            >
              {reelNumbers.map((num, idx) => (
                <span
                  key={num}
                  className={`streak-odometer-digit ${idx === finalIndex ? 'streak-count-val' : ''}`.trim()}
                >
                  {num}
                </span>
              ))}
            </div>
          </div>
        </div>

        {variant === 'modal' ? (
          <h2 id={headingId} className="streak-celebration-label">
            day streak
          </h2>
        ) : (
          <span className="streak-celebration-label">day streak</span>
        )}

        {variant === 'modal' && (
          <button
            type="button"
            className="streak-celebration-cta"
            onClick={onActionClick}
            aria-label={`Let's go! Continue ${safeCount} day streak`}
          >
            Let&apos;s go!
          </button>
        )}
      </div>
    </div>
  );
}

export default function StreakCelebrationModal({ streakCount = 1, onClose }) {
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const [rolling, setRolling] = useState(prefersReducedMotion);
  const [settled, setSettled] = useState(prefersReducedMotion);
  const [isDocking, setIsDocking] = useState(false);
  const [dockStyle, setDockStyle] = useState(undefined);
  const cardRef = useRef(null);
  const dockingStartedRef = useRef(false);

  function triggerDockToSidebar() {
    if (dockingStartedRef.current) return;
    dockingStartedRef.current = true;

    const targetEl = document.querySelector('.desktop-right-sidebar .sidebar-streak-slot');
    const cardEl = cardRef.current;

    if (!prefersReducedMotion && targetEl && cardEl) {
      const targetRect = targetEl.getBoundingClientRect();
      const cardRect = cardEl.getBoundingClientRect();
      if (targetRect.width > 0 && targetRect.height > 0 && cardRect.width > 0 && cardRect.height > 0) {
        const dx = (targetRect.left + targetRect.width / 2) - (cardRect.left + cardRect.width / 2);
        const dy = (targetRect.top + targetRect.height / 2) - (cardRect.top + cardRect.height / 2);
        const sx = targetRect.width / cardRect.width;
        const sy = targetRect.height / cardRect.height;

        setIsDocking(true);
        setDockStyle({
          transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
        });
        setTimeout(() => {
          onClose?.();
        }, 420);
        return;
      }
    }

    onClose?.();
  }

  const dockRef = useRef(triggerDockToSidebar);
  dockRef.current = triggerDockToSidebar;

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        dockRef.current();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return undefined;
    const rollTimer = setTimeout(() => setRolling(true), 70);
    const settleTimer = setTimeout(() => setSettled(true), 780);
    const autoDockTimer = setTimeout(() => dockRef.current(), 2900);
    return () => {
      clearTimeout(rollTimer);
      clearTimeout(settleTimer);
      clearTimeout(autoDockTimer);
    };
  }, [prefersReducedMotion]);

  return (
    <div
      className={`streak-celebration-backdrop ${isDocking ? 'is-docking' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="streak-celebration-heading"
      onClick={triggerDockToSidebar}
    >
      <StreakWidgetCard
        streakCount={streakCount}
        variant="modal"
        rolling={rolling}
        settled={settled}
        cardRef={cardRef}
        className={isDocking ? 'is-docking' : ''}
        style={dockStyle}
        headingId="streak-celebration-heading"
        onActionClick={triggerDockToSidebar}
      />
    </div>
  );
}

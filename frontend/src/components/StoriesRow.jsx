import React, { useRef, useState, useEffect, useCallback } from 'react';

/**
 * StoryAvatar with a segmented SVG ring and topic icon.
 * Unread = colored track ring; All read = muted ring.
 */
export function StoryAvatar({
  config,
  totalBites = 1,
  unreadCount = 0,
  onClick,
}) {
  const isUnread = unreadCount > 0;
  const segments = Math.max(2, Math.min(18, totalBites));
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const gap = 3;
  const dashLength = Math.max(2, circumference / segments - gap);

  const unreadLabel =
    unreadCount === 1 ? '1 unread bite' : `${unreadCount} unread bites`;
  const buttonAria = isUnread
    ? `${config.label}: ${unreadLabel}`
    : `${config.label}: all bites read`;

  return (
    <button
      type="button"
      className="story-avatar-btn"
      onClick={onClick}
      aria-label={buttonAria}
      title={isUnread ? `${config.label} (${unreadLabel})` : config.label}
    >
      <div className="story-ring-wrapper">
        <svg
          className="story-ring-svg"
          viewBox="0 0 52 52"
          width="52"
          height="52"
          aria-hidden="true"
        >
          <circle
            cx="26"
            cy="26"
            r={radius}
            fill="none"
            stroke="var(--story-ring-bg, #32302C)"
            strokeWidth="2"
          />
          <circle
            cx="26"
            cy="26"
            r={radius}
            fill="none"
            stroke={isUnread ? config.color : 'var(--text-muted)'}
            strokeWidth={isUnread ? '2' : '1.5'}
            strokeDasharray={`${dashLength} ${gap}`}
            strokeLinecap="round"
            transform="rotate(-90 26 26)"
            opacity={isUnread ? '1' : '0.4'}
          />
        </svg>

        {/* Smaller circle with topic icon */}
        <div
          className="story-inner-badge"
          style={{
            borderColor: isUnread ? config.color : 'var(--border-subtle)',
            backgroundColor: isUnread ? config.bgTint : 'var(--bg-surface-secondary)',
          }}
        >
          <span className="story-badge-icon" aria-hidden="true">
            <i className={config.icon || 'fa-solid fa-code'} />
          </span>
        </div>

        {/* Unread count badge with tooltip and aria-label */}
        {isUnread && (
          <span
            className="story-unread-pill"
            style={{ borderColor: config.color }}
            title={unreadLabel}
            aria-label={unreadLabel}
          >
            {unreadCount}
          </span>
        )}
      </div>

      <span className="story-track-label">{config.shortLabel}</span>
    </button>
  );
}

export default function StoriesRow({
  tracksMetadata = [],
  onSelectTrackStory,
}) {
  const stripRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = stripRef.current;
    if (!el) return;

    el.addEventListener('scroll', updateScrollEdges, { passive: true });
    window.addEventListener('resize', updateScrollEdges);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollEdges);
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', updateScrollEdges);
      window.removeEventListener('resize', updateScrollEdges);
      if (ro) ro.disconnect();
    };
  }, [tracksMetadata.length, updateScrollEdges]);

  function handleScrollBy(direction) {
    const el = stripRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction * step,
      behavior: 'smooth',
    });
  }

  return (
    <section className="stories-row-container" aria-label="Topics">
      <div className="stories-viewport">
        {canScrollLeft && (
          <>
            <div className="stories-edge-fade stories-fade-left" aria-hidden="true" />
            <button
              type="button"
              className="stories-scroll-arrow stories-arrow-left"
              onClick={() => handleScrollBy(-1)}
              aria-label="Scroll topics left"
              title="Scroll topics left"
            >
              <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
            </button>
          </>
        )}

        <div ref={stripRef} className="stories-scroll-strip">
          {tracksMetadata.map(({ trackName, config, totalBites, unreadCount }, idx) => (
            <StoryAvatar
              key={trackName}
              config={config}
              totalBites={totalBites}
              unreadCount={unreadCount}
              onClick={() => onSelectTrackStory(trackName, idx)}
            />
          ))}
        </div>

        {canScrollRight && (
          <>
            <div className="stories-edge-fade stories-fade-right" aria-hidden="true" />
            <button
              type="button"
              className="stories-scroll-arrow stories-arrow-right"
              onClick={() => handleScrollBy(1)}
              aria-label="Scroll topics right"
              title="Scroll topics right"
            >
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
          </>
        )}
      </div>
    </section>
  );
}

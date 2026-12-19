import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getProgress } from '../services/readerAuth.js';
import {
  getGuestActivityByDate,
  getReadPostIds,
  getUserTimeZone,
  prevCalendarDay,
  toLocalDateString,
} from '../utils/storage.js';
import { getTrackConfig } from '../constants.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function computeLongestStreak(activityByDate = {}, currentStreak = 0) {
  const activeDates = Object.keys(activityByDate)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number(activityByDate[d]) > 0)
    .sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of activeDates) {
    if (prev && prevCalendarDay(d) === prev) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }
  return Math.max(best, Number(currentStreak) || 0);
}

function buildDecemberDemoProgress(year, tz) {
  const pad = (n) => `${year}-12-${String(n).padStart(2, '0')}`;
  const activityByDate = {
    [pad(2)]: 1,
    [pad(3)]: 2,
    [pad(5)]: 1,
    [pad(8)]: 3,
    [pad(9)]: 1,
    [pad(12)]: 2,
    [pad(14)]: 4,
    [pad(18)]: 1,
    [pad(19)]: 2,
    [pad(20)]: 3,
    [pad(21)]: 2,
    [pad(22)]: 1,
    [pad(23)]: 2,
  };
  const totalReads = Object.values(activityByDate).reduce((sum, n) => sum + n, 0);
  const longestStreak = computeLongestStreak(activityByDate, 6);
  return {
    activityByDate,
    readPostIds: [],
    totalReads,
    currentStreak: 6,
    longestStreak,
    preferences: { timezone: tz },
  };
}

export default function CalendarView({ allPosts = [], onSelectPost, currentUser = null, streakData = { count: 0 } }) {
  const isDemoMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('demo') === '1';
  }, []);

  const [loading, setLoading] = useState(Boolean(currentUser) && !isDemoMode);
  const [progressData, setProgressData] = useState(null);
  const [currentMonthDate, setCurrentMonthDate] = useState(() => {
    const now = new Date();
    return isDemoMode ? new Date(now.getFullYear(), 11, 1) : now;
  });
  const [selectedDateStr, setSelectedDateStr] = useState(null);
  const gridRef = useRef(null);

  useEffect(() => {
    if (isDemoMode) {
      // Purely in-memory December sample data: never write to storage or call the server
      const tz = getUserTimeZone();
      setProgressData(buildDecemberDemoProgress(new Date().getFullYear(), tz));
      setLoading(false);
      return;
    }

    if (!currentUser) {
      // Guest mode: read strictly from local storage with zero network requests
      const activityByDate = getGuestActivityByDate();
      const readPostIds = Array.from(getReadPostIds());
      const currentStreak = streakData?.count ?? 0;
      setProgressData({
        activityByDate,
        readPostIds,
        totalReads: readPostIds.length,
        currentStreak,
        longestStreak: computeLongestStreak(activityByDate, currentStreak),
        preferences: { timezone: getUserTimeZone() },
      });
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    getProgress()
      .then((res) => {
        if (mounted && res && res.progress) {
          setProgressData(res.progress);
        }
      })
      .catch((err) => console.warn('[CalendarView] Failed to load progress:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, [currentUser, streakData?.count, isDemoMode]);

  const tz = progressData?.preferences?.timezone || 'Asia/Kolkata';
  const activityByDate = progressData?.activityByDate || {};

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth(); // 0-indexed

  // Format month name (e.g. "November 2026")
  const monthTitle = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(currentMonthDate);
  }, [currentMonthDate]);

  // Today string in user tz
  const todayStr = useMemo(() => {
    return new Date().toLocaleDateString('en-CA', { timeZone: tz });
  }, [tz]);

  // Generate calendar days for the current month
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const totalDays = lastDayOfMonth.getDate();
    // Monday is index 0 in our week: Sunday (0) becomes 6, Monday (1) becomes 0
    let startDayOfWeek = firstDayOfMonth.getDay() - 1;
    if (startDayOfWeek === -1) startDayOfWeek = 6;

    const days = [];

    // Leading padding days from previous month
    for (let i = 0; i < startDayOfWeek; i++) {
      days.push({ empty: true, key: `empty-${i}` });
    }

    // Days of current month
    for (let day = 1; day <= totalDays; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const readCount = activityByDate[dateStr] || 0;

      let level = 0;
      if (readCount >= 3) level = 3;
      else if (readCount >= 1) level = 1;

      days.push({
        empty: false,
        day,
        dateStr,
        readCount,
        level,
        isToday: dateStr === todayStr,
        key: dateStr,
      });
    }

    return days;
  }, [year, month, activityByDate, todayStr]);

  // Posts published on the currently selected day in the user's timezone
  const postsOnSelectedDay = useMemo(() => {
    if (!selectedDateStr || !allPosts || allPosts.length === 0) return [];
    return allPosts.filter((p) => {
      if (!p || !p.date) return false;
      const postDateStr = toLocalDateString(p.date, tz);
      return postDateStr === selectedDateStr;
    });
  }, [selectedDateStr, allPosts, tz]);

  function handlePrevMonth() {
    setCurrentMonthDate(new Date(year, month - 1, 1));
    setSelectedDateStr(null);
  }

  function handleNextMonth() {
    setCurrentMonthDate(new Date(year, month + 1, 1));
    setSelectedDateStr(null);
  }

  function handleTodayShortcut() {
    setCurrentMonthDate(new Date());
    setSelectedDateStr(todayStr);
  }

  // Keyboard navigation for accessible grid
  function handleKeyDown(e, dayObj, index) {
    if (dayObj.empty) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedDateStr(dayObj.dateStr);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusDay(index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusDay(index - 1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusDay(index + 7);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusDay(index - 7);
    }
  }

  function focusDay(targetIdx) {
    const buttons = gridRef.current?.querySelectorAll('button.calendar-day-btn');
    if (buttons && buttons[targetIdx]) {
      buttons[targetIdx].focus();
    }
  }

  if (loading) {
    return (
      <div className="calendar-loading-skeleton" aria-busy="true" aria-label="Loading reading calendar">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-grid" />
      </div>
    );
  }

  return (
    <div className="calendar-feature-root">
      {isDemoMode && (
        <div className="calendar-demo-banner">
          <span className="calendar-demo-chip">Demo data</span>
          <span className="calendar-demo-note">Showing sample December reading activity (in-memory only).</span>
        </div>
      )}

      {/* Metrics Banner */}
      <div className="calendar-metrics-strip">
        <div className="metric-box">
          <span className="metric-num">🔥 {progressData?.currentStreak || 0}</span>
          <span className="metric-label">day streak</span>
        </div>
        <div className="metric-box">
          <span className="metric-num">⚡ {progressData?.longestStreak || 0}</span>
          <span className="metric-label">longest streak</span>
        </div>
        <div className="metric-box">
          <span className="metric-num">📚 {progressData?.totalReads || 0}</span>
          <span className="metric-label">bites completed</span>
        </div>
      </div>

      {/* Calendar Card */}
      <div className="calendar-card">
        {/* Month Navigation Header */}
        <div className="calendar-month-header">
          <button
            type="button"
            className="calendar-nav-btn"
            onClick={handlePrevMonth}
            aria-label="Previous month"
          >
            ←
          </button>
          <div className="calendar-month-title-wrap">
            <h3 className="calendar-month-title">{monthTitle}</h3>
            <button
              type="button"
              className="calendar-today-btn"
              onClick={handleTodayShortcut}
            >
              Today
            </button>
          </div>
          <button
            type="button"
            className="calendar-nav-btn"
            onClick={handleNextMonth}
            aria-label="Next month"
          >
            →
          </button>
        </div>

        {/* Days of Week Row */}
        <div className="calendar-weekdays-row" aria-hidden="true">
          {WEEKDAYS.map((w) => (
            <span key={w} className="calendar-weekday-label">
              {w}
            </span>
          ))}
        </div>

        {/* Days Grid */}
        <div
          ref={gridRef}
          className="calendar-days-grid"
          role="grid"
          aria-label={`${monthTitle} Reading Activity`}
        >
          {calendarDays.map((d, idx) => {
            if (d.empty) {
              return <div key={d.key} className="calendar-day-empty" role="gridcell" aria-hidden="true" />;
            }

            const isSelected = selectedDateStr === d.dateStr;
            const intensityClass = `activity-level-${d.level}`;
            const todayClass = d.isToday ? 'is-today' : '';
            const selectedClass = isSelected ? 'is-selected' : '';

            return (
              <button
                key={d.key}
                type="button"
                role="gridcell"
                className={`calendar-day-btn ${intensityClass} ${todayClass} ${selectedClass}`}
                onClick={() => setSelectedDateStr(d.dateStr)}
                onKeyDown={(e) => handleKeyDown(e, d, idx)}
                aria-label={`${d.day} ${monthTitle}, ${d.readCount} post${d.readCount === 1 ? '' : 's'} read`}
                aria-selected={isSelected}
              >
                <span className="day-number">{d.day}</span>
                {d.readCount > 0 && <span className="activity-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="calendar-legend-bar" aria-hidden="true">
          <span className="legend-label">Less</span>
          <span className="legend-cell activity-level-0" />
          <span className="legend-cell activity-level-1" />
          <span className="legend-cell activity-level-3" />
          <span className="legend-label">More</span>
        </div>
      </div>

      {/* Selected Day Details */}
      {selectedDateStr && (
        <div className="calendar-day-detail-drawer" role="region" aria-label="Selected day notes">
          <div className="detail-drawer-header">
            <h4>
              Published on this day{' '}
              <span className="drawer-date-label">
                (
                {new Date(selectedDateStr + 'T12:00:00Z').toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
                )
              </span>
            </h4>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => setSelectedDateStr(null)}
              aria-label="Close day detail"
            >
              ✕
            </button>
          </div>

          {postsOnSelectedDay.length > 0 ? (
            <div className="drawer-posts-list">
              {postsOnSelectedDay.map((post) => {
                const trackCfg = getTrackConfig(post.track);
                return (
                  <div key={post.id} className="drawer-post-card">
                    <span
                      className="drawer-track-badge"
                      style={{ backgroundColor: trackCfg.bgTint, color: trackCfg.color }}
                    >
                      {trackCfg.shortLabel}
                    </span>
                    <strong className="drawer-post-title">{post.title}</strong>
                    <button
                      type="button"
                      className="drawer-view-btn"
                      onClick={() => onSelectPost && onSelectPost(post.id)}
                    >
                      Open Note →
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="drawer-empty-text">
              {activityByDate[selectedDateStr]
                ? `${activityByDate[selectedDateStr]} bite(s) completed on this day.`
                : 'No reading activity recorded for this day.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

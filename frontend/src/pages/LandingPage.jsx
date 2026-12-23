import React, { useState, useEffect, useMemo, useRef } from 'react';
import { normalizeTrack, getTrackConfig, TRACK_CONFIG } from '../constants.js';
import { isPostNew } from '../utils/slideParser.js';
import {
  getLikedPostIds,
  togglePostLike,
  getSavedPostIds,
  togglePostSave,
  getReadPostIds,
  markPostAsRead,
  getStreakData,
  getCelebratedStreakDate,
  markStreakCelebratedToday,
  toLocalDateString,
  getStoredTheme,
  setStoredTheme,
  getStoredAvatar,
  setStoredAvatar,
  isDemoMode as checkDemoMode,
  buildDecemberDemoProgress,
  getUserTimeZone,
} from '../utils/storage.js';
import { updatePreferences } from '../services/readerAuth.js';

import StickyTopBar from '../components/StickyTopBar.jsx';
import ProfileHero from '../components/ProfileHero.jsx';
import StoriesRow from '../components/StoriesRow.jsx';
import StoryViewer from '../components/StoryViewer.jsx';
import PostCard from '../components/PostCard.jsx';
import ExploreGrid from '../components/ExploreGrid.jsx';
import SavedView from '../components/SavedView.jsx';
import ProfileView from '../components/ProfileView.jsx';
import BottomTabBar from '../components/BottomTabBar.jsx';
import { DesktopLeftRail, DesktopRightSidebar } from '../components/DesktopNavAndSidebar.jsx';
import PostDetailModal from '../components/PostDetailModal.jsx';
import StreakCelebrationModal from '../components/StreakCelebrationModal.jsx';

const INITIAL_PAGE_SIZE = 8;
const PAGE_STEP = 8;

export default function LandingPage({
  searchInputRef,
  onGoToOperator,
  currentUser = null,
  onOpenAuth,
  onLogout,
  onDeleteAccount,
}) {
  const [feedPosts, setFeedPosts] = useState([]);
  const [idAliases, setIdAliases] = useState({});
  const [feedLoading, setFeedLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('feed');
  const [savedSection, setSavedSection] = useState('saved');
  const [visibleCount, setVisibleCount] = useState(INITIAL_PAGE_SIZE);

  const demoMode = useMemo(() => checkDemoMode(), []);
  const demoProgress = useMemo(
    () => (demoMode ? buildDecemberDemoProgress(new Date().getFullYear(), getUserTimeZone()) : null),
    [demoMode]
  );

  // Storage states
  const [likedSet, setLikedSet] = useState(() => getLikedPostIds());
  const [savedSet, setSavedSet] = useState(() => getSavedPostIds());
  const [readSet, setReadSet] = useState(() => getReadPostIds());
  const [streakData, setStreakData] = useState(() => getStreakData());
  const [currentTheme, setCurrentTheme] = useState(() => getStoredTheme());
  const [currentAvatar, setCurrentAvatar] = useState(() => getStoredAvatar());

  // Active Story Viewer
  const [activeStoryTrack, setActiveStoryTrack] = useState(null);

  // Active Post Modal (Explore grid or deep-link)
  const [activePostId, setActivePostId] = useState(() => {
    return window.location.hash.startsWith('#p/') ? window.location.hash.slice(3) : null;
  });
  const [celebratingStreakCount, setCelebratingStreakCount] = useState(null);
  const demoCelebratedRef = useRef(false);

  const loadMoreSentinelRef = useRef(null);

  // Apply theme class to document body / root (skip persisting in ?demo=1 mode)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
    if (!demoMode) {
      setStoredTheme(currentTheme);
    }
  }, [currentTheme, demoMode]);

  function handleToggleTheme() {
    setCurrentTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }

  function handleSelectAvatar(avatarId) {
    setCurrentAvatar(avatarId);
    if (!demoMode) {
      setStoredAvatar(avatarId);
      if (currentUser) {
        updatePreferences({ avatar: avatarId }).catch(() => {});
      }
    }
  }

  // Load feed.json
  useEffect(() => {
    setFeedLoading(true);
    const feedUrl = `${import.meta.env.BASE_URL}feed.json`.replace(/^\.\/\//, './');
    fetch(feedUrl)
      .then((res) => {
        if (!res.ok) {
          return fetch('/feed.json').then((r) => (r.ok ? r.json() : null));
        }
        return res.json();
      })
      .then((data) => {
        if (data && Array.isArray(data.posts)) {
          setFeedPosts(data.posts);
          setIdAliases(data.id_aliases && typeof data.id_aliases === 'object' ? data.id_aliases : {});
        }
      })
      .catch((err) => {
        console.warn('Could not load feed.json:', err);
      })
      .finally(() => {
        setFeedLoading(false);
      });
  }, []);

  // Listen for hash changes (#p/<id>)
  useEffect(() => {
    function handleHashChange() {
      const hash = window.location.hash;
      if (hash.startsWith('#p/')) {
        setActivePostId(hash.slice(3));
      } else if (!hash.startsWith('#operator')) {
        setActivePostId(null);
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Sync post-read events and server/logout storage updates reactively without reload
  useEffect(() => {
    function handlePostRead(e) {
      if (e.detail?.postId) {
        setReadSet(new Set(getReadPostIds()));
        setStreakData(getStreakData());
      }
    }
    function handleProgressSynced() {
      setLikedSet(new Set(getLikedPostIds()));
      setSavedSet(new Set(getSavedPostIds()));
      setReadSet(new Set(getReadPostIds()));
      setStreakData(getStreakData());
      setCurrentTheme(getStoredTheme());
      setCurrentAvatar(getStoredAvatar());
    }
    window.addEventListener('bitbytes:post-read', handlePostRead);
    window.addEventListener('bitbytes:progress-synced', handleProgressSynced);
    return () => {
      window.removeEventListener('bitbytes:post-read', handlePostRead);
      window.removeEventListener('bitbytes:progress-synced', handleProgressSynced);
    };
  }, []);

  // Show the streak celebration animation from Day 1 onwards
  useEffect(() => {
    if (demoProgress && demoProgress.currentStreak >= 1) {
      if (!demoCelebratedRef.current) {
        demoCelebratedRef.current = true;
        setCelebratingStreakCount(demoProgress.currentStreak);
      }
      return;
    }

    const activeCount = Number(streakData?.count) || 0;
    if (activeCount < 1) return;

    const todayStr = toLocalDateString();
    if (getCelebratedStreakDate() !== todayStr) {
      markStreakCelebratedToday(todayStr);
      setCelebratingStreakCount(activeCount);
    }
  }, [demoProgress, streakData?.count]);

  // Infinite scroll intersection observer for vertical feed
  useEffect(() => {
    if (activeTab !== 'feed') return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => Math.min(feedPosts.length, prev + PAGE_STEP));
        }
      },
      { rootMargin: '400px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, feedPosts.length]);

  // Canonicalize legacy post IDs so old likes, saves, reads, and deep links survive deduplication
  const resolveId = (id) => (id && idAliases[id]) ? idAliases[id] : id;
  const canonicalLikedSet = useMemo(() => new Set(Array.from(likedSet).map(resolveId)), [likedSet, idAliases]);
  const canonicalSavedSet = useMemo(() => new Set(Array.from(savedSet).map(resolveId)), [savedSet, idAliases]);
  const canonicalReadSet = useMemo(() => new Set(Array.from(readSet).map(resolveId)), [readSet, idAliases]);

  const displayStreakData = useMemo(
    () => (demoProgress ? { count: demoProgress.currentStreak } : streakData),
    [demoProgress, streakData]
  );
  const displayReadCount = demoProgress ? demoProgress.totalReads : canonicalReadSet.size;

  // Compute track metadata for Story avatars with unread counts
  const tracksMetadata = useMemo(() => {
    const keys = Object.keys(TRACK_CONFIG);
    return keys.map((trackName) => {
      const cfg = TRACK_CONFIG[trackName];
      const postsInTrack = feedPosts.filter(
        (p) => normalizeTrack(p.track) === trackName
      );
      const totalBites = postsInTrack.length;
      const unreadCount = postsInTrack.filter((p) => !canonicalReadSet.has(p.id)).length;

      return {
        trackName,
        config: cfg,
        totalBites: Math.max(1, totalBites),
        unreadCount,
        posts: postsInTrack,
      };
    });
  }, [feedPosts, canonicalReadSet]);

  // Find active modal post (resolving legacy IDs via id_aliases)
  const modalPost = useMemo(() => {
    if (!activePostId || feedPosts.length === 0) return null;
    const targetId = resolveId(activePostId);
    return (
      feedPosts.find(
        (p) => p.id === targetId || p.id === activePostId || p.id.startsWith(`${targetId}_`) || p.id.startsWith(`${activePostId}_`)
      ) || null
    );
  }, [activePostId, feedPosts, idAliases]);

  // Saved, Liked, and Read posts lists
  const savedPosts = useMemo(() => {
    return feedPosts.filter((p) => canonicalSavedSet.has(p.id));
  }, [feedPosts, canonicalSavedSet]);

  const likedPosts = useMemo(() => {
    return feedPosts.filter((p) => canonicalLikedSet.has(p.id));
  }, [feedPosts, canonicalLikedSet]);

  const readPosts = useMemo(() => {
    const realReads = feedPosts.filter((p) => canonicalReadSet.has(p.id));
    if (demoProgress && realReads.length === 0) {
      return feedPosts.slice(0, Math.min(displayReadCount, feedPosts.length));
    }
    return realReads;
  }, [feedPosts, canonicalReadSet, demoProgress, displayReadCount]);

  // Handlers for likes and saves (purely in-memory during ?demo=1)
  function handleToggleLike(postId) {
    if (demoMode) {
      setLikedSet((prev) => {
        const next = new Set(prev);
        if (next.has(postId)) next.delete(postId);
        else next.add(postId);
        return next;
      });
      return;
    }
    togglePostLike(postId);
    setLikedSet(new Set(getLikedPostIds()));
  }

  function handleToggleSave(postId) {
    if (demoMode) {
      setSavedSet((prev) => {
        const next = new Set(prev);
        if (next.has(postId)) next.delete(postId);
        else next.add(postId);
        return next;
      });
      return;
    }
    togglePostSave(postId);
    setSavedSet(new Set(getSavedPostIds()));
  }

  // Story selector
  function handleSelectTrackStory(trackName) {
    const trackData = tracksMetadata.find((t) => t.trackName === trackName);
    if (trackData && trackData.posts.length > 0) {
      setActiveStoryTrack(trackData);
    }
  }

  // Highlight collection clicked
  function handleSelectHighlight(highlight) {
    // Switch to Explore with filtered query or jump to first matching track
    const matching = feedPosts.filter((p) =>
      highlight.tracks.includes(normalizeTrack(p.track))
    );
    if (matching.length > 0) {
      setActivePostId(matching[0].id);
      window.location.hash = `#p/${matching[0].id}`;
    }
  }

  // Surprise Me: Jump to a random unread bite
  function handleSurpriseMe() {
    const unread = feedPosts.filter((p) => !canonicalReadSet.has(p.id));
    const pool = unread.length > 0 ? unread : feedPosts;
    if (pool.length === 0) return;
    const randomPick = pool[Math.floor(Math.random() * pool.length)];
    setActivePostId(randomPick.id);
    window.location.hash = `#p/${randomPick.id}`;
    markPostAsRead(randomPick.id);
  }

  function handleOpenPostInFeed(postId) {
    setActivePostId(postId);
    window.location.hash = `#p/${postId}`;
  }

  function handleCloseModal() {
    setActivePostId(null);
    if (window.location.hash.startsWith('#p/')) {
      window.location.hash = '';
    }
  }

  function handleGoHome() {
    setActiveTab('feed');
    setActiveStoryTrack(null);
    setActivePostId(null);
    if (window.location.hash.startsWith('#p/')) {
      window.location.hash = '';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenCollection(section = 'saved') {
    setSavedSection(section);
    setActiveTab('saved');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectTab(tab) {
    if (tab === 'feed') {
      handleGoHome();
      return;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="instagram-layout-root">
      {/* Sticky Mobile Topbar */}
      <StickyTopBar
        currentTheme={currentTheme}
        onToggleTheme={handleToggleTheme}
        currentUser={currentUser}
        onOpenAuth={onOpenAuth}
        onLogoClick={handleGoHome}
      />

      {/* Main 3-Column Desktop Grid Layout */}
      <div className="instagram-desktop-grid">
        {/* Column 1: Desktop Left Navigation Rail */}
        <DesktopLeftRail
          activeTab={activeTab}
          onTabChange={handleSelectTab}
          onLogoClick={handleGoHome}
          savedCount={savedPosts.length}
          currentTheme={currentTheme}
          onToggleTheme={handleToggleTheme}
          currentUser={currentUser}
          onOpenAuth={onOpenAuth}
          onGoToOperator={onGoToOperator}
        />

        {/* Column 2: Centered 470px Mobile-First Content Column */}
        <main className="instagram-center-column">
          {/* TAB 1: HOME FEED */}
          {activeTab === 'feed' && (
            <div className="feed-tab-view">
              {/* Profile Header Hero */}
              <ProfileHero
                totalBites={feedPosts.length}
                onSelectHighlight={handleSelectHighlight}
              />

              {/* Tracks as Circular Stories Row */}
              <StoriesRow
                tracksMetadata={tracksMetadata}
                onSelectTrackStory={handleSelectTrackStory}
              />

              {/* Feed Divider */}
              <div className="feed-section-divider">
                <span className="divider-line" />
                <span className="divider-label">Latest bites</span>
                <span className="divider-line" />
              </div>

              {/* Vertical Carousel Feed */}
              {feedLoading ? (
                <div className="feed-loading-state">
                  <div className="loading-spinner" />
                  <span>Loading engineering notes...</span>
                </div>
              ) : (
                <div className="vertical-feed-stream">
                  {feedPosts.slice(0, visibleCount).map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      isLiked={canonicalLikedSet.has(post.id)}
                      isSaved={canonicalSavedSet.has(post.id)}
                      isNew={isPostNew(post)}
                      onToggleLike={handleToggleLike}
                      onToggleSave={handleToggleSave}
                    />
                  ))}

                  {/* Infinite Scroll Sentinel */}
                  <div ref={loadMoreSentinelRef} className="scroll-sentinel" />

                  {/* End of Feed Banner */}
                  {visibleCount >= feedPosts.length && feedPosts.length > 0 && (
                    <div className="all-caught-up-banner">
                      <span className="check-glyph">✓</span>
                      <h4>You're all caught up!</h4>
                      <p>
                        You've scrolled through all {feedPosts.length} production notes.
                        New bites are published when a researched lesson passes grounding review.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: EXPLORE (3-Column Grid + Search) */}
          {activeTab === 'explore' && (
            <ExploreGrid
              posts={feedPosts}
              likedSet={canonicalLikedSet}
              readSet={canonicalReadSet}
              searchInputRef={searchInputRef}
              onSelectPost={(id) => {
                setActivePostId(id);
                window.location.hash = `#p/${id}`;
              }}
            />
          )}

          {/* TAB 3: SAVED, LIKED & READ LIBRARY */}
          {activeTab === 'saved' && (
            <SavedView
              activeSection={savedSection}
              onSectionChange={setSavedSection}
              savedPosts={savedPosts}
              likedPosts={likedPosts}
              readPosts={readPosts}
              likedSet={canonicalLikedSet}
              savedSet={canonicalSavedSet}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onGoToFeed={handleGoHome}
            />
          )}

          {/* TAB 4: VISITOR PROFILE & STATS */}
          {activeTab === 'profile' && (
            <ProfileView
              totalBites={feedPosts.length}
              streakData={displayStreakData}
              readCount={displayReadCount}
              savedCount={savedPosts.length}
              likedCount={canonicalLikedSet.size}
              demoProgress={demoProgress}
              currentTheme={currentTheme}
              currentAvatar={currentAvatar}
              onSelectAvatar={handleSelectAvatar}
              currentUser={currentUser}
              onOpenAuth={onOpenAuth}
              allPosts={feedPosts}
              onToggleTheme={handleToggleTheme}
              onSurpriseMe={handleSurpriseMe}
              onGoToOperator={onGoToOperator}
              onLogout={onLogout}
              onDeleteAccount={onDeleteAccount}
              onOpenCollection={handleOpenCollection}
              onSelectPost={(id) => {
                setActivePostId(id);
                window.location.hash = `#p/${id}`;
              }}
            />
          )}
        </main>

        {/* Column 3: Desktop Right Utility Sidebar */}
        <DesktopRightSidebar
          streakData={displayStreakData}
          totalBites={feedPosts.length}
          readCount={displayReadCount}
          onSurpriseMe={handleSurpriseMe}
          isCelebratingStreak={Boolean(celebratingStreakCount && !modalPost && !activeStoryTrack)}
        />
      </div>

      {/* Mobile Sticky Bottom Tab Bar */}
      <BottomTabBar
        activeTab={activeTab}
        onTabChange={handleSelectTab}
        savedCount={savedPosts.length}
      />

      {/* Full-Screen Stories Modal Viewer */}
      {activeStoryTrack && (
        <StoryViewer
          trackName={activeStoryTrack.trackName}
          posts={activeStoryTrack.posts}
          onClose={() => setActiveStoryTrack(null)}
          onOpenPostInFeed={handleOpenPostInFeed}
        />
      )}

      {/* Post Detail Modal (when opening from Explore Grid or #p/<id>) */}
      {modalPost && (
        <PostDetailModal
          post={modalPost}
          isLiked={canonicalLikedSet.has(modalPost.id)}
          isSaved={canonicalSavedSet.has(modalPost.id)}
          onClose={handleCloseModal}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
        />
      )}

      {/* Day 2+ Returning Streak Counter Celebration */}
      {celebratingStreakCount && !modalPost && !activeStoryTrack && (
        <StreakCelebrationModal
          streakCount={celebratingStreakCount}
          onClose={() => {
            setCelebratingStreakCount(null);
            if (!demoMode) {
              markStreakCelebratedToday();
            }
          }}
        />
      )}
    </div>
  );
}

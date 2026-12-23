import React from 'react';
import PostCard from './PostCard.jsx';
import { isPostNew } from '../utils/slideParser.js';

const SECTION_META = {
  saved: {
    label: 'Saved',
    title: 'Saved Bites',
    singular: 'bookmarked concept',
    plural: 'bookmarked concepts',
    icon: 'fa-regular fa-bookmark',
    emptyTitle: 'Nothing saved yet.',
    emptyBody: "Go bookmark something you'll pretend to revise later.",
  },
  liked: {
    label: 'Liked',
    title: 'Liked Bites',
    singular: 'liked concept',
    plural: 'liked concepts',
    icon: 'fa-regular fa-heart',
    emptyTitle: 'Nothing liked yet.',
    emptyBody: 'Double-tap a slide or tap the heart icon on notes you want to revisit.',
  },
  read: {
    label: 'Read',
    title: 'Read Bites',
    singular: 'completed bite',
    plural: 'completed bites',
    icon: 'fa-solid fa-book-open',
    emptyTitle: 'No bites read yet.',
    emptyBody: 'Swipe past the cover slide of any bite to mark it as read and build your streak.',
  },
};

export default function SavedView({
  activeSection = 'saved',
  onSectionChange,
  savedPosts = [],
  likedPosts = [],
  readPosts = [],
  likedSet = new Set(),
  savedSet = new Set(),
  onToggleLike,
  onToggleSave,
  onGoToFeed,
}) {
  const safeSection = SECTION_META[activeSection] ? activeSection : 'saved';
  const meta = SECTION_META[safeSection];

  const postsBySection = {
    saved: savedPosts,
    liked: likedPosts,
    read: readPosts,
  };
  const visiblePosts = postsBySection[safeSection] || [];

  return (
    <section className="saved-feed-container" aria-label="Saved, Liked, and Read Bites">
      <div className="saved-section-tabs" role="tablist" aria-label="Your collections">
        {(['saved', 'liked', 'read']).map((key) => {
          const item = SECTION_META[key];
          const count = (postsBySection[key] || []).length;
          const isSelected = safeSection === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`saved-section-pill ${isSelected ? 'is-active' : ''}`}
              onClick={() => onSectionChange?.(key)}
            >
              <i className={item.icon} aria-hidden="true"></i>
              <span>{item.label}</span>
              <span className="saved-pill-count">{count}</span>
            </button>
          );
        })}
      </div>

      {visiblePosts.length === 0 ? (
        <div className="saved-empty-container">
          <div className="saved-empty-card">
            <span className="saved-empty-emoji">
              <i className={`${meta.icon} theme-icon`} aria-hidden="true"></i>
            </span>
            <h2 className="saved-empty-title">{meta.emptyTitle}</h2>
            <p className="saved-empty-body">{meta.emptyBody}</p>
            <button
              type="button"
              className="btn-browse-feed"
              onClick={onGoToFeed}
            >
              Browse Feed →
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="saved-header-banner">
            <div>
              <h2 className="saved-title">{meta.title}</h2>
              <span className="saved-count">
                {visiblePosts.length} {visiblePosts.length === 1 ? meta.singular : meta.plural}
              </span>
            </div>
          </div>

          <div className="saved-posts-list">
            {visiblePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                isLiked={likedSet.has(post.id)}
                isSaved={savedSet.has(post.id)}
                isNew={isPostNew(post)}
                onToggleLike={onToggleLike}
                onToggleSave={onToggleSave}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

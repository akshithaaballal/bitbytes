import React from 'react';

export const PIXEL_AVATARS = [
  { id: 'user', label: 'User' },
  { id: 'ghost', label: 'Ghost' },
  { id: 'fish', label: 'Fish' },
  { id: 'bug', label: 'Bug' },
  { id: 'flower', label: 'Flower' },
  { id: 'mushroom', label: 'Mushroom' },
  { id: 'skull', label: 'Skull' },
];

const PIXEL_PATHS = {
  // 16x16 retro pixel art silhouettes (even-odd cutouts for eyes/spots)
  user:
    'M6 2h4v1h1v3h-1v1H6V6H5V3h1V2z' +
    'M4 9h8v1h1v4H3v-4h1V9z',
  ghost:
    'M5 2h6v1h2v2h1v9h-2v-2h-1v2H9v-2H7v2H5v-2H4v2H2V5h1V3h2V2z' +
    'M5 5h2v2H5V5zm4 0h2v2H9V5z',
  fish:
    'M6 4h5v1h2v1h2v4h-2v1h-2v1H6v-1H5v-1H4v1H2v1H1V9h1V7H1V4h1v1h2v1h1V5h1V4z' +
    'M10 6h2v2h-2V6z',
  bug:
    'M4 2h1v2H4V2zm7 0h1v2h-1V2z' +
    'M5 4h6v2h1v1h2v1h-2v2h2v1h-2v1h2v1h-2v1h-1v1H5v-1H4v-1H2v-1h2v-1H2v-1h2V8H2V7h2V6h1V4z' +
    'M7 6h2v8H7V6z',
  flower:
    'M6 1h4v3h3v4h-3v2H6V8H3V4h3V1z' +
    'M7 4h2v2H7V4z' +
    'M7 10h2v5H7v-5z' +
    'M4 11h3v2H4v-2zm5 1h3v2H9v-2z',
  mushroom:
    'M5 2h6v1h2v2h1v4H2V5h1V3h2V2z' +
    'M5 4h2v2H5V4zm4 1h2v2H9V5z' +
    'M5 10h6v4H5v-4z',
  skull:
    'M5 2h6v1h2v2h1v5h-2v2h-1v2H9v-2H8v2H7v-2H5v-2H4v-2H2V5h1V3h2V2z' +
    'M4 5h3v3H4V5zm5 0h3v3H9V5zM7 9h2v2H7V9z',
};

export function PixelAvatar({ name = 'user', size = 24, className = '' }) {
  const safeName = PIXEL_PATHS[name] ? name : 'user';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pixel-avatar-svg ${className}`.trim()}
    >
      <path fillRule="evenodd" d={PIXEL_PATHS[safeName]} />
    </svg>
  );
}

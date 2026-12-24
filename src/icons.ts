export type IconName =
  | 'work'
  | 'office'
  | 'people'
  | 'divisions'
  | 'more'
  | 'info'
  | 'plus'
  | 'minus'
  | 'resetView'
  | 'close'
  | 'warning'
  | 'star'
  | 'lock'
  | 'check'
  | 'chevronDown'
  | 'chevronUp'
  | 'save'
  | 'refresh'
  | 'trophy'
  | 'bolt'
  | 'mail'
  | 'store'
  | 'cart'
  | 'food'
  | 'code'
  | 'factory'
  | 'truck'
  | 'health'
  | 'school'
  | 'building'
  | 'media'
  | 'leaf'
  | 'briefcase'
  | 'settings'
  | 'trending'
  | 'shield'
  | 'flask'
  | 'receipt'
  | 'campaign'
  | 'server'
  | 'coffee';

const ICON_PATHS: Record<IconName, string> = {
  work: '<path d="M10 6V5a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v1h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4zm2-1h0v1h0V5zM6 8v4h12V8H6zm0 6v4h12v-4H6z"/>',
  office: '<path d="M4 20V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v4h3a1 1 0 0 1 1 1v10H4zm2-2h2v-2H6v2zm0-4h2v-2H6v2zm0-4h2V8H6v2zm4 8h4v-2h-4v2zm0-4h4v-2h-4v2zm0-4h4V8h-4v2zm6 8h2v-2h-2v2zm0-4h2v-2h-2v2z"/>',
  people: '<path d="M9 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.5 0a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM3 19a6 6 0 0 1 12 0v1H3v-1zm13.5 1v-1a7.4 7.4 0 0 0-1.1-3.9A5 5 0 0 1 21 19v1h-4.5z"/>',
  divisions: '<path d="M4 10V8l8-4 8 4v2H4zm2 2h2v6H6v-6zm5 0h2v6h-2v-6zm5 0h2v6h-2v-6zM3 20v-2h18v2H3z"/>',
  more: '<path d="M4 7h16v2H4V7zm0 4h16v2H4v-2zm0 4h16v2H4v-2z"/>',
  info: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm-1-9h2v6h-2v-6zm0-4h2v2h-2V7z"/>',
  plus: '<path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z"/>',
  minus: '<path d="M5 11h14v2H5v-2z"/>',
  resetView: '<path d="M4 9V4h5v2H6v3H4zm14-3h-3V4h5v5h-2V6zM6 15v3h3v2H4v-5h2zm12 3v-3h2v5h-5v-2h3z"/>',
  close: '<path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4 6.4 5z"/>',
  warning: '<path d="M12 3 2 20h20L12 3zm0 4 6.5 11h-13L12 7zm-1 4v4h2v-4h-2zm0 5v2h2v-2h-2z"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/>',
  lock: '<path d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1zm2 0h6V8a3 3 0 0 0-6 0v2zm-3 2v7h12v-7H6z"/>',
  check: '<path d="m9.5 16.2-4-4 1.4-1.4 2.6 2.6 7.6-7.6 1.4 1.4-9 9z"/>',
  chevronDown: '<path d="m7.4 8.6 4.6 4.6 4.6-4.6L18 10l-6 6-6-6 1.4-1.4z"/>',
  chevronUp: '<path d="m7.4 15.4 4.6-4.6 4.6 4.6L18 14l-6-6-6 6 1.4 1.4z"/>',
  save: '<path d="M5 4h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm2 2v4h8V6H7zm0 12h10v-5H7v5z"/>',
  refresh: '<path d="M12 5a7 7 0 1 0 6.7 9h2.1A9 9 0 1 1 12 3c2.5 0 4.8 1 6.4 2.6L21 3v7h-7l3-3A6.9 6.9 0 0 0 12 5z"/>',
  trophy: '<path d="M6 4h12v3h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 16.9V19h4v2H7v-2h4v-2.1A5 5 0 0 1 7.3 14H7a4 4 0 0 1-4-4V7h3V4zm-1 5v1a2 2 0 0 0 2 2V9H5zm14 0h-2v3a2 2 0 0 0 2-2V9z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  mail: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v.4l8 5 8-5V7H4zm16 10V9.7l-8 5-8-5V17h16z"/>',
  store: '<path d="M4 6V4h16v2H4zm0 14v-6H3v-2l1-5h16l1 5v2h-1v6h-2v-6h-4v6H4zm2-2h6v-4H6v4z"/>',
  cart: '<path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3 4h3l2.4 10h9.2L20 7H7.4l-.4-2H21a1 1 0 0 1 1 1.3l-2.6 8.5A2 2 0 0 1 17.5 16H8.2a2 2 0 0 1-1.9-1.5L4.4 6H3V4z"/>',
  food: '<path d="M7 3v7a2 2 0 0 1-1 1.7V21H4v-9.3A2 2 0 0 1 3 10V3h2v6h1V3h2v6h1V3h1v7a2 2 0 0 1-1 1.7V21H7v-9.3zm9 0c2.2 0 4 2 4 5v4h-2v9h-2V3z"/>',
  code: '<path d="m8.6 16.6-4.6-4.6 4.6-4.6L7.2 6l-6 6 6 6 1.4-1.4zm6.8 0L20 12l-4.6-4.6L16.8 6l6 6-6 6-1.4-1.4z"/>',
  factory: '<path d="M3 20V9l6 3V9l6 3V5h6v15H3zm2-2h14V7h-2v8l-6-3v3l-6-3v6z"/>',
  truck: '<path d="M3 6h12v9h2v-5h3l2 3v5h-2a3 3 0 0 1-6 0H9a3 3 0 0 1-6 0H2V7a1 1 0 0 1 1-1zm4 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm10 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/>',
  health: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z"/>',
  school: '<path d="M12 4 2 9l10 5 8-4v6h2V9L12 4zm-6 8.2V16l6 3 6-3v-3.8l-6 3-6-3z"/>',
  building: '<path d="M5 20V4h14v16H5zm2-2h3v-3h4v3h3V6H7v12zm2-8h2v2H9v-2zm4 0h2v2h-2v-2z"/>',
  media: '<path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm6 4v6l5-3-5-3z"/>',
  leaf: '<path d="M19 4C11 4 5 8.5 5 16c0 1.4.3 2.7.8 4H8c0-3 2-6 6-8-3 2-5 5-5 8h2c6.5 0 10-5 10-14V4h-2z"/>',
  briefcase: '<path d="M9 4h6a2 2 0 0 1 2 2v1h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h3V6a2 2 0 0 1 2-2zm0 3h6V6H9v1z"/>',
  settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.6 3-1.8-.6a6.8 6.8 0 0 0-.7-1.7l.9-1.7-1.4-1.4-1.7.9a6.8 6.8 0 0 0-1.7-.7L13.6 4h-2l-.6 1.8a6.8 6.8 0 0 0-1.7.7l-1.7-.9L6.2 7l.9 1.7a6.8 6.8 0 0 0-.7 1.7L4.6 11v2l1.8.6c.2.6.4 1.2.7 1.7l-.9 1.7 1.4 1.4 1.7-.9c.5.3 1.1.5 1.7.7l.6 1.8h2l.6-1.8c.6-.2 1.2-.4 1.7-.7l1.7.9 1.4-1.4-.9-1.7c.3-.5.5-1.1.7-1.7l1.8-.6v-2z"/>',
  trending: '<path d="M16 6h6v6h-2V9.4l-6.3 6.3-4-4-5.3 5.3L3 15.6l6.7-6.7 4 4L18.6 8H16V6z"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V6l-8-3zm0 2.2 6 2.2V12c0 3.9-2.5 6.8-6 7.9-3.5-1.1-6-4-6-7.9V7.4l6-2.2z"/>',
  flask: '<path d="M9 3h6v2h-1v4.2l4.8 8.3A2 2 0 0 1 17 20H7a2 2 0 0 1-1.8-2.5L10 9.2V5H9V3zm2.6 7L7.5 17.5a.3.3 0 0 0 .3.5h8.4a.3.3 0 0 0 .3-.5L12.4 10h-.8z"/>',
  receipt: '<path d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21V3zm3 5h8v2H8V8zm0 4h8v2H8v-2z"/>',
  campaign: '<path d="M18 4v16l-7-4H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h6l7-4zm2 5h2v6h-2V9z"/>',
  server: '<path d="M4 5h16v5H4V5zm0 9h16v5H4v-5zm2-6v1h2V8H6zm0 9v1h2v-1H6z"/>',
  coffee: '<path d="M4 6h12v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6zm12 2h2a2 2 0 0 1 0 4h-2V8zM4 19h14v2H4v-2z"/>',
};

export function renderIcon(name: IconName, size: 20 | 24 = 20): string {
  const path = ICON_PATHS[name];
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${path}</svg>`;
}

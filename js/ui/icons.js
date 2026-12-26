// Party Tunnel UI — inline SVG icons (stroke = currentColor, 24×24 grid).

const S = (body, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const ICONS = {
  pause: S('<rect x="6.2" y="4.8" width="3.6" height="14.4" rx="1.4" fill="currentColor" stroke="none"/><rect x="14.2" y="4.8" width="3.6" height="14.4" rx="1.4" fill="currentColor" stroke="none"/>'),
  play: S('<path d="M8 5.6v12.8a.9.9 0 0 0 1.36.77l10.2-6.4a.9.9 0 0 0 0-1.54L9.36 4.83A.9.9 0 0 0 8 5.6z" fill="currentColor" stroke="none"/>'),
  retry: S('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.2 3.8v4.4h4.4"/>'),
  menu: S('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
  minus: S('<path d="M6 12h12"/>'),
  plus: S('<path d="M6 12h12M12 6v12"/>'),
  bolt: S('<path d="M13 2.8L5.8 13.2h5.4L10.6 21.2l7.6-10.6h-5.5z" fill="currentColor" stroke-width="1.2"/>'),
  back: S('<path d="M15 5l-7 7 7 7"/>'),
  grid: S('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>'),
  sliders: S('<path d="M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5M8.5 14.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5"/>'),
  globe: S('<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c5 5.4 5 11.8 0 17.2M12 3.4c-5 5.4-5 11.8 0 17.2"/>'),
  check: S('<path d="M5 12.5l4.6 4.6L19.5 7"/>'),
};

/** Stylized thumb (tip at 0,0 of its local box: top-left area), used by the tutorial. */
export const THUMB_SVG =
  `<svg viewBox="0 0 80 120" aria-hidden="true">
    <defs>
      <linearGradient id="ptThumbG" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9cfff"/>
      </linearGradient>
    </defs>
    <path d="M22 6c9-6 22-3 27 7l13 36c4 11 6 24 4 38l-3 33H18l-4-40C11 62 9 44 10 30 10 19 14 11 22 6z"
          fill="url(#ptThumbG)" fill-opacity=".92" stroke="#ffffff" stroke-width="2"/>
    <path d="M24 12c6-4 15-2 18 5l4 11c1 4-1 7-5 8l-10 2c-4 1-8-2-9-6l-2-11c-1-4 1-7 4-9z"
          fill="#ffffff" fill-opacity=".55" stroke="#b9a8ff" stroke-width="1.6"/>
  </svg>`;

// Party Tunnel UI — inline SVG icons (stroke = currentColor, 24×24 grid).

const S = (body, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const ICONS = {
  pause: S('<rect x="6.2" y="4.8" width="3.6" height="14.4" rx="1.4" fill="currentColor" stroke="none"/><rect x="14.2" y="4.8" width="3.6" height="14.4" rx="1.4" fill="currentColor" stroke="none"/>'),
  play: S('<path d="M8 5.6v12.8a.9.9 0 0 0 1.36.77l10.2-6.4a.9.9 0 0 0 0-1.54L9.36 4.83A.9.9 0 0 0 8 5.6z" fill="currentColor" stroke="none"/>'),
  gear: S('<circle cx="12" cy="12" r="3.1"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.55-2-3.46-2.38.96a7.6 7.6 0 0 0-2.6-1.5L14 2.4h-4l-.42 2.55a7.6 7.6 0 0 0-2.6 1.5L4.6 5.5l-2 3.46 2 1.55a7.6 7.6 0 0 0 0 3l-2 1.55 2 3.46 2.38-.96a7.6 7.6 0 0 0 2.6 1.5L10 21.6h4l.42-2.55a7.6 7.6 0 0 0 2.6-1.5l2.38.96 2-3.46z"/>'),
  close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
  retry: S('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.2 3.8v4.4h4.4"/>'),
  menu: S('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
  minus: S('<path d="M6 12h12"/>'),
  plus: S('<path d="M6 12h12M12 6v12"/>'),
  trophy: S('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v3.5M8.5 20h7M9.5 20l.6-3.5h3.8l.6 3.5"/>'),
  bolt: S('<path d="M13 2.8L5.8 13.2h5.4L10.6 21.2l7.6-10.6h-5.5z" fill="currentColor" stroke-width="1.2"/>'),
  rotate: S('<rect x="7.4" y="2.8" width="9.2" height="16.4" rx="2" transform="rotate(-90 12 11)"/><path d="M3.6 17.2a8.6 8.6 0 0 0 7.2 4.2" /><path d="M8.4 21.9l2.6-.5-.8-2.6"/>', 'class="ico-rotate"'),
  up: S('<path d="M5.5 15l6.5-6.5L18.5 15"/>'),
  down: S('<path d="M5.5 9l6.5 6.5L18.5 9"/>'),
  // LEGACY-SHELF: cassette (the old songs) and the arrow that goes back
  cassette: S('<g stroke-width="1.8"><rect x="2" y="4.8" width="20" height="14.4" rx="2.6"/><circle cx="8" cy="10.8" r="1.8"/><circle cx="16" cy="10.8" r="1.8"/><path d="M9.8 10.8h4.4M6.8 19l1.4-3.2h7.6l1.4 3.2"/></g>'),
  back: S('<path d="M19.5 12H5M11 5.5L4.5 12l6.5 6.5"/>'),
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

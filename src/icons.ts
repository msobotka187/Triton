/** The drawings on buttons, as SVG markup. */

const line = (body: string, width = 2.2) =>
  `<svg class="icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** Those of the sheet editor are drawn a little smaller. */
const tool = (body: string) =>
  `<svg class="icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** A solid icon that casts a slight shadow. */
const solid = (body: string) =>
  `<svg class="icon solid" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  metronome: line(
    '<path d="M11.5 4h9l5 24h-19z"/><path d="M8 21h16"/><path d="M16 21L25 7"/><path d="M20.2 10.6l3.6 2.4"/>',
  ),
  calibrate: line(
    '<path d="M4.5 16.500a11.5 11.5 0 0 1 23 0"/><path d="M16 16.500L21.5 9"/><circle cx="16" cy="16.5" r="1.5"/><path d="M2.5 25v1M7 23v5M11.5 21.500v8M16 24v3M20.5 21v9M25 23v5M29.5 25v1"/>',
  ),
  settings: line(
    '<path d="M13.26 3.09A13.2 13.2 0 0 1 18.74 3.09L18.26 6.57A9.7 9.7 0 0 1 21.07 7.73L23.19 4.93A13.2 13.2 0 0 1 27.07 8.81L24.27 10.93A9.7 9.7 0 0 1 25.43 13.74L28.91 13.26A13.2 13.2 0 0 1 28.91 18.74L25.43 18.26A9.7 9.7 0 0 1 24.27 21.07L27.07 23.19A13.2 13.2 0 0 1 23.19 27.07L21.07 24.27A9.7 9.7 0 0 1 18.26 25.43L18.74 28.91A13.2 13.2 0 0 1 13.26 28.91L13.74 25.43A9.7 9.7 0 0 1 10.93 24.27L8.81 27.07A13.2 13.2 0 0 1 4.93 23.19L7.73 21.07A9.7 9.7 0 0 1 6.57 18.26L3.09 18.74A13.2 13.2 0 0 1 3.09 13.26L6.57 13.74A9.7 9.7 0 0 1 7.73 10.93L4.93 8.81A13.2 13.2 0 0 1 8.81 4.93L10.93 7.73A9.7 9.7 0 0 1 13.74 6.57z"/><circle cx="16" cy="16" r="4.4"/>',
  ),
  up: line(
    '<path d="M16 26V7M8 14.5L16 6.5l8 8"/>',
  ),
  close: line(
    '<path d="M8 8l16 16M24 8L8 24"/>',
  ),
  add: line(
    '<path d="M16 6v20M6 16h20"/>',
  ),
  edit: line(
    '<path d="M5 27l1.600-6.500L21 6a3 3 0 0 1 4.300 0l.700.700a3 3 0 0 1 0 4.300L11.500 25.400z"/><path d="M18.500 8.500l5 5"/>',
  ),
  record: line(
    '<circle cx="16" cy="16" r="11.8"/><circle cx="16" cy="16" r="5" fill="currentColor"/>',
  ),
  sound: line(
    '<path d="M4.5 12.500h5L17 6v20l-7.500-6.500h-5z"/><path d="M21.5 12a6 6 0 0 1 0 8M25 8.500a11 11 0 0 1 0 15"/>',
  ),
  muted: line(
    '<path d="M4.5 12.500h5L17 6v20l-7.500-6.500h-5z"/><path d="M22 12.500l7 7M29 12.500l-7 7"/>',
  ),
  microphone: line(
    '<rect x="11.5" y="3.5" width="9" height="15" rx="4.5"/><path d="M6.5 15a9.5 9.5 0 0 0 19 0"/><path d="M16 24.5V29"/>',
  ),
  cable: line(
    '<path d="M20.5 8.5l4.5-4.500 3 3-4.500 4.500"/><path d="M17 8l7 7-6 6a3 3 0 0 1-4.200 0l-2.800-2.800a3 3 0 0 1 0-4.200z"/><path d="M12.5 19.500c-3 3-5.500-1-8 1.500s1.500 5-1 7.500"/>',
  ),
  search: line(
    '<circle cx="14" cy="14" r="8.5"/><path d="M20.5 20.5L27 27"/>',
  ),
  down: line(
    '<path d="M9 13l7 7 7-7"/>',
  ),
  back: line(
    '<path d="M19 8l-8 8 8 8"/>',
  ),
  check: line(
    '<path d="M7 17l6 6L25 10"/>',
  ),
  accuracy: line(
    '<path d="M18.5 8.3A11.4 11.4 0 1 0 23.7 13.5M11.8 13.0A5.8 5.8 0 1 0 19.0 20.2"/><path d="M16 16l7-7M22.8 9.2V5.4L27 1.4v3.6h3.6L26.6 9.2z"/><path d="M13 19l2-6 4 4z" fill="currentColor" stroke-width="1"/>',
  ),
  streak: line(
    '<path d="M16.5 2.500c1 5.5 8.5 8.5 8.5 16.500a9 9 0 0 1-18 0c0-4 2-6 3.5-8 .5 2.5 1.5 3.5 3 4 -.5-5 .5-9.5 3-12.500z"/><path d="M16 28a4 4 0 0 1-4-4c0-2.5 2.5-3.5 4-6.5 1.5 3 4 4 4 6.500a4 4 0 0 1-4 4z"/>',
  ),
  tag: line(
    '<path d="M5 6.500v8.200a2.500 2.500 0 0 0 .7 1.800l10.600 10.600a2.500 2.500 0 0 0 3.500 0l7.300-7.300a2.500 2.500 0 0 0 0-3.500L16.500 5.700a2.500 2.500 0 0 0-1.800-.7H6.500A1.500 1.500 0 0 0 5 6.500z"/><circle cx="11" cy="11" r="1.700"/>',
  ),
  star: line(
    '<path d="M16 4l3.7 7.6 8.3 1.2-6 5.9 1.4 8.3-7.4-3.9-7.4 3.9L10 18.7l-6-5.9 8.3-1.2z"/>',
    2,
  ),
  undo: tool('<path d="M10 5L4.500 10.500 10 16"/><path d="M5 10.500h11.500a6.500 6.500 0 0 1 0 13H11"/>'),
  redo: tool('<path d="M18 5l5.500 5.500L18 16"/><path d="M23 10.500H11.500a6.500 6.500 0 0 0 0 13H17"/>'),
  leave: tool('<path d="M7 7l14 14M21 7L7 21"/>'),
  pick: tool('<path d="M7 4l14 11-6.500 1 3.500 7-3 1.500-3.500-7L7 22z"/>'),
  plus: tool('<path d="M14 5v18M5 14h18"/>'),
  pen: tool(
    '<path d="M4.500 23.500l1.400-5.500L18.500 5.400a2.500 2.500 0 0 1 3.600 0l.500.500a2.500 2.500 0 0 1 0 3.600L10 22.100z"/>',
  ),
  octaveUp: tool('<path d="M7 14l7-7 7 7M7 22l7-7 7 7"/>'),
  octaveDown: tool('<path d="M7 6l7 7 7-7M7 14l7 7 7-7"/>'),
  bin: tool('<path d="M5 8h18M11 8V5h6v3M7.500 8l1 15h11l1-15M12 12.500v6.500M16 12.500v6.500"/>'),
  pipette: tool(
    '<path d="M12 9l7 7M14.500 11.500l-9 9-1 3.500 3.500-1 9-9M15.500 8l2.500-2.500a3 3 0 0 1 4.500 4.500L20 12.500z"/>',
  ),
  forward: solid('<path d="M3 5.5L18 16 3 26.5zM14 5.5L29 16 14 26.5z"/>'),
  backward: solid('<path d="M29 5.5L14 16 29 26.5zM18 5.5L3 16 18 26.5z"/>'),
  play: solid('<path d="M8 5l18 11L8 27z"/>'),
  pause: solid('<path d="M8 5h6v22H8zM18 5h6v22h-6z"/>'),
  repeat: solid('<path d="M20 5.7H10.5A6.8 6.8 0 0 0 3.7 12.5V15.5h4.6V12.5a2.2 2.2 0 0 1 2.2-2.2H20zM19.5 1.5v13L29 8z"/><path d="M12 26.3h9.5a6.8 6.8 0 0 0 6.8-6.8V16.5h-4.6v3a2.2 2.2 0 0 1-2.2 2.2H12zM12.5 30.5v-13L3 24z"/>'),
  restart: solid('<path d="M15.5 1.500v13L5.5 8z"/><path d="M15 6a11 11 0 1 1-11 11h4.600a6.4 6.4 0 1 0 6.4-6.400z"/>'),
};

/** Sun and moon, each lit (its mode is on) and unlit. */
export const SKY = {
  light: {
    on: '<svg width="62" height="68" viewBox="0 0 62 68" fill="none"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fa8dc"/><stop offset="1" stop-color="#b9dff2"/></linearGradient><linearGradient id="disc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3a6"/><stop offset="1" stop-color="#fbbd62"/></linearGradient></defs><rect width="62" height="68" rx="10" fill="url(#sky)"/><path d="M31 10v3.5" transform="rotate(-120 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(-80 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(-40 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(0 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(40 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(80 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(120 31 27)" stroke="#ffd382" stroke-width="2.6" stroke-linecap="round"/><circle cx="31" cy="27" r="10.5" fill="url(#disc)"/><path d="M0 53q5-8 13-5q5-8 14-4q7-6 14 0q7-4 12 1q5-1 9 4v9a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-10z" fill="#ffffff" fill-opacity="0.65"/><path d="M0 60q8-7 17-3q8-6 17 0q9-6 17-1q6-2 11 2v0a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-8z" fill="#f7fbff"/></svg>',
    off: '<svg width="62" height="68" viewBox="0 0 62 68" fill="none"><rect width="62" height="68" rx="10" fill="#3a4767"/><path d="M31 10v3.5" transform="rotate(-120 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(-80 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(-40 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(0 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(40 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(80 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><path d="M31 10v3.5" transform="rotate(120 31 27)" stroke="#7d8aa8" stroke-width="2.6" stroke-linecap="round"/><circle cx="31" cy="27" r="10.5" fill="#7d8aa8"/><path d="M0 53q5-8 13-5q5-8 14-4q7-6 14 0q7-4 12 1q5-1 9 4v9a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-10z" fill="#56648a" fill-opacity="0.65"/><path d="M0 60q8-7 17-3q8-6 17 0q9-6 17-1q6-2 11 2v0a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-8z" fill="#4a587b"/></svg>',
  },
  dark: {
    on: '<svg width="62" height="68" viewBox="0 0 62 68" fill="none"><defs><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a2f61"/><stop offset="1" stop-color="#14508f"/></linearGradient><radialGradient id="moonglow"><stop offset="0" stop-color="#cfeaff" stop-opacity="0.85"/><stop offset="1" stop-color="#7cc4ff" stop-opacity="0"/></radialGradient></defs><rect width="62" height="68" rx="10" fill="url(#night)"/><circle cx="27" cy="28" r="27" fill="url(#moonglow)"/><circle cx="52" cy="10" r="1.3" fill="#ffffff"/><circle cx="56" cy="24" r="0.9" fill="#ffffff"/><circle cx="47" cy="38" r="1.1" fill="#ffffff"/><circle cx="9" cy="8" r="1" fill="#ffffff"/><circle cx="7" cy="40" r="0.8" fill="#ffffff"/><g transform="rotate(-25 31 27)"><circle cx="31" cy="27" r="15" fill="#1d4f8a"/><path d="M31 12A15 15 0 0 0 31 42A8 15 0 0 1 31 12z" fill="#ffffff"/><circle cx="20" cy="23" r="1.5" fill="#cfe0ef"/><circle cx="20.5" cy="31" r="2" fill="#cfe0ef"/><circle cx="24" cy="37" r="1.2" fill="#cfe0ef"/></g><path d="M0 53q5-8 13-5q5-8 14-4q7-6 14 0q7-4 12 1q5-1 9 4v9a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-10z" fill="#4f8fd0" fill-opacity="0.55"/><path d="M0 60q8-7 17-3q8-6 17 0q9-6 17-1q6-2 11 2v0a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-8z" fill="#6fb0e8" fill-opacity="0.8"/></svg>',
    off: '<svg width="62" height="68" viewBox="0 0 62 68" fill="none"><rect width="62" height="68" rx="10" fill="#c5d0de"/><g transform="rotate(-25 31 27)"><circle cx="31" cy="27" r="15" fill="#b3c0d1"/><path d="M31 12A15 15 0 0 0 31 42A8 15 0 0 1 31 12z" fill="#f3f6fa"/><circle cx="20" cy="23" r="1.5" fill="#d5dee8"/><circle cx="20.5" cy="31" r="2" fill="#d5dee8"/><circle cx="24" cy="37" r="1.2" fill="#d5dee8"/></g><path d="M0 53q5-8 13-5q5-8 14-4q7-6 14 0q7-4 12 1q5-1 9 4v9a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-10z" fill="#dce4ed" fill-opacity="0.7"/><path d="M0 60q8-7 17-3q8-6 17 0q9-6 17-1q6-2 11 2v0a10 10 0 0 1-10 10h-42a10 10 0 0 1-10-8z" fill="#e6ecf3"/></svg>',
  },
};

const flag = (body: string) =>
  `<svg class="flag" viewBox="0 0 36 24" fill="none" aria-hidden="true">${body}<rect x=".5" y=".5" width="35" height="23" stroke="#10202b" stroke-opacity=".25"/></svg>`;

export const FLAGS = {
  en: flag(
    '<path d="M0 0h36v24H0z" fill="#012169"/><path d="M0 0h4.500L36 21v3h-4.500L0 3zM36 0h-4.500L0 21v3h4.500L36 3z" fill="#ffffff"/><path d="M0 0h2.200L36 22.500V24h-2.200L0 1.500zM36 0h-2.200L0 22.500V24h2.200L36 1.500z" fill="#c8102e"/><path d="M14 0h8v8h14v8H22v8h-8v-8H0V8h14z" fill="#ffffff"/><path d="M15.6 0h4.800v9.600H36v4.800H20.400V24h-4.800v-9.600H0V9.600h15.600z" fill="#c8102e"/>',
  ),
  de: flag(
    '<path d="M0 0h36v8H0z" fill="#1a1a1a"/><path d="M0 8h36v8H0z" fill="#dd0000"/><path d="M0 16h36v8H0z" fill="#ffce00"/>',
  ),
  cs: flag(
    '<path d="M0 0h36v12H0z" fill="#ffffff"/><path d="M0 12h36v12H0z" fill="#d7141a"/><path d="M0 0l18 12L0 24z" fill="#11457e"/>',
  ),
  it: flag(
    '<path d="M0 0h12v24H0z" fill="#009246"/><path d="M12 0h12v24H12z" fill="#ffffff"/><path d="M24 0h12v24H24z" fill="#ce2b37"/>',
  ),
  es: flag(
    '<path d="M0 0h36v6H0z" fill="#aa151b"/><path d="M0 6h36v12H0z" fill="#f1bf00"/><path d="M0 18h36v6H0z" fill="#aa151b"/>',
  ),
  fr: flag(
    '<path d="M0 0h12v24H0z" fill="#002395"/><path d="M12 0h12v24H12z" fill="#ffffff"/><path d="M24 0h12v24H24z" fill="#ed2939"/>',
  ),
};

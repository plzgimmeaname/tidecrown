const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="icon">${body}</svg>`;
const ink = 'stroke="#14233a" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"';
const ICONS = {
  coin: svg(`<circle cx="12" cy="12" r="9.5" fill="#ffc94a" ${ink}/><path d="M12 6.5 16 12l-4 5.500L8 12z" fill="#fff1b8" ${ink}/>`),
  turn: svg(`<path d="M7 3h10M7 21h10M8 3c0 6 8 6 8 9s-8 3-8 9M16 3c0 6-8 6-8 9s8 3 8 9" fill="none" ${ink}/>`),
  score: svg(`<path d="m12 2.500 2.800 6 6.500.8-4.800 4.500 1.300 6.500-5.800-3.200-5.800 3.200 1.300-6.500L2.700 9.300l6.500-.8z" fill="#ffc94a" ${ink}/>`),
  tech: svg(`<circle cx="6" cy="6" r="3" fill="#8ff0ff" ${ink}/><circle cx="18" cy="12" r="3" fill="#8ff0a0" ${ink}/><circle cx="6" cy="18" r="3" fill="#ffc94a" ${ink}/><path d="M9 6h2v6h4M9 18h2v-6" fill="none" ${ink}/>`),
  tribes: svg(`<path d="M5 21V3h13l-3 4.500 3 4.500H5" fill="#e4604a" ${ink}/>`),
  menu: svg(`<path d="M4 7h16M4 12h16M4 17h16" fill="none" ${ink}/>`),
};
export const icon = (name: keyof typeof ICONS) => ICONS[name];

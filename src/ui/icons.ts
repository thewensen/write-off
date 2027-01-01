import type { GunLook } from '../data/tuning'
/** One set of icons for everything: stencils, as sprayed on a crate, so closed shapes have gaps. Thick on a 24 grid, to hold up at thumb size over a bright desert. A # means filled. */
const LINE: Record<string, string> = {
  fire: 'M12 2v5M12 17v5M2 12h5M17 12h5M12 11v2',
  aim: 'M20.2 9.8A8.5 8.5 0 0014.2 3.8M9.8 3.8A8.5 8.5 0 003.8 9.8M3.8 14.2A8.5 8.5 0 009.8 20.2M14.2 20.2A8.5 8.5 0 0020.2 14.2M12 1v8M12 15v8M1 12h8M15 12h8',
  jump: 'M5 13l7-7 7 7M5 20l7-7 7 7',
  down: 'M5 4l7 7 7-7M5 11l7 7 7-7',
  slide: 'M3 20h18M5 15l9-4 2-6M14 11l6 4M3 9h5M2 5h7',
  dash: 'M11 5l7 7-7 7M4 5l7 7-7 7',
  boost: '#M11.2 1.5L6 9.5V16h5.2zM12.8 1.5L18 9.5V16h-5.2zM7 18h2.6v4H7zM10.7 18h2.6v5h-2.6zM14.4 18H17v4h-2.6z',
  steal: 'M5 3v9a7 7 0 0014 0V3M5 7h4M15 7h4M9 3v9a3 3 0 006 0V3M5 3h4M15 3h4',
  throw: 'M4 19c1-8 6-11 14-11M13 3l6 5-5 6',
  drop: 'M12 2v11M7 9l5 5 5-5M4 15v6h16v-6',
  hook: 'M12 2v11M12 21c-5 0-8-3-8-8l4 3M12 21c5 0 8-3 8-8l-4 3M9 5h6',
  swap: 'M3 8h15l-4-5M21 16H6l4 5',
  reload: 'M19 8a8 8 0 10.8 7M20 3v6h-6',
  bag: 'M8.2 7.5V6a3.8 3.8 0 017.6 0v1.5M4 9.5h16v3.6H4zM10.6 15.5H5V21h14v-5.5h-5.6',
  pause: 'M8 4v16M16 4v16',
  shield: '#M11.1 1.8L3.5 4.7V11c0 5.2 3 9 7.6 11.2zM12.9 1.8l7.6 2.9V11c0 5.2-3 9-7.6 11.2z',
  health: '#M8.7 2.5h6.6v5.2H8.7zM8.7 16.3h6.6v5.2H8.7zM2.5 8.7h5.2v6.6H2.5zM16.3 8.7h5.2v6.6h-5.2zM9.2 9.2h5.6v5.6H9.2z',
  coin: 'M10.4 3.2a9 9 0 000 17.6M13.6 3.2a9 9 0 010 17.6M12 7.5v9',
  back: 'M11 4l-7 8 7 8M9.5 12H21',
}
/** Gun outlines, all pointing right. */
const GUNS: Record<string, string> = {
  pistol: 'M8 5h27l2 2v5H24l-2 4h-6l-3 8H5l3-12H6V7z',
  shotgun: 'M2 9l12-3h42v3h-4v2h3v3H38v2H26v-2h-7l-3 3h-5L3 20H1z',
  rifle: 'M1 7h12V5h14V2h7v3h9v2h15v3H43v3H33l3 8h-6l-4-8h-5l-3 8h-6l2-8-11 4H1z',
  launcher: 'M2 5h34l4-3h16v14H40l-4-3H24l-2 8h-6l1-8h-4l-3 6H5l2-6H2z',
}
export const icon = (n: string) => { const d = LINE[n] ?? LINE.fire, full = d[0] === '#'; return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${full ? d.slice(1) : d}" ${full ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="miter"'}/></svg>` }
export const gunIcon = (type: string) => `<svg class="gunIcon" viewBox="0 0 60 26" aria-hidden="true"><path d="${GUNS[type] ?? GUNS.pistol}" fill="currentColor"/></svg>`
/** Fills every <i data-i="name"> in the page. */
export const fillIcons = () => { for (const el of document.querySelectorAll<HTMLElement>('[data-i]')) el.innerHTML = icon(el.dataset.i!) }

/** Real pictures of the guns you own, taken one at a time after the page shows, each of them once. Until then there is the outline. */
const taken = new Map<string, string>(), wanted = new Map<string, GunLook>()
let take: ((l: GunLook) => string) | null = null, going = false
export const photographer = (f: (l: GunLook) => string) => { take = f }
function develop() {
  const [key, look] = wanted.entries().next().value ?? []; if (!key || !take) { going = false; return }
  wanted.delete(key); const src = take(look!); taken.set(key, src)
  for (const el of document.querySelectorAll<HTMLElement>('[data-gun]')) if (el.dataset.gun === key) el.outerHTML = picture(src)
  setTimeout(develop)
}
const picture = (src: string) => `<img class="gunPic" src="${src}" alt="">`
export function gunPicture(look: GunLook) {
  const key = Object.values(look).join('-'), src = taken.get(key); if (src) return picture(src)
  wanted.set(key, look); if (!going) { going = true; setTimeout(develop, 60) }
  return `<span class="gunPic" data-gun="${key}">${gunIcon(look.type)}</span>`
}

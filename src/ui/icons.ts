/** One set of icons for everything: thick, square-cut strokes on a 24 grid, so they hold up at thumb size over a bright desert. */
const LINE: Record<string, string> = {
  fire: 'M12 2v5M12 17v5M2 12h5M17 12h5M12 11v2',
  aim: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 1v8M12 15v8M1 12h8M15 12h8',
  jump: 'M5 13l7-7 7 7M5 20l7-7 7 7',
  down: 'M5 4l7 7 7-7M5 11l7 7 7-7',
  slide: 'M3 20h18M5 15l9-4 2-6M14 11l6 4M3 9h5M2 5h7',
  dash: 'M11 5l7 7-7 7M4 5l7 7-7 7',
  boost: 'M12 2l5 8v6H7v-6zM9 20v2M12 19v3M15 20v2',
  steal: 'M5 3v9a7 7 0 0014 0V3M5 7h4M15 7h4M9 3v9a3 3 0 006 0V3M5 3h4M15 3h4',
  throw: 'M4 19c1-8 6-11 14-11M13 3l6 5-5 6',
  drop: 'M12 2v11M7 9l5 5 5-5M4 15v6h16v-6',
  hook: 'M12 2v11M12 21c-5 0-8-3-8-8l4 3M12 21c5 0 8-3 8-8l-4 3M9 5h6',
  swap: 'M3 8h15l-4-5M21 16H6l4 5',
  reload: 'M19 8a8 8 0 10.8 7M20 3v6h-6',
  bag: 'M5 9h14v12H5zM8 9V6a4 4 0 018 0v3M5 14h14M12 13v3',
  pause: 'M8 4v16M16 4v16',
  shield: 'M12 2l8 3v6c0 5-3 9-8 11-5-2-8-6-8-11V5z',
  health: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  coin: 'M12 3a9 9 0 100 18 9 9 0 000-18zM15 9h-4a2 2 0 000 3h2a2 2 0 010 3H9M12 7v10',
  back: 'M10 4l-7 8 7 8M4 12h17',
}
/** Gun outlines, all pointing right. */
const GUNS: Record<string, string> = {
  pistol: 'M8 5h27l2 2v5H24l-2 4h-6l-3 8H5l3-12H6V7z',
  shotgun: 'M2 9l12-3h42v3h-4v2h3v3H38v2H26v-2h-7l-3 3h-5L3 20H1z',
  rifle: 'M1 7h12V5h14V2h7v3h9v2h15v3H43v3H33l3 8h-6l-4-8h-5l-3 8h-6l2-8-11 4H1z',
  launcher: 'M2 5h34l4-3h16v14H40l-4-3H24l-2 8h-6l1-8h-4l-3 6H5l2-6H2z',
}
export const icon = (n: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LINE[n] ?? LINE.fire}" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="miter"/></svg>`
export const gunIcon = (type: string) => `<svg class="gunIcon" viewBox="0 0 60 26" aria-hidden="true"><path d="${GUNS[type] ?? GUNS.pistol}" fill="currentColor"/></svg>`
/** Fills every <i data-i="name"> in the page. */
export const fillIcons = () => { for (const el of document.querySelectorAll<HTMLElement>('[data-i]')) el.innerHTML = icon(el.dataset.i!) }

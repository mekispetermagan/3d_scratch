const paths = {
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  more: 'M5 12h.2M12 12h.2M19 12h.2',
  flip: 'M12 2v3m0 5v4m0 5v3M8 5v14H2zM16 5v14h6z',
  code: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 4l-4 16',
  flag: 'M5 22V4c6-6 9 5 16 0v11c-8 5-10-6-16 0',
  undo: 'M9 5 3 11l6 6M4 11h10q7 0 7 8',
  redo: 'M15 5l6 6-6 6m5-6H10q-7 0-7 8',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'm4 12 5 5L20 6',
  folder: 'M3 19V5q0-1 1-1h6l2 3h7q1 0 1 1v3M3 19h16l3-8H6z',
  new: 'M6 3h8l5 5v13H5V3h1m8 0v6h5M9 14h6m-3-3v6',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 1 1 1h14q1 0 1-1v-4',
  pencil: 'm4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
  cube: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  paint: 'm4 14 10-10 6 6-10 10H4zM12 6l6 6m-9 3 3 3',
  brush: 'M14 14 21 4q.6-2-2-1L9 10zM10 13c-5-1-3 6-8 6 8 4 14-2 8-6z',
  pick: 'M14 6 17 3a3 3 0 0 1 4 4l-3 3M11 5l8 8m-3-2-9 9-4 1 1-4 9-9',
  hand: 'M7 12V6a1.6 1.6 0 0 1 3.2 0v5-7.5a1.6 1.6 0 0 1 3.2 0V11 5a1.6 1.6 0 0 1 3.2 0v6-3a1.6 1.6 0 0 1 3.2 0v7q0 7-7 7-4 0-6-3l-4-7q0-3 2-2l2.2 2',
  orbit: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M6 10c-9 8-4 11 8 5s9-11 2-8',
  down: 'm6 9 6 6 6-6',
  back: 'M20 12H4m7-7-7 7 7 7',
  fly: 'm3 11 18-8-7 18-3-8zM21 3 11 13',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  fit: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  collapse: 'M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5',
  eye: 'M2 12q10-16 20 0-10 16-20 0zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hidden: 'M3 3l18 18M6 6q-3 3-4 6 7 10 15 6M10 5q7-2 12 7l-2 3M9 10q-1 5 5 4',
  grid: 'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3v.1',
  palette: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  layers: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  rotate: 'M4 12a8 8 0 1 1 3 6M4 5v7h7',
  origin: 'M12 2v5m0 10v5M2 12h5m10 0h5M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  trash: 'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  key: 'M2 5h20v14H2zM5 9h.1M9 9h.1M13 9h.1M17 9h.1M5 12h.1M9 12h.1M13 12h.1M17 12h.1M8 15h8',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  mouse: 'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 6v4',
  play: 'M7 4v16l13-8z',
  stop: 'M5 5h14v14H5z',
}

export type Icon = keyof typeof paths
export const icon = (name: Icon) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`

export const logo = `<svg viewBox="0 0 36 36" aria-hidden="true">
  <path fill="#8efde2" d="M18 1 34 10 18 19 2 10Z"/>
  <path fill="#40d5b9" d="M2 10 18 19V36L2 27Z"/>
  <path fill="#13a995" d="M34 10 18 19V36L34 27Z"/>
  <path fill="#14202c" d="M8 14v6l10 6 10-6v-6l-10 5.5Z"/>
  <path fill="#ffb751" d="m18 13 6 3.3v6.2L18 26l-6-3.5v-6.2Z"/>
  <path fill="#ffe090" d="m18 13 6 3.3-6 3.3-6-3.3Z"/>
</svg>`

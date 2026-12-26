export type Rect = { kind: 'rect'; x: number; y: number; width: number; height: number; rx: number }
export type Line = { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
export type Path = { kind: 'path'; d: string }
export type Circle = { kind: 'circle'; cx: number; cy: number; r: number }
export type Shape = Rect | Line | Path | Circle

export const icons = {
  server: [
    { kind: 'rect', x: 2, y: 2, width: 20, height: 8, rx: 2 },
    { kind: 'rect', x: 2, y: 14, width: 20, height: 8, rx: 2 },
    { kind: 'line', x1: 6, y1: 6, x2: 6.01, y2: 6 },
    { kind: 'line', x1: 6, y1: 18, x2: 6.01, y2: 18 },
  ],
  clock: [
    { kind: 'circle', cx: 12, cy: 12, r: 10 },
    { kind: 'path', d: 'M12 6v6l4 2' },
  ],
  repeat: [
    { kind: 'path', d: 'm17 2 4 4-4 4' },
    { kind: 'path', d: 'M3 11v-1a4 4 0 0 1 4-4h14' },
    { kind: 'path', d: 'm7 22-4-4 4-4' },
    { kind: 'path', d: 'M21 13v1a4 4 0 0 1-4 4H3' },
  ],
  'loader-circle': [{ kind: 'path', d: 'M21 12a9 9 0 1 1-6.219-8.56' }],
  'scan-qr-code': [
    { kind: 'path', d: 'M17 12v4a1 1 0 0 1-1 1h-4' },
    { kind: 'path', d: 'M17 3h2a2 2 0 0 1 2 2v2' },
    { kind: 'path', d: 'M17 8V7' },
    { kind: 'path', d: 'M21 17v2a2 2 0 0 1-2 2h-2' },
    { kind: 'path', d: 'M3 7V5a2 2 0 0 1 2-2h2' },
    { kind: 'path', d: 'M7 17h.01' },
    { kind: 'path', d: 'M7 21H5a2 2 0 0 1-2-2v-2' },
    { kind: 'rect', x: 7, y: 7, width: 5, height: 5, rx: 1 },
  ],
  'chevron-left': [{ kind: 'path', d: 'm15 18-6-6 6-6' }],
  'panel-left': [
    { kind: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 2 },
    { kind: 'path', d: 'M9 3v18' },
  ],
  'arrow-up': [
    { kind: 'path', d: 'm5 12 7-7 7 7' },
    { kind: 'path', d: 'M12 19V5' },
  ],
  'arrow-down': [
    { kind: 'path', d: 'M12 5v14' },
    { kind: 'path', d: 'm19 12-7 7-7-7' },
  ],
  'arrow-left': [
    { kind: 'path', d: 'm12 19-7-7 7-7' },
    { kind: 'path', d: 'M19 12H5' },
  ],
  'arrow-right': [
    { kind: 'path', d: 'M5 12h14' },
    { kind: 'path', d: 'm12 5 7 7-7 7' },
  ],
  'corner-down-left': [
    { kind: 'path', d: 'm9 10-5 5 5 5' },
    { kind: 'path', d: 'M20 4v7a4 4 0 0 1-4 4H4' },
  ],
  'chevron-up': [{ kind: 'path', d: 'm18 15-6-6-6 6' }],
  'chevron-down': [{ kind: 'path', d: 'm6 9 6 6 6-6' }],
  'chevrons-up-down': [
    { kind: 'path', d: 'm7 15 5 5 5-5' },
    { kind: 'path', d: 'm7 9 5-5 5 5' },
  ],
  info: [
    { kind: 'circle', cx: 12, cy: 12, r: 10 },
    { kind: 'path', d: 'M12 16v-4' },
    { kind: 'path', d: 'M12 8h.01' },
  ],
  'layout-grid': [
    { kind: 'rect', x: 3, y: 3, width: 7, height: 7, rx: 1 },
    { kind: 'rect', x: 14, y: 3, width: 7, height: 7, rx: 1 },
    { kind: 'rect', x: 14, y: 14, width: 7, height: 7, rx: 1 },
    { kind: 'rect', x: 3, y: 14, width: 7, height: 7, rx: 1 },
  ],
  menu: [
    { kind: 'line', x1: 4, y1: 9, x2: 20, y2: 9 },
    { kind: 'line', x1: 4, y1: 15, x2: 14, y2: 15 },
  ],
  lock: [
    { kind: 'rect', x: 3, y: 11, width: 18, height: 11, rx: 2 },
    { kind: 'path', d: 'M7 11V7a5 5 0 0 1 10 0v4' },
  ],
  play: [{ kind: 'path', d: 'M6 3 20 12 6 21 6 3' }],
  'chevron-right': [{ kind: 'path', d: 'm9 18 6-6-6-6' }],
  'clipboard-paste': [
    { kind: 'path', d: 'M15 2H9a1 1 0 0 0-1 1v2c0 .6.4 1 1 1h6c.6 0 1-.4 1-1V3c0-.6-.4-1-1-1Z' },
    { kind: 'path', d: 'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2M16 4h2a2 2 0 0 1 2 2v2M11 14h10' },
    { kind: 'path', d: 'm17 10 4 4-4 4' },
  ],
  'trash-2': [
    { kind: 'path', d: 'M3 6h18' },
    { kind: 'path', d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' },
    { kind: 'path', d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' },
    { kind: 'line', x1: 10, y1: 11, x2: 10, y2: 17 },
    { kind: 'line', x1: 14, y1: 11, x2: 14, y2: 17 },
  ],
  check: [{ kind: 'path', d: 'M20 6 9 17l-5-5' }],
  plus: [
    { kind: 'path', d: 'M5 12h14' },
    { kind: 'path', d: 'M12 5v14' },
  ],
  'circle-alert': [
    { kind: 'circle', cx: 12, cy: 12, r: 10 },
    { kind: 'line', x1: 12, y1: 8, x2: 12, y2: 12 },
    { kind: 'line', x1: 12, y1: 16, x2: 12.01, y2: 16 },
  ],
  pencil: [
    {
      kind: 'path',
      d: 'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
    },
    { kind: 'path', d: 'm15 5 4 4' },
  ],
  'rotate-ccw': [
    { kind: 'path', d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' },
    { kind: 'path', d: 'M3 3v5h5' },
  ],
  'rotate-cw': [
    { kind: 'path', d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' },
    { kind: 'path', d: 'M21 3v5h-5' },
  ],
  recap: [
    { kind: 'line', x1: 4, y1: 6, x2: 20, y2: 6 },
    { kind: 'line', x1: 4, y1: 10, x2: 20, y2: 10 },
    { kind: 'line', x1: 4, y1: 14, x2: 14, y2: 14 },
    { kind: 'line', x1: 4, y1: 18, x2: 12, y2: 18 },
  ],
  'git-pull-request': [
    { kind: 'circle', cx: 18, cy: 18, r: 3 },
    { kind: 'circle', cx: 6, cy: 6, r: 3 },
    { kind: 'path', d: 'M13 6h3a2 2 0 0 1 2 2v7' },
    { kind: 'line', x1: 6, y1: 9, x2: 6, y2: 21 },
  ],
  'external-link': [
    { kind: 'path', d: 'M15 3h6v6' },
    { kind: 'path', d: 'M10 14 21 3' },
    { kind: 'path', d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' },
  ],
  gauge: [
    { kind: 'path', d: 'm12 14 4-4' },
    { kind: 'path', d: 'M3.34 19a10 10 0 1 1 17.32 0' },
  ],
  'maximize-2': [
    { kind: 'path', d: 'M15 3h6v6' },
    { kind: 'path', d: 'M9 21H3v-6' },
    { kind: 'line', x1: 21, y1: 3, x2: 14, y2: 10 },
    { kind: 'line', x1: 3, y1: 21, x2: 10, y2: 14 },
  ],
  smartphone: [
    { kind: 'rect', x: 5, y: 2, width: 14, height: 20, rx: 2 },
    { kind: 'path', d: 'M12 18h.01' },
  ],
  square: [{ kind: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 2 }],
  'square-check': [
    { kind: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 2 },
    { kind: 'path', d: 'm9 12 2 2 4-4' },
  ],
  'square-terminal': [
    { kind: 'path', d: 'm7 11 2-2-2-2' },
    { kind: 'path', d: 'M11 13h4' },
    { kind: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 2 },
  ],
  folder: [
    {
      kind: 'path',
      d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
    },
  ],
  'folder-open': [
    {
      kind: 'path',
      d: 'm6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2',
    },
  ],
  file: [
    {
      kind: 'path',
      d: 'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z',
    },
    { kind: 'path', d: 'M14 2v5a1 1 0 0 0 1 1h5' },
  ],
  'file-text': [
    {
      kind: 'path',
      d: 'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z',
    },
    { kind: 'path', d: 'M14 2v5a1 1 0 0 0 1 1h5' },
    { kind: 'path', d: 'M10 9H8' },
    { kind: 'path', d: 'M16 13H8' },
    { kind: 'path', d: 'M16 17H8' },
  ],
  search: [
    { kind: 'path', d: 'm21 21-4.34-4.34' },
    { kind: 'circle', cx: 11, cy: 11, r: 8 },
  ],
  'image-plus': [
    { kind: 'path', d: 'M16 5h6' },
    { kind: 'path', d: 'M19 2v6' },
    { kind: 'path', d: 'M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5' },
    { kind: 'path', d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' },
    { kind: 'circle', cx: 9, cy: 9, r: 2 },
  ],
  image: [
    { kind: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 2 },
    { kind: 'circle', cx: 9, cy: 9, r: 2 },
    { kind: 'path', d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' },
  ],
  x: [
    { kind: 'path', d: 'M18 6 6 18' },
    { kind: 'path', d: 'm6 6 12 12' },
  ],
  bot: [
    { kind: 'path', d: 'M12 8V4H8' },
    { kind: 'rect', x: 4, y: 8, width: 16, height: 12, rx: 2 },
    { kind: 'path', d: 'M2 14h2' },
    { kind: 'path', d: 'M20 14h2' },
    { kind: 'path', d: 'M15 13v2' },
    { kind: 'path', d: 'M9 13v2' },
  ],
  'list-todo': [
    { kind: 'rect', x: 3, y: 5, width: 6, height: 6, rx: 1 },
    { kind: 'path', d: 'm3 17 2 2 4-4' },
    { kind: 'path', d: 'M13 6h8' },
    { kind: 'path', d: 'M13 12h8' },
    { kind: 'path', d: 'M13 18h8' },
  ],
  mic: [
    { kind: 'path', d: 'M12 19v3' },
    { kind: 'path', d: 'M19 10v2a7 7 0 0 1-14 0v-2' },
    { kind: 'rect', x: 9, y: 2, width: 6, height: 13, rx: 3 },
  ],
  keyboard: [
    { kind: 'path', d: 'M10 8h.01' },
    { kind: 'path', d: 'M12 12h.01' },
    { kind: 'path', d: 'M14 8h.01' },
    { kind: 'path', d: 'M16 12h.01' },
    { kind: 'path', d: 'M18 8h.01' },
    { kind: 'path', d: 'M6 8h.01' },
    { kind: 'path', d: 'M7 16h10' },
    { kind: 'path', d: 'M8 12h.01' },
    { kind: 'rect', x: 2, y: 4, width: 20, height: 16, rx: 2 },
  ],
  wifi: [
    { kind: 'path', d: 'M12 20h.01' },
    { kind: 'path', d: 'M2 8.82a15 15 0 0 1 20 0' },
    { kind: 'path', d: 'M5 12.859a10 10 0 0 1 14 0' },
    { kind: 'path', d: 'M8.5 16.429a5 5 0 0 1 7 0' },
  ],
  'wifi-off': [
    { kind: 'path', d: 'M12 20h.01' },
    { kind: 'path', d: 'M8.5 16.429a5 5 0 0 1 7 0' },
    { kind: 'path', d: 'M5 12.859a10 10 0 0 1 5.17-2.69' },
    { kind: 'path', d: 'M19 12.859a10 10 0 0 0-2.007-1.523' },
    { kind: 'path', d: 'M2 8.82a15 15 0 0 1 4.177-2.643' },
    { kind: 'path', d: 'M22 8.82a15 15 0 0 0-11.288-3.764' },
    { kind: 'path', d: 'm2 2 20 20' },
  ],
  monitor: [
    { kind: 'rect', x: 2, y: 3, width: 20, height: 14, rx: 2 },
    { kind: 'line', x1: 8, y1: 21, x2: 16, y2: 21 },
    { kind: 'line', x1: 12, y1: 17, x2: 12, y2: 21 },
  ],
  shield: [
    {
      kind: 'path',
      d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
    },
  ],
} satisfies Record<string, Shape[]>

export type IconName = keyof typeof icons

/**
 * Tiny 2D canvas drawings used as nearest-filtered textures in the workspace scene.
 * They are deliberately low resolution so they read as pixel art once upscaled.
 */
import {
  SCREEN_CODE_LINE_COUNT,
  SCREEN_TEST_COUNT,
  createSeededRandom,
  type ScreenFrame,
  type WorkspaceTheme
} from './timeline';

type Context = CanvasRenderingContext2D;

const SYNTAX = {
  keyword: '#c792ea',
  function: '#82aaff',
  string: '#c3e88d',
  plain: '#d6deeb',
  comment: '#5f7a86',
  number: '#f78c6c',
  decorator: '#ffcb6b'
} as const;

type Tone = keyof typeof SYNTAX;
type CodeLine = { indent: number; tokens: ReadonlyArray<readonly [Tone, number]> };

/** Abstract Python test source: token widths in texture pixels, not real characters. */
const CODE_LINES: readonly CodeLine[] = [
  { indent: 0, tokens: [['decorator', 26]] },
  {
    indent: 0,
    tokens: [
      ['keyword', 8],
      ['function', 38],
      ['plain', 10]
    ]
  },
  {
    indent: 6,
    tokens: [
      ['plain', 14],
      ['function', 22],
      ['string', 20]
    ]
  },
  {
    indent: 6,
    tokens: [
      ['plain', 12],
      ['function', 26],
      ['number', 6]
    ]
  },
  { indent: 0, tokens: [] },
  { indent: 6, tokens: [['comment', 40]] },
  {
    indent: 6,
    tokens: [
      ['keyword', 14],
      ['plain', 12],
      ['keyword', 6],
      ['number', 8]
    ]
  },
  {
    indent: 6,
    tokens: [
      ['keyword', 14],
      ['function', 20],
      ['string', 24]
    ]
  },
  {
    indent: 6,
    tokens: [
      ['keyword', 14],
      ['plain', 30]
    ]
  }
];

if (CODE_LINES.length !== SCREEN_CODE_LINE_COUNT) {
  throw new Error('Workspace screen code lines and timeline length must match.');
}

const TEST_NAME_WIDTHS = [30, 22, 34, 26, 24, 32, 20, 28] as const;

if (TEST_NAME_WIDTHS.length !== SCREEN_TEST_COUNT) {
  throw new Error('Workspace screen test names and timeline length must match.');
}

/** Monitor texture size; matches the 16:9-ish monitor panel. */
export const MONITOR_TEXTURE = { width: 160, height: 92 } as const;
export const LAPTOP_TEXTURE = { width: 64, height: 40 } as const;

function lineWidth(line: CodeLine): number {
  return line.tokens.reduce((total, [, width]) => total + width + 2, line.indent);
}

function drawCodeLine(ctx: Context, line: CodeLine, x: number, y: number, limit: number): number {
  let cursor = x + line.indent;
  let remaining = limit - line.indent;
  for (const [tone, width] of line.tokens) {
    if (remaining <= 0) break;
    const visible = Math.min(width, remaining);
    ctx.fillStyle = SYNTAX[tone];
    ctx.fillRect(cursor, y, visible, 2);
    cursor += width + 2;
    remaining -= width + 2;
  }
  return Math.min(cursor, x + limit);
}

export function drawMonitorScreen(ctx: Context, frame: ScreenFrame): void {
  const { width, height } = MONITOR_TEXTURE;
  ctx.imageSmoothingEnabled = false;

  // Editor chrome.
  ctx.fillStyle = '#1b1e28';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#12141b';
  ctx.fillRect(0, 0, width, 8);
  ctx.fillStyle = '#1b1e28';
  ctx.fillRect(3, 2, 34, 6);
  ctx.fillStyle = '#ffcb6b';
  ctx.fillRect(6, 4, 3, 2);
  ctx.fillStyle = '#9aa4c0';
  ctx.fillRect(11, 4, 22, 2);
  ctx.fillStyle = '#3a3f52';
  ctx.fillRect(41, 4, 20, 2);
  ctx.fillStyle = '#12141b';
  ctx.fillRect(0, 8, 9, height - 8);

  // Code area.
  const codeTop = 12;
  const lineHeight = 5;
  for (let index = 0; index < SCREEN_CODE_LINE_COUNT; index += 1) {
    const line = CODE_LINES[index];
    if (!line) continue;
    const y = codeTop + index * lineHeight;
    ctx.fillStyle = index === frame.codeLines ? '#7b84a8' : '#3a3f52';
    ctx.fillRect(3, y, 3, 2);

    if (index < frame.codeLines) {
      drawCodeLine(ctx, line, 13, y, width);
    } else if (index === frame.codeLines && frame.phase === 'writing') {
      const end = drawCodeLine(ctx, line, 13, y, lineWidth(line) * frame.cursorProgress);
      if (frame.cursorVisible) {
        ctx.fillStyle = '#eeffff';
        ctx.fillRect(Math.max(13 + line.indent, end), y - 1, 1, 4);
      }
    }
  }

  // Terminal panel.
  const terminalTop = 58;
  ctx.fillStyle = '#12141b';
  ctx.fillRect(9, terminalTop, width - 9, height - terminalTop);
  ctx.fillStyle = '#2b2f40';
  ctx.fillRect(9, terminalTop, width - 9, 1);
  ctx.fillStyle = '#82aaff';
  ctx.fillRect(13, terminalTop + 3, 4, 2);
  ctx.fillStyle = '#d6deeb';
  ctx.fillRect(19, terminalTop + 3, 28, 2);

  if (frame.phase === 'writing') {
    if (frame.cursorVisible) {
      ctx.fillStyle = '#d6deeb';
      ctx.fillRect(49, terminalTop + 2, 2, 4);
    }
    return;
  }

  for (let index = 0; index < frame.testsReported; index += 1) {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = 13 + column * 72;
    const y = terminalTop + 8 + row * 5;
    ctx.fillStyle = '#5fd38d';
    ctx.fillRect(x, y, 3, 3);
    ctx.fillStyle = '#8a93ad';
    ctx.fillRect(x + 5, y + 1, TEST_NAME_WIDTHS[index] ?? 24, 1);
  }

  if (frame.phase === 'running') {
    const progress = frame.testsReported / SCREEN_TEST_COUNT;
    ctx.fillStyle = '#2b2f40';
    ctx.fillRect(width - 52, terminalTop + 3, 46, 2);
    ctx.fillStyle = '#82aaff';
    ctx.fillRect(width - 52, terminalTop + 3, Math.round(46 * progress), 2);
    return;
  }

  ctx.fillStyle = '#1f6f4a';
  ctx.fillRect(width - 52, terminalTop + 1, 46, 6);
  ctx.fillStyle = '#7dffb2';
  ctx.fillRect(width - 49, terminalTop + 3, 3, 2);
  ctx.fillRect(width - 44, terminalTop + 3, 36, 2);
}

export function drawLaptopScreen(ctx: Context, frame: ScreenFrame): void {
  const { width, height } = LAPTOP_TEXTURE;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#f4f6fb';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#4d55d7';
  ctx.fillRect(0, 0, width, 5);
  ctx.fillStyle = '#c9cde0';
  ctx.fillRect(4, 9, 26, 2);

  // CI pipeline: build → unit → integration → hardware-in-the-loop.
  const stages = 4;
  const completed =
    frame.phase === 'writing'
      ? 1
      : frame.phase === 'running'
        ? 1 + Math.floor((frame.testsReported / SCREEN_TEST_COUNT) * (stages - 1))
        : stages;
  for (let index = 0; index < stages; index += 1) {
    const x = 4 + index * 15;
    const done = index < completed;
    const active = index === completed;
    ctx.fillStyle = done ? '#2f9e66' : active ? '#e5a530' : '#c9cde0';
    ctx.fillRect(x, 17, 10, 8);
    if (index < stages - 1) {
      ctx.fillStyle = '#9aa0b5';
      ctx.fillRect(x + 10, 21, 5, 1);
    }
  }
  ctx.fillStyle = '#d9dcea';
  for (let row = 0; row < 3; row += 1) ctx.fillRect(4, 30 + row * 3, 40 - row * 9, 1);
}

export function drawWhiteboard(ctx: Context, width: number, height: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#fbfbf7';
  ctx.fillRect(0, 0, width, height);

  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
  };
  const arrow = (x: number, y: number, length: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, length, 1);
    ctx.fillRect(x + length - 2, y - 1, 1, 3);
  };

  // Given → When → Then, followed by a green check.
  box(4, 8, 18, 11, '#3a62d9');
  box(30, 8, 18, 11, '#3a62d9');
  box(56, 8, 18, 11, '#3a62d9');
  arrow(22, 13, 8, '#4a4f5c');
  arrow(48, 13, 8, '#4a4f5c');
  ctx.fillStyle = '#4a4f5c';
  for (const x of [7, 33, 59]) ctx.fillRect(x, 13, 12, 1);
  ctx.fillStyle = '#2f9e66';
  ctx.fillRect(80, 14, 2, 2);
  ctx.fillRect(82, 16, 2, 2);
  ctx.fillRect(84, 10, 2, 6);

  // A latency curve sketch and a few notes.
  ctx.fillStyle = '#d0452f';
  const curve = [30, 29, 27, 26, 26, 24, 22, 21, 21, 20, 19, 19, 18];
  curve.forEach((y, index) => ctx.fillRect(8 + index * 4, y + 6, 4, 1));
  ctx.fillStyle = '#4a4f5c';
  ctx.fillRect(6, 24, 1, 16);
  ctx.fillRect(6, 39, 56, 1);
  ctx.fillStyle = '#7a7f8c';
  for (let row = 0; row < 4; row += 1) ctx.fillRect(68, 26 + row * 4, 22 - (row % 2) * 7, 1);
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(width - 14, height - 14, 9, 9);
  ctx.fillStyle = '#ef8ab0';
  ctx.fillRect(width - 26, height - 12, 9, 9);
}

export function drawHomeWindowView(
  ctx: Context,
  width: number,
  height: number,
  theme: WorkspaceTheme
): void {
  ctx.imageSmoothingEnabled = false;
  const random = createSeededRandom(17);
  const bands =
    theme === 'light'
      ? ['#9cc8f2', '#acd3f5', '#bfdcf6', '#d4e8f7']
      : ['#0d1330', '#141b3f', '#1b2350', '#26305f'];
  bands.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      0,
      Math.floor((index * height) / bands.length),
      width,
      Math.ceil(height / bands.length)
    );
  });

  if (theme === 'light') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(4, 6, 10, 3);
    ctx.fillRect(7, 4, 5, 2);
    ctx.fillRect(width - 14, 12, 9, 2);
  } else {
    ctx.fillStyle = '#f4f1d0';
    ctx.fillRect(width - 11, 4, 5, 5);
    ctx.fillStyle = bands[0] ?? '#0d1330';
    ctx.fillRect(width - 9, 3, 4, 4);
    ctx.fillStyle = '#dfe6ff';
    for (let index = 0; index < 10; index += 1) {
      ctx.fillRect(Math.floor(random() * width), Math.floor(random() * height * 0.55), 1, 1);
    }
  }

  // Tree canopy and rooftops.
  ctx.fillStyle = theme === 'light' ? '#4f9a52' : '#1f3a33';
  ctx.fillRect(0, height - 12, 9, 12);
  ctx.fillRect(2, height - 15, 6, 3);
  ctx.fillStyle = theme === 'light' ? '#c98a5a' : '#3b2c3a';
  ctx.fillRect(10, height - 8, width - 10, 8);
  ctx.fillStyle = theme === 'light' ? '#a5603d' : '#2a1f2b';
  ctx.fillRect(13, height - 11, 8, 3);
  ctx.fillRect(width - 12, height - 10, 9, 2);
  if (theme === 'dark') {
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(16, height - 5, 2, 2);
    ctx.fillRect(width - 8, height - 5, 2, 2);
  }
}

export function drawSkyline(
  ctx: Context,
  width: number,
  height: number,
  theme: WorkspaceTheme
): void {
  ctx.imageSmoothingEnabled = false;
  const random = createSeededRandom(42);
  const bands =
    theme === 'light'
      ? ['#a9cdf0', '#b8d6f2', '#c8e0f4', '#dbeaf5']
      : ['#0b1029', '#111838', '#172045', '#1f2a55'];
  bands.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      0,
      Math.floor((index * height) / bands.length),
      width,
      Math.ceil(height / bands.length)
    );
  });

  const far = theme === 'light' ? '#9fb1c9' : '#1a2140';
  const near = theme === 'light' ? '#7489a8' : '#232b4f';
  const lit = theme === 'light' ? '#c7d6ea' : '#ffd88a';
  let x = 0;
  while (x < width) {
    const w = 6 + Math.floor(random() * 8);
    const h = 10 + Math.floor(random() * (height * 0.45));
    ctx.fillStyle = far;
    ctx.fillRect(x, height - h - 6, w, h + 6);
    x += w + 1;
  }
  x = 2;
  while (x < width) {
    const w = 8 + Math.floor(random() * 9);
    const h = 8 + Math.floor(random() * (height * 0.35));
    const top = height - h;
    ctx.fillStyle = near;
    ctx.fillRect(x, top, w, h);
    for (let wy = top + 2; wy < height - 1; wy += 3) {
      for (let wx = x + 1; wx < x + w - 1; wx += 2) {
        if (random() < (theme === 'light' ? 0.35 : 0.45)) {
          ctx.fillStyle = lit;
          ctx.fillRect(wx, wy, 1, 1);
        }
      }
    }
    x += w + 2 + Math.floor(random() * 4);
  }
}

export function drawWoodFloor(ctx: Context, width: number, height: number): void {
  ctx.imageSmoothingEnabled = false;
  const random = createSeededRandom(7);
  const shades = ['#b98a5e', '#c3956a', '#ae8056', '#bd9064'];
  const plank = 4;
  for (let column = 0; column < width / plank; column += 1) {
    ctx.fillStyle = shades[column % shades.length] ?? '#b98a5e';
    ctx.fillRect(column * plank, 0, plank, height);
    ctx.fillStyle = '#946a44';
    ctx.fillRect(column * plank, 0, 1, height);
    const seam = Math.floor(random() * height);
    ctx.fillRect(column * plank, seam, plank, 1);
  }
}

export function drawCarpet(ctx: Context, width: number, height: number): void {
  ctx.imageSmoothingEnabled = false;
  const tile = 4;
  for (let y = 0; y < height / tile; y += 1) {
    for (let x = 0; x < width / tile; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#8d939c' : '#7f8690';
      ctx.fillRect(x * tile, y * tile, tile, tile);
    }
  }
  ctx.fillStyle = '#737a85';
  for (let index = 0; index < width; index += 7) ctx.fillRect(index, (index * 5) % height, 1, 1);
}

export function drawRug(ctx: Context, width: number, height: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#5b62c9';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#7b82e0';
  ctx.fillRect(1, 1, width - 2, 1);
  ctx.fillRect(1, height - 2, width - 2, 1);
  ctx.fillRect(1, 1, 1, height - 2);
  ctx.fillRect(width - 2, 1, 1, height - 2);
  ctx.fillStyle = '#e7d9b8';
  for (let x = 4; x < width - 4; x += 4) {
    ctx.fillRect(x, Math.floor(height / 2) - 1, 2, 2);
  }
}

export function drawPoster(ctx: Context, width: number, height: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#20263b';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f2b45a';
  ctx.fillRect(width - 9, 4, 5, 5);
  ctx.fillStyle = '#4d55d7';
  for (let x = 0; x < width; x += 1) {
    const peak = Math.abs((x % 12) - 6);
    ctx.fillRect(x, height - 10 - (6 - peak), 1, 10 + (6 - peak));
  }
  ctx.fillStyle = '#8d93ff';
  for (let x = 3; x < width; x += 1) {
    const peak = Math.abs(((x + 4) % 10) - 5);
    ctx.fillRect(x, height - 5 - (5 - peak) / 2, 1, 5 + (5 - peak) / 2);
  }
}

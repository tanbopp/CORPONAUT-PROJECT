export type CharacterPose =
  | 'walk'
  | 'type'
  | 'phone'
  | 'coffee'
  | 'carry'
  | 'chat'
  | 'yawn'
  | 'stress'
  | 'celebrate';

export interface CharacterAppearance {
  skin: string;
  skinDark: string;
  hair: string;
  hairStyle: 0 | 1 | 2 | 3;
  shirt: string;
  shirtDark: string;
  pants: string;
  pantsDark: string;
  isBoss: boolean;
  tieColor?: string;
  isStar?: boolean;
  isGuest?: boolean;
}

export const SKIN_TONES: ReadonlyArray<{ main: string; dark: string }> = [
  { main: '#f4c7a1', dark: '#d8a27a' },
  { main: '#e7b185', dark: '#c78c62' },
  { main: '#d49a6a', dark: '#b3784a' },
  { main: '#f7d5b8', dark: '#ddb08f' },
  { main: '#b97e56', dark: '#945f3d' },
];

export const HAIR_COLORS: readonly string[] = [
  '#1f1a24',
  '#3b261d',
  '#5a3a26',
  '#283040',
  '#4f3727',
];

export const PANTS_COLORS: ReadonlyArray<{ main: string; dark: string }> = [
  { main: '#2b3347', dark: '#1c2230' },
  { main: '#3d4557', dark: '#292f3d' },
  { main: '#38302c', dark: '#241e1b' },
  { main: '#253940', dark: '#18262b' },
];

export function drawPixelMap(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rows: readonly string[],
  palette: Record<string, string>,
): void {
  const rx = Math.round(ox);
  const ry = Math.round(oy);
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(rx + x, ry + y, 1, 1);
    }
  }
}

// Detailed 10x18 proportional human sprite — IDENTICAL scale for Boss AND all Employees!
export function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  footX: number,
  footY: number,
  app: CharacterAppearance,
  pose: CharacterPose,
  frame: number, // 0..3 for walk, 0..1 for idle/actions
): void {
  const x = Math.round(footX - 5);
  const y = Math.round(footY - 17);
  const walkStep = ((frame % 4) + 4) % 4;
  const bob = pose === 'walk' ? (walkStep === 1 || walkStep === 3 ? -1 : 0) : pose === 'celebrate' && frame % 2 === 1 ? -1 : 0;

  // Grounded contact shadow on floor
  ctx.fillStyle = 'rgba(10, 12, 20, 0.34)';
  ctx.fillRect(x + 1, Math.round(footY) - 1, 8, 2);

  const pal: Record<string, string> = {
    o: '#161722', // dark pixel outline
    h: app.hair,
    s: app.skin,
    d: app.skinDark,
    e: '#161722', // eyes
    m: pose === 'yawn' ? '#5c2b2b' : pose === 'stress' ? '#8c3b3b' : '#b87b64', // mouth
    c: app.shirt,
    k: app.shirtDark,
    w: '#f1f5f9', // white collar / shirt / mug
    t: app.tieColor ?? '#cbd5e1',
    p: app.pants,
    q: app.pantsDark,
    b: '#1d1e29', // shoes
    g: '#eab308', // gold / star / badge
    x: '#d6a46c', // carried box
    y: '#a8753e', // carried box dark
  };

  // Hair variations (4 styles)
  const hairTop =
    app.hairStyle === 0
      ? ['..oooooo..', '.ohhhhhho.']
      : app.hairStyle === 1
        ? ['..oooooo..', '.ohhhhhho.']
        : app.hairStyle === 2
          ? ['.oo.oooo..', '.ohhhhhho.']
          : ['..oooooo..', 'oohhhhhhoo'];

  const faceMid =
    pose === 'yawn'
      ? '.osssmdso.'
      : pose === 'stress'
        ? '.ossmmdso.'
        : '.osssmdso.';

  const headRows = [
    hairTop[0]!,
    hairTop[1]!,
    app.hairStyle === 1 ? '.ohseeshho' : '.ohseesho.',
    app.hairStyle === 1 ? '.ohssssdho' : '.osssssdo.',
    faceMid,
    '..osssdo..', // neck/chin
  ];

  // Torso & Arms by pose
  let bodyRows: string[];
  if (pose === 'type') {
    const tAlt = frame % 2 === 0;
    bodyRows = app.isBoss
      ? [
          '.oocwwcko.',
          tAlt ? 'osccwtckso' : '.occwtcko.',
          tAlt ? '.occwtcko.' : 'osccwtckso',
          '.ooccckko.',
          '..opppqo..',
        ]
      : [
          '.ooccckko.',
          tAlt ? 'oscccckkso' : '.occcckko.',
          tAlt ? '.occcckko.' : 'oscccckkso',
          '.ooccckko.',
          '..opppqo..',
        ];
  } else if (pose === 'phone') {
    bodyRows = [
      '.oocwwckbo',
      '.occcwtkso',
      '.osccwtko.',
      '.ooccckko.',
      '..opppqo..',
    ];
  } else if (pose === 'coffee') {
    bodyRows = [
      '.oocwwcko.',
      'owwccwtko.',
      'osoccwtko.',
      '.ooccckko.',
      '..opppqo..',
    ];
  } else if (pose === 'carry') {
    bodyRows = [
      '.ooxxxxoo.',
      '.ooxxxyoo.',
      '.osyyyyso.',
      '.ooccckko.',
      '..opppqo..',
    ];
  } else if (pose === 'stress') {
    bodyRows = [
      'osocwwckso',
      'o.occwtk.o',
      '..occwtko.',
      '..occckko.',
      '..opppqo..',
    ];
  } else if (pose === 'celebrate') {
    bodyRows = [
      'soocwwckos',
      'o.occwtk.o',
      '..occwtko.',
      '..occckko.',
      '..opppqo..',
    ];
  } else {
    // Walk / chat / yawn standing arms
    const swing = pose === 'walk' && (walkStep === 0 || walkStep === 2);
    bodyRows = app.isBoss
      ? [
          '.oocwwcko.',
          swing ? 'osccwtckko' : '.occwtcko.',
          swing ? '.occwtckso' : 'osccwtckso',
          '.ooccckko.',
          '..opppqo..',
        ]
      : [
          '.ooccckko.',
          swing ? 'oscccckkko' : '.occcckko.',
          swing ? '.occcckkso' : 'oscccckkso',
          '.ooccckko.',
          '..opppqo..',
        ];
  }

  // 4-frame walking legs + grounded shoes
  let legRows: string[];
  if (pose === 'type') {
    legRows = ['..opppqo..', '..op..qo..', '..ob..bo..', '..........'];
  } else if (pose === 'walk') {
    if (walkStep === 0) {
      legRows = ['..opppqo..', '.opp..qq..', '.ob....bo.', '..........'];
    } else if (walkStep === 1) {
      legRows = ['..opppqo..', '..oppqqo..', '..ob..bo..', '..........'];
    } else if (walkStep === 2) {
      legRows = ['..opppqo..', '..pp..qqo.', '..bo..ob..', '..........'];
    } else {
      legRows = ['..opppqo..', '..oppqqo..', '..ob..bo..', '..........'];
    }
  } else {
    legRows = ['..opppqo..', '..op..qo..', '..op..qo..', '..ob..bo..'];
  }

  drawPixelMap(ctx, x, y + bob, [...headRows, ...bodyRows, ...legRows], pal);

  // Subtle status indicator pixels above head (yawn Z / star gold pixel / chat dot / guest badge)
  if (app.isStar) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x + 4, y + bob - 4, 2, 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x + 4, y + bob - 4, 1, 1);
  } else if (pose === 'yawn' && frame % 2 === 0) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x + 8, y + bob - 3, 2, 1);
    ctx.fillRect(x + 8, y + bob - 2, 1, 1);
    ctx.fillRect(x + 8, y + bob - 1, 2, 1);
  } else if (pose === 'phone' && frame % 2 === 0) {
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(x + 10, y + bob + 1, 1, 2);
  } else if (pose === 'chat' && frame % 2 === 0) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 8, y + bob - 3, 3, 2);
  } else if (app.isGuest) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 4, y + bob - 3, 2, 1);
  }
}

// Detailed pixel-art Potted Plant (pot + rim + soil + stem + layered leaves + dark outline)
const PLANT_MAP: readonly string[] = [
  '....oooo....',
  '..oogLLgoo..',
  '.ogLggggLgo.',
  'ogggGggGgggo',
  '.ooggGGggoo.',
  '..oooggooo..',
  '....oBBo....',
  '..ooBBBBoo..',
  '.oRRRRRRRRo.',
  '.oPpppppppo.',
  '..oPpppppo..',
  '..oPpppppo..',
  '...oooooo...',
];

export function drawDetailedPlant(ctx: CanvasRenderingContext2D, cx: number, baseY: number, swayPx: number): void {
  const x = Math.round(cx - 6);
  const y = Math.round(baseY - 13);
  ctx.fillStyle = 'rgba(10, 12, 20, 0.28)';
  ctx.fillRect(x + 2, Math.round(baseY) - 1, 8, 2);

  const pal: Record<string, string> = {
    o: '#1a1c26',
    L: '#6ee7b7',
    g: '#22c55e',
    G: '#15803d',
    B: '#5c3a21',
    R: '#d97757',
    P: '#c2593a',
    p: '#9a3e25',
  };
  drawPixelMap(ctx, x + swayPx, y, PLANT_MAP.slice(0, 7), pal);
  drawPixelMap(ctx, x, y + 7, PLANT_MAP.slice(7), pal);
}

// Detailed Cardboard Box Stack (outline + corrugated shading + packing tape + white label)
const BOX_MAP: readonly string[] = [
  '....oooooo....',
  '..ooLLLLLLoo..',
  '.oLLTTLLLLLLo.',
  'oLLLTTLLLLLLLo',
  'oMMMTTMMDDDDDo',
  'oMMMMMMMDDDDDo',
  'oMMWWMMMDDDDDo',
  'oMMWWMMMDDDDDo',
  '.ooMMMMMDDDoo.',
  '...ooMMMooo...',
  '.....ooo......',
];

export function drawDetailedBox(ctx: CanvasRenderingContext2D, cx: number, baseY: number): void {
  const x = Math.round(cx - 7);
  const y = Math.round(baseY - 11);
  ctx.fillStyle = 'rgba(10, 12, 20, 0.26)';
  ctx.fillRect(x + 2, Math.round(baseY) - 2, 10, 2);
  drawPixelMap(ctx, x, y, BOX_MAP, {
    o: '#221c18',
    L: '#d9ab73',
    T: '#f0dec0',
    M: '#ba884e',
    D: '#8f6232',
    W: '#f1f5f9',
  });
}

// Detailed Office Swivel Chair (curved backrest + cushion + stem + caster wheels)
const CHAIR_MAP: readonly string[] = [
  '..oooooo..',
  '.oLLLLLLo.',
  '.oLMMMMMo.',
  '.oLMMMMMo.',
  '.oDDDDDDo.',
  '..oMMMMo..',
  '..oDDDDo..',
  '....oo....',
  '..oo..oo..',
  '.o..oo..o.',
];

export function drawDetailedChair(ctx: CanvasRenderingContext2D, cx: number, baseY: number, accent = '#334155'): void {
  const x = Math.round(cx - 5);
  const y = Math.round(baseY - 10);
  drawPixelMap(ctx, x, y, CHAIR_MAP, {
    o: '#151722',
    L: '#475569',
    M: accent,
    D: '#1e293b',
  });
}

// Detailed Floor Fan (for Tier 1 Garage!)
export function drawFloorFan(ctx: CanvasRenderingContext2D, cx: number, baseY: number, frame: number): void {
  const x = Math.round(cx - 4);
  const y = Math.round(baseY - 12);
  const blades = frame % 2 === 0 ? 'a' : 'b';
  const rows = [
    '..oooo..',
    '.o' + blades + 'ww' + blades + 'o.',
    'o' + blades + 'wccw' + blades + 'o',
    '.o' + blades + 'ww' + blades + 'o.',
    '..oooo..',
    '...oo...',
    '...oo...',
    '...oo...',
    '..oooo..',
    '.oDDDDoo',
  ];
  drawPixelMap(ctx, x, y, rows, {
    o: '#181a24',
    w: '#cbd5e1',
    c: '#64748b',
    a: '#94a3b8',
    b: '#e2e8f0',
    D: '#475569',
  });
}

// Detailed Trophy Shelf (appears at high Reputation!)
const TROPHY_MAP: readonly string[] = [
  '.oooooooo.',
  'oW.g..g.Wo',
  'oW.G..G.Wo',
  'oWWWWWWWWo',
  'oD.y..g.Do',
  'oDDDDDDDDo',
  'oDDDDDDDDo',
  '.oooooooo.',
];

export function drawTrophyCase(ctx: CanvasRenderingContext2D, cx: number, baseY: number): void {
  const x = Math.round(cx - 5);
  const y = Math.round(baseY - 8);
  drawPixelMap(ctx, x, y, TROPHY_MAP, {
    o: '#1c1816',
    W: '#92400e',
    D: '#78350f',
    g: '#fde047',
    G: '#eab308',
    y: '#f59e0b',
  });
}

// Detailed Coffee / Pantry Machine
const COFFEE_MAP: readonly string[] = [
  '.oooooo.',
  'oLLLLLLo',
  'oLccccLo',
  'oL.ww.Lo',
  'oL.ww.Lo',
  'oDDDDDDo',
  '.oooooo.',
];

export function drawCoffeeStation(ctx: CanvasRenderingContext2D, cx: number, baseY: number, steamTick: number): void {
  const x = Math.round(cx - 4);
  const y = Math.round(baseY - 7);
  drawPixelMap(ctx, x, y, COFFEE_MAP, {
    o: '#181a24',
    L: '#64748b',
    c: '#1e293b',
    w: '#f8fafc',
    D: '#334155',
  });
  ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
  ctx.fillRect(x + 3 + (steamTick % 2), y - 2 - (steamTick % 2), 1, 2);
}

// Detailed Parked Mini Car (for Tier 6 Own Building parking area!)
const CAR_MAP: readonly string[] = [
  '....oooooo....',
  '..ooWWWWWWoo..',
  '.oCCWWWWWWCCo.',
  'oCCCCCCCCCCCCo',
  'oCCooCCCCooCCo',
  '.oooo....oooo.',
];

export function drawParkedCar(ctx: CanvasRenderingContext2D, cx: number, baseY: number, bodyColor: string): void {
  const x = Math.round(cx - 7);
  const y = Math.round(baseY - 6);
  ctx.fillStyle = 'rgba(10, 12, 20, 0.35)';
  ctx.fillRect(x + 1, Math.round(baseY) - 1, 12, 2);
  drawPixelMap(ctx, x, y, CAR_MAP, {
    o: '#151722',
    W: '#bae6fd',
    C: bodyColor,
  });
}

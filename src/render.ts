import { DIVISION_MAP, DIVISIONS, type BusinessCategory, type DivisionId } from './data';
import {
  getCategory,
  getDivisionMetrics,
  getTotalStaffCount,
  getUnlockedDivisionCount,
  getWealthTier,
} from './economy';
import type { GameState } from './state';

const VW = 288;
const VH = 216;
const ORIGIN_X = 144;
const ORIGIN_Y = 72;
const TILE_HALF_W = 14;
const TILE_HALF_H = 7;
const GRID_SIZE = 9;
const WALL_H = 52;

interface FloatingMoney {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  text: string;
  isCrit: boolean;
}

interface BillParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  kind: 'bill' | 'coin' | 'spark';
}

interface WalkingEmployee {
  gx: number;
  gy: number;
  targetGx: number;
  targetGy: number;
  speed: number;
  pauseTimer: number;
  walkPhase: number;
  shirtColor: string;
  hairColor: string;
  hasFolder: boolean;
}

interface RenderItem {
  depth: number;
  draw: () => void;
}

interface ViewTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  cssWidth: number;
  cssHeight: number;
}

// Clear isometric walkway waypoints around the central boss rug (avoids walking through desks!)
const WALKWAY_WAYPOINTS: ReadonlyArray<{ gx: number; gy: number }> = [
  { gx: 2.5, gy: 2.5 },
  { gx: 4.5, gy: 2.4 },
  { gx: 6.2, gy: 2.5 },
  { gx: 6.3, gy: 4.4 },
  { gx: 6.1, gy: 6.4 },
  { gx: 4.4, gy: 6.5 },
  { gx: 2.6, gy: 6.2 },
  { gx: 2.5, gy: 4.4 },
  { gx: 3.4, gy: 7.4 },
  { gx: 5.5, gy: 7.5 },
];

const HAIR_PALETTE: readonly string[] = ['#241b29', '#4a2e1b', '#6b4226', '#1e293b', '#3f2e21'];

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return hex;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return hex;
  }
  const nr = clampByte(r * factor);
  const ng = clampByte(g * factor);
  const nb = clampByte(b * factor);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

export class OfficeRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pixelCanvas: HTMLCanvasElement;
  private readonly pctx: CanvasRenderingContext2D;

  private dpr = 1;
  private view: ViewTransform = {
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    cssWidth: VW,
    cssHeight: VH,
  };

  private animTime = 0;
  private typingFrame = 0;
  private typingTimer = 0;
  private burstTimer = 0;
  private deskBounce = 0;
  private clickRingTimer = 0;

  private readonly floatingTexts: FloatingMoney[] = [];
  private readonly particles: BillParticle[] = [];
  private readonly walkers: WalkingEmployee[] = [];
  private walkerSeed = 1;

  // Boss desk anchor in virtual pixel space (centered at grid gx=4.5, gy=4.5)
  private readonly bossDeskCenter = {
    x: ORIGIN_X,
    y: Math.round(ORIGIN_Y + 9 * TILE_HALF_H), // 135
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Gagal menginisialisasi konteks Canvas 2D.');
    }
    this.ctx = ctx;

    this.pixelCanvas = document.createElement('canvas');
    this.pixelCanvas.width = VW;
    this.pixelCanvas.height = VH;
    const pctx = this.pixelCanvas.getContext('2d', { alpha: true });
    if (!pctx) {
      throw new Error('Gagal menginisialisasi buffer pixel offscreen.');
    }
    pctx.imageSmoothingEnabled = false;
    this.pctx = pctx;

    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, Math.floor(rect.width));
    const cssHeight = Math.max(1, Math.floor(rect.height));

    // Cap devicePixelRatio at 2 per performance requirement
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.max(1, Math.floor(cssWidth * this.dpr));
    const targetH = Math.max(1, Math.floor(cssHeight * this.dpr));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const scaleX = cssWidth / VW;
    const scaleY = cssHeight / VH;
    let scale = Math.min(scaleX, scaleY) * 0.97;

    const intScale = Math.floor(scale);
    if (intScale >= 2 && intScale / scale >= 0.82) {
      scale = intScale;
    }
    scale = Math.max(0.5, scale);

    const drawW = VW * scale;
    const drawH = VH * scale;

    this.view = {
      offsetX: Math.floor((cssWidth - drawW) / 2),
      offsetY: Math.floor((cssHeight - drawH) / 2),
      scale,
      cssWidth,
      cssHeight,
    };
  }

  public hitTestBossDesk(clientX: number, clientY: number): { hit: boolean; vx: number; vy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    const vx = (localX - this.view.offsetX) / this.view.scale;
    const vy = (localY - this.view.offsetY) / this.view.scale;

    const dx = vx - this.bossDeskCenter.x;
    const dy = vy - (this.bossDeskCenter.y - 6);
    const hit = Math.abs(dx) <= 46 && Math.abs(dy) <= 36;

    return { hit, vx, vy };
  }

  public spawnWorkFeedback(
    label: string,
    isCrit: boolean,
    enableParticles: boolean,
    vx?: number,
    vy?: number,
  ): void {
    this.burstTimer = 0.65;
    this.deskBounce = 1;
    this.clickRingTimer = 0.32;
    this.typingFrame = 1 - this.typingFrame;
    this.typingTimer = 0;

    const spawnX =
      vx !== undefined
        ? Math.max(40, Math.min(VW - 40, vx))
        : this.bossDeskCenter.x + (Math.random() - 0.5) * 18;
    const spawnY =
      vy !== undefined
        ? Math.max(26, Math.min(VH - 34, vy - 6))
        : this.bossDeskCenter.y - 26;

    if (this.floatingTexts.length > 24) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x: spawnX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 14,
      vy: isCrit ? -34 : -26,
      age: 0,
      maxAge: isCrit ? 1.15 : 0.9,
      text: isCrit ? `VIRAL! +${label}` : `+${label}`,
      isCrit,
    });

    if (!enableParticles) {
      return;
    }

    const count = isCrit ? 7 : 4;
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 48) {
        this.particles.shift();
      }
      this.particles.push({
        x: spawnX + (Math.random() - 0.5) * 12,
        y: spawnY + 4,
        vx: (Math.random() - 0.5) * 46,
        vy: -24 - Math.random() * 28,
        age: 0,
        maxAge: 0.65 + Math.random() * 0.35,
        kind: i % 3 === 0 ? 'coin' : isCrit && i === 1 ? 'spark' : 'bill',
      });
    }
  }

  public updateVisuals(dt: number, state?: GameState): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    this.animTime += safeDt;

    if (this.burstTimer > 0) {
      this.burstTimer = Math.max(0, this.burstTimer - safeDt);
    }
    if (this.deskBounce > 0) {
      this.deskBounce = Math.max(0, this.deskBounce - safeDt * 6.5);
    }
    if (this.clickRingTimer > 0) {
      this.clickRingTimer = Math.max(0, this.clickRingTimer - safeDt);
    }

    const frameDuration = this.burstTimer > 0 ? 0.085 : 0.28;
    this.typingTimer += safeDt;
    if (this.typingTimer >= frameDuration) {
      this.typingTimer -= frameDuration;
      this.typingFrame = 1 - this.typingFrame;
    }

    if (state && state.started) {
      this.updateWalkers(safeDt, state);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const f = this.floatingTexts[i];
      if (!f) continue;
      f.age += safeDt;
      f.x += f.vx * safeDt;
      f.y += f.vy * safeDt;
      f.vy *= 0.96;
      if (f.age >= f.maxAge) {
        this.floatingTexts.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      if (!p) continue;
      p.age += safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.vy += 65 * safeDt;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
      }
    }
  }

  private updateWalkers(dt: number, state: GameState): void {
    const staffCount = getTotalStaffCount(state);
    const unlockedDivs = getUnlockedDivisionCount(state);

    // Spawn tiny walking employees on the isometric floor as soon as player hires staff or opens divisions!
    const desiredWalkers =
      staffCount === 0 && unlockedDivs <= 1
        ? 0
        : Math.min(10, Math.max(1, Math.floor(Math.sqrt(staffCount)) + Math.floor(unlockedDivs / 2)));

    const activeDivColors: string[] = [];
    for (const def of DIVISIONS) {
      if (state.divisions[def.id].unlocked) {
        activeDivColors.push(def.warna);
      }
    }
    if (activeDivColors.length === 0) {
      activeDivColors.push('#3b82f6');
    }

    while (this.walkers.length < desiredWalkers) {
      const wpIdx = this.walkerSeed % WALKWAY_WAYPOINTS.length;
      const nextIdx = (this.walkerSeed + 3) % WALKWAY_WAYPOINTS.length;
      const startWp = WALKWAY_WAYPOINTS[wpIdx] ?? { gx: 2.5, gy: 2.5 };
      const targetWp = WALKWAY_WAYPOINTS[nextIdx] ?? { gx: 6.2, gy: 2.5 };
      const shirt = activeDivColors[this.walkerSeed % activeDivColors.length] ?? '#3b82f6';
      const hair = HAIR_PALETTE[this.walkerSeed % HAIR_PALETTE.length] ?? '#241b29';
      this.walkers.push({
        gx: startWp.gx,
        gy: startWp.gy,
        targetGx: targetWp.gx,
        targetGy: targetWp.gy,
        speed: 0.72 + (this.walkerSeed % 4) * 0.14,
        pauseTimer: (this.walkerSeed % 3) * 0.4,
        walkPhase: this.walkerSeed * 1.1,
        shirtColor: shirt,
        hairColor: hair,
        hasFolder: this.walkerSeed % 2 === 0,
      });
      this.walkerSeed += 1;
    }

    if (this.walkers.length > desiredWalkers) {
      this.walkers.length = desiredWalkers;
    }

    for (let i = 0; i < this.walkers.length; i += 1) {
      const w = this.walkers[i];
      if (!w) continue;

      if (w.pauseTimer > 0) {
        w.pauseTimer = Math.max(0, w.pauseTimer - dt);
        continue;
      }

      const dx = w.targetGx - w.gx;
      const dy = w.targetGy - w.gy;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.08) {
        w.gx = w.targetGx;
        w.gy = w.targetGy;
        w.pauseTimer = 0.6 + ((i * 7 + Math.floor(this.animTime * 3)) % 10) * 0.14;
        // Pick a neighboring waypoint along the office corridor so walkers circle smoothly around the boss desk
        const curIdx = WALKWAY_WAYPOINTS.findIndex(
          (p) => Math.abs(p.gx - w.gx) < 0.2 && Math.abs(p.gy - w.gy) < 0.2,
        );
        const dir = (i + Math.floor(this.animTime)) % 3 === 0 ? -1 : 1;
        const baseIdx = curIdx >= 0 ? curIdx : i % WALKWAY_WAYPOINTS.length;
        const nextIdx = (baseIdx + dir + WALKWAY_WAYPOINTS.length) % WALKWAY_WAYPOINTS.length;
        const nextWp = WALKWAY_WAYPOINTS[nextIdx] ?? WALKWAY_WAYPOINTS[0]!;
        w.targetGx = nextWp.gx;
        w.targetGy = nextWp.gy;
        // Refresh shirt color from currently unlocked divisions occasionally
        w.shirtColor = activeDivColors[(i + Math.floor(this.animTime / 20)) % activeDivColors.length] ?? w.shirtColor;
      } else {
        const step = Math.min(dist, w.speed * dt);
        w.gx += (dx / dist) * step;
        w.gy += (dy / dist) * step;
        w.walkPhase += dt * 7.5;
      }
    }
  }

  public render(state: GameState): void {
    const cat = getCategory(state);
    const theme = cat?.warnaTema ?? '#3b82f6';
    const accent = cat?.warnaAksen ?? '#93c5fd';

    // Ensure walkers exist even if render() is called directly in headless tests
    if (state.started && this.walkers.length === 0) {
      this.updateWalkers(0.016, state);
    }

    this.renderPixelScene(state, cat, theme, accent);

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const { cssWidth, cssHeight, offsetX, offsetY, scale } = this.view;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
    bgGrad.addColorStop(0, '#141326');
    bgGrad.addColorStop(0.55, '#1d1b33');
    bgGrad.addColorStop(1, '#121022');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    const dotStep = 18;
    for (let y = 10; y < cssHeight; y += dotStep) {
      for (let x = 10; x < cssWidth; x += dotStep) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    const aura = ctx.createRadialGradient(
      cssWidth * 0.5,
      cssHeight * 0.52,
      10,
      cssWidth * 0.5,
      cssHeight * 0.52,
      Math.max(cssWidth, cssHeight) * 0.45,
    );
    aura.addColorStop(0, `${theme}28`);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      this.pixelCanvas,
      0,
      0,
      VW,
      VH,
      offsetX,
      offsetY,
      Math.round(VW * scale),
      Math.round(VH * scale),
    );

    this.renderFloatingTextOverlay(ctx);

    if (state.started && state.totalClicks < 3) {
      this.renderTapHintOverlay(ctx, theme);
    }

    if (state.started) {
      this.renderStatusAlertOverlay(ctx, state);
    }

    ctx.restore();
  }

  private renderPixelScene(
    state: GameState,
    cat: BusinessCategory | null,
    theme: string,
    accent: string,
  ): void {
    const p = this.pctx;
    p.clearRect(0, 0, VW, VH);

    const metrics = getDivisionMetrics(state);
    const wealthTier = getWealthTier(state.money);
    const level = state.companyLevel;

    // 1. Isometric base drop shadow & floor slab
    this.drawFloorSlab();

    // 2. Isometric wooden floor tiles + themed office rug + division floor carpets!
    this.drawFloorTilesAndZones(state, theme, accent, level);

    // 3. Left & Right isometric walls (with Sarpras AC unit, window, chart, banner, clock)
    this.drawBackWalls(state, theme, accent, level, metrics.sarprasWarning);

    // 4. Depth-sorted isometric room objects & tiny walking pixel employees!
    const items: RenderItem[] = [];

    // Back-corner lush plant (clear of IT server rack!)
    items.push({
      depth: 1.6,
      draw: () => this.drawPlant(144, 72, 0),
    });

    // Level 3+ or Sarpras Lv.2+ adds left-corner plant
    if (level >= 3 || state.divisions.sarpras.level >= 2) {
      items.push({
        depth: 7.4,
        draw: () => this.drawPlant(46, 118, 1),
      });
    }

    // Division 2: Korespondensi & Administrasi (back-left archive & inbox station)
    if (state.divisions.administrasi.unlocked) {
      items.push({
        depth: 3.1,
        draw: () => this.drawDivisionAdministrasi(),
      });
    }

    // Division 3: FAT (Finance, Accounting, Tax — ledger desk & steel safe)
    if (state.divisions.fat.unlocked) {
      items.push({
        depth: 5.2,
        draw: () => this.drawDivisionFat(),
      });
    }

    // Division 4: R&D (Riset & Pengembangan — lab bench & glowing beaker)
    if (state.divisions.rnd.unlocked) {
      items.push({
        depth: 3.2,
        draw: () => this.drawDivisionRnd(),
      });
    }

    // Division 5: E-Commerce (packing station & marketplace screen)
    if (state.divisions.ecommerce.unlocked) {
      items.push({
        depth: 7.2,
        draw: () => this.drawDivisionEcommerce(),
      });
    }

    // Division 6: HCGA (HR lounge, water cooler & whiteboard)
    if (state.divisions.hcga.unlocked) {
      items.push({
        depth: 5.0,
        draw: () => this.drawDivisionHcga(metrics.hcgaWarning),
      });
    }

    // Division 7: Retail / Operasional Toko (display shelf & POS counter)
    if (state.divisions.retail_ops.unlocked) {
      items.push({
        depth: 11.8,
        draw: () => this.drawDivisionRetailOps(),
      });
    }

    // Division 8: Marketing & Branding (creative easel & studio desk)
    if (state.divisions.marketing.unlocked) {
      items.push({
        depth: 6.8,
        draw: () => this.drawDivisionMarketing(),
      });
    }

    // Division 9: IT & Sistem (blinking server racks!)
    if (state.divisions.it_system.unlocked) {
      items.push({
        depth: 8.2,
        draw: () => this.drawDivisionItSystem(),
      });
    }

    // Division 10: Legal & Kepatuhan (mahogany contract desk & law bookshelf)
    if (state.divisions.legal.unlocked) {
      items.push({
        depth: 12.6,
        draw: () => this.drawDivisionLegal(),
      });
    }

    // Boss Executive Workstation (always focal center around gx=4.5, gy=4.5 -> depth = 9.0)
    const bounceOffset = this.deskBounce > 0.35 ? 1 : 0;
    items.push({
      depth: 9.0,
      draw: () => {
        this.drawBossWorkstation(
          this.bossDeskCenter.x,
          this.bossDeskCenter.y + bounceOffset,
          theme,
          accent,
          level,
          cat !== null,
        );
        if (this.clickRingTimer > 0) {
          const progress = 1 - this.clickRingTimer / 0.32;
          const rx = Math.round(24 + progress * 16);
          const ry = Math.round(12 + progress * 8);
          this.drawIsoRing(this.bossDeskCenter.x, this.bossDeskCenter.y - 4, rx, ry, accent);
        }
      },
    });

    // Cardboard boxes (front-left)
    items.push({
      depth: 9.8,
      draw: () => this.drawCardboardBoxes(84, 134, level),
    });

    // Growing Money Stacks (right floor)
    items.push({
      depth: 10.6,
      draw: () => this.drawMoneyStacks(wealthTier),
    });

    // Tiny walking pixel employees sorted cleanly into the 3D isometric depth!
    for (const w of this.walkers) {
      const wDepth = w.gx + w.gy;
      items.push({
        depth: wDepth,
        draw: () => this.drawWalkingEmployee(w),
      });
    }

    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) {
      item.draw();
    }

    // Pixel bill/coin/spark particles flying on top of everything
    this.drawPixelParticles();
  }

  // --- Low-level pixel-exact primitives (zero anti-aliasing!) ---

  private px(x: number, y: number, w: number, h: number, color: string): void {
    this.pctx.fillStyle = color;
    this.pctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  private gridToIso(gx: number, gy: number): { x: number; y: number } {
    return {
      x: Math.round(ORIGIN_X + (gx - gy) * TILE_HALF_W),
      y: Math.round(ORIGIN_Y + (gx + gy) * TILE_HALF_H),
    };
  }

  private drawIsoDiamond(topX: number, topY: number, ax: number, ay: number, color: string): void {
    const p = this.pctx;
    p.fillStyle = color;
    const totalRows = ax + ay;
    const tx = Math.round(topX);
    const ty = Math.round(topY);
    for (let row = 0; row < totalRows; row += 1) {
      const xL = row < ay ? tx - 2 * row - 1 : tx - 2 * ay + 2 * (row - ay) + 1;
      const xR = row < ax ? tx + 2 * row + 1 : tx + 2 * ax - 2 * (row - ax) - 1;
      if (xR > xL) {
        p.fillRect(xL, ty + row, xR - xL, 1);
      }
    }
  }

  private drawIsoBox(
    topX: number,
    topY: number,
    ax: number,
    ay: number,
    h: number,
    topColor: string,
    leftColor: string,
    rightColor: string,
  ): void {
    const tx = Math.round(topX);
    const ty = Math.round(topY);
    const height = Math.max(1, Math.round(h));

    this.drawIsoDiamond(tx, ty, ax, ay, topColor);

    this.pctx.fillStyle = leftColor;
    for (let i = 0; i < ax; i += 1) {
      const colX = tx - 2 * ay + 2 * i + 1;
      const colY = ty + ay + i + 1;
      const colW = i === ax - 1 ? 1 : 2;
      this.pctx.fillRect(colX, colY, colW, height);
    }

    this.pctx.fillStyle = rightColor;
    for (let j = 0; j < ay; j += 1) {
      const isSeam = j === ay - 1;
      const colX = isSeam ? tx + 2 * ax - 2 * j - 2 : tx + 2 * ax - 2 * j - 3;
      const colY = ty + ax + j + 1;
      const colW = isSeam ? 1 : 2;
      this.pctx.fillRect(colX, colY, colW, height);
    }
  }

  private drawIsoRing(cx: number, cy: number, rx: number, ry: number, color: string): void {
    const p = this.pctx;
    p.fillStyle = color;
    for (let step = 0; step <= ry; step += 1) {
      const dx = Math.round((step / Math.max(1, ry)) * rx);
      p.fillRect(Math.round(cx - dx), Math.round(cy - ry + step), 2, 1);
      p.fillRect(Math.round(cx + dx - 1), Math.round(cy - ry + step), 2, 1);
      p.fillRect(Math.round(cx - dx), Math.round(cy + ry - step), 2, 1);
      p.fillRect(Math.round(cx + dx - 1), Math.round(cy + ry - step), 2, 1);
    }
  }

  // --- Room structure ---

  private drawFloorSlab(): void {
    const slabHalf = GRID_SIZE * TILE_HALF_H; // 63
    this.drawIsoDiamond(ORIGIN_X, ORIGIN_Y + 11, slabHalf, slabHalf, '#0c0b16');

    this.drawIsoBox(ORIGIN_X, ORIGIN_Y, slabHalf, slabHalf, 8, '#4d3b2b', '#2c273b', '#201c2d');

    for (let i = 0; i < slabHalf; i += 1) {
      const lx = ORIGIN_X - 2 * slabHalf + 2 * i + 1;
      const ly = ORIGIN_Y + slabHalf + i + 1;
      this.px(lx, ly, 2, 1, '#584f70');

      const rx = ORIGIN_X + 2 * slabHalf - 2 * i - 3;
      const ry = ORIGIN_Y + slabHalf + i + 1;
      this.px(rx, ry, 2, 1, '#3d3652');
    }
  }

  private drawFloorTilesAndZones(state: GameState, theme: string, accent: string, level: number): void {
    const sarprasLv = state.divisions.sarpras.level;
    // Higher Sarpras level upgrades floor brightness/polish!
    const woodA = sarprasLv >= 3 ? '#d4a373' : '#c99563';
    const woodB = sarprasLv >= 3 ? '#c89564' : '#be8957';
    const woodLine = '#a57245';
    const woodLight = '#deb07e';

    for (let gx = 0; gx < GRID_SIZE; gx += 1) {
      for (let gy = 0; gy < GRID_SIZE; gy += 1) {
        const pos = this.gridToIso(gx, gy);
        const checker = (gx + gy) % 2 === 0;
        this.drawIsoDiamond(pos.x, pos.y, TILE_HALF_H, TILE_HALF_H, checker ? woodA : woodB);
        this.px(pos.x - 4, pos.y + 6, 3, 1, woodLine);
        this.px(pos.x + 2, pos.y + 8, 3, 1, woodLine);
        if (checker) {
          this.px(pos.x - 1, pos.y + 4, 2, 1, woodLight);
        }
      }
    }

    // Subtle colored floor mats under unlocked division rooms!
    const zoneMats: ReadonlyArray<{ id: DivisionId; gx: number; gy: number; ax: number; ay: number }> = [
      { id: 'administrasi', gx: 0.2, gy: 1.5, ax: 12, ay: 12 },
      { id: 'fat', gx: 0.2, gy: 3.4, ax: 12, ay: 12 },
      { id: 'rnd', gx: 1.8, gy: 0.2, ax: 12, ay: 11 },
      { id: 'ecommerce', gx: 0.3, gy: 5.2, ax: 12, ay: 11 },
      { id: 'hcga', gx: 3.6, gy: 0.2, ax: 12, ay: 11 },
      { id: 'retail_ops', gx: 3.7, gy: 6.9, ax: 12, ay: 11 },
      { id: 'marketing', gx: 5.4, gy: 0.2, ax: 12, ay: 11 },
      { id: 'it_system', gx: 7.0, gy: 0.4, ax: 11, ay: 11 },
      { id: 'legal', gx: 6.5, gy: 5.1, ax: 12, ay: 12 },
    ];

    for (const mat of zoneMats) {
      if (!state.divisions[mat.id].unlocked) continue;
      const def = DIVISION_MAP[mat.id];
      const pos = this.gridToIso(mat.gx, mat.gy);
      this.drawIsoDiamond(pos.x, pos.y, mat.ax, mat.ay, `${def.warna}44`);
      this.drawIsoDiamond(pos.x, pos.y + 2, mat.ax - 2, mat.ay - 2, `${def.warna}66`);
    }

    // Center Boss Executive Rug (3.4 x 3.4 tiles centered at gx=4.5, gy=4.5)
    const rugBase = shadeHex(theme, 0.88);
    const rugInner = shadeHex(theme, 1.05);
    const rugBorder = level >= 4 ? '#f5c542' : accent;

    const rugOrigin = this.gridToIso(2.8, 2.8);
    const rugSize = Math.round(3.4 * TILE_HALF_H); // 24
    this.drawIsoDiamond(rugOrigin.x, rugOrigin.y, rugSize, rugSize, rugBorder);
    this.drawIsoDiamond(rugOrigin.x, rugOrigin.y + 2, rugSize - 2, rugSize - 2, rugBase);
    this.drawIsoDiamond(rugOrigin.x, rugOrigin.y + 5, rugSize - 5, rugSize - 5, rugInner);
  }

  private drawBackWalls(
    state: GameState,
    theme: string,
    accent: string,
    level: number,
    sarprasWarning: boolean,
  ): void {
    const span = GRID_SIZE * TILE_HALF_H; // 63

    for (let s = 0; s < span; s += 1) {
      const wx = ORIGIN_X - 2 * s - 2;
      const baseY = ORIGIN_Y + s;
      this.px(wx, baseY - WALL_H, 2, WALL_H, s % 14 === 0 ? '#dad2c4' : '#e6dfd1');
      if (level >= 3 && s % 6 === 0) {
        this.px(wx, baseY - WALL_H + 5, 1, WALL_H - 13, '#ddd4c4');
      }
      this.px(wx, baseY - WALL_H, 2, 3, '#cfc5b4');
      this.px(wx, baseY - WALL_H - 2, 2, 2, '#f4efe6');
      this.px(wx, baseY - 9, 2, 9, '#7a5a40');
      this.px(wx, baseY - 9, 2, 1, '#967152');
      this.px(wx, baseY - 1, 2, 2, '#533b28');
    }

    for (let s = 0; s < span; s += 1) {
      const wx = ORIGIN_X + 2 * s;
      const baseY = ORIGIN_Y + s;
      this.px(wx, baseY - WALL_H, 2, WALL_H, s % 14 === 0 ? '#c4bcaf' : '#d2cabd');
      if (level >= 3 && s % 6 === 0) {
        this.px(wx, baseY - WALL_H + 5, 1, WALL_H - 13, '#c8bfb1');
      }
      this.px(wx, baseY - WALL_H, 2, 3, '#b8ae9f');
      this.px(wx, baseY - WALL_H - 2, 2, 2, '#e8e2d7');
      this.px(wx, baseY - 9, 2, 9, '#674b35');
      this.px(wx, baseY - 9, 2, 1, '#826045');
      this.px(wx, baseY - 1, 2, 2, '#473222');
    }

    this.px(ORIGIN_X - 1, ORIGIN_Y - WALL_H, 2, WALL_H + 1, '#a99f91');

    // Left Wall decorations: Office Window, Revenue Chart, and Sarpras AC Unit!
    this.drawLeftWallWindow(34, 20);
    this.drawRevenuePoster(7, 11, theme, accent);
    this.drawSarprasAcUnit(21, state.divisions.sarpras.level, sarprasWarning);

    // Right Wall decorations: Company Banner & Ticking Clock
    this.drawCompanyBanner(8, 16, theme, accent, level);
    this.drawWallClock(30, state.inGameDays);
  }

  private drawSarprasAcUnit(startStep: number, sarprasLevel: number, warning: boolean): void {
    // Wall-mounted pixel AC unit representing Sarpras facilities!
    const widthSteps = 8;
    const blinkWarn = warning && Math.floor(this.animTime * 4) % 2 === 0;
    for (let i = 0; i < widthSteps; i += 1) {
      const s = startStep + i;
      const wx = ORIGIN_X - 2 * s - 2;
      const topY = ORIGIN_Y + s - 43;
      this.px(wx, topY, 2, 7, '#f1f5f9');
      this.px(wx, topY + 5, 2, 2, '#94a3b8');
      this.px(wx, topY + 4, 2, 1, '#334155');
      if (i === 1) {
        this.px(wx, topY + 2, 2, 1, blinkWarn ? '#ef4444' : sarprasLevel >= 2 ? '#22c55e' : '#f59e0b');
      }
      // Subtle cool air pixels when Sarpras is healthy & upgraded
      if (!warning && sarprasLevel >= 2 && i % 3 === 0 && Math.floor(this.animTime * 3 + i) % 2 === 0) {
        this.px(wx, topY + 8, 1, 2, '#bae6fd');
      }
    }
  }

  private drawLeftWallWindow(startStep: number, widthSteps: number): void {
    const winH = 22;
    const cloudOffset = Math.floor(this.animTime * 3) % (widthSteps * 2);

    for (let i = 0; i < widthSteps; i += 1) {
      const s = startStep + i;
      const wx = ORIGIN_X - 2 * s - 2;
      const topY = ORIGIN_Y + s - 39;

      this.px(wx, topY - 2, 2, winH + 4, '#4c465e');
      for (let py = 0; py < winH; py += 1) {
        let col = py < 7 ? '#5fa8e8' : py < 14 ? '#86c5f4' : '#b7e1fb';
        const bHeight = ((i * 5 + 3) % 7) + 3;
        if (py >= winH - bHeight) {
          col = i % 3 === 0 ? '#5c6b8a' : '#7384a6';
          if (py === winH - bHeight + 2 && i % 2 === 0) {
            col = '#ffe89e';
          }
        }
        const cloudPos = (i * 2 + cloudOffset) % (widthSteps * 2);
        if (py >= 4 && py <= 6 && cloudPos >= 6 && cloudPos <= 14) {
          col = '#f4f8ff';
        }
        this.px(wx, topY + py, 2, 1, col);
      }

      this.px(wx, topY + winH + 1, 2, 2, '#9a93ad');
      if (i === Math.floor(widthSteps / 2)) {
        this.px(wx, topY, 2, winH, '#5b5570');
      }
      this.px(wx, topY + 11, 2, 1, '#5b5570');
    }

    const sStart = startStep;
    const sEnd = startStep + widthSteps;
    this.px(ORIGIN_X - 2 * sStart, ORIGIN_Y + sStart - 41, 2, winH + 4, '#363145');
    this.px(ORIGIN_X - 2 * sEnd - 2, ORIGIN_Y + sEnd - 41, 2, winH + 4, '#363145');
  }

  private drawRevenuePoster(startStep: number, widthSteps: number, theme: string, accent: string): void {
    const posterH = 17;
    for (let i = 0; i < widthSteps; i += 1) {
      const s = startStep + i;
      const wx = ORIGIN_X - 2 * s - 2;
      const topY = ORIGIN_Y + s - 36;
      this.px(wx, topY - 1, 2, posterH + 2, '#3d354c');
      this.px(wx, topY, 2, posterH, '#f6f3eb');
      if (i >= 1 && i <= widthSteps - 2) {
        const barH = Math.min(12, Math.max(2, widthSteps - i + 1));
        const barCol = i <= 3 ? '#22c55e' : i <= 6 ? theme : accent;
        this.px(wx, topY + posterH - barH - 1, 2, barH, barCol);
      }
    }
  }

  private drawCompanyBanner(startStep: number, widthSteps: number, theme: string, accent: string, level: number): void {
    const bannerH = 16;
    const darkTheme = shadeHex(theme, 0.7);
    for (let i = 0; i < widthSteps; i += 1) {
      const s = startStep + i;
      const wx = ORIGIN_X + 2 * s;
      const topY = ORIGIN_Y + s - 38;
      this.px(wx, topY - 1, 2, bannerH + 2, '#2d273c');
      this.px(wx, topY, 2, bannerH, i === 0 || i === widthSteps - 1 ? darkTheme : theme);
      this.px(wx, topY + 1, 2, 2, accent);
      if (i >= 2 && i <= widthSteps - 3 && i % 2 === 0) {
        this.px(wx, topY + 6, 2, 2, '#ffffff');
      }
      const stars = Math.min(5, Math.ceil(level / 2));
      if (i >= 2 && i < 2 + stars * 2 && (i - 2) % 2 === 0) {
        this.px(wx, topY + 11, 2, 2, '#ffd94a');
      }
    }
  }

  private drawWallClock(step: number, inGameDays: number): void {
    const cx = ORIGIN_X + 2 * step + 4;
    const cy = ORIGIN_Y + step - 31;
    this.px(cx - 4, cy - 5, 8, 10, '#3a344c');
    this.px(cx - 5, cy - 3, 10, 6, '#3a344c');
    this.px(cx - 3, cy - 4, 6, 8, '#f8f6f0');
    this.px(cx - 4, cy - 2, 8, 4, '#f8f6f0');
    const phase = Math.floor(inGameDays * 4) % 4;
    this.px(cx, cy - 3, 1, 3, '#252033');
    if (phase === 0) this.px(cx, cy, 3, 1, '#e85d4a');
    else if (phase === 1) this.px(cx, cy, 1, 3, '#e85d4a');
    else if (phase === 2) this.px(cx - 2, cy, 3, 1, '#e85d4a');
    else this.px(cx, cy - 2, 1, 2, '#e85d4a');
  }

  // --- 10 Division Visual Rooms / Workstations ---

  private drawDivisionAdministrasi(): void {
    // Filing cabinet + correspondence inbox desk at back-left (gx=1.0, gy=2.2)
    const pos = this.gridToIso(1.0, 2.2);
    const x = pos.x;
    const y = pos.y - 12;
    this.drawIsoBox(x - 10, y - 6, 4, 4, 15, '#94a3b8', '#64748b', '#475569');
    this.px(x - 8, y + 2, 3, 1, '#e2e8f0');
    this.px(x - 8, y + 7, 3, 1, '#e2e8f0');
    // Correspondence desk with indigo accent & document trays
    this.drawIsoBox(x + 4, y + 4, 6, 4, 8, '#c7d2fe', '#6366f1', '#4338ca');
    this.drawIsoBox(x + 4, y + 1, 3, 2, 2, '#f8fafc', '#cbd5e1', '#94a3b8');
    this.px(x + 3, y + 2, 2, 1, '#ef4444'); // red stamp seal
  }

  private drawDivisionFat(): void {
    // FAT: Accounting desk with emerald ledger monitor + steel safe (gx=1.0, gy=4.2)
    const pos = this.gridToIso(1.0, 4.2);
    const x = pos.x;
    const y = pos.y - 10;
    // Steel office safe
    this.drawIsoBox(x - 10, y - 2, 4, 4, 11, '#64748b', '#475569', '#334155');
    this.px(x - 9, y + 5, 3, 3, '#facc15'); // gold safe dial
    // Accounting desk + green spreadsheet monitor
    this.drawIsoBox(x + 3, y + 4, 6, 4, 8, '#a7f3d0', '#10b981', '#047857');
    this.drawIsoBox(x + 2, y - 1, 2, 3, 5, '#334155', '#1e293b', '#0f172a');
    this.px(x + 1, y + 2, 3, 3, '#4ade80');
  }

  private drawDivisionRnd(): void {
    // R&D: Purple lab bench + glowing cyan test monitor & prototype tube (gx=2.6, gy=1.0)
    const pos = this.gridToIso(2.6, 1.0);
    const x = pos.x;
    const y = pos.y - 11;
    this.drawIsoBox(x, y + 2, 7, 4, 9, '#ddd6fe', '#8b5cf6', '#6d28d9');
    // Glowing lab terminal
    this.drawIsoBox(x - 2, y - 3, 2, 3, 6, '#475569', '#334155', '#1e293b');
    const pulse = Math.floor(this.animTime * 4) % 2 === 0;
    this.px(x - 3, y, 3, 3, pulse ? '#22d3ee' : '#a855f7');
    // Prototype glowing beaker
    this.px(x + 6, y + 2, 3, 5, '#06b6d4');
    this.px(x + 7, y, 1, 2, pulse ? '#cffafe' : '#67e8f9');
  }

  private drawDivisionEcommerce(): void {
    // E-Commerce: Orange packing table & express parcels (gx=1.0, gy=5.9)
    const pos = this.gridToIso(1.0, 5.9);
    const x = pos.x;
    const y = pos.y - 10;
    this.drawIsoBox(x, y + 2, 6, 4, 8, '#fed7aa', '#f97316', '#c2410c');
    // Mini parcel box ready to ship
    this.drawIsoBox(x - 3, y - 1, 3, 3, 4, '#eab308', '#ca8a04', '#a16207');
    // Order screen
    this.px(x + 4, y, 4, 4, '#0f172a');
    this.px(x + 5, y + 1, 2, 2, '#fb923c');
  }

  private drawDivisionHcga(warning: boolean): void {
    // HCGA: HR lounge, water dispenser & whiteboard (gx=4.3, gy=1.0)
    const pos = this.gridToIso(4.3, 1.0);
    const x = pos.x;
    const y = pos.y - 11;
    // Water dispenser
    this.drawIsoBox(x - 10, y - 2, 3, 3, 11, '#e2e8f0', '#cbd5e1', '#94a3b8');
    this.drawIsoBox(x - 10, y - 8, 2, 2, 6, '#7dd3fc', '#38bdf8', '#0284c7');
    // Pink HR meeting table & chairs
    this.drawIsoBox(x + 4, y + 3, 6, 4, 7, '#fbcfe8', '#ec4899', '#be185d');
    if (warning && Math.floor(this.animTime * 4) % 2 === 0) {
      this.px(x + 3, y - 4, 3, 5, '#ef4444');
      this.px(x + 4, y + 2, 1, 1, '#fef08a');
    }
  }

  private drawDivisionRetailOps(): void {
    // Retail / Operasional Toko: Display rack & POS counter at front-center (gx=4.4, gy=7.6)
    const pos = this.gridToIso(4.4, 7.6);
    const x = pos.x;
    const y = pos.y - 10;
    // Red POS counter
    this.drawIsoBox(x, y + 2, 7, 4, 8, '#fecaca', '#ef4444', '#b91c1c');
    // Cash register & colorful display merchandise
    this.drawIsoBox(x - 4, y - 1, 3, 2, 4, '#334155', '#1e293b', '#0f172a');
    this.px(x - 5, y + 1, 2, 1, '#4ade80');
    this.px(x + 4, y + 3, 2, 3, '#facc15');
    this.px(x + 7, y + 4, 2, 3, '#38bdf8');
  }

  private drawDivisionMarketing(): void {
    // Marketing & Branding: Creative board & gold studio desk (gx=6.1, gy=1.0)
    const pos = this.gridToIso(6.1, 1.0);
    const x = pos.x;
    const y = pos.y - 11;
    // Studio desk
    this.drawIsoBox(x, y + 3, 6, 4, 8, '#fef08a', '#eab308', '#a16207');
    // Tall campaign easel/board behind desk
    this.px(x + 4, y - 10, 8, 10, '#334155');
    this.px(x + 5, y - 9, 6, 8, '#f8fafc');
    this.px(x + 6, y - 7, 4, 2, '#ec4899');
    this.px(x + 6, y - 4, 3, 2, '#3b82f6');
  }

  private drawDivisionItSystem(): void {
    // IT & Sistem: Tall blinking server racks (gx=7.6, gy=1.3)
    const pos = this.gridToIso(7.6, 1.3);
    const x = pos.x;
    const y = pos.y - 20;
    this.drawIsoBox(x, y, 5, 4, 22, '#334155', '#1e293b', '#0f172a');
    // Blinking cyan/green server LED rows!
    const tick = Math.floor(this.animTime * 5);
    for (let row = 0; row < 5; row += 1) {
      const ly = y + 9 + row * 3;
      this.px(x - 6, ly, 5, 1, '#475569');
      const ledOn = (tick + row) % 3 !== 0;
      this.px(x - 5, ly, 1, 1, ledOn ? '#22d3ee' : '#0e7490');
      this.px(x - 3, ly, 1, 1, (tick + row * 2) % 2 === 0 ? '#4ade80' : '#166534');
    }
  }

  private drawDivisionLegal(): void {
    // Legal & Kepatuhan: Executive mahogany contract desk & law shelf (gx=7.2, gy=5.8)
    const pos = this.gridToIso(7.2, 5.8);
    const x = pos.x;
    const y = pos.y - 11;
    // Law shelf
    this.drawIsoBox(x + 6, y - 8, 4, 3, 15, '#78350f', '#5c280b', '#451a03');
    this.px(x + 3, y - 1, 4, 2, '#facc15');
    this.px(x + 3, y + 3, 4, 2, '#cbd5e1');
    // Slate/mahogany contract desk + golden scales accent
    this.drawIsoBox(x - 4, y + 3, 6, 4, 8, '#cbd5e1', '#64748b', '#334155');
    this.px(x - 4, y + 1, 3, 3, '#facc15');
  }

  // --- Tiny Walking Pixel Employees ---

  private drawWalkingEmployee(w: WalkingEmployee): void {
    const pos = this.gridToIso(w.gx, w.gy);
    const x = pos.x;
    const y = pos.y;
    const isMoving = w.pauseTimer <= 0;
    const stepFrame = isMoving ? Math.floor(w.walkPhase) % 2 : 0;

    // Tiny shadow on floor
    this.px(x - 2, y + 5, 5, 2, '#00000033');

    // 2-frame walking legs
    if (stepFrame === 0) {
      this.px(x - 2, y + 2, 2, 4, '#1e293b');
      this.px(x + 1, y + 3, 2, 3, '#334155');
    } else {
      this.px(x - 2, y + 3, 2, 3, '#334155');
      this.px(x + 1, y + 2, 2, 4, '#1e293b');
    }

    // Shirt / Torso colored by division
    const bob = stepFrame === 1 ? -1 : 0;
    this.px(x - 2, y - 3 + bob, 5, 5, w.shirtColor);
    this.px(x + 1, y - 3 + bob, 2, 5, shadeHex(w.shirtColor, 0.78));

    // Tiny document folder in hand
    if (w.hasFolder) {
      this.px(x - 4, y - 1 + bob, 2, 3, '#f8fafc');
    }

    // Head & Hair
    this.px(x - 2, y - 7 + bob, 5, 4, '#f4c69e');
    this.px(x - 2, y - 9 + bob, 5, 2, w.hairColor);
    this.px(x - 1, y - 5 + bob, 1, 1, '#1a1523');
    this.px(x + 1, y - 5 + bob, 1, 1, '#1a1523');
  }

  // --- Plants, Boss Workstation, Boxes, Growing Money Stacks ---

  private drawPlant(x: number, y: number, variant: number): void {
    const sway = Math.sin(this.animTime * 1.8 + variant * 2) > 0.65 ? 1 : 0;
    this.drawIsoDiamond(x, y + 8, 5, 5, '#00000028');
    this.drawIsoBox(x, y, 4, 4, 8, '#6b4226', '#c8643c', '#9e4726');
    this.drawIsoBox(x, y - 1, 4, 4, 2, '#7d4d2c', '#df794f', '#b55632');
    this.px(x - 1, y - 6, 2, 8, '#1e6b3a');
    this.px(x - 6 + sway, y - 8, 5, 3, '#228b45');
    this.px(x + 1 + sway, y - 9, 6, 3, '#2da854');
    this.px(x - 4 + sway, y - 12, 4, 4, '#36c263');
    this.px(x + sway, y - 14, 4, 5, '#4ade80');
    this.px(x - 7, y - 4, 4, 3, '#1f7a3f');
    this.px(x + 3, y - 5, 5, 3, '#26944b');
    this.px(x + 1 + sway, y - 13, 2, 1, '#86efac');
    this.px(x - 4 + sway, y - 11, 2, 1, '#86efac');
  }

  private drawBossWorkstation(
    cx: number,
    cy: number,
    theme: string,
    accent: string,
    level: number,
    isStarted: boolean,
  ): void {
    const frame = this.typingFrame;
    const isBurst = this.burstTimer > 0;

    this.drawIsoDiamond(cx + 2, cy - 12, 18, 13, '#00000028');

    // Boss Swivel Chair
    const chairX = cx + 12;
    const chairY = cy - 22;
    this.px(chairX - 1, chairY + 13, 3, 5, '#2b2838');
    this.px(chairX - 4, chairY + 17, 9, 2, '#201d2b');
    const chairCol = level >= 4 ? '#7c2d12' : '#333047';
    this.drawIsoBox(chairX, chairY + 5, 5, 5, 4, shadeHex(chairCol, 1.15), chairCol, shadeHex(chairCol, 0.78));
    this.drawIsoBox(chairX + 4, chairY - 7, 2, 5, 13, shadeHex(chairCol, 1.2), chairCol, shadeHex(chairCol, 0.75));

    // Boss Character (2-frame typing animation)
    const bx = cx + 9;
    const by = cy - 21 + (frame === 1 && isBurst ? 1 : 0);

    this.px(bx - 4, by + 11, 7, 5, '#25293d');
    const suitMain = shadeHex(theme, 0.85);
    const suitShadow = shadeHex(theme, 0.62);
    this.px(bx - 5, by + 2, 10, 10, suitMain);
    this.px(bx + 2, by + 2, 3, 10, suitShadow);
    this.px(bx - 2, by + 2, 4, 3, '#f8fafc');
    this.px(bx - 1, by + 4, 2, 5, accent);
    this.px(bx - 4, by - 7, 8, 9, '#f4c69e');
    this.px(bx + 2, by - 6, 2, 7, '#dba67d');
    this.px(bx - 5, by - 9, 10, 4, '#241b29');
    this.px(bx + 3, by - 7, 2, 4, '#241b29');
    this.px(bx - 3, by - 9, 4, 1, '#473952');
    this.px(bx - 3, by - 3, 1, 2, '#1a1523');
    this.px(bx, by - 3, 1, 2, '#1a1523');
    if (isBurst) {
      this.px(bx - 2, by, 3, 1, '#c2410c');
    } else {
      this.px(bx - 2, by, 2, 1, '#b57b5b');
    }

    if (frame === 0) {
      this.px(bx - 8, by + 5, 4, 3, suitMain);
      this.px(bx - 10, by + 6, 3, 2, '#f4c69e');
      this.px(bx - 4, by + 8, 4, 3, suitShadow);
      this.px(bx - 6, by + 10, 3, 2, '#f4c69e');
    } else {
      this.px(bx - 8, by + 7, 4, 3, suitMain);
      this.px(bx - 10, by + 9, 3, 2, '#f4c69e');
      this.px(bx - 4, by + 6, 4, 3, suitShadow);
      this.px(bx - 6, by + 7, 3, 2, '#f4c69e');
    }

    // Boss Executive Desk
    const deskTop = level >= 4 ? '#9c5a34' : '#c4834b';
    const deskLeft = level >= 4 ? '#754022' : '#965e32';
    const deskRight = level >= 4 ? '#592e16' : '#784823';
    const deskX = cx - 3;
    const deskY = cy - 16;

    this.drawIsoBox(deskX, deskY + 6, 4, 6, 10, deskTop, deskLeft, deskRight);
    this.drawIsoBox(deskX + 18, deskY + 15, 4, 6, 10, deskTop, deskLeft, deskRight);
    this.px(deskX - 8, deskY + 16, 3, 1, '#f5c542');
    this.px(deskX - 8, deskY + 20, 3, 1, '#f5c542');
    this.px(deskX + 10, deskY + 25, 3, 1, '#f5c542');
    this.px(deskX + 10, deskY + 29, 3, 1, '#f5c542');

    this.drawIsoBox(deskX, deskY, 15, 8, 4, deskTop, deskLeft, deskRight);
    if (level >= 3) {
      this.drawIsoDiamond(deskX, deskY + 1, 13, 6, shadeHex(deskTop, 1.08));
    }

    this.drawIsoDiamond(deskX + 4, deskY + 7, 4, 2, '#2d3345');
    this.px(deskX + 3, deskY + 9, 4, 1, frame === 0 ? '#94a3b8' : '#cbd5e1');

    this.drawIsoDiamond(deskX + 11, deskY + 11, 2, 2, '#1e293b');
    this.px(deskX + 10, deskY + 12, 2, 2, '#e2e8f0');

    this.drawIsoBox(deskX + 17, deskY + 12, 4, 3, 2, '#f8fafc', '#cbd5e1', '#94a3b8');
    this.px(deskX + 15, deskY + 14, 3, 1, theme);

    this.drawIsoBox(deskX + 20, deskY + 13, 2, 2, 3, '#4a2b18', '#f8fafc', '#cbd5e1');
    const steamTick = Math.floor(this.animTime * 4) % 3;
    this.px(deskX + 20 + (steamTick === 1 ? 1 : 0), deskY + 9 - steamTick, 1, 2, '#ffffffaa');

    // Boss hands visibly tapping on keyboard (2-frame animation)
    if (frame === 0) {
      this.px(deskX + 2, deskY + 6, 3, 2, '#f4c69e');
      this.px(deskX + 6, deskY + 9, 3, 2, '#f4c69e');
    } else {
      this.px(deskX + 2, deskY + 8, 3, 2, '#f4c69e');
      this.px(deskX + 6, deskY + 7, 3, 2, '#f4c69e');
    }

    // Computer Monitor
    const monX = deskX - 2;
    const monY = deskY - 2;
    this.px(monX + 1, monY + 10, 3, 3, '#334155');
    this.drawIsoDiamond(monX + 2, monY + 12, 3, 2, '#475569');
    this.drawIsoBox(monX, monY, 3, 6, 9, '#475569', '#334155', '#1e293b');

    const screenBright = isBurst ? '#4ade80' : isStarted ? '#38bdf8' : '#94a3b8';
    const screenGlow = isBurst ? '#bbf7d0' : '#bae6fd';
    for (let j = 0; j < 5; j += 1) {
      const sx = monX + 3 - 2 * j;
      const sy = monY + 4 + j;
      this.px(sx, sy, 2, 6, screenBright);
      if ((j + frame) % 2 === 0) {
        this.px(sx, sy + 2, 2, 1, screenGlow);
      }
      if (j === 2 && isBurst) {
        this.px(sx, sy + 4, 2, 1, '#fef08a');
      }
    }
  }

  private drawCardboardBoxes(x: number, y: number, level: number): void {
    this.drawIsoDiamond(x, y + 11, 11, 8, '#00000024');
    this.drawIsoBox(x - 4, y - 2, 6, 5, 9, '#d6a46c', '#b88248', '#966533');
    this.px(x - 6, y + 2, 5, 1, '#e8cfa5');
    this.px(x - 5, y + 3, 4, 1, '#e8cfa5');
    this.px(x - 10, y + 6, 3, 2, '#f8fafc');

    this.drawIsoBox(x + 9, y + 5, 5, 4, 7, '#cfa06b', '#b07b43', '#8c5e2e');
    this.px(x + 7, y + 8, 4, 1, '#e8cfa5');

    this.drawIsoBox(x - 3, y - 10, 4, 4, 7, '#dfb17a', '#be8950', '#9c6b38');
    this.px(x - 4, y - 7, 3, 1, '#f0dbb6');

    if (level >= 2) {
      this.drawIsoBox(x - 15, y + 4, 4, 4, 6, '#c7945c', '#a8753e', '#85592b');
    }
  }

  private drawMoneyStacks(wealthTier: number): void {
    const baseX = 198;
    const baseY = 124;

    if (wealthTier <= 0) {
      this.drawIsoDiamond(baseX, baseY + 6, 8, 8, '#00000018');
      return;
    }

    if (wealthTier >= 4) {
      this.drawIsoBox(baseX, baseY + 6, 13, 11, 3, '#a67443', '#7d542d', '#613f20');
    }

    const slots: ReadonlyArray<{ dx: number; dy: number; tierReq: number; maxH: number; gold?: boolean }> = [
      { dx: 0, dy: 8, tierReq: 1, maxH: 4 },
      { dx: -9, dy: 12, tierReq: 2, maxH: 5 },
      { dx: 9, dy: 12, tierReq: 2, maxH: 5 },
      { dx: 0, dy: 16, tierReq: 3, maxH: 6 },
      { dx: -15, dy: 16, tierReq: 4, maxH: 6 },
      { dx: 15, dy: 16, tierReq: 5, maxH: 7 },
      { dx: -8, dy: 20, tierReq: 5, maxH: 7 },
      { dx: 8, dy: 20, tierReq: 6, maxH: 8 },
      { dx: 0, dy: 23, tierReq: 7, maxH: 8 },
      { dx: 0, dy: 3, tierReq: 6, maxH: 7 },
      { dx: -8, dy: 7, tierReq: 8, maxH: 8 },
      { dx: 8, dy: 7, tierReq: 9, maxH: 8 },
      { dx: 0, dy: -2, tierReq: 10, maxH: 6, gold: true },
      { dx: -6, dy: 1, tierReq: 12, maxH: 5, gold: true },
      { dx: 6, dy: 1, tierReq: 14, maxH: 5, gold: true },
    ];

    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot || wealthTier < slot.tierReq) {
        continue;
      }
      const extraH = Math.min(slot.maxH, 2 + (wealthTier - slot.tierReq));
      const sx = baseX + slot.dx;
      const sy = baseY + slot.dy - extraH;

      if (slot.gold) {
        this.drawIsoBox(sx, sy, 4, 3, extraH, '#fde047', '#eab308', '#ca8a04');
        this.px(sx - 1, sy + 2, 2, 1, '#fef9c3');
      } else {
        const isHighBill = wealthTier >= 8 && i % 3 === 0;
        const topC = isHighBill ? '#f87171' : '#4ade80';
        const leftC = isHighBill ? '#dc2626' : '#22c55e';
        const rightC = isHighBill ? '#991b1b' : '#15803d';
        this.drawIsoBox(sx, sy, 4, 3, extraH, topC, leftC, rightC);
        this.px(sx - 1, sy + 2, 3, 1, '#f8fafc');
        this.px(sx - 1, sy + 4, 2, Math.max(1, extraH - 1), '#e2e8f0');
      }
    }

    if (wealthTier >= 3) {
      const glintCount = Math.min(5, Math.floor(wealthTier / 3) + 1);
      for (let g = 0; g < glintCount; g += 1) {
        const phase = (this.animTime * 2.5 + g * 1.3) % 3;
        if (phase < 0.7) {
          const gx = baseX - 12 + ((g * 9) % 24);
          const gy = baseY + 2 + ((g * 7) % 15) - Math.min(8, wealthTier);
          this.px(gx, gy - 1, 1, 3, '#fef08a');
          this.px(gx - 1, gy, 3, 1, '#ffffff');
        }
      }
    }
  }

  private drawPixelParticles(): void {
    for (const part of this.particles) {
      const alpha = 1 - part.age / part.maxAge;
      if (alpha <= 0.05) continue;

      const x = Math.round(part.x);
      const y = Math.round(part.y);

      if (part.kind === 'bill') {
        this.px(x - 3, y - 2, 6, 4, '#15803d');
        this.px(x - 2, y - 1, 4, 2, '#4ade80');
        this.px(x - 1, y - 1, 2, 2, '#f8fafc');
      } else if (part.kind === 'coin') {
        this.px(x - 1, y - 2, 3, 4, '#ca8a04');
        this.px(x - 2, y - 1, 5, 2, '#facc15');
        this.px(x - 1, y - 1, 2, 1, '#fef9c3');
      } else {
        this.px(x, y - 2, 1, 5, '#fef08a');
        this.px(x - 2, y, 5, 1, '#ffffff');
      }
    }
  }

  private renderFloatingTextOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.floatingTexts.length === 0) {
      return;
    }
    const { offsetX, offsetY, scale } = this.view;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of this.floatingTexts) {
      const t = item.age / item.maxAge;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      const sx = offsetX + item.x * scale;
      const sy = offsetY + item.y * scale;
      const fontSize = Math.max(12, Math.min(20, Math.round((item.isCrit ? 15 : 13) * Math.sqrt(scale * 0.6))));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px "Cascadia Mono", "Consolas", "Courier New", monospace`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#110e1f';
      ctx.strokeText(item.text, sx, sy);

      ctx.fillStyle = item.isCrit ? '#fde047' : '#6ee7b7';
      ctx.fillText(item.text, sx, sy);
      ctx.restore();
    }
  }

  private renderTapHintOverlay(ctx: CanvasRenderingContext2D, theme: string): void {
    const { offsetX, offsetY, scale } = this.view;
    const bob = Math.sin(this.animTime * 5) * 4;
    const sx = offsetX + this.bossDeskCenter.x * scale;
    const sy = offsetY + (this.bossDeskCenter.y - 46) * scale + bob;

    const text = 'TAP MEJA BOS!';
    ctx.save();
    ctx.font = '800 11px "Cascadia Mono", "Consolas", monospace';
    const textW = ctx.measureText(text).width;
    const boxW = textW + 16;
    const boxH = 22;

    ctx.fillStyle = '#121022ee';
    ctx.fillRect(Math.round(sx - boxW / 2), Math.round(sy - boxH / 2), Math.round(boxW), boxH);
    ctx.strokeStyle = theme;
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(sx - boxW / 2), Math.round(sy - boxH / 2), Math.round(boxW), boxH);

    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sx, sy + 1);
    ctx.restore();
  }

  private renderStatusAlertOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
    const metrics = getDivisionMetrics(state);
    const alerts: string[] = [];
    if (state.isDeficit) alerts.push('⚠️ DEFISIT KAS');
    if (metrics.sarprasWarning) alerts.push('🏗️ SARPRAS PENUH');
    if (metrics.hcgaWarning) alerts.push('🤝 HCGA RENDAH');

    if (alerts.length === 0) return;

    const text = alerts.join('  •  ');
    const sx = this.view.cssWidth / 2;
    const sy = this.view.cssHeight - 16;

    ctx.save();
    ctx.font = '800 11px "Cascadia Mono", "Consolas", monospace';
    const boxW = ctx.measureText(text).width + 16;
    const boxH = 20;

    ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
    ctx.fillRect(Math.round(sx - boxW / 2), Math.round(sy - boxH / 2), Math.round(boxW), boxH);
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(sx - boxW / 2), Math.round(sy - boxH / 2), Math.round(boxW), boxH);

    ctx.fillStyle = '#fef2f2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sx, sy + 0.5);
    ctx.restore();
  }
}

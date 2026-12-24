import { DIVISIONS } from './data';
import {
  getCategory,
  getDivisionMetrics,
  getOfficeTierDef,
  getTotalStaffCount,
  getWealthTier,
} from './economy';
import { getAverageCompanyMoral, getTotalStarEmployees } from './hr';
import {
  HAIR_COLORS,
  PANTS_COLORS,
  SKIN_TONES,
  drawCharacterSprite,
  drawCoffeeStation,
  drawDetailedBox,
  drawDetailedChair,
  drawDetailedPlant,
  drawFloorFan,
  drawParkedCar,
  drawTrophyCase,
  type CharacterAppearance,
  type CharacterPose,
} from './sprites';
import type { GameState } from './state';

const VW = 360;
const VH = 270;
const ORIGIN_X = 180;
const ORIGIN_Y = 82;
const TILE_HALF_W = 14;
const TILE_HALF_H = 7;
const WALL_H = 54;

export const MAX_EMPLOYEE_SPRITES = 24;
export const MIN_CAMERA_ZOOM = 0.5;
export const MAX_CAMERA_ZOOM = 2.5;

export type BossActivity =
  | 'work_desk'
  | 'inspect_staff'
  | 'whiteboard_meeting'
  | 'window_phone'
  | 'coffee_break'
  | 'crisis_pace';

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

interface BossActor {
  gx: number;
  gy: number;
  targetGx: number;
  targetGy: number;
  activity: BossActivity;
  activityTimer: number;
  walkPhase: number;
  isMoving: boolean;
}

interface EmployeeActor {
  gx: number;
  gy: number;
  targetGx: number;
  targetGy: number;
  speed: number;
  pauseTimer: number;
  walkPhase: number;
  pose: CharacterPose;
  appearance: CharacterAppearance;
  overtimeWorker: boolean;
}

interface RenderItem {
  depth: number;
  draw: () => void;
}

interface ViewTransform {
  baseOffsetX: number;
  baseOffsetY: number;
  baseScale: number;
  cssWidth: number;
  cssHeight: number;
}

export interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return hex;
  return `#${clampByte(r * factor).toString(16).padStart(2, '0')}${clampByte(g * factor).toString(16).padStart(2, '0')}${clampByte(b * factor).toString(16).padStart(2, '0')}`;
}

export class OfficeRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pixelCanvas: HTMLCanvasElement;
  private readonly pctx: CanvasRenderingContext2D;

  private dpr = 1;
  private view: ViewTransform = {
    baseOffsetX: 0,
    baseOffsetY: 0,
    baseScale: 1,
    cssWidth: VW,
    cssHeight: VH,
  };

  // Camera state (zoom 0.5x..2.5x + clamped pan)
  private zoom = 1;
  private targetZoom = 1;
  private panX = 0; // in CSS px relative to centered view
  private panY = 0;
  private targetPanX = 0;
  private targetPanY = 0;

  private animTime = 0;
  private typingFrame = 0;
  private typingTimer = 0;
  private burstTimer = 0;
  private celebrateTimer = 0;
  private deskBounce = 0;
  private clickRingTimer = 0;
  private currentGridSize = 6;

  private readonly floatingTexts: FloatingMoney[] = [];
  private readonly particles: BillParticle[] = [];
  private readonly employees: EmployeeActor[] = [];
  private empSeed = 1;

  private readonly boss: BossActor = {
    gx: 3.2,
    gy: 2.8,
    targetGx: 3.2,
    targetGy: 2.8,
    activity: 'work_desk',
    activityTimer: 9,
    walkPhase: 0,
    isMoving: false,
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

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.max(1, Math.floor(cssWidth * this.dpr));
    const targetH = Math.max(1, Math.floor(cssHeight * this.dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const baseScale = Math.max(0.45, Math.min(cssWidth / VW, cssHeight / VH) * 0.96);
    const drawW = VW * baseScale;
    const drawH = VH * baseScale;

    this.view = {
      baseOffsetX: (cssWidth - drawW) / 2,
      baseOffsetY: (cssHeight - drawH) / 2,
      baseScale,
      cssWidth,
      cssHeight,
    };
    this.clampCameraTargets();
  }

  // ==================== CAMERA ZOOM & PAN (0.5x..2.5x toward cursor/pinch) ====================

  public getCameraState(): CameraState {
    return { zoom: this.zoom, panX: this.panX, panY: this.panY };
  }

  public zoomAtClientPoint(nextZoom: number, clientX: number, clientY: number): void {
    const clampedZoom = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, nextZoom));
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    const oldScale = this.view.baseScale * this.targetZoom;
    const oldOffX = this.view.baseOffsetX + (this.view.cssWidth / 2 - this.view.baseOffsetX) * (1 - this.targetZoom) + this.targetPanX;
    const oldOffY = this.view.baseOffsetY + (this.view.cssHeight / 2 - this.view.baseOffsetY) * (1 - this.targetZoom) + this.targetPanY;

    // Virtual world pixel currently under cursor/pinch midpoint
    const worldX = (localX - oldOffX) / Math.max(0.01, oldScale);
    const worldY = (localY - oldOffY) / Math.max(0.01, oldScale);

    this.targetZoom = clampedZoom;
    const newScale = this.view.baseScale * clampedZoom;
    const zeroPanOffX = this.view.baseOffsetX + (this.view.cssWidth / 2 - this.view.baseOffsetX) * (1 - clampedZoom);
    const zeroPanOffY = this.view.baseOffsetY + (this.view.cssHeight / 2 - this.view.baseOffsetY) * (1 - clampedZoom);

    this.targetPanX = localX - worldX * newScale - zeroPanOffX;
    this.targetPanY = localY - worldY * newScale - zeroPanOffY;
    this.clampCameraTargets();
  }

  public zoomByStep(delta: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    this.zoomAtClientPoint(this.targetZoom + delta, cx, cy);
  }

  public panBy(dxCss: number, dyCss: number): void {
    this.targetPanX += dxCss;
    this.targetPanY += dyCss;
    this.clampCameraTargets();
    // Apply immediately for responsive drag feel
    this.panX = this.targetPanX;
    this.panY = this.targetPanY;
  }

  public resetCamera(): void {
    this.targetZoom = 1;
    this.targetPanX = 0;
    this.targetPanY = 0;
  }

  private clampCameraTargets(): void {
    const maxPanX = Math.max(40, this.view.cssWidth * 0.42 * this.targetZoom);
    const maxPanY = Math.max(30, this.view.cssHeight * 0.42 * this.targetZoom);
    this.targetPanX = Math.max(-maxPanX, Math.min(maxPanX, this.targetPanX));
    this.targetPanY = Math.max(-maxPanY, Math.min(maxPanY, this.targetPanY));
  }

  private getEffectiveTransform(): { offsetX: number; offsetY: number; scale: number } {
    const scale = this.view.baseScale * this.zoom;
    const offsetX = Math.round(
      this.view.baseOffsetX + (this.view.cssWidth / 2 - this.view.baseOffsetX) * (1 - this.zoom) + this.panX,
    );
    const offsetY = Math.round(
      this.view.baseOffsetY + (this.view.cssHeight / 2 - this.view.baseOffsetY) * (1 - this.zoom) + this.panY,
    );
    return { offsetX, offsetY, scale };
  }

  private getBossDeskGrid(): { gx: number; gy: number } {
    const mid = this.currentGridSize * 0.5;
    return { gx: mid, gy: mid };
  }

  public hitTestBossDesk(clientX: number, clientY: number): { hit: boolean; vx: number; vy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const { offsetX, offsetY, scale } = this.getEffectiveTransform();
    const vx = (localX - offsetX) / Math.max(0.01, scale);
    const vy = (localY - offsetY) / Math.max(0.01, scale);

    const deskG = this.getBossDeskGrid();
    const deskIso = this.gridToIso(deskG.gx, deskG.gy);
    const dx = vx - deskIso.x;
    const dy = vy - (deskIso.y - 6);
    const hit = Math.abs(dx) <= 52 && Math.abs(dy) <= 42;
    return { hit, vx, vy };
  }

  public triggerCelebration(): void {
    this.celebrateTimer = 2.6;
  }

  public getBossActivity(): BossActivity {
    return this.boss.activity;
  }

  public getActiveSpriteCount(): number {
    return this.employees.length;
  }

  public spawnWorkFeedback(
    label: string,
    isCrit: boolean,
    enableParticles: boolean,
    vx?: number,
    vy?: number,
  ): void {
    this.burstTimer = 1.6;
    this.deskBounce = 1;
    this.clickRingTimer = 0.28;
    this.typingFrame = 1 - this.typingFrame;
    this.typingTimer = 0;

    // Boss reacts immediately to KERJA by focusing on desk work!
    const deskG = this.getBossDeskGrid();
    this.boss.activity = 'work_desk';
    this.boss.targetGx = deskG.gx - 0.1;
    this.boss.targetGy = deskG.gy - 0.4;
    this.boss.activityTimer = 7;

    const deskIso = this.gridToIso(deskG.gx, deskG.gy);
    const spawnX = vx !== undefined ? Math.max(36, Math.min(VW - 36, vx)) : deskIso.x + (Math.random() - 0.5) * 14;
    const spawnY = vy !== undefined ? Math.max(24, Math.min(VH - 30, vy - 8)) : deskIso.y - 26;

    if (this.floatingTexts.length > 18) this.floatingTexts.shift();
    this.floatingTexts.push({
      x: spawnX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 12,
      vy: isCrit ? -30 : -24,
      age: 0,
      maxAge: isCrit ? 1.0 : 0.8,
      text: isCrit ? `3x +${label}` : `+${label}`,
      isCrit,
    });

    if (!enableParticles || this.zoom < 0.7) return;

    const count = isCrit ? 5 : 3;
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 32) this.particles.shift();
      this.particles.push({
        x: spawnX + (Math.random() - 0.5) * 10,
        y: spawnY + 4,
        vx: (Math.random() - 0.5) * 38,
        vy: -22 - Math.random() * 22,
        age: 0,
        maxAge: 0.55 + Math.random() * 0.25,
        kind: i % 2 === 0 ? 'bill' : 'coin',
      });
    }
  }

  // ==================== LIVING OFFICE UPDATE (BOSS AI, EMPLOYEES, DAY/NIGHT, CAMERA) ====================

  public updateVisuals(dt: number, state?: GameState): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    this.animTime += safeDt;

    // Smooth camera lerp
    const lerp = Math.min(1, safeDt * 12);
    this.zoom += (this.targetZoom - this.zoom) * lerp;
    this.panX += (this.targetPanX - this.panX) * lerp;
    this.panY += (this.targetPanY - this.panY) * lerp;

    if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - safeDt);
    if (this.celebrateTimer > 0) this.celebrateTimer = Math.max(0, this.celebrateTimer - safeDt);
    if (this.deskBounce > 0) this.deskBounce = Math.max(0, this.deskBounce - safeDt * 6.5);
    if (this.clickRingTimer > 0) this.clickRingTimer = Math.max(0, this.clickRingTimer - safeDt);

    const frameDuration = this.burstTimer > 0 ? 0.09 : 0.28;
    this.typingTimer += safeDt;
    if (this.typingTimer >= frameDuration) {
      this.typingTimer -= frameDuration;
      this.typingFrame = 1 - this.typingFrame;
    }

    if (state && state.started) {
      const tierDef = getOfficeTierDef(state.divisions.sarpras.level);
      this.currentGridSize = tierDef.gridSize;
      this.updateBossAi(safeDt, state);
      this.updateEmployeesAi(safeDt, state);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const f = this.floatingTexts[i]!;
      f.age += safeDt;
      f.x += f.vx * safeDt;
      f.y += f.vy * safeDt;
      f.vy *= 0.96;
      if (f.age >= f.maxAge) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.vy += 60 * safeDt;
      if (p.age >= p.maxAge) this.particles.splice(i, 1);
    }
  }

  private getHourOfDay(inGameDays: number): number {
    // 24-hour cycle over 48 in-game days/seconds, starting at 9:00 AM
    return (9 + inGameDays * 0.5) % 24;
  }

  private isNightTime(hour: number): boolean {
    return hour >= 19 || hour < 5.5;
  }

  private updateBossAi(dt: number, state: GameState): void {
    const gSize = this.currentGridSize;
    const deskG = this.getBossDeskGrid();

    // Deficit / crisis -> Boss paces anxiously holding head!
    if (state.isDeficit && this.burstTimer <= 0) {
      this.boss.activity = 'crisis_pace';
    } else if (this.boss.activity === 'crisis_pace' && !state.isDeficit) {
      this.boss.activity = 'work_desk';
      this.boss.targetGx = deskG.gx - 0.1;
      this.boss.targetGy = deskG.gy - 0.4;
      this.boss.activityTimer = 5;
    }

    // Clamp boss inside current grid bounds
    this.boss.gx = Math.max(1.1, Math.min(gSize - 1.1, this.boss.gx));
    this.boss.gy = Math.max(1.1, Math.min(gSize - 1.1, this.boss.gy));

    const dx = this.boss.targetGx - this.boss.gx;
    const dy = this.boss.targetGy - this.boss.gy;
    const speed = this.boss.activity === 'crisis_pace' ? 1.35 : this.burstTimer > 0 ? 1.8 : 0.95;

    if (Math.abs(dx) > 0.08) {
      this.boss.gx += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      this.boss.walkPhase += dt * 7.5;
      this.boss.isMoving = true;
    } else if (Math.abs(dy) > 0.08) {
      this.boss.gy += Math.sign(dy) * Math.min(Math.abs(dy), speed * dt);
      this.boss.walkPhase += dt * 7.5;
      this.boss.isMoving = true;
    } else {
      this.boss.gx = this.boss.targetGx;
      this.boss.gy = this.boss.targetGy;
      this.boss.isMoving = false;
      this.boss.activityTimer -= dt;

      if (this.boss.activityTimer <= 0) {
        if (this.boss.activity === 'crisis_pace') {
          const paceLeft = this.boss.gx > deskG.gx;
          this.boss.targetGx = paceLeft ? Math.max(1.4, deskG.gx - 1.6) : Math.min(gSize - 1.4, deskG.gx + 1.6);
          this.boss.targetGy = Math.min(gSize - 1.4, deskG.gy + 1.1);
          this.boss.activityTimer = 1.4;
        } else {
          const cycle: readonly BossActivity[] = [
            'work_desk',
            'inspect_staff',
            'whiteboard_meeting',
            'window_phone',
            'coffee_break',
          ];
          const curIdx = cycle.indexOf(this.boss.activity);
          const next = cycle[(curIdx + 1) % cycle.length] ?? 'work_desk';
          this.boss.activity = next;
          if (next === 'work_desk') {
            this.boss.targetGx = deskG.gx - 0.1;
            this.boss.targetGy = deskG.gy - 0.4;
            this.boss.activityTimer = 8;
          } else if (next === 'inspect_staff') {
            this.boss.targetGx = Math.max(1.5, deskG.gx - 1.7);
            this.boss.targetGy = Math.min(gSize - 1.6, deskG.gy + 1.2);
            this.boss.activityTimer = 5;
          } else if (next === 'whiteboard_meeting') {
            this.boss.targetGx = Math.min(gSize - 1.8, deskG.gx + 1.4);
            this.boss.targetGy = 1.4;
            this.boss.activityTimer = 5.5;
          } else if (next === 'window_phone') {
            this.boss.targetGx = 1.3;
            this.boss.targetGy = Math.min(gSize - 1.8, deskG.gy + 0.5);
            this.boss.activityTimer = 5;
          } else {
            // coffee_break
            this.boss.targetGx = Math.min(gSize - 1.6, deskG.gx + 1.8);
            this.boss.targetGy = Math.max(1.6, deskG.gy - 1.2);
            this.boss.activityTimer = 4.5;
          }
        }
      }
    }
  }

  private updateEmployeesAi(dt: number, state: GameState): void {
    const gSize = this.currentGridSize;
    const totalStaff = getTotalStaffCount(state);
    const starCount = getTotalStarEmployees(state);
    const avgMoral = getAverageCompanyMoral(state);
    const guests = state.reputation >= 15 ? (state.reputation >= 40 ? 2 : 1) : 0;

    // 1 sprite per employee + visiting guests at high rep, strictly capped at 24 sprites!
    const desiredCount = Math.min(MAX_EMPLOYEE_SPRITES, Math.max(0, totalStaff) + guests);

    const activeDivColors: string[] = [];
    for (const def of DIVISIONS) {
      if (state.divisions[def.id].unlocked) activeDivColors.push(def.warna);
    }
    if (activeDivColors.length === 0) activeDivColors.push('#3b82f6');

    while (this.employees.length < desiredCount) {
      const s = this.empSeed++;
      const skin = SKIN_TONES[s % SKIN_TONES.length]!;
      const hair = HAIR_COLORS[(s * 3) % HAIR_COLORS.length]!;
      const pants = PANTS_COLORS[(s * 2) % PANTS_COLORS.length]!;
      const isGuest = s > totalStaff && guests > 0;
      const shirt = isGuest ? '#64748b' : activeDivColors[s % activeDivColors.length]!;
      const startPos = this.pickCorridorPoint(gSize, s);
      const nextPos = this.pickCorridorPoint(gSize, s + 3);
      this.employees.push({
        gx: startPos.gx,
        gy: startPos.gy,
        targetGx: nextPos.gx,
        targetGy: nextPos.gy,
        speed: 0.65 + (s % 4) * 0.12,
        pauseTimer: (s % 4) * 0.6,
        walkPhase: s * 0.9,
        pose: 'walk',
        appearance: {
          skin: skin.main,
          skinDark: skin.dark,
          hair,
          hairStyle: (s % 4) as 0 | 1 | 2 | 3,
          shirt,
          shirtDark: shadeHex(shirt, 0.72),
          pants: pants.main,
          pantsDark: pants.dark,
          isBoss: false,
          isStar: false,
          isGuest,
        },
        overtimeWorker: s % 3 === 0,
      });
    }

    if (this.employees.length > desiredCount) {
      this.employees.length = desiredCount;
    }

    const slowMoralFactor = avgMoral < 40 ? 0.55 : 1;

    for (let i = 0; i < this.employees.length; i += 1) {
      const emp = this.employees[i]!;
      emp.appearance.isStar = i < starCount;
      emp.gx = Math.max(1.1, Math.min(gSize - 1.1, emp.gx));
      emp.gy = Math.max(1.1, Math.min(gSize - 1.1, emp.gy));

      if (this.celebrateTimer > 0) {
        emp.pose = 'celebrate';
        continue;
      }

      if (emp.pauseTimer > 0) {
        emp.pauseTimer = Math.max(0, emp.pauseTimer - dt);
        continue;
      }

      const dx = emp.targetGx - emp.gx;
      const dy = emp.targetGy - emp.gy;
      const step = emp.speed * slowMoralFactor * dt;

      if (Math.abs(dx) > 0.08) {
        emp.gx += Math.sign(dx) * Math.min(Math.abs(dx), step);
        emp.walkPhase += dt * (avgMoral < 40 ? 4.5 : 7.2);
        emp.pose = i % 5 === 0 ? 'carry' : 'walk';
      } else if (Math.abs(dy) > 0.08) {
        emp.gy += Math.sign(dy) * Math.min(Math.abs(dy), step);
        emp.walkPhase += dt * (avgMoral < 40 ? 4.5 : 7.2);
        emp.pose = i % 5 === 0 ? 'carry' : 'walk';
      } else {
        emp.gx = emp.targetGx;
        emp.gy = emp.targetGy;
        emp.pauseTimer = 1.6 + ((i * 5 + Math.floor(this.animTime)) % 4) * 0.7;
        // Pick realistic activity pose while paused
        if (avgMoral < 40) {
          emp.pose = 'yawn';
        } else {
          const poses: readonly CharacterPose[] = ['type', 'coffee', 'chat', 'phone', 'carry'];
          emp.pose = poses[(i + Math.floor(this.animTime / 5)) % poses.length] ?? 'type';
        }
        const nextPt = this.pickCorridorPoint(gSize, i + Math.floor(this.animTime * 0.7) + 2);
        emp.targetGx = nextPt.gx;
        emp.targetGy = nextPt.gy;
      }
    }
  }

  private pickCorridorPoint(gSize: number, seed: number): { gx: number; gy: number } {
    const mid = gSize * 0.5;
    const min = 1.4;
    const max = Math.max(2.6, gSize - 1.4);
    const ring: ReadonlyArray<{ gx: number; gy: number }> = [
      { gx: min, gy: min + 0.6 },
      { gx: mid, gy: min + 0.2 },
      { gx: max - 0.3, gy: min + 0.6 },
      { gx: max - 0.2, gy: mid },
      { gx: max - 0.4, gy: max - 0.4 },
      { gx: mid, gy: max - 0.3 },
      { gx: min + 0.4, gy: max - 0.4 },
      { gx: min + 0.2, gy: mid },
    ];
    return ring[((seed % ring.length) + ring.length) % ring.length]!;
  }

  // ==================== MAIN RENDER PIPELINE ====================

  public render(state: GameState): void {
    const cat = getCategory(state);
    const theme = cat?.warnaTema ?? '#2563eb';
    const accent = cat?.warnaAksen ?? '#bfdbfe';

    if (state.started) {
      const tierDef = getOfficeTierDef(state.divisions.sarpras.level);
      this.currentGridSize = tierDef.gridSize;
      if (this.employees.length === 0 && getTotalStaffCount(state) > 0) {
        this.updateEmployeesAi(0.016, state);
      }
    }

    const hour = this.getHourOfDay(state.inGameDays);
    const isNight = this.isNightTime(hour);
    this.renderPixelScene(state, theme, accent, hour, isNight);

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const { cssWidth, cssHeight } = this.view;
    const { offsetX, offsetY, scale } = this.getEffectiveTransform();

    // Calm neutral backdrop (no purple-blue gradient!)
    ctx.fillStyle = isNight ? '#111318' : '#181a20';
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

    this.renderFloatingTextOverlay(ctx, offsetX, offsetY, scale);
    this.renderSpriteOverflowBadge(ctx, state);

    ctx.restore();
  }

  private renderPixelScene(
    state: GameState,
    theme: string,
    accent: string,
    hour: number,
    isNight: boolean,
  ): void {
    const p = this.pctx;
    p.clearRect(0, 0, VW, VH);

    const tier = Math.min(6, Math.max(1, state.divisions.sarpras.level));
    const gSize = this.currentGridSize;
    const metrics = getDivisionMetrics(state);
    const wealthTier = getWealthTier(state.money);
    const detailed = this.zoom >= 0.72 && state.enableParticles;

    // 1. Tier 6 Outdoor Parking Strip + Exterior Building Base
    if (tier >= 6) {
      this.drawTier6Exterior(gSize, state.companyName || 'CORPONAUT', theme);
    }

    // 2. Floor Slab & Textured Isometric Wood / Carpet Floor
    this.drawFloorSlab(gSize, tier);
    this.drawFloorTiles(state, gSize, tier, theme, accent, detailed, isNight);

    // 3. Textured Back Walls (cracked garage at Tier 1 -> glass facade & logo at Tier 5-6)
    this.drawBackWalls(state, gSize, tier, theme, accent, hour, isNight, metrics.sarprasWarning);

    // 4. Depth-Sorted Room Objects, Division Furniture, Boss, Employees, Boxes & Money
    const items: RenderItem[] = [];
    const deskG = this.getBossDeskGrid();

    // Tier 1: Spinning Floor Fan!
    if (tier === 1) {
      const fanPos = this.gridToIso(1.3, 4.4);
      items.push({
        depth: 5.7,
        draw: () => drawFloorFan(p, fanPos.x, fanPos.y, Math.floor(this.animTime * 8)),
      });
    }

    // Tier 2+: Potted plants & Stock rack
    if (tier >= 2) {
      const pl1 = this.gridToIso(1.1, 1.1);
      items.push({
        depth: 2.2,
        draw: () => drawDetailedPlant(p, pl1.x, pl1.y + 4, Math.sin(this.animTime * 2) > 0.7 ? 1 : 0),
      });
    }
    if (tier >= 5) {
      const pl2 = this.gridToIso(gSize - 1.2, 1.2);
      const pl3 = this.gridToIso(1.2, gSize - 1.3);
      items.push({ depth: gSize, draw: () => drawDetailedPlant(p, pl2.x, pl2.y + 4, 0) });
      items.push({ depth: gSize, draw: () => drawDetailedPlant(p, pl3.x, pl3.y + 4, 0) });
    }

    // Tier 3+: Pantry Coffee Station
    if (tier >= 3 || state.hrFacilities.kopi) {
      const cofG = { gx: Math.min(gSize - 1.4, deskG.gx + 2.0), gy: 1.3 };
      const cofIso = this.gridToIso(cofG.gx, cofG.gy);
      items.push({
        depth: cofG.gx + cofG.gy,
        draw: () => {
          this.drawIsoBox(cofIso.x, cofIso.y - 8, 5, 4, 7, '#cbd5e1', '#94a3b8', '#64748b');
          drawCoffeeStation(p, cofIso.x, cofIso.y - 4, Math.floor(this.animTime * 3));
        },
      });
    }

    // Tier 4+: Glass Partition Dividers & Lounge Sofa
    if (tier >= 4) {
      const partIso = this.gridToIso(2.3, 1.4);
      items.push({
        depth: 3.7,
        draw: () => this.drawGlassPartition(partIso.x, partIso.y - 16),
      });
    }

    // High Reputation: Trophy Case
    if (state.reputation >= 12) {
      const trIso = this.gridToIso(gSize - 1.8, 1.1);
      items.push({
        depth: gSize - 0.7,
        draw: () => drawTrophyCase(p, trIso.x, trIso.y + 2),
      });
    }

    // Unlocked Division Workstations (placed proportionally inside current gridSize!)
    this.enqueueDivisionProps(items, state, gSize, tier);

    // Overcrowded office extra cramped desks when Sarpras is overloaded
    if (metrics.sarprasWarning) {
      const crIso = this.gridToIso(1.6, gSize - 1.8);
      items.push({
        depth: 1.6 + gSize - 1.8,
        draw: () => this.drawDetailedDesk(crIso.x, crIso.y - 6, '#9a6b43', false, true, false),
      });
    }

    // Detailed Boss Desk & Chair at center
    const deskIso = this.gridToIso(deskG.gx, deskG.gy);
    const bounce = this.deskBounce > 0.35 ? 1 : 0;
    items.push({
      depth: deskG.gx + deskG.gy - 0.5,
      draw: () => drawDetailedChair(p, deskIso.x + 11, deskIso.y - 8, shadeHex(theme, 0.75)),
    });
    items.push({
      depth: deskG.gx + deskG.gy + 0.1,
      draw: () => {
        this.drawDetailedDesk(
          deskIso.x,
          deskIso.y - 10 + bounce,
          tier === 1 ? '#8c6644' : tier >= 5 ? '#7c4727' : '#a87243',
          this.burstTimer > 0,
          tier === 1,
          true,
        );
        if (this.clickRingTimer > 0) {
          const prog = 1 - this.clickRingTimer / 0.28;
          this.drawIsoRing(deskIso.x, deskIso.y - 2, Math.round(20 + prog * 14), Math.round(10 + prog * 7), accent);
        }
      },
    });

    // Living Boss Character (EXACT same 10x18 body scale as every employee!)
    const bossIso = this.gridToIso(this.boss.gx, this.boss.gy);
    const bossApp: CharacterAppearance = {
      skin: SKIN_TONES[0]!.main,
      skinDark: SKIN_TONES[0]!.dark,
      hair: HAIR_COLORS[0]!,
      hairStyle: 0,
      shirt: shadeHex(theme, 0.85),
      shirtDark: shadeHex(theme, 0.6),
      pants: '#1e2433',
      pantsDark: '#121621',
      isBoss: true,
      tieColor: accent,
    };
    const bossPose: CharacterPose =
      this.celebrateTimer > 0
        ? 'celebrate'
        : this.boss.isMoving
          ? this.boss.activity === 'crisis_pace'
            ? 'stress'
            : 'walk'
          : this.boss.activity === 'work_desk'
            ? 'type'
            : this.boss.activity === 'window_phone'
              ? 'phone'
              : this.boss.activity === 'coffee_break'
                ? 'coffee'
                : this.boss.activity === 'crisis_pace'
                  ? 'stress'
                  : 'chat';

    items.push({
      depth: this.boss.gx + this.boss.gy,
      draw: () =>
        drawCharacterSprite(
          p,
          bossIso.x,
          bossIso.y,
          bossApp,
          bossPose,
          bossPose === 'walk' ? Math.floor(this.boss.walkPhase) : this.typingFrame,
        ),
    });

    // Living Employees (at night, non-overtime workers gradually leave!)
    for (let i = 0; i < this.employees.length; i += 1) {
      const emp = this.employees[i]!;
      if (isNight && !emp.overtimeWorker && i % 2 === 0) continue;
      const eIso = this.gridToIso(emp.gx, emp.gy);
      items.push({
        depth: emp.gx + emp.gy,
        draw: () =>
          drawCharacterSprite(
            p,
            eIso.x,
            eIso.y,
            emp.appearance,
            emp.pose,
            emp.pose === 'walk' || emp.pose === 'carry' ? Math.floor(emp.walkPhase) : this.typingFrame,
          ),
      });
    }

    // Detailed Cardboard Boxes (front-left)
    const boxIso = this.gridToIso(1.6, gSize - 1.5);
    items.push({
      depth: 1.6 + gSize - 1.5,
      draw: () => {
        drawDetailedBox(p, boxIso.x - 6, boxIso.y + 4);
        drawDetailedBox(p, boxIso.x + 6, boxIso.y + 8);
        if (tier === 1 || metrics.sarprasWarning) {
          drawDetailedBox(p, boxIso.x - 5, boxIso.y - 4);
        }
      },
    });

    // Growing Money Stacks (front-right)
    const moneyG = { gx: gSize - 1.9, gy: Math.min(gSize - 2.2, deskG.gy + 0.6) };
    const moneyIso = this.gridToIso(moneyG.gx, moneyG.gy);
    items.push({
      depth: moneyG.gx + moneyG.gy,
      draw: () => this.drawMoneyStacks(moneyIso.x, moneyIso.y - 4, wealthTier),
    });

    // Sort strictly back-to-front by isometric depth!
    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) {
      item.draw();
    }

    // 5. Ceiling Hanging Lamps + Night / Deficit Lighting Overlay
    this.drawLightingAndLamps(gSize, tier, isNight, state.isDeficit);

    // 6. Click Bill / Coin Particles
    if (detailed) {
      this.drawPixelParticles();
    }
  }

  private enqueueDivisionProps(items: RenderItem[], state: GameState, gSize: number, tier: number): void {
    const p = this.pctx;
    const maxG = gSize - 1.4;

    if (state.divisions.administrasi.unlocked) {
      const pos = this.gridToIso(1.2, 2.2);
      items.push({
        depth: 3.4,
        draw: () => {
          // Filing cabinet with door seams & handles
          this.drawIsoBox(pos.x - 6, pos.y - 16, 4, 4, 15, '#94a3b8', '#64748b', '#475569');
          this.px(pos.x - 10, pos.y - 6, 4, 1, '#1e293b');
          this.px(pos.x - 9, pos.y - 4, 2, 1, '#e2e8f0');
          this.px(pos.x - 10, pos.y, 4, 1, '#1e293b');
          this.px(pos.x - 9, pos.y + 2, 2, 1, '#e2e8f0');
        },
      });
    }

    if (state.divisions.fat.unlocked) {
      const pos = this.gridToIso(1.2, Math.min(maxG, 3.8));
      items.push({
        depth: 1.2 + Math.min(maxG, 3.8),
        draw: () => {
          // Steel safe + green ledger terminal
          this.drawIsoBox(pos.x - 6, pos.y - 12, 4, 4, 11, '#64748b', '#475569', '#334155');
          this.px(pos.x - 5, pos.y - 4, 3, 3, '#eab308');
          this.drawDetailedDesk(pos.x + 8, pos.y - 6, '#3f6a5a', false, false, false);
        },
      });
    }

    if (state.divisions.rnd.unlocked) {
      const pos = this.gridToIso(2.7, 1.2);
      items.push({
        depth: 3.9,
        draw: () => {
          this.drawDetailedDesk(pos.x, pos.y - 8, '#5b4b7a', true, false, false);
          this.px(pos.x + 5, pos.y - 9, 2, 4, '#22d3ee');
        },
      });
    }

    if (state.divisions.ecommerce.unlocked) {
      const pos = this.gridToIso(1.3, Math.min(maxG, 5.2));
      items.push({
        depth: 1.3 + Math.min(maxG, 5.2),
        draw: () => {
          this.drawDetailedDesk(pos.x, pos.y - 8, '#9a5b32', false, false, false);
          drawDetailedBox(p, pos.x - 8, pos.y + 4);
        },
      });
    }

    if (state.divisions.hcga.unlocked) {
      const pos = this.gridToIso(Math.min(maxG, 4.4), 1.2);
      items.push({
        depth: Math.min(maxG, 4.4) + 1.2,
        draw: () => {
          // Water dispenser + lounge table
          this.drawIsoBox(pos.x - 8, pos.y - 14, 3, 3, 11, '#e2e8f0', '#cbd5e1', '#94a3b8');
          this.drawIsoBox(pos.x - 8, pos.y - 20, 2, 2, 6, '#7dd3fc', '#38bdf8', '#0284c7');
          this.drawIsoBox(pos.x + 6, pos.y - 8, 5, 4, 6, '#9f4a6b', '#7f3552', '#5e233a');
        },
      });
    }

    if (state.divisions.retail_ops.unlocked && tier >= 3) {
      const pos = this.gridToIso(Math.min(maxG, 3.8), maxG);
      items.push({
        depth: Math.min(maxG, 3.8) + maxG,
        draw: () => {
          // Retail display counter
          this.drawIsoBox(pos.x, pos.y - 10, 7, 4, 8, '#e2e8f0', '#991b1b', '#7f1d1d');
          this.px(pos.x - 4, pos.y - 7, 3, 3, '#1e293b');
          this.px(pos.x + 3, pos.y - 6, 2, 3, '#facc15');
        },
      });
    }

    if (state.divisions.marketing.unlocked) {
      const pos = this.gridToIso(Math.min(maxG, 6.2), 1.2);
      items.push({
        depth: Math.min(maxG, 6.2) + 1.2,
        draw: () => {
          // Creative whiteboard easel
          this.px(pos.x - 4, pos.y - 20, 10, 11, '#334155');
          this.px(pos.x - 3, pos.y - 19, 8, 9, '#f8fafc');
          this.px(pos.x - 2, pos.y - 17, 5, 2, '#2563eb');
          this.px(pos.x - 2, pos.y - 14, 4, 2, '#16a34a');
          this.px(pos.x, pos.y - 9, 1, 7, '#475569');
        },
      });
    }

    if (state.divisions.it_system.unlocked) {
      const pos = this.gridToIso(maxG, 1.5);
      items.push({
        depth: maxG + 1.5,
        draw: () => {
          // Detailed Server Rack with blinking LEDs
          this.drawIsoBox(pos.x, pos.y - 22, 5, 4, 22, '#334155', '#1e293b', '#0f172a');
          const tick = Math.floor(this.animTime * 5);
          for (let r = 0; r < 5; r += 1) {
            const ly = pos.y - 13 + r * 3;
            this.px(pos.x - 6, ly, 5, 1, '#475569');
            this.px(pos.x - 5, ly, 1, 1, (tick + r) % 3 !== 0 ? '#22d3ee' : '#155e75');
            this.px(pos.x - 3, ly, 1, 1, (tick + r * 2) % 2 === 0 ? '#4ade80' : '#14532d');
          }
        },
      });
    }

    if (state.divisions.legal.unlocked) {
      const pos = this.gridToIso(maxG, Math.min(maxG, 5.8));
      items.push({
        depth: maxG + Math.min(maxG, 5.8),
        draw: () => {
          this.drawIsoBox(pos.x + 5, pos.y - 16, 4, 3, 15, '#78350f', '#5c280b', '#451a03');
          this.drawDetailedDesk(pos.x - 5, pos.y - 8, '#475569', false, false, false);
        },
      });
    }
  }

  // ==================== DETAILED PROCEDURAL FURNITURE & ROOMS ====================

  private drawDetailedDesk(
    cx: number,
    cy: number,
    woodHex: string,
    screenActive: boolean,
    rickety: boolean,
    isBossDesk: boolean,
  ): void {
    const topC = woodHex;
    const leftC = shadeHex(woodHex, 0.78);
    const rightC = shadeHex(woodHex, 0.62);
    const ax = isBossDesk ? 13 : 9;
    const ay = isBossDesk ? 7 : 5;

    // Ground shadow
    this.drawIsoDiamond(cx, cy + 8, ax + 1, ay + 1, 'rgba(10,12,20,0.28)');

    // Desk legs / drawer pedestals with brass handles
    this.drawIsoBox(cx - (isBossDesk ? 8 : 5), cy + 4, 3, 4, 9, topC, leftC, rightC);
    this.drawIsoBox(cx + (isBossDesk ? 8 : 5), cy + (isBossDesk ? 12 : 8), 3, 4, 9, topC, leftC, rightC);
    if (!rickety) {
      this.px(cx - (isBossDesk ? 11 : 8), cy + 12, 2, 1, '#eab308');
      this.px(cx + (isBossDesk ? 5 : 2), cy + (isBossDesk ? 20 : 16), 2, 1, '#eab308');
    }

    // Tabletop with dark outline trim & wood grain pixels
    this.drawIsoBox(cx, cy - 2, ax, ay, 3, topC, leftC, rightC);
    this.px(cx - 4, cy + 3, 5, 1, shadeHex(topC, 1.12));
    this.px(cx + 2, cy + 6, 4, 1, shadeHex(topC, 0.88));

    // Monitor with power cable, glowing chart/code screen, keyboard, mouse, mug, papers
    const mx = cx - 2;
    const my = cy - 9;
    // Dark monitor cable trailing down back
    this.px(mx - 2, my + 8, 1, 6, '#151722');
    // Monitor stand + bezel
    this.px(mx + 1, my + 8, 2, 3, '#334155');
    this.drawIsoBox(mx, my, 2, 5, 7, '#475569', '#334155', '#1e293b');
    const scrC = screenActive ? '#22c55e' : '#38bdf8';
    for (let j = 0; j < 4; j += 1) {
      this.px(mx + 2 - 2 * j, my + 3 + j, 2, 5, scrC);
      if ((j + this.typingFrame) % 2 === 0) {
        this.px(mx + 2 - 2 * j, my + 4 + j, 2, 1, '#e0f2fe');
      }
    }

    // Keyboard & mouse
    this.px(cx + 2, cy + 5, 5, 2, '#1e293b');
    this.px(cx + 3, cy + 5, 3, 1, '#94a3b8');
    this.px(cx + 9, cy + 7, 2, 2, '#e2e8f0');

    // Coffee mug + papers on boss desk
    if (isBossDesk) {
      this.px(cx + 12, cy + 8, 4, 3, '#f8fafc');
      this.px(cx + 13, cy + 9, 2, 1, '#94a3b8');
      this.px(cx - 9, cy + 4, 3, 3, '#f1f5f9');
      this.px(cx - 8, cy + 4, 1, 1, '#5c3a21');
    }
  }

  private drawGlassPartition(x: number, y: number): void {
    for (let i = 0; i < 16; i += 1) {
      const px = x + i * 2;
      const py = y + i;
      this.px(px, py, 2, 14, 'rgba(186, 230, 253, 0.24)');
      this.px(px, py, 2, 1, '#94a3b8');
      this.px(px, py + 13, 2, 1, '#64748b');
    }
  }

  private drawTier6Exterior(gSize: number, companyName: string, theme: string): void {
    // Mini outdoor parking strip at front-right exterior of Tier 6 Own Building!
    const pBase = this.gridToIso(gSize + 0.6, 2.2);
    this.drawIsoDiamond(pBase.x, pBase.y, 14, 24, '#272a34');
    // Parking bay lines
    this.px(pBase.x - 8, pBase.y + 14, 8, 1, '#cbd5e1');
    this.px(pBase.x - 14, pBase.y + 22, 8, 1, '#cbd5e1');
    drawParkedCar(this.pctx, pBase.x - 2, pBase.y + 16, '#3b82f6');
    drawParkedCar(this.pctx, pBase.x - 10, pBase.y + 26, theme);

    // Rooftop / top-corner signboard for Tier 6 Own Building
    const signX = ORIGIN_X - 38;
    const signY = ORIGIN_Y - WALL_H - 16;
    this.px(signX, signY, 76, 12, '#1e222e');
    this.px(signX + 1, signY + 1, 74, 10, theme);
    this.pctx.fillStyle = '#ffffff';
    this.pctx.font = 'bold 7px monospace';
    this.pctx.textAlign = 'center';
    this.pctx.textBaseline = 'middle';
    this.pctx.fillText(companyName.slice(0, 12).toUpperCase(), ORIGIN_X, signY + 6);
  }

  private drawFloorSlab(gSize: number, tier: number): void {
    const slabHalf = gSize * TILE_HALF_H;
    this.drawIsoDiamond(ORIGIN_X, ORIGIN_Y + 11, slabHalf, slabHalf, 'rgba(0, 0, 0, 0.35)');
    const sideL = tier >= 5 ? '#334155' : '#2a2d38';
    const sideR = tier >= 5 ? '#1e293b' : '#1f222b';
    this.drawIsoBox(ORIGIN_X, ORIGIN_Y, slabHalf, slabHalf, 8, '#3f352b', sideL, sideR);
  }

  private drawFloorTiles(
    state: GameState,
    gSize: number,
    tier: number,
    theme: string,
    accent: string,
    detailed: boolean,
    isNight: boolean,
  ): void {
    // Tier 1: worn concrete/garage wood; Tier 2-3: warm wood planks; Tier 4-6: polished corporate floor
    const tileA = tier === 1 ? '#7d776e' : tier <= 3 ? '#c6976a' : '#b89674';
    const tileB = tier === 1 ? '#736d65' : tier <= 3 ? '#bb8c5f' : '#ae8b69';
    const grain = tier === 1 ? '#615c54' : '#9c6e44';

    for (let gx = 0; gx < gSize; gx += 1) {
      for (let gy = 0; gy < gSize; gy += 1) {
        const pos = this.gridToIso(gx, gy);
        const alt = (gx + gy) % 2 === 0;
        this.drawIsoDiamond(pos.x, pos.y, TILE_HALF_H, TILE_HALF_H, alt ? tileA : tileB);
        if (detailed) {
          this.px(pos.x - 4, pos.y + 6, 3, 1, grain);
          this.px(pos.x + 2, pos.y + 8, 3, 1, grain);
        }
      }
    }

    // Center Carpet Rug (Tier 2+)
    if (tier >= 2) {
      const rugHalf = Math.min(26, Math.round((gSize * 0.36) * TILE_HALF_H));
      const rugOrigin = this.gridToIso(gSize * 0.32, gSize * 0.32);
      this.drawIsoDiamond(rugOrigin.x, rugOrigin.y, rugHalf, rugHalf, accent);
      this.drawIsoDiamond(rugOrigin.x, rugOrigin.y + 2, rugHalf - 2, rugHalf - 2, shadeHex(theme, 0.85));
    }

    // Sunlight beam falling onto floor from left window during daytime!
    if (!isNight && !state.isDeficit) {
      const sunPos = this.gridToIso(1.2, Math.min(gSize - 2.2, 3.0));
      this.drawIsoDiamond(sunPos.x, sunPos.y, 16, 12, 'rgba(254, 249, 195, 0.14)');
    }
  }

  private drawBackWalls(
    state: GameState,
    gSize: number,
    tier: number,
    theme: string,
    accent: string,
    hour: number,
    isNight: boolean,
    sarprasWarning: boolean,
  ): void {
    const span = gSize * TILE_HALF_H;
    const leftWall = tier === 1 ? '#b8b2a6' : tier >= 5 ? '#e8eaef' : '#ded8cc';
    const rightWall = tier === 1 ? '#a49e93' : tier >= 5 ? '#d4d8e1' : '#cbc4b7';

    for (let s = 0; s < span; s += 1) {
      const wxL = ORIGIN_X - 2 * s - 2;
      const baseY = ORIGIN_Y + s;
      this.px(wxL, baseY - WALL_H, 2, WALL_H, leftWall);
      this.px(wxL, baseY - WALL_H - 2, 2, 2, '#f1f5f9');
      this.px(wxL, baseY - 7, 2, 7, tier === 1 ? '#6b655c' : '#6e5641');

      const wxR = ORIGIN_X + 2 * s;
      this.px(wxR, baseY - WALL_H, 2, WALL_H, rightWall);
      this.px(wxR, baseY - WALL_H - 2, 2, 2, '#e2e8f0');
      this.px(wxR, baseY - 7, 2, 7, tier === 1 ? '#5c564f' : '#5c4634');
    }
    this.px(ORIGIN_X - 1, ORIGIN_Y - WALL_H, 2, WALL_H + 1, '#94908a');

    // Tier 1 cracked garage wall detail
    if (tier === 1) {
      this.px(ORIGIN_X - 24, ORIGIN_Y - 18, 2, 6, '#7a756c');
      this.px(ORIGIN_X - 22, ORIGIN_Y - 14, 3, 2, '#7a756c');
    }

    // Window on Left Wall (sky changes with Day/Night cycle!)
    const winStart = Math.min(span - 18, 16);
    this.drawWindow(winStart, 16, hour, isNight);

    // Wall AC unit on Tier 2+
    if (tier >= 2) {
      const acStep = Math.max(4, winStart - 10);
      const blink = sarprasWarning && Math.floor(this.animTime * 4) % 2 === 0;
      for (let i = 0; i < 7; i += 1) {
        const s = acStep + i;
        this.px(ORIGIN_X - 2 * s - 2, ORIGIN_Y + s - 43, 2, 6, '#f1f5f9');
        this.px(ORIGIN_X - 2 * s - 2, ORIGIN_Y + s - 38, 2, 1, '#475569');
        if (i === 1) {
          this.px(ORIGIN_X - 2 * s - 2, ORIGIN_Y + s - 41, 2, 1, blink ? '#ef4444' : '#22c55e');
        }
      }
    }

    // Right Wall: Whiteboard / Company Logo Plaque + Ticking Wall Clock
    this.drawWallPlaque(6, 14, theme, accent, state.companyLevel);
    this.drawWallClock(Math.min(span - 8, 24), state.inGameDays);

    // Tier 6: Elevator shaft doors on right wall!
    if (tier >= 6) {
      const elStep = span - 14;
      for (let i = 0; i < 10; i += 1) {
        const s = elStep + i;
        this.px(ORIGIN_X + 2 * s, ORIGIN_Y + s - 30, 2, 29, i === 4 || i === 5 ? '#334155' : '#94a3b8');
      }
      this.px(ORIGIN_X + 2 * (elStep + 4), ORIGIN_Y + elStep - 31, 4, 3, '#22c55e');
    }
  }

  private drawWindow(startStep: number, widthSteps: number, hour: number, isNight: boolean): void {
    const winH = 20;
    const isSunset = hour >= 16.5 && hour < 19;
    const skyTop = isNight ? '#0f172a' : isSunset ? '#c26d4a' : '#5fa8e8';
    const skyBot = isNight ? '#1e293b' : isSunset ? '#f5b076' : '#bae6fd';

    for (let i = 0; i < widthSteps; i += 1) {
      const s = startStep + i;
      const wx = ORIGIN_X - 2 * s - 2;
      const topY = ORIGIN_Y + s - 38;
      this.px(wx, topY - 2, 2, winH + 4, '#3f4252');
      for (let py = 0; py < winH; py += 1) {
        let col = py < 10 ? skyTop : skyBot;
        if (isNight && py < 8 && (i * 7 + py) % 13 === 0) {
          col = '#f8fafc'; // twinkling stars
        }
        const bH = ((i * 5 + 3) % 6) + 3;
        if (py >= winH - bH) {
          col = isNight ? '#111827' : '#64748b';
          if (py === winH - bH + 2 && i % 2 === 0) col = '#fde047';
        }
        this.px(wx, topY + py, 2, 1, col);
      }
      if (i === Math.floor(widthSteps / 2)) this.px(wx, topY, 2, winH, '#475569');
    }
  }

  private drawWallPlaque(startStep: number, widthSteps: number, theme: string, accent: string, level: number): void {
    const h = 15;
    for (let i = 0; i < widthSteps; i += 1) {
      const s = startStep + i;
      const wx = ORIGIN_X + 2 * s;
      const topY = ORIGIN_Y + s - 37;
      this.px(wx, topY - 1, 2, h + 2, '#272a36');
      this.px(wx, topY, 2, h, theme);
      this.px(wx, topY + 1, 2, 2, accent);
      if (i >= 2 && i <= widthSteps - 3 && i % 2 === 0) {
        this.px(wx, topY + 6, 2, 2, '#f8fafc');
      }
      const stars = Math.min(5, Math.ceil(level / 2));
      if (i >= 2 && i < 2 + stars * 2 && (i - 2) % 2 === 0) {
        this.px(wx, topY + 10, 2, 2, '#fde047');
      }
    }
  }

  private drawWallClock(step: number, inGameDays: number): void {
    const cx = ORIGIN_X + 2 * step + 4;
    const cy = ORIGIN_Y + step - 30;
    this.px(cx - 4, cy - 4, 8, 8, '#334155');
    this.px(cx - 3, cy - 3, 6, 6, '#f8fafc');
    const phase = Math.floor(inGameDays * 4) % 4;
    this.px(cx, cy - 2, 1, 2, '#1e293b');
    if (phase === 0) this.px(cx, cy, 2, 1, '#dc2626');
    else if (phase === 1) this.px(cx, cy, 1, 2, '#dc2626');
    else if (phase === 2) this.px(cx - 2, cy, 2, 1, '#dc2626');
    else this.px(cx, cy - 2, 1, 2, '#dc2626');
  }

  private drawLightingAndLamps(gSize: number, tier: number, isNight: boolean, isDeficit: boolean): void {
    // Hanging ceiling lamp fixtures
    const lampCount = tier >= 4 ? 2 : 1;
    const flickerOff = isDeficit && Math.floor(this.animTime * 3) % 3 === 0;

    if (isNight) {
      this.pctx.fillStyle = 'rgba(10, 16, 36, 0.34)';
      this.pctx.fillRect(0, 0, VW, VH);
    } else if (isDeficit) {
      this.pctx.fillStyle = 'rgba(12, 14, 22, 0.18)';
      this.pctx.fillRect(0, 0, VW, VH);
    }

    for (let i = 0; i < lampCount; i += 1) {
      const lx = ORIGIN_X + (lampCount === 1 ? 0 : i === 0 ? -36 : 36);
      const ly = ORIGIN_Y - 12 + i * 8;
      this.px(lx, ly - 18, 1, 16, '#475569');
      this.px(lx - 3, ly - 2, 7, 3, '#334155');
      const lit = !flickerOff && (isNight || !isDeficit);
      this.px(lx - 2, ly + 1, 5, 2, lit ? '#fef08a' : '#64748b');
      if (lit && isNight) {
        this.drawIsoDiamond(lx, ly + 22, Math.min(28, gSize * 3), Math.min(18, gSize * 2), 'rgba(254, 240, 138, 0.12)');
      }
    }
  }

  private drawMoneyStacks(baseX: number, baseY: number, wealthTier: number): void {
    if (wealthTier <= 0) return;
    if (wealthTier >= 4) {
      this.drawIsoBox(baseX, baseY + 6, 11, 9, 3, '#a67443', '#7d542d', '#613f20');
    }
    const slots: ReadonlyArray<{ dx: number; dy: number; req: number; gold?: boolean }> = [
      { dx: 0, dy: 6, req: 1 },
      { dx: -8, dy: 10, req: 2 },
      { dx: 8, dy: 10, req: 2 },
      { dx: 0, dy: 14, req: 3 },
      { dx: -13, dy: 14, req: 5 },
      { dx: 13, dy: 14, req: 5 },
      { dx: 0, dy: 1, req: 7 },
      { dx: 0, dy: -3, req: 10, gold: true },
    ];
    for (const s of slots) {
      if (wealthTier < s.req) continue;
      const h = Math.min(7, 2 + (wealthTier - s.req));
      if (s.gold) {
        this.drawIsoBox(baseX + s.dx, baseY + s.dy - h, 4, 3, h, '#fde047', '#eab308', '#ca8a04');
      } else {
        this.drawIsoBox(baseX + s.dx, baseY + s.dy - h, 4, 3, h, '#4ade80', '#22c55e', '#15803d');
        this.px(baseX + s.dx - 1, baseY + s.dy - h + 2, 3, 1, '#f8fafc');
      }
    }
  }

  private drawPixelParticles(): void {
    for (const part of this.particles) {
      const x = Math.round(part.x);
      const y = Math.round(part.y);
      if (part.kind === 'bill') {
        this.px(x - 3, y - 2, 6, 4, '#15803d');
        this.px(x - 2, y - 1, 4, 2, '#4ade80');
      } else {
        this.px(x - 1, y - 1, 3, 3, '#eab308');
        this.px(x, y - 1, 1, 1, '#fef08a');
      }
    }
  }

  private renderFloatingTextOverlay(
    ctx: CanvasRenderingContext2D,
    offsetX: number,
    offsetY: number,
    scale: number,
  ): void {
    if (this.floatingTexts.length === 0) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const item of this.floatingTexts) {
      const t = item.age / item.maxAge;
      const alpha = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
      const sx = Math.round(offsetX + item.x * scale);
      const sy = Math.round(offsetY + item.y * scale);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${item.isCrit ? 15 : 13}px system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#111318';
      ctx.strokeText(item.text, sx, sy);
      ctx.fillStyle = item.isCrit ? '#fde047' : '#86efac';
      ctx.fillText(item.text, sx, sy);
      ctx.restore();
    }
  }

  private renderSpriteOverflowBadge(ctx: CanvasRenderingContext2D, state: GameState): void {
    const staffCount = getTotalStaffCount(state);
    if (staffCount <= MAX_EMPLOYEE_SPRITES) return;
    const text = `+${staffCount - MAX_EMPLOYEE_SPRITES} lainnya`;
    ctx.save();
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    const w = ctx.measureText(text).width + 14;
    const x = 12;
    const y = this.view.cssHeight - 30;
    ctx.fillStyle = 'rgba(18, 20, 26, 0.85)';
    ctx.fillRect(x, y, Math.round(w), 20);
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 7, y + 10);
    ctx.restore();
  }

  // --- Low-level pixel primitives ---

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
      if (xR > xL) p.fillRect(xL, ty + row, xR - xL, 1);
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
      this.pctx.fillRect(tx - 2 * ay + 2 * i + 1, ty + ay + i + 1, i === ax - 1 ? 1 : 2, height);
    }
    this.pctx.fillStyle = rightColor;
    for (let j = 0; j < ay; j += 1) {
      const isSeam = j === ay - 1;
      this.pctx.fillRect(
        isSeam ? tx + 2 * ax - 2 * j - 2 : tx + 2 * ax - 2 * j - 3,
        ty + ax + j + 1,
        isSeam ? 1 : 2,
        height,
      );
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
}

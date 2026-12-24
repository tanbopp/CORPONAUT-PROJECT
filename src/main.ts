import './style.css';
import {
  AUTO_SAVE_INTERVAL_SEC,
  DIVISION_MAP,
  GENERATOR_MAP,
  HR_FACILITIES,
  LOGIC_DT,
  MIN_OFFLINE_MODAL_SECONDS,
  type CategoryId,
  type DivisionId,
  type GeneratorId,
  type HrFacilityId,
} from './data';
import {
  applyOfflineEarnings,
  buyGenerator,
  buyUpgrade,
  calculateOfflineEarnings,
  formatRupiah,
  getNetCpsClamped,
  getTotalCps,
  hireDivisionStaff,
  performWorkClick,
  stepEconomy,
  unlockRndProduct,
  updateUnlocksAndProgress,
  upgradeDivision,
  type ProgressUpdate,
} from './economy';
import {
  paySeasonalThr,
  performQuickHire,
  postponeActiveHrEvent,
  raiseGeneratorSalary,
  resolveHrEventChoice,
  resumeActiveHrEvent,
  trainGenerator,
  unlockHrFacility,
} from './hr';
import { OfficeRenderer } from './render';
import { clearSave, loadGameWithMeta, saveGame } from './save';
import {
  createInitialState,
  startNewCompany,
  type BuyMode,
  type GameState,
  type TabId,
} from './state';
import { GameUI } from './ui';

class CorponautApp {
  private state: GameState = createInitialState();
  private readonly ui: GameUI;
  private readonly renderer: OfficeRenderer;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private logicAccumulator = 0;
  private autoSaveAccumulator = 0;
  private paused = false;
  private hiddenAtMs: number | null = null;
  private isSaving = false;

  // Camera pointer gesture tracking (drag pan, 2-finger pinch zoom, double-tap reset)
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number } | null = null;
  private didDrag = false;
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private lastTapMs = 0;

  constructor(root: HTMLElement) {
    this.ui = new GameUI(root, {
      onSelectStartCompany: (catId, name) => this.handleStartCompany(catId, name),
      onWorkClick: (source, clientX, clientY) => this.handleWorkClick(source, clientX, clientY),
      onZoomStep: (delta) => this.renderer.zoomByStep(delta),
      onZoomReset: () => this.renderer.resetCamera(),
      onBuyGenerator: (genId) => this.handleBuyGenerator(genId),
      onChangeBuyMode: (mode) => this.handleChangeBuyMode(mode),
      onBuyUpgrade: (upgId) => this.handleBuyUpgrade(upgId),
      onUpgradeDivision: (divId) => this.handleUpgradeDivision(divId),
      onHireDivisionStaff: (divId) => this.handleHireDivisionStaff(divId),
      onUnlockRndProduct: (prodId) => this.handleUnlockRndProduct(prodId),
      onSwitchTab: (tab) => this.handleSwitchTab(tab),
      onQuickHire: (genId) => this.handleQuickHire(genId),
      onTrainGenerator: (genId) => this.handleTrainGenerator(genId),
      onRaiseSalary: (genId) => this.handleRaiseSalary(genId),
      onUnlockHrFacility: (facId) => this.handleUnlockHrFacility(facId),
      onPayThr: () => this.handlePayThr(),
      onResolveHrEvent: (choiceId) => this.handleResolveHrEvent(choiceId),
      onPostponeHrEvent: () => this.handlePostponeHrEvent(),
      onResumeHrEvent: () => this.handleResumeHrEvent(),
      onRenameCompany: (newName) => this.handleRenameCompany(newName),
      onManualSave: () => {
        void this.persistSave(true);
      },
      onToggleParticles: () => this.handleToggleParticles(),
      onConfirmReset: () => {
        void this.handleResetGame();
      },
    });

    this.renderer = new OfficeRenderer(this.ui.canvas);
    this.bindCameraControls();
    this.bindLifecycleEvents();
  }

  public async boot(): Promise<void> {
    const loaded = await loadGameWithMeta();
    if (loaded && loaded.state.started && loaded.state.categoryId) {
      this.state = loaded.state;
      updateUnlocksAndProgress(this.state);
      this.ui.showGameScreen(this.state);
      this.renderer.resize();
      this.ui.setLastSavedTimestamp(new Date(this.state.lastSavedAt));

      if (loaded.migratedFromVersion !== null) {
        this.ui.showToast(`Save v${loaded.migratedFromVersion} dimigrasi ke v4 dengan kompensasi seimbang.`);
        void this.persistSave(false);
      }

      const elapsedSec = Math.max(0, (Date.now() - this.state.lastSavedAt) / 1000);
      this.processOfflineReturn(elapsedSec);
    } else {
      this.state = createInitialState();
      this.ui.showStartScreen();
    }

    this.startLoop();
  }

  private bindCameraControls(): void {
    const canvas = this.ui.canvas;

    // Mouse wheel zoom toward cursor
    canvas.addEventListener(
      'wheel',
      (ev: WheelEvent) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.12 : 0.89;
        const nextZoom = this.renderer.getCameraState().zoom * factor;
        this.renderer.zoomAtClientPoint(nextZoom, ev.clientX, ev.clientY);
      },
      { passive: false },
    );

    // Double-click desktop reset camera
    canvas.addEventListener('dblclick', () => {
      this.renderer.resetCamera();
    });

    canvas.addEventListener('pointerdown', (ev: PointerEvent) => {
      canvas.setPointerCapture(ev.pointerId);
      this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (this.activePointers.size === 1) {
        this.dragStart = { x: ev.clientX, y: ev.clientY };
        this.didDrag = false;
      } else if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        const a = pts[0]!;
        const b = pts[1]!;
        this.pinchStartDist = Math.hypot(b.x - a.x, b.y - a.y);
        this.pinchStartZoom = this.renderer.getCameraState().zoom;
        this.didDrag = true;
      }
    });

    canvas.addEventListener('pointermove', (ev: PointerEvent) => {
      const prev = this.activePointers.get(ev.pointerId);
      if (!prev) return;
      const dx = ev.clientX - prev.x;
      const dy = ev.clientY - prev.y;
      this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        const a = pts[0]!;
        const b = pts[1]!;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (this.pinchStartDist > 10) {
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2;
          this.renderer.zoomAtClientPoint(this.pinchStartZoom * (dist / this.pinchStartDist), midX, midY);
        }
        return;
      }

      if (this.activePointers.size === 1 && this.dragStart) {
        const totalMove = Math.hypot(ev.clientX - this.dragStart.x, ev.clientY - this.dragStart.y);
        if (totalMove > 6) {
          this.didDrag = true;
          this.renderer.panBy(dx, dy);
        }
      }
    });

    const onPointerEnd = (ev: PointerEvent): void => {
      if (!this.activePointers.has(ev.pointerId)) return;
      this.activePointers.delete(ev.pointerId);

      if (this.activePointers.size === 0 && !this.didDrag) {
        const now = performance.now();
        if (ev.pointerType === 'touch' && now - this.lastTapMs < 280) {
          this.renderer.resetCamera();
          this.lastTapMs = 0;
        } else {
          this.lastTapMs = now;
          this.handleWorkClick('canvas', ev.clientX, ev.clientY);
        }
      }

      if (this.activePointers.size === 0) {
        this.dragStart = null;
        this.didDrag = false;
      }
    };

    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
  }

  private processOfflineReturn(elapsedSec: number): void {
    if (!this.state.started || elapsedSec < MIN_OFFLINE_MODAL_SECONDS) return;
    const netCps = getNetCpsClamped(this.state);
    if (netCps.lte(0)) return;
    const report = calculateOfflineEarnings(this.state, elapsedSec);
    if (report.earned.lte(0)) return;

    const progress = applyOfflineEarnings(this.state, report);
    this.notifyProgress(progress);
    this.ui.refreshAll(this.state);
    this.ui.showOfflineModal(report, this.state);
    void this.persistSave(false);
  }

  private handleStartCompany(categoryId: CategoryId, customName: string): void {
    this.state = startNewCompany(categoryId, customName);
    updateUnlocksAndProgress(this.state);
    this.ui.showGameScreen(this.state);
    this.renderer.resize();
    this.renderer.resetCamera();
    this.ui.showToast(`Perusahaan ${this.state.companyName} berdiri.`);
    void this.persistSave(false);
  }

  private handleWorkClick(source: 'button' | 'canvas', clientX?: number, clientY?: number): void {
    if (!this.state.started) return;

    let spawnVx: number | undefined;
    let spawnVy: number | undefined;
    if (source === 'canvas' && clientX !== undefined && clientY !== undefined) {
      const hit = this.renderer.hitTestBossDesk(clientX, clientY);
      if (!hit.hit) return;
      spawnVx = hit.vx;
      spawnVy = hit.vy;
    }

    const result = performWorkClick(this.state);
    const progress = updateUnlocksAndProgress(this.state);

    this.renderer.spawnWorkFeedback(
      formatRupiah(result.earned),
      result.isCrit,
      this.state.enableParticles,
      spawnVx,
      spawnVy,
    );

    this.notifyProgress(progress);
    this.ui.refreshAll(this.state);
  }

  private handleBuyGenerator(genId: GeneratorId): void {
    if (!this.state.started) return;
    const res = buyGenerator(this.state, genId, this.state.buyMode);
    if (!res.success) return;
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.refreshAll(this.state);
  }

  private handleChangeBuyMode(mode: BuyMode): void {
    if (this.state.buyMode === mode) return;
    this.state.buyMode = mode;
    this.ui.refreshAll(this.state);
  }

  private handleBuyUpgrade(upgradeId: string): void {
    if (!this.state.started) return;
    if (!buyUpgrade(this.state, upgradeId)) return;
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast('Peningkatan aktif.');
    this.ui.forceRebuildPanel(this.state);
    void this.persistSave(false);
  }

  private handleUpgradeDivision(divId: DivisionId): void {
    if (!this.state.started) return;
    if (!upgradeDivision(this.state, divId)) return;
    const def = DIVISION_MAP[divId];
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast(`${def.singkatan} naik ke Lv. ${this.state.divisions[divId].level}.`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleHireDivisionStaff(divId: DivisionId): void {
    if (!this.state.started) return;
    if (!hireDivisionStaff(this.state, divId)) return;
    const def = DIVISION_MAP[divId];
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast(`+1 staf ditambahkan ke ${def.singkatan}.`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleUnlockRndProduct(productId: string): void {
    if (!this.state.started) return;
    const prod = unlockRndProduct(this.state, productId);
    if (!prod) return;
    this.ui.showToast(`Produk baru terbuka: ${prod.nama}.`);
    this.ui.forceRebuildPanel(this.state);
    void this.persistSave(false);
  }

  private handleSwitchTab(tab: TabId): void {
    if (this.state.activeTab === tab) return;
    this.state.activeTab = tab;
    this.ui.refreshAll(this.state);
  }

  private handleQuickHire(genId: GeneratorId): void {
    if (!performQuickHire(this.state, genId)) return;
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast(`Rekrut cepat: +3 ${GENERATOR_MAP[genId].nama}.`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleTrainGenerator(genId: GeneratorId): void {
    if (!trainGenerator(this.state, genId)) return;
    const lv = this.state.hrByGenerator[genId].trainingLevel;
    this.ui.showToast(`Pelatihan ${GENERATOR_MAP[genId].nama} Lv. ${lv}.`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleRaiseSalary(genId: GeneratorId): void {
    if (!raiseGeneratorSalary(this.state, genId)) return;
    this.ui.showToast(`Gaji ${GENERATOR_MAP[genId].nama} dinaikkan.`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleUnlockHrFacility(facId: HrFacilityId): void {
    if (!unlockHrFacility(this.state, facId)) return;
    const def = HR_FACILITIES.find((f) => f.id === facId);
    this.ui.showToast(`Fasilitas ${def?.nama ?? facId} aktif.`);
    this.ui.forceRebuildPanel(this.state);
    void this.persistSave(false);
  }

  private handlePayThr(): void {
    if (!paySeasonalThr(this.state)) return;
    this.ui.showToast('THR musiman dibagikan.');
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleResolveHrEvent(choiceId: string): void {
    const res = resolveHrEventChoice(this.state, choiceId, getTotalCps(this.state));
    this.ui.showToast(res.message);
    if (res.success) {
      const progress = updateUnlocksAndProgress(this.state);
      this.notifyProgress(progress);
      this.ui.forceRebuildPanel(this.state);
      void this.persistSave(false);
    }
  }

  private handlePostponeHrEvent(): void {
    postponeActiveHrEvent(this.state);
    this.ui.showToast('Event SDM ditunda.');
    this.ui.refreshAll(this.state);
  }

  private handleResumeHrEvent(): void {
    resumeActiveHrEvent(this.state);
    this.ui.showHrEventModal(this.state);
  }

  private handleRenameCompany(newName: string): void {
    const trimmed = newName.trim().slice(0, 32);
    if (trimmed.length === 0) {
      this.ui.showToast('Nama perusahaan tidak boleh kosong.');
      return;
    }
    this.state.companyName = trimmed;
    this.ui.forceRebuildPanel(this.state);
    this.ui.showToast(`Nama diubah ke ${trimmed}.`);
    void this.persistSave(false);
  }

  private handleToggleParticles(): void {
    this.state.enableParticles = !this.state.enableParticles;
    this.ui.forceRebuildPanel(this.state);
    void this.persistSave(false);
  }

  private async handleResetGame(): Promise<void> {
    await clearSave();
    this.state = createInitialState();
    this.logicAccumulator = 0;
    this.autoSaveAccumulator = 0;
    this.renderer.resetCamera();
    this.ui.showStartScreen();
    this.ui.showToast('Data dihapus.');
  }

  private notifyProgress(progress: ProgressUpdate): void {
    if (progress.leveledUp) {
      this.renderer.triggerCelebration();
      this.ui.showToast(`Level perusahaan naik ke Lv. ${progress.newLevel}.`);
    }
    if (progress.unlockedNewGenerator) {
      this.ui.showToast(`Jabatan baru terbuka: ${progress.unlockedNewGenerator.nama}.`);
    }
    for (const div of progress.unlockedNewDivisions) {
      this.ui.showToast(`Divisi baru terbuka: ${div.singkatan}.`);
    }
    if (progress.adminProjectReward && progress.adminProjectReward.gt(0)) {
      this.ui.showToast(`Proyek disetujui: +${formatRupiah(progress.adminProjectReward)}.`);
    }
    if (progress.legalFinePaidAmount && progress.legalFinePaidAmount.gt(0)) {
      this.ui.showToast(`Denda audit: -${formatRupiah(progress.legalFinePaidAmount)}.`);
    } else if (progress.legalAuditPassed) {
      this.ui.showToast('Audit kepatuhan lolos tanpa denda.');
    }
    if (progress.unexpectedCostPaid) {
      this.ui.showToast(`${progress.unexpectedCostPaid.label}: -${formatRupiah(progress.unexpectedCostPaid.amount)}.`);
    }
    for (const ach of progress.newAchievements) {
      this.ui.showToast(`Pencapaian terbuka: ${ach.nama}.`);
    }
    for (const r of progress.hrResigned) {
      this.ui.showToast(`1 ${r.generatorName} resign karena moral rendah.`);
    }
    for (const s of progress.hrStarsSpawned) {
      this.ui.showToast(`Karyawan bintang (5x) muncul di ${s.generatorName}.`);
    }
    if (progress.hrEventTriggered) {
      this.ui.showToast(`Event SDM: ${progress.hrEventTriggered.judul}.`);
    }
  }

  private async persistSave(showFeedback: boolean): Promise<void> {
    if (!this.state.started || this.isSaving) return;
    this.isSaving = true;
    try {
      const ok = await saveGame(this.state);
      if (ok) {
        this.ui.setLastSavedTimestamp(new Date(this.state.lastSavedAt));
        if (showFeedback) this.ui.showToast('Permainan tersimpan.');
      }
    } finally {
      this.isSaving = false;
    }
  }

  private bindLifecycleEvents(): void {
    const onResize = (): void => {
      this.renderer.resize();
      this.renderer.render(this.state);
    };
    window.addEventListener('resize', onResize);

    if (typeof ResizeObserver !== 'undefined' && this.ui.canvas.parentElement) {
      const ro = new ResizeObserver(() => this.renderer.resize());
      ro.observe(this.ui.canvas.parentElement);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pauseLoop();
        this.hiddenAtMs = Date.now();
        void this.persistSave(false);
      } else {
        const awaySec = this.hiddenAtMs !== null ? Math.max(0, (Date.now() - this.hiddenAtMs) / 1000) : 0;
        this.hiddenAtMs = null;
        this.processOfflineReturn(awaySec);
        this.resumeLoop();
      }
    });

    window.addEventListener('pagehide', () => {
      if (this.state.started) void saveGame(this.state);
    });
  }

  private startLoop(): void {
    if (this.rafId !== null || document.hidden) return;
    this.paused = false;
    this.lastFrameMs = performance.now();
    this.rafId = window.requestAnimationFrame(this.frame);
  }

  private pauseLoop(): void {
    this.paused = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private resumeLoop(): void {
    if (!this.paused || document.hidden) return;
    this.logicAccumulator = 0;
    this.startLoop();
  }

  private readonly frame = (nowMs: number): void => {
    if (this.paused) return;

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.25) : 0;

    if (this.state.started) {
      this.logicAccumulator += dt;
      let stepped = false;
      let stepsThisFrame = 0;

      while (this.logicAccumulator >= LOGIC_DT && stepsThisFrame < 5) {
        this.logicAccumulator -= LOGIC_DT;
        stepsThisFrame += 1;
        stepped = true;

        const progress = stepEconomy(this.state, LOGIC_DT);
        this.notifyProgress(progress);

        this.autoSaveAccumulator += LOGIC_DT;
        if (this.autoSaveAccumulator >= AUTO_SAVE_INTERVAL_SEC) {
          this.autoSaveAccumulator = 0;
          void this.persistSave(false);
        }
      }

      if (stepped) {
        this.ui.refreshAll(this.state);
      }
    }

    this.renderer.updateVisuals(dt, this.state);
    this.renderer.render(this.state);

    this.rafId = window.requestAnimationFrame(this.frame);
  };
}

const appRoot = document.getElementById('app');
if (appRoot) {
  const app = new CorponautApp(appRoot);
  void app.boot();
}

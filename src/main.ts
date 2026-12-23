import './style.css';
import {
  AUTO_SAVE_INTERVAL_SEC,
  DIVISION_MAP,
  LOGIC_DT,
  MIN_OFFLINE_MODAL_SECONDS,
  type CategoryId,
  type DivisionId,
  type GeneratorId,
} from './data';
import {
  applyOfflineEarnings,
  buyGenerator,
  buyUpgrade,
  calculateOfflineEarnings,
  formatRupiah,
  getNetCpsClamped,
  hireDivisionStaff,
  performWorkClick,
  stepEconomy,
  unlockRndProduct,
  updateUnlocksAndProgress,
  upgradeDivision,
  type ProgressUpdate,
} from './economy';
import { OfficeRenderer } from './render';
import { clearSave, loadGameWithMeta, saveGame } from './save';
import {
  createInitialState,
  startNewCompany,
  type BuyMode,
  type CompanySubTab,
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

  constructor(root: HTMLElement) {
    this.ui = new GameUI(root, {
      onSelectStartCompany: (catId, name) => this.handleStartCompany(catId, name),
      onWorkClick: (source, clientX, clientY) => this.handleWorkClick(source, clientX, clientY),
      onBuyGenerator: (genId) => this.handleBuyGenerator(genId),
      onChangeBuyMode: (mode) => this.handleChangeBuyMode(mode),
      onBuyUpgrade: (upgId) => this.handleBuyUpgrade(upgId),
      onSelectDivision: (divId) => this.handleSelectDivision(divId),
      onUpgradeDivision: (divId) => this.handleUpgradeDivision(divId),
      onHireDivisionStaff: (divId) => this.handleHireDivisionStaff(divId),
      onUnlockRndProduct: (prodId) => this.handleUnlockRndProduct(prodId),
      onSwitchTab: (tab) => this.handleSwitchTab(tab),
      onSwitchCompanySubTab: (sub) => this.handleSwitchCompanySubTab(sub),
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

      if (loaded.migratedFromV1) {
        this.ui.showToast('✨ Save lama berhasil dimigrasi ke versi 2 (10 Divisi)!');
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

  private processOfflineReturn(elapsedSec: number): void {
    if (!this.state.started || elapsedSec < MIN_OFFLINE_MODAL_SECONDS) {
      return;
    }
    const netCps = getNetCpsClamped(this.state);
    if (netCps.lte(0)) {
      return;
    }
    const report = calculateOfflineEarnings(this.state, elapsedSec);
    if (report.earned.lte(0)) {
      return;
    }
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
    this.ui.showToast(`Selamat datang di ${this.state.companyName}!`);
    void this.persistSave(false);
  }

  private handleWorkClick(source: 'button' | 'canvas', clientX?: number, clientY?: number): void {
    if (!this.state.started) {
      return;
    }

    let spawnVx: number | undefined;
    let spawnVy: number | undefined;

    if (source === 'canvas' && clientX !== undefined && clientY !== undefined) {
      const hit = this.renderer.hitTestBossDesk(clientX, clientY);
      if (!hit.hit) {
        return;
      }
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
    const ok = buyUpgrade(this.state, upgradeId);
    if (!ok) return;

    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast('⚡ Peningkatan perusahaan aktif!');
    this.ui.forceRebuildPanel(this.state);
    void this.persistSave(false);
  }

  private handleSelectDivision(divId: DivisionId): void {
    if (this.state.selectedDivisionId === divId) return;
    this.state.selectedDivisionId = divId;
    this.ui.refreshAll(this.state);
  }

  private handleUpgradeDivision(divId: DivisionId): void {
    if (!this.state.started) return;
    const ok = upgradeDivision(this.state, divId);
    if (!ok) return;

    const def = DIVISION_MAP[divId];
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast(`${def.ikon} ${def.singkatan} naik ke Lv. ${this.state.divisions[divId].level}!`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleHireDivisionStaff(divId: DivisionId): void {
    if (!this.state.started) return;
    const ok = hireDivisionStaff(this.state, divId);
    if (!ok) return;

    const def = DIVISION_MAP[divId];
    const progress = updateUnlocksAndProgress(this.state);
    this.notifyProgress(progress);
    this.ui.showToast(`👤 +1 Staf direkrut ke ${def.singkatan}!`);
    this.ui.refreshAll(this.state);
    void this.persistSave(false);
  }

  private handleUnlockRndProduct(productId: string): void {
    if (!this.state.started) return;
    const prod = unlockRndProduct(this.state, productId);
    if (!prod) return;

    this.ui.showToast(`🔬 Produk baru dibuka: ${prod.nama}!`);
    this.ui.forceRebuildPanel(this.state);
    void this.persistSave(false);
  }

  private handleSwitchTab(tab: TabId): void {
    if (this.state.activeTab === tab) return;
    this.state.activeTab = tab;
    this.ui.refreshAll(this.state);
  }

  private handleSwitchCompanySubTab(sub: CompanySubTab): void {
    if (this.state.companySubTab === sub) return;
    this.state.companySubTab = sub;
    this.ui.refreshAll(this.state);
  }

  private handleRenameCompany(newName: string): void {
    const trimmed = newName.trim().slice(0, 32);
    if (trimmed.length === 0) {
      this.ui.showToast('Nama perusahaan tidak boleh kosong.');
      return;
    }
    this.state.companyName = trimmed;
    this.ui.refreshAll(this.state);
    this.ui.showToast(`Nama diubah menjadi ${trimmed}`);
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
    this.ui.showStartScreen();
    this.ui.showToast('Simpanan dihapus. Pilih kategori bisnis baru!');
  }

  private notifyProgress(progress: ProgressUpdate): void {
    if (progress.leveledUp) {
      this.ui.showToast(`⭐ Level Perusahaan naik ke Lv. ${progress.newLevel}!`);
    }
    if (progress.unlockedNewGenerator) {
      this.ui.showToast(`👥 Jabatan baru terbuka: ${progress.unlockedNewGenerator.nama}!`);
    }
    for (const div of progress.unlockedNewDivisions) {
      this.ui.showToast(`🏛️ Divisi baru terbuka: ${div.nama}!`);
    }
    if (progress.adminProjectReward && progress.adminProjectReward.gt(0)) {
      this.ui.showToast(`📑 Proyek disetujui! +${formatRupiah(progress.adminProjectReward)} & +★`);
    }
    if (progress.legalFinePaidAmount && progress.legalFinePaidAmount.gt(0)) {
      this.ui.showToast(`⚖️ Denda audit kepatuhan: -${formatRupiah(progress.legalFinePaidAmount)} (tingkatkan Legal!)`);
    } else if (progress.legalAuditPassed) {
      this.ui.showToast('⚖️ Audit kepatuhan lolos tanpa denda!');
    }
    for (const ach of progress.newAchievements) {
      this.ui.showToast(`🏆 Pencapaian: ${ach.nama} (+Reputasi!)`);
    }
    if (
      this.state.activeTab === 'perusahaan' &&
      this.state.companySubTab === 'pencapaian' &&
      progress.newAchievements.length > 0
    ) {
      this.ui.forceRebuildPanel(this.state);
    }
  }

  private async persistSave(showFeedback: boolean): Promise<void> {
    if (!this.state.started || this.isSaving) {
      return;
    }
    this.isSaving = true;
    try {
      const ok = await saveGame(this.state);
      if (ok) {
        this.ui.setLastSavedTimestamp(new Date(this.state.lastSavedAt));
        if (showFeedback) {
          this.ui.showToast('💾 Permainan berhasil disimpan!');
        }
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
      const ro = new ResizeObserver(() => {
        this.renderer.resize();
      });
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
      if (this.state.started) {
        void saveGame(this.state);
      }
    });
  }

  private startLoop(): void {
    if (this.rafId !== null || document.hidden) {
      return;
    }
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
    if (!this.paused || document.hidden) {
      return;
    }
    this.logicAccumulator = 0;
    this.startLoop();
  }

  private readonly frame = (nowMs: number): void => {
    if (this.paused) {
      return;
    }

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.25) : 0;

    // 1. Fixed 10 Hz logic updates (separated from render FPS!)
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

    // 2. Smooth 60fps visual animations & Canvas 2D render (including walking employees!)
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

import Decimal from 'break_infinity.js';
import {
  ACHIEVEMENTS,
  BUSINESS_CATEGORIES,
  DIVISIONS,
  GENERATORS,
  GENERATOR_MAP,
  HR_FACILITIES,
  LEGAL_AUDIT_INTERVAL_DAYS,
  OFFICE_TIERS,
  RND_PRODUCTS,
  UPGRADES,
  type CategoryId,
  type DivisionId,
  type GeneratorId,
  type HrFacilityId,
} from './data';
import {
  canAfford,
  formatCps,
  formatDurationId,
  formatInGameDate,
  formatNumberId,
  formatOpexPerDay,
  formatRupiah,
  getAchievementProgress,
  getBaseClickValue,
  getCategory,
  getDivisionEffectiveOpexPerDay,
  getDivisionMetrics,
  getDivisionStaffCost,
  getDivisionUpgradeCost,
  getGeneratorCost,
  getGeneratorProfitSummary,
  getIncomeStatement,
  getLevelProgressRatio,
  getMarketDemandLabel,
  getMarketDemandMultiplier,
  getNextLevelThreshold,
  getNextLockedGenerator,
  getOfficeTierDef,
  getTotalDailyOpex,
  getUpgradeCost,
  isUpgradeUnlocked,
  type OfflineEarningsReport,
} from './economy';
import {
  canPayThr,
  getActiveHrEventDef,
  getAverageCompanyMoral,
  getGeneratorHrMetrics,
  getHrEventChoiceCost,
  getQuickHireCost,
  getQuickHireQty,
  getSalaryRaiseCost,
  getThrCost,
  getThrDaysRemaining,
  getTotalGeneratorSalariesPerDay,
  getTotalStarEmployees,
  getTrainingCost,
} from './hr';
import { renderIcon, type IconName } from './icons';
import type { BuyMode, GameState, TabId } from './state';

export interface UiHandlers {
  onSelectStartCompany: (categoryId: CategoryId, customName: string) => void;
  onWorkClick: (source: 'button' | 'canvas', clientX?: number, clientY?: number) => void;
  onZoomStep: (delta: number) => void;
  onZoomReset: () => void;
  onBuyGenerator: (genId: GeneratorId) => void;
  onChangeBuyMode: (mode: BuyMode) => void;
  onBuyUpgrade: (upgradeId: string) => void;
  onUpgradeDivision: (divId: DivisionId) => void;
  onHireDivisionStaff: (divId: DivisionId) => void;
  onUnlockRndProduct: (productId: string) => void;
  onSwitchTab: (tab: TabId) => void;
  onQuickHire: (genId: GeneratorId) => void;
  onTrainGenerator: (genId: GeneratorId) => void;
  onRaiseSalary: (genId: GeneratorId) => void;
  onUnlockHrFacility: (facId: HrFacilityId) => void;
  onPayThr: () => void;
  onResolveHrEvent: (choiceId: string) => void;
  onPostponeHrEvent: () => void;
  onResumeHrEvent: () => void;
  onRenameCompany: (newName: string) => void;
  onManualSave: () => void;
  onToggleParticles: () => void;
  onConfirmReset: () => void;
}

const NAV_ITEMS: ReadonlyArray<{ id: TabId; icon: IconName; label: string }> = [
  { id: 'kantor', icon: 'office', label: 'Kantor' },
  { id: 'karyawan', icon: 'people', label: 'Karyawan' },
  { id: 'divisi', icon: 'divisions', label: 'Divisi' },
  { id: 'lainnya', icon: 'more', label: 'Lainnya' },
];

export class GameUI {
  private readonly root: HTMLElement;
  private readonly handlers: UiHandlers;

  public readonly canvas: HTMLCanvasElement;

  private readonly startScreen: HTMLElement;
  private readonly gameShell: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly catButtons = new Map<CategoryId, HTMLButtonElement>();
  private selectedStartCategory: CategoryId = 'retail';

  // Top bar (desktop) + mobile money slot + single warning
  private readonly topMoneyEl: HTMLElement;
  private readonly topNetEl: HTMLElement;
  private readonly topLevelEl: HTMLElement;
  private readonly mobMoneyEl: HTMLElement;
  private readonly mobNetEl: HTMLElement;
  private readonly warningBar: HTMLElement;
  private readonly warningText: HTMLElement;
  private readonly btnWork: HTMLButtonElement;

  private readonly desktopNavBtns = new Map<TabId, HTMLButtonElement>();
  private readonly mobileNavBtns = new Map<TabId, HTMLButtonElement>();
  private readonly navDots = new Map<TabId, HTMLElement[]>();
  private readonly panelScroll: HTMLElement;

  // Expandable row state (plain lists — detail only shown when row tapped!)
  private expandedGenId: GeneratorId | null = null;
  private expandedDivId: DivisionId | null = null;
  private activeModalKind: 'none' | 'offline' | 'reset' | 'hr_event' | 'info' = 'none';
  private lastSavedDisplay = 'Belum disimpan';
  private renderedKey = '';

  // Live in-place numeric bindings to avoid scroll-reset or click-drop on 10Hz ticks
  private liveUpdaters: Array<(state: GameState) => void> = [];

  private readonly modalRoot: HTMLElement;
  private readonly toastStack: HTMLElement;

  constructor(root: HTMLElement, handlers: UiHandlers) {
    this.root = root;
    this.handlers = handlers;
    this.root.innerHTML = '';

    // 1. Start Screen (12 Categories, zero emojis!)
    this.startScreen = document.createElement('section');
    this.startScreen.className = 'start-screen';
    const { nameInput } = this.buildStartScreen(this.startScreen);
    this.nameInput = nameInput;

    // 2. Main Game Shell
    this.gameShell = document.createElement('div');
    this.gameShell.className = 'game-shell hidden';

    // Desktop Top Bar: ONLY Uang, Laba/dtk, Level
    const topBar = document.createElement('header');
    topBar.className = 'top-bar';
    topBar.innerHTML = `
      <div class="top-metrics">
        <span class="money-readout" data-ref="money">Rp 0</span>
        <span class="net-readout" data-ref="net">+Rp 0/dtk</span>
      </div>
      <span class="level-readout" data-ref="level">Lv. 1</span>
    `;
    this.topMoneyEl = topBar.querySelector('[data-ref="money"]') as HTMLElement;
    this.topNetEl = topBar.querySelector('[data-ref="net"]') as HTMLElement;
    this.topLevelEl = topBar.querySelector('[data-ref="level"]') as HTMLElement;

    // Single-line warning strip (at most 1 warning at a time!)
    this.warningBar = document.createElement('div');
    this.warningBar.className = 'single-warning hidden';
    this.warningBar.innerHTML = `${renderIcon('warning', 20)}<span data-ref="warnText"></span>`;
    this.warningText = this.warningBar.querySelector('[data-ref="warnText"]') as HTMLElement;

    // Main Split Workspace
    const workspace = document.createElement('main');
    workspace.className = 'workspace';

    // Left / Top Stage Pane (Office Canvas + Calm Zoom Controls + Primary KERJA Action)
    const stagePane = document.createElement('section');
    stagePane.className = 'stage-pane';

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'canvas-wrap';

    this.canvas = document.createElement('canvas');
    this.canvas.id = 'office-canvas';
    this.canvas.setAttribute('aria-label', 'Ruangan kantor CORPONAUT');

    const zoomControls = document.createElement('div');
    zoomControls.className = 'zoom-controls';
    const btnZoomIn = document.createElement('button');
    btnZoomIn.type = 'button';
    btnZoomIn.className = 'btn-icon';
    btnZoomIn.setAttribute('aria-label', 'Perbesar');
    btnZoomIn.innerHTML = renderIcon('plus', 20);
    btnZoomIn.addEventListener('click', () => this.handlers.onZoomStep(0.25));

    const btnZoomOut = document.createElement('button');
    btnZoomOut.type = 'button';
    btnZoomOut.className = 'btn-icon';
    btnZoomOut.setAttribute('aria-label', 'Perkecil');
    btnZoomOut.innerHTML = renderIcon('minus', 20);
    btnZoomOut.addEventListener('click', () => this.handlers.onZoomStep(-0.25));

    const btnZoomReset = document.createElement('button');
    btnZoomReset.type = 'button';
    btnZoomReset.className = 'btn-icon';
    btnZoomReset.setAttribute('aria-label', 'Reset kamera');
    btnZoomReset.innerHTML = renderIcon('resetView', 20);
    btnZoomReset.addEventListener('click', () => this.handlers.onZoomReset());

    zoomControls.append(btnZoomIn, btnZoomOut, btnZoomReset);
    canvasWrap.append(this.canvas, zoomControls);

    // Primary Action Bar (KERJA + mobile money readout)
    const actionBar = document.createElement('div');
    actionBar.className = 'stage-action-bar';

    const mobileMoney = document.createElement('div');
    mobileMoney.className = 'mobile-money-slot';
    mobileMoney.innerHTML = `
      <span class="money-readout" data-ref="mobMoney">Rp 0</span>
      <span class="net-readout" data-ref="mobNet">+Rp 0/dtk • Lv. 1</span>
    `;
    this.mobMoneyEl = mobileMoney.querySelector('[data-ref="mobMoney"]') as HTMLElement;
    this.mobNetEl = mobileMoney.querySelector('[data-ref="mobNet"]') as HTMLElement;

    this.btnWork = document.createElement('button');
    this.btnWork.type = 'button';
    this.btnWork.className = 'btn-primary btn-work';
    this.btnWork.innerHTML = `${renderIcon('work', 20)}<span>KERJA</span>`;
    this.btnWork.addEventListener('click', () => this.handlers.onWorkClick('button'));

    actionBar.append(mobileMoney, this.btnWork);
    stagePane.append(canvasWrap, actionBar);

    // Right / Bottom Narrow Panel (4-item navigation)
    const sidePane = document.createElement('aside');
    sidePane.className = 'side-pane';

    const desktopNav = document.createElement('nav');
    desktopNav.className = 'nav-bar';
    desktopNav.setAttribute('aria-label', 'Navigasi utama');

    const mobileNav = document.createElement('nav');
    mobileNav.className = 'mobile-nav';
    mobileNav.setAttribute('aria-label', 'Navigasi bawah');

    for (const item of NAV_ITEMS) {
      const dots: HTMLElement[] = [];
      const dBtn = this.makeNavButton(item, dots);
      const mBtn = this.makeNavButton(item, dots);
      desktopNav.appendChild(dBtn);
      mobileNav.appendChild(mBtn);
      this.desktopNavBtns.set(item.id, dBtn);
      this.mobileNavBtns.set(item.id, mBtn);
      this.navDots.set(item.id, dots);
    }

    this.panelScroll = document.createElement('div');
    this.panelScroll.className = 'panel-scroll';

    sidePane.append(desktopNav, this.panelScroll);
    workspace.append(stagePane, sidePane);
    this.gameShell.append(topBar, this.warningBar, workspace, mobileNav);

    this.modalRoot = document.createElement('div');
    this.modalRoot.className = 'modal-backdrop hidden';
    this.toastStack = document.createElement('div');
    this.toastStack.className = 'toast-stack';

    this.root.append(this.startScreen, this.gameShell, this.modalRoot, this.toastStack);
  }

  private makeNavButton(
    item: { id: TabId; icon: IconName; label: string },
    dotsOut: HTMLElement[],
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-btn';
    btn.dataset['tab'] = item.id;
    btn.innerHTML = `${renderIcon(item.icon, 20)}<span>${item.label}</span><span class="nav-dot hidden"></span>`;
    dotsOut.push(btn.querySelector('.nav-dot') as HTMLElement);
    btn.addEventListener('click', () => this.handlers.onSwitchTab(item.id));
    return btn;
  }

  private buildStartScreen(container: HTMLElement): {
    nameInput: HTMLInputElement;
    startBtn: HTMLButtonElement;
  } {
    const header = document.createElement('div');
    header.className = 'start-header';
    header.innerHTML = `
      <h1 class="start-title">CORPONAUT</h1>
      <p class="start-sub">Pilih sektor bisnis untuk memulai perusahaan</p>
    `;

    const scroll = document.createElement('div');
    scroll.className = 'start-scroll';
    const list = document.createElement('div');
    list.className = 'cat-list';

    for (const cat of BUSINESS_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-item';
      btn.dataset['categoryId'] = cat.id;
      btn.style.setProperty('--item-theme', cat.warnaTema);
      btn.innerHTML = `
        <div class="cat-item-head">${renderIcon(cat.ikon, 24)}<span>${cat.nama}</span></div>
        <div class="cat-item-meta">${cat.namaPerusahaanContoh} • ${cat.produkAwal}</div>
        <div class="cat-item-meta">${cat.bonusPasif.deskripsi}</div>
      `;
      btn.addEventListener('click', () => this.selectStartCategory(cat.id, true));
      this.catButtons.set(cat.id, btn);
      list.appendChild(btn);
    }

    scroll.appendChild(list);

    const footer = document.createElement('div');
    footer.className = 'start-footer';
    const inner = document.createElement('div');
    inner.className = 'start-footer-inner';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 32;
    nameInput.className = 'text-input';
    nameInput.placeholder = 'Nama perusahaan';
    nameInput.setAttribute('aria-label', 'Nama perusahaan');

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-primary';
    startBtn.textContent = 'Mulai Usaha';
    startBtn.addEventListener('click', () => {
      this.handlers.onSelectStartCompany(this.selectedStartCategory, nameInput.value);
    });
    nameInput.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') {
        this.handlers.onSelectStartCompany(this.selectedStartCategory, nameInput.value);
      }
    });

    inner.append(nameInput, startBtn);
    footer.appendChild(inner);
    container.append(header, scroll, footer);

    queueMicrotask(() => this.selectStartCategory('retail', true));
    return { nameInput, startBtn };
  }

  private selectStartCategory(catId: CategoryId, updateName: boolean): void {
    this.selectedStartCategory = catId;
    const cat = BUSINESS_CATEGORIES.find((c) => c.id === catId);
    for (const [id, el] of this.catButtons.entries()) {
      el.classList.toggle('selected', id === catId);
    }
    if (cat) {
      document.documentElement.style.setProperty('--theme', cat.warnaTema);
      if (updateName) this.nameInput.value = cat.namaPerusahaanContoh;
    }
  }

  public showStartScreen(): void {
    this.startScreen.classList.remove('hidden');
    this.gameShell.classList.add('hidden');
    this.selectStartCategory('retail', true);
  }

  public showGameScreen(state: GameState): void {
    this.applyTheme(state);
    this.startScreen.classList.add('hidden');
    this.gameShell.classList.remove('hidden');
    this.renderedKey = '';
    this.refreshAll(state);
  }

  public applyTheme(state: GameState): void {
    const cat = getCategory(state);
    document.documentElement.style.setProperty('--theme', cat?.warnaTema ?? '#2563eb');
  }

  public setLastSavedTimestamp(date: Date): void {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    this.lastSavedDisplay = `${hh}:${mm}:${ss}`;
  }

  public forceRebuildPanel(state: GameState): void {
    this.renderedKey = '';
    this.refreshAll(state);
  }

  public refreshAll(state: GameState): void {
    if (!state.started) return;

    const inc = getIncomeStatement(state);
    const metrics = getDivisionMetrics(state);
    const avgMoral = getAverageCompanyMoral(state);

    // Top bar (desktop) + mobile money slot
    const moneyText = formatRupiah(state.money);
    const netSign = inc.isNetNegative ? '-' : '+';
    const netText = `${netSign}${formatCps(inc.netPerDay)}`;

    this.topMoneyEl.textContent = moneyText;
    this.topMoneyEl.classList.toggle('neg', state.isDeficit);
    this.topNetEl.textContent = netText;
    this.topNetEl.className = `net-readout ${inc.isNetNegative ? 'neg' : inc.netPerDay.gt(0) ? 'pos' : ''}`;
    this.topLevelEl.textContent = `Lv. ${state.companyLevel}`;

    this.mobMoneyEl.textContent = moneyText;
    this.mobMoneyEl.classList.toggle('neg', state.isDeficit);
    this.mobNetEl.textContent = `${netText} • Lv. ${state.companyLevel}`;
    this.mobNetEl.className = `net-readout ${inc.isNetNegative ? 'neg' : inc.netPerDay.gt(0) ? 'pos' : ''}`;

    // Single-line highest-priority warning (MAX 1 warning visible!)
    let warningMsg = '';
    if (state.isDeficit) {
      warningMsg = 'Kas defisit — biaya operasional melebihi pemasukan';
    } else if (metrics.sarprasWarning) {
      warningMsg = `Kantor sesak (${metrics.totalEmployees}/${metrics.sarprasCapacity}) — upgrade Sarpras`;
    } else if (metrics.hcgaWarning) {
      warningMsg = `HCGA rendah (${metrics.hcgaSatisfaction}%) — semua divisi menurun`;
    } else if (avgMoral < 35 && metrics.totalGeneratorStaff > 0) {
      warningMsg = `Moral rendah (${avgMoral}/100) — risiko karyawan resign`;
    }

    if (warningMsg) {
      this.warningText.textContent = warningMsg;
      this.warningBar.classList.remove('hidden');
    } else {
      this.warningBar.classList.add('hidden');
    }

    // Active nav highlight & subtle dot indicators
    for (const item of NAV_ITEMS) {
      this.desktopNavBtns.get(item.id)?.classList.toggle('active', state.activeTab === item.id);
      this.mobileNavBtns.get(item.id)?.classList.toggle('active', state.activeTab === item.id);
    }

    const divAlert = state.isDeficit || metrics.sarprasWarning || metrics.hcgaWarning;
    const hrAlert = Boolean(state.activeHrEvent?.postponed) || (avgMoral < 35 && metrics.totalGeneratorStaff > 0);
    for (const dot of this.navDots.get('divisi') ?? []) dot.classList.toggle('hidden', !divAlert);
    for (const dot of this.navDots.get('karyawan') ?? []) dot.classList.toggle('hidden', !hrAlert);

    // Auto-show active HR event modal if not postponed
    if (state.activeHrEvent && !state.activeHrEvent.postponed && this.activeModalKind === 'none') {
      this.showHrEventModal(state);
    }

    // Rebuild panel structure only when structural state changes
    const structKey = [
      state.activeTab,
      state.buyMode,
      this.expandedGenId ?? '',
      this.expandedDivId ?? '',
      state.divisions.sarpras.level,
      GENERATORS.map((g) => (state.unlockedGenerators[g.id] ? '1' : '0')).join(''),
      DIVISIONS.map((d) => (state.divisions[d.id].unlocked ? '1' : '0')).join(''),
      UPGRADES.map((u) => (state.purchasedUpgrades[u.id] ? '2' : isUpgradeUnlocked(state, u) ? '1' : '0')).join(''),
      Object.values(state.hrFacilities).map((v) => (v ? '1' : '0')).join(''),
      Object.keys(state.unlockedProducts).length,
      state.activeHrEvent?.postponed ? '1' : '0',
      state.enableParticles ? '1' : '0',
    ].join('|');

    if (structKey !== this.renderedKey) {
      this.renderedKey = structKey;
      this.buildActivePanel(state);
    }

    // Run lightweight in-place updaters (zero flicker!)
    for (const fn of this.liveUpdaters) {
      fn(state);
    }
  }

  private buildActivePanel(state: GameState): void {
    this.panelScroll.innerHTML = '';
    this.liveUpdaters = [];

    switch (state.activeTab) {
      case 'kantor':
        this.buildKantorPanel(state);
        break;
      case 'karyawan':
        this.buildKaryawanPanel(state);
        break;
      case 'divisi':
        this.buildDivisiPanel(state);
        break;
      case 'lainnya':
        this.buildLainnyaPanel(state);
        break;
    }
  }

  // ==================== 1. KANTOR PANEL ====================

  private buildKantorPanel(state: GameState): void {
    const cat = getCategory(state);
    const tierDef = getOfficeTierDef(state.divisions.sarpras.level);

    // Section A: Status Kantor & Sarpras Tier
    const secInfo = document.createElement('section');
    secInfo.className = 'section';
    secInfo.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Kantor</h2>
        <button type="button" class="btn-icon" data-ref="infoBtn" aria-label="Info kantor">${renderIcon('info', 20)}</button>
      </div>
      <div class="kv-list">
        <div class="kv-row"><span class="kv-label">Perusahaan</span><span class="kv-val" data-ref="cname">${this.escapeHtml(state.companyName)}</span></div>
        <div class="kv-row"><span class="kv-label">Tingkat Kantor</span><span class="kv-val" data-ref="tier">Tingkat ${tierDef.tier} — ${tierDef.nama}</span></div>
        <div class="kv-row"><span class="kv-label">Kapasitas</span><span class="kv-val" data-ref="cap">0 / 6</span></div>
        <div class="kv-row"><span class="kv-label">Permintaan Pasar</span><span class="kv-val" data-ref="market">Normal</span></div>
        <div class="kv-row"><span class="kv-label">Reputasi</span><span class="kv-val" data-ref="rep">0</span></div>
        <div class="kv-row"><span class="kv-label">Tanggal</span><span class="kv-val" data-ref="date">1 Jan 2026</span></div>
        <div class="kv-row"><span class="kv-label">Nilai Klik</span><span class="kv-val" data-ref="click">Rp 15</span></div>
      </div>
    `;

    const infoBtn = secInfo.querySelector('[data-ref="infoBtn"]') as HTMLButtonElement;
    infoBtn.addEventListener('click', () => {
      const tierSummary = OFFICE_TIERS.map((t) => `Tingkat ${t.tier} (${t.nama}): kapasitas ${t.baseCapacity} orang.`).join(' ');
      this.showInfoSheet(
        'Tentang Kantor',
        `${cat?.nama ?? ''} — Produk awal: ${cat?.produkAwal ?? '-'}. Bonus sektor: ${cat?.bonusPasif.deskripsi ?? '-'}. ${tierSummary}`,
      );
    });

    const capEl = secInfo.querySelector('[data-ref="cap"]') as HTMLElement;
    const marketEl = secInfo.querySelector('[data-ref="market"]') as HTMLElement;
    const repEl = secInfo.querySelector('[data-ref="rep"]') as HTMLElement;
    const dateEl = secInfo.querySelector('[data-ref="date"]') as HTMLElement;
    const clickEl = secInfo.querySelector('[data-ref="click"]') as HTMLElement;

    const upgOfficeRow = document.createElement('div');
    upgOfficeRow.className = 'action-row';
    const upgOfficeBtn = document.createElement('button');
    upgOfficeBtn.type = 'button';
    upgOfficeBtn.className = 'btn-quiet';
    upgOfficeBtn.textContent = 'Naik Tingkat';
    upgOfficeBtn.addEventListener('click', () => this.handlers.onUpgradeDivision('sarpras'));
    upgOfficeRow.appendChild(upgOfficeBtn);
    secInfo.appendChild(upgOfficeRow);

    this.liveUpdaters.push((s) => {
      const m = getDivisionMetrics(s);
      const dm = getMarketDemandMultiplier(s.inGameDays);
      capEl.textContent = `${m.totalEmployees} / ${m.sarprasCapacity}`;
      capEl.className = `kv-val ${m.sarprasWarning ? 'neg' : ''}`;
      marketEl.textContent = `${getMarketDemandLabel(dm)} (${Math.round(dm * 100)}%)`;
      repEl.textContent = String(s.reputation);
      dateEl.textContent = formatInGameDate(s.inGameDays);
      clickEl.textContent = formatRupiah(getBaseClickValue(s));
      const cost = getDivisionUpgradeCost(s, 'sarpras');
      upgOfficeBtn.disabled = !canAfford(s.money, cost);
      upgOfficeBtn.textContent = `Upgrade Kantor • ${formatRupiah(cost)}`;
    });

    this.panelScroll.appendChild(secInfo);

    // Section B: Peningkatan (Stage 1 Upgrades, plain list!)
    const secUpg = document.createElement('section');
    secUpg.className = 'section';
    secUpg.innerHTML = `<div class="section-head"><h2 class="section-title">Peningkatan</h2></div>`;
    const upgList = document.createElement('div');
    upgList.className = 'plain-list';

    let shownUpg = 0;
    for (const upg of UPGRADES) {
      const bought = Boolean(state.purchasedUpgrades[upg.id]);
      if (bought || !isUpgradeUnlocked(state, upg)) continue;
      shownUpg += 1;
      const item = document.createElement('div');
      item.className = 'list-item';
      const row = document.createElement('div');
      row.className = 'list-row';
      row.style.cursor = 'default';
      row.innerHTML = `
        <div class="list-row-main">
          ${renderIcon(upg.ikon, 20)}
          <div class="list-row-text">
            <span class="row-title">${upg.nama}</span>
            <span class="row-sub">${upg.deskripsi}</span>
          </div>
        </div>
        <div class="row-right">
          <button type="button" class="btn-quiet" data-ref="buy">${formatRupiah(getUpgradeCost(upg))}</button>
        </div>
      `;
      const buyBtn = row.querySelector('[data-ref="buy"]') as HTMLButtonElement;
      buyBtn.addEventListener('click', () => this.handlers.onBuyUpgrade(upg.id));
      this.liveUpdaters.push((s) => {
        buyBtn.disabled = !canAfford(s.money, getUpgradeCost(upg));
      });
      item.appendChild(row);
      upgList.appendChild(item);
    }

    if (shownUpg === 0) {
      const empty = document.createElement('div');
      empty.className = 'section-meta';
      empty.textContent = 'Peningkatan baru terbuka seiring pertumbuhan usaha.';
      secUpg.appendChild(empty);
    } else {
      secUpg.appendChild(upgList);
    }
    this.panelScroll.appendChild(secUpg);
  }

  // ==================== 2. KARYAWAN PANEL (PLAIN LIST + EXPANDABLE HR DETAIL) ====================

  private buildKaryawanPanel(state: GameState): void {
    // Pending HR Event trigger (if postponed)
    if (state.activeHrEvent?.postponed) {
      const evRow = document.createElement('button');
      evRow.type = 'button';
      evRow.className = 'pending-event-row';
      evRow.innerHTML = `<span>${renderIcon('mail', 20)} Event SDM Tertunda</span><span>Buka</span>`;
      evRow.addEventListener('click', () => this.handlers.onResumeHrEvent());
      this.panelScroll.appendChild(evRow);
    }

    // Section A: Plain List of Generators (click row to expand salary/moral/training/HCGA!)
    const secStaff = document.createElement('section');
    secStaff.className = 'section';
    const head = document.createElement('div');
    head.className = 'section-head';
    head.innerHTML = `<h2 class="section-title">Karyawan</h2>`;

    const seg = document.createElement('div');
    seg.className = 'segmented';
    for (const mode of [1, 10, 100] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = state.buyMode === mode ? 'active' : '';
      b.textContent = `x${mode}`;
      b.addEventListener('click', () => this.handlers.onChangeBuyMode(mode));
      seg.appendChild(b);
    }
    head.appendChild(seg);
    secStaff.appendChild(head);

    const list = document.createElement('div');
    list.className = 'plain-list';

    for (const def of GENERATORS) {
      if (!state.unlockedGenerators[def.id]) continue;
      const expanded = this.expandedGenId === def.id;
      const item = document.createElement('div');
      item.className = 'list-item';

      const rowBtn = document.createElement('div');
      rowBtn.className = 'list-row';
      rowBtn.innerHTML = `
        <div class="list-row-main" data-ref="toggle">
          ${renderIcon(def.ikon, 20)}
          <div class="list-row-text">
            <span class="row-title" data-ref="title">${def.nama} (0)</span>
            <span class="row-sub" data-ref="sub">Bersih +Rp 0/dtk</span>
          </div>
        </div>
        <div class="row-right">
          <button type="button" class="btn-quiet" data-ref="buy">Rekrut</button>
          ${renderIcon(expanded ? 'chevronUp' : 'chevronDown', 20)}
        </div>
      `;

      const toggleArea = rowBtn.querySelector('[data-ref="toggle"]') as HTMLElement;
      toggleArea.addEventListener('click', () => {
        this.expandedGenId = expanded ? null : def.id;
        this.refreshAll(state);
      });

      const titleEl = rowBtn.querySelector('[data-ref="title"]') as HTMLElement;
      const subEl = rowBtn.querySelector('[data-ref="sub"]') as HTMLElement;
      const buyBtn = rowBtn.querySelector('[data-ref="buy"]') as HTMLButtonElement;
      buyBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.handlers.onBuyGenerator(def.id);
      });

      this.liveUpdaters.push((s) => {
        const hm = getGeneratorHrMetrics(s, def.id);
        const profit = getGeneratorProfitSummary(s, def.id);
        const cost = getGeneratorCost(s, def.id, s.buyMode);
        titleEl.textContent = `${def.nama} (${hm.owned})`;
        const netLabel = `${profit.isLoss ? '-' : '+'}${formatRupiah(profit.netAbsPerDay)}/dtk`;
        subEl.textContent = `Bersih ${netLabel} • Moral ${Math.round(hm.moral)}`;
        subEl.style.color = profit.isLoss ? 'var(--warning)' : 'var(--text-muted)';
        buyBtn.disabled = !canAfford(s.money, cost);
        buyBtn.textContent = formatRupiah(cost);
      });

      item.appendChild(rowBtn);

      if (expanded) {
        const detail = document.createElement('div');
        detail.className = 'row-detail';
        detail.innerHTML = `
          <div class="kv-list">
            <div class="kv-row"><span class="kv-label">Gaji / Hari</span><span class="kv-val neg" data-ref="sal">Rp 0</span></div>
            <div class="kv-row"><span class="kv-label">Output Bersih</span><span class="kv-val" data-ref="net">Rp 0</span></div>
            <div class="kv-row"><span class="kv-label">Produktivitas</span><span class="kv-val" data-ref="prod">100%</span></div>
            <div class="kv-row"><span class="kv-label">Moral</span><span class="kv-val" data-ref="moral">72/100</span></div>
            <div class="kv-row"><span class="kv-label">Pelatihan</span><span class="kv-val" data-ref="train">Lv. 0</span></div>
            <div class="kv-row"><span class="kv-label">Karyawan Bintang (5x)</span><span class="kv-val" data-ref="star">0</span></div>
          </div>
          <div class="action-row">
            <button type="button" class="btn-quiet" data-ref="bTrain">Latih</button>
            <button type="button" class="btn-quiet" data-ref="bRaise">Naik Gaji</button>
            <button type="button" class="btn-quiet" data-ref="bQuick">Rekrut Cepat</button>
          </div>
        `;

        const salEl = detail.querySelector('[data-ref="sal"]') as HTMLElement;
        const netEl = detail.querySelector('[data-ref="net"]') as HTMLElement;
        const prodEl = detail.querySelector('[data-ref="prod"]') as HTMLElement;
        const moralEl = detail.querySelector('[data-ref="moral"]') as HTMLElement;
        const trainEl = detail.querySelector('[data-ref="train"]') as HTMLElement;
        const starEl = detail.querySelector('[data-ref="star"]') as HTMLElement;

        const bTrain = detail.querySelector('[data-ref="bTrain"]') as HTMLButtonElement;
        const bRaise = detail.querySelector('[data-ref="bRaise"]') as HTMLButtonElement;
        const bQuick = detail.querySelector('[data-ref="bQuick"]') as HTMLButtonElement;

        bTrain.addEventListener('click', () => this.handlers.onTrainGenerator(def.id));
        bRaise.addEventListener('click', () => this.handlers.onRaiseSalary(def.id));
        bQuick.addEventListener('click', () => this.handlers.onQuickHire(def.id));

        this.liveUpdaters.push((s) => {
          const hm = getGeneratorHrMetrics(s, def.id);
          const profit = getGeneratorProfitSummary(s, def.id);
          salEl.textContent = formatOpexPerDay(profit.salaryPerDay);
          netEl.textContent = `${profit.isLoss ? '-' : '+'}${formatOpexPerDay(profit.netAbsPerDay)}`;
          netEl.className = `kv-val ${profit.isLoss ? 'neg' : 'pos'}`;
          prodEl.textContent = `${Math.round(hm.unitProductivity * 100)}%`;
          moralEl.textContent = `${Math.round(hm.moral)}/100`;
          moralEl.className = `kv-val ${hm.moral < 40 ? 'neg' : hm.moral >= 75 ? 'pos' : ''}`;
          trainEl.textContent = `Lv. ${hm.trainingLevel}`;
          starEl.textContent = String(hm.starCount);

          const trCost = getTrainingCost(s, def.id);
          const salCost = getSalaryRaiseCost(s, def.id);
          const qhCost = getQuickHireCost(s, def.id);

          bTrain.disabled = !canAfford(s.money, trCost);
          bTrain.textContent = `Latih • ${formatRupiah(trCost)}`;
          bRaise.disabled = !canAfford(s.money, salCost);
          bRaise.textContent = `Naik Gaji • ${formatRupiah(salCost)}`;
          bQuick.disabled = !canAfford(s.money, qhCost);
          bQuick.textContent = `Cepat +${getQuickHireQty()} • ${formatRupiah(qhCost)}`;
        });

        item.appendChild(detail);
      }

      list.appendChild(item);
    }

    secStaff.appendChild(list);

    const nextLocked = getNextLockedGenerator(state);
    if (nextLocked) {
      const note = document.createElement('div');
      note.className = 'section-meta';
      note.textContent = `Berikutnya: ${nextLocked.nama} (pendapatan ${formatRupiah(new Decimal(nextLocked.unlockTotalEarned))})`;
      secStaff.appendChild(note);
    }

    this.panelScroll.appendChild(secStaff);

    // Section B: Ringkasan SDM & Fasilitas HCGA
    const secFac = document.createElement('section');
    secFac.className = 'section';
    secFac.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Fasilitas</h2>
        <span class="section-meta" data-ref="hrSum">Moral 72 • Bintang 0</span>
      </div>
    `;
    const hrSumEl = secFac.querySelector('[data-ref="hrSum"]') as HTMLElement;

    const facList = document.createElement('div');
    facList.className = 'plain-list';

    for (const fac of HR_FACILITIES) {
      const owned = Boolean(state.hrFacilities[fac.id]);
      const item = document.createElement('div');
      item.className = 'list-item';
      const row = document.createElement('div');
      row.className = 'list-row';
      row.style.cursor = 'default';
      row.innerHTML = `
        <div class="list-row-main">
          ${renderIcon(fac.ikon, 20)}
          <div class="list-row-text">
            <span class="row-title">${fac.nama}</span>
            <span class="row-sub">${fac.deskripsi}</span>
          </div>
        </div>
        <div class="row-right">
          <button type="button" class="btn-quiet" data-ref="fBtn">${owned ? 'Aktif' : formatRupiah(new Decimal(fac.unlockCost))}</button>
        </div>
      `;
      const fBtn = row.querySelector('[data-ref="fBtn"]') as HTMLButtonElement;
      if (owned) {
        fBtn.disabled = true;
      } else {
        fBtn.addEventListener('click', () => this.handlers.onUnlockHrFacility(fac.id));
        this.liveUpdaters.push((s) => {
          fBtn.disabled = !canAfford(s.money, new Decimal(fac.unlockCost));
        });
      }
      item.appendChild(row);
      facList.appendChild(item);
    }

    // THR Musiman
    const thrItem = document.createElement('div');
    thrItem.className = 'list-item';
    const thrRow = document.createElement('div');
    thrRow.className = 'list-row';
    thrRow.style.cursor = 'default';
    thrRow.innerHTML = `
      <div class="list-row-main">
        ${renderIcon('star', 20)}
        <div class="list-row-text">
          <span class="row-title">THR Musiman</span>
          <span class="row-sub" data-ref="thrSub">Moral semua +25</span>
        </div>
      </div>
      <div class="row-right">
        <button type="button" class="btn-quiet" data-ref="thrBtn">Bagi THR</button>
      </div>
    `;
    const thrSub = thrRow.querySelector('[data-ref="thrSub"]') as HTMLElement;
    const thrBtn = thrRow.querySelector('[data-ref="thrBtn"]') as HTMLButtonElement;
    thrBtn.addEventListener('click', () => this.handlers.onPayThr());
    thrItem.appendChild(thrRow);
    facList.appendChild(thrItem);

    this.liveUpdaters.push((s) => {
      hrSumEl.textContent = `Moral ${getAverageCompanyMoral(s)} • Bintang ${getTotalStarEmployees(s)} • Gaji ${formatRupiah(getTotalGeneratorSalariesPerDay(s))}/hr`;
      const rem = getThrDaysRemaining(s);
      thrBtn.disabled = !canPayThr(s);
      thrBtn.textContent = rem > 0 ? `${rem} hari` : formatRupiah(getThrCost(s));
      thrSub.textContent = rem > 0 ? `Tersedia ${rem} hari lagi` : 'Moral semua +25, Reputasi +3';
    });

    secFac.appendChild(facList);
    this.panelScroll.appendChild(secFac);
  }

  // ==================== 3. DIVISI PANEL (PLAIN LIST + EXPANDABLE DETAIL + INFO SHEET) ====================

  private buildDivisiPanel(state: GameState): void {
    const sec = document.createElement('section');
    sec.className = 'section';
    sec.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Divisi</h2>
        <span class="section-meta" data-ref="opexSum">Biaya Rp 0/hr</span>
      </div>
    `;
    const opexSumEl = sec.querySelector('[data-ref="opexSum"]') as HTMLElement;
    this.liveUpdaters.push((s) => {
      opexSumEl.textContent = `Biaya ${formatOpexPerDay(getTotalDailyOpex(s))}`;
    });

    const list = document.createElement('div');
    list.className = 'plain-list';

    for (const def of DIVISIONS) {
      const ds = state.divisions[def.id];
      const expanded = this.expandedDivId === def.id;
      const item = document.createElement('div');
      item.className = 'list-item';

      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `
        <div class="list-row-main" data-ref="toggle">
          ${renderIcon(ds.unlocked ? def.ikon : 'lock', 20)}
          <div class="list-row-text">
            <span class="row-title">${def.singkatan}</span>
            <span class="row-sub" data-ref="sub">${ds.unlocked ? `Lv. ${ds.level} • ${ds.staff} staf` : `Buka di Lv. ${def.unlockLevel}`}</span>
          </div>
        </div>
        <div class="row-right">
          <button type="button" class="btn-icon" data-ref="info" aria-label="Penjelasan ${def.singkatan}">${renderIcon('info', 20)}</button>
          ${renderIcon(expanded ? 'chevronUp' : 'chevronDown', 20)}
        </div>
      `;

      const toggle = row.querySelector('[data-ref="toggle"]') as HTMLElement;
      toggle.addEventListener('click', () => {
        this.expandedDivId = expanded ? null : def.id;
        this.refreshAll(state);
      });

      const infoBtn = row.querySelector('[data-ref="info"]') as HTMLButtonElement;
      infoBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.showInfoSheet(def.nama, `${def.tooltipEdukasi} Sinergi: ${def.sinergiInfo}`);
      });

      const subEl = row.querySelector('[data-ref="sub"]') as HTMLElement;
      this.liveUpdaters.push((s) => {
        const cur = s.divisions[def.id];
        subEl.textContent = cur.unlocked
          ? `Lv. ${cur.level} • ${cur.staff} staf • ${formatOpexPerDay(getDivisionEffectiveOpexPerDay(s, def.id))}`
          : `Terbuka di Lv. ${def.unlockLevel}`;
      });

      item.appendChild(row);

      if (expanded && ds.unlocked) {
        const detail = document.createElement('div');
        detail.className = 'row-detail';

        const kv = document.createElement('div');
        kv.className = 'kv-list';
        detail.appendChild(kv);

        const actions = document.createElement('div');
        actions.className = 'action-row';
        const upgBtn = document.createElement('button');
        upgBtn.type = 'button';
        upgBtn.className = 'btn-quiet';
        upgBtn.addEventListener('click', () => this.handlers.onUpgradeDivision(def.id));

        const staffBtn = document.createElement('button');
        staffBtn.type = 'button';
        staffBtn.className = 'btn-quiet';
        staffBtn.addEventListener('click', () => this.handlers.onHireDivisionStaff(def.id));

        actions.append(upgBtn, staffBtn);
        detail.appendChild(actions);

        // R&D Product Unlock List
        if (def.id === 'rnd') {
          const rndList = document.createElement('div');
          rndList.className = 'plain-list';
          for (const prod of RND_PRODUCTS) {
            const owned = Boolean(state.unlockedProducts[prod.id]);
            const pRow = document.createElement('div');
            pRow.className = 'list-row';
            pRow.style.cursor = 'default';
            pRow.innerHTML = `
              <div class="list-row-text">
                <span class="row-title">${prod.nama}</span>
                <span class="row-sub">${prod.deskripsi}</span>
              </div>
              <button type="button" class="btn-quiet" data-ref="pBtn">${owned ? 'Terbuka' : `${prod.rpCost} RP`}</button>
            `;
            const pBtn = pRow.querySelector('[data-ref="pBtn"]') as HTMLButtonElement;
            if (owned) {
              pBtn.disabled = true;
            } else {
              pBtn.addEventListener('click', () => this.handlers.onUnlockRndProduct(prod.id));
              this.liveUpdaters.push((s) => {
                pBtn.disabled = s.researchPoints < prod.rpCost;
              });
            }
            rndList.appendChild(pRow);
          }
          detail.appendChild(rndList);
        }

        this.liveUpdaters.push((s) => {
          const upgCost = getDivisionUpgradeCost(s, def.id);
          const stCost = getDivisionStaffCost(s, def.id);
          upgBtn.disabled = !canAfford(s.money, upgCost);
          upgBtn.textContent = `Upgrade • ${formatRupiah(upgCost)}`;
          staffBtn.disabled = !canAfford(s.money, stCost);
          staffBtn.textContent = `Tambah Staf • ${formatRupiah(stCost)}`;
          kv.innerHTML = this.renderDivisionDetailRows(def.id, s);
        });

        item.appendChild(detail);
      }

      list.appendChild(item);
    }

    sec.appendChild(list);
    this.panelScroll.appendChild(sec);
  }

  private renderDivisionDetailRows(divId: DivisionId, state: GameState): string {
    const m = getDivisionMetrics(state);
    switch (divId) {
      case 'sarpras': {
        const tierDef = getOfficeTierDef(state.divisions.sarpras.level);
        return `
          <div class="kv-row"><span class="kv-label">Tingkat Kantor</span><span class="kv-val">Tingkat ${tierDef.tier} (${tierDef.nama})</span></div>
          <div class="kv-row"><span class="kv-label">Kapasitas</span><span class="kv-val ${m.sarprasWarning ? 'neg' : 'pos'}">${m.totalEmployees} / ${m.sarprasCapacity}</span></div>
          <div class="kv-row"><span class="kv-label">Dampak Output</span><span class="kv-val ${m.sarprasWarning ? 'neg' : 'pos'}">${Math.round(m.sarprasMultiplier * 100)}%</span></div>
        `;
      }
      case 'administrasi':
        return `
          <div class="kv-row"><span class="kv-label">Progres Proyek</span><span class="kv-val">${Math.round(state.adminProjectProgress * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Durasi Proyek</span><span class="kv-val">${m.adminProjectDurationDays.toFixed(1).replace('.', ',')} hari</span></div>
          <div class="kv-row"><span class="kv-label">Proyek Selesai</span><span class="kv-val">${state.adminProjectsCompleted}</span></div>
        `;
      case 'fat': {
        const inc = getIncomeStatement(state);
        return `
          <div class="kv-row"><span class="kv-label">Pendapatan Kotor</span><span class="kv-val pos">+${formatRupiah(inc.grossPerDay)}/hr</span></div>
          <div class="kv-row"><span class="kv-label">Gaji Karyawan</span><span class="kv-val neg">-${formatRupiah(inc.salaryPerDay)}/hr</span></div>
          <div class="kv-row"><span class="kv-label">Biaya Divisi</span><span class="kv-val neg">-${formatRupiah(inc.baseOpexPerDay)}/hr</span></div>
          <div class="kv-row"><span class="kv-label">Kebocoran (${(m.opexLeakageRate * 100).toFixed(1).replace('.', ',')}%)</span><span class="kv-val neg">-${formatRupiah(inc.leakagePerDay)}/hr</span></div>
          <div class="kv-row"><span class="kv-label">Laba Bersih</span><span class="kv-val ${inc.isNetNegative ? 'neg' : 'pos'}">${inc.isNetNegative ? '-' : '+'}${formatRupiah(inc.netPerDay)}/hr (${inc.marginPct}%)</span></div>
        `;
      }
      case 'rnd':
        return `
          <div class="kv-row"><span class="kv-label">Poin Riset</span><span class="kv-val">${Math.floor(state.researchPoints)} RP</span></div>
          <div class="kv-row"><span class="kv-label">Produksi RP</span><span class="kv-val pos">+${m.rpPerDay.toFixed(1).replace('.', ',')} RP/hr</span></div>
          <div class="kv-row"><span class="kv-label">Pengali Produk</span><span class="kv-val pos">x${m.rndProductIncomeMult.toFixed(2).replace('.', ',')}</span></div>
        `;
      case 'ecommerce':
        return `
          <div class="kv-row"><span class="kv-label">Bonus Online</span><span class="kv-val pos">+${Math.round((m.ecomIncomeMult - 1) * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Sinergi IT</span><span class="kv-val">x${m.itToEcomSynergyMult.toFixed(2).replace('.', ',')}</span></div>
          <div class="kv-row"><span class="kv-label">Sinergi Marketing</span><span class="kv-val">x${m.mktToEcomSynergyMult.toFixed(2).replace('.', ',')}</span></div>
        `;
      case 'hcga':
        return `
          <div class="kv-row"><span class="kv-label">Kepuasan Tim</span><span class="kv-val ${m.hcgaWarning ? 'neg' : 'pos'}">${m.hcgaSatisfaction}%</span></div>
          <div class="kv-row"><span class="kv-label">Dampak Semua Divisi</span><span class="kv-val ${m.hcgaWarning ? 'neg' : 'pos'}">${Math.round(m.hcgaMultiplier * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Diskon Rekrut</span><span class="kv-val pos">-${Math.round((1 - m.hcgaRecruitDiscount) * 100)}%</span></div>
        `;
      case 'retail_ops':
        return `
          <div class="kv-row"><span class="kv-label">Bonus Cabang</span><span class="kv-val pos">+${Math.round((m.retailIncomeMult - 1) * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Bonus Klik</span><span class="kv-val pos">+${Math.round((m.retailClickMult - 1) * 100)}%</span></div>
        `;
      case 'marketing':
        return `
          <div class="kv-row"><span class="kv-label">Bonus Kampanye</span><span class="kv-val pos">+${Math.round((m.marketingIncomeMult - 1) * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Reputasi Pasif</span><span class="kv-val pos">+${m.marketingRepPerDay.toFixed(2).replace('.', ',')}/hr</span></div>
        `;
      case 'it_system':
        return `
          <div class="kv-row"><span class="kv-label">Otomatisasi Global</span><span class="kv-val pos">+${Math.round((m.itGlobalMult - 1) * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Sinergi E-Commerce</span><span class="kv-val">+${Math.round((m.itToEcomSynergyMult - 1) * 100)}%</span></div>
          <div class="kv-row"><span class="kv-label">Sinergi R&D</span><span class="kv-val">+${Math.round((m.itToRndSynergyMult - 1) * 100)}%</span></div>
        `;
      case 'legal': {
        const daysLeft = Math.max(0, Math.ceil(LEGAL_AUDIT_INTERVAL_DAYS - state.legalAuditTimerDays));
        return `
          <div class="kv-row"><span class="kv-label">Risiko Denda</span><span class="kv-val ${m.legalFineRiskPct >= 20 ? 'neg' : 'pos'}">${m.legalFineRiskPct}%</span></div>
          <div class="kv-row"><span class="kv-label">Audit Berikutnya</span><span class="kv-val">${daysLeft} hari</span></div>
          <div class="kv-row"><span class="kv-label">Audit Lolos</span><span class="kv-val">${state.legalFinesAvoided}</span></div>
        `;
      }
    }
  }

  // ==================== 4. LAINNYA PANEL (PENCAPAIAN, STATISTIK, PENGATURAN) ====================

  private buildLainnyaPanel(state: GameState): void {
    // Section A: Pengaturan & Simpanan
    const secSet = document.createElement('section');
    secSet.className = 'section';
    secSet.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Pengaturan</h2>
        <span class="section-meta">Save v${state.saveVersion}</span>
      </div>
      <div class="kv-list">
        <div class="kv-row"><span class="kv-label">Terakhir Disimpan</span><span class="kv-val" data-ref="savedAt">${this.lastSavedDisplay}</span></div>
        <div class="kv-row"><span class="kv-label">Total Pendapatan</span><span class="kv-val" data-ref="totEarn">Rp 0</span></div>
        <div class="kv-row"><span class="kv-label">Target Level</span><span class="kv-val" data-ref="nextLv">Rp 0</span></div>
        <div class="kv-row"><span class="kv-label">Total Klik</span><span class="kv-val" data-ref="totClicks">0</span></div>
      </div>
      <div class="action-row">
        <input type="text" maxlength="32" class="text-input" data-ref="renameInput" value="${this.escapeAttr(state.companyName)}" aria-label="Nama perusahaan" />
        <button type="button" class="btn-quiet" data-ref="renameBtn">Ubah Nama</button>
      </div>
      <div class="action-row">
        <button type="button" class="btn-quiet" data-ref="saveNow">${renderIcon('save', 20)}<span>Simpan</span></button>
        <button type="button" class="btn-quiet" data-ref="toggleEco">${state.enableParticles ? 'Mode Normal' : 'Mode Hemat'}</button>
        <button type="button" class="btn-quiet danger" data-ref="resetBtn">${renderIcon('refresh', 20)}<span>Mulai Baru</span></button>
      </div>
    `;

    const savedAtEl = secSet.querySelector('[data-ref="savedAt"]') as HTMLElement;
    const totEarnEl = secSet.querySelector('[data-ref="totEarn"]') as HTMLElement;
    const nextLvEl = secSet.querySelector('[data-ref="nextLv"]') as HTMLElement;
    const totClicksEl = secSet.querySelector('[data-ref="totClicks"]') as HTMLElement;
    const renameInput = secSet.querySelector('[data-ref="renameInput"]') as HTMLInputElement;
    (secSet.querySelector('[data-ref="renameBtn"]') as HTMLButtonElement).addEventListener('click', () => {
      this.handlers.onRenameCompany(renameInput.value);
    });
    (secSet.querySelector('[data-ref="saveNow"]') as HTMLButtonElement).addEventListener('click', () => {
      this.handlers.onManualSave();
    });
    (secSet.querySelector('[data-ref="toggleEco"]') as HTMLButtonElement).addEventListener('click', () => {
      this.handlers.onToggleParticles();
    });
    (secSet.querySelector('[data-ref="resetBtn"]') as HTMLButtonElement).addEventListener('click', () => {
      this.showResetConfirmModal();
    });

    this.liveUpdaters.push((s) => {
      savedAtEl.textContent = this.lastSavedDisplay;
      totEarnEl.textContent = formatRupiah(s.totalEarned);
      nextLvEl.textContent = `${formatRupiah(getNextLevelThreshold(s.companyLevel))} (${Math.round(getLevelProgressRatio(s) * 100)}%)`;
      totClicksEl.textContent = formatNumberId(new Decimal(s.totalClicks));
    });

    this.panelScroll.appendChild(secSet);

    // Section B: Pencapaian (Achievements, plain list)
    const doneCount = ACHIEVEMENTS.filter((a) => state.unlockedAchievements[a.id]).length;
    const secAch = document.createElement('section');
    secAch.className = 'section';
    secAch.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Pencapaian</h2>
        <span class="section-meta">${doneCount}/${ACHIEVEMENTS.length}</span>
      </div>
    `;
    const achList = document.createElement('div');
    achList.className = 'plain-list';
    for (const ach of ACHIEVEMENTS) {
      const done = Boolean(state.unlockedAchievements[ach.id]);
      const item = document.createElement('div');
      item.className = 'list-item';
      const row = document.createElement('div');
      row.className = 'list-row';
      row.style.cursor = 'default';
      row.innerHTML = `
        <div class="list-row-main">
          ${renderIcon(done ? 'check' : ach.ikon, 20)}
          <div class="list-row-text">
            <span class="row-title">${ach.nama}</span>
            <span class="row-sub">${ach.deskripsi}</span>
          </div>
        </div>
        <span class="section-meta" data-ref="pct">${done ? 'Selesai' : `${Math.round(getAchievementProgress(state, ach) * 100)}%`}</span>
      `;
      const pctEl = row.querySelector('[data-ref="pct"]') as HTMLElement;
      this.liveUpdaters.push((s) => {
        const isDone = Boolean(s.unlockedAchievements[ach.id]);
        pctEl.textContent = isDone ? 'Selesai' : `${Math.round(getAchievementProgress(s, ach) * 100)}%`;
      });
      item.appendChild(row);
      achList.appendChild(item);
    }
    secAch.appendChild(achList);
    this.panelScroll.appendChild(secAch);
  }

  // ==================== MODALS & SHEETS ====================

  private showInfoSheet(title: string, body: string): void {
    this.modalRoot.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <div class="modal-head">
        <h2 class="modal-title">${this.escapeHtml(title)}</h2>
        <button type="button" class="btn-icon" data-ref="close" aria-label="Tutup">${renderIcon('close', 20)}</button>
      </div>
      <p class="modal-text">${this.escapeHtml(body)}</p>
    `;
    (box.querySelector('[data-ref="close"]') as HTMLButtonElement).addEventListener('click', () => this.closeModal());
    this.modalRoot.appendChild(box);
    this.modalRoot.classList.remove('hidden');
    this.activeModalKind = 'info';
  }

  public showOfflineModal(report: OfflineEarningsReport, state: GameState): void {
    this.modalRoot.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <div class="modal-head">
        <h2 class="modal-title">Selama kamu pergi</h2>
      </div>
      <p class="modal-text">
        ${this.escapeHtml(state.companyName)} menghasilkan laba bersih selama ${formatDurationId(report.cappedSeconds)}${report.wasCapped ? ' (batas 8 jam)' : ''}.
      </p>
      <div class="money-readout">+${formatRupiah(report.earned)}</div>
      <div class="modal-actions">
        <button type="button" class="btn-primary" data-ref="ok">Lanjutkan</button>
      </div>
    `;
    (box.querySelector('[data-ref="ok"]') as HTMLButtonElement).addEventListener('click', () => this.closeModal());
    this.modalRoot.appendChild(box);
    this.modalRoot.classList.remove('hidden');
    this.activeModalKind = 'offline';
  }

  public showHrEventModal(state: GameState): void {
    const active = state.activeHrEvent;
    const def = getActiveHrEventDef(state);
    if (!active || !def) return;

    const targetName = active.targetGeneratorId ? GENERATOR_MAP[active.targetGeneratorId].nama : 'tim';
    const desc = def.deskripsi.replaceAll('{jabatan}', targetName);

    this.modalRoot.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <div class="modal-head">
        <h2 class="modal-title">${this.escapeHtml(def.judul)}</h2>
      </div>
      <p class="modal-text">${this.escapeHtml(desc)}</p>
      <div class="choice-list" data-ref="choices"></div>
      <div class="modal-actions">
        <button type="button" class="btn-quiet" data-ref="postpone">Tunda</button>
      </div>
    `;

    const choicesWrap = box.querySelector('[data-ref="choices"]') as HTMLElement;
    for (const choice of def.choices) {
      const cost = getHrEventChoiceCost(state, choice);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.disabled = cost.gt(0) && !canAfford(state.money, cost);
      btn.innerHTML = `
        <div class="choice-top">
          <span>${this.escapeHtml(choice.label.replaceAll('{jabatan}', targetName))}</span>
          <span>${cost.gt(0) ? formatRupiah(cost) : 'Gratis'}</span>
        </div>
        <div class="choice-desc">${this.escapeHtml(choice.deskripsiEfek.replaceAll('{jabatan}', targetName))}</div>
      `;
      btn.addEventListener('click', () => {
        this.closeModal();
        this.handlers.onResolveHrEvent(choice.id);
      });
      choicesWrap.appendChild(btn);
    }

    (box.querySelector('[data-ref="postpone"]') as HTMLButtonElement).addEventListener('click', () => {
      this.closeModal();
      this.handlers.onPostponeHrEvent();
    });

    this.modalRoot.appendChild(box);
    this.modalRoot.classList.remove('hidden');
    this.activeModalKind = 'hr_event';
  }

  private showResetConfirmModal(): void {
    this.modalRoot.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <div class="modal-head"><h2 class="modal-title">Mulai Baru</h2></div>
      <p class="modal-text">Seluruh progres akan dihapus untuk memilih kategori bisnis baru.</p>
      <div class="modal-actions">
        <button type="button" class="btn-quiet" data-ref="cancel">Batal</button>
        <button type="button" class="btn-quiet danger" data-ref="confirm">Hapus Data</button>
      </div>
    `;
    (box.querySelector('[data-ref="cancel"]') as HTMLButtonElement).addEventListener('click', () => this.closeModal());
    (box.querySelector('[data-ref="confirm"]') as HTMLButtonElement).addEventListener('click', () => {
      this.closeModal();
      this.handlers.onConfirmReset();
    });
    this.modalRoot.appendChild(box);
    this.modalRoot.classList.remove('hidden');
    this.activeModalKind = 'reset';
  }

  public closeModal(): void {
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
    this.activeModalKind = 'none';
  }

  public showToast(message: string): void {
    const toast = document.createElement('div');
    toast.className = 'toast-item';
    toast.textContent = message;
    this.toastStack.appendChild(toast);
    while (this.toastStack.children.length > 2) {
      this.toastStack.firstElementChild?.remove();
    }
    window.setTimeout(() => toast.remove(), 2600);
  }

  private escapeHtml(str: string): string {
    return str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  private escapeAttr(str: string): string {
    return this.escapeHtml(str).replaceAll("'", '&#39;');
  }
}

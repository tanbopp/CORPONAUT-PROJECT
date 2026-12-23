import Decimal from 'break_infinity.js';
import {
  ACHIEVEMENTS,
  BUSINESS_CATEGORIES,
  DIVISIONS,
  DIVISION_MAP,
  GENERATORS,
  LEGAL_AUDIT_INTERVAL_DAYS,
  RND_PRODUCTS,
  UPGRADES,
  type CategoryId,
  type DivisionId,
  type GeneratorId,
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
  getGeneratorTotalCps,
  getGeneratorUnitCps,
  getIncomeStatement,
  getLevelProgressRatio,
  getNextLevelThreshold,
  getNextLockedGenerator,
  getPurchasedUpgradeCount,
  getReputationMultiplier,
  getTotalCps,
  getTotalDailyOpex,
  getTotalStaffCount,
  getUnlockedDivisionCount,
  getUpgradeCost,
  isUpgradeUnlocked,
  type OfflineEarningsReport,
} from './economy';
import type { BuyMode, CompanySubTab, GameState, TabId } from './state';

export interface UiHandlers {
  onSelectStartCompany: (categoryId: CategoryId, customName: string) => void;
  onWorkClick: (source: 'button' | 'canvas', clientX?: number, clientY?: number) => void;
  onBuyGenerator: (genId: GeneratorId) => void;
  onChangeBuyMode: (mode: BuyMode) => void;
  onBuyUpgrade: (upgradeId: string) => void;
  onSelectDivision: (divId: DivisionId) => void;
  onUpgradeDivision: (divId: DivisionId) => void;
  onHireDivisionStaff: (divId: DivisionId) => void;
  onUnlockRndProduct: (productId: string) => void;
  onSwitchTab: (tab: TabId) => void;
  onSwitchCompanySubTab: (sub: CompanySubTab) => void;
  onRenameCompany: (newName: string) => void;
  onManualSave: () => void;
  onToggleParticles: () => void;
  onConfirmReset: () => void;
}

interface GeneratorCardRefs {
  card: HTMLElement;
  ownedEl: HTMLElement;
  unitCpsEl: HTMLElement;
  totalCpsEl: HTMLElement;
  progressEl: HTMLElement;
  buyBtn: HTMLButtonElement;
}

interface UpgradeCardRefs {
  card: HTMLElement;
  buyBtn: HTMLButtonElement;
  statusEl: HTMLElement;
}

interface DivisionPanelRefs {
  summaryUnlockedEl: HTMLElement;
  summaryOpexEl: HTMLElement;
  summaryEffEl: HTMLElement;
  chipEls: Map<DivisionId, { btn: HTMLButtonElement; lvEl: HTMLElement; warnEl: HTMLElement }>;
  upgradeBtn: HTMLButtonElement | null;
  hireBtn: HTMLButtonElement | null;
  levelValEl: HTMLElement | null;
  staffValEl: HTMLElement | null;
  opexValEl: HTMLElement | null;
  effectValEl: HTMLElement | null;
  specialContainer: HTMLElement | null;
  rndButtons: Map<string, HTMLButtonElement>;
}

const TABS: ReadonlyArray<{ id: TabId; icon: string; label: string }> = [
  { id: 'tim', icon: '👥', label: 'Tim' },
  { id: 'divisi', icon: '🏛️', label: 'Divisi' },
  { id: 'upgrade', icon: '⚡', label: 'Upgrade' },
  { id: 'perusahaan', icon: '🏢', label: 'Kantor' },
  { id: 'pengaturan', icon: '⚙️', label: 'Atur' },
];

export class GameUI {
  private readonly root: HTMLElement;
  private readonly handlers: UiHandlers;

  public readonly canvas: HTMLCanvasElement;

  private readonly startScreen: HTMLElement;
  private readonly gameShell: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly startConfirmBtn: HTMLButtonElement;
  private readonly categoryCardMap = new Map<CategoryId, HTMLButtonElement>();
  private selectedStartCategory: CategoryId = 'retail';

  // Persistent HUD elements
  private readonly hudCatIcon: HTMLElement;
  private readonly hudCompanyName: HTMLElement;
  private readonly hudCompanyCat: HTMLElement;
  private readonly hudMoneyPill: HTMLElement;
  private readonly hudMoney: HTMLElement;
  private readonly hudCps: HTMLElement;
  private readonly hudLevel: HTMLElement;
  private readonly hudRep: HTMLElement;
  private readonly hudDate: HTMLElement;
  private readonly deficitBanner: HTMLElement;
  private readonly deficitBannerText: HTMLElement;
  private readonly stageProductChip: HTMLElement;
  private readonly stageStaffChip: HTMLElement;
  private readonly btnWork: HTMLButtonElement;
  private readonly btnWorkSub: HTMLElement;

  // Tabs & Panel
  private readonly desktopTabBtns = new Map<TabId, HTMLButtonElement>();
  private readonly mobileTabBtns = new Map<TabId, HTMLButtonElement>();
  private readonly upgradeBadges: HTMLElement[] = [];
  private readonly divisiBadges: HTMLElement[] = [];
  private readonly panelScroll: HTMLElement;

  // Dynamic cached references for zero-flicker 10Hz updates
  private renderedTab: TabId | null = null;
  private renderedUnlockedKey = '';
  private renderedUpgradeKey = '';
  private renderedDivisionKey = '';
  private renderedCompanySubKey = '';
  private openTooltipDivId: DivisionId | null = null;

  private generatorRefs = new Map<GeneratorId, GeneratorCardRefs>();
  private upgradeRefs = new Map<string, UpgradeCardRefs>();
  private achievementRefs = new Map<string, { barEl: HTMLElement; pctEl: HTMLElement }>();
  private divisionRefs: DivisionPanelRefs | null = null;
  private companyStatsRefs: {
    levelText: HTMLElement;
    levelBar: HTMLElement;
    levelNext: HTMLElement;
    totalEarned: HTMLElement;
    totalClicks: HTMLElement;
    clickPower: HTMLElement;
    totalStaff: HTMLElement;
    daysActive: HTMLElement;
    repBonus: HTMLElement;
    dailyOpex: HTMLElement;
  } | null = null;
  private saveStatusEl: HTMLElement | null = null;
  private lastSavedDisplay = 'Belum disimpan';

  // Modals & Toasts
  private readonly modalRoot: HTMLElement;
  private readonly toastStack: HTMLElement;

  constructor(root: HTMLElement, handlers: UiHandlers) {
    this.root = root;
    this.handlers = handlers;

    this.root.innerHTML = '';

    // 1. Start screen (12 categories)
    this.startScreen = document.createElement('section');
    this.startScreen.className = 'start-screen';
    const { nameInput, startBtn } = this.buildStartScreen(this.startScreen);
    this.nameInput = nameInput;
    this.startConfirmBtn = startBtn;

    // 2. Main game shell
    this.gameShell = document.createElement('div');
    this.gameShell.className = 'game-shell hidden';

    // Top HUD
    const hudBar = document.createElement('header');
    hudBar.className = 'hud-bar';
    hudBar.innerHTML = `
      <div class="hud-brand">
        <div class="hud-cat-badge" data-hud="catIcon">🏢</div>
        <div class="hud-company-meta">
          <div class="hud-company-name" data-hud="companyName">CORPONAUT</div>
          <div class="hud-company-cat" data-hud="companyCat">Memuat...</div>
        </div>
      </div>
      <div class="hud-stats">
        <div class="hud-pill hud-pill-money" data-hud="moneyPill">
          <span class="hud-label">Uang</span>
          <span class="hud-value hud-value-money" data-hud="money">Rp 0</span>
        </div>
        <div class="hud-pill">
          <span class="hud-label">Uang / Detik</span>
          <span class="hud-value hud-value-cps" data-hud="cps">Rp 0/dtk</span>
        </div>
        <div class="hud-pill">
          <span class="hud-label">Level</span>
          <span class="hud-value hud-value-level" data-hud="level">Lv. 1</span>
        </div>
        <div class="hud-pill">
          <span class="hud-label">Reputasi</span>
          <span class="hud-value hud-value-rep" data-hud="rep">★ 0</span>
        </div>
        <div class="hud-pill">
          <span class="hud-label">Tanggal</span>
          <span class="hud-value hud-value-date" data-hud="date">1 Jan 2026</span>
        </div>
      </div>
    `;

    this.hudCatIcon = hudBar.querySelector('[data-hud="catIcon"]') as HTMLElement;
    this.hudCompanyName = hudBar.querySelector('[data-hud="companyName"]') as HTMLElement;
    this.hudCompanyCat = hudBar.querySelector('[data-hud="companyCat"]') as HTMLElement;
    this.hudMoneyPill = hudBar.querySelector('[data-hud="moneyPill"]') as HTMLElement;
    this.hudMoney = hudBar.querySelector('[data-hud="money"]') as HTMLElement;
    this.hudCps = hudBar.querySelector('[data-hud="cps"]') as HTMLElement;
    this.hudLevel = hudBar.querySelector('[data-hud="level"]') as HTMLElement;
    this.hudRep = hudBar.querySelector('[data-hud="rep"]') as HTMLElement;
    this.hudDate = hudBar.querySelector('[data-hud="date"]') as HTMLElement;

    // Deficit Alert Banner (appears when opex > income & money hits Rp 0 — never negative!)
    this.deficitBanner = document.createElement('div');
    this.deficitBanner.className = 'deficit-banner hidden';
    this.deficitBanner.innerHTML = `<span data-hud="deficitText">⚠️ STATUS DEFISIT: Biaya operasional melebihi kas! Kas tertahan di Rp 0.</span>`;
    this.deficitBannerText = this.deficitBanner.querySelector('[data-hud="deficitText"]') as HTMLElement;

    // Main split workspace
    const workspace = document.createElement('main');
    workspace.className = 'workspace';

    // Stage pane (Canvas + Big KERJA button)
    const stagePane = document.createElement('section');
    stagePane.className = 'stage-pane';

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'canvas-wrap';

    this.canvas = document.createElement('canvas');
    this.canvas.id = 'office-canvas';
    this.canvas.setAttribute('aria-label', 'Ruangan kantor isometrik CORPONAUT. Klik meja bos untuk bekerja.');

    const overlayTop = document.createElement('div');
    overlayTop.className = 'stage-overlay-top';
    this.stageProductChip = document.createElement('div');
    this.stageProductChip.className = 'stage-chip';
    this.stageStaffChip = document.createElement('div');
    this.stageStaffChip.className = 'stage-chip';
    overlayTop.append(this.stageProductChip, this.stageStaffChip);

    canvasWrap.append(this.canvas, overlayTop);

    const workBar = document.createElement('div');
    workBar.className = 'work-action-bar';
    this.btnWork = document.createElement('button');
    this.btnWork.type = 'button';
    this.btnWork.className = 'btn-kerja';
    this.btnWork.innerHTML = `<span class="btn-kerja-title">💼 KERJA</span><span class="btn-kerja-sub">+Rp 10</span>`;
    this.btnWorkSub = this.btnWork.querySelector('.btn-kerja-sub') as HTMLElement;
    this.btnWork.addEventListener('click', () => {
      this.handlers.onWorkClick('button');
    });
    workBar.appendChild(this.btnWork);

    stagePane.append(canvasWrap, workBar);

    // Side pane (Desktop tabs + scrollable panel)
    const sidePane = document.createElement('aside');
    sidePane.className = 'side-pane';

    const desktopTabs = document.createElement('nav');
    desktopTabs.className = 'desktop-tabs';
    desktopTabs.setAttribute('aria-label', 'Navigasi panel utama');

    const mobileNav = document.createElement('nav');
    mobileNav.className = 'mobile-nav';
    mobileNav.setAttribute('aria-label', 'Navigasi bawah');

    for (const tab of TABS) {
      const dBtn = this.createTabButton(tab);
      const mBtn = this.createTabButton(tab);
      desktopTabs.appendChild(dBtn);
      mobileNav.appendChild(mBtn);
      this.desktopTabBtns.set(tab.id, dBtn);
      this.mobileTabBtns.set(tab.id, mBtn);
    }

    this.panelScroll = document.createElement('div');
    this.panelScroll.className = 'panel-scroll';

    sidePane.append(desktopTabs, this.panelScroll);
    workspace.append(stagePane, sidePane);
    this.gameShell.append(hudBar, this.deficitBanner, workspace, mobileNav);

    // Modal & Toast containers
    this.modalRoot = document.createElement('div');
    this.modalRoot.className = 'modal-backdrop hidden';
    this.toastStack = document.createElement('div');
    this.toastStack.className = 'toast-stack';

    this.root.append(this.startScreen, this.gameShell, this.modalRoot, this.toastStack);

    this.canvas.addEventListener('pointerdown', (ev: PointerEvent) => {
      this.handlers.onWorkClick('canvas', ev.clientX, ev.clientY);
    });
  }

  private createTabButton(tab: { id: TabId; icon: string; label: string }): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.dataset['tab'] = tab.id;
    btn.innerHTML = `<span class="tab-ico">${tab.icon}</span><span>${tab.label}</span>`;
    if (tab.id === 'upgrade') {
      const badge = document.createElement('span');
      badge.className = 'tab-badge hidden';
      badge.textContent = '0';
      btn.appendChild(badge);
      this.upgradeBadges.push(badge);
    }
    if (tab.id === 'divisi') {
      const badge = document.createElement('span');
      badge.className = 'tab-badge hidden';
      badge.textContent = '!';
      btn.appendChild(badge);
      this.divisiBadges.push(badge);
    }
    btn.addEventListener('click', () => {
      this.handlers.onSwitchTab(tab.id);
    });
    return btn;
  }

  private buildStartScreen(container: HTMLElement): {
    nameInput: HTMLInputElement;
    startBtn: HTMLButtonElement;
  } {
    const header = document.createElement('div');
    header.className = 'start-header';
    header.innerHTML = `
      <h1 class="brand-badge">CORPONAUT</h1>
      <p class="start-subtitle">Pilih 1 dari 12 sektor bisnis untuk merintis perusahaan pertamamu</p>
    `;

    const scroll = document.createElement('div');
    scroll.className = 'start-scroll';
    const grid = document.createElement('div');
    grid.className = 'category-grid';

    for (const cat of BUSINESS_CATEGORIES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'cat-card';
      card.style.setProperty('--card-theme', cat.warnaTema);
      card.style.setProperty('--card-accent', cat.warnaAksen);
      card.dataset['categoryId'] = cat.id;

      card.innerHTML = `
        <div class="cat-card-top">
          <div class="cat-icon">${cat.ikon}</div>
          <div class="cat-title-wrap">
            <div class="cat-name">${cat.nama}</div>
            <div class="cat-example">${cat.namaPerusahaanContoh}</div>
          </div>
        </div>
        <div class="cat-product">Produk awal: <strong>${cat.produkAwal}</strong></div>
        <div class="cat-bonus">✨ ${cat.bonusPasif.deskripsi}</div>
      `;

      card.addEventListener('click', () => {
        this.selectStartCategory(cat.id, true);
      });

      this.categoryCardMap.set(cat.id, card);
      grid.appendChild(card);
    }

    scroll.appendChild(grid);

    const footer = document.createElement('div');
    footer.className = 'start-footer';
    const inner = document.createElement('div');
    inner.className = 'start-footer-inner';

    const nameGroup = document.createElement('div');
    nameGroup.className = 'start-name-group';
    const label = document.createElement('label');
    label.className = 'start-name-label';
    label.htmlFor = 'start-company-name';
    label.textContent = 'Nama Perusahaanmu';

    const nameInput = document.createElement('input');
    nameInput.id = 'start-company-name';
    nameInput.type = 'text';
    nameInput.maxLength = 32;
    nameInput.className = 'pixel-input';
    nameInput.placeholder = 'Masukkan nama perusahaan...';

    nameGroup.append(label, nameInput);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-primary';
    startBtn.textContent = '🚀 Mulai Perusahaan';
    startBtn.addEventListener('click', () => {
      this.handlers.onSelectStartCompany(this.selectedStartCategory, nameInput.value);
    });

    nameInput.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') {
        this.handlers.onSelectStartCompany(this.selectedStartCategory, nameInput.value);
      }
    });

    inner.append(nameGroup, startBtn);
    footer.appendChild(inner);
    container.append(header, scroll, footer);

    queueMicrotask(() => {
      this.selectStartCategory('retail', true);
    });

    return { nameInput, startBtn };
  }

  private selectStartCategory(catId: CategoryId, updateNamePlaceholder: boolean): void {
    this.selectedStartCategory = catId;
    const cat = BUSINESS_CATEGORIES.find((c) => c.id === catId);
    for (const [id, el] of this.categoryCardMap.entries()) {
      el.classList.toggle('selected', id === catId);
    }
    if (cat) {
      document.documentElement.style.setProperty('--theme', cat.warnaTema);
      document.documentElement.style.setProperty('--accent', cat.warnaAksen);
      if (updateNamePlaceholder) {
        this.nameInput.value = cat.namaPerusahaanContoh;
      }
      this.startConfirmBtn.textContent = `🚀 Mulai ${cat.nama}`;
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
    this.renderedTab = null;
    this.refreshAll(state);
  }

  public applyTheme(state: GameState): void {
    const cat = getCategory(state);
    const theme = cat?.warnaTema ?? '#3b82f6';
    const accent = cat?.warnaAksen ?? '#93c5fd';
    document.documentElement.style.setProperty('--theme', theme);
    document.documentElement.style.setProperty('--accent', accent);
  }

  public setLastSavedTimestamp(date: Date): void {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    this.lastSavedDisplay = `${hh}:${mm}:${ss}`;
    if (this.saveStatusEl) {
      this.saveStatusEl.textContent = `Terakhir tersimpan: ${this.lastSavedDisplay}`;
    }
  }

  public forceRebuildPanel(state: GameState): void {
    this.renderedTab = null;
    this.refreshAll(state);
  }

  public refreshAll(state: GameState): void {
    if (!state.started) {
      return;
    }

    const cat = getCategory(state);
    const statement = getIncomeStatement(state);
    const clickVal = getBaseClickValue(state);
    const staffCount = getTotalStaffCount(state);
    const metrics = getDivisionMetrics(state);
    const unlockedDivs = getUnlockedDivisionCount(state);

    // Persistent HUD
    this.hudCatIcon.textContent = cat?.ikon ?? '🏢';
    this.hudCompanyName.textContent = state.companyName;
    this.hudCompanyCat.textContent = `${cat?.nama ?? '-'} • ${unlockedDivs}/10 Divisi`;
    this.hudMoney.textContent = formatRupiah(state.money);
    this.hudMoneyPill.classList.toggle('hud-pill-deficit', state.isDeficit);
    this.hudMoney.classList.toggle('hud-value-deficit', state.isDeficit);

    if (statement.isNetNegative) {
      this.hudCps.textContent = `-${formatCps(statement.netPerDay)}`;
      this.hudCps.classList.add('hud-value-deficit');
    } else {
      this.hudCps.textContent = formatCps(statement.netPerDay);
      this.hudCps.classList.remove('hud-value-deficit');
    }

    this.hudLevel.textContent = `Lv. ${state.companyLevel}`;
    this.hudRep.textContent = `★ ${state.reputation}`;
    this.hudDate.textContent = formatInGameDate(state.inGameDays);

    if (state.isDeficit) {
      this.deficitBanner.classList.remove('hidden');
      this.deficitBannerText.innerHTML = `⚠️ <strong>DEFISIT KAS!</strong> Biaya operasional (${formatOpexPerDay(statement.totalOpexPerDay)}) melebihi pemasukan. Uang berhenti di Rp 0 — klik KERJA, rekrut tim, atau upgrade FAT!`;
    } else {
      this.deficitBanner.classList.add('hidden');
    }

    this.stageProductChip.innerHTML = `Produk: <strong>${this.escapeHtml(cat?.produkAwal ?? '-')}</strong>`;
    this.stageStaffChip.innerHTML = `Tim: <strong>${staffCount}/${metrics.sarprasCapacity}</strong>`;
    this.btnWorkSub.textContent = `+${formatRupiah(clickVal)}`;

    for (const tab of TABS) {
      this.desktopTabBtns.get(tab.id)?.classList.toggle('active', state.activeTab === tab.id);
      this.mobileTabBtns.get(tab.id)?.classList.toggle('active', state.activeTab === tab.id);
    }

    // Upgrade affordable badge
    let affordableUpgrades = 0;
    for (const upg of UPGRADES) {
      if (!state.purchasedUpgrades[upg.id] && isUpgradeUnlocked(state, upg) && canAfford(state.money, getUpgradeCost(upg))) {
        affordableUpgrades += 1;
      }
    }
    for (const badge of this.upgradeBadges) {
      if (affordableUpgrades > 0) {
        badge.textContent = String(affordableUpgrades);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    // Divisi alert badge (Sarpras overload / HCGA low / Deficit)
    const hasDivAlert = state.isDeficit || metrics.sarprasWarning || metrics.hcgaWarning;
    for (const badge of this.divisiBadges) {
      badge.classList.toggle('hidden', !hasDivAlert);
    }

    // Structural keys so DOM only rebuilds when structure changes
    const unlockedKey = GENERATORS.map((g) => (state.unlockedGenerators[g.id] ? '1' : '0')).join('') + `:${state.buyMode}`;
    const upgradeKey = UPGRADES.map((u) => (state.purchasedUpgrades[u.id] ? '2' : isUpgradeUnlocked(state, u) ? '1' : '0')).join('');
    const divKey =
      DIVISIONS.map((d) => `${state.divisions[d.id].unlocked ? 1 : 0}`).join('') +
      `:${state.selectedDivisionId}:${this.openTooltipDivId ?? ''}:${Object.keys(state.unlockedProducts).length}`;
    const compSubKey = state.companySubTab;

    if (this.renderedTab !== state.activeTab) {
      this.buildActiveTab(state);
      this.renderedTab = state.activeTab;
      this.renderedUnlockedKey = unlockedKey;
      this.renderedUpgradeKey = upgradeKey;
      this.renderedDivisionKey = divKey;
      this.renderedCompanySubKey = compSubKey;
    } else if (state.activeTab === 'tim' && this.renderedUnlockedKey !== unlockedKey) {
      this.buildActiveTab(state);
      this.renderedUnlockedKey = unlockedKey;
    } else if (state.activeTab === 'upgrade' && this.renderedUpgradeKey !== upgradeKey) {
      this.buildActiveTab(state);
      this.renderedUpgradeKey = upgradeKey;
    } else if (state.activeTab === 'divisi' && this.renderedDivisionKey !== divKey) {
      this.buildActiveTab(state);
      this.renderedDivisionKey = divKey;
    } else if (state.activeTab === 'perusahaan' && this.renderedCompanySubKey !== compSubKey) {
      this.buildActiveTab(state);
      this.renderedCompanySubKey = compSubKey;
    }

    this.updateActiveTabInPlace(state);
  }

  private buildActiveTab(state: GameState): void {
    this.panelScroll.innerHTML = '';
    this.generatorRefs.clear();
    this.upgradeRefs.clear();
    this.achievementRefs.clear();
    this.divisionRefs = null;
    this.companyStatsRefs = null;
    this.saveStatusEl = null;

    switch (state.activeTab) {
      case 'tim':
        this.buildTimTab(state);
        break;
      case 'divisi':
        this.buildDivisiTab(state);
        break;
      case 'upgrade':
        this.buildUpgradeTab(state);
        break;
      case 'perusahaan':
        this.buildPerusahaanTab(state);
        break;
      case 'pengaturan':
        this.buildPengaturanTab(state);
        break;
    }
  }

  private buildTimTab(state: GameState): void {
    const headerRow = document.createElement('div');
    headerRow.className = 'panel-header-row';

    const titleWrap = document.createElement('div');
    titleWrap.innerHTML = `
      <h2 class="panel-title">Rekrut Tim</h2>
      <p class="panel-sub">Bangun tim untuk menghasilkan uang otomatis</p>
    `;

    const buyGroup = document.createElement('div');
    buyGroup.className = 'buy-mode-group';
    buyGroup.setAttribute('role', 'group');
    buyGroup.setAttribute('aria-label', 'Jumlah beli sekaligus');

    const modes: readonly BuyMode[] = [1, 10, 100];
    for (const mode of modes) {
      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.className = `buy-mode-btn ${state.buyMode === mode ? 'active' : ''}`;
      mBtn.textContent = `x${mode}`;
      mBtn.addEventListener('click', () => {
        this.handlers.onChangeBuyMode(mode);
      });
      buyGroup.appendChild(mBtn);
    }

    headerRow.append(titleWrap, buyGroup);
    this.panelScroll.appendChild(headerRow);

    const list = document.createElement('div');
    list.className = 'gen-list';

    for (const def of GENERATORS) {
      if (!state.unlockedGenerators[def.id]) {
        continue;
      }

      const card = document.createElement('article');
      card.className = 'gen-card';
      card.innerHTML = `
        <div class="gen-top">
          <div class="gen-ico">${def.ikon}</div>
          <div class="gen-info">
            <div class="gen-name-row">
              <span class="gen-name">${def.nama}</span>
              <span class="gen-owned" data-ref="owned">0</span>
            </div>
            <div class="gen-role">${def.peran}</div>
          </div>
        </div>
        <div class="gen-metrics">
          <span data-ref="unit">+Rp 0/dtk per orang</span>
          <span class="gen-total-cps" data-ref="total">Total: Rp 0/dtk</span>
        </div>
        <div class="gen-bottom">
          <div class="progress-track"><div class="progress-fill" data-ref="bar"></div></div>
          <button type="button" class="btn-buy" data-ref="buy">Beli x${state.buyMode}</button>
        </div>
      `;

      const ownedEl = card.querySelector('[data-ref="owned"]') as HTMLElement;
      const unitCpsEl = card.querySelector('[data-ref="unit"]') as HTMLElement;
      const totalCpsEl = card.querySelector('[data-ref="total"]') as HTMLElement;
      const progressEl = card.querySelector('[data-ref="bar"]') as HTMLElement;
      const buyBtn = card.querySelector('[data-ref="buy"]') as HTMLButtonElement;

      buyBtn.addEventListener('click', () => {
        this.handlers.onBuyGenerator(def.id);
      });

      this.generatorRefs.set(def.id, {
        card,
        ownedEl,
        unitCpsEl,
        totalCpsEl,
        progressEl,
        buyBtn,
      });

      list.appendChild(card);
    }

    const nextLocked = getNextLockedGenerator(state);
    if (nextLocked) {
      const note = document.createElement('div');
      note.className = 'next-unlock-note';
      note.innerHTML = `🔒 Jabatan berikutnya (<strong>${nextLocked.nama}</strong>) terbuka bertahap saat total pendapatan mendekati <strong>${formatRupiah(getGeneratorCost(state, nextLocked.id, 1).mul(0.5))}</strong>.`;
      list.appendChild(note);
    }

    this.panelScroll.appendChild(list);
  }

  private buildDivisiTab(state: GameState): void {
    const header = document.createElement('div');
    header.innerHTML = `
      <h2 class="panel-title">10 Divisi Perusahaan</h2>
      <p class="panel-sub">Terbuka bertahap per Level Perusahaan • Kelola operasional & sinergi</p>
    `;
    this.panelScroll.appendChild(header);

    // Summary Strip
    const summaryStrip = document.createElement('div');
    summaryStrip.className = 'div-summary-strip';
    summaryStrip.innerHTML = `
      <div class="div-summary-cell">
        <div class="stat-box-label">Terbuka</div>
        <div class="stat-box-val" data-ref="sumUnlocked">1/10</div>
      </div>
      <div class="div-summary-cell">
        <div class="stat-box-label">Biaya Ops/Hari</div>
        <div class="stat-box-val ledger-neg" data-ref="sumOpex">Rp 0/hari</div>
      </div>
      <div class="div-summary-cell">
        <div class="stat-box-label">Pengali Divisi</div>
        <div class="stat-box-val ledger-pos" data-ref="sumEff">100%</div>
      </div>
    `;
    const summaryUnlockedEl = summaryStrip.querySelector('[data-ref="sumUnlocked"]') as HTMLElement;
    const summaryOpexEl = summaryStrip.querySelector('[data-ref="sumOpex"]') as HTMLElement;
    const summaryEffEl = summaryStrip.querySelector('[data-ref="sumEff"]') as HTMLElement;
    this.panelScroll.appendChild(summaryStrip);

    // 10-Division Selector Grid
    const selectorGrid = document.createElement('div');
    selectorGrid.className = 'div-selector-grid';
    const chipEls = new Map<DivisionId, { btn: HTMLButtonElement; lvEl: HTMLElement; warnEl: HTMLElement }>();

    for (const def of DIVISIONS) {
      const ds = state.divisions[def.id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `div-chip ${ds.unlocked ? '' : 'locked'} ${state.selectedDivisionId === def.id ? 'selected' : ''}`;
      btn.style.setProperty('--div-color', def.warna);
      btn.dataset['divisionId'] = def.id;
      btn.innerHTML = `
        <span class="div-chip-ico">${def.ikon}</span>
        <div class="div-chip-meta">
          <div class="div-chip-name">${def.singkatan}</div>
          <div class="div-chip-lv" data-ref="lv">${ds.unlocked ? `Lv.${ds.level} • ${ds.staff} org` : `🔒 Lv. ${def.unlockLevel}`}</div>
        </div>
        <span class="div-chip-warn hidden" data-ref="warn">!</span>
      `;
      btn.addEventListener('click', () => {
        this.handlers.onSelectDivision(def.id);
      });

      const lvEl = btn.querySelector('[data-ref="lv"]') as HTMLElement;
      const warnEl = btn.querySelector('[data-ref="warn"]') as HTMLElement;
      chipEls.set(def.id, { btn, lvEl, warnEl });
      selectorGrid.appendChild(btn);
    }

    this.panelScroll.appendChild(selectorGrid);

    // Dedicated Panel for Selected Division
    const selId = state.selectedDivisionId;
    const def = DIVISION_MAP[selId];
    const ds = state.divisions[selId];
    const tooltipOpen = this.openTooltipDivId === selId;

    const detailPanel = document.createElement('section');
    detailPanel.className = 'div-detail-panel';
    detailPanel.style.setProperty('--div-color', def.warna);

    const head = document.createElement('div');
    head.className = 'div-detail-head';
    head.innerHTML = `
      <div class="gen-top" style="min-width:0;">
        <div class="gen-ico" style="border-color:${def.warna}">${def.ikon}</div>
        <div class="gen-info">
          <div class="gen-name">${def.nama}</div>
          <div class="gen-role">${def.ruangLingkup}</div>
        </div>
      </div>
      <button type="button" class="btn-info-pill ${tooltipOpen ? 'open' : ''}" data-ref="toggleInfo" aria-expanded="${tooltipOpen}">ℹ️ Fungsi</button>
    `;

    const infoBtn = head.querySelector('[data-ref="toggleInfo"]') as HTMLButtonElement;
    infoBtn.addEventListener('click', () => {
      this.openTooltipDivId = this.openTooltipDivId === selId ? null : selId;
      this.forceRebuildPanel(state);
    });

    detailPanel.appendChild(head);

    // Educational Tooltip Box (accessible by tap/click, never hover-only!)
    if (tooltipOpen) {
      const tipBox = document.createElement('div');
      tipBox.className = 'edu-tooltip-box';
      tipBox.innerHTML = `
        <div><strong>📘 Edukasi Bisnis — Apa fungsi divisi ini?</strong><br/>${this.escapeHtml(def.tooltipEdukasi)}</div>
        <div><strong>🔗 Sinergi Antar Divisi:</strong><br/>${this.escapeHtml(def.sinergiInfo)}</div>
      `;
      detailPanel.appendChild(tipBox);
    }

    let upgradeBtn: HTMLButtonElement | null = null;
    let hireBtn: HTMLButtonElement | null = null;
    let levelValEl: HTMLElement | null = null;
    let staffValEl: HTMLElement | null = null;
    let opexValEl: HTMLElement | null = null;
    let effectValEl: HTMLElement | null = null;
    let specialContainer: HTMLElement | null = null;
    const rndButtons = new Map<string, HTMLButtonElement>();

    if (!ds.unlocked) {
      const lockBox = document.createElement('div');
      lockBox.className = 'next-unlock-note';
      lockBox.innerHTML = `
        🔒 Divisi <strong>${def.nama}</strong> terbuka otomatis saat mencapai <strong>Level Perusahaan ${def.unlockLevel}</strong> (saat ini Lv. ${state.companyLevel}).<br/>
        <span style="display:block; margin-top:4px; color:#cbd5e1;">Ringkasan: ${def.ringkasan}</span>
        <span style="display:block; margin-top:4px; color:var(--accent);">Sinergi: ${def.sinergiInfo}</span>
      `;
      detailPanel.appendChild(lockBox);
    } else {
      // Live 4-box stats for this division
      const stats = document.createElement('div');
      stats.className = 'stat-grid';
      stats.innerHTML = `
        <div class="stat-box">
          <div class="stat-box-label">Level Divisi</div>
          <div class="stat-box-val" data-ref="divLv">Lv. ${ds.level}</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">Karyawan Divisi</div>
          <div class="stat-box-val" data-ref="divStaff">${ds.staff} orang</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">Biaya Ops / Hari</div>
          <div class="stat-box-val ledger-neg" data-ref="divOpex">Rp 0/hari</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">Efek Ekonomi</div>
          <div class="stat-box-val ledger-pos" data-ref="divEffect">-</div>
        </div>
      `;

      levelValEl = stats.querySelector('[data-ref="divLv"]') as HTMLElement;
      staffValEl = stats.querySelector('[data-ref="divStaff"]') as HTMLElement;
      opexValEl = stats.querySelector('[data-ref="divOpex"]') as HTMLElement;
      effectValEl = stats.querySelector('[data-ref="divEffect"]') as HTMLElement;
      detailPanel.appendChild(stats);

      // Action buttons: Upgrade Division + Hire Division Staff
      const actionGrid = document.createElement('div');
      actionGrid.className = 'div-action-grid';

      upgradeBtn = document.createElement('button');
      upgradeBtn.type = 'button';
      upgradeBtn.className = 'btn-buy div-action-btn';
      upgradeBtn.innerHTML = `<span>⬆️ Upgrade Lv.${ds.level + 1}</span><small data-ref="cost">Rp 0</small>`;
      upgradeBtn.addEventListener('click', () => {
        this.handlers.onUpgradeDivision(selId);
      });

      hireBtn = document.createElement('button');
      hireBtn.type = 'button';
      hireBtn.className = 'btn-buy div-action-btn';
      hireBtn.innerHTML = `<span>👤 Rekrut Staf Divisi</span><small data-ref="cost">Rp 0</small>`;
      hireBtn.addEventListener('click', () => {
        this.handlers.onHireDivisionStaff(selId);
      });

      actionGrid.append(upgradeBtn, hireBtn);
      detailPanel.appendChild(actionGrid);

      // Dynamic Special Module container (Sarpras capacity, Admin project bar, FAT Income Statement, R&D Lab, HCGA gauge, Legal audit, etc.)
      specialContainer = document.createElement('div');
      specialContainer.className = 'card-list';
      detailPanel.appendChild(specialContainer);

      // Build static R&D product buttons so clicking never flickers!
      if (selId === 'rnd') {
        const labCard = document.createElement('div');
        labCard.className = 'info-card';
        labCard.innerHTML = `<div class="gen-name">🧪 Buka Produk Baru (Poin Riset)</div>`;
        for (const prod of RND_PRODUCTS) {
          const owned = Boolean(state.unlockedProducts[prod.id]);
          const row = document.createElement('div');
          row.className = 'setting-row';
          row.style.paddingTop = '6px';
          row.style.borderTop = '1px solid var(--border-pixel)';
          row.innerHTML = `
            <div style="min-width:0; flex:1;">
              <div class="gen-name" style="font-size:0.82rem;">${prod.ikon} ${prod.nama}</div>
              <div class="gen-role">${prod.deskripsi}</div>
            </div>
            <button type="button" class="btn-buy" style="min-width:86px; padding:6px 8px;" data-ref="rndBtn">${owned ? 'Terbuka' : `${prod.rpCost} RP`}</button>
          `;
          const rBtn = row.querySelector('[data-ref="rndBtn"]') as HTMLButtonElement;
          if (owned) {
            rBtn.disabled = true;
          } else {
            rBtn.addEventListener('click', () => {
              this.handlers.onUnlockRndProduct(prod.id);
            });
          }
          rndButtons.set(prod.id, rBtn);
          labCard.appendChild(row);
        }
        detailPanel.appendChild(labCard);
      }
    }

    this.panelScroll.appendChild(detailPanel);

    this.divisionRefs = {
      summaryUnlockedEl,
      summaryOpexEl,
      summaryEffEl,
      chipEls,
      upgradeBtn,
      hireBtn,
      levelValEl,
      staffValEl,
      opexValEl,
      effectValEl,
      specialContainer,
      rndButtons,
    };
  }

  private buildUpgradeTab(state: GameState): void {
    const header = document.createElement('div');
    header.innerHTML = `
      <h2 class="panel-title">Peningkatan Kantor</h2>
      <p class="panel-sub">Lipatgandakan produktivitas bos dan seluruh karyawan</p>
    `;
    this.panelScroll.appendChild(header);

    const list = document.createElement('div');
    list.className = 'card-list';

    let visibleCount = 0;
    for (const upg of UPGRADES) {
      const bought = Boolean(state.purchasedUpgrades[upg.id]);
      const unlocked = isUpgradeUnlocked(state, upg);
      if (!unlocked && !bought) {
        continue;
      }
      visibleCount += 1;

      const card = document.createElement('article');
      card.className = `info-card ${bought ? 'done' : ''}`;
      card.innerHTML = `
        <div class="gen-top">
          <div class="gen-ico">${upg.ikon}</div>
          <div class="gen-info">
            <div class="gen-name-row">
              <span class="gen-name">${upg.nama}</span>
              <span class="gen-owned" data-ref="status">${bought ? 'AKTIF' : `x${String(upg.multiplier).replace('.', ',')}`}</span>
            </div>
            <div class="gen-role">${upg.deskripsi}</div>
          </div>
        </div>
        <div class="gen-bottom">
          <div style="flex:1; font-size:0.74rem; color:var(--text-muted)">${bought ? '✅ Peningkatan sudah diterapkan' : 'Peningkatan permanen'}</div>
          <button type="button" class="btn-buy" data-ref="buy">${bought ? 'Dimiliki' : formatRupiah(getUpgradeCost(upg))}</button>
        </div>
      `;

      const buyBtn = card.querySelector('[data-ref="buy"]') as HTMLButtonElement;
      const statusEl = card.querySelector('[data-ref="status"]') as HTMLElement;

      if (bought) {
        buyBtn.disabled = true;
      } else {
        buyBtn.addEventListener('click', () => {
          this.handlers.onBuyUpgrade(upg.id);
        });
      }

      this.upgradeRefs.set(upg.id, { card, buyBtn, statusEl });
      list.appendChild(card);
    }

    if (visibleCount === 0) {
      const empty = document.createElement('div');
      empty.className = 'next-unlock-note';
      empty.innerHTML = `🔒 Peningkatan pertama akan terbuka setelah total pendapatan mencapai <strong>Rp 60</strong>. Terus klik meja bos atau tekan <strong>KERJA</strong>!`;
      list.appendChild(empty);
    } else if (getPurchasedUpgradeCount(state) < UPGRADES.length) {
      const hint = document.createElement('div');
      hint.className = 'next-unlock-note';
      hint.textContent = '✨ Peningkatan baru akan terbuka otomatis saat kamu merekrut lebih banyak tim dan menaikkan pendapatan.';
      list.appendChild(hint);
    }

    this.panelScroll.appendChild(list);
  }

  private buildPerusahaanTab(state: GameState): void {
    const unlockedAch = ACHIEVEMENTS.filter((a) => state.unlockedAchievements[a.id]).length;

    const subBar = document.createElement('div');
    subBar.className = 'subtab-bar';
    const profilBtn = document.createElement('button');
    profilBtn.type = 'button';
    profilBtn.className = `subtab-btn ${state.companySubTab === 'profil' ? 'active' : ''}`;
    profilBtn.textContent = '🏢 Profil & Statistik';
    profilBtn.addEventListener('click', () => this.handlers.onSwitchCompanySubTab('profil'));

    const achBtn = document.createElement('button');
    achBtn.type = 'button';
    achBtn.className = `subtab-btn ${state.companySubTab === 'pencapaian' ? 'active' : ''}`;
    achBtn.textContent = `🏆 Target (${unlockedAch}/${ACHIEVEMENTS.length})`;
    achBtn.addEventListener('click', () => this.handlers.onSwitchCompanySubTab('pencapaian'));

    subBar.append(profilBtn, achBtn);
    this.panelScroll.appendChild(subBar);

    if (state.companySubTab === 'pencapaian') {
      this.buildPencapaianSection(state);
      return;
    }

    const cat = getCategory(state);

    const idCard = document.createElement('div');
    idCard.className = 'info-card';
    idCard.innerHTML = `
      <div class="gen-top">
        <div class="gen-ico" style="border-color:var(--theme)">${cat?.ikon ?? '🏢'}</div>
        <div class="gen-info">
          <div class="gen-name">${this.escapeHtml(cat?.nama ?? '-')}</div>
          <div class="gen-role">Produk awal: <strong>${this.escapeHtml(cat?.produkAwal ?? '-')}</strong></div>
        </div>
      </div>
      <div class="cat-bonus" style="border-left-color:var(--theme)">✨ Bonus Pasif: ${this.escapeHtml(cat?.bonusPasif.deskripsi ?? '-')}</div>
      <div class="setting-row" style="margin-top:2px;">
        <input type="text" maxlength="32" class="pixel-input" data-ref="renameInput" value="${this.escapeAttr(state.companyName)}" aria-label="Ubah nama perusahaan" />
        <button type="button" class="btn-secondary" data-ref="renameBtn">Simpan Nama</button>
      </div>
    `;

    const renameInput = idCard.querySelector('[data-ref="renameInput"]') as HTMLInputElement;
    const renameBtn = idCard.querySelector('[data-ref="renameBtn"]') as HTMLButtonElement;
    renameBtn.addEventListener('click', () => {
      this.handlers.onRenameCompany(renameInput.value);
    });
    renameInput.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') {
        this.handlers.onRenameCompany(renameInput.value);
      }
    });

    const levelCard = document.createElement('div');
    levelCard.className = 'info-card';
    levelCard.innerHTML = `
      <div class="gen-name-row">
        <span class="gen-name" data-ref="levelText">Level Perusahaan 1</span>
        <span class="gen-owned" data-ref="repBonus">Bonus Reputasi +0%</span>
      </div>
      <div class="progress-track"><div class="progress-fill ready" data-ref="levelBar"></div></div>
      <div class="panel-sub" data-ref="levelNext">Target level berikutnya: Rp 1,00 rb</div>
    `;

    const statsGrid = document.createElement('div');
    statsGrid.className = 'stat-grid';
    statsGrid.innerHTML = `
      <div class="stat-box">
        <div class="stat-box-label">Total Pendapatan</div>
        <div class="stat-box-val" data-ref="totalEarned">Rp 0</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Biaya Ops / Hari</div>
        <div class="stat-box-val ledger-neg" data-ref="dailyOpex">Rp 0/hari</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Uang per Klik</div>
        <div class="stat-box-val" data-ref="clickPower">Rp 10</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Total Klik Kerja</div>
        <div class="stat-box-val" data-ref="totalClicks">0</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Total Karyawan</div>
        <div class="stat-box-val" data-ref="totalStaff">0</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Lama Beroperasi</div>
        <div class="stat-box-val" data-ref="daysActive">Hari ke-1</div>
      </div>
    `;

    this.companyStatsRefs = {
      levelText: levelCard.querySelector('[data-ref="levelText"]') as HTMLElement,
      levelBar: levelCard.querySelector('[data-ref="levelBar"]') as HTMLElement,
      levelNext: levelCard.querySelector('[data-ref="levelNext"]') as HTMLElement,
      repBonus: levelCard.querySelector('[data-ref="repBonus"]') as HTMLElement,
      totalEarned: statsGrid.querySelector('[data-ref="totalEarned"]') as HTMLElement,
      dailyOpex: statsGrid.querySelector('[data-ref="dailyOpex"]') as HTMLElement,
      clickPower: statsGrid.querySelector('[data-ref="clickPower"]') as HTMLElement,
      totalClicks: statsGrid.querySelector('[data-ref="totalClicks"]') as HTMLElement,
      totalStaff: statsGrid.querySelector('[data-ref="totalStaff"]') as HTMLElement,
      daysActive: statsGrid.querySelector('[data-ref="daysActive"]') as HTMLElement,
    };

    this.panelScroll.append(idCard, levelCard, statsGrid);
  }

  private buildPencapaianSection(state: GameState): void {
    const note = document.createElement('p');
    note.className = 'panel-sub';
    note.textContent = 'Setiap pencapaian menambah Reputasi (+2% semua pendapatan per poin).';
    this.panelScroll.appendChild(note);

    const list = document.createElement('div');
    list.className = 'card-list';

    for (const ach of ACHIEVEMENTS) {
      const done = Boolean(state.unlockedAchievements[ach.id]);
      const ratio = getAchievementProgress(state, ach);
      const pct = Math.round(ratio * 100);

      const card = document.createElement('article');
      card.className = `info-card ${done ? 'done' : ''}`;
      card.innerHTML = `
        <div class="gen-top">
          <div class="gen-ico">${ach.ikon}</div>
          <div class="gen-info">
            <div class="gen-name-row">
              <span class="gen-name">${ach.nama}</span>
              <span class="gen-owned">${done ? '✅ Selesai' : `+★ ${ach.repReward}`}</span>
            </div>
            <div class="gen-role">${ach.deskripsi}</div>
          </div>
        </div>
        <div class="gen-bottom">
          <div class="progress-track">
            <div class="progress-fill ${done ? 'ready' : ''}" data-ref="achBar" style="width:${pct}%"></div>
          </div>
          <span data-ref="achPct" style="font-family:var(--font-mono); font-size:0.75rem; font-weight:800; color:${done ? 'var(--money-green)' : 'var(--text-muted)'}">${pct}%</span>
        </div>
      `;
      const barEl = card.querySelector('[data-ref="achBar"]') as HTMLElement;
      const pctEl = card.querySelector('[data-ref="achPct"]') as HTMLElement;
      this.achievementRefs.set(ach.id, { barEl, pctEl });
      list.appendChild(card);
    }

    this.panelScroll.appendChild(list);
  }

  private buildPengaturanTab(state: GameState): void {
    const header = document.createElement('div');
    header.innerHTML = `
      <h2 class="panel-title">Pengaturan & Simpanan</h2>
      <p class="panel-sub">Simpan otomatis tiap 5 detik ke IndexedDB • Format Save Versi ${state.saveVersion}</p>
    `;
    this.panelScroll.appendChild(header);

    const saveCard = document.createElement('div');
    saveCard.className = 'info-card';
    saveCard.innerHTML = `
      <div class="setting-row">
        <div>
          <div class="gen-name">Penyimpanan Otomatis (v2)</div>
          <div class="gen-role" data-ref="saveStatus">Terakhir tersimpan: ${this.lastSavedDisplay}</div>
        </div>
        <button type="button" class="btn-secondary" data-ref="saveNow">💾 Simpan</button>
      </div>
      <div class="panel-sub">Kompatibel migrasi otomatis dari save versi 1. Pendapatan offline aktif hingga maksimal 8 jam.</div>
    `;
    this.saveStatusEl = saveCard.querySelector('[data-ref="saveStatus"]') as HTMLElement;
    const saveNowBtn = saveCard.querySelector('[data-ref="saveNow"]') as HTMLButtonElement;
    saveNowBtn.addEventListener('click', () => {
      this.handlers.onManualSave();
    });

    const perfCard = document.createElement('div');
    perfCard.className = 'info-card';
    perfCard.innerHTML = `
      <div class="setting-row">
        <div>
          <div class="gen-name">Partikel Uang Klik</div>
          <div class="gen-role">Tampilkan lembaran uang & koin pixel melayang saat klik</div>
        </div>
        <button type="button" class="btn-secondary" data-ref="toggleParticles">${state.enableParticles ? 'Aktif' : 'Nonaktif'}</button>
      </div>
    `;
    const toggleBtn = perfCard.querySelector('[data-ref="toggleParticles"]') as HTMLButtonElement;
    toggleBtn.addEventListener('click', () => {
      this.handlers.onToggleParticles();
    });

    const fmtCard = document.createElement('div');
    fmtCard.className = 'info-card';
    fmtCard.innerHTML = `
      <div class="gen-name">Format Angka Indonesia</div>
      <div class="gen-role">rb (ribu) • jt (juta) • M (miliar) • T (triliun) • Ku (kuadriliun) • Ki (kuintiliun) • Sk • Sp • dst.</div>
    `;

    const resetCard = document.createElement('div');
    resetCard.className = 'info-card';
    resetCard.innerHTML = `
      <div class="setting-row">
        <div>
          <div class="gen-name">Mulai Ulang / Ganti Sektor</div>
          <div class="gen-role">Hapus progres saat ini dan pilih ulang 1 dari 12 kategori bisnis</div>
        </div>
        <button type="button" class="btn-danger" data-ref="resetBtn">🔄 Reset</button>
      </div>
    `;
    const resetBtn = resetCard.querySelector('[data-ref="resetBtn"]') as HTMLButtonElement;
    resetBtn.addEventListener('click', () => {
      this.showResetConfirmModal();
    });

    this.panelScroll.append(saveCard, perfCard, fmtCard, resetCard);
  }

  private updateActiveTabInPlace(state: GameState): void {
    if (state.activeTab === 'tim') {
      for (const def of GENERATORS) {
        const refs = this.generatorRefs.get(def.id);
        if (!refs) continue;
        const owned = state.generators[def.id];
        const unitCps = getGeneratorUnitCps(state, def.id);
        const totalCps = getGeneratorTotalCps(state, def.id);
        const cost = getGeneratorCost(state, def.id, state.buyMode);
        const affordable = canAfford(state.money, cost);

        let ratio = 0;
        if (cost.gt(0)) {
          const r = state.money.div(cost).toNumber();
          ratio = Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : affordable ? 1 : 0;
        }

        refs.ownedEl.textContent = `${owned} org`;
        refs.unitCpsEl.textContent = `+${formatCps(unitCps)} / org`;
        refs.totalCpsEl.textContent = `Total: ${formatCps(totalCps)}`;
        refs.progressEl.style.width = `${Math.round(ratio * 100)}%`;
        refs.progressEl.classList.toggle('ready', affordable);
        refs.card.classList.toggle('affordable', affordable);
        refs.buyBtn.disabled = !affordable;
        refs.buyBtn.textContent = `x${state.buyMode} • ${formatRupiah(cost)}`;
      }
      return;
    }

    if (state.activeTab === 'divisi' && this.divisionRefs) {
      this.updateDivisiTabInPlace(state, this.divisionRefs);
      return;
    }

    if (state.activeTab === 'upgrade') {
      for (const upg of UPGRADES) {
        const refs = this.upgradeRefs.get(upg.id);
        if (!refs) continue;
        const bought = Boolean(state.purchasedUpgrades[upg.id]);
        if (bought) {
          refs.buyBtn.disabled = true;
          refs.buyBtn.textContent = 'Dimiliki';
          continue;
        }
        const affordable = canAfford(state.money, getUpgradeCost(upg));
        refs.buyBtn.disabled = !affordable;
        refs.card.classList.toggle('affordable', affordable);
      }
      return;
    }

    if (state.activeTab === 'perusahaan') {
      if (state.companySubTab === 'pencapaian') {
        for (const ach of ACHIEVEMENTS) {
          const refs = this.achievementRefs.get(ach.id);
          if (!refs) continue;
          const done = Boolean(state.unlockedAchievements[ach.id]);
          const pct = Math.round(getAchievementProgress(state, ach) * 100);
          refs.barEl.style.width = `${pct}%`;
          refs.barEl.classList.toggle('ready', done);
          refs.pctEl.textContent = `${pct}%`;
        }
        return;
      }

      if (this.companyStatsRefs) {
        const refs = this.companyStatsRefs;
        const repBonusPct = Math.round((getReputationMultiplier(state.reputation) - 1) * 100);
        const nextTarget = getNextLevelThreshold(state.companyLevel);
        const pct = Math.round(getLevelProgressRatio(state) * 100);

        refs.levelText.textContent = `Level Perusahaan ${state.companyLevel}`;
        refs.repBonus.textContent = `Bonus Reputasi +${repBonusPct}%`;
        refs.levelBar.style.width = `${pct}%`;
        refs.levelNext.textContent = `Target Level ${state.companyLevel + 1}: total pendapatan ${formatRupiah(nextTarget)} (${pct}%)`;
        refs.totalEarned.textContent = formatRupiah(state.totalEarned);
        refs.dailyOpex.textContent = formatOpexPerDay(getTotalDailyOpex(state));
        refs.clickPower.textContent = formatRupiah(getBaseClickValue(state));
        refs.totalClicks.textContent = formatNumberId(new Decimal(state.totalClicks));
        refs.totalStaff.textContent = `${getTotalStaffCount(state)} orang`;
        refs.daysActive.textContent = `Hari ke-${Math.floor(state.inGameDays) + 1}`;
      }
    }
  }

  private updateDivisiTabInPlace(state: GameState, refs: DivisionPanelRefs): void {
    const metrics = getDivisionMetrics(state);
    const totalOpex = getTotalDailyOpex(state);
    const unlockedCount = getUnlockedDivisionCount(state);

    refs.summaryUnlockedEl.textContent = `${unlockedCount}/10`;
    refs.summaryOpexEl.textContent = formatOpexPerDay(totalOpex);
    refs.summaryEffEl.textContent = `${Math.round(metrics.globalIncomeMult * 100)}%`;

    for (const def of DIVISIONS) {
      const chip = refs.chipEls.get(def.id);
      if (!chip) continue;
      const ds = state.divisions[def.id];
      chip.lvEl.textContent = ds.unlocked ? `Lv.${ds.level} • ${ds.staff} org` : `🔒 Lv. ${def.unlockLevel}`;
      const showWarn =
        (def.id === 'sarpras' && metrics.sarprasWarning) ||
        (def.id === 'hcga' && metrics.hcgaWarning) ||
        (def.id === 'fat' && state.isDeficit) ||
        (def.id === 'legal' && ds.unlocked && metrics.legalFineRiskPct >= 20);
      chip.warnEl.classList.toggle('hidden', !showWarn);
    }

    const selId = state.selectedDivisionId;
    const ds = state.divisions[selId];
    if (!ds.unlocked) return;

    const upgCost = getDivisionUpgradeCost(state, selId);
    const staffCost = getDivisionStaffCost(state, selId);
    const divOpex = getDivisionEffectiveOpexPerDay(state, selId);

    if (refs.levelValEl) refs.levelValEl.textContent = `Lv. ${ds.level}`;
    if (refs.staffValEl) refs.staffValEl.textContent = `${ds.staff} orang`;
    if (refs.opexValEl) refs.opexValEl.textContent = formatOpexPerDay(divOpex);

    if (refs.upgradeBtn) {
      refs.upgradeBtn.disabled = !canAfford(state.money, upgCost);
      const span = refs.upgradeBtn.querySelector('span');
      const small = refs.upgradeBtn.querySelector('small');
      if (span) span.textContent = `⬆️ Upgrade Lv.${ds.level + 1}`;
      if (small) small.textContent = formatRupiah(upgCost);
    }

    if (refs.hireBtn) {
      refs.hireBtn.disabled = !canAfford(state.money, staffCost);
      const small = refs.hireBtn.querySelector('small');
      if (small) small.textContent = formatRupiah(staffCost);
    }

    if (refs.effectValEl) {
      refs.effectValEl.textContent = this.formatDivisionEffectShort(selId, state, metrics);
    }

    // Update R&D product button affordability in-place
    if (selId === 'rnd') {
      for (const prod of RND_PRODUCTS) {
        const btn = refs.rndButtons.get(prod.id);
        if (!btn) continue;
        if (state.unlockedProducts[prod.id]) {
          btn.disabled = true;
          btn.textContent = 'Terbuka';
        } else {
          btn.disabled = state.researchPoints < prod.rpCost;
          btn.textContent = `${prod.rpCost} RP`;
        }
      }
    }

    if (refs.specialContainer) {
      refs.specialContainer.innerHTML = this.renderDivisionSpecialHtml(selId, state, metrics);
    }
  }

  private formatDivisionEffectShort(
    divId: DivisionId,
    state: GameState,
    m: ReturnType<typeof getDivisionMetrics>,
  ): string {
    switch (divId) {
      case 'sarpras': {
        const pct = Math.round((m.sarprasMultiplier - 1) * 100);
        return pct >= 0 ? `+${pct}% produktivitas` : `${pct}% (PENUH!)`;
      }
      case 'administrasi':
        return `${m.adminProjectDurationDays.toFixed(1).replace('.', ',')} hari/proyek`;
      case 'fat':
        return `Hemat ${m.fatLeakageReductionPct}% bocor`;
      case 'rnd':
        return `+${m.rpPerDay.toFixed(1).replace('.', ',')} RP/hari`;
      case 'ecommerce':
        return `+${Math.round((m.ecomIncomeMult - 1) * 100)}% omzet`;
      case 'hcga': {
        const pct = Math.round((m.hcgaMultiplier - 1) * 100);
        return `${m.hcgaSatisfaction}% (${pct >= 0 ? '+' : ''}${pct}%)`;
      }
      case 'retail_ops':
        return `+${Math.round((m.retailIncomeMult - 1) * 100)}% omzet`;
      case 'marketing':
        return `+${Math.round((m.marketingIncomeMult - 1) * 100)}% & ★/hari`;
      case 'it_system':
        return `+${Math.round((m.itGlobalMult - 1) * 100)}% & IT→Ecom`;
      case 'legal':
        return state.divisions.legal.unlocked ? `Risiko denda ${m.legalFineRiskPct}%` : '-';
    }
  }

  private renderDivisionSpecialHtml(
    divId: DivisionId,
    state: GameState,
    m: ReturnType<typeof getDivisionMetrics>,
  ): string {
    switch (divId) {
      case 'sarpras': {
        const pct = Math.min(100, Math.round((m.totalEmployees / Math.max(1, m.sarprasCapacity)) * 100));
        const warn = m.sarprasWarning
          ? `<div class="warn-banner danger">⚠️ <strong>PERINGATAN SARPRAS TERTINGGAL!</strong> Karyawan (${m.totalEmployees}) melebihi kapasitas kantor (${m.sarprasCapacity}). Produktivitas seluruh perusahaan turun ke <strong>${Math.round(m.sarprasMultiplier * 100)}%</strong>. Upgrade Sarpras atau tambah staf Sarpras!</div>`
          : `<div class="next-unlock-note" style="border-color:#16a34a88;">✅ Fasilitas kantor memadai (<strong>${m.totalEmployees}/${m.sarprasCapacity}</strong> kursi). Sinergi ke Retail Toko: <strong>+${Math.round((m.sarprasToRetailSynergyMult - 1) * 100)}%</strong>.</div>`;
        return `
          ${warn}
          <div class="ledger-table">
            <div class="ledger-row"><span>Kapasitas Ruang Kerja</span><span>${m.totalEmployees} / ${m.sarprasCapacity} org</span></div>
            <div class="progress-track" style="margin-top:3px;"><div class="progress-fill ${m.sarprasWarning ? '' : 'ready'}" style="width:${pct}%; background:${m.sarprasWarning ? '#ef4444' : 'var(--money-green)'}"></div></div>
          </div>
        `;
      }

      case 'administrasi': {
        const pct = Math.round(state.adminProjectProgress * 100);
        const gross = getTotalCps(state);
        const estReward = Decimal.max(new Decimal(250), gross.mul(12))
          .mul(1 + state.divisions.administrasi.level * 0.15)
          .mul(m.legalToAdminSynergyMult)
          .mul(m.hcgaMultiplier);
        return `
          <div class="ledger-table">
            <div class="ledger-row"><span>Persetujuan Proyek Berikutnya</span><span>${pct}%</span></div>
            <div class="progress-track"><div class="progress-fill ready" style="width:${pct}%"></div></div>
            <div class="ledger-row"><span>Kecepatan Persetujuan</span><span>${m.adminProjectDurationDays.toFixed(1).replace('.', ',')} hari/proyek</span></div>
            <div class="ledger-row"><span>Estimasi Bonus Proyek</span><span class="ledger-pos">+${formatRupiah(estReward)} & +★</span></div>
            <div class="ledger-row"><span>Proyek Disetujui</span><span>${state.adminProjectsCompleted} proyek</span></div>
            <div class="ledger-row"><span>Sinergi Legal → Proyek</span><span>+${Math.round((m.legalToAdminSynergyMult - 1) * 100)}%</span></div>
          </div>
        `;
      }

      case 'fat': {
        const st = getIncomeStatement(state);
        const leakPct = (m.opexLeakageRate * 100).toFixed(1).replace('.', ',');
        return `
          <div class="ledger-table">
            <div class="ledger-row" style="font-weight:900; color:var(--gold);"><span>📊 Laporan Laba-Rugi Sederhana</span><span>Per Hari</span></div>
            <div class="ledger-row"><span>Pendapatan Kotor</span><span class="ledger-pos">+${formatRupiah(st.grossPerDay)}</span></div>
            <div class="ledger-row"><span>Biaya Operasional Dasar</span><span class="ledger-neg">-${formatRupiah(st.baseOpexPerDay)}</span></div>
            <div class="ledger-row"><span>Kebocoran Biaya (${leakPct}%)</span><span class="ledger-neg">-${formatRupiah(st.leakagePerDay)}</span></div>
            <div class="ledger-row total">
              <span>${st.isNetNegative ? 'Rugi Bersih / Hari' : 'Laba Bersih / Hari'}</span>
              <span class="${st.isNetNegative ? 'ledger-neg' : 'ledger-pos'}">${st.isNetNegative ? '-' : '+'}${formatRupiah(st.netPerDay)}</span>
            </div>
            <div class="ledger-row"><span>Margin Laba</span><span class="${st.marginPct < 0 ? 'ledger-neg' : 'ledger-pos'}">${st.marginPct}%</span></div>
            <div class="ledger-row"><span>Status Arus Kas</span><span class="${state.isDeficit ? 'ledger-neg' : 'ledger-pos'}">${state.isDeficit ? 'DEFISIT (Kas Rp 0)' : 'SEHAT'}</span></div>
          </div>
        `;
      }

      case 'rnd': {
        const rpStr = Math.floor(state.researchPoints).toLocaleString('id-ID');
        return `
          <div class="ledger-table">
            <div class="ledger-row"><span>Saldo Poin Riset (RP)</span><span style="color:#c4b5fd; font-weight:900;">${rpStr} RP</span></div>
            <div class="ledger-row"><span>Produksi Riset</span><span>+${m.rpPerDay.toFixed(2).replace('.', ',')} RP/hari</span></div>
            <div class="ledger-row"><span>Sinergi IT → Kecepatan R&D</span><span>+${Math.round((m.itToRndSynergyMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Pengali Produk Riset Aktif</span><span class="ledger-pos">x${m.rndProductIncomeMult.toFixed(2).replace('.', ',')}</span></div>
          </div>
        `;
      }

      case 'ecommerce':
        return `
          <div class="ledger-table">
            <div class="ledger-row"><span>Kontribusi Penjualan Online</span><span class="ledger-pos">+${Math.round((m.ecomIncomeMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Sinergi IT & Sistem → E-Commerce</span><span style="color:#67e8f9;">x${m.itToEcomSynergyMult.toFixed(2).replace('.', ',')}</span></div>
            <div class="ledger-row"><span>Sinergi Marketing → E-Commerce</span><span style="color:#fde047;">x${m.mktToEcomSynergyMult.toFixed(2).replace('.', ',')}</span></div>
          </div>
        `;

      case 'hcga': {
        const warn = m.hcgaWarning
          ? `<div class="warn-banner danger">⚠️ <strong>HCGA RENDAH!</strong> Kepuasan karyawan (${m.hcgaSatisfaction}%) turun di bawah 70%, menurunkan kinerja <strong>SEMUA DIVISI</strong> menjadi ${Math.round(m.hcgaMultiplier * 100)}%. Upgrade HCGA segera!</div>`
          : `<div class="next-unlock-note" style="border-color:#16a34a88;">✅ Kepuasan tim sehat (<strong>${m.hcgaSatisfaction}%</strong>). Bonus ke semua divisi: <strong>+${Math.round((m.hcgaMultiplier - 1) * 100)}%</strong>.</div>`;
        return `
          ${warn}
          <div class="ledger-table">
            <div class="ledger-row"><span>Indeks Kepuasan Karyawan</span><span>${m.hcgaSatisfaction}%</span></div>
            <div class="progress-track"><div class="progress-fill ${m.hcgaWarning ? '' : 'ready'}" style="width:${m.hcgaSatisfaction}%; background:${m.hcgaWarning ? '#ef4444' : 'var(--money-green)'}"></div></div>
            <div class="ledger-row"><span>Diskon Biaya Rekrutmen</span><span class="ledger-pos">-${Math.round((1 - m.hcgaRecruitDiscount) * 100)}%</span></div>
          </div>
        `;
      }

      case 'retail_ops':
        return `
          <div class="ledger-table">
            <div class="ledger-row"><span>Bonus Omzet Cabang Fisik</span><span class="ledger-pos">+${Math.round((m.retailIncomeMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Bonus Nilai Klik Kerja</span><span class="ledger-pos">+${Math.round((m.retailClickMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Sinergi Sarpras → Toko</span><span>x${m.sarprasToRetailSynergyMult.toFixed(2).replace('.', ',')}</span></div>
            <div class="ledger-row"><span>Sinergi Marketing → Toko</span><span>x${m.mktToRetailSynergyMult.toFixed(2).replace('.', ',')}</span></div>
          </div>
        `;

      case 'marketing':
        return `
          <div class="ledger-table">
            <div class="ledger-row"><span>Bonus Omzet Kampanye</span><span class="ledger-pos">+${Math.round((m.marketingIncomeMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Reputasi Pasif</span><span style="color:#f472b6;">+${m.marketingRepPerDay.toFixed(2).replace('.', ',')} ★/hari</span></div>
            <div class="ledger-row"><span>Dorongan E-Commerce & Retail</span><span>+${Math.round((m.mktToEcomSynergyMult - 1) * 100)}%</span></div>
          </div>
        `;

      case 'it_system':
        return `
          <div class="ledger-table">
            <div class="ledger-row"><span>Otomatisasi Global</span><span class="ledger-pos">+${Math.round((m.itGlobalMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Sinergi ke E-Commerce</span><span style="color:#67e8f9;">+${Math.round((m.itToEcomSynergyMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Sinergi ke R&D (Kecepatan RP)</span><span style="color:#c4b5fd;">+${Math.round((m.itToRndSynergyMult - 1) * 100)}%</span></div>
          </div>
        `;

      case 'legal': {
        const daysLeft = Math.max(0, Math.ceil(LEGAL_AUDIT_INTERVAL_DAYS - state.legalAuditTimerDays));
        const warn =
          m.legalFineRiskPct >= 20
            ? `<div class="warn-banner">⚠️ Risiko denda audit masih <strong>${m.legalFineRiskPct}%</strong>. Upgrade Legal atau tambah staf Legal untuk menurunkannya hingga 0%!</div>`
            : `<div class="next-unlock-note" style="border-color:#16a34a88;">✅ Kepatuhan hukum sangat baik (risiko denda <strong>${m.legalFineRiskPct}%</strong>).</div>`;
        return `
          ${warn}
          <div class="ledger-table">
            <div class="ledger-row"><span>Bonus Nilai Kontrak Global</span><span class="ledger-pos">+${Math.round((m.legalGlobalMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Sinergi ke Proyek Administrasi</span><span>+${Math.round((m.legalToAdminSynergyMult - 1) * 100)}%</span></div>
            <div class="ledger-row"><span>Audit Berikutnya</span><span>${daysLeft} hari lagi</span></div>
            <div class="ledger-row"><span>Audit Lolos / Denda</span><span>${state.legalFinesAvoided} lolos • ${state.legalFinesPaid} denda</span></div>
          </div>
        `;
      }
    }
  }

  public showOfflineModal(report: OfflineEarningsReport, state: GameState): void {
    const cat = getCategory(state);
    const hasOfflineBonus = cat && cat.bonusPasif.offlineMult > 1;
    const bonusPct = hasOfflineBonus ? Math.round((cat.bonusPasif.offlineMult - 1) * 100) : 0;

    this.modalRoot.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <h2 class="modal-title">🌙 Selama kamu pergi...</h2>
      <p class="modal-body">
        Tim di <strong>${this.escapeHtml(state.companyName)}</strong> tetap bekerja keras selama kamu tidak membuka game (sudah memperhitungkan biaya operasional harian).
      </p>
      <div class="offline-highlight">
        <div class="offline-amount">+${formatRupiah(report.earned)}</div>
        <div class="offline-meta">
          Durasi dihitung: <strong>${formatDurationId(report.cappedSeconds)}</strong>${report.wasCapped ? ' (batas maksimal 8 jam)' : ''}
        </div>
        ${hasOfflineBonus ? `<div class="offline-meta" style="color:var(--gold)">Termasuk bonus ${cat.nama} +${bonusPct}% pendapatan offline!</div>` : ''}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-primary" data-ref="closeOffline">Mantap! Lanjutkan</button>
      </div>
    `;

    const closeBtn = box.querySelector('[data-ref="closeOffline"]') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => {
      this.closeModal();
    });

    this.modalRoot.appendChild(box);
    this.modalRoot.classList.remove('hidden');
  }

  private showResetConfirmModal(): void {
    this.modalRoot.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <h2 class="modal-title">⚠️ Mulai Perusahaan Baru?</h2>
      <p class="modal-body">
        Semua uang, karyawan, 10 divisi, riset produk, dan data simpanan akan dihapus agar kamu bisa memilih kategori bisnis baru dari nol. Lanjutkan?
      </p>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" data-ref="cancelReset">Batal</button>
        <button type="button" class="btn-danger" data-ref="confirmReset">Ya, Reset Semua</button>
      </div>
    `;

    const cancelBtn = box.querySelector('[data-ref="cancelReset"]') as HTMLButtonElement;
    const confirmBtn = box.querySelector('[data-ref="confirmReset"]') as HTMLButtonElement;

    cancelBtn.addEventListener('click', () => {
      this.closeModal();
    });
    confirmBtn.addEventListener('click', () => {
      this.closeModal();
      this.handlers.onConfirmReset();
    });

    this.modalRoot.appendChild(box);
    this.modalRoot.classList.remove('hidden');
  }

  public closeModal(): void {
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
  }

  public showToast(message: string): void {
    const toast = document.createElement('div');
    toast.className = 'toast-item';
    toast.textContent = message;
    this.toastStack.appendChild(toast);

    while (this.toastStack.children.length > 3) {
      this.toastStack.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      toast.remove();
    }, 2800);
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

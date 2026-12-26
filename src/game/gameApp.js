import * as THREE from 'three';
import { SoundManager } from '../audio/soundManager.js';
import { CameraRig } from '../scene/cameraRig.js';
import { GardenWorld } from '../scene/gardenWorld.js';
import { PlantSystem } from '../scene/plantSystem.js';
import { InteractiveProps } from '../scene/interactiveProps.js';
import { LEVELS, CHAPTERS, LIFE_CYCLE_STAGES, DECORATION_UNLOCKS } from '../data/levels.js';
import { getStageSVG } from '../ui/cardIllustrations.js';
import { ConfettiCelebration } from '../ui/confetti.js';
import { iconMarkup } from '../ui/icons.js';
import { IntelliCompanion } from '../ui/intelliCompanion.js';

const STORAGE_KEY = 'mpj_save_v1';
const RING_CIRCUMFERENCE = 94.25;
const PAIR_COLORS = ['#16a34a', '#0284c7', '#d97706', '#7c3aed', '#db2777', '#0d9488'];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.length > 2 && copy.every((item, idx) => item === arr[idx])) {
    [copy[0], copy[1]] = [copy[1], copy[0]];
  }
  return copy;
}

export class GameApp {
  constructor() {
    this.sound = new SoundManager();
    this.confetti = new ConfettiCelebration(document.getElementById('confetti-canvas'));
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.screen = 'menu';
    this.currentLevel = null;
    this.currentPhase = null;
    this.mistakes = 0;
    this.levelPoints = 0;
    this.rootViewManual = false;
    this.growthAnim = null;
    this.activeAnatomyPins = [];
    this.toastTimer = null;
    this.runToken = 0;
    this.levelsReturnTo = 'menu';
    this.webglReady = false;

    this.save = this._loadSave();

    // Runtime states
    this.stage1 = { dug: false, planted: false, covered: false, marked: false };
    this.stage2 = { water: false, sun: false, air: false, warmth: false, darkOn: true };
    this.moisture = 15;
    this.pickFound = new Set();
    this.sunCloudsLeft = new Set([0, 1, 2]);
    this.sunEnergy = 0;
    this.sunDialVal = 0.25;
    this.selectedCardId = null;
    this.placedSlots = {};
    this.shuffledCards = [];
    this.dndSlots = [];
    this.dndPlaced = {};
    this.dndSelected = null;

    this._hydrateIcons();
    this.intelli = new IntelliCompanion({
      sound: this.sound,
      getScreen: () => this.screen,
    });
    this.intelli.setMainMode('menu');
    this._bindDOM();
    this._syncSoundIcons();
    try {
      this._initThree();
      this.webglReady = true;
    } catch (err) {
      console.error('3D initialization error:', err);
      this.webglReady = false;
      this.showToast('3D graphics could not start in this browser. Please enable WebGL.', 'hint', 6000);
    }
    this._syncSaveUI();
  }

  _hydrateIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = iconMarkup(el.getAttribute('data-icon'));
    });
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          stars: parsed.stars || {},
          totalScore: parsed.totalScore || 0,
          unlockedAll: true,
        };
      }
    } catch {
      // Ignore corrupt save
    }
    return { stars: {}, totalScore: 0, unlockedAll: true };
  }

  _persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.save));
    } catch {
      // Ignore
    }
  }

  _completedCount() {
    return Object.keys(this.save.stars).filter((k) => Number(k) >= 1 && Number(k) <= 15 && this.save.stars[k] > 0).length;
  }

  _totalStars() {
    return Object.entries(this.save.stars).reduce(
      (acc, [k, v]) => (Number(k) >= 1 && Number(k) <= 15 ? acc + (Number(v) || 0) : acc),
      0
    );
  }

  _isLevelUnlocked() {
    return true;
  }

  _initThree() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const initW = document.documentElement.clientWidth || window.innerWidth;
    const initH = document.documentElement.clientHeight || window.innerHeight;
    const isMobileGPU = Math.min(initW, initH) <= 820;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGPU ? 1.5 : 2));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, initW / Math.max(1, initH), 0.1, 160);
    this.cameraRig = new CameraRig(this.camera, this.canvas);
    this.cameraRig.setViewportAspect(initW / Math.max(1, initH));

    this.world = new GardenWorld(this.scene, this.renderer);
    this.plant = new PlantSystem(this.scene, this.world.soilSurfaceY);
    this.props = new InteractiveProps(this.scene, this.world.soilSurfaceY);

    this.plant.setVariant('roseLotus');
    this.plant.setProgress(1.0);
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: false });
    this.world.setSunActive(true);
    this.world.setRootView(false);
    this.world.setUnlockedDecorations(this._completedCount());

    this.clock = new THREE.Clock();
    this.elapsed = 0;

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => window.setTimeout(() => this._onResize(), 120));
    window.visualViewport?.addEventListener('resize', () => this._onResize());
  }

  _onResize() {
    if (!this.webglReady) return;
    const w = document.documentElement.clientWidth || window.innerWidth;
    const h = Math.max(1, document.documentElement.clientHeight || window.innerHeight);
    const aspect = w / h;
    const isMobileGPU = Math.min(w, h) <= 820;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.cameraRig?.setViewportAspect(aspect);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGPU ? 1.5 : 2));
    this.renderer.setSize(w, h);
    this._updateDndSlotPositions();
  }

  start() {
    if (!this.webglReady) return;
    const animate = () => {
      requestAnimationFrame(animate);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      if (this.screen !== 'paused') {
        this.elapsed += dt;
        this._updateGameLoop(dt);
        this.cameraRig.update(dt);
      }
      this.renderer.render(this.scene, this.camera);
      this._updateAnatomyPins();
      this._updateDndSlotPositions();
    };
    requestAnimationFrame(animate);
  }

  _updateGameLoop(dt) {
    if (this.growthAnim) {
      const g = this.growthAnim;
      g.progress = Math.min(1, g.progress + dt * g.speed);
      const val = THREE.MathUtils.lerp(g.from, g.to, g.progress);
      this.plant.setProgress(val);
      if (g.trackCamera !== false) {
        this.cameraRig.adjustForPlantHeight(val);
      }
      if (val > 0.14 && val < 0.99) {
        this.sound.playGrowthSparkle(val);
      }
      const fill = document.getElementById('live-growth-fill');
      const stageEl = document.getElementById('live-growth-stage');
      const pctEl = document.getElementById('live-growth-pct');
      if (fill) fill.style.width = `${Math.round(val * 100)}%`;
      if (stageEl) stageEl.textContent = this.plant.getCurrentStageLabel();
      if (pctEl) pctEl.textContent = `${Math.round(val * 100)}%`;

      if (val >= 0.95 && !g.bloomFired && g.celebrateBloom !== false) {
        g.bloomFired = true;
        this.sound.playBloom();
        this.world.triggerCelebration(3.8);
        this.confetti.burst(85, 0.5, 0.34);
      }
      if (g.progress >= 1) {
        const doneCb = g.onDone;
        this.growthAnim = null;
        if (doneCb) doneCb();
      }
    }

    // Level 9 Sun Dial live leaf charging!
    if (this.currentPhase === 'ws_sun' && this.sunCloudsLeft.size === 0) {
      const centerBonus = 1 - Math.abs(this.sunDialVal - 0.5) * 1.4;
      if (centerBonus > 0.25) {
        this.sunEnergy = Math.min(100, this.sunEnergy + dt * (28 + centerBonus * 32));
        const fill = document.getElementById('sun-energy-fill');
        const txt = document.getElementById('sun-energy-pct');
        if (fill) fill.style.width = `${Math.round(this.sunEnergy)}%`;
        if (txt) txt.textContent = `${Math.round(this.sunEnergy)}%`;
        this.plant.setProgress(THREE.MathUtils.lerp(0.28, 0.62, this.sunEnergy / 100));
        if (this.sunEnergy >= 100) {
          this.currentPhase = 'ws_growing';
          this.sound.playBloom();
          this.levelPoints += 120;
          this.showToast('Sunlight charged! Watch your plant soar!', 'good');
          this._startStage3Growth(0.62, 0.88, true, () => this.completeLevel(), false);
        }
      }
    }

    this.props.update(dt, this.elapsed);
    this.plant.update(dt, this.elapsed);
    this.world.setPlantState(this.plant.getFlowerWorldPosition(), this.plant.progress >= 0.9);
    this.world.update(dt, this.elapsed);
  }

  _bindDOM() {
    const unlockOnce = () => {
      this.sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    document.getElementById('btn-play').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playClick();
      this.startLevel(this._getNextUnfinishedLevel());
    });
    document.getElementById('btn-levels').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playClick();
      this.openLevelsModal('menu');
    });
    document.getElementById('btn-how-to').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playClick();
      this._showModal('modal-howto');
    });
    document.getElementById('btn-howto-play').addEventListener('click', () => {
      this.sound.playClick();
      this._hideModal('modal-howto');
      this.startLevel(this._getNextUnfinishedLevel());
    });
    document.getElementById('btn-close-howto').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-howto'); });
    document.getElementById('btn-back-howto').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-howto'); });
    document.getElementById('btn-close-levels').addEventListener('click', () => { this.sound.playClick(); this._closeLevelsModal(); });
    document.getElementById('btn-back-levels').addEventListener('click', () => { this.sound.playClick(); this._closeLevelsModal(); });
    document.getElementById('btn-unlock-all').addEventListener('click', () => {
      this.sound.playCorrect();
      this.save.unlockedAll = true;
      this._persistSave();
      this.openLevelsModal(this.levelsReturnTo);
      this.showToast('All 15 levels unlocked for exploring!', 'info');
    });

    ['menu-sound-btn', 'hud-sound-btn'].forEach((id) => {
      document.getElementById(id).addEventListener('click', () => {
        const enabled = this.sound.toggle();
        this.intelli?.syncMute(enabled);
        this._syncSoundIcons();
      });
    });

    document.getElementById('btn-tip-toggle').addEventListener('click', () => {
      this.sound.playSoftPop();
      const pop = document.getElementById('fact-card');
      const hidden = pop.classList.toggle('hidden');
      document.getElementById('btn-tip-toggle').setAttribute('aria-expanded', String(!hidden));
    });
    document.getElementById('btn-tip-close').addEventListener('click', () => {
      document.getElementById('fact-card').classList.add('hidden');
      document.getElementById('btn-tip-toggle').setAttribute('aria-expanded', 'false');
    });

    document.getElementById('btn-home').addEventListener('click', () => { this.sound.playClick(); this.goHome(); });
    document.getElementById('btn-pause').addEventListener('click', () => {
      this.sound.playClick();
      this.screen = 'paused';
      this.sound.stopWaterLoop();
      this.intelli?.pause();
      this._showModal('modal-pause');
    });
    document.getElementById('btn-root-toggle').addEventListener('click', () => {
      this.sound.playSoftPop();
      this.rootViewManual = !this.rootViewManual;
      this.world?.setRootView(this.rootViewManual);
      document.getElementById('btn-root-toggle').classList.toggle('active-toggle', this.rootViewManual);
    });

    document.getElementById('btn-resume').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-pause'); this.screen = 'playing'; this.intelli?.resume(); });
    document.getElementById('btn-restart-level').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-pause'); if (this.currentLevel) this.startLevel(this.currentLevel.id); });
    document.getElementById('btn-pause-levels').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-pause'); this.openLevelsModal('pause'); });
    document.getElementById('btn-pause-home').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-pause'); this.goHome(); });

    document.getElementById('btn-complete-replay').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-complete'); if (this.currentLevel) this.startLevel(this.currentLevel.id); });
    document.getElementById('btn-complete-levels').addEventListener('click', () => { this.sound.playClick(); this._hideModal('modal-complete'); this.openLevelsModal('complete'); });
    document.getElementById('btn-complete-next').addEventListener('click', () => {
      this.sound.playClick();
      this._hideModal('modal-complete');
      if (this.currentLevel && this.currentLevel.id < LEVELS.length) this.startLevel(this.currentLevel.id + 1);
      else this.goHome();
    });

    ['modal-howto', 'modal-levels'].forEach((id) => {
      document.getElementById(id).addEventListener('click', (e) => {
        if (e.target.id === id) {
          this.sound.playClick();
          if (id === 'modal-levels') this._closeLevelsModal();
          else this._hideModal(id);
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!document.getElementById('modal-levels').classList.contains('hidden')) this._closeLevelsModal();
      else if (!document.getElementById('modal-howto').classList.contains('hidden')) this._hideModal('modal-howto');
    });

    const canvasEl = document.getElementById('game-canvas');
    canvasEl.addEventListener('pointermove', (e) => { if (this.webglReady) this._onCanvasHover(e); });
    canvasEl.addEventListener('pointerup', (e) => {
      if (!this.webglReady || this.screen !== 'playing' || this.cameraRig?.pointerMoved) return;
      this._onCanvasClick(e);
    });
  }

  _getNextUnfinishedLevel() {
    for (const lvl of LEVELS) {
      if ((this.save.stars[lvl.id] || 0) === 0) return lvl.id;
    }
    return 1;
  }

  _syncSoundIcons() {
    const on = this.sound.isEnabled();
    document.querySelectorAll('.sound-icon').forEach((el) => {
      el.innerHTML = iconMarkup(on ? 'soundOn' : 'soundOff');
    });
    ['menu-sound-btn', 'hud-sound-btn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.setAttribute('aria-pressed', String(on));
        btn.title = on ? 'Sound: ON (Click to Mute)' : 'Sound: OFF (Click to Unmute)';
        btn.classList.toggle('sound-off', !on);
      }
    });
  }

  _syncSaveUI() {
    document.getElementById('menu-stars-count').textContent = `${this._totalStars()} / 45`;
    document.getElementById('menu-completed-count').textContent = `${this._completedCount()} / 15`;
    document.getElementById('hud-stars').textContent = String(this._totalStars());
    document.getElementById('hud-score').textContent = String(this.save.totalScore);
    if (this.world) this.world.setUnlockedDecorations(this._completedCount());
  }

  _showModal(id) { document.getElementById(id).classList.remove('hidden'); }
  _hideModal(id) { document.getElementById(id).classList.add('hidden'); }

  _hideToast() {
    if (this.toastTimer) { clearTimeout(this.toastTimer); this.toastTimer = null; }
    document.getElementById('feedback-toast').classList.add('hidden');
  }

  showToast(msg, kind = 'info', duration = 2600) {
    const el = document.getElementById('feedback-toast');
    el.textContent = msg;
    el.className = `feedback-toast toast-${kind}`;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { el.classList.add('hidden'); }, duration);
    if (this.screen === 'playing' && this.intelli) {
      this.intelli.speakMessage(msg, 'main');
    }
  }

  setInstruction(stageLabel, text, opts = {}) {
    document.getElementById('stage-tag').textContent = stageLabel;
    document.getElementById('instruction-text').textContent = text;
    if (this.screen === 'playing' && this.intelli) {
      this.intelli.onInstruction(text, { autoSpeak: opts.autoSpeak !== false });
    }
  }

  setFact(text) {
    document.getElementById('fact-text').textContent = text || '';
    document.getElementById('fact-card').classList.add('hidden');
    document.getElementById('btn-tip-toggle').setAttribute('aria-expanded', 'false');
  }

  setRootView(open) {
    this.rootViewManual = open;
    this.world?.setRootView(open);
    document.getElementById('btn-root-toggle').classList.toggle('active-toggle', open);
  }

  _clearDndOverlay() {
    this.dndSlots = [];
    const wrap = document.getElementById('dnd-3d-overlay');
    wrap.innerHTML = '';
    wrap.classList.add('hidden');
  }

  goHome() {
    this.runToken++;
    this.confetti.clear();
    this._hideToast();
    this._clearDndOverlay();
    this.sound.stopWaterLoop();
    this.intelli?.resume();
    this.intelli?.resetLevelSpeech();
    this.intelli?.setMainMode('menu');
    this.growthAnim = null;
    this.screen = 'menu';
    this.currentLevel = null;
    this.activeAnatomyPins = [];
    if (this.webglReady) {
      this.props.showChallengeItems([]);
      this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: false });
      this.props.setBeacon(null);
      this.props.setDirectionArrowsVisible(false);
      this.world.setShadeCloudsActive(false);
      this.world.setDarkGermination(false);
      this.world.resetSunPosition();
      this.world.setRootView(false);
      this.world.setSunActive(true);
      this.plant.setVisible(true);
      this.plant.setDroop(0);
      this.plant.setVariant('roseLotus');
      this.plant.setProgress(1.0);
      this.cameraRig.setPreset('menu');
    }

    ['modal-levels', 'modal-howto', 'modal-pause', 'modal-complete'].forEach((id) => this._hideModal(id));
    document.getElementById('cursor-tooltip').classList.add('hidden');
    document.getElementById('game-hud').classList.add('hidden');
    document.getElementById('main-menu').classList.remove('hidden');
    document.getElementById('fact-card').classList.add('hidden');
    document.getElementById('anatomy-pins').classList.add('hidden');
    this._syncSaveUI();
  }

  _closeLevelsModal() {
    this._hideModal('modal-levels');
    if (this.levelsReturnTo === 'pause' && this.currentLevel) this._showModal('modal-pause');
    else if (this.levelsReturnTo === 'complete' && this.currentLevel) this._showModal('modal-complete');
  }

  openLevelsModal(returnTo = 'menu') {
    this.levelsReturnTo = returnTo;
    document.getElementById('btn-unlock-all').textContent = 'All 15 Levels Unlocked';

    const completed = this._completedCount();
    document.getElementById('decorations-bar').innerHTML = DECORATION_UNLOCKS.map((d) => {
      const got = completed >= d.count;
      return `<span class="deco-chip ${got ? 'unlocked' : ''}">${got ? '✓' : '•'} ${d.label} (${d.count})</span>`;
    }).join('');

    const container = document.getElementById('levels-grid');
    container.innerHTML = CHAPTERS.map((ch) => {
      const chLevels = LEVELS.filter((l) => l.chapter === ch.id);
      return `
        <div class="chapter-band" style="background:${ch.bg};">
          <div class="chapter-head" style="color:${ch.color};">
            <span class="chapter-num-dot" style="background:${ch.color};">${ch.id}</span>
            <span>Chapter ${ch.id}: ${ch.title}</span>
          </div>
          <div class="chapter-row">
            ${chLevels
              .map((lvl) => {
                const unlocked = this._isLevelUnlocked(lvl.id);
                const stars = this.save.stars[lvl.id] || 0;
                const starsHtml = unlocked
                  ? [1, 2, 3].map((n) => iconMarkup(n <= stars ? 'star' : 'starEmpty')).join('')
                  : iconMarkup('lock');
                return `
                  <button class="level-tile ${unlocked ? '' : 'locked'} ${stars > 0 ? 'completed' : ''} ${lvl.isFinale ? 'finale-tile' : ''}"
                    data-level-id="${lvl.id}" ${unlocked ? '' : 'disabled'}>
                    <div class="tile-medallion">${iconMarkup(unlocked ? lvl.icon : 'lock')}</div>
                    <div class="tile-body">
                      <div class="tile-num">${lvl.isFinale ? 'Level 15 • Finale' : `Level ${lvl.id}`} • ${lvl.group}</div>
                      <div class="level-tile-title">${lvl.title}</div>
                      <div class="tile-stars">${starsHtml}</div>
                    </div>
                  </button>`;
              })
              .join('')}
          </div>
        </div>`;
    }).join('');

    container.querySelectorAll('.level-tile:not(:disabled)').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playClick();
        const id = Number(btn.getAttribute('data-level-id'));
        this._hideModal('modal-levels');
        this.startLevel(id);
      });
    });

    this._showModal('modal-levels');
  }

  _updateRaycast(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  _onCanvasHover(e) {
    // Do not show sticky hover tooltips on touchscreens or styluses
    if (e.pointerType && e.pointerType !== 'mouse') {
      document.getElementById('cursor-tooltip').classList.add('hidden');
      return;
    }
    if (this.screen !== 'playing') {
      document.getElementById('cursor-tooltip').classList.add('hidden');
      return;
    }
    this._updateRaycast(e);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    let label = null;
    for (const h of hits) {
      const ud = h.object.userData;
      if (ud?.shadeCloudIdx !== undefined && this.world.shadeClouds[ud.shadeCloudIdx]?.visible && !this.world.shadeClouds[ud.shadeCloudIdx].userData.puffed) {
        label = 'Tap Cloud to Puff Away!';
        break;
      }
      if (ud?.challengeId && this.props.challengeGroup.visible) {
        const it = this.currentLevel?.pickItems?.find((x) => x.id === ud.challengeId);
        label = it ? it.label : ud.challengeId;
        break;
      }
      if (ud?.interactive === 'seed' && this.props.seedProp.visible) { label = 'Magic Seed'; break; }
      if (ud?.interactive === 'shovel' && this.props.shovelGroup.visible) { label = 'Garden Shovel'; break; }
      if (ud?.interactive === 'wateringCan' && this.props.canGroup.visible) { label = 'Watering Can'; break; }
      if (ud?.interactive === 'sun') { label = 'Shining Sun'; break; }
      if (ud?.interactive === 'soil' && this.currentPhase === 'stage1' && this.props.moundGroup.visible) { label = 'Garden Soil'; break; }
    }
    const tip = document.getElementById('cursor-tooltip');
    this.canvas.classList.toggle('pointer-interactive', Boolean(label));
    if (label) {
      tip.textContent = label;
      tip.style.left = `${e.clientX}px`;
      tip.style.top = `${e.clientY}px`;
      tip.classList.remove('hidden');
    } else {
      tip.classList.add('hidden');
    }
  }

  _onCanvasClick(e) {
    this._updateRaycast(e);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    for (const h of hits) {
      const ud = h.object.userData;
      if (!ud) continue;

      if (ud.shadeCloudIdx !== undefined && this.currentPhase === 'ws_sun') {
        this._puffCloud(ud.shadeCloudIdx);
        return;
      }
      if (ud.challengeId && this.props.challengeGroup.visible && this.currentPhase === 'identify_seed') {
        this._handleSeedPick(ud.challengeId);
        return;
      }
      if (ud.interactive === 'shovel' && this.currentPhase === 'stage1') {
        if (!this.stage1.dug) this._stage1Action('dig');
        else if (this.stage1.planted && !this.stage1.covered) this._stage1Action('cover');
        return;
      }
      if (ud.interactive === 'seed' && this.currentPhase === 'stage1') { this._stage1Action('plant'); return; }
      if (ud.interactive === 'soil' && this.currentPhase === 'stage1') {
        if (!this.stage1.dug) this._stage1Action('dig');
        else if (!this.stage1.planted) this._stage1Action('plant');
        else if (!this.stage1.covered) this._stage1Action('cover');
        return;
      }
      if (ud.interactive === 'wateringCan') {
        if (this.currentPhase === 'ws_water') this._wsPour();
        else if (this.currentPhase === 'stage2') this._stage2Action('water');
        return;
      }
      if (ud.interactive === 'sun' && this.currentPhase === 'stage2') {
        this._stage2Action('sun');
        return;
      }
    }
  }

  // ───────── LEVEL DISPATCHER (EXACTLY 15 LEVELS) ─────────
  startLevel(levelId) {
    this.runToken++;
    this.confetti.clear();
    this._hideToast();
    this._clearDndOverlay();

    const lvl = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
    this.currentLevel = lvl;
    this.screen = 'playing';
    this.mistakes = 0;
    this.levelPoints = 0;
    this.growthAnim = null;
    this.activeAnatomyPins = [];
    this.sound.stopWaterLoop();
    this.intelli?.resume();
    this.intelli?.resetLevelSpeech();
    this.intelli?.setMainMode('playing');

    ['modal-levels', 'modal-howto', 'modal-pause', 'modal-complete'].forEach((id) => this._hideModal(id));
    document.getElementById('cursor-tooltip').classList.add('hidden');
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('game-hud').classList.remove('hidden');

    const ch = CHAPTERS.find((c) => c.id === lvl.chapter) || CHAPTERS[0];
    document.getElementById('hud-level-badge').textContent = `Level ${lvl.id} / ${LEVELS.length}`;
    document.getElementById('hud-level-title').textContent = lvl.title;
    document.getElementById('hud-ring-num').textContent = String(lvl.id);
    const chip = document.getElementById('hud-chapter-chip');
    chip.textContent = ch.title;
    chip.style.background = ch.bg;
    chip.style.color = ch.color;

    const pct = lvl.id / LEVELS.length;
    document.getElementById('hud-progress-fill').style.width = `${Math.round(pct * 100)}%`;
    document.getElementById('hud-ring-fill').style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - pct));
    this.setFact(lvl.fact);

    this.props.resetPlantingState();
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: true });
    this.props.showChallengeItems([]);
    this.props.setBeacon(null);
    this.props.setDirectionArrowsVisible(false);
    this.world.setShadeCloudsActive(false);
    this.world.setDarkGermination(false);
    this.world.resetSunPosition();
    this.world.setSoilWetness(0);
    this.world.setSunActive(false);
    this.setRootView(false);
    this.plant.setDroop(0);
    this.plant.setVariant(lvl.variant || 'roseLotus');
    this.plant.setVisible(true);
    this.plant.setProgress(0);
    this.pickFound = new Set();

    switch (lvl.mode) {
      case 'identify_seed_pic': this._startIdentifySeed(lvl); break;
      case 'planting_activity': this._startStage1({ withMarker: true, onComplete: () => this.completeLevel() }); break;
      case 'mcq_challenge':
        this.plant.setProgress(lvl.plantProgress || 0.6);
        this.setRootView(Boolean(lvl.rootView));
        this.world.setSunActive(true);
        this.cameraRig.setPreset(lvl.rootView ? 'roots' : 'anatomy');
        this._startMcqSeries(lvl.questions, () => this.completeLevel());
        break;
      case 'match_pairs':
        this.plant.setProgress(lvl.plantProgress || 0.8);
        this.setRootView(Boolean(lvl.rootView));
        this.world.setSunActive(true);
        this.cameraRig.setPreset('lifecycle');
        this._startMatchPairs(lvl.pairs, () => this.completeLevel());
        break;
      case 'germination_puzzle': this._startGerminationPuzzle(lvl); break;
      case 'drag_drop_parts': this._startDragDropParts(lvl); break;
      case 'water_sun_activity': this._startWaterSunActivity(); break;
      case 'fill_blanks':
        this.plant.setProgress(lvl.plantProgress || 0.72);
        this.setRootView(Boolean(lvl.rootView));
        this.world.setSunActive(true);
        this.cameraRig.setPreset('anatomy');
        this._startFillBlanks(lvl.sentences, () => this.completeLevel());
        break;
      case 'identify_picture': this._startIdentifyPicture(lvl); break;
      case 'arrange_lifecycle': this._startLifeCycleOrdering({ stages: LIFE_CYCLE_STAGES, showNumbers: false, onDone: () => this.completeLevel() }); break;
      case 'final_mixed': this._startFinalMixed(lvl); break;
      default: this.completeLevel();
    }
  }

  // ───────── ACTIVITY 1: MULTIPLE CHOICE QUESTIONS (MCQs) ─────────
  _startMcqSeries(questions, onDone) {
    this.currentPhase = 'mcq';
    let idx = 0;

    const render = () => {
      const q = questions[idx];
      const letters = ['A', 'B', 'C', 'D'];
      this.setInstruction(`MCQ ${idx + 1} / ${questions.length}`, 'Choose the best answer!', { autoSpeak: false });
      const dock = document.getElementById('action-dock');
      dock.innerHTML = `
        <div class="dock-panel dock-wide">
          <div class="mcq-wrap">
            <div class="mcq-question">${q.question}</div>
            <div class="mcq-grid">
              ${q.options
                .map((opt, oIdx) => `
                  <button class="mcq-option" data-opt="${oIdx}">
                    <span class="mcq-letter">${letters[oIdx]}</span>
                    <span>${opt.label}</span>
                  </button>`)
                .join('')}
            </div>
          </div>
        </div>`;

      const qEl = dock.querySelector('.mcq-question');
      const optionsSpeech = q.options.map((o, i) => `${letters[i]}: ${o.label}`).join('. ');
      this.intelli?.onQuestion(qEl, {
        displayText: q.question,
        spokenText: `${q.question} Options are: ${optionsSpeech}.`,
        autoSpeak: true,
      });

      dock.querySelectorAll('.mcq-option').forEach((btn) => {
        btn.addEventListener('click', () => {
          const opt = q.options[Number(btn.getAttribute('data-opt'))];
          if (opt.correct) {
            this.sound.playCorrect();
            btn.classList.add('correct');
            dock.querySelectorAll('.mcq-option').forEach((b) => (b.disabled = true));
            this.levelPoints += 100;
            this.showToast('Correct! Awesome science thinking!', 'good', 2000);
            const tok = this.runToken;
            window.setTimeout(() => {
              if (tok !== this.runToken) return;
              idx++;
              if (idx >= questions.length) onDone();
              else render();
            }, 850);
          } else {
            this.mistakes++;
            this.sound.playWrong();
            btn.classList.add('wrong');
            this.showToast(opt.hint || 'Not quite — try another answer!', 'hint', 2800);
          }
        });
      });
    };
    render();
  }

  // ───────── ACTIVITY 2: MATCH THE PAIRS ─────────
  _startMatchPairs(pairs, onDone) {
    this.currentPhase = 'match_pairs';
    const rightShuffled = shuffleArray(pairs);
    let selectedLeft = null;
    const matched = new Map(); // id -> pairIdx color number

    const render = () => {
      this.setInstruction(`Match Pairs (${matched.size}/${pairs.length})`, 'Tap an item on the left, then tap its matching partner on the right!');
      const dock = document.getElementById('action-dock');
      dock.innerHTML = `
        <div class="dock-panel dock-wide">
          <div class="match-grid">
            <div class="match-col">
              <div class="match-col-head">Plant Item</div>
              ${pairs
                .map((p) => {
                  const mNum = matched.get(p.id);
                  const col = mNum !== undefined ? PAIR_COLORS[mNum % PAIR_COLORS.length] : '';
                  const thumb = p.stageSvg ? getStageSVG(p.stageSvg) : iconMarkup(p.icon || 'leaf');
                  return `
                    <button class="match-item ${mNum !== undefined ? 'matched' : ''} ${selectedLeft === p.id ? 'selected' : ''}"
                      data-left="${p.id}" ${mNum !== undefined ? 'disabled' : ''}>
                      <span class="match-thumb">${thumb}</span>
                      <span>${p.left}</span>
                      ${mNum !== undefined ? `<span class="match-badge" style="background:${col};">✓ ${mNum + 1}</span>` : ''}
                    </button>`;
                })
                .join('')}
            </div>
            <div class="match-col">
              <div class="match-col-head">Function / Description</div>
              ${rightShuffled
                .map((p) => {
                  const mNum = matched.get(p.id);
                  const col = mNum !== undefined ? PAIR_COLORS[mNum % PAIR_COLORS.length] : '';
                  return `
                    <button class="match-item ${mNum !== undefined ? 'matched' : ''}"
                      data-right="${p.id}" ${mNum !== undefined ? 'disabled' : ''}>
                      <span>${p.right}</span>
                      ${mNum !== undefined ? `<span class="match-badge" style="background:${col};">✓ ${mNum + 1}</span>` : ''}
                    </button>`;
                })
                .join('')}
            </div>
          </div>
        </div>`;

      dock.querySelectorAll('[data-left]').forEach((b) => {
        b.addEventListener('click', () => {
          this.sound.playCardPickup();
          selectedLeft = b.getAttribute('data-left');
          const pairObj = pairs.find((x) => x.id === selectedLeft);
          if (pairObj?.previewProgress !== undefined) {
            this.plant.setProgress(pairObj.previewProgress);
            this.setRootView(pairObj.id === 'germination');
          }
          render();
        });
      });

      dock.querySelectorAll('[data-right]').forEach((b) => {
        b.addEventListener('click', () => {
          if (!selectedLeft) {
            this.sound.playWrong();
            this.showToast('First tap an item on the LEFT column!', 'hint');
            return;
          }
          const rightId = b.getAttribute('data-right');
          if (rightId === selectedLeft) {
            this.sound.playCorrect();
            matched.set(rightId, matched.size);
            const pairObj = pairs.find((x) => x.id === rightId);
            if (pairObj?.previewPart) {
              this.activeAnatomyPins = [{ part: pairObj.previewPart, label: `✓ ${pairObj.left}` }];
            }
            if (pairObj?.previewProgress !== undefined) {
              this.plant.setProgress(pairObj.previewProgress);
            }
            selectedLeft = null;
            this.levelPoints += 75;
            this.showToast(`Great match! ${pairObj.left} → ${pairObj.right}`, 'good', 2400);
            render();
            if (matched.size === pairs.length) {
              this.confetti.burst(75, 0.5, 0.36);
              const tok = this.runToken;
              window.setTimeout(() => { if (tok === this.runToken) onDone(); }, 950);
            }
          } else {
            this.mistakes++;
            this.sound.playWrong();
            b.classList.add('wrong-flash');
            window.setTimeout(() => b.classList.remove('wrong-flash'), 350);
            this.showToast('Oops, those two do not match! Try another pair.', 'hint');
          }
        });
      });
    };
    render();
  }

  /** Pointer/touch drag-and-drop with floating ghost clone (fixes drag on iOS/Android/tablets!) */
  _attachTouchDrag(el, { payloadId, slotSelector, slotAttr, isSlotFilled, onDrop }) {
    let startX = 0;
    let startY = 0;
    let dragging = false;
    let ghost = null;
    let hoveredSlot = null;
    let activePointerId = null;

    const clearHover = () => {
      if (hoveredSlot) {
        hoveredSlot.classList.remove('slot-hover');
        hoveredSlot = null;
      }
    };

    const cleanup = () => {
      clearHover();
      if (ghost) {
        ghost.remove();
        ghost = null;
      }
      el.classList.remove('dragging');
      dragging = false;
      activePointerId = null;
    };

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; // Desktop mouse uses native HTML5 drag + click
      startX = e.clientX;
      startY = e.clientY;
      activePointerId = e.pointerId;
      dragging = false;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });

    el.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId) return;
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!dragging && dist >= 8) {
        dragging = true;
        this.sound.playCardPickup();
        el.classList.add('dragging');
        ghost = el.cloneNode(true);
        ghost.classList.remove('dragging', 'selected');
        ghost.classList.add('touch-drag-ghost');
        const r = el.getBoundingClientRect();
        ghost.style.width = `${Math.max(r.width, 64)}px`;
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        document.body.appendChild(ghost);
      }
      if (!dragging || !ghost) return;
      e.preventDefault();
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;

      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest(slotSelector);
      const valid = hit && !isSlotFilled(hit.getAttribute(slotAttr)) ? hit : null;
      if (valid !== hoveredSlot) {
        clearHover();
        hoveredSlot = valid;
        hoveredSlot?.classList.add('slot-hover');
      }
    });

    const finish = (e) => {
      if (activePointerId !== e.pointerId) return;
      if (dragging) {
        const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest(slotSelector);
        const slotKey = hit?.getAttribute(slotAttr);
        cleanup();
        // Suppress trailing synthetic click after a touch drag
        el.dataset.skipNextClick = '1';
        window.setTimeout(() => { delete el.dataset.skipNextClick; }, 220);
        if (hit && slotKey !== null && slotKey !== undefined && !isSlotFilled(slotKey)) {
          onDrop(payloadId, slotKey, hit);
        }
      } else {
        cleanup();
      }
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', cleanup);
  }

  // ───────── ACTIVITY 3: DRAG AND DROP 3D PLANT PARTS (LEVEL 6) ─────────
  _startDragDropParts(lvl) {
    this.currentPhase = 'drag_drop_parts';
    this.dndSlots = lvl.partSlots;
    this.dndPlaced = {};
    this.dndSelected = null;

    this.plant.setVisible(true);
    this.plant.setProgress(lvl.plantProgress);
    this.setRootView(true);
    this.world.setSunActive(true);
    this.cameraRig.setPreset('anatomy');
    this.setInstruction('Drag & Drop Labeling', 'Drag each label onto the matching spot around the 3D plant (or tap to place)!');

    const overlay = document.getElementById('dnd-3d-overlay');
    overlay.classList.remove('hidden');
    this._renderDndPartsUI();
  }

  _renderDndPartsUI() {
    const overlay = document.getElementById('dnd-3d-overlay');
    overlay.innerHTML = this.dndSlots
      .map((s) => {
        const filled = Boolean(this.dndPlaced[s.id]);
        return `<div class="dnd-target-slot ${filled ? 'slot-filled' : ''}" data-drop-part="${s.id}" role="button" tabindex="0">${filled ? `✓ ${s.label}` : 'Drop here'}</div>`;
      })
      .join('');

    const pool = shuffleArray(this.dndSlots);
    const dock = document.getElementById('action-dock');
    dock.innerHTML = `
      <div class="dock-panel">
        <span class="dock-label">Labels (${Object.keys(this.dndPlaced).length}/${this.dndSlots.length}):</span>
        ${pool
          .map((s) => {
            const used = Boolean(this.dndPlaced[s.id]);
            const sel = this.dndSelected === s.id;
            return `<div class="drag-label-chip ${used ? 'used' : ''} ${sel ? 'selected' : ''}" draggable="${!used}" data-drag-part="${s.id}">${s.label}</div>`;
          })
          .join('')}
      </div>`;

    dock.querySelectorAll('.drag-label-chip:not(.used)').forEach((chip) => {
      const id = chip.getAttribute('data-drag-part');
      chip.addEventListener('dragstart', (e) => {
        this.sound.playCardPickup();
        this.dndSelected = id;
        e.dataTransfer?.setData('text/plain', id);
      });
      chip.addEventListener('click', () => {
        if (chip.dataset.skipNextClick) { delete chip.dataset.skipNextClick; return; }
        this.sound.playCardPickup();
        this.dndSelected = this.dndSelected === id ? null : id;
        this._renderDndPartsUI();
      });
      this._attachTouchDrag(chip, {
        payloadId: id,
        slotSelector: '.dnd-target-slot',
        slotAttr: 'data-drop-part',
        isSlotFilled: (key) => Boolean(this.dndPlaced[key]),
        onDrop: (dragId, targetId, slotEl) => this._tryDropPart(dragId, targetId, slotEl),
      });
    });

    overlay.querySelectorAll('.dnd-target-slot').forEach((slot) => {
      const targetId = slot.getAttribute('data-drop-part');
      slot.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!this.dndPlaced[targetId]) slot.classList.add('slot-hover');
      });
      slot.addEventListener('dragleave', () => slot.classList.remove('slot-hover'));
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.classList.remove('slot-hover');
        const id = e.dataTransfer?.getData('text/plain') || this.dndSelected;
        if (id) this._tryDropPart(id, targetId, slot);
      });
      slot.addEventListener('click', () => {
        if (this.dndSelected && !this.dndPlaced[targetId]) this._tryDropPart(this.dndSelected, targetId, slot);
      });
    });
    this._updateDndSlotPositions();
  }

  _tryDropPart(dragId, targetId, slotEl) {
    if (this.dndPlaced[targetId]) return;
    if (dragId === targetId) {
      this.sound.playCorrect();
      this.dndPlaced[targetId] = true;
      this.dndSelected = null;
      this.levelPoints += 80;
      const obj = this.dndSlots.find((x) => x.id === targetId);
      this.showToast(`Nice! ${obj.label} placed correctly!`, 'good');
      this._renderDndPartsUI();
      if (Object.keys(this.dndPlaced).length === this.dndSlots.length) {
        this.confetti.burst(75, 0.5, 0.36);
        const tok = this.runToken;
        window.setTimeout(() => {
          if (tok !== this.runToken) return;
          this._clearDndOverlay();
          this.completeLevel();
        }, 1050);
      }
    } else {
      this.mistakes++;
      this.sound.playWrong();
      slotEl?.classList.add('slot-wrong');
      window.setTimeout(() => slotEl?.classList.remove('slot-wrong'), 350);
      const tObj = this.dndSlots.find((x) => x.id === targetId);
      this.showToast(`Hint: ${tObj?.hint || 'Check where that plant part sits!'}`, 'hint', 2800);
      this.dndSelected = null;
      this._renderDndPartsUI();
    }
  }

  _updateDndSlotPositions() {
    if (!this.dndSlots.length || this.screen !== 'playing' || !this.webglReady) return;
    const wrap = document.getElementById('dnd-3d-overlay');
    const rect = this.canvas.getBoundingClientRect();
    const compact = rect.width < 520;
    const xOff = Math.min(110, Math.max(58, rect.width * (compact ? 0.24 : 0.16)));
    const offsets = { flower: [xOff, -8], leaves: [-xOff, -6], stem: [xOff, 6], roots: [-xOff, 12] };

    // Dynamically keep slots strictly between top instruction ribbon and bottom dock
    const ribbonRect = document.getElementById('instruction-banner')?.getBoundingClientRect();
    const dockRect = document.getElementById('action-dock')?.getBoundingClientRect();
    const minY = Math.max(120, (ribbonRect?.bottom || 130) + 28);
    const maxY = Math.min(rect.height - 96, (dockRect?.top || rect.height - 120) - 26);
    const safeMinX = compact ? 52 : 72;
    const safeMaxX = rect.width - safeMinX;

    this.dndSlots.forEach((s, idx) => {
      const el = wrap.children[idx];
      if (!el) return;
      const wp = this.plant.getAnatomyWorldPosition(s.id).clone();
      wp.project(this.camera);
      const [ox, oy] = offsets[s.id] || [0, 0];
      const x = THREE.MathUtils.clamp((wp.x * 0.5 + 0.5) * rect.width + ox, safeMinX, safeMaxX);
      const y = THREE.MathUtils.clamp((-wp.y * 0.5 + 0.5) * rect.height + oy, minY, Math.max(minY + 10, maxY));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    });
  }

  // ───────── ACTIVITY 4: FILL IN THE BLANKS ─────────
  _startFillBlanks(sentences, onDone) {
    this.currentPhase = 'fill_blanks';
    let idx = 0;

    const render = () => {
      const s = sentences[idx];
      if (s.preview !== undefined) {
        this.plant.setProgress(s.preview);
        this.setRootView(s.preview < 0.35);
      }
      this.setInstruction(`Fill Blank ${idx + 1} / ${sentences.length}`, 'Tap the missing word that completes the sentence!', { autoSpeak: false });
      const dock = document.getElementById('action-dock');
      dock.innerHTML = `
        <div class="dock-panel dock-wide">
          <div class="blank-sentence">
            ${s.before} <span id="blank-box" class="blank-slot">? ? ?</span> ${s.after}
          </div>
          <div class="word-bank">
            ${s.choices
              .map((w) => `<button class="btn-botanic btn-parchment btn-sm" data-word="${w}">${w}</button>`)
              .join('')}
          </div>
        </div>`;

      const blankEl = dock.querySelector('.blank-sentence');
      this.intelli?.onQuestion(blankEl, {
        displayText: `${s.before} blank ${s.after}`,
        spokenText: `Fill in the blank: ${s.before} blank ${s.after}. Word choices are: ${s.choices.join(', ')}.`,
        autoSpeak: true,
      });

      dock.querySelectorAll('[data-word]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const word = btn.getAttribute('data-word');
          const box = document.getElementById('blank-box');
          box.textContent = word;
          if (word === s.answer) {
            this.sound.playCorrect();
            box.className = 'blank-slot filled-ok';
            btn.classList.add('btn-complete-chip');
            dock.querySelectorAll('[data-word]').forEach((x) => (x.disabled = true));
            this.levelPoints += 90;
            this.showToast(`Perfect! "${word}" completes the sentence!`, 'good', 2000);
            const tok = this.runToken;
            window.setTimeout(() => {
              if (tok !== this.runToken) return;
              idx++;
              if (idx >= sentences.length) onDone();
              else render();
            }, 950);
          } else {
            this.mistakes++;
            this.sound.playWrong();
            box.className = 'blank-slot filled-bad';
            this.showToast(s.hint || 'Try a different word from the bank!', 'hint', 2600);
            window.setTimeout(() => {
              if (box) { box.textContent = '? ? ?'; box.className = 'blank-slot'; }
            }, 650);
          }
        });
      });
    };
    render();
  }

  // ───────── ACTIVITY 5: IDENTIFY THE PICTURE (LEVEL 1 + LEVEL 11) ─────────
  _startIdentifySeed(lvl) {
    this.currentPhase = 'identify_seed';
    this.pickFound = new Set();
    this.plant.setVisible(false);
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: true });
    this.props.showChallengeItems(lvl.pickItems);
    this.cameraRig.setPreset('plant');
    this.setInstruction('Identify the Seed', lvl.goal);

    const dock = document.getElementById('action-dock');
    dock.innerHTML = `
      <div class="dock-panel">
        <span class="dock-label" id="seed-count-label">Seeds Found: 0 / 2</span>
        ${lvl.pickItems
          .map((it) => `<button class="btn-botanic btn-parchment btn-sm" data-pick="${it.id}">${it.label}</button>`)
          .join('')}
      </div>`;
    dock.querySelectorAll('[data-pick]').forEach((b) => {
      b.addEventListener('click', () => this._handleSeedPick(b.getAttribute('data-pick')));
    });
  }

  _handleSeedPick(id) {
    const items = this.currentLevel.pickItems || [];
    const item = items.find((x) => x.id === id);
    if (!item || this.pickFound.has(id)) return;
    if (item.correct) {
      this.sound.playCorrect();
      this.pickFound.add(id);
      this.props.markChallengeItem(id, 'correct');
      this.levelPoints += 85;
      document.querySelector(`[data-pick="${id}"]`)?.classList.add('btn-complete-chip');
      document.getElementById('seed-count-label').textContent = `Seeds Found: ${this.pickFound.size} / 2`;
      this.showToast(item.info, 'good', 2600);
      if (this.pickFound.size >= 2) {
        this.confetti.burst(65, 0.5, 0.36);
        const tok = this.runToken;
        window.setTimeout(() => { if (tok === this.runToken) { this.props.showChallengeItems([]); this.completeLevel(); } }, 1000);
      }
    } else {
      this.mistakes++;
      this.sound.playWrong();
      this.props.markChallengeItem(id, 'wrong');
      this.showToast(item.hint, 'hint', 2600);
    }
  }

  _startIdentifyPicture(lvl) {
    this.currentPhase = 'identify_pic';
    let idx = 0;

    const render = () => {
      const r = lvl.rounds[idx];
      this.plant.setVisible(true);
      this.plant.setProgress(r.progress);
      this.setRootView(r.rootView);
      this.world.setSunActive(true);
      this.cameraRig.setPreset(r.rootView ? 'roots' : 'anatomy');
      this.setInstruction(`Identify Picture ${idx + 1}/${lvl.rounds.length}`, r.prompt);

      const choices = shuffleArray(LIFE_CYCLE_STAGES.slice(1, 5));
      const dock = document.getElementById('action-dock');
      dock.innerHTML = `
        <div class="dock-panel dock-wide">
          <div class="pic-choice-grid">
            ${choices
              .map((c) => `
                <button class="pic-choice-card" data-pic="${c.id}">
                  ${getStageSVG(c.id)}
                  <span class="card-title">${c.title}</span>
                </button>`)
              .join('')}
          </div>
        </div>`;
      dock.querySelectorAll('.pic-choice-card').forEach((card) => {
        card.addEventListener('click', () => {
          const picked = card.getAttribute('data-pic');
          if (picked === r.answer) {
            this.sound.playCorrect();
            card.classList.add('correct');
            dock.querySelectorAll('button').forEach((x) => (x.disabled = true));
            this.levelPoints += 85;
            this.showToast('Spot on! Great picture recognition!', 'good');
            const tok = this.runToken;
            window.setTimeout(() => {
              if (tok !== this.runToken) return;
              idx++;
              if (idx >= lvl.rounds.length) this.completeLevel();
              else render();
            }, 850);
          } else {
            this.mistakes++;
            this.sound.playWrong();
            card.classList.add('wrong');
            this.showToast('Look closely at the live 3D plant and illustrations!', 'hint');
          }
        });
      });
    };
    render();
  }

  // ───────── LEVEL 2: PLANTING ACTIVITY ─────────
  _startStage1({ withMarker = false, onComplete }) {
    this.currentPhase = 'stage1';
    this.stage1 = { dug: false, planted: false, covered: false, marked: !withMarker };
    this.stage1WithMarker = withMarker;
    this.stage1Done = onComplete;
    this.props.resetPlantingState();
    this.props.setToolsVisibility({ seed: true, shovel: true, wateringCan: false, mound: true });
    this.props.setBeacon('shovel');
    this.plant.setVisible(false);
    this.setRootView(false);
    this.cameraRig.setPreset('plant');
    this.setInstruction('Planting Activity', 'Tap the 3D shovel (or step 1) to dig a cozy planting hole!');
    this._renderStage1Dock();
  }

  _renderStage1Dock() {
    const s = this.stage1;
    const dock = document.getElementById('action-dock');
    dock.innerHTML = `
      <div class="dock-panel">
        <button id="s1-dig" class="btn-botanic btn-bark btn-sm ${s.dug ? 'btn-complete-chip' : 'btn-pulse'}">1. Dig Hole</button>
        <button id="s1-plant" class="btn-botanic btn-marigold btn-sm ${s.planted ? 'btn-complete-chip' : s.dug ? 'btn-pulse' : ''}">2. Plant Seed</button>
        <button id="s1-cover" class="btn-botanic btn-emerald btn-sm ${s.covered ? 'btn-complete-chip' : s.planted ? 'btn-pulse' : ''}">3. Cover Soil</button>
        ${this.stage1WithMarker ? `<button id="s1-mark" class="btn-botanic btn-cerulean btn-sm ${s.marked ? 'btn-complete-chip' : s.covered ? 'btn-pulse' : ''}">4. Place Marker</button>` : ''}
      </div>`;
    document.getElementById('s1-dig').addEventListener('click', () => this._stage1Action('dig'));
    document.getElementById('s1-plant').addEventListener('click', () => this._stage1Action('plant'));
    document.getElementById('s1-cover').addEventListener('click', () => this._stage1Action('cover'));
    document.getElementById('s1-mark')?.addEventListener('click', () => this._stage1Action('mark'));
  }

  _stage1Action(action) {
    if (this.currentPhase !== 'stage1') return;
    if (action === 'dig' && !this.stage1.dug) {
      this.stage1.dug = true; this.sound.playDig(); this.props.triggerDig(); this.props.setBeacon('seed'); this.levelPoints += 50;
      this.setInstruction('Planting Activity', 'Now tap the glowing 3D seed to plant it!');
      this._renderStage1Dock();
    } else if (action === 'plant') {
      if (!this.stage1.dug) { this.sound.playWrong(); this.showToast('Dig a hole first!', 'hint'); return; }
      if (this.stage1.planted) return;
      this.stage1.planted = true; this.sound.playSeedDrop(); this.props.triggerPlantSeed(); this.props.setBeacon('shovel'); this.levelPoints += 60;
      this.setInstruction('Planting Activity', 'Cover the seed gently with soft soil!');
      this._renderStage1Dock();
    } else if (action === 'cover') {
      if (!this.stage1.planted) { this.sound.playWrong(); this.showToast('Plant the seed first!', 'hint'); return; }
      if (this.stage1.covered) return;
      this.stage1.covered = true; this.sound.playDig(); this.props.triggerCoverSeed(); this.props.setBeacon(null); this.levelPoints += 70;
      this._renderStage1Dock();
      if (!this.stage1WithMarker) {
        const tok = this.runToken;
        window.setTimeout(() => { if (tok !== this.runToken) return; this.plant.setVisible(true); this.plant.setProgress(0.02); const cb = this.stage1Done; this.stage1Done = null; if (cb) cb(); }, 1150);
      } else {
        this.setInstruction('Planting Activity', 'Tap "4. Place Marker" to mark your planted spot!');
      }
    } else if (action === 'mark') {
      if (!this.stage1.covered) { this.sound.playWrong(); this.showToast('Cover the seed first!', 'hint'); return; }
      this.stage1.marked = true; this.sound.playCorrect(); this.props.setMarkerVisible(true); this.levelPoints += 60; this._renderStage1Dock();
      const tok = this.runToken;
      window.setTimeout(() => { if (tok !== this.runToken) return; const cb = this.stage1Done; this.stage1Done = null; if (cb) cb(); }, 950);
    }
  }

  // ───────── LEVEL 5: GERMINATION PUZZLE (DARK LAB + 3-CARD ORDER) ─────────
  _startGerminationPuzzle(lvl) {
    this.currentPhase = 'stage2';
    this.stage2 = { water: false, sun: false, air: false, warmth: false, darkOn: true };
    this.stage2Req = { requireWater: true, requireSun: false, requireAir: true, requireWarmth: true };
    this.world.setDarkGermination(true);
    this.setRootView(true);
    this.plant.setVisible(true);
    this.plant.setProgress(0.03);
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: true, mound: true });
    this.props.setBeacon('wateringCan');
    this.cameraRig.setPreset('roots');
    this.setInstruction('Germination Lab', 'Add Water, Air & Warmth in dark soil, then solve the 3-card puzzle!');
    this.stage2Done = () => {
      this._startStage3Growth(0.03, lvl.growTo, true, () => {
        const subset = lvl.miniOrder.map((id) => LIFE_CYCLE_STAGES.find((s) => s.id === id)).filter(Boolean);
        this.world.setDarkGermination(false);
        this._startLifeCycleOrdering({ stages: subset, showNumbers: true, onDone: () => this.completeLevel() });
      }, false);
    };
    this._renderGermDock();
  }

  _renderGermDock() {
    const s = this.stage2;
    const ready = s.water && s.air && s.warmth;
    document.getElementById('action-dock').innerHTML = `
      <div class="dock-panel">
        <button id="g-water" class="btn-botanic btn-cerulean btn-sm ${s.water ? 'btn-complete-chip' : 'btn-pulse'}">Water</button>
        <button id="g-air" class="btn-botanic btn-teal btn-sm ${s.air ? 'btn-complete-chip' : s.water ? 'btn-pulse' : ''}">Fresh Air</button>
        <button id="g-warmth" class="btn-botanic btn-coral btn-sm ${s.warmth ? 'btn-complete-chip' : s.air ? 'btn-pulse' : ''}">Warmth</button>
        <button id="g-go" class="btn-botanic btn-emerald btn-sm ${ready ? 'btn-pulse' : ''}">Germinate!</button>
      </div>`;
    document.getElementById('g-water').addEventListener('click', () => { this._stage2Action('water'); this._renderGermDock(); });
    document.getElementById('g-air').addEventListener('click', () => { this._stage2Action('air'); this._renderGermDock(); });
    document.getElementById('g-warmth').addEventListener('click', () => { this._stage2Action('warmth'); this._renderGermDock(); });
    document.getElementById('g-go').addEventListener('click', () => this._tryStartGrowth());
  }

  // ───────── LEVEL 9: INTERACTIVE WATER & SUNLIGHT ACTIVITY ─────────
  _startWaterSunActivity() {
    this.currentPhase = 'ws_water';
    this.moisture = 12;
    this.plant.setVisible(true);
    this.plant.setProgress(0.18);
    this.setRootView(true);
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: true, mound: true });
    this.props.setBeacon('wateringCan');
    this.world.setSoilWetness(0.12);
    this.cameraRig.setPreset('care');
    this.setInstruction('Step 1 • Water', 'Pour water until soil moisture hits the green zone (60–85%)!');
    this._renderWsWaterDock();
  }

  _renderWsWaterDock() {
    const m = this.moisture;
    const inSweet = m >= 60 && m <= 85;
    document.getElementById('action-dock').innerHTML = `
      <div class="dock-panel">
        <div class="meter-wrap">
          <div class="meter-head"><span>Soil Moisture</span><span>${m}%</span></div>
          <div class="meter-track"><div class="meter-target-tag"></div><div class="meter-needle" style="left:${m}%"></div></div>
        </div>
        <button id="wm-pour" class="btn-botanic btn-cerulean btn-sm ${m < 60 ? 'btn-pulse' : ''}">Pour Water (+22%)</button>
        ${m > 85 ? `<button id="wm-dry" class="btn-botanic btn-teal btn-sm btn-pulse">Dry Breeze (-18%)</button>` : ''}
        <button id="wm-next" class="btn-botanic btn-emerald btn-sm ${inSweet ? 'btn-pulse' : ''}">Next: Sunlight!</button>
      </div>`;
    document.getElementById('wm-pour').addEventListener('click', () => this._wsPour());
    document.getElementById('wm-dry')?.addEventListener('click', () => {
      this.sound.playAirSwirl(); this.world.triggerAirSwirl(1.6); this.moisture = Math.max(0, this.moisture - 18);
      this.world.setSoilWetness(this.moisture / 100); this._renderWsWaterDock();
    });
    document.getElementById('wm-next').addEventListener('click', () => {
      if (this.moisture < 60) { this.sound.playWrong(); this.showToast('Still dry — pour more water!', 'hint'); return; }
      if (this.moisture > 85) { this.sound.playWrong(); this.showToast('Too soggy — tap Dry Breeze!', 'hint'); return; }
      this.sound.playCorrect();
      this.levelPoints += 80;
      this.currentPhase = 'ws_sun';
      this.sunCloudsLeft = new Set([0, 1, 2]);
      this.sunEnergy = 0;
      this.sunDialVal = 0.2;
      this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: true });
      this.props.setBeacon(null);
      this.world.setSunActive(true);
      this.world.setShadeCloudsActive(true);
      this.world.setSunDial(this.sunDialVal);
      this.setInstruction('Step 2 • Sunlight', 'Puff away the 3 shade clouds, then center the Sun Dial!');
      this._renderWsSunDock();
    });
  }

  _wsPour() {
    this.moisture = Math.min(100, this.moisture + 22);
    this.sound.startWaterLoop();
    this.props.triggerWaterPour(1.0);
    this.props.setBeacon(null);
    this.world.setSoilWetness(this.moisture / 100);
    this.props.setSoilWetness(this.moisture / 100);
    window.setTimeout(() => this.sound.stopWaterLoop(), 950);
    this._renderWsWaterDock();
  }

  _puffCloud(idx) {
    if (!this.world.puffShadeCloud(idx)) return;
    this.sunCloudsLeft.delete(idx);
    this.sound.playAirSwirl();
    this.levelPoints += 35;
    this.showToast(this.sunCloudsLeft.size === 0 ? 'All clear! Move the Sun Dial toward Noon!' : `${this.sunCloudsLeft.size} cloud(s) left!`, 'good');
    this._renderWsSunDock();
  }

  _renderWsSunDock() {
    const left = this.sunCloudsLeft.size;
    const dock = document.getElementById('action-dock');
    dock.innerHTML = `
      <div class="dock-panel dock-wide">
        <div class="growth-bar-wrap">
          <div class="growth-header"><span>${left > 0 ? `Clear Shade Clouds (${left} left)` : 'Leaf Sunlight Energy'}</span><span id="sun-energy-pct">${Math.round(this.sunEnergy)}%</span></div>
          <div class="growth-track"><div id="sun-energy-fill" class="growth-fill" style="width:${Math.round(this.sunEnergy)}%"></div></div>
        </div>
        <div class="slider-row" style="justify-content:center;flex-wrap:wrap;">
          ${left > 0
            ? [...this.sunCloudsLeft].map((i) => `<button class="btn-botanic btn-cerulean btn-sm btn-pulse" data-cloud="${i}">Puff Cloud ${i + 1}</button>`).join('')
            : `<span class="dock-label">Morning</span><input id="sun-dial" class="garden-slider" type="range" min="0" max="100" value="${Math.round(this.sunDialVal * 100)}" /><span class="dock-label">Afternoon</span>`
          }
        </div>
      </div>`;
    dock.querySelectorAll('[data-cloud]').forEach((b) => b.addEventListener('click', () => this._puffCloud(Number(b.getAttribute('data-cloud')))));
    document.getElementById('sun-dial')?.addEventListener('input', (e) => {
      this.sunDialVal = Number(e.target.value) / 100;
      this.world.setSunDial(this.sunDialVal);
    });
  }

  // ───────── STAGE 2 + STAGE 3 HELPERS (LEVEL 15) ─────────
  _startStage2({ requireWater = true, requireSun = true, requireAir = true, rootView = false, onReady }) {
    this.currentPhase = 'stage2';
    this.stage2 = { water: false, sun: false, air: false, warmth: false };
    this.stage2Req = { requireWater, requireSun, requireAir, requireWarmth: false };
    this.stage2Done = onReady;
    this.plant.setVisible(true);
    this.plant.setProgress(0.04);
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: requireWater, mound: true });
    this.props.setBeacon('wateringCan');
    this.setRootView(rootView);
    this.world.setSunActive(false);
    this.cameraRig.setPreset('care');
    this.setInstruction('Care Stage', 'Give water, sunlight, and fresh air so your plant can grow!');
    this._renderStage2Dock();
  }

  _renderStage2Dock() {
    const s = this.stage2;
    const allMet = s.water && s.sun && s.air;
    document.getElementById('action-dock').innerHTML = `
      <div class="dock-panel">
        <button id="s2-water" class="btn-botanic btn-cerulean btn-sm ${s.water ? 'btn-complete-chip' : 'btn-pulse'}">Water</button>
        <button id="s2-sun" class="btn-botanic btn-marigold btn-sm ${s.sun ? 'btn-complete-chip' : s.water ? 'btn-pulse' : ''}">Sunlight</button>
        <button id="s2-air" class="btn-botanic btn-teal btn-sm ${s.air ? 'btn-complete-chip' : ''}">Fresh Air</button>
        <button id="s2-grow" class="btn-botanic btn-emerald btn-sm ${allMet ? 'btn-pulse' : ''}">Watch It Grow!</button>
      </div>`;
    document.getElementById('s2-water').addEventListener('click', () => this._stage2Action('water'));
    document.getElementById('s2-sun').addEventListener('click', () => this._stage2Action('sun'));
    document.getElementById('s2-air').addEventListener('click', () => this._stage2Action('air'));
    document.getElementById('s2-grow').addEventListener('click', () => this._tryStartGrowth());
  }

  _stage2Action(action) {
    if (this.currentPhase !== 'stage2') return;
    if (action === 'water') {
      this.stage2.water = true; this.sound.startWaterLoop(); this.props.triggerWaterPour(2.0);
      this.world.setSoilWetness(0.88); this.props.setSoilWetness(0.88); this.props.setBeacon(null); this.levelPoints += 60;
      this.showToast('Soil is wonderfully damp!', 'good');
      window.setTimeout(() => this.sound.stopWaterLoop(), 2000);
    } else if (action === 'sun') {
      this.stage2.sun = true; this.sound.playSunActivate(); this.world.setSunActive(true); this.levelPoints += 60;
      this.showToast('Golden sunlight rays reach the garden!', 'good');
    } else if (action === 'air') {
      this.stage2.air = true; this.sound.playAirSwirl(); this.world.triggerAirSwirl(2.4); this.levelPoints += 50;
      this.showToast('Fresh air flows around your plant!', 'good');
    } else if (action === 'warmth') {
      this.stage2.warmth = true; this.sound.playSunActivate(); this.world.triggerCelebration(1.2); this.levelPoints += 50;
      this.showToast('Cozy warmth wakes the seed!', 'good');
    }
    if (this.currentLevel?.mode === 'final_mixed') this._renderStage2Dock();
  }

  _tryStartGrowth() {
    const r = this.stage2Req;
    const s = this.stage2;
    if (r.requireWater && !s.water) { this.sound.playWrong(); this.showToast('Pour water first!', 'hint'); return; }
    if (r.requireSun && !s.sun) { this.sound.playWrong(); this.showToast('Don’t forget sunlight!', 'hint'); return; }
    if (r.requireAir && !s.air) { this.sound.playWrong(); this.showToast('Give fresh air too!', 'hint'); return; }
    if (r.requireWarmth && !s.warmth) { this.sound.playWrong(); this.showToast('Add suitable warmth first!', 'hint'); return; }
    this.sound.stopWaterLoop();
    const cb = this.stage2Done;
    this.stage2Done = null;
    if (cb) cb();
  }

  _startStage3Growth(from = 0, to = 1, showRoots = true, onDone, celebrateBloom = true) {
    this.currentPhase = 'stage3';
    this.plant.setVisible(true);
    this.plant.setProgress(from);
    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: true });
    this.props.setBeacon(null);
    this.setRootView(showRoots);
    this.cameraRig.setPreset(to > 0.7 ? 'growHigh' : 'grow');
    this.setInstruction('Watch It Grow!', 'Watch smoothly as your 3D plant transforms!');
    document.getElementById('action-dock').innerHTML = `
      <div class="dock-panel">
        <div class="growth-bar-wrap">
          <div class="growth-header"><span id="live-growth-stage">${this.plant.getCurrentStageLabel()}</span><span id="live-growth-pct">${Math.round(from * 100)}%</span></div>
          <div class="growth-track"><div id="live-growth-fill" class="growth-fill" style="width:${Math.round(from * 100)}%"></div></div>
        </div>
      </div>`;
    const span = Math.max(0.2, to - from);
    this.growthAnim = {
      from, to, progress: 0, speed: 1 / (2.5 + span * 5.2), bloomFired: false, celebrateBloom,
      onDone: () => { this.levelPoints += 100; if (onDone) onDone(); },
    };
  }

  // ───────── ACTIVITY 6: ARRANGE LIFE CYCLE ORDER ─────────
  _startLifeCycleOrdering({ stages = LIFE_CYCLE_STAGES, showNumbers = false, onDone }) {
    this.currentPhase = 'lifecycle';
    this.activeStages = stages;
    this.showNumbersHint = showNumbers;
    this.selectedCardId = null;
    this.placedSlots = {};
    this.lifecycleDone = onDone;
    this.shuffledCards = shuffleArray(stages);

    this.props.setToolsVisibility({ seed: false, shovel: false, wateringCan: false, mound: true });
    this.world.setSunActive(true);
    this.setRootView(false);
    this.cameraRig.setPreset('lifecycle');
    this.setInstruction('Arrange in Order', 'Drag & drop (or tap card then tap slot) in the correct life-cycle order!');
    this._renderLifeCycleBoard();
  }

  _renderLifeCycleBoard() {
    const stages = this.activeStages;
    const dock = document.getElementById('action-dock');
    const usedIds = new Set(Object.values(this.placedSlots));
    const colsStyle = `grid-template-columns: repeat(${stages.length}, minmax(0, 1fr));`;
    dock.innerHTML = `
      <div class="dock-panel dock-wide">
        <div class="cycle-slots-row" style="${stages.length === 3 ? 'max-width:440px;' + colsStyle : ''}">
          ${stages
            .map((st, idx) => {
              const placedId = this.placedSlots[idx];
              const placedStage = placedId ? stages.find((x) => x.id === placedId) : null;
              return `
                <div class="cycle-slot ${placedStage ? 'slot-filled' : ''}" data-slot="${idx}" tabindex="0" role="button" aria-label="Slot ${idx + 1}">
                  ${placedStage ? `${getStageSVG(placedStage.id)}<span class="card-title">✓ ${placedStage.title}</span>` : `<span class="slot-placeholder">${this.showNumbersHint ? `Step ${idx + 1}` : 'Drop here'}</span>`}
                </div>`;
            })
            .join('')}
        </div>
        <div class="cycle-bank-row" style="${stages.length === 3 ? 'max-width:440px;' + colsStyle : ''}">
          ${this.shuffledCards
            .map((c) => `
              <div class="cycle-card ${usedIds.has(c.id) ? 'used' : ''} ${this.selectedCardId === c.id ? 'selected' : ''}"
                draggable="true" data-card="${c.id}" tabindex="0" role="button" aria-label="${c.title}">
                ${getStageSVG(c.id)}
                <span class="card-title">${c.title}</span>
              </div>`)
            .join('')}
        </div>
      </div>`;

    dock.querySelectorAll('.cycle-card:not(.used)').forEach((card) => {
      const id = card.getAttribute('data-card');
      card.addEventListener('dragstart', (e) => { this.sound.playCardPickup(); this.selectedCardId = id; card.classList.add('dragging'); e.dataTransfer?.setData('text/plain', id); });
      card.addEventListener('dragend', () => card.classList.remove('dragging'));
      card.addEventListener('click', () => {
        if (card.dataset.skipNextClick) { delete card.dataset.skipNextClick; return; }
        this.sound.playCardPickup();
        this.selectedCardId = this.selectedCardId === id ? null : id;
        this._renderLifeCycleBoard();
      });
      this._attachTouchDrag(card, {
        payloadId: id,
        slotSelector: '.cycle-slot',
        slotAttr: 'data-slot',
        isSlotFilled: (key) => Boolean(this.placedSlots[Number(key)]),
        onDrop: (cardId, slotKey, slotEl) => this._tryPlaceCard(cardId, Number(slotKey), slotEl),
      });
    });

    dock.querySelectorAll('.cycle-slot').forEach((slot) => {
      const slotIdx = Number(slot.getAttribute('data-slot'));
      slot.addEventListener('dragover', (e) => { e.preventDefault(); if (!this.placedSlots[slotIdx]) slot.classList.add('slot-hover'); });
      slot.addEventListener('dragleave', () => slot.classList.remove('slot-hover'));
      slot.addEventListener('drop', (e) => { e.preventDefault(); slot.classList.remove('slot-hover'); const id = e.dataTransfer?.getData('text/plain') || this.selectedCardId; if (id) this._tryPlaceCard(id, slotIdx, slot); });
      slot.addEventListener('click', () => { if (this.selectedCardId) this._tryPlaceCard(this.selectedCardId, slotIdx, slot); });
    });
  }

  _tryPlaceCard(cardId, slotIdx, slotEl) {
    if (this.placedSlots[slotIdx]) return;
    const expected = this.activeStages[slotIdx];
    if (cardId === expected.id) {
      this.sound.playCorrect();
      this.placedSlots[slotIdx] = cardId;
      this.selectedCardId = null;
      this.levelPoints += 65;
      this.plant.setVisible(true);
      this.plant.setProgress(expected.progress);
      this.setRootView(expected.id === 'germination');
      this.showToast(`Correct! ${expected.title}: ${expected.fact}`, 'good', 2500);
      this._renderLifeCycleBoard();
      if (Object.keys(this.placedSlots).length === this.activeStages.length) {
        this.confetti.grandBurst();
        this.sound.playBloom();
        this.world.triggerCelebration(3.5);
        const tok = this.runToken;
        window.setTimeout(() => { if (tok !== this.runToken) return; const cb = this.lifecycleDone; this.lifecycleDone = null; if (cb) cb(); }, 1100);
      }
    } else {
      this.mistakes++;
      this.sound.playWrong();
      slotEl?.classList.add('slot-wrong');
      window.setTimeout(() => slotEl?.classList.remove('slot-wrong'), 350);
      const hintCard = this.activeStages.find((x) => x.id === cardId);
      const msg = slotIdx === 0 ? 'Friendly hint: Every plant begins as a Seed!' : `Oops! "${hintCard?.title}" goes in a different spot. What comes right after ${this.activeStages[slotIdx - 1]?.title}?`;
      this.showToast(msg, 'hint', 2800);
      this.selectedCardId = null;
      this._renderLifeCycleBoard();
    }
  }

  // ───────── LEVEL 15: FINAL MIXED CHALLENGE ─────────
  _startFinalMixed(lvl) {
    this._startStage1({
      withMarker: false,
      onComplete: () => {
        this._startStage2({
          requireWater: true, requireSun: true, requireAir: true, rootView: false,
          onReady: () => {
            this._startStage3Growth(0.0, 1.0, true, () => {
              this._startMcqSeries([lvl.finalMcq], () => {
                this._startFillBlanks([lvl.finalBlank], () => {
                  this._startLifeCycleOrdering({ stages: LIFE_CYCLE_STAGES, showNumbers: false, onDone: () => this.completeLevel() });
                });
              });
            });
          },
        });
      },
    });
  }

  _updateAnatomyPins() {
    const wrap = document.getElementById('anatomy-pins');
    if (!this.activeAnatomyPins.length || this.screen !== 'playing' || !this.webglReady) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    if (wrap.children.length !== this.activeAnatomyPins.length) {
      wrap.innerHTML = this.activeAnatomyPins.map((p) => `<div class="anatomy-pin">${p.label}</div>`).join('');
    }
    const rect = this.canvas.getBoundingClientRect();
    this.activeAnatomyPins.forEach((p, idx) => {
      const wp = this.plant.getAnatomyWorldPosition(p.part).clone();
      wp.project(this.camera);
      const x = (wp.x * 0.5 + 0.5) * rect.width;
      const y = (-wp.y * 0.5 + 0.5) * rect.height;
      const el = wrap.children[idx];
      if (el) { el.style.left = `${x}px`; el.style.top = `${y}px`; }
    });
  }

  // ───────── COMPLETION & REWARDS ─────────
  completeLevel() {
    if (!this.currentLevel) return;
    this._clearDndOverlay();
    this.sound.stopWaterLoop();
    this.sound.playLevelComplete();
    this.world.triggerCelebration(4.2);
    this.world.setDarkGermination(false);
    this.confetti.grandBurst();
    this.cameraRig.setPreset('celebrate');

    const prevCompleted = this._completedCount();
    const starsEarned = this.mistakes === 0 ? 3 : this.mistakes <= 2 ? 2 : 1;
    if (starsEarned > (this.save.stars[this.currentLevel.id] || 0)) {
      this.save.stars[this.currentLevel.id] = starsEarned;
    }
    const pts = Math.max(150, this.levelPoints + starsEarned * 80);
    this.save.totalScore += pts;
    this._persistSave();
    const newCompleted = this._completedCount();
    this._syncSaveUI();

    const newlyUnlocked = DECORATION_UNLOCKS.find((d) => prevCompleted < d.count && newCompleted >= d.count);
    document.getElementById('complete-stars').innerHTML = [1, 2, 3].map((n) => iconMarkup(n <= starsEarned ? 'star' : 'starEmpty')).join('');
    document.getElementById('complete-heading').textContent = this.currentLevel.isFinale ? 'You are a Plant Expert!' : starsEarned === 3 ? 'Wonderful Gardening!' : 'Great Job!';
    document.getElementById('complete-message').textContent = this.currentLevel.rewardMsg;
    document.getElementById('complete-fact').textContent = this.currentLevel.fact;
    document.getElementById('complete-points').textContent = `+${pts}`;

    const unlockEl = document.getElementById('complete-unlock');
    if (newlyUnlocked) {
      unlockEl.textContent = `Unlocked Garden Decoration: ${newlyUnlocked.label}!`;
      unlockEl.classList.remove('hidden');
    } else {
      unlockEl.classList.add('hidden');
    }

    document.getElementById('btn-complete-next').textContent = this.currentLevel.id < LEVELS.length ? 'Next Level →' : 'Finish!';
    this._showModal('modal-complete');
    const cheerHeading = this.currentLevel.isFinale ? 'You are a Plant Expert!' : starsEarned === 3 ? 'Wonderful Gardening!' : 'Great Job!';
    this.intelli?.speakMessage(`${cheerHeading} ${this.currentLevel.rewardMsg}`, 'main');
  }
}

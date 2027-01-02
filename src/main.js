import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GameAudio } from './audio/audioSystem.js';
import { DevEventLogger } from './game/devLogger.js';
import { DIFFICULTY_PRESETS, getDayEscalation } from './game/difficultySystem.js';
import { createRoadEncounter, pickRandomEncounterKind } from './game/encounterSystem.js';
import { CargoInventory, ITEM_CATALOG } from './game/inventorySystem.js';
import { generateRouteChoices } from './game/routeSystem.js';
import { getBondRankLabel, getStoryEventForDay } from './game/storySystem.js';
import { TipsArchive } from './game/tipsArchive.js';
import { computeFaultEffects, FAULT_CATALOG, formatFaultLabel, rollStarterFaults } from './game/truckFaults.js';
import {
  attemptGearShift,
  createInitialVehicleState,
  DRIVETRAIN_CONSTANTS,
  stepVehiclePhysics,
} from './physics/drivetrain.js';
import { computeCompassInfo, FogOfWarMap } from './ui/fogMap.js';
import { GamepadMenuNavigator } from './ui/gamepadMenuNav.js';
import { GameUiOverlay } from './ui/uiOverlay.js';
import { buildCarryableItemMesh, syncCargoBed3D } from './world/cargoBed3D.js';
import { ENEMY_CATALOG, updateEnemyAnimation } from './world/enemyModels.js';
import { updateHarukaAnimation } from './world/harukaModel.js';
import {
  CinematicGradeShader,
  createProceduralEnvironment,
  updateAnimatedWater,
} from './world/pbrMaterials.js';
import { spawnRealtimeRoadsideEvent, triggerSurvivorAmbush } from './world/roadsideEvents.js';
import { createSmokeSystem } from './world/sceneryProps.js';
import {
  AMMO_TYPES,
  buildAllWeaponViewmodels,
  createMultiShellCasingSystem,
  pickAmmoLootKind,
  rollMerchantWeaponStock,
  WEAPON_ORDER,
  WEAPON_SPECS,
} from './world/weaponModels.js';
import { WebXrManager } from './world/webxrManager.js';
import {
  applyWeatherAtmosphere,
  buildRoadStage,
  buildTruckRig,
  buildTutorialStage,
  createRainSystem,
  createSkyDome,
  lerpWeatherAtmosphere,
  loadAllAssets,
  spawnEncounterActors,
} from './world/worldBuilder.js';

const SAVE_KEY = 'ktora_travel_save_v2';
const HIGH_SCORE_KEY = 'ktora_travel_high_score_v2';
const MAX_DAYS = 5;

const GEAR_SHIFTER_3D_ANGLES = {
  [-1]: [0.24, -0.24],
  0: [0.0, 0.0],
  1: [-0.22, 0.24],
  2: [-0.22, -0.24],
  3: [0.0, 0.24],
  4: [0.0, -0.24],
  5: [0.22, 0.24],
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function removeKey(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

class KtoraTravelGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#d9a882', 0.0052);
    this.scene.environment = createProceduralEnvironment(this.renderer);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 380);
    this.scene.add(this.camera);

    // PS1 Retro Hardware Post-Processing Pipeline (Render -> Subtle Bloom -> 240p RGB555 Bayer Dither -> Output)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(1);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.24,
      0.42,
      0.94
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(CinematicGradeShader);
    this.syncPs1VirtualRes();
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());

    this.hemiLight = new THREE.HemisphereLight('#b8d6f0', '#5c5240', 1.35);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff0d2', 2.75);
    this.sunLight.position.set(22, 34, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    this.sunLight.shadow.camera.left = -30;
    this.sunLight.shadow.camera.right = 30;
    this.sunLight.shadow.camera.top = 30;
    this.sunLight.shadow.camera.bottom = -30;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const fillLight = new THREE.DirectionalLight('#8ab4d8', 0.55);
    fillLight.position.set(-18, 12, -16);
    this.scene.add(fillLight);

    const sky = createSkyDome();
    this.skyMesh = sky.mesh;
    this.skyUniforms = sky.uniforms;
    this.scene.add(this.skyMesh);

    this.rainPoints = createRainSystem();
    this.scene.add(this.rainPoints);

    this.audio = new GameAudio();
    this.inventory = new CargoInventory();

    this.templates = null;
    this.truckRig = null;
    this.weaponView = null;
    this.stage = null;

    this.screen = 'title';
    this.phase = 'tutorial';
    this.prevDrivePhase = 'tutorial';
    this.transmissionMode = 'real_mt';
    this.paused = false;
    this.inventoryOpen = false;
    this.weather = 'clear';
    this.weatherShiftStage = 0;

    this.day = 1;
    this.score = 0;
    this.highScore = 0;
    this.savedRun = null;
    this.currentRoute = null;
    this.routeChoices = [];
    this.gateOpenProgress = 0;
    this.harukaTalkTimer = 0;
    this.harukaDisplayTimer = 0;
    this.harukaMood = 'normal';
    this.harukaText = '';
    this.harukaSub = '';
    this.harukaCooldowns = new Map();
    this.activeEncounter = null;
    this.encounterTriggerZs = [];
    this.usedEncounterKinds = new Set();
    this.toxicTickTimer = 0;
    this.ignitionGraceTimer = 0;
    this.dismountLockTimer = 0;
    this.assistShiftClutchTimer = 0;
    this.wheelClutchTarget = null;
    this.rollbackWarnCooldown = 0;
    this.cameraMode = 'cab'; // 'cab' | 'chase'
    this.headlightsOn = false;
    this.exhaustEmitTimer = 0;
    this.adsActive = false;
    this.tracerTimer = 0;
    this.tracerLines = [];
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0 })
      );
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracerLines.push(line);
    }

    this.enemyTracerTimer = 0;
    const enemyTracerGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
    this.enemyTracerLine = new THREE.Line(
      enemyTracerGeo,
      new THREE.LineBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0 })
    );
    this.enemyTracerLine.frustumCulled = false;
    this.scene.add(this.enemyTracerLine);

    this.smoke = createSmokeSystem(this.scene);
    this.shellCasings = createMultiShellCasingSystem(this.scene);
    this.devLog = new DevEventLogger(160);
    this.deathCause = '';
    this.gamepadConnected = false;
    this.activeInputMode = this.isTouchLayout() ? 'touch' : 'keyboard';
    this.simTime = 0;
    this.lastFrameMs = 0;
    this.dashRedrawAccum = 0;

    this.tutorial = {
      step: 0,
      completed: false,
      stalls: 0,
      coneHits: 0,
      hillStopZ: -278,
      hillBitePraised: false,
    };

    this.vehicle = createInitialVehicleState();
    this.combat = {
      x: 2,
      y: 1.55,
      z: 0,
      yaw: 0,
      pitch: 0,
      hp: 100,
      maxHp: 100,
      weaponId: 'revolver',
      mags: this.createDefaultMags(),
      ammo: 6,
      magSize: 6,
      ammoPool: this.createDefaultAmmoPool(),
      reserveAmmo: 24,
      reloading: 0,
      reloadDuration: 1.85,
      reloadStage: 'idle',
      manualReloadState: 'idle', // 'idle' | 'need_ammo' | 'need_close' (VR manual reload)
      reloadSpentCount: 0,
      reloadEjected: false,
      reloadLoaded: false,
      reloadClosed: false,
      boltTimer: 0,
      boltDuration: 0.72,
      boltEjected: false,
      pumpTimer: 0,
      pumpDuration: 0.44,
      pumpEjected: false,
      slideKick: 0,
      fireCooldown: 0,
      weaponRecoil: 0,
      recoilPitch: 0,
      recoilYaw: 0,
      bloom: 0,
      cylinderAngle: 0,
      cylinderTargetAngle: 0,
      hammerCock: 0,
      smokeWispTimer: 0,
      damageFlash: 0,
      hitMarker: 0,
    };

    this.keys = new Set();
    this.virtualInputs = {};
    this.analogPedals = { clutch: null, brake: null, gas: null };
    this.analogSteer = null;
    this.touchMove = { x: 0, y: 0 };
    this.prevGamepadShiftUp = false;
    this.prevGamepadShiftDown = false;
    this.pointerDragging = false;
    this.mouseFireHeld = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.raycaster = new THREE.Raycaster();

    this.difficulty = 'normal';
    this.bond = 0;
    this.junk = 30;
    this.storyActive = false;
    this.merchantActive = false;
    this.merchantStockDay = 0;
    this.merchantWeaponStock = [];
    this.tips = new TipsArchive();
    this.tipsOpen = false;
    this.ctrlOpen = false;
    this.mapOpen = false;
    this.faults = [];
    this.fogMap = new FogOfWarMap();
    this.gpMenuNav = new GamepadMenuNavigator();
    this.carryingItem = null;
    this.carryPrompt = '';
    this.lastMinimapDraw = 0;
    this.heldCarryAnchor = new THREE.Group();
    this.heldCarryAnchor.position.set(0, -0.36, -0.58);
    this.camera.add(this.heldCarryAnchor);

    this.vrPrefs = loadJson('ktora_vr_prefs_v1', { shiftStyle: 'hybrid', steerStyle: 'hybrid', reloadStyle: 'auto' });
    if (!this.vrPrefs.reloadStyle) this.vrPrefs.reloadStyle = 'auto';
    this.roadsideEvents = [];
    this.activeRoadsideEvent = null;
    this.xr = new WebXrManager(this.renderer, this.scene, this.camera);
    this.xr.setVrPrefs(this.vrPrefs);
    this.xr.onStateChange = (active) => {
      this.ui.setVrState(this.xr.supported, active);
    };

    this.ui = new GameUiOverlay({
      onStartNew: (skipTut) => this.startNewGame(skipTut),
      onContinue: () => this.continueSavedGame(),
      onSetMode: (mode) => this.setTransmissionMode(mode),
      onSetDifficulty: (diff) => {
        this.difficulty = diff;
        this.ui.setDifficulty(diff);
      },
      onToggleVr: () => this.toggleVrMode(),
      onToggleMode: () => this.setTransmissionMode(this.transmissionMode === 'real_mt' ? 'assist_seq' : 'real_mt'),
      onToggle4WD: () => this.toggle4WD(),
      onToggleCamera: () => this.toggleCamera(),
      onToggleHeadlights: () => this.toggleHeadlights(),
      onSkipTutorial: () => this.completeTutorialAndExit(),
      onRetryTutorial: () => this.retryTutorialCheckpoint(),
      onToggleInventory: (force) => this.toggleInventory(force),
      onToggleMap: (force) => this.toggleMap(force),
      onDropCarriedItem: () => this.dropCarriedItem(),
      onRepairFault: (faultId) => this.repairFaultFromCargo(faultId),
      onInventoryChanged: () => this.syncCargo3D(),
      onOpenMerchant: () => this.openMerchantModal(),
      onCloseMerchant: () => this.closeMerchantModal(),
      onToggleTips: (force) => this.toggleTips(force),
      onToggleCtrlSettings: (force) => this.toggleCtrlSettings(force),
      onSetVrPref: (key, val) => this.setVrPref(key, val),
      onActionPrompt: () => {
        if (this.phase === 'onfoot' && this.tryCarryOrLoadAction()) return;
        if (!this.tryInteractRoadsideEvent()) this.dismountOrBoard();
      },
      onDismountOrBoard: () => this.dismountOrBoard(),
      onSelectRoute: (route) => this.startRouteStage(route),
      onSelectEncounterChoice: (choice) => this.resolveEncounter(choice),
      onUseItem: (id) => this.useInventoryItem(id),
      onSwapWeaponFromCargo: (id) => this.swapWeaponFromCargo(id),
      onUpgradeTruck: (type) => this.upgradeTruck(type),
      onToggleMute: () => this.ui.setMutedIcon(this.audio.toggleMute()),
      onRestart: () => this.startNewGame(false),
      onClearDevLog: () => this.devLog.reset(),
      onCopyDevLog: () => {
        const text = this.devLog.toPlainText() || '(ログなし)';
        navigator.clipboard?.writeText?.(text).catch(() => {});
      },
      onVirtualControl: (c, active) => {
        this.virtualInputs[c] = active;
      },
      onAnalogPedal: (pedal, value) => {
        this.audio.unlockAndStartBgm();
        this.analogPedals[pedal] = value;
        if (pedal === 'clutch') this.wheelClutchTarget = null;
      },
      onAnalogSteer: (value) => {
        this.audio.unlockAndStartBgm();
        this.analogSteer = value;
      },
      onTouchMove: (x, y) => {
        this.touchMove.x = x;
        this.touchMove.y = y;
      },
      onSelectGear: (gear) => {
        this.audio.unlockAndStartBgm();
        this.selectGearDirect(gear);
      },
      onToggleHandbrake: () => this.toggleHandbrake(),
      onCycleRadio: () => this.cycleRadio(),
      onVirtualAction: (act) => {
        this.audio.unlockAndStartBgm();
        if (act === 'ignite') this.toggleIgnition();
        else if (act === 'shiftUp') this.shiftSequential(1);
        else if (act === 'shiftDown') this.shiftSequential(-1);
        else if (act === 'fire') this.fireWeapon();
        else if (act === 'reload') this.startReload();
      },
    });

    this.devLog.onChange((entries) => this.ui.renderDevLog(entries));
    this.ui.setInputMode(this.activeInputMode);

    this.bindInputs();
    this.registerWindowHandle();
  }

  syncPs1VirtualRes() {
    if (!this.gradePass?.uniforms?.uVirtualRes) return;
    const aspect = Math.max(0.5, window.innerWidth / Math.max(1, window.innerHeight));
    const vh = 240;
    const vw = Math.max(180, Math.round(vh * aspect));
    this.gradePass.uniforms.uVirtualRes.value.set(vw, vh);
  }

  getInputMode() {
    return this.activeInputMode;
  }

  setActiveInputMode(mode) {
    if (this.activeInputMode === mode) return;
    this.activeInputMode = mode;
    this.ui.setInputMode(mode);
    this.devLog.log('INPUT', `操作モード切替: ${mode}`, 'info');
  }

  getCtrl() {
    const mode = this.activeInputMode;
    if (mode === 'gamepad') {
      return {
        mode,
        ign: '[Y]ボタン',
        hb: '[B]ボタン',
        clutch: 'Rスティック下(0〜100%アナログ)',
        clutchShift: 'Rスティックを下へ倒しながら',
        halfClutch: 'Rスティックを半分下へ倒す',
        gas: '[RT]トリガー',
        brake: '[LT]トリガー',
        shift1: 'Rスティック下＋[RB]',
        shift2: 'Rスティック下＋[RB]',
        shiftSeqUp: '[RB]ボタン',
        fourWd: '[十字▲]',
        inv: '[十字◀]',
        dismount: '[A]ボタン',
        board: '[A]ボタン',
        footSub: 'Lスティック移動 / Rスティック視点 / [LT]照準 / [RT]射撃 / [X]リロード / [十字◀]荷台で武器交換 / [A]乗車',
      };
    }
    if (mode === 'touch') {
      return {
        mode,
        ign: '左下の「🔑 始動」',
        hb: '左下の「サイドB」',
        clutch: '左下の「クラッチ」ペダル',
        clutchShift: '「クラッチ」を上まで押さえながら',
        halfClutch: '「クラッチ」ペダルを真ん中(50%)に合わせる',
        gas: '「アクセル」ペダル',
        brake: '「ブレーキ」ペダル',
        shift1: '「クラッチ」を押さえながらHゲート「1」',
        shift2: '「クラッチ」を押さえながらHゲート「2」',
        shiftSeqUp: '右下の「▲ UP」',
        fourWd: '下部メーターの「2WD」スイッチ',
        inv: '上部の「📦 荷台」',
        dismount: '「🚪 降車」ボタン',
        board: '「乗車」ボタン',
        footSub: '左スティック移動 / 画面ドラッグ視点 / 射撃・リロード / 荷台で武器交換',
      };
    }
    return {
      mode,
      ign: '[F]キー',
      hb: '[B]キー',
      clutch: '[Space] / [C](半クラ)',
      clutchShift: 'クラッチ [Space] を踏み込んで',
      halfClutch: '[C]キー（半クラ固定）',
      gas: 'アクセル [W]',
      brake: 'ブレーキ [S]',
      shift1: '[Space + 1]（またはHゲート「1」）',
      shift2: '[Space + 2]（またはHゲート「2」）',
      shiftSeqUp: '[E]キー（または「▲ UP」）',
      fourWd: '[G]キー',
      inv: '[I]キー',
      dismount: '[F]キー',
      board: '[F]キー',
      footSub: 'WASD移動 / 右クリック照準 / 左クリック射撃 / [R]リロード / [I]荷台で武器交換 / [F]乗車',
    };
  }

  syncCargo3D() {
    if (this.truckRig?.cargoBedGroup) {
      syncCargoBed3D(this.truckRig.cargoBedGroup, this.inventory, this.inventoryOpen);
    }
  }

  async toggleVrMode() {
    this.audio.unlockAndStartBgm();
    if (!this.xr.supported) {
      if (this.screen === 'playing') {
        this.speakHaruka('このブラウザはWebXR（VR）非対応みたい。Meta Quest等のVRブラウザで開くと軽トラの運転席にVR乗車できるよ！', {
          mood: 'normal',
          category: 'vr_unsup',
          cooldownSec: 5,
        });
      }
      return;
    }
    if (this.screen === 'title') {
      this.startNewGame(false);
    }
    await this.xr.toggleVr();
  }

  async init() {
    this.savedRun = loadJson(SAVE_KEY, null);
    this.highScore = Number(loadJson(HIGH_SCORE_KEY, 0)) || 0;

    const [templates, xrOk] = await Promise.all([
      loadAllAssets(),
      this.xr.checkSupport(),
      this.audio.preload(),
    ]);
    this.templates = templates;
    this.ui.setVrState(xrOk, false);

    this.truckRig = buildTruckRig(this.templates);
    this.scene.add(this.truckRig.root);
    this.syncCargo3D();

    this.weaponView = buildAllWeaponViewmodels();
    this.camera.add(this.weaponView.group);

    this.loadTutorialCourse();
    this.ui.setTransmissionMode(this.transmissionMode);
    this.ui.setCtrlSettingsUi(this.transmissionMode, this.vrPrefs);
    this.ui.setDifficulty(this.difficulty);
    this.ui.setBondUi(this.bond);
    this.ui.setMutedIcon(this.audio.isMuted());
    this.ui.showRadioChannel(this.audio.getChannelMeta(), false);
    this.ui.setReady(Boolean(this.savedRun && this.savedRun.day >= 1));

    setInterval(() => {
      if (this.screen === 'playing') {
        saveJson(SAVE_KEY, this.buildSaveSnapshot());
        saveJson(HIGH_SCORE_KEY, Math.max(this.highScore, this.score));
      }
    }, 10000);

    // WebXR-compatible animation loop
    this.renderer.setAnimationLoop((t) => this.loop(t));
  }

  toggleCtrlSettings(force) {
    this.ctrlOpen = force ?? !this.ctrlOpen;
    this.audio.play('ui');
    if (this.ctrlOpen) {
      this.ui.setCtrlSettingsUi(this.transmissionMode, this.vrPrefs);
      this.keys.clear();
      this.analogPedals = { clutch: null, brake: null, gas: null };
    }
    this.ui.updateScreenVisibility(
      this.screen,
      this.phase,
      this.inventoryOpen,
      Boolean(this.activeEncounter),
      this.storyActive,
      this.merchantActive,
      this.tipsOpen,
      this.ctrlOpen,
      this.mapOpen
    );
  }

  toggleMap(force) {
    if (this.screen !== 'playing' || this.phase === 'route_select') return;
    this.mapOpen = force ?? !this.mapOpen;
    this.audio.play('ui');
    if (this.mapOpen) {
      this.keys.clear();
      this.analogPedals = { clutch: null, brake: null, gas: null };
      this.renderFogMaps(true);
    }
    this.ui.updateScreenVisibility(
      this.screen,
      this.phase,
      this.inventoryOpen,
      Boolean(this.activeEncounter),
      this.storyActive,
      this.merchantActive,
      this.tipsOpen,
      this.ctrlOpen,
      this.mapOpen
    );
  }

  setVrPref(key, val) {
    if (key !== 'shiftStyle' && key !== 'steerStyle' && key !== 'reloadStyle') return;
    this.vrPrefs = { ...this.vrPrefs, [key]: val };
    this.xr.setVrPrefs(this.vrPrefs);
    saveJson('ktora_vr_prefs_v1', this.vrPrefs);
    this.ui.setCtrlSettingsUi(this.transmissionMode, this.vrPrefs);
    this.audio.play('ui');
  }

  setTransmissionMode(mode) {
    this.transmissionMode = mode;
    this.ui.setTransmissionMode(mode);
    this.ui.setCtrlSettingsUi(this.transmissionMode, this.vrPrefs);
    if (this.screen === 'playing') {
      const c = this.getCtrl();
      this.speakHaruka(
        mode === 'real_mt'
          ? `リアルMT（Hパターン）に切替！${c.clutchShift}${c.mode === 'gamepad' ? ' [RB]UP / [LB・X]DN で本格シフト！' : ' ギアを入れて本格シフト！'}`
          : `簡易シーケンシャルに切替！${c.shiftSeqUp} / ${c.mode === 'gamepad' ? '[LB・X]' : c.mode === 'touch' ? '「▼ DN」' : '[Q]'} で自動クラッチ変速できるよ！`,
        { mood: 'happy', category: 'mode_switch', cooldownSec: 2.0, displaySec: 4.5 }
      );
    }
  }

  bindInputs() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer?.setSize(window.innerWidth, window.innerHeight);
      this.syncPs1VirtualRes();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.analogPedals = { clutch: null, brake: null, gas: null };
        this.audio.updateEngine(false, 0, 0, false, 0);
      }
    });

    document.addEventListener('inv-rerender', () => {
      if (this.inventoryOpen) this.ui.renderInventory(this.inventory, this.vehicle, this.combat, this.faults);
    });

    // Mouse wheel: analog clutch while driving (weapon switching is via Cargo Bed [I]!)
    window.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'playing' || this.inventoryOpen || this.activeEncounter || this.tipsOpen || this.mapOpen) return;
        if (this.phase !== 'tutorial' && this.phase !== 'driving') return;
        const base = this.wheelClutchTarget ?? this.vehicle.clutch;
        const delta = e.deltaY > 0 ? 0.08 : -0.08; // scroll down = press clutch, scroll up = release
        this.wheelClutchTarget = Math.max(0, Math.min(1, base + delta));
        if (this.wheelClutchTarget <= 0.02) this.wheelClutchTarget = null;
      },
      { passive: true }
    );

    window.addEventListener('keydown', (e) => {
      // DEV-ONLY: F3 toggles diagnostic event log panel (remove before release)
      if (e.code === 'F3') {
        e.preventDefault();
        this.ui.toggleDevLog();
        return;
      }
      if (e.code === 'Escape' && this.ctrlOpen) {
        this.toggleCtrlSettings(false);
        return;
      }
      if (this.screen !== 'playing') return;
      if (this.activeInputMode === 'gamepad') this.setActiveInputMode('keyboard');
      if (e.code === 'Space') {
        e.preventDefault();
        this.wheelClutchTarget = null;
      }
      this.keys.add(e.code);
      if (e.repeat) return;

      if (e.code === 'Tab') {
        e.preventDefault();
        if (this.phase !== 'route_select' && !this.inventoryOpen && !this.merchantActive && !this.storyActive) {
          this.toggleMap();
        }
        return;
      }
      if (e.code === 'Escape' && this.mapOpen) {
        this.toggleMap(false);
        return;
      }
      if (e.code === 'KeyH') {
        e.preventDefault();
        this.toggleTips();
        return;
      }
      if (e.code === 'Escape' && this.tipsOpen) {
        this.toggleTips(false);
        return;
      }
      if (this.tipsOpen || this.ctrlOpen || this.mapOpen || this.activeEncounter) return;

      if (e.code === 'KeyI') {
        e.preventDefault();
        if (this.phase !== 'route_select') this.toggleInventory();
        return;
      }
      if (this.inventoryOpen || this.phase === 'route_select') return;

      if (this.phase === 'tutorial' || this.phase === 'driving') {
        const keyLower = (e.key || '').toLowerCase();
        if (e.code === 'Digit1') this.selectGearDirect(1);
        else if (e.code === 'Digit2') this.selectGearDirect(2);
        else if (e.code === 'Digit3') this.selectGearDirect(3);
        else if (e.code === 'Digit4') this.selectGearDirect(4);
        else if (e.code === 'Digit5') this.selectGearDirect(5);
        else if (e.code === 'Digit0' || e.code === 'KeyN') this.selectGearDirect(0);
        else if (e.code === 'Backquote' || e.code === 'KeyV') this.selectGearDirect(-1);
        else if (e.code === 'KeyE') {
          // If stopped near a roadside merchant truck, [E] opens trade; otherwise Shift Up!
          if (!(Math.abs(this.vehicle.speed) < 2.0 && this.tryInteractRoadsideEvent())) {
            this.shiftSequential(1);
          }
        }
        else if (e.code === 'KeyQ') this.shiftSequential(-1);
        else if (e.code === 'KeyB' || e.code === 'KeyX' || keyLower === 'b') this.toggleHandbrake();
        else if (e.code === 'KeyG' || keyLower === 'g') this.toggle4WD();
        else if (e.code === 'KeyT' || keyLower === 't') this.toggleCamera();
        else if (e.code === 'KeyL' || keyLower === 'l') this.toggleHeadlights();
        else if (e.code === 'KeyR') this.cycleRadio();
        else if (e.code === 'KeyM') {
          this.setTransmissionMode(this.transmissionMode === 'real_mt' ? 'assist_seq' : 'real_mt');
        } else if (e.code === 'KeyF' || keyLower === 'f') {
          if (!this.vehicle.engineOn) {
            this.toggleIgnition();
          } else if (this.dismountLockTimer <= 0 && this.phase === 'driving') {
            this.dismountOrBoard();
          }
        }
      } else if (this.phase === 'onfoot') {
        if (e.code === 'KeyE') {
          if (!this.tryCarryOrLoadAction()) this.tryInteractRoadsideEvent();
        } else if (e.code === 'KeyQ' || e.code === 'KeyG') {
          this.dropCarriedItem();
        } else if (e.code === 'KeyF') this.dismountOrBoard();
        else if (e.code === 'KeyR') this.startReload();
        else if (e.code === 'Space') this.fireWeapon();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.phase === 'onfoot') e.preventDefault();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'playing' || this.inventoryOpen) return;
      this.audio.unlockAndStartBgm();
      if (this.phase === 'onfoot') {
        if (e.button === 2) {
          this.adsActive = true;
          return;
        }
        this.pointerDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        if (e.pointerType === 'mouse' && e.button === 0) {
          this.mouseFireHeld = true;
          this.fireWeapon();
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.screen !== 'playing' || this.phase !== 'onfoot' || this.inventoryOpen) return;
      if (this.pointerDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        const sens = this.adsActive ? 0.0034 : 0.0055;
        this.combat.yaw -= dx * sens;
        this.combat.pitch = Math.max(-0.65, Math.min(0.65, this.combat.pitch - dy * sens * 0.85));
      }
    });

    window.addEventListener('pointerup', (e) => {
      this.pointerDragging = false;
      if (e.button === 0) this.mouseFireHeld = false;
      if (e.button === 2) this.adsActive = false;
    });
  }

  createDefaultMags() {
    const mags = {};
    for (const id of WEAPON_ORDER) {
      mags[id] = WEAPON_SPECS[id].magSize;
    }
    return mags;
  }

  createDefaultAmmoPool() {
    return { pistol: 24, shotgun: 6, rifle: 0, magnum: 0 };
  }

  getActiveAmmoType(weaponId = this.combat?.weaponId) {
    return WEAPON_SPECS[weaponId]?.ammoType || 'pistol';
  }

  getActiveReserveAmmo(weaponId = this.combat?.weaponId) {
    const t = this.getActiveAmmoType(weaponId);
    const val = this.combat?.ammoPool?.[t] ?? 0;
    if (this.combat) this.combat.reserveAmmo = val;
    return val;
  }

  setActiveReserveAmmo(val, weaponId = this.combat?.weaponId) {
    const t = this.getActiveAmmoType(weaponId);
    const clamped = Math.max(0, Math.round(val));
    if (this.combat?.ammoPool) this.combat.ammoPool[t] = clamped;
    if (this.combat) this.combat.reserveAmmo = clamped;
    return clamped;
  }

  addAmmo(ammoType, amount) {
    const t = AMMO_TYPES[ammoType] ? ammoType : 'pistol';
    if (!this.combat.ammoPool) this.combat.ammoPool = this.createDefaultAmmoPool();
    this.combat.ammoPool[t] = Math.max(0, (this.combat.ammoPool[t] ?? 0) + amount);
    this.getActiveReserveAmmo();
    return this.combat.ammoPool[t];
  }

  clearStage() {
    if (this.stage) {
      this.scene.remove(this.stage.group);
      this.stage = null;
    }
  }

  loadTutorialCourse() {
    this.clearStage();
    this.stage = buildTutorialStage(this.templates);
    this.scene.add(this.stage.group);
    this.weather = 'clear';
    applyWeatherAtmosphere('clear', this.scene, this.skyUniforms, this.sunLight, this.hemiLight, this.rainPoints);
    this.resetVehicleAt(0, 0, true);
    this.vehicle.engineOn = false;
    this.vehicle.gear = 0;
    this.gateOpenProgress = 0;
  }

  resetVehicleAt(x, z, handbrakeOn = false) {
    const elev = this.stage ? this.stage.getElevation(x, z) : { y: 0, slopeForward: 0 };
    this.vehicle.x = x;
    this.vehicle.y = elev.y;
    this.vehicle.z = z;
    this.vehicle.heading = 0;
    this.vehicle.terrainPitch = elev.slopeForward;
    this.vehicle.pitch = elev.slopeForward;
    this.vehicle.roll = 0;
    this.vehicle.suspensionSquat = 0;
    this.vehicle.speed = 0;
    this.vehicle.lateralVel = 0;
    this.vehicle.rpm = this.vehicle.engineOn ? 900 : 0;
    this.vehicle.transInputRpm = 0;
    this.vehicle.gear = 0;
    this.vehicle.stalled = false;
    this.vehicle.handbrake = handbrakeOn;
    this.vehicle.wheelspin = false;
    this.vehicle.waterDepth = 0;
    this.vehicle.waterIntakeLevel = 0;
    this.vehicle.mudSink = 0;
    this.vehicle.lastMudMoveDir = 0;
    this.vehicle.clutch = 0;
    this.vehicle.clutchCoupling = 1;
    this.vehicle.biteLoad = 0;
    this.vehicle.throttle = 0;
    this.vehicle.brake = 0;
    this.vehicle.steer = 0;
    this.vehicle.steerAngle = 0;
    this.wheelClutchTarget = null;
    this.ignitionGraceTimer = 0;
    this.syncTruckTransform();
  }

  isTouchLayout() {
    return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 780);
  }

  startNewGame(skipTutorial) {
    this.audio.unlockAndStartBgm();
    this.audio.play('ui');
    removeKey(SAVE_KEY);

    this.devLog.reset();
    this.deathCause = '';
    this.inventory.resetStarterLoadout();
    this.syncCargo3D();
    this.day = 1;
    this.score = 0;
    this.bond = 0;
    this.junk = 30;
    this.storyActive = false;
    this.merchantActive = false;
    if (this.truckRig?.snorkelAssembly) this.truckRig.snorkelAssembly.visible = false;
    this.ui.setBondUi(0);
    this.inventoryOpen = false;
    this.mapOpen = false;
    this.clearCarriedItem();
    this.activeEncounter = null;
    this.encounterTriggerZs = [];
    this.usedEncounterKinds.clear();
    this.harukaCooldowns.clear();
    this.faults = rollStarterFaults();
    this.vehicle.fuel = 82;
    this.vehicle.oil = 68;
    this.vehicle.maxHull = 100;
    this.vehicle.hull = 84;
    this.fogMap.reset(0, 0);
    this.combat.maxHp = 100;
    this.combat.hp = 100;
    this.combat.weaponId = 'revolver';
    this.combat.mags = this.createDefaultMags();
    this.combat.magSize = WEAPON_SPECS.revolver.magSize;
    this.combat.ammo = this.combat.magSize;
    this.combat.ammoPool = this.createDefaultAmmoPool();
    this.combat.reserveAmmo = this.combat.ammoPool.pistol;
    this.combat.reloading = 0;
    this.combat.reloadDuration = WEAPON_SPECS.revolver.reloadDuration;
    this.combat.reloadStage = 'idle';
    this.combat.manualReloadState = 'idle';
    this.combat.boltTimer = 0;
    this.combat.boltEjected = false;
    this.combat.pumpTimer = 0;
    this.combat.pumpEjected = false;
    this.combat.slideKick = 0;
    this.combat.bloom = 0;
    this.combat.recoilPitch = 0;
    this.combat.recoilYaw = 0;
    this.merchantStockDay = 0;
    this.merchantWeaponStock = [];
    this.weaponView?.setActive('revolver');
    this.syncWeaponVisuals();
    this.tutorial = { step: 0, completed: skipTutorial, stalls: 0, coneHits: 0, hillStopZ: -278, hillBitePraised: false };

    // Detect gamepad immediately on game start so initial instructions already match!
    const pads = navigator.getGamepads?.();
    if (pads && pads.some((p) => p && p.connected)) {
      this.gamepadConnected = true;
      this.setActiveInputMode('gamepad');
    }
    const faultNames = this.faults.map((f) => formatFaultLabel(f)).join(' / ');
    this.devLog.log('SYS', `ゲーム開始 (mode=${this.transmissionMode}, diff=${this.difficulty}, 初期故障=${faultNames})`, 'ok');

    this.screen = 'playing';
    if (skipTutorial) {
      this.openRouteSelection();
    } else {
      this.phase = 'tutorial';
      this.prevDrivePhase = 'tutorial';
      this.loadTutorialCourse();
      const c = this.getCtrl();
      const modeName = this.transmissionMode === 'real_mt' ? '本格5MT' : '簡易シーケンシャル';
      this.speakHaruka(
        `おはよう！${modeName}で教習スタート！まずは ${c.ign} でエンジンをかけてね！`,
        { sub: `① 発進・変速 (1/8): ${c.ign} でエンジン始動`, mood: 'happy', voice: 'vo_start', displaySec: 8.5 }
      );
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, false);
    }
  }

  continueSavedGame() {
    if (!this.savedRun) {
      this.startNewGame(false);
      return;
    }
    this.audio.unlockAndStartBgm();
    this.audio.play('ui');
    this.devLog.reset();
    this.deathCause = '';
    this.clearCarriedItem();
    this.mapOpen = false;
    const s = this.savedRun;
    this.day = Math.max(1, Number(s.day) || 1);
    this.score = Number(s.score) || 0;
    this.bond = Math.max(0, Number(s.bond) || 0);
    this.junk = Number.isFinite(s.junk) ? s.junk : 30;
    this.merchantActive = false;
    this.merchantStockDay = 0;
    this.merchantWeaponStock = [];
    this.faults = Array.isArray(s.faults) ? s.faults : rollStarterFaults();
    this.ui.setBondUi(this.bond);
    this.difficulty = s.difficulty && DIFFICULTY_PRESETS[s.difficulty] ? s.difficulty : 'normal';
    this.ui.setDifficulty(this.difficulty);
    this.transmissionMode = s.transmissionMode === 'assist_seq' ? 'assist_seq' : 'real_mt';
    this.ui.setTransmissionMode(this.transmissionMode);
    this.vehicle.fuel = Number.isFinite(s.fuel) ? s.fuel : 80;
    this.vehicle.oil = Number.isFinite(s.oil) ? s.oil : 70;
    this.inventory.upgrades = {
      armor: s.upgrades?.armor ?? 0,
      engine: s.upgrades?.engine ?? 0,
      rack: s.upgrades?.rack ?? 0,
      snorkel: s.upgrades?.snorkel ?? 0,
    };
    if (this.truckRig?.snorkelAssembly) {
      this.truckRig.snorkelAssembly.visible = this.inventory.upgrades.snorkel > 0;
    }
    this.inventory.items = Array.isArray(s.items) ? s.items : [];
    this.syncCargo3D();
    this.vehicle.maxHull = 100 + this.inventory.upgrades.armor * 25;
    this.vehicle.hull = Number.isFinite(s.hull) ? Math.min(this.vehicle.maxHull, s.hull) : this.vehicle.maxHull;
    this.combat.hp = Number.isFinite(s.hp) ? s.hp : 100;
    const savedWeapon = s.weaponId && WEAPON_SPECS[s.weaponId] ? s.weaponId : 'revolver';
    const defMags = this.createDefaultMags();
    if (s.mags && typeof s.mags === 'object') {
      for (const id of WEAPON_ORDER) {
        if (Number.isFinite(s.mags[id])) defMags[id] = s.mags[id];
      }
    }
    this.combat.mags = defMags;
    this.combat.weaponId = savedWeapon;
    this.combat.magSize = WEAPON_SPECS[savedWeapon].magSize;
    this.combat.reloadDuration = WEAPON_SPECS[savedWeapon].reloadDuration;
    this.combat.ammo = Number.isFinite(s.ammo) ? Math.min(this.combat.magSize, s.ammo) : this.combat.mags[savedWeapon];
    this.combat.mags[savedWeapon] = this.combat.ammo;
    if (s.ammoPool && typeof s.ammoPool === 'object') {
      this.combat.ammoPool = {
        pistol: Math.max(0, Number(s.ammoPool.pistol) || 0),
        shotgun: Math.max(0, Number(s.ammoPool.shotgun) || 0),
        rifle: Math.max(0, Number(s.ammoPool.rifle) || 0),
        magnum: Math.max(0, Number(s.ammoPool.magnum) || 0),
      };
    } else {
      const legacy = Number.isFinite(s.reserveAmmo) ? s.reserveAmmo : 24;
      this.combat.ammoPool = { pistol: legacy, shotgun: 8, rifle: 6, magnum: 0 };
    }
    this.getActiveReserveAmmo();
    this.combat.reloading = 0;
    this.combat.reloadStage = 'idle';
    this.combat.manualReloadState = 'idle';
    this.combat.boltTimer = 0;
    this.combat.pumpTimer = 0;
    this.combat.slideKick = 0;
    this.weaponView?.setActive(savedWeapon);
    this.syncWeaponVisuals();
    this.tutorial.completed = Boolean(s.tutorialCompleted);

    this.screen = 'playing';
    this.openRouteSelection();
  }

  buildSaveSnapshot() {
    this.combat.mags[this.combat.weaponId] = this.combat.ammo;
    return {
      schemaVersion: 7,
      tutorialCompleted: this.tutorial.completed,
      transmissionMode: this.transmissionMode,
      difficulty: this.difficulty,
      bond: this.bond,
      junk: this.junk,
      day: this.day,
      maxDays: MAX_DAYS,
      score: this.score,
      fuel: Math.round(this.vehicle.fuel),
      oil: Math.round(this.vehicle.oil ?? 100),
      faults: this.faults.map((f) => ({ ...f })),
      hull: Math.round(this.vehicle.hull),
      hp: Math.round(this.combat.hp),
      weaponId: this.combat.weaponId,
      mags: { ...this.combat.mags },
      ammo: this.combat.ammo,
      ammoPool: { ...this.combat.ammoPool },
      reserveAmmo: this.getActiveReserveAmmo(),
      upgrades: { ...this.inventory.upgrades },
      items: this.inventory.items.map((i) => ({ ...i })),
    };
  }

  speakHaruka(text, opts = {}) {
    if (opts.category) {
      if ((this.harukaCooldowns.get(opts.category) ?? 0) > 0) return false;
      this.harukaCooldowns.set(opts.category, opts.cooldownSec ?? 8.0);
    }
    const mood = opts.mood ?? 'normal';
    const sub = opts.sub !== undefined ? opts.sub : this.harukaSub;
    this.harukaMood = mood;
    this.harukaText = text;
    this.harukaSub = sub;
    this.harukaTalkTimer = opts.voice ? 3.5 : 2.2;
    this.harukaDisplayTimer = opts.displaySec ?? (this.phase === 'tutorial' ? 7.5 : 4.5);
    this.ui.setDialogue(text, sub, mood);
    this.ui.setDialogueState('full');
    this.audio.playHarukaVoice(mood, opts.voice);
    return true;
  }

  toggleHandbrake() {
    this.vehicle.handbrake = !this.vehicle.handbrake;
    this.audio.playHandbrakeRatchet(this.vehicle.handbrake);
    this.devLog.log('DRIVE', `サイドブレーキ ${this.vehicle.handbrake ? 'ON' : 'OFF'} (speed=${(this.vehicle.speed * 3.6).toFixed(1)}km/h)`);
    // Only suggest dismounting during an actual road-trip stage near a scavenge stop (NEVER in tutorial!)
    if (
      this.vehicle.handbrake &&
      Math.abs(this.vehicle.speed) < 0.7 &&
      this.phase === 'driving' &&
      this.isNearScavengeStop()
    ) {
      const c = this.getCtrl();
      this.speakHaruka(
        `サイドブレーキON！${c.dismount} で降りて廃墟を探索できるよ！`,
        {
          mood: 'normal',
          category: 'hb_tip',
          cooldownSec: 45,
          displaySec: 4.0,
        }
      );
    }
  }

  cycleRadio() {
    const meta = this.audio.cycleRadioChannel();
    this.ui.showRadioChannel(meta, true);
    return meta.id;
  }

  toggleIgnition() {
    if (this.vehicle.engineOn) return;
    const c = this.getCtrl();
    if (this.vehicle.fuel <= 0) {
      this.speakHaruka(`燃料が空っぽだよ！${c.inv} で荷台を開いてガソリン携行缶を使ってね！`, {
        mood: 'worried',
        category: 'no_fuel',
        cooldownSec: 6,
      });
      return;
    }

    // Real MT safety: if in gear without holding clutch, pop to Neutral so starter doesn't lurch-stall
    let poppedNeutral = false;
    if (this.vehicle.gear !== 0 && this.vehicle.clutch < DRIVETRAIN_CONSTANTS.clutchShiftMinPedal) {
      this.vehicle.gear = 0;
      poppedNeutral = true;
    }

    this.vehicle.engineOn = true;
    this.vehicle.stalled = false;
    this.vehicle.rpm = 1250;
    this.ignitionGraceTimer = 0.85;
    this.dismountLockTimer = 0.45;
    this.audio.play('ignition');
    this.devLog.log('DRIVE', `エンジン始動 (gear=${this.vehicle.gear}, poppedN=${poppedNeutral})`, 'ok');

    if (this.phase === 'tutorial' && this.tutorial.step === 0) {
      this.tutorial.step = 1;
      const seq = this.transmissionMode === 'assist_seq';
      const msg = seq
        ? `いい3気筒の音！次は ${c.shiftSeqUp} で1速に入れてみよう！`
        : `いい3気筒の音！次は ${c.shift1} で1速に入れてみよう！`;
      const sub = seq
        ? `① 発進・変速 (2/8): ${c.shiftSeqUp} で1速へ`
        : `① 発進・変速 (2/8): ${c.shift1} で1速へ`;
      this.speakHaruka(msg, { sub, mood: 'happy', displaySec: 7.5 });
    } else {
      this.speakHaruka(
        poppedNeutral
          ? `ニュートラルに戻して再始動OK！${c.shift1} で1速に入れて発進しよう。`
          : 'エンジン再始動OK！落ち着いて半クラッチを繋ごう。',
        { mood: 'happy', category: 'restart_ok', cooldownSec: 6.0, displaySec: 3.5 }
      );
    }
  }

  shiftSequential(delta) {
    const next = Math.max(-1, Math.min(5, this.vehicle.gear + delta));
    this.selectGearDirect(next);
  }

  selectGearDirect(targetGear) {
    if (this.transmissionMode === 'assist_seq') {
      this.assistShiftClutchTimer = 0.24;
    }

    const gpClutchNow = this.lastGpClutch ?? 0;
    const res = attemptGearShift(
      this.vehicle,
      targetGear,
      this.transmissionMode,
      Math.max(this.keys.has('Space') ? 1.0 : 0, gpClutchNow)
    );

    if (res.grind) {
      this.audio.playGearGrind();
      const c = this.getCtrl();
      this.devLog.log('DRIVE', `ギア鳴り(ガリッ): target=${targetGear}, clutch=${Math.round(this.vehicle.clutch * 100)}%`, 'warn');
      this.speakHaruka(
        targetGear === -1 && this.vehicle.speed > 1.6
          ? '前進中にリバースは入れられないよ！完全に止まってから入れてね！'
          : `ガリッ！${c.clutchShift} ギアを入れてね！`,
        { mood: 'surprised', voice: 'vo_grind', category: 'gear_grind', cooldownSec: 6.0, displaySec: 4.0 }
      );
      return;
    }

    if (!res.shifted) return;
    this.audio.play('shift', targetGear > 0 ? 0.96 + targetGear * 0.04 : 0.86);
    this.devLog.log('DRIVE', `変速: ${res.prevGear === 0 ? 'N' : res.prevGear === -1 ? 'R' : res.prevGear} → ${targetGear === 0 ? 'N' : targetGear === -1 ? 'R' : targetGear}`);

    if (this.phase === 'tutorial') {
      const c = this.getCtrl();
      if (this.tutorial.step === 1 && targetGear === 1) {
        this.tutorial.step = 2;
        const seq = this.transmissionMode === 'assist_seq';
        const msg = seq
          ? `1速OK！${c.hb} でサイドブレーキを外して、${c.gas} で発進しよう！`
          : `1速OK！${c.hb} でサイドブレーキを外して、${c.gas} を軽く踏みつつクラッチをゆっくり離して発進！`;
        const sub = seq
          ? `① 発進・変速 (3/8): ${c.hb} 解除 → ${c.gas} でCP1へ`
          : `① 発進・変速 (3/8): ${c.hb} 解除 → 半クラッチでCP1へ`;
        this.speakHaruka(msg, { sub, mood: 'focused', displaySec: 7.5 });
      } else if (this.tutorial.step === 3 && targetGear === 2) {
        this.speakHaruka('ナイス2速！そのままS字クランク入口（CP2）まで進もう！', {
          sub: '① 発進・変速 (4/8): 2速でS字入口へ',
          mood: 'happy',
          displaySec: 5.5,
        });
      }
    }
  }

  retryTutorialCheckpoint() {
    this.audio.play('ui');
    const coords = [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, -52],
      [0, -120],
      [0, -245],
      [0, -278],
      [0, -345],
      [0, -385],
    ];
    const [rx, rz] = coords[this.tutorial.step] ?? [0, 0];
    this.resetVehicleAt(rx, rz, this.tutorial.step === 0 || this.tutorial.step === 6);
    this.vehicle.engineOn = this.tutorial.step >= 1;
    this.vehicle.rpm = this.vehicle.engineOn ? 900 : 0;
    if (this.stage) {
      for (const obs of this.stage.obstacles) {
        if (obs.isCone) obs.hit = false;
      }
    }
    this.speakHaruka('この区間のスタートからやり直そう！落ち着いてクラッチとギアを操作してみてね。', {
      mood: 'normal',
    });
  }

  completeTutorialAndExit() {
    this.tutorial.completed = true;
    this.tutorial.step = 8;
    this.score += 250;
    this.audio.play('cheer');
    this.openRouteSelection();
  }

  openStoryEvent(completedDay) {
    this.storyActive = true;
    this.inventoryOpen = false;
    this.activeEncounter = null;
    this.vehicle.speed = 0;
    this.vehicle.handbrake = true;
    this.keys.clear();
    this.analogPedals = { clutch: null, brake: null, gas: null };

    const ev = getStoryEventForDay(completedDay, this.bond);
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false, true);
    this.ui.updateNavGuide(false, '', 0, 0);
    this.audio.playHarukaVoice(ev.mood);

    this.ui.renderStoryEvent(
      ev,
      this.bond,
      getBondRankLabel(this.bond),
      (choice) => {
        this.bond += choice.bondDelta ?? 10;
        this.ui.setBondUi(this.bond);
        const r = choice.reward ?? {};
        if (r.hp) this.combat.hp = Math.min(this.combat.maxHp, this.combat.hp + r.hp);
        if (r.fuel) this.vehicle.fuel = Math.min(100, this.vehicle.fuel + r.fuel);
        if (r.hull) this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + r.hull);
        if (r.ammo) this.combat.reserveAmmo += r.ammo;
        this.audio.playHarukaVoice(choice.replyMood ?? 'happy');
        return { bond: this.bond, bondRankLabel: getBondRankLabel(this.bond) };
      },
      (choice) => {
        this.storyActive = false;
        this.ui.renderStoryEvent(null);
        if (choice.reward?.finishGame) {
          this.triggerEnd(true);
          return;
        }
        this.day++;
        this.openRouteSelection();
      }
    );
  }

  openRouteSelection() {
    this.phase = 'route_select';
    this.inventoryOpen = false;
    this.activeEncounter = null;
    this.storyActive = false;
    this.weaponView.group.visible = false;
    this.vehicle.speed = 0;
    this.vehicle.engineOn = false;
    this.routeChoices = generateRouteChoices(this.day, MAX_DAYS);
    this.ui.renderRouteChoices(this.day, MAX_DAYS, this.routeChoices);
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false);
    this.ui.updateNavGuide(false, '', 0, 0);
    saveJson(SAVE_KEY, this.buildSaveSnapshot());
  }

  unlockTip(id) {
    const tip = this.tips?.unlock(id);
    if (!tip) return;
    this.ui.showTipUnlockToast(tip);
    this.ui.setTipsUnread(this.tips.unreadCount);
    this.devLog.log('TIP', `Tips解放: ${tip.title}`, 'info');
  }

  toggleTips(force) {
    this.tipsOpen = force ?? !this.tipsOpen;
    this.audio.play('ui');
    if (this.tipsOpen) {
      this.tips.markAllRead();
      this.ui.setTipsUnread(0);
      this.ui.renderTipsArchive(this.tips.getList(), this.tips.getUnlockedCount(), this.tips.getTotalCount());
      this.keys.clear();
      this.analogPedals = { clutch: null, brake: null, gas: null };
    }
    this.ui.updateScreenVisibility(
      this.screen,
      this.phase,
      this.inventoryOpen,
      Boolean(this.activeEncounter),
      this.storyActive,
      this.merchantActive,
      this.tipsOpen
    );
  }

  startRouteStage(route) {
    this.audio.play('ui');
    this.currentRoute = route;
    this.weather = route.weather;
    this.weatherShiftStage = 0;
    this.activeEncounter = null;
    this.mapOpen = false;
    this.clearCarriedItem();
    this.usedEncounterKinds.clear();
    this.encounterTriggerZs = [];
    this.roadsideEvents = [];
    this.activeRoadsideEvent = null;

    this.clearStage();
    const esc = getDayEscalation(this.day, this.difficulty);
    this.stage = buildRoadStage(this.templates, route, this.day, esc);
    this.scene.add(this.stage.group);

    // Pre-spawn 2 real-time 3D roadside events directly along the winding main route
    const eventZs = [
      -Math.round(route.distance * (0.24 + Math.random() * 0.08)),
      -Math.round(route.distance * (0.64 + Math.random() * 0.08)),
    ];
    for (const ez of eventZs) {
      const kind = pickRandomEncounterKind(this.day, this.usedEncounterKinds);
      this.usedEncounterKinds.add(kind);
      const ev = spawnRealtimeRoadsideEvent(this.stage, this.templates, kind, ez, this.day, esc.enemyHpMult);
      if (ev) {
        this.roadsideEvents.push(ev);
        this.devLog.log('EVENT', `路肩イベント配置: ${ev.label} (z=${ez}${ev.isTrap ? ', 罠!' : ''})`, 'info');
      }
    }

    applyWeatherAtmosphere(route.weather, this.scene, this.skyUniforms, this.sunLight, this.hemiLight, this.rainPoints);
    if (route.biome === 'desert' && route.weather === 'clear') {
      this.scene.fog.color.set('#d9a366');
      this.scene.fog.density = 0.0058;
      this.skyUniforms.uHorizon.value.set('#f2b26b');
    }

    this.phase = 'driving';
    this.prevDrivePhase = 'driving';
    this.resetVehicleAt(0, 0, false);
    this.vehicle.engineOn = true;
    this.vehicle.gear = 0;
    this.vehicle.rpm = 900;
    this.weaponView.group.visible = false;
    this.fogMap.reset(0, 0);
    this.fogMap.revealAt(0, 0, this.stage, this.roadsideEvents);

    const faultHint =
      this.faults.length > 0
        ? `（軽トラに故障あり：${this.faults.map((f) => formatFaultLabel(f)).join('・')}！荷台や行商人で修理しよう）`
        : '';
    const line =
      route.biome === 'desert'
        ? `砂漠地帯「${route.name}」！4WDなら砂丘のオフロードを突っ切ることもできるよ！${faultHint}`
        : route.biome === 'plains'
          ? `広い荒野「${route.name}」！舗装路を外れて草原をショートカットしたり分かれ道の建物を探そう！${faultHint}`
          : route.biome === 'ruined_city'
            ? `廃墟市街「${route.name}」！複数の部屋がある大型建物を探索してオイルや燃料を集めよう！${faultHint}`
            : `山岳ルート「${route.name}」！分かれ道や建物を探索しながら進もう（地図は [Tab] で拡大）！${faultHint}`;

    this.speakHaruka(line, {
      sub: `DAY ${this.day} — ${route.biomeLabel || ''} ${route.name}`,
      mood: this.faults.length > 0 ? 'worried' : 'happy',
      displaySec: 7.5,
    });
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, false, false, false, false);
  }

  triggerEncounter(forcedKind) {
    if (this.screen !== 'playing' || !this.stage) return;
    const kind = forcedKind ?? pickRandomEncounterKind(this.day, this.usedEncounterKinds);
    this.usedEncounterKinds.add(kind);
    const esc = getDayEscalation(this.day, this.difficulty);
    const spawnZ = this.vehicle.z - 34;
    const ev = spawnRealtimeRoadsideEvent(this.stage, this.templates, kind, spawnZ, this.day, esc.enemyHpMult);
    if (ev) {
      this.roadsideEvents.push(ev);
      this.devLog.log('EVENT', `リアルタイム遭遇生成: ${ev.label} (z=${spawnZ.toFixed(0)}${ev.isTrap ? ', 罠!' : ''})`, 'info');
    }
  }

  springSurvivorTrap(ev) {
    if (!ev || ev.trapTriggered) return;
    const esc = getDayEscalation(this.day, this.difficulty);
    const spawned = triggerSurvivorAmbush(this.stage, this.templates, ev, this.day, esc.enemyHpMult);
    this.audio.play('damage', 1.1);
    this.audio.playWeaponFire('revolver');
    this.unlockTip('survivor_trap');
    this.devLog.log('EVENT', `生存者の罠発動！ 待ち伏せレイダー ×${spawned.length} 出現！`, 'dmg');
    this.speakHaruka('うわっ、罠だ！！「引っかかったな！」って略奪者が飛び出してきた！迎撃するか軽トラへ逃げて！！', {
      mood: 'surprised',
      displaySec: 6.0,
    });
  }

  updateRoadsideEvents(dt) {
    if (!this.roadsideEvents || this.roadsideEvents.length === 0) {
      this.activeRoadsideEvent = null;
      return;
    }
    const px = this.phase === 'onfoot' ? this.combat.x : this.vehicle.x;
    const pz = this.phase === 'onfoot' ? this.combat.z : this.vehicle.z;
    let nearest = null;
    let nearestDist = Infinity;

    for (const ev of this.roadsideEvents) {
      if (ev.wavingArm && !ev.resolved) {
        ev.wavingArm.rotation.z = -0.35 + Math.sin(this.simTime * 7.2) * 0.42;
      }
      if (ev.beaconLamp) {
        const s = 0.88 + Math.sin(this.simTime * 5.0) * 0.22;
        ev.beaconLamp.scale.setScalar(s);
      }

      const d = Math.hypot(px - ev.x, pz - ev.z);
      const aheadDist = pz - ev.z; // positive when event is ahead along -Z
      if (!ev.announced && aheadDist > 12 && aheadDist < 76) {
        ev.announced = true;
        this.unlockTip('roadside_events');
        this.audio.playHarukaVoice(ev.announceMood || 'normal', 'vo_encounter');
        this.speakHaruka(ev.announceLine, { mood: ev.announceMood || 'normal', displaySec: 5.5 });
      }

      // Survivor Trap: springs automatically in real time if player walks right up on foot!
      if (ev.kind === 'stranded_survivor' && ev.isTrap && !ev.trapTriggered && this.phase === 'onfoot' && d < 6.4) {
        this.springSurvivorTrap(ev);
        continue;
      }

      if (!ev.resolved && ev.interactRadius > 0) {
        const checkR = this.phase === 'driving' ? Math.max(ev.interactRadius, 12.5) : ev.interactRadius;
        if (d < checkR && d < nearestDist) {
          nearest = ev;
          nearestDist = d;
        }
      }
    }
    this.activeRoadsideEvent = nearest;
  }

  tryInteractRoadsideEvent() {
    const ev = this.activeRoadsideEvent;
    if (!ev || ev.resolved) return false;

    if (ev.kind === 'wandering_merchant') {
      ev.resolved = true;
      this.activeRoadsideEvent = null;
      this.vehicle.speed = 0;
      this.vehicle.handbrake = true;
      this.unlockTip('cargo_merchant');
      this.openMerchantModal();
      return true;
    }

    if (ev.kind === 'abandoned_gas_station') {
      if (this.phase !== 'onfoot') {
        const c = this.getCtrl();
        this.speakHaruka(`給油するには停車して ${c.hb} サイドBを引き、${c.dismount} で降りて手動ポンプを操作してね！`, {
          mood: 'normal',
          category: 'gas_dismount',
          cooldownSec: 4,
          displaySec: 4.5,
        });
        return false;
      }
      ev.resolved = true;
      this.activeRoadsideEvent = null;
      this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 38);
      this.audio.play('loot');
      this.devLog.log('EVENT', `廃墟給油所で手動給油: 燃料+38% -> ${Math.round(this.vehicle.fuel)}%`, 'ok');
      // 45% chance pump noise draws nearby Mutant Boars in real time!
      if (Math.random() < 0.45 && this.stage) {
        spawnEncounterActors(this.stage, this.templates, 'boar_herd', this.combat.z - 6, this.day, 'combat');
        this.speakHaruka('手動ポンプで燃料 +38% 補給！……あっ、ポンプの音にイノシシが寄ってきた！迎撃しよう！', {
          mood: 'surprised',
          displaySec: 5.5,
        });
      } else {
        this.speakHaruka('手動ポンプで燃料 +38% 補給完了！静かに汲み上げられたね！', {
          mood: 'happy',
          displaySec: 4.5,
        });
      }
      return true;
    }

    if (ev.kind === 'stranded_survivor') {
      if (this.phase !== 'onfoot') {
        const c = this.getCtrl();
        this.speakHaruka(`生存者に近づくには停車して ${c.hb} サイドB→ ${c.dismount} で降りよう（罠に備えて銃の確認を！）`, {
          mood: 'focused',
          category: 'surv_dismount',
          cooldownSec: 4,
          displaySec: 4.5,
        });
        return false;
      }
      if (ev.isTrap) {
        this.springSurvivorTrap(ev);
        this.activeRoadsideEvent = null;
        return true;
      }
      // Friendly survivor reward!
      ev.resolved = true;
      this.activeRoadsideEvent = null;
      this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 20);
      this.junk += 25;
      this.bond += 5;
      this.ui.setBondUi(this.bond);
      this.inventory.addItemAutoFit(Math.random() < 0.5 ? 'engine_part' : 'medkit');
      this.syncCargo3D();
      this.audio.play('cheer');
      this.devLog.log('EVENT', '友好的な生存者と交流: 燃料+20%, 鉄クズ+25, 物資獲得, 絆+5', 'ok');
      this.speakHaruka('本当に親切な旅人さんだった！燃料とパーツを分けてくれたよ（燃料+20% / 鉄クズ+25 / 絆+5）！', {
        mood: 'happy',
        displaySec: 5.5,
      });
      return true;
    }

    return false;
  }

  openMerchantModal() {
    this.merchantActive = true;
    this.inventoryOpen = false;
    this.mapOpen = false;
    this.activeEncounter = null;
    this.unlockTip('cargo_merchant');
    this.keys.clear();
    this.analogPedals = { clutch: null, brake: null, gas: null };
    this.audio.play('ui');
    if (this.merchantStockDay !== this.day || !this.merchantWeaponStock.length) {
      this.merchantStockDay = this.day;
      this.merchantWeaponStock = rollMerchantWeaponStock(this.day);
    }
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, true, false, false, false);

    const refresh = () => {
      this.ui.renderMerchant(
        this.junk,
        this.inventory,
        this.vehicle,
        (offer) => {
          if (this.junk < offer.price) return;
          this.junk -= offer.price;
          if (offer.isFaultFix && offer.faultId) {
            const idx = this.faults.findIndex((f) => f.id === offer.faultId);
            if (idx !== -1) {
              const removed = this.faults.splice(idx, 1)[0];
              this.audio.play('cheer');
              this.devLog.log('REPAIR', `行商人で故障修理: ${formatFaultLabel(removed)}`, 'ok');
            }
          } else if (offer.isWeaponOffer && offer.weaponId) {
            const wKind = `wpn_${offer.weaponId}`;
            this.inventory.addItemAutoFit(wKind);
            this.merchantWeaponStock = this.merchantWeaponStock.filter((id) => id !== offer.weaponId);
            this.audio.play('cheer');
            this.devLog.log('SHOP', `行商人から武器購入: ${WEAPON_SPECS[offer.weaponId]?.name || offer.weaponId} (-${offer.price}鉄クズ)`, 'ok');
          } else if (offer.id.startsWith('ammo_buy_') && offer.ammoType) {
            const nextVal = this.addAmmo(offer.ammoType, offer.ammoAmount || 12);
            this.audio.play('loot');
            this.devLog.log('SHOP', `弾薬購入(${offer.ammoType}): +${offer.ammoAmount} -> 計${nextVal}`, 'ok');
          } else if (offer.id === 'svc_fuel') {
            this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 45);
            this.audio.play('loot');
          } else if (offer.id === 'svc_oil') {
            this.vehicle.oil = Math.min(100, (this.vehicle.oil ?? 0) + 65);
            this.audio.play('loot');
          } else if (offer.id === 'svc_repair') {
            this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 45);
            this.audio.play('loot');
          } else if (offer.id === 'item_ammo') {
            this.addAmmo('pistol', 24);
            this.audio.play('loot');
          } else if (offer.id.startsWith('item_')) {
            this.inventory.addItemAutoFit(offer.id.replace('item_', ''));
            this.audio.play('loot');
          }
          this.syncCargo3D();
          refresh();
        },
        (itemId, value) => {
          if (!this.inventory.removeItem(itemId)) return;
          this.junk += value;
          this.audio.play('loot', 1.15);
          this.syncCargo3D();
          refresh();
        },
        this.faults,
        this.merchantWeaponStock,
        this.day
      );
    };
    refresh();
  }

  closeMerchantModal() {
    this.merchantActive = false;
    this.audio.play('ui');
    this.ui.updateScreenVisibility(this.screen, this.phase, this.inventoryOpen, Boolean(this.activeEncounter), this.storyActive, false, this.tipsOpen, this.ctrlOpen, this.mapOpen);
  }

  resolveEncounter(choice) {
    const enc = this.activeEncounter;
    if (!enc) return;
    this.activeEncounter = null;
    this.ui.renderEncounter(null);
    this.audio.play('ui');

    if (enc.kind === 'wandering_merchant') {
      if (choice === 'fight') {
        this.openMerchantModal();
        return;
      }
      if (choice === 'ram') {
        if (this.junk >= 35) {
          this.junk -= 35;
          this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 40);
          this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 35);
          this.audio.play('cheer');
          this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, false);
          this.speakHaruka('鉄クズ35で給油＆整備してもらったよ！軽トラが元気になったね！', { mood: 'happy' });
        } else {
          this.openMerchantModal();
          this.speakHaruka('鉄クズが35足りないみたい！荷台の余った物資を売ってみよう！', { mood: 'normal' });
        }
        return;
      }
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, false);
      this.speakHaruka('またどこかの道で会えたらいいね！', { mood: 'happy' });
      return;
    }

    // Special friendly / scavenge encounters
    if (enc.kind === 'abandoned_gas_station') {
      if (choice === 'fight') {
        this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 45);
        this.score += 100;
        this.audio.play('loot');
        this.vehicle.speed = 0;
        this.vehicle.handbrake = true;
        if (this.stage) spawnEncounterActors(this.stage, this.templates, 'boar_herd', this.vehicle.z, this.day, 'combat');
        this.prevDrivePhase = 'driving';
        this.phase = 'onfoot';
        const elev = this.stage ? this.stage.getElevation(this.vehicle.x, this.vehicle.z) : { y: 0 };
        this.combat.x = this.vehicle.x + 1.85;
        this.combat.y = elev.y + 1.55;
        this.combat.z = this.vehicle.z - 0.5;
        this.combat.yaw = 0;
        this.combat.pitch = 0;
        this.weaponView.group.visible = true;
        this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
        this.speakHaruka('燃料 +45% 満タン級！でもポンプの音に変異獣が寄ってきたよ、迎撃しよう！（右クリックでズーム狙い！）', {
          sub: 'WASD移動(Shiftダッシュ) / 右クリック照準 / 左クリック射撃 / [F] 乗車',
          mood: 'surprised',
        });
        return;
      }
      if (choice === 'ram') {
        this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 22);
        this.score += 60;
        this.audio.play('loot');
        this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
        this.speakHaruka('静かに燃料 +22% 補給完了！音も立てずにスマートだったね！', { mood: 'happy' });
        return;
      }
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
      this.speakHaruka('無理せずそのまま先へ進もう！', { mood: 'normal' });
      return;
    }

    if (enc.kind === 'stranded_survivor') {
      if (choice === 'fight') {
        this.vehicle.fuel = Math.max(5, this.vehicle.fuel - 15);
        this.inventory.addItemAutoFit('engine_part');
        this.inventory.addItemAutoFit('scrap');
        this.syncCargo3D();
        this.score += 110;
        this.audio.play('cheer');
        this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
        this.speakHaruka('燃料と交換で「機械部品」と「装甲材」をゲット！荷台 [I] で軽トラを改造できるよ！', { mood: 'happy' });
        return;
      }
      if (choice === 'ram') {
        this.setActiveReserveAmmo(this.getActiveReserveAmmo() - 8);
        this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 45);
        this.combat.hp = Math.min(this.combat.maxHp, this.combat.hp + 30);
        this.score += 90;
        this.audio.play('cheer');
        this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
        this.speakHaruka('軽トラの足回りまでバッチリ整備してもらったよ！（耐久+45 / 体力+30）', { mood: 'happy' });
        return;
      }
      this.score += 45;
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
      this.speakHaruka('お互い気をつけてシンヨコハマを目指そうね！', { mood: 'happy' });
      return;
    }

    if (choice === 'fight') {
      this.vehicle.speed = 0;
      this.vehicle.handbrake = true;
      const beforeCount = this.stage ? this.stage.enemies.length : 0;
      if (this.stage) spawnEncounterActors(this.stage, this.templates, enc.kind, this.vehicle.z, this.day, 'combat');
      const spawned = this.stage ? this.stage.enemies.slice(beforeCount) : [];
      this.devLog.log('ENCOUNTER', `戦闘遭遇(${enc.kind}): 敵${spawned.length}体出現 (${spawned.map((e) => e.kind).join(',')})`, 'warn');
      this.prevDrivePhase = 'driving';
      this.phase = 'onfoot';
      const elev = this.stage ? this.stage.getElevation(this.vehicle.x, this.vehicle.z) : { y: 0 };
      this.combat.x = this.vehicle.x + 1.85;
      this.combat.y = elev.y + 1.55;
      this.combat.z = this.vehicle.z - 0.5;
      this.combat.yaw = 0;
      this.combat.pitch = 0;
      this.weaponView.group.visible = true;
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
      const c = this.getCtrl();
      this.speakHaruka(`サイドブレーキOK！前方に敵が${spawned.length}体いるよ、迎撃しよう！`, {
        sub: c.footSub,
        mood: 'focused',
        displaySec: 5.5,
      });
      return;
    }

    if (choice === 'ram') {
      const armorReduce = Math.max(0.25, 1 - this.inventory.upgrades.armor * 0.25);
      const baseDmg = enc.kind === 'raider_roadblock' ? 16 : enc.kind === 'boar_herd' ? 11 : 6;
      const dmg = Math.round(baseDmg * armorReduce);
      this.vehicle.hull = Math.max(1, this.vehicle.hull - dmg);
      this.devLog.log('DMG', `強行突破(${enc.kind}): 車体 -${dmg} -> ${Math.round(this.vehicle.hull)}/${this.vehicle.maxHull}`, 'dmg');
      this.vehicle.speed = Math.max(this.vehicle.speed, 13.0);
      this.vehicle.shakeTimer = 0.35;
      this.combat.damageFlash = 0.4;
      const bonus = enc.kind === 'raider_roadblock' ? 120 : enc.kind === 'boar_herd' ? 90 : 70;
      this.score += bonus;
      this.audio.play('damage');
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
      this.speakHaruka(`うわああっ、強行突破成功！（耐久 -${dmg}）`, { mood: 'surprised', displaySec: 4.5 });
      return;
    }

    const fuelCost = enc.kind === 'raider_roadblock' ? 10 : enc.kind === 'boar_herd' ? 8 : 0;
    this.vehicle.fuel = Math.max(2, this.vehicle.fuel - fuelCost);
    this.score += 40;
    this.audio.play('loot', 0.9);
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
    this.speakHaruka(
      fuelCost > 0 ? `脇道へ迂回して安全に回避！（燃料 -${fuelCost}%）` : '無理せず安全に通り抜けたよ！',
      { mood: 'happy', displaySec: 4.0 }
    );
  }

  canDismountNow() {
    // NEVER allow or prompt dismounting during Driving School tutorial!
    return this.phase === 'driving' && Math.abs(this.vehicle.speed) < 0.7 && this.vehicle.handbrake;
  }

  isNearScavengeStop() {
    if (!this.stage?.scavengeZone) return false;
    return Math.hypot(this.vehicle.x - this.stage.scavengeZone.x, this.vehicle.z - this.stage.scavengeZone.z) <= this.stage.scavengeZone.radius;
  }

  isPlayerNearTruck() {
    return Math.hypot(this.combat.x - this.vehicle.x, this.combat.z - this.vehicle.z) <= 5.0;
  }

  dismountOrBoard() {
    const c = this.getCtrl();
    if (this.phase === 'tutorial') return; // Never dismount during Driving School!
    if (this.phase === 'driving') {
      if (Math.abs(this.vehicle.speed) >= 0.7) {
        this.speakHaruka(`降りる前に ${c.brake} で完全に停車してね！`, { mood: 'worried', category: 'dm_move', cooldownSec: 5, displaySec: 3.5 });
        return;
      }
      if (!this.vehicle.handbrake) {
        this.speakHaruka(`${c.hb} でサイドブレーキを引いてから降りよう！`, { mood: 'surprised', category: 'dm_hb', cooldownSec: 5, displaySec: 3.5 });
        return;
      }
      this.prevDrivePhase = this.phase;
      this.phase = 'onfoot';
      this.vehicle.speed = 0;
      const elev = this.stage ? this.stage.getElevation(this.vehicle.x + 1.85, this.vehicle.z - 0.2) : { y: 0 };
      this.combat.x = this.vehicle.x + 1.85;
      this.combat.y = elev.y + 1.55;
      this.combat.z = this.vehicle.z - 0.2;
      this.combat.yaw = this.isNearScavengeStop() ? -Math.PI * 0.35 : 0;
      this.combat.pitch = 0;
      this.combat.manualReloadState = 'idle';
      this.weaponView.group.visible = true;
      this.weaponView.setActive(this.combat.weaponId);
      this.syncWeaponVisuals();
      this.audio.play('ui');
      this.unlockTip('weapons_3');
      const aliveCount = this.stage ? this.stage.enemies.filter((e) => e.alive).length : 0;
      this.devLog.log('SYS', `降車 (z=${this.vehicle.z.toFixed(1)}, 残存敵=${aliveCount}, 武器=${this.combat.weaponId})`, 'info');
      this.speakHaruka(`外に出たよ！装備中の銃で迎撃しよう（別の銃は荷台 ${c.inv} から入れ替えられるよ）！`, {
        sub: c.footSub,
        mood: 'normal',
        displaySec: 5.0,
      });
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, false, false);
    } else if (this.phase === 'onfoot') {
      if (!this.isPlayerNearTruck()) {
        this.speakHaruka(`軽トラの近くに戻ってから ${c.board} で乗車してね！`, { mood: 'worried', category: 'bd_far', cooldownSec: 4, displaySec: 3.5 });
        return;
      }
      // If carrying an item when boarding right next to the truck, auto-stow it onto the bed!
      if (this.carryingItem) {
        this.loadCarriedItemToTruck();
      }
      this.phase = this.prevDrivePhase;
      this.adsActive = false;
      this.combat.manualReloadState = 'idle';
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      this.weaponView.group.visible = false;
      if (this.weaponView.group.parent !== this.camera) {
        this.camera.add(this.weaponView.group);
      }
      this.audio.play('ui');
      this.devLog.log('SYS', '軽トラに乗車', 'info');
      this.speakHaruka(`おかえり！${c.hb} でサイドブレーキを解除して出発しよう！`, { mood: 'happy', displaySec: 4.0 });
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, false, false, false, false);
    }
  }

  /** Clears held 3D carry mesh cleanly (used on new game / stage load). */
  clearCarriedItem() {
    if (this.carryingItem?.heldMesh) {
      this.heldCarryAnchor.remove(this.carryingItem.heldMesh);
    }
    this.carryingItem = null;
    this.carryPrompt = '';
  }

  /** Finds closest loose world item within pickup range (2.4m). */
  findNearestWorldItem(maxDist = 2.45) {
    if (!this.stage?.worldItems) return null;
    let best = null;
    let bestD = maxDist;
    for (const wi of this.stage.worldItems) {
      if (wi.collected || wi.carried) continue;
      const d = Math.hypot(this.combat.x - wi.x, this.combat.z - wi.z);
      if (d < bestD) {
        bestD = d;
        best = wi;
      }
    }
    return best;
  }

  /** Enters Two-Hand Carry Mode: hides gun (cannot shoot!) and holds the 3D item in front of the player. */
  pickupWorldItem(wi) {
    if (!wi || this.carryingItem) return false;
    wi.carried = true;
    wi.mesh.visible = false;
    const heldMesh = buildCarryableItemMesh(wi.kind, false);
    heldMesh.scale.setScalar(1.05);
    this.heldCarryAnchor.add(heldMesh);
    this.carryingItem = { worldItem: wi, kind: wi.kind, heldMesh };
    this.adsActive = false;
    this.weaponView.group.visible = false;
    this.audio.play('ui', 1.12);
    const tpl = ITEM_CATALOG[wi.kind];
    this.devLog.log('CARRY', `両手で持つ: ${tpl?.name || wi.kind}（銃収納・射撃不可）`, 'info');
    this.speakHaruka(
      `「${tpl?.name || wi.kind}」を両手で持ったよ！このまま軽トラの荷台まで運ぼう（襲われたら [Q] / [B] でその場に降ろして銃を構えて！）`,
      { mood: 'happy', category: 'carry_tip', cooldownSec: 18, displaySec: 4.5 }
    );
    return true;
  }

  /** Loads carried item onto the Kei Truck Cargo Bed when standing near the truck! */
  loadCarriedItemToTruck() {
    if (!this.carryingItem) return false;
    const { worldItem, kind, heldMesh } = this.carryingItem;
    this.heldCarryAnchor.remove(heldMesh);
    worldItem.carried = false;
    worldItem.collected = true;
    worldItem.mesh.visible = false;
    this.carryingItem = null;

    this.inventory.addItemAutoFit(kind);
    this.junk += 8;
    this.syncCargo3D();
    this.audio.play('loot');
    if (this.phase === 'onfoot') this.weaponView.group.visible = true;
    const tpl = ITEM_CATALOG[kind];
    this.devLog.log('CARRY', `荷台へ積載完了: ${tpl?.name || kind} (+鉄クズ8)`, 'ok');
    this.speakHaruka(`「${tpl?.name || kind}」を軽トラの荷台に積み込んだよ！`, { mood: 'happy', displaySec: 3.5 });
    return true;
  }

  /** Sets the carried item gently back down on the ground in front of the player & restores the gun! */
  dropCarriedItem() {
    if (!this.carryingItem) return false;
    const { worldItem, kind, heldMesh } = this.carryingItem;
    this.heldCarryAnchor.remove(heldMesh);
    this.carryingItem = null;

    const dropX = this.combat.x - Math.sin(this.combat.yaw) * 1.15;
    const dropZ = this.combat.z - Math.cos(this.combat.yaw) * 1.15;
    const groundY = this.stage?.getGroundY ? this.stage.getGroundY(dropX, dropZ) : this.vehicle.y;
    worldItem.x = dropX;
    worldItem.z = dropZ;
    worldItem.y = groundY + 0.06;
    worldItem.carried = false;
    worldItem.collected = false;
    worldItem.mesh.position.set(dropX, groundY + 0.06, dropZ);
    worldItem.mesh.visible = true;
    if (this.phase === 'onfoot') this.weaponView.group.visible = true;
    this.audio.play('ui', 0.8);
    const tpl = ITEM_CATALOG[kind];
    this.devLog.log('CARRY', `その場へ降ろす: ${tpl?.name || kind}（銃を再装備）`, 'info');
    return true;
  }

  /** Unified on-foot carry/load action triggered by [E] / Gamepad [A] / Action Prompt tap. */
  tryCarryOrLoadAction() {
    if (this.phase !== 'onfoot') return false;
    if (this.carryingItem) {
      if (this.isPlayerNearTruck()) {
        return this.loadCarriedItemToTruck();
      }
      return false;
    }
    const nearItem = this.findNearestWorldItem(2.45);
    if (nearItem) {
      return this.pickupWorldItem(nearItem);
    }
    return false;
  }

  /** Repairs an active junker mechanical fault directly from scavenged cargo materials! */
  repairFaultFromCargo(faultId) {
    const idx = this.faults.findIndex((f) => f.id === faultId);
    if (idx === -1) return;
    const def = FAULT_CATALOG[faultId];
    if (!def || !this.inventory.consumeFaultRepair(def)) return;
    const removed = this.faults.splice(idx, 1)[0];
    this.audio.play('cheer');
    this.syncCargo3D();
    this.devLog.log('REPAIR', `自力修理完了: ${formatFaultLabel(removed)}`, 'ok');
    this.speakHaruka(`${def.name} をバッチリ修理したよ！軽トラの走りがシャキッとしたね！`, { mood: 'happy', displaySec: 4.5 });
    if (this.inventoryOpen) {
      this.ui.renderInventory(this.inventory, this.vehicle, this.combat, this.faults);
    }
  }

  renderFogMaps(forceFull = false) {
    if (!this.stage) return;
    const px = this.phase === 'onfoot' ? this.combat.x : this.vehicle.x;
    const pz = this.phase === 'onfoot' ? this.combat.z : this.vehicle.z;
    const heading = this.phase === 'onfoot' ? this.combat.yaw : this.vehicle.heading;
    const goalX = this.stage.goalX ?? 0;
    const goalZ = this.stage.goalZ ?? -408;
    const state = {
      px,
      pz,
      heading,
      truckX: this.vehicle.x,
      truckZ: this.vehicle.z,
      goalX,
      goalZ,
      stage: this.stage,
      biome: this.stage.biome || 'mountain_pass',
    };
    const miniCanvas = document.getElementById('minimap-canvas');
    if (miniCanvas && !this.mapOpen) {
      this.fogMap.renderToCanvas(miniCanvas, state, false);
    }
    if (this.mapOpen || forceFull) {
      const fullCanvas = document.getElementById('fullmap-canvas');
      if (fullCanvas) this.fogMap.renderToCanvas(fullCanvas, state, true);
      const lbl = document.getElementById('map-biome-label');
      if (lbl && this.currentRoute) {
        lbl.textContent = `${this.currentRoute.biomeLabel || ''} ${this.currentRoute.name}（通った道のみ表示・未探索は霧）`;
      }
    }
  }

  toggleInventory(force) {
    this.inventoryOpen = force ?? !this.inventoryOpen;
    if (this.inventoryOpen) this.mapOpen = false;
    this.audio.play('ui');
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.syncCargo3D();
    if (this.inventoryOpen) {
      this.unlockTip('cargo_merchant');
      this.ui.renderInventory(this.inventory, this.vehicle, this.combat, this.faults);
    }
    this.ui.updateScreenVisibility(this.screen, this.phase, this.inventoryOpen, Boolean(this.activeEncounter), this.storyActive, this.merchantActive, this.tipsOpen, this.ctrlOpen, this.mapOpen);
  }

  useInventoryItem(itemId) {
    const item = this.inventory.items.find((i) => i.id === itemId);
    if (!item) return;
    const tpl = ITEM_CATALOG[item.kind];
    if (item.kind === 'fuel') {
      this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 38);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      this.devLog.log('ITEM', `給油缶使用 -> 燃料 ${Math.round(this.vehicle.fuel)}%`, 'ok');
      this.speakHaruka('給油完了！まだまだ走れるよ！', { mood: 'happy', displaySec: 3.5 });
    } else if (item.kind === 'engine_oil') {
      this.vehicle.oil = Math.min(100, (this.vehicle.oil ?? 0) + 55);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      this.devLog.log('ITEM', `エンジンオイル補充 -> オイル ${Math.round(this.vehicle.oil)}%`, 'ok');
      this.speakHaruka('エンジンオイルを補充したよ！焼き付きの心配がなくなったね！', { mood: 'happy', displaySec: 3.5 });
    } else if (tpl?.isAmmo) {
      const aType = tpl.ammoType || 'pistol';
      const amt = tpl.ammoAmount || 12;
      const total = this.addAmmo(aType, amt);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      const aMeta = AMMO_TYPES[aType] || AMMO_TYPES.pistol;
      this.devLog.log('ITEM', `${aMeta.name}使用 (+${amt}) -> 予備 ${total}`, 'ok');
    } else if (item.kind === 'repair') {
      this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 40);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      this.devLog.log('ITEM', `工具箱使用 -> 車体耐久 ${Math.round(this.vehicle.hull)}/${this.vehicle.maxHull}`, 'ok');
      this.speakHaruka('応急修理完了！軽トラの調子が戻ったね！', { mood: 'happy', displaySec: 3.5 });
    } else if (item.kind === 'medkit') {
      this.combat.hp = Math.min(this.combat.maxHp, this.combat.hp + 45);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      this.devLog.log('ITEM', `救急箱使用 -> HP ${Math.round(this.combat.hp)}/${this.combat.maxHp}`, 'ok');
    }
    this.syncCargo3D();
  }

  upgradeTruck(type) {
    if (!this.inventory.applyUpgrade(type)) return;
    this.audio.play('cheer');
    if (type === 'armor') {
      this.vehicle.maxHull = 100 + this.inventory.upgrades.armor * 25;
      this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 25);
      this.speakHaruka('装甲板を溶接したよ！防御力アップだね！', { mood: 'happy', displaySec: 4.0 });
    } else if (type === 'engine') {
      this.speakHaruka('660ccエンジンをチューン！トルクがモリモリ上がったよ！', { mood: 'happy', displaySec: 4.0 });
    } else if (type === 'snorkel') {
      if (this.truckRig?.snorkelAssembly) this.truckRig.snorkelAssembly.visible = true;
      this.speakHaruka('シュノーケル装着完了！深い冠水エリアも水没せずに突破できるよ！', { mood: 'happy', displaySec: 4.5 });
    } else {
      this.speakHaruka('荷台ラックを拡張したよ！もっとたくさん積めるね！', { mood: 'happy', displaySec: 4.0 });
    }
    this.score += 150;
    this.syncCargo3D();
  }

  swapWeaponFromCargo(itemId) {
    const item = this.inventory.items.find((i) => i.id === itemId);
    if (!item) return;
    const tpl = ITEM_CATALOG[item.kind];
    if (!tpl?.isWeapon || !tpl.weaponId) return;

    const oldWeaponId = this.combat.weaponId;
    const newWeaponId = tpl.weaponId;
    if (oldWeaponId === newWeaponId) return;

    this.inventory.removeItem(itemId);
    this.selectWeapon(newWeaponId);
    const oldKind = `wpn_${oldWeaponId}`;
    if (ITEM_CATALOG[oldKind]) {
      this.inventory.addItemAutoFit(oldKind);
    }
    this.syncCargo3D();
    this.audio.play('ui', 1.05);
    const newName = WEAPON_SPECS[newWeaponId]?.name || newWeaponId;
    const oldName = WEAPON_SPECS[oldWeaponId]?.name || oldWeaponId;
    this.devLog.log('COMBAT', `荷台で武器入替: ${oldName} → ${newName}`, 'ok');
    if (this.inventoryOpen) {
      this.ui.renderInventory(this.inventory, this.vehicle, this.combat, this.faults);
    }
  }

  selectWeapon(id) {
    if (!WEAPON_SPECS[id]) return;
    const c = this.combat;
    if (c.weaponId === id) return;
    c.mags[c.weaponId] = c.ammo;
    c.reloading = 0;
    c.reloadStage = 'idle';
    c.manualReloadState = 'idle';
    c.boltTimer = 0;
    c.boltEjected = false;
    c.pumpTimer = 0;
    c.pumpEjected = false;
    c.slideKick = 0;
    c.fireCooldown = 0.22;
    c.bloom = 0;
    this.adsActive = false;

    const spec = WEAPON_SPECS[id];
    c.weaponId = id;
    c.magSize = spec.magSize;
    c.reloadDuration = spec.reloadDuration;
    c.boltDuration = spec.boltDuration || 0;
    c.pumpDuration = spec.pumpDuration || 0;
    c.ammo = Math.min(spec.magSize, c.mags[id] ?? spec.magSize);
    this.getActiveReserveAmmo(id);

    this.weaponView?.setActive(id);
    if (this.weaponView?.models) {
      for (const mdl of Object.values(this.weaponView.models)) {
        if (mdl.barrelBreakPivot) mdl.barrelBreakPivot.rotation.x = 0;
        if (mdl.topLever) mdl.topLever.rotation.y = 0;
        if (mdl.boltGroup) {
          mdl.boltGroup.rotation.z = 0;
          mdl.boltGroup.position.z = 0.01;
        }
        if (mdl.clipGroup) mdl.clipGroup.visible = false;
        if (mdl.cylinderPivot) mdl.cylinderPivot.rotation.z = 0;
        if (mdl.pumpGroup && mdl.pumpBaseZ !== undefined) mdl.pumpGroup.position.z = mdl.pumpBaseZ;
        if (mdl.slideGroup && mdl.slideBaseZ !== undefined) mdl.slideGroup.position.z = mdl.slideBaseZ;
        if (mdl.magGroup && mdl.magBasePos) mdl.magGroup.position.copy(mdl.magBasePos);
      }
    }
    this.syncWeaponVisuals(false);
    this.audio.play('ui', 0.85);
    this.devLog.log('COMBAT', `装備武器: ${spec.name} (${c.ammo}/${c.magSize}, 予備=${c.reserveAmmo})`, 'info');
  }

  syncWeaponVisuals(ejected = false) {
    if (!this.weaponView?.models) return;
    for (const cylId of ['revolver', 'magnum_44']) {
      const rev = this.weaponView.models[cylId];
      if (rev?.chamberRounds) {
        const revAmmo = this.combat.weaponId === cylId ? this.combat.ammo : (this.combat.mags[cylId] ?? 6);
        for (let i = 0; i < rev.chamberRounds.length; i++) {
          const live = i < revAmmo;
          rev.chamberRounds[i].visible = !ejected || live;
          rev.chamberRounds[i].material.color.copy(live ? rev.brassColor : rev.spentColor);
        }
      }
    }
    const sg = this.weaponView.models.shotgun;
    if (sg?.shells) {
      const sgAmmo = this.combat.weaponId === 'shotgun' ? this.combat.ammo : (this.combat.mags.shotgun ?? 2);
      for (let i = 0; i < sg.shells.length; i++) {
        const live = i < sgAmmo;
        sg.shells[i].visible = !ejected || live;
      }
    }
    const rf = this.weaponView.models.rifle;
    if (rf?.clipGroup && this.combat.reloading <= 0 && this.combat.manualReloadState === 'idle') {
      rf.clipGroup.visible = false;
    }
  }

  startReload() {
    const c = this.combat;
    const reserve = this.getActiveReserveAmmo();
    if (c.reloading > 0 || c.boltTimer > 0 || c.pumpTimer > 0 || c.manualReloadState !== 'idle' || c.ammo >= c.magSize || reserve <= 0) return;
    const spec = WEAPON_SPECS[c.weaponId] || WEAPON_SPECS.revolver;
    c.reloadDuration = spec.reloadDuration;
    c.reloading = spec.reloadDuration;
    c.reloadStage = 'open';
    c.reloadSpentCount = Math.max(1, c.magSize - c.ammo);
    c.reloadEjected = false;
    c.reloadLoaded = false;
    c.reloadClosed = false;
    this.adsActive = false;

    const rs = spec.reloadStyle || 'cylinder';
    if (rs === 'break') this.audio.playShotgunAction('open');
    else if (rs === 'bolt') this.audio.playBoltAction('open');
    else if (rs === 'mag') this.audio.playMagAction('eject');
    else if (rs === 'pump') this.audio.playShotgunAction('load');
    else this.audio.playRevolverAction('open');

    this.devLog.log('COMBAT', `${spec.name} リロード開始 (${AMMO_TYPES[spec.ammoType]?.shortName}, 予備=${reserve})`, 'info');
  }

  /** VR Manual Reload Step 1 (B/Y): Open cylinder / break barrel / pull bolt / drop mag! */
  manualReloadOpen() {
    const c = this.combat;
    const reserve = this.getActiveReserveAmmo();
    if (c.manualReloadState !== 'idle' || c.reloading > 0 || c.boltTimer > 0 || c.pumpTimer > 0 || c.ammo >= c.magSize || reserve <= 0) return;
    const spec = WEAPON_SPECS[c.weaponId] || WEAPON_SPECS.revolver;
    const activeModel = this.weaponView.getActive();
    c.manualReloadState = 'need_ammo';
    c.reloadSpentCount = Math.max(1, c.magSize - c.ammo);
    this.syncWeaponVisuals(true);

    this.weaponView.group.updateMatrixWorld(true);
    const gunQuat = this.weaponView.group.getWorldQuaternion(new THREE.Quaternion());
    const ejWorld = new THREE.Vector3();

    const rs = spec.reloadStyle || 'cylinder';
    if (rs === 'break') {
      this.audio.playShotgunAction('open');
      this.audio.playShotgunAction('eject', c.reloadSpentCount);
      activeModel.ejectPoint.getWorldPosition(ejWorld);
      this.shellCasings.eject(ejWorld, gunQuat, c.reloadSpentCount, 'shotgun');
    } else if (rs === 'bolt') {
      this.audio.playBoltAction('open');
      activeModel.ejectPoint.getWorldPosition(ejWorld);
      this.shellCasings.eject(ejWorld, gunQuat, 1, 'rifle');
    } else if (rs === 'mag') {
      this.audio.playMagAction('eject');
    } else if (rs === 'pump') {
      this.audio.playPumpAction();
    } else {
      this.audio.playRevolverAction('open');
      this.audio.playRevolverAction('eject', c.reloadSpentCount);
      activeModel.cylinderMesh.getWorldPosition(ejWorld);
      this.shellCasings.eject(ejWorld, gunQuat, c.reloadSpentCount, spec.casingKind || 'brass');
    }
    this.devLog.log('COMBAT', `[VR手動] ${spec.name} 開放・排莢 → 胸ポーチから弾を掴んで装填！`, 'info');
  }

  /** VR Manual Reload Step 2 (Off-hand brings chest ammo to cylinder/chamber): Insert fresh ammo! */
  manualReloadInsert() {
    const c = this.combat;
    if (c.manualReloadState !== 'need_ammo') return;
    const spec = WEAPON_SPECS[c.weaponId] || WEAPON_SPECS.revolver;
    const activeModel = this.weaponView.getActive();
    c.manualReloadState = 'need_close';

    const rs = spec.reloadStyle || 'cylinder';
    if (rs === 'break' || rs === 'pump') {
      this.audio.playShotgunAction('load');
      if (activeModel.shells) {
        for (const sh of activeModel.shells) sh.visible = true;
      }
    } else if (rs === 'bolt') {
      this.audio.playBoltAction('load');
    } else if (rs === 'mag') {
      this.audio.playMagAction('insert');
    } else {
      this.audio.playRevolverAction('load');
      if (activeModel.chamberRounds) {
        for (const rm of activeModel.chamberRounds) {
          rm.visible = true;
          rm.material.color.copy(activeModel.brassColor);
        }
      }
      c.cylinderTargetAngle += Math.PI * 0.66;
    }
    this.devLog.log('COMBAT', `[VR手動] ${spec.name} 装填完了 → もう一度 B/Y で閉鎖！`, 'ok');
  }

  /** VR Manual Reload Step 3 (B/Y again): Close cylinder / snap barrels / lock bolt / rack slide! */
  manualReloadClose() {
    const c = this.combat;
    if (c.manualReloadState !== 'need_close') return;
    const spec = WEAPON_SPECS[c.weaponId] || WEAPON_SPECS.revolver;
    c.manualReloadState = 'idle';

    const rs = spec.reloadStyle || 'cylinder';
    if (rs === 'break') this.audio.playShotgunAction('close');
    else if (rs === 'bolt') this.audio.playBoltAction('close');
    else if (rs === 'pump') this.audio.playPumpAction();
    else if (rs === 'mag') this.audio.playMagAction('rack');
    else this.audio.playRevolverAction('close');

    const reserve = this.getActiveReserveAmmo();
    const take = Math.min(c.magSize - c.ammo, reserve);
    c.ammo += take;
    c.mags[c.weaponId] = c.ammo;
    this.setActiveReserveAmmo(reserve - take);
    this.syncWeaponVisuals(false);
    this.devLog.log('COMBAT', `[VR手動] ${spec.name} 閉鎖・リロード完了 (${c.ammo}/${c.magSize})`, 'ok');
  }

  fireWeapon(vrMode = false, vrTwoHanded = false) {
    if (this.phase !== 'onfoot' || this.inventoryOpen || this.carryingItem) return;
    const c = this.combat;
    if (c.fireCooldown > 0 || c.reloading > 0 || c.boltTimer > 0 || c.pumpTimer > 0 || c.manualReloadState !== 'idle') return;
    const reserve = this.getActiveReserveAmmo();
    if (c.ammo <= 0) {
      if (reserve > 0 && (!vrMode || this.vrPrefs.reloadStyle !== 'manual')) {
        this.startReload();
      } else {
        this.audio.play('ui', 0.55); // dry empty click!
      }
      return;
    }

    const spec = WEAPON_SPECS[c.weaponId] || WEAPON_SPECS.revolver;
    const activeModel = this.weaponView.getActive();
    const isShotgun = c.weaponId === 'shotgun' || c.weaponId === 'pump_shotgun';

    c.ammo--;
    c.mags[c.weaponId] = c.ammo;
    c.fireCooldown = spec.fireCooldown;
    c.weaponRecoil = vrTwoHanded ? 0.48 : 1.0;
    c.hammerCock = 1.0;
    if (spec.reloadStyle === 'cylinder') c.cylinderTargetAngle += Math.PI / 3;
    if (spec.reloadStyle === 'mag') c.slideKick = 1.0;
    c.smokeWispTimer = isShotgun || c.weaponId === 'magnum_44' ? 2.4 : 1.6;
    this.syncWeaponVisuals(false);

    this.audio.playWeaponFire(c.weaponId);
    activeModel.muzzleFlash.material.opacity = 0.96;
    activeModel.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    if (activeModel.muzzleLight) {
      activeModel.muzzleLight.intensity = isShotgun || c.weaponId === 'magnum_44' ? 6.4 : 4.6;
    }

    // 1. Update camera & weapon world matrices FIRST so ADS & VR physical muzzle position is 100% exact!
    this.camera.updateMatrixWorld(true);
    this.weaponView.group.updateMatrixWorld(true);
    const muzzleWorld = new THREE.Vector3();
    activeModel.muzzlePoint.getWorldPosition(muzzleWorld);
    const gunWorldQuat = this.weaponView.group.getWorldQuaternion(new THREE.Quaternion());
    const gunWorldFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gunWorldQuat).normalize();
    const gunWorldRight = new THREE.Vector3(1, 0, 0).applyQuaternion(gunWorldQuat).normalize();
    const gunWorldUp = new THREE.Vector3(0, 1, 0).applyQuaternion(gunWorldQuat).normalize();

    // Semi-auto & SMG eject crisp brass casings immediately on shot!
    if (spec.reloadStyle === 'mag' && activeModel.ejectPoint) {
      const ejWorld = new THREE.Vector3();
      activeModel.ejectPoint.getWorldPosition(ejWorld);
      this.shellCasings.eject(ejWorld, vrMode ? gunWorldQuat : this.camera.quaternion, 1, spec.casingKind || 'pistol');
    }

    // 2. Dynamic recoil bloom spread & multi-pellet hit detection with armor mitigation & armor-piercing!
    const baseSpread = vrMode
      ? (vrTwoHanded ? spec.adsSpread * 1.15 : spec.hipSpread * 0.92)
      : (this.adsActive ? spec.adsSpread : spec.hipSpread);
    const spread = baseSpread + c.bloom;
    const baseDmg = this.inventory.hasRifleMod() ? spec.modDmg : spec.baseDmg;
    const pelletCount = spec.pellets || 1;
    const maxRange = spec.range || 58;
    const hitAccumulator = new Map();
    let anyHit = false;
    let anyHeadshot = false;
    let firstFwd = null;

    for (let p = 0; p < pelletCount; p++) {
      const sx = (Math.random() - 0.5) * spread * 2;
      const sy = (Math.random() - 0.5) * spread * 2;
      if (vrMode) {
        const dir = gunWorldFwd
          .clone()
          .addScaledVector(gunWorldRight, sx)
          .addScaledVector(gunWorldUp, sy)
          .normalize();
        this.raycaster.set(muzzleWorld, dir);
      } else {
        this.raycaster.setFromCamera(new THREE.Vector2(sx, sy), this.camera);
      }
      if (!firstFwd) firstFwd = this.raycaster.ray.direction.clone();

      const rayOrigin = this.raycaster.ray.origin;
      let impactPoint = rayOrigin.clone().addScaledVector(this.raycaster.ray.direction, maxRange);
      if (this.stage) {
        let best = null;
        let bestDist = maxRange + 4;
        let isHeadshot = false;
        const ray = this.raycaster.ray;
        for (const e of this.stage.enemies) {
          if (!e.alive) continue;
          const headY = e.headY ?? (e.isBeast ? 0.62 : 1.42);
          const bodyY = e.isBeast ? 0.48 : e.kind === 'stalker' ? 1.15 : e.kind === 'heavy_raider' ? 1.05 : 0.92;
          const center = new THREE.Vector3(e.mesh.position.x, e.mesh.position.y + bodyY, e.mesh.position.z);
          const head = new THREE.Vector3(e.mesh.position.x, e.mesh.position.y + headY, e.mesh.position.z);
          const distToHead = ray.distanceToPoint(head);
          const distToBody = ray.distanceToPoint(center);
          const distFromOrig = center.distanceTo(rayOrigin);
          const hitRad = e.kind === 'heavy_raider' ? 0.96 : e.kind === 'boar' ? 0.98 : e.kind === 'hound' ? 0.78 : 0.84;
          const headRad = e.kind === 'heavy_raider' ? 0.38 : 0.44;
          if ((distToHead < headRad || distToBody < hitRad) && distFromOrig < bestDist) {
            const toTarget = center.clone().sub(rayOrigin).normalize();
            if (toTarget.dot(ray.direction) > 0.78) {
              bestDist = distFromOrig;
              best = e;
              isHeadshot = distToHead < headRad;
              impactPoint = isHeadshot ? head : center;
            }
          }
        }
        if (best) {
          anyHit = true;
          if (isHeadshot) anyHeadshot = true;
          // Heavy armor reduces non-headshot body hits unless pierced by high-rarity AP firearm!
          const effArmor = isHeadshot ? 1.0 : Math.min(1.0, (best.armorMult ?? 1.0) * (spec.armorPierce ?? 1.0));
          const dmg = Math.max(1, Math.round((isHeadshot ? baseDmg * spec.hsMult : baseDmg) * effArmor));
          const prev = hitAccumulator.get(best) || { dmg: 0, hs: false, pt: impactPoint };
          prev.dmg += dmg;
          prev.hs = prev.hs || isHeadshot;
          prev.pt = impactPoint;
          hitAccumulator.set(best, prev);
        }
      }

      if (this.tracerLines[p]) {
        this.tracerLines[p].geometry.setFromPoints([muzzleWorld, impactPoint]);
        this.tracerLines[p].material.opacity = isShotgun ? 0.78 : 0.94;
      }
    }
    for (let p = pelletCount; p < this.tracerLines.length; p++) {
      this.tracerLines[p].material.opacity = 0;
    }
    this.tracerTimer = 0.085;

    // 3. Spawn billowing gunsmoke (硝煙) right at exact 3D barrel muzzle tip!
    const barrelFwd = firstFwd || new THREE.Vector3(0, 0, -1);
    const smokeCount = spec.smokeCount || 4;
    for (let i = 0; i < smokeCount; i++) {
      const p = muzzleWorld.clone().addScaledVector(barrelFwd, 0.05 + i * 0.075);
      this.smoke.spawn(
        p.x + (Math.random() - 0.5) * (isShotgun ? 0.14 : 0.05),
        p.y + (Math.random() - 0.5) * (isShotgun ? 0.10 : 0.04),
        p.z + (Math.random() - 0.5) * (isShotgun ? 0.14 : 0.05),
        i < 2 ? '#e2e8f0' : '#94a3b8',
        (isShotgun ? 0.52 : 0.36) + i * 0.12,
        0.35 + i * 0.11,
        0.52 + i * 0.14
      );
    }

    // 4. Resolve accumulated damage, hit-flinch, and dramatic dying collapse + scrap/ammo drops!
    if (anyHit && this.stage) {
      c.hitMarker = anyHeadshot ? 0.28 : 0.18;
      this.audio.play('hit', anyHeadshot ? 1.35 : 1.0);
      for (const [best, info] of hitAccumulator.entries()) {
        best.hp -= info.dmg;
        best.hitFlash = info.hs ? 0.95 : 0.65;
        best.flinchTimer = 1.0;
        this.smoke.spawn(info.pt.x, info.pt.y, info.pt.z, info.hs ? '#facc15' : '#f87171', 0.48, 0.32, 0.65);
        const aliveAfter = this.stage.enemies.filter((x) => x.alive && (x !== best || best.hp > 0)).length;
        this.devLog.log(
          'COMBAT',
          `${spec.name}命中(${info.hs ? 'HS' : '胴'}): ${best.name || best.kind}#${best.id} -${info.dmg} (残HP=${Math.max(0, Math.round(best.hp))}, 残存敵=${aliveAfter})`,
          'ok'
        );
        if (best.hp <= 0) {
          best.alive = false;
          best.dyingTimer = 0; // Triggers articulated collapse animation in updateEnemyAnimation!
          this.score += info.hs ? 170 : 120;
          const scrapGain = best.scrapReward || 10;
          this.junk += scrapGain;
          const dropKind =
            best.kind === 'sentry'
              ? 'engine_part'
              : best.kind === 'heavy_raider'
                ? 'scrap'
                : pickAmmoLootKind(this.day, c.weaponId);
          this.inventory.addItemAutoFit(dropKind);
          this.syncCargo3D();
          this.audio.play('loot');
          if (info.hs) {
            this.speakHaruka(`ナイス・ヘッドショット！！${best.name || '敵'}を仕留めたよ（鉄クズ+${scrapGain}）！`, {
              mood: 'happy',
              category: 'crit_kill',
              cooldownSec: 12,
              displaySec: 3.5,
            });
          } else if (this.stage.enemies.filter((x) => x.alive).length === 0) {
            this.speakHaruka('周囲の敵を全部片付けたよ！物資を回収して軽トラに戻ろう！', { mood: 'happy', displaySec: 4.5 });
          }
        }
      }
    } else {
      this.devLog.log('COMBAT', `${spec.name}射撃(外れ): 残弾 ${c.ammo}/${c.magSize} (${vrMode ? (vrTwoHanded ? 'VR両手' : 'VR片手') : `ADS=${this.adsActive}`})`, 'info');
    }

    // 5. Apply per-weapon authentic recoil kick + recovery spring + bloom
    const recoilMult = vrMode ? (vrTwoHanded ? 0.42 : 0.85) : 1.0;
    if (!vrMode) {
      const kickPitch = (this.adsActive ? spec.kickPitchAds : spec.kickPitchHip) * recoilMult;
      const kickYaw = (Math.random() - 0.5) * (this.adsActive ? spec.kickYawAds : spec.kickYawHip) * recoilMult;
      c.pitch = Math.min(0.68, c.pitch + kickPitch);
      c.yaw += kickYaw;
      c.recoilPitch += kickPitch * 0.58;
      c.recoilYaw += kickYaw * 0.45;
    }
    c.bloom = Math.min(0.095, c.bloom + (this.adsActive || vrTwoHanded ? spec.bloomPerShotAds : spec.bloomPerShotHip) * recoilMult);

    // 6. Post-shot mechanical cycling (Bolt-Action Rifle / Pump-Action Shotgun / Auto-Reload)
    if (c.weaponId === 'rifle' && c.ammo > 0) {
      c.boltTimer = spec.boltDuration;
      c.boltDuration = spec.boltDuration;
      c.boltEjected = false;
      this.audio.playBoltAction('cycle');
      this.devLog.log('COMBAT', 'ボルトアクション操作開始（手動排莢＆次弾装填）', 'info');
    } else if (c.weaponId === 'pump_shotgun' && c.ammo > 0) {
      c.pumpTimer = spec.pumpDuration || 0.44;
      c.pumpDuration = spec.pumpDuration || 0.44;
      c.pumpEjected = false;
      this.audio.playPumpAction();
      this.devLog.log('COMBAT', 'ポンプアクション操作（12G空シェル排莢＆次弾装填）', 'info');
    } else if (c.ammo === 0 && this.getActiveReserveAmmo() > 0 && (!vrMode || this.vrPrefs.reloadStyle !== 'manual')) {
      this.startReload();
    }
  }

  triggerEnd(victory, cause = '') {
    this.screen = victory ? 'victory' : 'gameover';
    if (!victory) {
      this.deathCause = cause || this.deathCause || '致命的なダメージ';
      this.devLog.log('DEATH', `ゲームオーバー — 死因: ${this.deathCause} (HP=${Math.round(this.combat.hp)}, 耐久=${Math.round(this.vehicle.hull)}, 燃料=${Math.round(this.vehicle.fuel)}%)`, 'dmg');
    }
    this.highScore = Math.max(this.highScore, this.score);
    saveJson(HIGH_SCORE_KEY, this.highScore);
    removeKey(SAVE_KEY);
    this.audio.play(victory ? 'cheer' : 'damage');
    this.ui.showEndScreen(victory, this.score, this.day, {
      odometer: this.vehicle.odometer,
      stalls: this.tutorial.stalls,
      bond: this.bond,
      bondLabel: getBondRankLabel(this.bond),
      deathCause: this.deathCause,
    });
    this.ui.updateScreenVisibility(this.screen, this.phase, false);
  }

  pollGamepad(mode = 'driving') {
    const pads = navigator.getGamepads?.();
    const gp = pads ? pads.find((p) => p && p.connected) : null;
    this.gamepadConnected = Boolean(gp);
    this.ui.setGamepadConnected(this.gamepadConnected);
    if (!gp) {
      this.lastGpClutch = 0;
      return { steer: 0, gas: null, brake: null, clutch: null, moveX: 0, moveY: 0, lookX: 0, lookY: 0 };
    }

    if (!this.prevGpBtns) this.prevGpBtns = {};
    const justPressed = (idx) => {
      const now = Boolean(gp.buttons[idx]?.pressed);
      const prev = Boolean(this.prevGpBtns[idx]);
      this.prevGpBtns[idx] = now;
      return now && !prev;
    };

    const dead = (v) => (Math.abs(v) < 0.14 ? 0 : v);
    const lx = dead(gp.axes[0] ?? 0);
    const ly = dead(gp.axes[1] ?? 0);
    const rx = dead(gp.axes[2] ?? 0);
    const ry = dead(gp.axes[3] ?? 0);

    const rt = gp.buttons[7]?.value ?? 0;
    const lt = gp.buttons[6]?.value ?? 0;

    // Switch active input mode to 'gamepad' automatically on any stick/button activity (or initial connection)
    const anyBtn = gp.buttons.some((b) => b && (b.pressed || b.value > 0.15));
    if (anyBtn || lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0 || this.activeInputMode !== 'gamepad') {
      if (anyBtn || lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0) {
        this.setActiveInputMode('gamepad');
      }
    }

    // Allow closing Inventory, Tips, or Control Settings modal with Gamepad B!
    if (mode === 'modal') {
      if (this.ctrlOpen && justPressed(1)) {
        this.toggleCtrlSettings(false);
      } else if (this.tipsOpen && justPressed(1)) {
        this.toggleTips(false);
      } else if (this.inventoryOpen && (justPressed(1) || justPressed(14))) {
        this.toggleInventory(false);
      }
      return { steer: 0, gas: null, brake: null, clutch: null, moveX: 0, moveY: 0, lookX: 0, lookY: 0 };
    }

    if (mode === 'onfoot') {
      if (justPressed(0)) {
        if (!this.tryCarryOrLoadAction() && !this.tryInteractRoadsideEvent()) this.dismountOrBoard(); // A = Pick up / Load / Event / Board
      }
      if (justPressed(1) && this.carryingItem) this.dropCarriedItem(); // B = Drop carried item!
      if (justPressed(2)) this.startReload();     // X = Reload
      if (justPressed(10)) this.toggleMap();      // L3 = Exploration Map
      if (justPressed(14)) this.toggleInventory();// D-pad Left = Inventory (swap weapons in Cargo Bed!)
      if (rt > 0.45) this.fireWeapon();           // RT = Fire (blocked when carrying)
      this.adsActive = !this.carryingItem && (lt > 0.35 || this.adsActive);
      if (lt <= 0.1 && !this.pointerDragging) this.adsActive = false;
      return { steer: 0, gas: null, brake: null, clutch: null, moveX: lx, moveY: -ly, lookX: rx, lookY: ry };
    }

    // Driving mode full gamepad map (unified paddle-shift across Real MT & Assist Seq!):
    // L-Stick = Steer | RT = Gas | LT = Brake | R-Stick Down = Analog Clutch (0..100%: half-clutch & full-clutch!)
    // RB = Shift Up | LB or X = Shift Down | Y / Start = Ignition | B = Handbrake | A = Roadside Event / Dismount | L3 = Map
    // D-Pad: Up = 4WD | Down = Headlights | Left = Inventory | Right = Radio | Select = Camera
    const analogStickClutch = ry > 0.08 ? Math.min(1, ry) : 0;
    const clutchVal = analogStickClutch;
    this.lastGpClutch = clutchVal;

    if (justPressed(5)) this.shiftSequential(1);                  // RB = Shift Up
    if (justPressed(4) || justPressed(2)) this.shiftSequential(-1); // LB or X = Shift Down
    if (justPressed(3) || justPressed(9)) this.toggleIgnition(); // Y / Start
    if (justPressed(1)) this.toggleHandbrake();                  // B
    if (justPressed(0) && this.dismountLockTimer <= 0 && this.phase === 'driving') {
      if (!this.tryInteractRoadsideEvent()) this.dismountOrBoard(); // A = Roadside Event or Dismount
    }
    if (justPressed(8)) this.toggleCamera();                     // Select / Back
    if (justPressed(10)) this.toggleMap();                       // L3 = Fog-of-War Exploration Map
    if (justPressed(12)) this.toggle4WD();                       // D-pad Up
    if (justPressed(13)) this.toggleHeadlights();                // D-pad Down
    if (justPressed(14)) this.toggleInventory();                 // D-pad Left
    if (justPressed(15)) this.cycleRadio();                      // D-pad Right

    return {
      steer: -lx,
      gas: rt > 0.04 ? rt : null,
      brake: lt > 0.04 ? lt : null,
      clutch: clutchVal > 0.04 ? clutchVal : null,
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
    };
  }

  pollGamepadMenus(dt) {
    this.gpMenuNav.poll(dt, {
      onMove: () => this.audio.play('ui', 1.2),
      onConfirm: () => this.audio.play('ui', 0.95),
      onCancel: (id) => {
        if (id === 'ctrl-modal') this.toggleCtrlSettings(false);
        else if (id === 'map-modal') this.toggleMap(false);
        else if (id === 'tips-modal') this.toggleTips(false);
        else if (id === 'merchant-modal') this.closeMerchantModal();
        else if (id === 'inventory-modal') {
          if (this.ui.selectedItemId) {
            this.ui.selectedItemId = null;
            this.ui.renderInventory(this.inventory, this.vehicle, this.combat, this.faults);
          } else {
            this.toggleInventory(false);
          }
        }
      },
      onAux: (id) => {
        if (id === 'inventory-modal') {
          this.ui.rotateSelectedItem(this.inventory, this.vehicle, this.combat, this.faults);
          this.audio.play('ui', 1.15);
        }
      },
    });
  }

  stepSimulation(dt) {
    this.simTime += dt;
    this.ui.tickToast(dt);
    if (this.harukaTalkTimer > 0) this.harukaTalkTimer = Math.max(0, this.harukaTalkTimer - dt);
    if (this.harukaDisplayTimer > 0) {
      this.harukaDisplayTimer = Math.max(0, this.harukaDisplayTimer - dt);
      if (this.harukaDisplayTimer <= 0) {
        this.ui.setDialogueState(this.phase === 'tutorial' ? 'compact' : 'faded');
      }
    }
    for (const [k, rem] of this.harukaCooldowns.entries()) {
      if (rem - dt <= 0) this.harukaCooldowns.delete(k);
      else this.harukaCooldowns.set(k, rem - dt);
    }
    if (this.rollbackWarnCooldown > 0) this.rollbackWarnCooldown = Math.max(0, this.rollbackWarnCooldown - dt);
    if (this.dismountLockTimer > 0) this.dismountLockTimer = Math.max(0, this.dismountLockTimer - dt);
    this.smoke.update(dt);
    this.shellCasings.update(dt);

    if (this.screen === 'title') {
      const pads = navigator.getGamepads?.();
      const hasPad = Boolean(pads && pads.some((p) => p && p.connected));
      this.ui.setGamepadConnected(hasPad);
      if (hasPad) this.setActiveInputMode('gamepad');
      this.pollGamepadMenus(dt);
      const ang = Math.sin(this.simTime * 0.35) * 0.42;
      this.camera.position.set(2.5 + Math.sin(ang) * 0.95, 1.75, -3.5 + Math.cos(ang) * 0.55);
      this.camera.lookAt(0, 1.05, -0.5);
      this.animateHaruka(dt);
      return;
    }

    if (
      this.screen !== 'playing' ||
      this.inventoryOpen ||
      this.tipsOpen ||
      this.ctrlOpen ||
      this.mapOpen ||
      this.phase === 'route_select' ||
      this.activeEncounter ||
      this.storyActive ||
      this.merchantActive
    ) {
      this.pollGamepadMenus(dt);
      this.audio.updateEngine(false, 0, 0, false, 0);
      this.animateHaruka(dt);
      this.updateCargoCamera(dt);
      return;
    }
    this.gpMenuNav.clearFocus();
    this.updateCargoCamera(dt);

    if (this.phase === 'tutorial' || this.phase === 'driving') {
      this.stepDriving(dt);
      this.audio.updateRadio(dt, true);
    } else if (this.phase === 'onfoot') {
      this.stepOnFoot(dt);
    }

    if (this.phase === 'driving' || this.phase === 'onfoot') {
      this.updateRoadsideEvents(dt);
    }

    if (this.phase === 'driving') {
      lerpWeatherAtmosphere(this.weather, dt, this.scene, this.skyUniforms, this.sunLight, this.hemiLight, this.rainPoints);
      if (this.stage?.biome === 'desert' && this.weather === 'clear') {
        this.scene.fog.color.set('#d9a366');
      }
    }

    this.updateNavigationGuide();
    this.animateRain(dt);
    this.animateHaruka(dt);

    const fx = this.phase === 'onfoot' ? this.combat.x : this.vehicle.x;
    const fz = this.phase === 'onfoot' ? this.combat.z : this.vehicle.z;
    this.sunLight.position.set(fx + 22, 34, fz + 18);
    this.sunLight.target.position.set(fx, this.vehicle.y, fz);
    this.sunLight.target.updateMatrixWorld();
    this.skyMesh.position.set(fx, 0, fz);
  }

  stepDriving(dt) {
    const v = this.vehicle;
    const gpRaw = this.pollGamepad();
    const xrIn = this.xr.pollXrControllers(
      {
        onIgnition: () => this.toggleIgnition(),
        onHandbrake: () => this.toggleHandbrake(),
        onSetHandbrake: (on) => {
          if (this.vehicle.handbrake !== on) this.toggleHandbrake();
        },
        onSelectGear: (gear) => {
          const prev = this.vehicle.gear;
          this.selectGearDirect(gear);
          return this.vehicle.gear === gear && (gear !== prev || gear === 0);
        },
        onShiftUp: () => this.shiftSequential(1),
        onShiftDown: () => this.shiftSequential(-1),
        onToggle4WD: () => this.toggle4WD(),
        onDismount: () => {
          if (this.phase === 'driving' && this.dismountLockTimer <= 0) this.dismountOrBoard();
        },
        onCycleRadio: () => this.cycleRadio(),
      },
      this.truckRig,
      dt
    );
    const gp = {
      steer: xrIn.isGrabSteer || xrIn.steer !== 0 ? xrIn.steer : gpRaw.steer,
      gas: xrIn.gas ?? gpRaw.gas,
      brake: xrIn.brake ?? gpRaw.brake,
      clutch: xrIn.clutch ?? gpRaw.clutch,
      isGrabSteer: xrIn.isGrabSteer,
    };
    if (this.ignitionGraceTimer > 0) this.ignitionGraceTimer = Math.max(0, this.ignitionGraceTimer - dt);
    if (this.assistShiftClutchTimer > 0) this.assistShiftClutchTimer = Math.max(0, this.assistShiftClutchTimer - dt);

    const fine = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    // 1. Compute analog Clutch, Throttle, Brake, Steer inputs
    let clutchPedal = v.clutch;
    if (this.transmissionMode === 'assist_seq') {
      // Smooth auto-clutch in Assist Sequential mode
      if (this.assistShiftClutchTimer > 0) {
        clutchPedal = 1.0;
      } else if (v.gear !== 0 && Math.abs(v.speed) < 2.2) {
        const gasPressed =
          this.keys.has('KeyW') ||
          this.keys.has('ArrowUp') ||
          (this.analogPedals.gas ?? 0) > 0.05 ||
          (gp.gas ?? 0) > 0.05;
        const target = gasPressed ? Math.max(0, 0.56 - Math.abs(v.speed) * 0.28) : 0.92;
        clutchPedal += (target - clutchPedal) * Math.min(1, dt * 8);
      } else {
        clutchPedal = Math.max(0, clutchPedal - 4.5 * dt);
      }
    } else if (this.analogPedals.clutch !== null) {
      clutchPedal += (this.analogPedals.clutch - clutchPedal) * Math.min(1, dt * 18);
    } else if (gp.clutch !== null) {
      clutchPedal += (gp.clutch - clutchPedal) * Math.min(1, dt * 14);
    } else if (this.wheelClutchTarget !== null) {
      clutchPedal += (this.wheelClutchTarget - clutchPedal) * Math.min(1, dt * 14);
    } else if (this.keys.has('KeyC')) {
      // Hold right at half-clutch bite sweet spot (51.5% -> triggers biteLoad ~0.36 without stalling!)
      clutchPedal += (0.515 - clutchPedal) * Math.min(1, dt * 8.0);
    } else if (this.keys.has('Space')) {
      clutchPedal = Math.min(1, clutchPedal + 9.5 * dt);
    } else {
      // Releasing Space / LB: naturally slows inside the bite zone (0.22..0.75), extra gentle uphill!
      const inBite = clutchPedal >= 0.22 && clutchPedal <= 0.75;
      const uphillSlow = Math.abs(v.speed) < 2.2 && (v.terrainPitch || 0) > 0.05;
      const rate = fine ? 0.34 : inBite ? (uphillSlow ? 0.42 : 0.58) : 1.65;
      clutchPedal = Math.max(0, clutchPedal - rate * dt);
    }

    let throttle = v.throttle;
    const gasKey = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    if (this.analogPedals.gas !== null) {
      throttle += (this.analogPedals.gas - throttle) * Math.min(1, dt * 16);
    } else if (gp.gas !== null) {
      throttle += (gp.gas - throttle) * Math.min(1, dt * 12);
    } else if (gasKey) {
      const target = fine ? 0.42 : 1.0;
      throttle += (target - throttle) * Math.min(1, dt * (fine ? 4.2 : 5.5));
    } else {
      throttle = Math.max(0, throttle - 3.6 * dt);
    }

    let brake = v.brake;
    const brakeKey = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    if (this.analogPedals.brake !== null) {
      brake = this.analogPedals.brake;
    } else if (gp.brake !== null) {
      brake = gp.brake;
    } else if (brakeKey) {
      brake = Math.min(1, brake + 4.2 * dt);
    } else {
      brake = Math.max(0, brake - 5.8 * dt);
    }

    const steerL = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualInputs.left ? 1 : 0;
    const steerR = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualInputs.right ? 1 : 0;
    const touchSteer = this.analogSteer !== null ? this.analogSteer : 0;
    const targetSteer = gp.isGrabSteer
      ? Math.max(-1, Math.min(1, gp.steer))
      : Math.max(-1, Math.min(1, steerL - steerR + gp.steer + touchSteer));
    const steer = v.steer + (targetSteer - v.steer) * Math.min(1, dt * (gp.isGrabSteer ? 24 : 11.5));

    // 2. Sample terrain elevation, slope, surface & flooded water depth
    const elev = this.stage ? this.stage.getElevation(v.x, v.z) : { y: 0, slopeForward: 0 };
    const slopeAlongHeading = elev.slopeForward * Math.cos(v.heading);
    const surface = this.stage?.getSurface ? this.stage.getSurface(v.x, v.z) : 'asphalt';
    const waterDepth = this.stage?.getWaterDepth ? this.stage.getWaterDepth(v.x, v.z) : 0;
    const hasSnorkel = (this.inventory.upgrades.snorkel || 0) > 0;
    const esc = getDayEscalation(this.day, this.difficulty);

    // 3. Step our verified 240Hz real MT drivetrain physics (including v6.0 junker faults & engine oil)!
    const faultEffects = computeFaultEffects(this.faults);
    const ev = stepVehiclePhysics(
      v,
      {
        throttle,
        brake,
        clutchPedal,
        handbrake: v.handbrake,
        steer,
        slopeRad: slopeAlongHeading,
        weather: this.weather,
        surface,
        waterDepth,
        hasSnorkel,
        fourWheelDrive: v.fourWheelDrive,
        fuelMult: esc.fuelMult,
        engineUpgrade: this.inventory.upgrades.engine,
        transmissionMode: this.transmissionMode,
        consumeFuel: this.phase === 'driving',
        ignitionGraceActive: this.ignitionGraceTimer > 0,
        faultEffects,
      },
      dt
    );

    const ctrl = this.getCtrl();

    if (ev.oilDepletedNow) {
      this.audio.play('damage', 0.85);
      this.devLog.log('DRIVE', 'エンジンオイル枯渇！エンジン焼き付きダメージ開始', 'dmg');
      this.speakHaruka(
        `オイルランプ点灯！エンジンオイルが空だよ！${ctrl.inv} で荷台からオイルを補充するか、廃墟の建物内で探さないと焼き付くよ！`,
        { mood: 'surprised', category: 'oil_empty', cooldownSec: 12, displaySec: 5.5 }
      );
    }
    if (ev.oilDryDamage > 0) {
      v.hull = Math.max(0, v.hull - ev.oilDryDamage);
      if (v.hull <= 0) {
        this.triggerEnd(false, 'エンジンオイル枯渇によるエンジン焼き付き大破');
        return;
      }
    }

    if (ev.hydrolockedNow) {
      this.audio.play('damage');
      this.combat.damageFlash = 0.55;
      this.devLog.log('DMG', `冠水ウォーターハンマー: 水深${Math.round(waterDepth * 100)}cm 車体-14 -> ${Math.round(v.hull)}/${v.maxHull}`, 'dmg');
      this.speakHaruka(
        `うわっ、吸気口が水没（耐久 -14）！青いポール側の浅瀬へ寄せてから ${ctrl.ign} で再始動して！`,
        { mood: 'surprised', category: 'hydrolock', cooldownSec: 8, displaySec: 5.0 }
      );
    }

    if (ev.mudRockProgress) {
      this.audio.play('shift', 0.88);
      this.speakHaruka('ナイス前後揺すり！タイヤが浮いてきたよ、そのまま4WD＋1速でじわっと抜けて！', {
        mood: 'happy',
        category: 'mud_rock',
        cooldownSec: 10,
        displaySec: 4.0,
      });
    }

    // Surface dust / sand / grass / mud / puddle / flooded wading splash particles & Haruka coaching (calm cooldowns)
    if (waterDepth >= 0.22) {
      if (Math.abs(v.speed) > 1.0 && Math.random() < dt * 28) {
        const rearX = v.x + Math.sin(v.heading) * 0.9;
        const rearZ = v.z + Math.cos(v.heading) * 0.9;
        this.smoke.spawn(rearX, v.y + 0.28, rearZ, '#7dd3fc', 1.7, 0.65, 1.8);
      }
      if (!hasSnorkel && waterDepth >= 0.35) {
        this.speakHaruka(
          `冠水エリア！赤いポール側は水没するよ、青いポール側の浅瀬を低速＋4WD(${ctrl.fourWd})で渡ろう！`,
          { mood: 'worried', category: 'flood_tip', cooldownSec: 38, displaySec: 4.5 }
        );
      }
    } else if (surface === 'mud') {
      if ((v.wheelspin || Math.abs(v.speed) > 0.8) && Math.random() < dt * (v.wheelspin ? 36 : 16)) {
        const rearX = v.x + Math.sin(v.heading) * 1.15;
        const rearZ = v.z + Math.cos(v.heading) * 1.15;
        this.smoke.spawn(rearX, v.y + 0.22, rearZ, '#3d2817', v.wheelspin ? 1.55 : 0.95, 0.72, v.wheelspin ? 1.4 : 0.7);
      }
      if ((v.mudSink || 0) >= 0.42) {
        this.speakHaruka(
          `泥にハマった！${ctrl.fourWd} で4WD ON＋1速で優しく踏むか、Rと1速で前後に揺すって脱出しよう！`,
          { mood: 'surprised', category: 'mud_stuck', cooldownSec: 25, displaySec: 4.5 }
        );
      } else if (!v.fourWheelDrive) {
        this.speakHaruka(`深いぬかるみだ！${ctrl.fourWd} で4WDを入れて、1〜2速で空転させないよう丁寧に抜けよう！`, {
          mood: 'focused',
          category: 'mud_tip',
          cooldownSec: 40,
          displaySec: 4.0,
        });
      }
    } else if (Math.abs(v.speed) > 2.2) {
      const rearX = v.x + Math.sin(v.heading) * 1.15;
      const rearZ = v.z + Math.cos(v.heading) * 1.15;
      if (surface === 'sand' && Math.random() < dt * 22) {
        this.smoke.spawn(rearX, v.y + 0.18, rearZ, '#d9a366', 1.35, 0.82, 0.75);
        if (!v.fourWheelDrive) {
          this.speakHaruka(`砂漠のオフロード！砂に足を取られるから ${ctrl.fourWd} で4WDを入れるとショートカットしやすいよ！`, {
            mood: 'focused',
            category: 'sand_tip',
            cooldownSec: 45,
            displaySec: 4.0,
          });
        }
      } else if (surface === 'grass' && Math.random() < dt * 14) {
        this.smoke.spawn(rearX, v.y + 0.14, rearZ, '#84a94d', 0.95, 0.55, 0.55);
      } else if (surface === 'dirt' && Math.random() < dt * 16) {
        this.smoke.spawn(rearX, v.y + 0.16, rearZ, '#a88966', 1.1, 0.75, 0.65);
        if (!v.fourWheelDrive) {
          this.speakHaruka(`未舗装のダート区間！滑りやすいから ${ctrl.fourWd} で4WDにすると安定するよ。`, {
            mood: 'focused',
            category: 'dirt_tip',
            cooldownSec: 45,
            displaySec: 3.8,
          });
        }
      } else if (surface === 'puddle' && Math.random() < dt * 24) {
        this.smoke.spawn(rearX, v.y + 0.22, rearZ, '#bae6fd', 1.35, 0.55, 1.35);
        this.speakHaruka('水たまり！ハンドル取られないように気をつけて！', {
          mood: 'surprised',
          category: 'puddle_tip',
          cooldownSec: 35,
          displaySec: 3.2,
        });
      }
    }

    // Handle drivetrain events (stall, rev-match, hill bite, fuel empty, smoke)
    if (v.engineOn) {
      this.exhaustEmitTimer -= dt;
      const emitInterval = Math.max(0.06, 0.24 - (v.rpm / 7500) * 0.16);
      if (this.exhaustEmitTimer <= 0) {
        this.exhaustEmitTimer = emitInterval;
        const tailX = v.x + Math.sin(v.heading) * 1.65 + Math.cos(v.heading) * 0.42;
        const tailZ = v.z + Math.cos(v.heading) * 1.65 - Math.sin(v.heading) * 0.42;
        this.smoke.spawn(tailX, v.y + 0.34, tailZ, v.throttle > 0.7 ? '#94a3b8' : '#cbd5e1', 0.65, 0.75, 0.7);
      }
      if (v.wheelspin) {
        const rearX = v.x + Math.sin(v.heading) * 1.1;
        const rearZ = v.z + Math.cos(v.heading) * 1.1;
        this.smoke.spawn(rearX, v.y + 0.18, rearZ, surface === 'mud' ? '#422a18' : '#e2e8f0', 1.15, 0.65, 0.5);
      }
      if (v.clutchTemp > 0.75) {
        this.speakHaruka('クラッチが過熱気味！半クラッチを引きずりすぎないよう早めに繋ごう。', {
          mood: 'worried',
          category: 'clutch_hot',
          cooldownSec: 18,
          displaySec: 3.5,
        });
      }
    }

    if (ev.stalledNow) {
      this.tutorial.stalls++;
      this.audio.play('stall');
      const tailX = v.x + Math.sin(v.heading) * 1.65;
      const tailZ = v.z + Math.cos(v.heading) * 1.65;
      this.smoke.spawn(tailX, v.y + 0.38, tailZ, '#334155', 1.4, 1.1, 1.1);
      this.devLog.log('DRIVE', `エンスト (gear=${v.gear}, hb=${v.handbrake}, clutch=${Math.round(v.clutch * 100)}%, gas=${Math.round(v.throttle * 100)}%, slope=${Math.round(Math.tan(v.terrainPitch || 0) * 100)}%)`, 'warn');
      if (this.phase === 'tutorial' && this.tutorial.step === 6) {
        this.speakHaruka(
          `エンスト！${ctrl.ign} で再始動 → ${ctrl.hb} ONのまま1速＋${ctrl.gas}強め＋${ctrl.halfClutch} で「半クラ圧」を上げてから ${ctrl.hb} を解除！`,
          { mood: 'worried', voice: 'vo_stall', category: 'stall', cooldownSec: 6.0, displaySec: 6.0 }
        );
      } else if (v.handbrake) {
        this.speakHaruka(`サイドブレーキ(${ctrl.hb})を引いたままクラッチを繋ぎすぎたよ！${ctrl.ign} で再始動してね。`, {
          mood: 'surprised',
          voice: 'vo_stall',
          category: 'stall',
          cooldownSec: 6.0,
          displaySec: 4.5,
        });
      } else {
        this.speakHaruka(
          `エンスト！止まる時はクラッチ(${ctrl.clutch})を踏んでね。${ctrl.ign} で再始動！`,
          { mood: 'worried', voice: 'vo_stall', category: 'stall', cooldownSec: 6.0, displaySec: 4.5 }
        );
      }
    }

    if (ev.handbrakeBiteDetected && this.phase === 'tutorial' && this.tutorial.step === 6 && !this.tutorial.hillBitePraised) {
      this.tutorial.hillBitePraised = true;
      this.devLog.log('TUT', `坂道ミートポイント検知 (biteLoad=${v.biteLoad.toFixed(2)}, rpm=${Math.round(v.rpm)})`, 'ok');
      this.speakHaruka(`それそれ！半クラ圧が上がった今がミートポイント！${ctrl.gas} を保ったまま ${ctrl.hb} を解除して登ろう！`, {
        mood: 'happy',
        category: 'hill_bite',
        cooldownSec: 10,
        displaySec: 6.0,
      });
    }

    if (ev.revMatchEvent === 'perfect') {
      this.score += 35;
      v.clutchTemp = Math.max(0, v.clutchTemp - 0.12);
      this.unlockTip('rev_match');
      this.speakHaruka('完璧な回転合わせ（ブリッピング）！滑らかなシフトダウンだね！', {
        mood: 'happy',
        category: 'revmatch',
        cooldownSec: 22,
        displaySec: 3.5,
      });
    } else if (ev.revMatchEvent === 'rough') {
      this.unlockTip('shift_shock');
    } else if (ev.revMatchEvent === 'overrev') {
      v.hull = Math.max(1, v.hull - ev.overRevDamage);
      this.audio.play('damage', 1.15);
      this.unlockTip('overrev');
      this.devLog.log('DMG', `オーバーレブ: 車体-${Math.round(ev.overRevDamage)} -> ${Math.round(v.hull)}/${v.maxHull}`, 'dmg');
      this.speakHaruka('オーバーレブ！高速で低いギアに入れすぎたよ、エンジンに負担がかかった！', {
        mood: 'surprised',
        category: 'overrev',
        cooldownSec: 8,
        displaySec: 4.0,
      });
    }

    if (v.gearGrindFlash > 0.5) this.unlockTip('gear_grind');
    if (v.engineBraking > 0.35 && (v.terrainPitch || 0) < -0.04) this.unlockTip('engine_brake');
    if (surface === 'mud' || v.mudSink > 0.15) this.unlockTip('mud_4wd');
    if (v.waterDepth > 0.25) this.unlockTip('flood_snorkel');
    if (this.phase === 'tutorial' && this.tutorial.step === 6) this.unlockTip('hill_start');

    if (ev.fuelDepletedNow) {
      this.audio.play('stall');
      this.devLog.log('DRIVE', '燃料枯渇（ガス欠）', 'dmg');
      this.speakHaruka(`ガス欠だ！${ctrl.inv} で荷台を開いてガソリン携行缶を使ってね！`, {
        mood: 'worried',
        category: 'fuel_empty',
        cooldownSec: 10,
        displaySec: 5.5,
      });
    }

    // 4. Update height, pitch (terrain + suspension squat/dive), and soft road corridor walls
    const newElev = this.stage ? this.stage.getElevation(v.x, v.z) : { y: 0, slopeForward: 0 };
    v.y = newElev.y;
    const targetTerrainPitch = newElev.slopeForward * Math.cos(v.heading);
    v.terrainPitch += (targetTerrainPitch - v.terrainPitch) * Math.min(1, dt * 10);
    v.pitch = v.terrainPitch + v.suspensionSquat;

    const corridor = this.stage ? this.stage.getRoadCorridor(v.z) : { centerX: 0, halfWidth: 5.2 };
    const minX = corridor.centerX - corridor.halfWidth;
    const maxX = corridor.centerX + corridor.halfWidth;
    if (v.x < minX) {
      v.x = minX;
      v.lateralVel = Math.max(0, v.lateralVel);
      if (Math.abs(v.speed) > 2.0) v.shakeTimer = Math.max(v.shakeTimer, 0.08);
      v.speed *= 0.88;
    } else if (v.x > maxX) {
      v.x = maxX;
      v.lateralVel = Math.min(0, v.lateralVel);
      if (Math.abs(v.speed) > 2.0) v.shakeTimer = Math.max(v.shakeTimer, 0.08);
      v.speed *= 0.88;
    }
    if (v.z > 8) {
      v.z = 8;
      v.speed = Math.max(0, v.speed);
    }

    // 5. Obstacle collisions
    if (this.stage) {
      for (const obs of this.stage.obstacles) {
        if (obs.isBarricade && obs.hit) continue;
        if (Math.hypot(v.x - obs.x, v.z - obs.z) < obs.radius + 0.82) {
          if (obs.isCone) {
            if (!obs.hit) {
              obs.hit = true;
              this.tutorial.coneHits++;
              this.audio.play('damage', 1.3);
              this.speakHaruka('パイロン接触！1速でゆっくり内輪差を意識してハンドルを切ろう。', {
                mood: 'surprised',
                category: 'cone_hit',
                cooldownSec: 5.0,
                displaySec: 3.8,
              });
            }
          } else if (obs.isBarricade) {
            // Real-time barricade ram! Smashes through with speed loss & armor-mitigated hull hit!
            obs.hit = true;
            const armorReduce = Math.max(0.25, 1 - this.inventory.upgrades.armor * 0.25);
            const dmg = Math.round(9 * armorReduce);
            v.hull = Math.max(0, v.hull - dmg);
            v.speed *= 0.62;
            v.shakeTimer = 0.32;
            this.combat.damageFlash = 0.38;
            this.audio.play('damage');
            this.devLog.log('DMG', `バリケード強行突破: 車体-${dmg} -> ${Math.round(v.hull)}/${v.maxHull}`, 'dmg');
            this.speakHaruka(`バリケードを強行突破！（車体 -${dmg}）このまま振り切ろう！`, {
              mood: 'surprised',
              category: 'barricade_ram',
              cooldownSec: 5.0,
              displaySec: 4.0,
            });
            if (v.hull <= 0) {
              this.triggerEnd(false, '略奪者バリケード強行突破による車体大破');
              return;
            }
          } else {
            const armorReduce = 1 - this.inventory.upgrades.armor * 0.18;
            const dmg = Math.round(14 * armorReduce);
            v.hull = Math.max(0, v.hull - dmg);
            v.speed *= -0.25;
            v.z += 1.2;
            this.combat.damageFlash = 0.45;
            this.audio.play('damage');
            this.devLog.log('DMG', `落石・岩へ衝突: 車体-${dmg} -> ${Math.round(v.hull)}/${v.maxHull}`, 'dmg');
            this.speakHaruka(`岩にぶつかった！車体にダメージ（-${dmg}）が入ったよ！`, {
              mood: 'surprised',
              category: 'rock_hit',
              cooldownSec: 5.0,
              displaySec: 3.8,
            });
            if (v.hull <= 0) {
              this.triggerEnd(false, '落石・岩への衝突による車体大破');
              return;
            }
          }
        }
      }

      // 5b. Roaming road beasts patrol + Articulated Enemy Animations + Truck vs Beast ramming damage
      if (this.stage.enemies) {
        const armorReduce = Math.max(0.28, 1 - this.inventory.upgrades.armor * 0.2);
        for (const e of this.stage.enemies) {
          if (!e.alive) {
            updateEnemyAnimation(e, dt, this.simTime, false);
            continue;
          }
          let isMoving = false;
          if (e.isRoamingRoadBeast) {
            isMoving = true;
            const spdFreq = e.kind === 'hound' ? 1.55 : 1.15;
            const nx = e.roamCenterX + Math.sin(this.simTime * spdFreq + (e.roamPhase || 0)) * (e.roamAmp || 3.4);
            e.mesh.position.x = nx;
            if (this.stage.getGroundY) {
              e.mesh.position.y = this.stage.getGroundY(nx, e.mesh.position.z);
              e.baseY = e.mesh.position.y;
            }
            e.mesh.rotation.y = Math.cos(this.simTime * spdFreq + (e.roamPhase || 0)) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          }
          updateEnemyAnimation(e, dt, this.simTime, isMoving);
          const distToTruck = Math.hypot(v.x - e.mesh.position.x, v.z - e.mesh.position.z);
          if (distToTruck < 1.95 && (e.isBeast || Math.abs(v.speed) > 1.8)) {
            const baseDmg = e.kind === 'heavy_raider' ? 20 : e.isBeast ? 14 : 11;
            const dmg = Math.max(4, Math.round(baseDmg * armorReduce));
            v.hull = Math.max(0, v.hull - dmg);
            v.speed *= 0.68;
            v.shakeTimer = Math.max(v.shakeTimer, 0.36);
            this.combat.damageFlash = 0.45;
            this.audio.play('damage');
            e.alive = false;
            e.dyingTimer = 0;
            this.smoke.spawn(e.mesh.position.x, e.mesh.position.y + 0.6, e.mesh.position.z, '#ef4444', 1.4, 0.5, 0.8);
            this.devLog.log('DMG', `獣・敵を轢いた衝突衝撃(${e.name || e.kind}): 車体-${dmg} -> ${Math.round(v.hull)}/${v.maxHull}`, 'dmg');
            this.speakHaruka(
              `うわっ、${e.name || '敵'}と激突！（車体 -${dmg}）轢くと車体が痛むから避けるか降りて撃とう！`,
              { mood: 'surprised', category: 'beast_ram', cooldownSec: 5.5, displaySec: 4.2 }
            );
            if (v.hull <= 0) {
              this.triggerEnd(false, `${e.name || '敵'}との激突による車体大破`);
              return;
            }
          }
        }
      }
    }

    // 6. Road trip weather, encounters, toxic fog, Fog-of-War mapping, goal
    if (this.phase === 'driving' && this.stage) {
      this.fogMap.revealAt(v.x, v.z, this.stage, this.roadsideEvents);
      if (this.encounterTriggerZs.length > 0 && v.z <= this.encounterTriggerZs[0]) {
        this.encounterTriggerZs.shift();
        this.triggerEncounter();
        return;
      }
      const prog = Math.max(0, -v.z) / Math.max(1, this.stage.stageLength);
      if (this.weatherShiftStage === 0 && prog > 0.35) {
        this.weatherShiftStage = 1;
        this.weather = this.weather === 'clear' ? (this.day % 2 === 1 ? 'rain' : 'toxic_fog') : 'rain';
        this.devLog.log('ENV', `天候変化 -> ${this.weather}`, 'info');
      } else if (this.weatherShiftStage === 1 && prog > 0.72) {
        this.weatherShiftStage = 2;
        this.weather = this.currentRoute?.weather === 'toxic_fog' ? 'toxic_fog' : 'clear';
        this.devLog.log('ENV', `天候変化 -> ${this.weather}`, 'info');
      }
      if (this.weather === 'toxic_fog') {
        this.toxicTickTimer += dt;
        if (this.toxicTickTimer >= 2.2) {
          this.toxicTickTimer = 0;
          if (Math.abs(v.speed) < 5.5) {
            const dmg = +(3 * (1 - this.inventory.upgrades.armor * 0.2)).toFixed(1);
            v.hull = Math.max(0, v.hull - dmg);
            this.devLog.log('DMG', `有毒霧の腐食(低速停滞): 車体-${dmg} -> ${Math.round(v.hull)}/${v.maxHull}`, 'dmg');
            if (v.hull <= 0) {
              this.triggerEnd(false, '有毒霧による車体腐食（低速停滞）');
              return;
            }
          }
        }
      }
      if (v.fuel <= 0 && Math.abs(v.speed) < 0.2 && this.inventory.countAll('fuel') === 0) {
        this.triggerEnd(false, 'ガス欠（燃料切れ・予備燃料なし）');
        return;
      }
      const goalX = this.stage.goalX ?? 0;
      const distGoal = Math.hypot(v.x - goalX, v.z - this.stage.goalZ);
      if (distGoal < 15 || v.z <= this.stage.goalZ) {
        const esc = getDayEscalation(this.day, this.difficulty);
        this.score += Math.round((300 + this.day * 100) * esc.scoreMult);
        this.audio.play('cheer');
        this.openStoryEvent(this.day);
        return;
      }
    } else if (this.phase === 'tutorial') {
      this.updateTutorialProgress(dt);
    }

    if (this.weather === 'rain') v.wiperPhase += dt * 6.4;

    this.syncTruckTransform();
    this.updateCabCamera();

    // Update 3D dash cluster at ~30Hz
    this.dashRedrawAccum += dt;
    if (this.dashRedrawAccum >= 0.033) {
      this.dashRedrawAccum = 0;
      this.truckRig.updateDashCluster(v);
    }

    this.audio.updateEngine(
      v.engineOn,
      v.rpm,
      v.throttle,
      true,
      this.weather === 'rain' ? 1 : 0,
      v.engineBraking,
      v.wheelspin,
      v.lugShudder
    );
  }

  updateTutorialProgress(dt) {
    const v = this.vehicle;
    const c = this.getCtrl();
    const seq = this.transmissionMode === 'assist_seq';

    if (this.tutorial.step === 2 && v.z <= -54) {
      this.tutorial.step = 3;
      this.score += 50;
      this.audio.play('loot');
      this.devLog.log('TUT', 'Step 2→3: CP1通過', 'ok');
      this.speakHaruka(
        seq
          ? `発進バッチリ！次は ${c.shiftSeqUp} で2速に上げてS字入口まで進もう！`
          : `半クラ発進バッチリ！次は ${c.shift2} で2速へシフトアップしてS字入口へ向かおう！`,
        { sub: `① 発進・変速 (4/8): 2速へシフトアップ → S字入口 CP2`, mood: 'happy', displaySec: 7.0 }
      );
    } else if (this.tutorial.step === 3 && v.z <= -118) {
      this.tutorial.step = 4;
      this.score += 60;
      this.audio.play('loot');
      this.devLog.log('TUT', 'Step 3→4: S字クランク入口', 'ok');
      this.speakHaruka('ここから②S字クランク！1〜2速でゆっくり、パイロンに当てないように通り抜けよう！', {
        sub: '② S字クランク (5/8): パイロンを避けて出口 CP3 へ',
        mood: 'focused',
        displaySec: 6.5,
      });
    } else if (this.tutorial.step === 4 && v.z <= -244) {
      this.tutorial.step = 5;
      this.score += 100;
      this.audio.play('cheer');
      this.devLog.log('TUT', 'Step 4→5: 坂道発進区間へ', 'ok');
      this.speakHaruka(
        seq
          ? 'S字クリア！次は③坂道発進！坂の途中のオレンジ線で一旦停止してね。'
          : `S字クリア！次は③坂道発進！坂の途中のオレンジ線でクラッチ(${c.clutch})を踏んで一旦停止しよう！`,
        {
          sub: '③ 坂道発進 (6/8): 坂の途中（オレンジ線）で一時停止',
          mood: 'happy',
          displaySec: 7.5,
        }
      );
    } else if (this.tutorial.step === 5 && v.z <= -264 && v.z >= -294 && Math.abs(v.speed) < 0.8) {
      this.tutorial.step = 6;
      this.tutorial.hillStopZ = v.z;
      this.tutorial.hillBitePraised = false;
      this.score += 80;
      this.audio.play('loot');
      this.devLog.log('TUT', `Step 5→6: 坂道停止完了 (z=${v.z.toFixed(1)})`, 'ok');
      const hillMsg = seq
        ? `坂道停車OK！①${c.hb} ON → ②1速にして ${c.gas} をしっかり踏む → ③${c.hb} を解除でずり落ちずに登れるよ！`
        : `坂道停車OK！①${c.hb} ON → ②1速で ${c.gas} 強め＋${c.halfClutch} で「半クラ圧」を上げる → ③${c.hb} 解除＆ゆっくりクラッチ離し！`;
      this.speakHaruka(hillMsg, {
        sub: seq
          ? `③ 坂道発進 (7/8): ${c.hb} ON → 1速+${c.gas} → ${c.hb} 解除`
          : `③ 坂道発進 (7/8): ${c.hb} ON → 1速+${c.gas}+${c.halfClutch} → ${c.hb} 解除`,
        mood: 'focused',
        voice: 'vo_hill',
        displaySec: 11.0,
      });
    } else if (this.tutorial.step === 5 && v.z < -296) {
      this.speakHaruka('オレンジ停止線を通り過ぎちゃった！「区間やり直し」で坂道発進に再挑戦しよう！', {
        mood: 'surprised',
        category: 'hill_miss',
        cooldownSec: 10,
        displaySec: 5.5,
      });
    } else if (this.tutorial.step === 6) {
      if (v.z > this.tutorial.hillStopZ + 2.2 && this.rollbackWarnCooldown <= 0) {
        this.rollbackWarnCooldown = 7.0;
        this.speakHaruka(
          seq
            ? `後ろにずり落ちてるよ！${c.hb} を引いて、1速で ${c.gas} を踏んでから解除してね！`
            : `ずり落ち注意！${c.hb} を引いて、${c.gas}＋${c.halfClutch} で半クラ圧バーが伸びてから ${c.hb} を解除！`,
          {
            mood: 'worried',
            category: 'hill_rb',
            cooldownSec: 7.0,
            displaySec: 5.0,
          }
        );
      }
      if (v.z <= -300) {
        this.tutorial.step = 7;
        this.score += 120;
        this.audio.play('cheer');
        this.devLog.log('TUT', 'Step 6→7: 坂道発進クリア！', 'ok');
        this.speakHaruka('完璧な坂道発進！！下り坂は2速のエンジンブレーキで下って、卒業ゲート白線で停車しよう！', {
          sub: '④ 卒業検定 (8/8): エンブレで下り、ゲート白線で停車',
          mood: 'happy',
          displaySec: 7.0,
        });
      }
    } else if (this.tutorial.step === 7 && v.z <= -378 && Math.abs(v.speed) < 1.0) {
      this.tutorial.step = 8;
      this.tutorial.completed = true;
      this.score += 250;
      this.audio.play('cheer');
      this.devLog.log('TUT', 'Step 7→8: 卒業検定合格！', 'ok');
      this.speakHaruka('やったー！卒業検定・合格おめでとう！！ゲートが開いたよ、そのまま旅へ出発しよう！', {
        sub: 'ゲートを通過して旅へ出発！',
        mood: 'happy',
        voice: 'vo_grad',
        displaySec: 8.0,
      });
    }

    if (this.tutorial.step < 8 && v.z < -391) {
      v.z = -391;
      v.speed = 0;
    }
    if (this.tutorial.step === 8) {
      this.gateOpenProgress = Math.min(1, this.gateOpenProgress + dt * 1.4);
      if (this.stage?.gateArmPivot) this.stage.gateArmPivot.rotation.z = this.gateOpenProgress * 1.38;
      if (v.z <= -404) this.openRouteSelection();
    }
  }

  /**
   * Resolves 2D capsule collisions against stage buildings (AABB), boulders/poles (circles),
   * the player's own Kei Truck (oriented rectangle), and outer valley bounds.
   */
  resolveOnFootCollision(x, z, radius = 0.44, includeTruck = true) {
    let px = x;
    let pz = z;

    // 1. Stage buildings, boulders, poles, and Torii pillars
    const colliders = this.stage?.colliders;
    if (colliders) {
      for (const col of colliders) {
        if (col.type === 'box') {
          const cx = Math.max(col.minX, Math.min(col.maxX, px));
          const cz = Math.max(col.minZ, Math.min(col.maxZ, pz));
          const dx = px - cx;
          const dz = pz - cz;
          const distSq = dx * dx + dz * dz;
          if (distSq < radius * radius) {
            if (distSq > 1e-6) {
              const d = Math.sqrt(distSq);
              px += (dx / d) * (radius - d);
              pz += (dz / d) * (radius - d);
            } else {
              // Deep inside box: push out to nearest face
              const dl = Math.abs(px - col.minX);
              const dr = Math.abs(col.maxX - px);
              const dt = Math.abs(pz - col.minZ);
              const db = Math.abs(col.maxZ - pz);
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) px = col.minX - radius;
              else if (m === dr) px = col.maxX + radius;
              else if (m === dt) pz = col.minZ - radius;
              else pz = col.maxZ + radius;
            }
          }
        } else if (col.type === 'circle') {
          const dx = px - col.x;
          const dz = pz - col.z;
          const minDist = col.r + radius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist && distSq > 1e-6) {
            const d = Math.sqrt(distSq);
            px = col.x + (dx / d) * minDist;
            pz = col.z + (dz / d) * minDist;
          }
        }
      }
    }

    // 2. Player's Kei Truck oriented bounding box (halfWidth=0.85m, halfLength=1.82m)
    if (includeTruck && this.vehicle) {
      const v = this.vehicle;
      const dx = px - v.x;
      const dz = pz - v.z;
      const cosH = Math.cos(v.heading);
      const sinH = Math.sin(v.heading);
      // Transform into truck-local space
      let lx = dx * cosH - dz * sinH;
      let lz = dx * sinH + dz * cosH;
      const hw = 0.86;
      const hl = 1.84;
      const cx = Math.max(-hw, Math.min(hw, lx));
      const cz = Math.max(-hl, Math.min(hl, lz));
      const ex = lx - cx;
      const ez = lz - cz;
      const dSq = ex * ex + ez * ez;
      if (dSq < radius * radius) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          lx += (ex / d) * (radius - d);
          lz += (ez / d) * (radius - d);
        } else {
          const dl = Math.abs(lx + hw);
          const dr = Math.abs(hw - lx);
          const df = Math.abs(lz + hl);
          const db = Math.abs(hl - lz);
          const m = Math.min(dl, dr, df, db);
          if (m === dl) lx = -hw - radius;
          else if (m === dr) lx = hw + radius;
          else if (m === df) lz = -hl - radius;
          else lz = hl + radius;
        }
        px = v.x + lx * cosH + lz * sinH;
        pz = v.z - lx * sinH + lz * cosH;
      }
    }

    // 3. Soft valley outer safety limits (steep mountain slope sliding handles normal containment)
    if (this.stage) {
      const minZ = this.stage.goalZ - 14;
      if (pz > 16) pz = 16;
      if (pz < minZ) pz = minZ;
      const corr = this.stage.getRoadCorridor(pz);
      const cx = corr.centerX;
      const maxOffset = Math.max((corr.halfWidth || 12) + 28, this.stage.openOffroad ? 96 : 84);
      if (px < cx - maxOffset) px = cx - maxOffset;
      if (px > cx + maxOffset) px = cx + maxOffset;
    }

    return { x: px, z: pz };
  }

  stepOnFoot(dt) {
    const c = this.combat;
    if (c.fireCooldown > 0) c.fireCooldown = Math.max(0, c.fireCooldown - dt);
    if (c.weaponRecoil > 0) c.weaponRecoil = Math.max(0, c.weaponRecoil - dt * 5.2);
    if (c.hammerCock > 0) c.hammerCock = Math.max(0, c.hammerCock - dt * 8.5);
    if (c.slideKick > 0) c.slideKick = Math.max(0, c.slideKick - dt * 11.0);
    if (c.hitMarker > 0) c.hitMarker = Math.max(0, c.hitMarker - dt);
    if (c.damageFlash > 0) c.damageFlash = Math.max(0, c.damageFlash - dt);
    if (c.bloom > 0) c.bloom = Math.max(0, c.bloom - dt * (this.adsActive ? 0.085 : 0.055));

    // Smooth camera recoil spring recovery (natural pull-down after kick!)
    if (Math.abs(c.recoilPitch) > 0.0005) {
      const stepP = c.recoilPitch * Math.min(1, dt * 6.5);
      c.pitch = Math.max(-0.65, c.pitch - stepP);
      c.recoilPitch -= stepP;
    } else c.recoilPitch = 0;
    if (Math.abs(c.recoilYaw) > 0.0005) {
      const stepY = c.recoilYaw * Math.min(1, dt * 6.5);
      c.yaw -= stepY;
      c.recoilYaw -= stepY;
    } else c.recoilYaw = 0;

    const spec = WEAPON_SPECS[c.weaponId] || WEAPON_SPECS.revolver;
    const activeModel = this.weaponView.getActive();
    const isShotgun = c.weaponId === 'shotgun' || c.weaponId === 'pump_shotgun';

    // Full-Auto hold-to-fire support (e.g. Scrapyard SMG!)
    if (spec.autoFire && (this.mouseFireHeld || this.keys.has('Space')) && !this.carryingItem && !this.inventoryOpen) {
      if (c.fireCooldown <= 0 && c.reloading <= 0 && c.ammo > 0) {
        this.fireWeapon();
      }
    }

    if (activeModel.muzzleFlash.material.opacity > 0) {
      activeModel.muzzleFlash.material.opacity = Math.max(0, activeModel.muzzleFlash.material.opacity - dt * 15);
    }
    if (activeModel.muzzleLight && activeModel.muzzleLight.intensity > 0) {
      activeModel.muzzleLight.intensity = Math.max(0, activeModel.muzzleLight.intensity - dt * 42);
    }
    if (this.tracerTimer > 0) {
      this.tracerTimer = Math.max(0, this.tracerTimer - dt);
      const frac = this.tracerTimer / 0.085;
      for (const line of this.tracerLines) {
        if (line.material.opacity > 0) line.material.opacity = frac * (isShotgun ? 0.78 : 0.94);
      }
    }
    if (this.enemyTracerTimer > 0) {
      this.enemyTracerTimer = Math.max(0, this.enemyTracerTimer - dt);
      this.enemyTracerLine.material.opacity = (this.enemyTracerTimer / 0.16) * 0.95;
    }

    // Mechanical animation state variables for all 8 firearms
    let reloadCylAngle = 0;
    let reloadEjectorSlide = 0;
    let sgBreakAngle = 0;
    let sgLeverAngle = 0;
    let boltRotZ = 0;
    let boltSlideZ = 0;
    let pumpSlideZ = 0;
    let magDropY = 0;
    let reloadSlideZ = 0;
    let reloadTiltX = 0;
    let reloadTiltZ = 0;
    let reloadOffsetY = 0;

    // A1) Rifle post-shot Bolt-Action Cycling
    if (c.boltTimer > 0 && c.weaponId === 'rifle') {
      c.boltTimer = Math.max(0, c.boltTimer - dt);
      const bp = 1 - c.boltTimer / (c.boltDuration || 0.72);
      if (bp < 0.22) {
        const t = bp / 0.22;
        boltRotZ = 1.05 * t;
        reloadTiltZ = -0.14 * t;
      } else if (bp < 0.56) {
        const t = (bp - 0.22) / 0.34;
        boltRotZ = 1.05;
        boltSlideZ = 0.082 * t;
        reloadTiltZ = -0.14 - 0.08 * t;
        reloadTiltX = 0.08 * t;
        if (!c.boltEjected && t >= 0.45) {
          c.boltEjected = true;
          this.camera.updateMatrixWorld(true);
          this.weaponView.group.updateMatrixWorld(true);
          const ejWorld = new THREE.Vector3();
          this.weaponView.models.rifle.ejectPoint.getWorldPosition(ejWorld);
          this.shellCasings.eject(ejWorld, this.camera.quaternion, 1, 'rifle');
          this.devLog.log('COMBAT', 'ボルト排莢: .308空薬莢 ×1', 'info');
        }
      } else if (bp < 0.84) {
        const t = (bp - 0.56) / 0.28;
        boltRotZ = 1.05;
        boltSlideZ = 0.082 * (1 - t);
        reloadTiltZ = -0.22 * (1 - t * 0.5);
        reloadTiltX = 0.08 * (1 - t);
      } else {
        const t = (bp - 0.84) / 0.16;
        boltRotZ = 1.05 * (1 - t);
        reloadTiltZ = -0.11 * (1 - t);
      }
    }

    // A2) Tactical Pump-Action Shotgun post-shot Forend Pump Rack & 12G Shell Ejection!
    if (c.pumpTimer > 0 && c.weaponId === 'pump_shotgun') {
      c.pumpTimer = Math.max(0, c.pumpTimer - dt);
      const pp = 1 - c.pumpTimer / (c.pumpDuration || 0.44);
      if (pp < 0.48) {
        const t = pp / 0.48;
        pumpSlideZ = 0.095 * t;
        reloadTiltX = 0.12 * t;
        reloadTiltZ = -0.12 * t;
        if (!c.pumpEjected && t >= 0.65) {
          c.pumpEjected = true;
          this.camera.updateMatrixWorld(true);
          this.weaponView.group.updateMatrixWorld(true);
          const ejWorld = new THREE.Vector3();
          this.weaponView.models.pump_shotgun.ejectPoint.getWorldPosition(ejWorld);
          this.shellCasings.eject(ejWorld, this.camera.quaternion, 1, 'shotgun');
        }
      } else {
        const t = (pp - 0.48) / 0.52;
        pumpSlideZ = 0.095 * (1 - t);
        reloadTiltX = 0.12 * (1 - t);
        reloadTiltZ = -0.12 * (1 - t);
      }
    }

    // B) Per-Weapon 5-Style Tactile Reload Animations + Physical Shell Casing Ejection (排莢)!
    if (c.reloading > 0) {
      c.reloading = Math.max(0, c.reloading - dt);
      const p = 1 - c.reloading / c.reloadDuration;
      const rs = spec.reloadStyle || 'cylinder';

      if (rs === 'break') {
        const sg = this.weaponView.models.shotgun;
        if (p < 0.24) {
          const t = p / 0.24;
          c.reloadStage = 'open';
          sgLeverAngle = -0.52 * t;
          sgBreakAngle = -0.72 * t;
          reloadTiltX = 0.14 * t;
          reloadTiltZ = -0.16 * t;
        } else if (p < 0.48) {
          const t = (p - 0.24) / 0.24;
          c.reloadStage = 'eject';
          sgLeverAngle = -0.52;
          sgBreakAngle = -0.72;
          reloadTiltX = 0.14 + Math.sin(t * Math.PI) * 0.26;
          reloadTiltZ = -0.18;
          if (!c.reloadEjected && t >= 0.22) {
            c.reloadEjected = true;
            this.syncWeaponVisuals(true);
            this.audio.playShotgunAction('eject', c.reloadSpentCount);
            this.camera.updateMatrixWorld(true);
            this.weaponView.group.updateMatrixWorld(true);
            const ejWorld = new THREE.Vector3();
            sg.ejectPoint.getWorldPosition(ejWorld);
            this.shellCasings.eject(ejWorld, this.camera.quaternion, c.reloadSpentCount, 'shotgun');
          }
        } else if (p < 0.80) {
          const t = (p - 0.48) / 0.32;
          c.reloadStage = 'load';
          sgLeverAngle = -0.35;
          sgBreakAngle = -0.72;
          reloadTiltX = -0.10;
          reloadTiltZ = -0.14;
          reloadOffsetY = -Math.sin(t * Math.PI) * 0.036;
          if (!c.reloadLoaded && t >= 0.42) {
            c.reloadLoaded = true;
            this.audio.playShotgunAction('load');
            for (const sh of sg.shells) sh.visible = true;
          }
        } else {
          const t = (p - 0.80) / 0.20;
          c.reloadStage = 'close';
          sgLeverAngle = -0.35 * (1 - t);
          sgBreakAngle = -0.72 * (1 - t);
          reloadTiltX = -0.10 * (1 - t) + Math.sin(t * Math.PI) * 0.16;
          reloadTiltZ = -0.14 * (1 - t);
          if (!c.reloadClosed && t >= 0.55) {
            c.reloadClosed = true;
            this.audio.playShotgunAction('close');
          }
        }
      } else if (rs === 'bolt') {
        const rf = this.weaponView.models.rifle;
        if (p < 0.24) {
          const t = p / 0.24;
          c.reloadStage = 'open';
          boltRotZ = 1.05 * Math.min(1, t * 2);
          boltSlideZ = 0.088 * Math.max(0, (t - 0.35) / 0.65);
          reloadTiltZ = -0.28 * t;
          reloadTiltX = 0.12 * t;
        } else if (p < 0.42) {
          const t = (p - 0.24) / 0.18;
          c.reloadStage = 'eject';
          boltRotZ = 1.05;
          boltSlideZ = 0.088;
          reloadTiltZ = -0.32;
          reloadTiltX = 0.14;
          if (!c.reloadEjected && t >= 0.25) {
            c.reloadEjected = true;
            this.camera.updateMatrixWorld(true);
            this.weaponView.group.updateMatrixWorld(true);
            const ejWorld = new THREE.Vector3();
            rf.ejectPoint.getWorldPosition(ejWorld);
            this.shellCasings.eject(ejWorld, this.camera.quaternion, 1, 'rifle');
          }
        } else if (p < 0.78) {
          const t = (p - 0.42) / 0.36;
          c.reloadStage = 'load';
          boltRotZ = 1.05;
          boltSlideZ = 0.088;
          reloadTiltZ = -0.34;
          reloadTiltX = -0.06;
          reloadOffsetY = -Math.sin(t * Math.PI) * 0.028;
          if (rf.clipGroup) {
            rf.clipGroup.visible = true;
            rf.clipGroup.position.y = 0.135 - t * 0.062;
          }
          if (!c.reloadLoaded && t >= 0.45) {
            c.reloadLoaded = true;
            this.audio.playBoltAction('load');
          }
        } else {
          const t = (p - 0.78) / 0.22;
          c.reloadStage = 'close';
          if (rf.clipGroup) rf.clipGroup.visible = false;
          boltSlideZ = 0.088 * Math.max(0, 1 - t * 1.6);
          boltRotZ = 1.05 * Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45));
          reloadTiltZ = -0.34 * (1 - t);
          reloadTiltX = -0.06 * (1 - t);
          if (!c.reloadClosed && t >= 0.55) {
            c.reloadClosed = true;
            this.audio.playBoltAction('close');
          }
        }
      } else if (rs === 'pump') {
        // Pump Shotgun tubular magazine shell-by-shell tilt + final rack!
        if (p < 0.22) {
          const t = p / 0.22;
          c.reloadStage = 'open';
          reloadTiltZ = 0.55 * t;
          reloadTiltX = 0.16 * t;
        } else if (p < 0.76) {
          const t = (p - 0.22) / 0.54;
          c.reloadStage = 'load';
          reloadTiltZ = 0.55;
          reloadTiltX = 0.16 + Math.sin(t * Math.PI * 3) * 0.08;
          reloadOffsetY = -Math.abs(Math.sin(t * Math.PI * 3)) * 0.024;
          if (!c.reloadLoaded && t >= 0.35) {
            c.reloadLoaded = true;
            this.audio.playShotgunAction('load');
          }
        } else {
          const t = (p - 0.76) / 0.24;
          c.reloadStage = 'close';
          reloadTiltZ = 0.55 * (1 - t);
          reloadTiltX = 0.16 * (1 - t);
          pumpSlideZ = Math.sin(t * Math.PI) * 0.095;
          if (!c.reloadClosed && t >= 0.30) {
            c.reloadClosed = true;
            this.audio.playPumpAction();
          }
        }
      } else if (rs === 'mag') {
        // Detachable Magazine Reload (9mm Pistol / Scrap SMG / Military Battle Rifle!)
        if (p < 0.30) {
          const t = p / 0.30;
          c.reloadStage = 'open';
          magDropY = -0.18 * t;
          reloadTiltZ = 0.32 * t;
          reloadTiltX = 0.12 * t;
        } else if (p < 0.52) {
          const t = (p - 0.30) / 0.22;
          c.reloadStage = 'eject';
          magDropY = -0.22;
          reloadTiltZ = 0.35;
          reloadOffsetY = -0.02 * Math.sin(t * Math.PI);
        } else if (p < 0.80) {
          const t = (p - 0.52) / 0.28;
          c.reloadStage = 'load';
          magDropY = -0.22 * (1 - t);
          reloadTiltZ = 0.35 * (1 - t * 0.4);
          reloadTiltX = -0.08 * t;
          if (!c.reloadLoaded && t >= 0.65) {
            c.reloadLoaded = true;
            this.audio.playMagAction('insert');
          }
        } else {
          const t = (p - 0.80) / 0.20;
          c.reloadStage = 'close';
          magDropY = 0;
          reloadSlideZ = Math.sin(t * Math.PI) * 0.055;
          reloadTiltZ = 0.21 * (1 - t);
          reloadTiltX = -0.08 * (1 - t);
          if (!c.reloadClosed && t >= 0.35) {
            c.reloadClosed = true;
            this.audio.playMagAction('rack');
          }
        }
      } else {
        // Cylinder Revolver Reload (.357 Revolver & Legendary .44 Heavy Magnum!)
        const rev = activeModel;
        if (p < 0.28) {
          const t = p / 0.28;
          c.reloadStage = 'open';
          reloadCylAngle = -1.18 * t;
          reloadTiltZ = 0.42 * t;
          reloadTiltX = 0.16 * t;
        } else if (p < 0.54) {
          const t = (p - 0.28) / 0.26;
          c.reloadStage = 'eject';
          reloadCylAngle = -1.18;
          reloadTiltZ = 0.46;
          reloadTiltX = 0.16 + Math.sin(t * Math.PI) * 0.48;
          reloadEjectorSlide = Math.sin(t * Math.PI) * 0.042;
          if (!c.reloadEjected && t >= 0.28) {
            c.reloadEjected = true;
            this.syncWeaponVisuals(true);
            this.audio.playRevolverAction('eject', c.reloadSpentCount);
            this.camera.updateMatrixWorld(true);
            this.weaponView.group.updateMatrixWorld(true);
            const cylWorld = new THREE.Vector3();
            rev.cylinderMesh.getWorldPosition(cylWorld);
            this.shellCasings.eject(cylWorld, this.camera.quaternion, c.reloadSpentCount, spec.casingKind || 'brass');
          }
        } else if (p < 0.82) {
          const t = (p - 0.54) / 0.28;
          c.reloadStage = 'load';
          reloadCylAngle = -1.18;
          reloadTiltZ = 0.38;
          reloadTiltX = -0.14;
          reloadOffsetY = -Math.sin(t * Math.PI) * 0.032;
          if (!c.reloadLoaded && t >= 0.35) {
            c.reloadLoaded = true;
            this.audio.playRevolverAction('load');
            for (const rm of rev.chamberRounds) {
              rm.visible = true;
              rm.material.color.copy(rev.brassColor);
            }
            c.cylinderTargetAngle += Math.PI * 0.66;
          }
        } else {
          const t = (p - 0.82) / 0.18;
          c.reloadStage = 'close';
          reloadCylAngle = -1.18 * (1 - t);
          reloadTiltZ = 0.38 * (1 - t);
          reloadTiltX = -0.14 * (1 - t);
          if (!c.reloadClosed && t >= 0.55) {
            c.reloadClosed = true;
            this.audio.playRevolverAction('close');
          }
        }
      }

      if (c.reloading <= 0) {
        c.reloading = 0;
        c.reloadStage = 'idle';
        const reserve = this.getActiveReserveAmmo();
        const take = Math.min(c.magSize - c.ammo, reserve);
        c.ammo += take;
        c.mags[c.weaponId] = c.ammo;
        const left = this.setActiveReserveAmmo(reserve - take);
        this.syncWeaponVisuals(false);
        this.devLog.log('COMBAT', `${spec.name} リロード完了: ${c.ammo}/${c.magSize} (予備=${left})`, 'ok');
      }
    }

    const gp = this.pollGamepad('onfoot');
    const xrFoot = this.xr.pollXrOnFoot(
      {
        onFire: () => this.fireWeapon(true, this.xr.vrTwoHanded),
        onReloadAuto: () => this.startReload(),
        onManualReloadOpen: () => this.manualReloadOpen(),
        onManualReloadInsert: () => this.manualReloadInsert(),
        onManualReloadClose: () => this.manualReloadClose(),
        onInteractOrBoard: () => {
          if (this.tryCarryOrLoadAction()) return;
          if (!this.tryInteractRoadsideEvent()) this.dismountOrBoard();
        },
      },
      this.weaponView,
      c.weaponId,
      c.manualReloadState
    );
    if (this.xr.active) this.adsActive = false;

    // Hold mechanical open pose while VR Manual Reload is waiting for ammo or closing!
    if (c.manualReloadState !== 'idle') {
      const rs = spec.reloadStyle || 'cylinder';
      if (rs === 'break') {
        sgBreakAngle = -0.72;
        sgLeverAngle = -0.52;
      } else if (rs === 'bolt') {
        boltRotZ = 1.05;
        boltSlideZ = 0.088;
      } else if (rs === 'mag') {
        magDropY = c.manualReloadState === 'need_ammo' ? -0.22 : 0;
      } else if (rs === 'pump') {
        pumpSlideZ = 0.09;
      } else {
        reloadCylAngle = -1.18;
      }
    }

    const lookX = gp.lookX + xrFoot.lookX;
    const lookY = gp.lookY + xrFoot.lookY;
    if (this.keys.has('ArrowLeft')) c.yaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) c.yaw -= 2.2 * dt;
    if (lookX !== 0) c.yaw -= lookX * 2.4 * dt;
    if (lookY !== 0) c.pitch = Math.max(-0.65, Math.min(0.65, c.pitch - lookY * 1.9 * dt));

    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      gp.moveY +
      xrFoot.moveY +
      this.touchMove.y;
    const strafe =
      (this.keys.has('KeyD') ? 1 : 0) -
      (this.keys.has('KeyA') ? 1 : 0) +
      gp.moveX +
      xrFoot.moveX +
      this.touchMove.x;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.adsActive;
    const moveSpeed = this.adsActive ? 3.2 : sprinting ? 8.0 : 5.4;

    const sampleY = (x, z) => (this.stage?.getGroundY ? this.stage.getGroundY(x, z) : this.stage ? this.stage.getElevation(x, z).y : 0);
    const eps = 0.45;
    const dhdx = (sampleY(c.x + eps, c.z) - sampleY(c.x - eps, c.z)) / (2 * eps);
    const dhdz = (sampleY(c.x, c.z + eps) - sampleY(c.x, c.z - eps)) / (2 * eps);
    const slopeMag = Math.hypot(dhdx, dhdz);

    let vx = (-Math.sin(c.yaw) * fwd + Math.cos(c.yaw) * strafe) * moveSpeed;
    let vz = (-Math.cos(c.yaw) * fwd - Math.sin(c.yaw) * strafe) * moveSpeed;

    let slidingOnSlope = false;
    if (slopeMag > 0.36) {
      const ux = dhdx / slopeMag;
      const uz = dhdz / slopeMag;
      const uphillDot = vx * ux + vz * uz;
      const resist = Math.max(0, Math.min(1, (slopeMag - 0.36) / 0.16));
      if (uphillDot > 0) {
        vx -= ux * uphillDot * resist;
        vz -= uz * uphillDot * resist;
      }
      if (slopeMag > 0.42) {
        slidingOnSlope = true;
        const slideSpeed = Math.min(9.5, (slopeMag - 0.40) * 16.5);
        vx -= ux * slideSpeed;
        vz -= uz * slideSpeed;
        if (Math.random() < dt * 10) {
          this.smoke.spawn(c.x, sampleY(c.x, c.z) + 0.12, c.z, '#8c7a62', 0.45, 0.35, 0.55);
        }
      }
    }

    c.x += vx * dt;
    c.z += vz * dt;

    const resolved = this.resolveOnFootCollision(c.x, c.z, 0.44, true);
    c.x = resolved.x;
    c.z = resolved.z;

    if (!this.xr?.active) {
      const targetFov = this.adsActive ? (spec.adsFov || 48) : 70;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
        this.camera.updateProjectionMatrix();
      }
    }

    const groundY = sampleY(c.x, c.z);
    const targetEyeY = groundY + 1.55;
    c.y = Number.isFinite(c.y) ? c.y + (targetEyeY - c.y) * Math.min(1, dt * 18) : targetEyeY;
    if (this.xr?.active) {
      this.xr.syncRigToSeat(this.truckRig.root, { x: c.x, y: c.y, z: c.z, yaw: c.yaw });
    } else {
      this.camera.position.set(c.x, c.y, c.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(c.pitch, c.yaw, slidingOnSlope ? Math.sin(this.simTime * 18) * 0.025 : 0);
    }

    if (this.carryingItem) {
      this.adsActive = false;
      this.weaponView.group.visible = false;
      const carryBob = Math.abs(fwd) + Math.abs(strafe) > 0 ? Math.sin(this.simTime * (sprinting ? 12 : 9)) * 0.022 : Math.sin(this.simTime * 2.4) * 0.004;
      this.heldCarryAnchor.position.set(0, -0.36 + carryBob, -0.58);
      this.heldCarryAnchor.rotation.set(0.08, Math.sin(this.simTime * 1.6) * 0.05, carryBob * 1.6);
    } else {
      this.weaponView.group.visible = true;
      if (this.xr?.active && xrFoot.gunWorldPos && xrFoot.gunWorldQuat) {
        if (this.weaponView.group.parent !== this.scene) {
          this.scene.add(this.weaponView.group);
        }
        this.weaponView.group.position.copy(xrFoot.gunWorldPos);
        this.weaponView.group.quaternion.copy(xrFoot.gunWorldQuat);
        if (xrFoot.gunDrawn) {
          const kickBack = c.weaponRecoil * (xrFoot.twoHanded ? 0.032 : 0.068);
          const kickPitch = c.weaponRecoil * (xrFoot.twoHanded ? 0.14 : 0.34);
          const localBack = new THREE.Vector3(0, 0, kickBack).applyQuaternion(xrFoot.gunWorldQuat);
          this.weaponView.group.position.add(localBack);
          const kickQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(kickPitch, 0, 0));
          this.weaponView.group.quaternion.multiply(kickQ);
        } else {
          const stowQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, Math.PI * 0.5, 0));
          this.weaponView.group.quaternion.multiply(stowQ);
        }
      } else {
        if (this.weaponView.group.parent !== this.camera) {
          this.camera.add(this.weaponView.group);
        }
        const bobAmp = this.adsActive ? 0.0025 : 0.012;
        const bob = Math.abs(fwd) + Math.abs(strafe) > 0 ? Math.sin(this.simTime * (sprinting ? 14 : 10)) * bobAmp : 0;
        const basePos = this.adsActive ? spec.adsPos : spec.hipPos;
        const recoilBack = isShotgun || c.weaponId === 'magnum_44' ? 0.115 : c.weaponId === 'rifle' || c.weaponId === 'battle_rifle' ? 0.095 : 0.068;
        const targetX = basePos[0];
        const targetY = basePos[1] + bob + reloadOffsetY;
        const targetZ = basePos[2] + c.weaponRecoil * recoilBack;
        const wp = this.weaponView.group.position;
        const lerpK = Math.min(1, dt * 16);
        wp.x += (targetX - wp.x) * lerpK;
        wp.y += (targetY + c.weaponRecoil * 0.028 - wp.y) * lerpK;
        wp.z += (targetZ - wp.z) * lerpK;

        const recoilTilt = isShotgun || c.weaponId === 'magnum_44' ? 0.50 : c.weaponId === 'rifle' || c.weaponId === 'battle_rifle' ? 0.42 : 0.34;
        this.weaponView.group.rotation.set(c.weaponRecoil * recoilTilt + reloadTiltX, 0, reloadTiltZ);
      }
    }

    // Apply animated mechanical sub-parts for all 8 firearms!
    c.cylinderAngle += (c.cylinderTargetAngle - c.cylinderAngle) * Math.min(1, dt * 18);
    if (activeModel.cylinderPivot) {
      activeModel.cylinderPivot.rotation.z = reloadCylAngle;
      activeModel.cylinderMesh.rotation.z = c.cylinderAngle;
      activeModel.ejectorRod.position.z = -0.070 + reloadEjectorSlide;
      activeModel.hammerPivot.rotation.x = -c.hammerCock * 0.65;
    }
    if (activeModel.barrelBreakPivot) {
      activeModel.barrelBreakPivot.rotation.x = sgBreakAngle;
      activeModel.topLever.rotation.y = sgLeverAngle;
    }
    if (activeModel.boltGroup) {
      activeModel.boltGroup.rotation.z = boltRotZ;
      activeModel.boltGroup.position.z = 0.01 + boltSlideZ;
    }
    if (activeModel.pumpGroup && activeModel.pumpBaseZ !== undefined) {
      activeModel.pumpGroup.position.z = activeModel.pumpBaseZ + pumpSlideZ;
    }
    if (activeModel.slideGroup && activeModel.slideBaseZ !== undefined) {
      activeModel.slideGroup.position.z = activeModel.slideBaseZ + c.slideKick * 0.048 + reloadSlideZ;
    }
    if (activeModel.magGroup && activeModel.magBasePos) {
      activeModel.magGroup.position.set(
        activeModel.magBasePos.x,
        activeModel.magBasePos.y + magDropY,
        activeModel.magBasePos.z
      );
    }

    // Lingering hot barrel gunsmoke wisp from exact active weapon muzzle!
    if (c.smokeWispTimer > 0 && !this.carryingItem) {
      c.smokeWispTimer = Math.max(0, c.smokeWispTimer - dt);
      if (Math.random() < dt * 9) {
        this.camera.updateMatrixWorld(true);
        this.weaponView.group.updateMatrixWorld(true);
        const mw = new THREE.Vector3();
        activeModel.muzzlePoint.getWorldPosition(mw);
        this.smoke.spawn(mw.x, mw.y + 0.02, mw.z, '#cbd5e1', 0.16, 0.25, 0.55);
      }
    }

    if (this.stage) {
      this.fogMap.revealAt(c.x, c.z, this.stage, this.roadsideEvents);
      const armorReduce = 1 - this.inventory.upgrades.armor * 0.16;
      const esc = getDayEscalation(this.day, this.difficulty);
      const aliveEnemies = this.stage.enemies.filter((x) => x.alive);
      const enemyCauseNames = {
        boar: '変異イノシシの突進',
        hound: '変異野犬の噛みつき',
        raider: '略奪者の銃撃',
        sentry: '自律警備タレットの掃射',
        heavy_raider: '重装ジャガーノートの散弾掃射',
        stalker: '霧の奇形追跡者の襲撃',
      };

      for (const e of this.stage.enemies) {
        if (!e.alive) {
          updateEnemyAnimation(e, dt, this.simTime, false);
          continue;
        }
        const dx = c.x - e.mesh.position.x;
        const dz = c.z - e.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        const eSpec = ENEMY_CATALOG[e.kind] || ENEMY_CATALOG.boar;
        const aggroRange = e.isTurret ? 32 : 30;
        const stopRange = e.stopRange ?? eSpec.stopRange ?? (e.isBeast ? 1.85 : 8.5);
        let isMoving = false;

        if (dist < aggroRange) {
          e.mesh.rotation.y = Math.atan2(dx, dz);
          if (e.speed > 0 && dist > stopRange) {
            isMoving = true;
            e.mesh.position.x += (dx / dist) * e.speed * dt;
            e.mesh.position.z += (dz / dist) * e.speed * dt;
          }
        }
        // Keep enemy outside walls/truck and grounded on exact 3D terrain!
        const eRes = this.resolveOnFootCollision(e.mesh.position.x, e.mesh.position.z, 0.55, true);
        e.mesh.position.x = eRes.x;
        e.mesh.position.z = eRes.z;
        e.mesh.position.y = sampleY(e.mesh.position.x, e.mesh.position.z);
        e.baseY = e.mesh.position.y;

        updateEnemyAnimation(e, dt, this.simTime, isMoving || (e.isTurret && dist < aggroRange));

        e.attackCooldown -= dt;
        const attackRange = e.attackRange ?? eSpec.attackRange ?? 16;
        if (dist <= attackRange && e.attackCooldown <= 0) {
          e.attackCooldown = e.attackInterval ?? eSpec.attackInterval ?? 1.4;
          e.recoilTimer = 1.0;
          const baseAtk = e.attackDmg ?? eSpec.attackDmg ?? 10;
          const dmg = Math.max(2, Math.round(baseAtk * armorReduce * esc.enemyDmgMult));
          const hpBefore = Math.round(c.hp);
          c.hp = Math.max(0, c.hp - dmg);
          c.damageFlash = 0.52;
          const cause = enemyCauseNames[e.kind] || `${e.name || e.kind}の攻撃`;
          this.deathCause = cause;
          this.devLog.log(
            'DMG',
            `${cause} (id=${e.id}, 距離=${dist.toFixed(1)}m, 残存敵=${aliveEnemies.length}体) -${dmg} -> HP ${hpBefore}→${Math.round(c.hp)}/${c.maxHp}`,
            'dmg'
          );

          // Colored visible tracer + muzzle flash from articulated enemy's muzzlePoint!
          if (e.isRanged && (e.kind !== 'stalker' || dist > 3.2)) {
            const rigMuzzle = e.mesh.userData?.rig?.muzzlePoint;
            const enemyMuzzle = new THREE.Vector3();
            if (rigMuzzle) {
              e.mesh.updateMatrixWorld(true);
              rigMuzzle.getWorldPosition(enemyMuzzle);
            } else {
              enemyMuzzle.set(e.mesh.position.x, e.mesh.position.y + 1.25, e.mesh.position.z);
            }
            const playerTarget = new THREE.Vector3(c.x, c.y - 0.15, c.z);
            this.enemyTracerLine.material.color.set(e.projectileColor || '#ff4d4d');
            this.enemyTracerLine.geometry.setFromPoints([enemyMuzzle, playerTarget]);
            this.enemyTracerLine.material.opacity = 0.95;
            this.enemyTracerTimer = 0.16;
            this.smoke.spawn(enemyMuzzle.x, enemyMuzzle.y, enemyMuzzle.z, e.projectileColor || '#fb923c', 0.45, 0.25, 0.45);
            this.audio.playEnemyShot();
          }
          this.audio.play('damage');

          if (c.hp <= 0) {
            this.triggerEnd(false, `${cause}（距離 ${dist.toFixed(1)}m / 残存敵 ${aliveEnemies.length}体）`);
            return;
          }
        }
      }

      // Animate physical loose carryable items (v6.0) & update carry/load prompt
      if (this.stage.worldItems) {
        const pulse = 1 + Math.sin(this.simTime * 4.5) * 0.12;
        for (const wi of this.stage.worldItems) {
          if (wi.collected || wi.carried || !wi.mesh) continue;
          const ring = wi.mesh.getObjectByName('ItemGlowRing');
          if (ring) {
            ring.scale.setScalar(pulse);
            ring.rotation.z += dt * 1.4;
          }
        }
      }
      const isPad = this.activeInputMode === 'gamepad';
      if (this.carryingItem) {
        this.carryPrompt = this.isPlayerNearTruck()
          ? `📦 ${isPad ? '[A]' : '[E]'} で軽トラの荷台へ積み込む`
          : '';
      } else {
        const nearWi = this.findNearestWorldItem(2.45);
        this.carryPrompt = nearWi
          ? `✋ ${isPad ? '[A]' : '[E]'} で「${ITEM_CATALOG[nearWi.kind]?.name || nearWi.kind}」を両手で持つ`
          : '';
      }

      for (const cr of this.stage.crates) {
        if (cr.collected) continue;
        cr.mesh.rotation.y += dt * 0.6;
        if (Math.hypot(c.x - cr.x, c.z - cr.z) < 2.2) {
          cr.collected = true;
          cr.mesh.visible = false;
          this.audio.play('loot');
          this.junk += 15;
          const names = [];
          for (const k of cr.loot) {
            this.inventory.addItemAutoFit(k);
            names.push(ITEM_CATALOG[k].shortName);
          }
          this.syncCargo3D();
          this.devLog.log('LOOT', `物資回収: ${names.join('・')} + 鉄クズ15`, 'ok');
          const ctrl = this.getCtrl();
          this.speakHaruka(`物資を回収！（${names.join('・')}＋鉄クズ15）${ctrl.inv} で荷台を確認しよう！`, { mood: 'happy', displaySec: 4.0 });
        }
      }
    }
    this.audio.updateEngine(this.vehicle.engineOn, 900, 0, false, this.weather === 'rain' ? 0.7 : 0);
  }

  getCurrentWaypointTarget() {
    if (!this.stage) return null;
    if (this.phase === 'onfoot') {
      const ctrl = this.getCtrl();
      if (this.carryingItem) {
        return { x: this.vehicle.x, z: this.vehicle.z, label: `軽トラ荷台へ運ぶ (${ctrl.board})` };
      }
      let best = null;
      if (this.stage.worldItems) {
        for (const wi of this.stage.worldItems) {
          if (wi.collected || wi.carried) continue;
          const d = Math.hypot(wi.x - this.combat.x, wi.z - this.combat.z);
          if (d < 26 && (!best || d < best.d)) best = { x: wi.x, z: wi.z, d, label: '屋内外の物資' };
        }
      }
      for (const cr of this.stage.crates) {
        if (cr.collected) continue;
        const d = Math.hypot(cr.x - this.combat.x, cr.z - this.combat.z);
        if (d < 34 && (!best || d < best.d)) best = { x: cr.x, z: cr.z, d, label: '未回収の物資' };
      }
      return best ? { x: best.x, z: best.z, label: best.label } : { x: this.vehicle.x, z: this.vehicle.z, label: `軽トラへ戻る (${ctrl.board})` };
    }
    if (this.phase === 'tutorial') {
      const map = {
        0: { x: 0, z: -55, label: '① 発進チェックポイント' },
        1: { x: 0, z: -55, label: '① 発進チェックポイント' },
        2: { x: 0, z: -55, label: '① 発進チェックポイント' },
        3: { x: 0, z: -120, label: '② S字クランク入口' },
        4: { x: 0, z: -245, label: '② S字クランク出口' },
        5: { x: 0, z: -278, label: '③ 坂道・オレンジ停止線' },
        6: { x: 0, z: -302, label: '③ 坂道・頂上クリア' },
        7: { x: 0, z: -385, label: '④ 卒業検定ゲート' },
        8: { x: 0, z: -408, label: 'ゲート通過・旅へ！' },
      };
      return map[this.tutorial.step] ?? map[8];
    }
    if (this.phase === 'driving') {
      return { x: this.stage.goalX ?? 0, z: this.stage.goalZ, label: '目的地（鳥居ゲート）' };
    }
    return null;
  }

  updateNavigationGuide() {
    const target = this.getCurrentWaypointTarget();
    if (!this.stage || !target) {
      this.ui.updateNavGuide(false, '', 0, 0, 'N (北)');
      return;
    }
    const beacon = this.stage.waypointBeacon;
    const tElev = this.stage.getElevation(target.x, target.z);
    beacon.visible = this.phase !== 'onfoot' || target.label === '未回収の物資' || target.label === '屋内外の物資';
    beacon.position.set(target.x, tElev.y, target.z);
    const diamond = beacon.getObjectByName('BeaconDiamond');
    if (diamond) {
      diamond.position.y = 5.4 + Math.sin(this.simTime * 3.2) * 0.45;
      diamond.rotation.y = this.simTime * 1.8;
    }

    const px = this.phase === 'onfoot' ? this.combat.x : this.vehicle.x;
    const pz = this.phase === 'onfoot' ? this.combat.z : this.vehicle.z;
    const heading = this.phase === 'onfoot' ? this.combat.yaw : this.vehicle.heading;
    const comp = computeCompassInfo(px, pz, heading, target.x, target.z);
    this.ui.updateNavGuide(true, target.label, comp.dist, comp.relRad, comp.cardinal);

    if (this.simTime - (this.lastMapRenderTime ?? -1) >= 0.1) {
      this.lastMapRenderTime = this.simTime;
      this.renderFogMaps(false);
    }
  }

  toggle4WD() {
    this.vehicle.fourWheelDrive = !this.vehicle.fourWheelDrive;
    this.ui.set4wdUi(this.vehicle.fourWheelDrive);
    this.audio.play('shift', this.vehicle.fourWheelDrive ? 0.78 : 1.05);
    this.devLog.log('DRIVE', `駆動切替: ${this.vehicle.fourWheelDrive ? '4WD' : '2WD'}`);
    this.speakHaruka(
      this.vehicle.fourWheelDrive
        ? '4WD ON！雨やダート、ぬかるみでも力強く進めるよ。'
        : '2WDに戻したよ！舗装路はこっちの方が燃費がいいね。',
      { mood: 'happy', category: '4wd_toggle', cooldownSec: 6, displaySec: 3.5 }
    );
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'cab' ? 'chase' : 'cab';
    this.ui.setCameraLabel(this.cameraMode);
    this.audio.play('ui', 1.1);
  }

  toggleHeadlights(force) {
    this.headlightsOn = force ?? !this.headlightsOn;
    if (this.truckRig?.headlights) {
      for (const spot of this.truckRig.headlights) spot.visible = this.headlightsOn;
      if (this.truckRig.lensMat) {
        this.truckRig.lensMat.color.set(this.headlightsOn ? '#fffef0' : '#ccc8bc');
        if ('emissiveIntensity' in this.truckRig.lensMat) {
          this.truckRig.lensMat.emissiveIntensity = this.headlightsOn ? 0.72 : 0.06;
        }
      }
    }
    this.ui.setHeadlightsUi(this.headlightsOn);
    this.audio.play('ui', this.headlightsOn ? 1.2 : 0.85);
  }

  syncTruckTransform() {
    const v = this.vehicle;
    const r = this.truckRig;
    const idleVib = v.engineOn ? Math.sin(this.simTime * (28 + v.rpm * 0.01)) * 0.0022 : 0;
    const lugVib = v.lugShudder > 0 ? Math.sin(this.simTime * 54) * v.lugShudder * 0.012 : 0;
    const fFx = computeFaultEffects(this.faults);
    const faultVib = fFx.shudderAmp > 0 ? Math.sin(this.simTime * 46) * fFx.shudderAmp * Math.min(1, Math.abs(v.speed) / 8) : 0;
    const jolt = v.shakeTimer > 0 ? Math.sin(this.simTime * 68) * 0.025 * Math.min(1, v.shakeTimer * 4) : 0;
    const mudDrop = (v.mudSink || 0) * 0.24;

    r.root.position.set(v.x + jolt + lugVib + faultVib, v.y + idleVib - mudDrop + Math.abs(faultVib) * 0.4, v.z);
    r.root.rotation.order = 'YXZ';
    r.root.rotation.set(v.pitch, v.heading, v.roll);

    if (r.steeringWheel) r.steeringWheel.rotation.z = v.steer * 2.4;
    // Live Ackermann visual front wheel steering!
    if (r.wheelSteerFL) r.wheelSteerFL.rotation.y = v.steer * 0.52;
    if (r.wheelSteerFR) r.wheelSteerFR.rotation.y = v.steer * 0.52;

    // Live animated hanging 3-pedal assembly + ignition key turn!
    if (r.pedalClutch) r.pedalClutch.rotation.x = v.clutch * 0.42;
    if (r.pedalBrake) r.pedalBrake.rotation.x = v.brake * 0.36;
    if (r.pedalGas) r.pedalGas.rotation.x = v.throttle * 0.38;
    if (r.ignitionKey) {
      const targetKey = v.engineOn ? 0.55 : 0.0;
      r.ignitionKey.rotation.x += (targetKey - r.ignitionKey.rotation.x) * 0.22;
    }

    // Dynamic Brake Lamp & Reverse Lamp glow!
    if (r.brakeLightMat) {
      r.brakeLightMat.emissiveIntensity = v.brake > 0.05 || v.handbrake ? 1.85 : this.headlightsOn ? 0.65 : 0.32;
    }
    if (r.reverseLightMat) {
      r.reverseLightMat.emissiveIntensity = v.gear === -1 && v.engineOn ? 1.7 : 0.05;
    }

    if (r.gearShifter) {
      const [sx, sz] = GEAR_SHIFTER_3D_ANGLES[v.gear] ?? [0, 0];
      r.gearShifter.rotation.z += (sx - r.gearShifter.rotation.z) * 0.28;
      r.gearShifter.rotation.x += (sz - r.gearShifter.rotation.x) * 0.28;
    }
    if (r.handbrakePivot) {
      const targetHb = v.handbrake ? 0.42 : 0.0;
      r.handbrakePivot.rotation.x += (targetHb - r.handbrakePivot.rotation.x) * 0.25;
    }
    if (r.mascotPivot) {
      const targetMz = -v.roll * 4.5 + Math.sin(this.simTime * 5) * 0.03;
      const targetMx = v.suspensionSquat * 5.0;
      r.mascotPivot.rotation.z += (targetMz - r.mascotPivot.rotation.z) * 0.18;
      r.mascotPivot.rotation.x += (targetMx - r.mascotPivot.rotation.x) * 0.18;
    }
    if (r.wiperL && r.wiperR) {
      const ang = this.weather === 'rain' ? -0.74 + Math.sin(v.wiperPhase) * 0.56 : -1.32;
      r.wiperL.rotation.z = ang;
      r.wiperR.rotation.z = ang;
    }
    for (const w of r.wheels) {
      w.rotation.x -= (v.wheelspin ? v.speed + 9 : v.speed) * 0.055;
    }
  }

  /** Smoothly flies the camera over the real 3D cargo bed while the cargo UI is open. */
  updateCargoCamera(dt) {
    if (!this.truckRig || this.xr?.active) return;
    const target = this.inventoryOpen && this.screen === 'playing' ? 1 : 0;
    if (this.cargoCamLerp === undefined) this.cargoCamLerp = 0;
    if (target === 0 && this.cargoCamLerp <= 0.001) {
      this.cargoCamLerp = 0;
      return;
    }
    this.cargoCamLerp += (target - this.cargoCamLerp) * Math.min(1, dt * 5);
    if (target === 1 && this.cargoCamLerp > 0.995) this.cargoCamLerp = 1;
    const k = this.cargoCamLerp;
    const portrait = window.innerHeight > window.innerWidth;
    const root = this.truckRig.root;
    root.updateMatrixWorld();
    // Bed sits in upper area (portrait) / left area (landscape) above the docked UI
    const eyeLocal = portrait ? new THREE.Vector3(0, 3.5, 1.5) : new THREE.Vector3(-0.55, 2.7, 0.95);
    const lookLocal = portrait ? new THREE.Vector3(0, 0.65, 0.95) : new THREE.Vector3(0.1, 0.65, 0.78);
    const eye = eyeLocal.applyMatrix4(root.matrixWorld);
    const look = lookLocal.applyMatrix4(root.matrixWorld);
    if (!this.cargoCamFrom) this.cargoCamFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    if (target === 1 && !this.cargoCamActive) {
      this.cargoCamActive = true;
      this.cargoCamFrom.pos.copy(this.camera.position);
      this.cargoCamFrom.quat.copy(this.camera.quaternion);
      this.cargoCamLerp = Math.max(this.cargoCamLerp, 0.02);
    }
    const m = new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 0, -1));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    const ease = k * k * (3 - 2 * k);
    this.camera.position.lerpVectors(this.cargoCamFrom.pos, eye, ease);
    this.camera.quaternion.slerpQuaternions(this.cargoCamFrom.quat, q, ease);
    if (target === 0 && k < 0.01) this.cargoCamActive = false;
  }

  updateCabCamera() {
    this.truckRig.root.updateMatrixWorld();
    if (this.xr.active) {
      this.xr.syncRigToSeat(this.truckRig.root);
      return;
    }
    if (this.cameraMode === 'chase') {
      const localChase = new THREE.Vector3(0, 2.38, 4.75);
      const worldChase = localChase.applyMatrix4(this.truckRig.root.matrixWorld);
      this.camera.position.lerp(worldChase, 0.22);
      const lookTarget = new THREE.Vector3(0, 1.05, -2.6).applyMatrix4(this.truckRig.root.matrixWorld);
      this.camera.lookAt(lookTarget);
      return;
    }
    const localEye = new THREE.Vector3(0.32, 1.40, -0.46);
    const worldEye = localEye.applyMatrix4(this.truckRig.root.matrixWorld);
    this.camera.position.copy(worldEye);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(-0.105 + this.vehicle.pitch, this.vehicle.heading + this.vehicle.steer * 0.07 + 0.06, this.vehicle.roll * 0.6);
  }

  animateHaruka(dt) {
    if (!this.truckRig?.harukaRoot) return;
    const harukaModel = this.truckRig.harukaRoot.children?.[0];
    if (harukaModel?.userData?.rig) {
      updateHarukaAnimation(harukaModel, dt, this.simTime, this.harukaTalkTimer, this.vehicle.roll || 0);
      return;
    }
    if (!this.truckRig?.harukaHead) return;
    const head = this.truckRig.harukaHead;
    const targetYaw = this.harukaTalkTimer > 0 ? -0.52 : -0.14 + Math.sin(this.simTime * 0.7) * 0.1;
    const targetPitch = this.harukaTalkTimer > 0 ? Math.sin(this.simTime * 7.5) * 0.07 : 0.02;
    head.rotation.y += (targetYaw - head.rotation.y) * Math.min(1, dt * 6);
    head.rotation.x += (targetPitch - head.rotation.x) * Math.min(1, dt * 6);
  }

  animateRain(dt) {
    if (!this.rainPoints.visible) return;
    const pos = this.rainPoints.geometry.getAttribute('position');
    const fx = this.phase === 'onfoot' ? this.combat.x : this.vehicle.x;
    const fy = this.phase === 'onfoot' ? 0 : this.vehicle.y;
    const fz = this.phase === 'onfoot' ? this.combat.z : this.vehicle.z;
    this.rainPoints.position.set(fx, fy, fz - 6);
    const streakLen = this.rainPoints.userData?.streakLen ?? 0.82;
    const windTiltX = this.rainPoints.userData?.windTiltX ?? -0.14;
    const dropY = 34 * dt;
    const driftX = -5.5 * dt;
    for (let i = 0; i < pos.count; i += 2) {
      let x = pos.getX(i) + driftX;
      let y = pos.getY(i) - dropY;
      if (y < 0) {
        y = 18;
        x = (Math.random() - 0.5) * 34;
      }
      if (x < -17) x += 34;
      pos.setX(i, x);
      pos.setY(i, y);
      pos.setX(i + 1, x + windTiltX);
      pos.setY(i + 1, y - streakLen);
    }
    pos.needsUpdate = true;
  }

  updateUiFrame() {
    if (this.screen !== 'playing') return;
    const enemiesRemaining = this.stage
      ? this.stage.enemies.filter(
          (e) => e.alive && (this.phase !== 'onfoot' || Math.hypot(e.mesh.position.x - this.combat.x, e.mesh.position.z - this.combat.z) < 48)
        ).length
      : 0;
    const crateCount = this.stage
      ? this.stage.crates.filter(
          (c) => !c.collected && (this.phase !== 'onfoot' || Math.hypot(c.x - this.combat.x, c.z - this.combat.z) < 48)
        ).length
      : 0;
    const worldItemCount = this.stage?.worldItems
      ? this.stage.worldItems.filter(
          (w) => !w.collected && !w.carried && (this.phase !== 'onfoot' || Math.hypot(w.x - this.combat.x, w.z - this.combat.z) < 48)
        ).length
      : 0;
    const cratesRemaining = crateCount + worldItemCount;
    const clutchReady =
      this.transmissionMode === 'assist_seq' ||
      this.vehicle.clutch >= DRIVETRAIN_CONSTANTS.clutchShiftMinPedal ||
      this.keys.has('Space') ||
      (this.lastGpClutch ?? 0) >= DRIVETRAIN_CONSTANTS.clutchShiftMinPedal;
    const activeEv = this.activeRoadsideEvent;
    const roadsidePrompt = activeEv && !activeEv.resolved
      ? (this.phase === 'onfoot' ? activeEv.promptOnFoot : activeEv.promptDriving)
      : '';
    this.ui.updateHud({
      phase: this.phase,
      day: this.day,
      maxDays: MAX_DAYS,
      distance: Math.max(0, -this.vehicle.z),
      stageLength: this.stage ? this.stage.stageLength : 408,
      weather: this.weather,
      junk: this.junk,
      vehicle: this.vehicle,
      combat: this.combat,
      scavengeAvailable: this.isNearScavengeStop(),
      nearTruck: this.isPlayerNearTruck(),
      enemiesRemaining,
      cratesRemaining,
      canDismount: this.canDismountNow(),
      roadsidePrompt,
      clutchReady,
      hasSnorkel: (this.inventory.upgrades.snorkel || 0) > 0,
      tutorialStep: this.tutorial.step,
      inputMode: this.activeInputMode,
      adsActive: this.adsActive,
      faults: this.faults,
      carryingItem: this.carryingItem,
      carryPrompt: this.carryPrompt,
    });
  }

  registerWindowHandle() {
    const self = this;
    window.game = {
      get state() {
        return {
          screen: self.screen,
          phase: self.phase,
          transmissionMode: self.transmissionMode,
          day: self.day,
          score: self.score,
          tutorialStep: self.tutorial.step,
          weather: self.weather,
          biome: self.stage?.biome || 'tutorial',
          oil: self.vehicle.oil,
          faults: self.faults.map((f) => ({ ...f })),
          carrying: self.carryingItem ? self.carryingItem.kind : null,
          mapOpen: self.mapOpen,
          inventoryOpen: self.inventoryOpen,
          merchantActive: self.merchantActive,
          revealedCells: self.fogMap ? self.fogMap.revealed.size : 0,
          buildingsCount: self.stage?.buildings?.length || 0,
          branchesCount: self.stage?.branches?.length || 0,
          worldItemsCount: self.stage?.worldItems?.filter((w) => !w.collected).length || 0,
          vehicle: { ...self.vehicle },
          combat: { ...self.combat },
          roadsideEvents: (self.roadsideEvents || []).map((e) => ({ kind: e.kind, z: e.z, isTrap: e.isTrap, resolved: e.resolved })),
          unlockedTips: self.tips ? self.tips.getUnlockedCount() : 0,
        };
      },
      _app: self,
      unlockTip(id) {
        self.unlockTip(id);
      },
      toggleTips(force) {
        self.toggleTips(force);
      },
      startGame(skipTut = false) {
        self.startNewGame(skipTut);
      },
      setMode(mode) {
        self.setTransmissionMode(mode);
      },
      selectGear(g) {
        self.selectGearDirect(g);
      },
      toggleIgnition() {
        self.toggleIgnition();
      },
      toggleHandbrake() {
        self.toggleHandbrake();
      },
      triggerEncounter(kind) {
        self.triggerEncounter(kind);
      },
      sim(seconds) {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) self.stepSimulation(seconds / steps);
        self.updateUiFrame();
      },
    };
  }

  loop(timeMs) {
    if (!this.lastFrameMs) this.lastFrameMs = timeMs;
    const dt = Math.min((timeMs - this.lastFrameMs) / 1000, 0.05);
    this.lastFrameMs = timeMs;
    if (this.paused) return;

    updateAnimatedWater(dt);
    this.stepSimulation(dt);
    this.updateUiFrame();
    if (this.xr?.active || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }
}

const game = new KtoraTravelGame();
void game.init();

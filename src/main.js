import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GameAudio } from './audio/audioSystem.js';
import { DIFFICULTY_PRESETS, getDayEscalation } from './game/difficultySystem.js';
import { createRoadEncounter, pickRandomEncounterKind } from './game/encounterSystem.js';
import { CargoInventory, ITEM_CATALOG } from './game/inventorySystem.js';
import { generateRouteChoices } from './game/routeSystem.js';
import { getBondRankLabel, getStoryEventForDay } from './game/storySystem.js';
import {
  attemptGearShift,
  createInitialVehicleState,
  DRIVETRAIN_CONSTANTS,
  stepVehiclePhysics,
} from './physics/drivetrain.js';
import { GameUiOverlay } from './ui/uiOverlay.js';
import { syncCargoBed3D } from './world/cargoBed3D.js';
import {
  CinematicGradeShader,
  createProceduralEnvironment,
  updateAnimatedWater,
} from './world/pbrMaterials.js';
import { createSmokeSystem } from './world/sceneryProps.js';
import { WebXrManager } from './world/webxrManager.js';
import {
  applyWeatherAtmosphere,
  buildRoadStage,
  buildTruckRig,
  buildTutorialStage,
  buildWeaponViewmodel,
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
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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

    // Modern PBR Post-Processing Pipeline (Render -> UnrealBloom -> CinematicGrade -> Filmic Output)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.34, // crisp subtle bloom on sun halo, lights, beacons, wet glints
      0.52,
      0.92
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(CinematicGradeShader);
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
    const tracerGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
    this.tracerLine = new THREE.Line(
      tracerGeo,
      new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0 })
    );
    this.tracerLine.frustumCulled = false;
    this.scene.add(this.tracerLine);
    this.smoke = createSmokeSystem(this.scene);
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
      ammo: 12,
      magSize: 12,
      reserveAmmo: 36,
      reloading: 0,
      fireCooldown: 0,
      weaponRecoil: 0,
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
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.raycaster = new THREE.Raycaster();

    this.difficulty = 'normal';
    this.bond = 0;
    this.junk = 30;
    this.storyActive = false;
    this.merchantActive = false;
    this.xr = new WebXrManager(this.renderer, this.scene, this.camera);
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
      onInventoryChanged: () => this.syncCargo3D(),
      onOpenMerchant: () => this.openMerchantModal(),
      onCloseMerchant: () => this.closeMerchantModal(),
      onDismountOrBoard: () => this.dismountOrBoard(),
      onSelectRoute: (route) => this.startRouteStage(route),
      onSelectEncounterChoice: (choice) => this.resolveEncounter(choice),
      onUseItem: (id) => this.useInventoryItem(id),
      onUpgradeTruck: (type) => this.upgradeTruck(type),
      onToggleMute: () => this.ui.setMutedIcon(this.audio.toggleMute()),
      onRestart: () => this.startNewGame(false),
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

    this.bindInputs();
    this.registerWindowHandle();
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

    this.weaponView = buildWeaponViewmodel();
    this.camera.add(this.weaponView.group);

    this.loadTutorialCourse();
    this.ui.setTransmissionMode(this.transmissionMode);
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

  setTransmissionMode(mode) {
    this.transmissionMode = mode;
    this.ui.setTransmissionMode(mode);
    if (this.screen === 'playing') {
      const touch = this.isTouchLayout();
      this.speakHaruka(
        mode === 'real_mt'
          ? touch
            ? 'リアルMT（Hパターン）モードに切替！左下の「クラッチ」を押さえながら右下のHゲートで本格シフトを楽しもう！'
            : 'リアルMT（Hパターン）モードに切替！クラッチ [Space] を踏んで 1〜5・R・0 キーか右下のHゲートで本格シフトを楽しもう！'
          : touch
            ? '簡易シーケンシャルモードに切替！右下の「▲ UP / ▼ DN」で自動クラッチ変速できるよ！'
            : '簡易シーケンシャルモードに切替！[E]/[Q] または「▲ UP / ▼ DN」で自動クラッチ変速できるよ！',
        { mood: 'happy', category: 'mode_switch', cooldownSec: 1.5 }
      );
    }
  }

  bindInputs() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer?.setSize(window.innerWidth, window.innerHeight);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.analogPedals = { clutch: null, brake: null, gas: null };
        this.audio.updateEngine(false, 0, 0, false, 0);
      }
    });

    document.addEventListener('inv-rerender', () => {
      if (this.inventoryOpen) this.ui.renderInventory(this.inventory, this.vehicle, this.combat);
    });

    // Mouse wheel analog clutch adjustment for PC precision!
    window.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'playing' || this.inventoryOpen || this.activeEncounter) return;
        if (this.phase !== 'tutorial' && this.phase !== 'driving') return;
        const base = this.wheelClutchTarget ?? this.vehicle.clutch;
        const delta = e.deltaY > 0 ? 0.08 : -0.08; // scroll down = press clutch, scroll up = release
        this.wheelClutchTarget = Math.max(0, Math.min(1, base + delta));
        if (this.wheelClutchTarget <= 0.02) this.wheelClutchTarget = null;
      },
      { passive: true }
    );

    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'playing') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.wheelClutchTarget = null;
      }
      this.keys.add(e.code);
      if (e.repeat) return;
      if (this.activeEncounter) return;

      if (e.code === 'KeyI' || e.code === 'Tab') {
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
        else if (e.code === 'KeyE') this.shiftSequential(1);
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
          } else if (this.dismountLockTimer <= 0 && (this.phase === 'driving' || this.tutorial.step >= 2)) {
            this.dismountOrBoard();
          }
        }
      } else if (this.phase === 'onfoot') {
        if (e.code === 'KeyF') this.dismountOrBoard();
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
        if (e.pointerType === 'mouse' && e.button === 0) this.fireWeapon();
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
      if (e.button === 2) this.adsActive = false;
    });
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
    this.activeEncounter = null;
    this.encounterTriggerZs = [];
    this.usedEncounterKinds.clear();
    this.harukaCooldowns.clear();
    this.vehicle.fuel = 100;
    this.vehicle.maxHull = 100;
    this.vehicle.hull = 100;
    this.combat.maxHp = 100;
    this.combat.hp = 100;
    this.combat.ammo = 12;
    this.combat.reserveAmmo = 36;
    this.tutorial = { step: 0, completed: skipTutorial, stalls: 0, coneHits: 0, hillStopZ: -278, hillBitePraised: false };

    this.screen = 'playing';
    if (skipTutorial) {
      this.openRouteSelection();
    } else {
      this.phase = 'tutorial';
      this.prevDrivePhase = 'tutorial';
      this.loadTutorialCourse();
      const touch = this.isTouchLayout();
      const modeName = this.transmissionMode === 'real_mt' ? '本格5MT（Hパターン）' : '簡易シーケンシャル';
      this.speakHaruka(
        touch
          ? `おはよう！${modeName}で教習所からスタートだよ。まずは左下の「🔑 始動」ボタンをタップしてエンジンをかけてね！`
          : `おはよう！${modeName}で教習所からスタートだよ。サイドブレーキが引いてあるから、まずは「🔑 始動 [F]」でエンジン始動！`,
        { sub: touch ? '① 発進・変速 (1/8): 左下の「🔑 始動」をタップ' : '① 発進・変速 (1/8): エンジン始動 [F]', mood: 'happy', voice: 'vo_start' }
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
    const s = this.savedRun;
    this.day = Math.max(1, Number(s.day) || 1);
    this.score = Number(s.score) || 0;
    this.bond = Math.max(0, Number(s.bond) || 0);
    this.junk = Number.isFinite(s.junk) ? s.junk : 30;
    this.merchantActive = false;
    this.ui.setBondUi(this.bond);
    this.difficulty = s.difficulty && DIFFICULTY_PRESETS[s.difficulty] ? s.difficulty : 'normal';
    this.ui.setDifficulty(this.difficulty);
    this.transmissionMode = s.transmissionMode === 'assist_seq' ? 'assist_seq' : 'real_mt';
    this.ui.setTransmissionMode(this.transmissionMode);
    this.vehicle.fuel = Number.isFinite(s.fuel) ? s.fuel : 80;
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
    this.combat.ammo = Number.isFinite(s.ammo) ? s.ammo : 12;
    this.combat.reserveAmmo = Number.isFinite(s.reserveAmmo) ? s.reserveAmmo : 36;
    this.tutorial.completed = Boolean(s.tutorialCompleted);

    this.screen = 'playing';
    this.openRouteSelection();
  }

  buildSaveSnapshot() {
    return {
      schemaVersion: 4,
      tutorialCompleted: this.tutorial.completed,
      transmissionMode: this.transmissionMode,
      difficulty: this.difficulty,
      bond: this.bond,
      junk: this.junk,
      day: this.day,
      maxDays: MAX_DAYS,
      score: this.score,
      fuel: Math.round(this.vehicle.fuel),
      hull: Math.round(this.vehicle.hull),
      hp: Math.round(this.combat.hp),
      ammo: this.combat.ammo,
      reserveAmmo: this.combat.reserveAmmo,
      upgrades: { ...this.inventory.upgrades },
      items: this.inventory.items.map((i) => ({ ...i })),
    };
  }

  speakHaruka(text, opts = {}) {
    if (opts.category) {
      if ((this.harukaCooldowns.get(opts.category) ?? 0) > 0) return false;
      this.harukaCooldowns.set(opts.category, opts.cooldownSec ?? 5.0);
    }
    const mood = opts.mood ?? 'normal';
    const sub = opts.sub !== undefined ? opts.sub : this.harukaSub;
    this.harukaMood = mood;
    this.harukaText = text;
    this.harukaSub = sub;
    this.harukaTalkTimer = opts.voice ? 3.8 : 2.5;
    this.ui.setDialogue(text, sub, mood);
    this.audio.playHarukaVoice(mood, opts.voice);
    return true;
  }

  toggleHandbrake() {
    this.vehicle.handbrake = !this.vehicle.handbrake;
    this.audio.playHandbrakeRatchet(this.vehicle.handbrake);
    if (this.vehicle.handbrake && Math.abs(this.vehicle.speed) < 0.7 && this.phase === 'driving') {
      const touch = this.isTouchLayout();
      this.speakHaruka(
        touch
          ? 'サイドブレーキON！画面中央の「🚪 タップして降車」ボタンを押すと降りて探索できるよ！'
          : 'サイドブレーキON！このまま [F]（または画面の降車ボタン）で降りて探索できるよ！',
        {
          mood: 'normal',
          category: 'hb_tip',
          cooldownSec: 22,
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
    if (this.vehicle.fuel <= 0) {
      this.speakHaruka('燃料が空っぽだよ！荷台 [I] からガソリン携行缶を使ってね！', {
        mood: 'worried',
        category: 'no_fuel',
        cooldownSec: 4,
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

    if (this.phase === 'tutorial' && this.tutorial.step === 0) {
      this.tutorial.step = 1;
      const touch = this.isTouchLayout();
      const seq = this.transmissionMode === 'assist_seq';
      const msg = seq
        ? touch
          ? 'いい3気筒の音！次は右下の大きな「▲ UP」ボタンをタップして1速に入れてみよう！'
          : 'いい3気筒の音！次は [E] キーか右下の「▲ UP」で1速に入れてみよう！'
        : touch
          ? 'いい3気筒の音！次は左下の「クラッチ」ペダルを上まで押さえたまま、右下のHゲートで「1」をタップしてみよう！'
          : 'いい3気筒の音！次はクラッチ [Space] を踏み込んで、[1]キー（または右下のHゲート「1」）で1速に入れてみよう！';
      const sub = seq
        ? touch
          ? '① 発進・変速 (2/8): 右下の「▲ UP」で1速へ'
          : '① 発進・変速 (2/8): [E] または「▲ UP」で1速へ'
        : touch
          ? '① 発進・変速 (2/8): 「クラッチ」を押さえながらHゲート「1」へ'
          : '① 発進・変速 (2/8): クラッチを踏んで1速へ [Space + 1]';
      this.speakHaruka(msg, { sub, mood: 'happy' });
    } else {
      this.speakHaruka(
        poppedNeutral
          ? 'ニュートラルに戻して再始動OK！クラッチを踏んで1速に入れて、半クラッチで丁寧に発進しよう！'
          : 'エンジン再始動OK！落ち着いて半クラッチを繋いでみてね！',
        { mood: 'happy', category: 'restart_ok', cooldownSec: 1.5 }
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

    const res = attemptGearShift(
      this.vehicle,
      targetGear,
      this.transmissionMode,
      this.keys.has('Space') ? 1.0 : 0
    );

    if (res.grind) {
      this.audio.playGearGrind();
      const touch = this.isTouchLayout();
      this.speakHaruka(
        targetGear === -1 && this.vehicle.speed > 1.6
          ? 'うわっ！前に走ってる時にリバースは入れられないよ！しっかり止まってから入れてね！'
          : touch
            ? 'ガリッ！シンクロが弾かれたよ！左下の「クラッチ」ペダルを上までしっかり押さえたままギアを入れてね！'
            : 'ガリッ！シンクロが弾かれたよ！クラッチ [Space] をしっかり踏み込んでからギアを入れてね！',
        { mood: 'surprised', voice: 'vo_grind', category: 'gear_grind', cooldownSec: 3.2 }
      );
      return;
    }

    if (!res.shifted) return;
    this.audio.play('shift', targetGear > 0 ? 0.96 + targetGear * 0.04 : 0.86);

    if (this.phase === 'tutorial') {
      if (this.tutorial.step === 1 && targetGear === 1) {
        this.tutorial.step = 2;
        const touch = this.isTouchLayout();
        const seq = this.transmissionMode === 'assist_seq';
        const msg = seq
          ? touch
            ? '1速入ったね！「サイドB ON」ボタンをタップして解除したら、「アクセル」ペダルを上にスライドして発進しよう！'
            : '1速入ったね！サイドブレーキ [B] を解除して、アクセル [W] を踏めば自動で半クラッチ発進するよ！'
          : touch
            ? '1速入ったね！「サイドB ON」ボタンをタップして解除したら、「アクセル」を少し上げつつ「クラッチ」をゆっくり下げて発進しよう！'
            : '1速入ったね！サイドブレーキ [B] を解除して、アクセル [W] を軽く踏みながらクラッチをゆっくり離す（半クラッチ）とスムーズに発進するよ！';
        const sub = seq
          ? touch
            ? '① 発進・変速 (3/8): 「サイドB ON」解除 → 「アクセル」でCP1へ'
            : '① 発進・変速 (3/8): サイドB解除 [B] → アクセル [W] でCP1へ'
          : touch
            ? '① 発進・変速 (3/8): 「サイドB ON」解除 → 半クラッチでCP1へ'
            : '① 発進・変速 (3/8): サイドB解除 [B] → 半クラッチで発進 → CP1へ';
        this.speakHaruka(msg, { sub, mood: 'focused' });
      } else if (this.tutorial.step === 3 && targetGear === 2) {
        this.speakHaruka('ナイス2速シフトアップ！そのままS字クランク入口（CP2）まで進もう！', {
          sub: '① 発進・変速 (4/8): 2速でS字入口へ',
          mood: 'happy',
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

  startRouteStage(route) {
    this.audio.play('ui');
    this.currentRoute = route;
    this.weather = route.weather;
    this.weatherShiftStage = 0;
    this.activeEncounter = null;
    this.usedEncounterKinds.clear();
    this.encounterTriggerZs = [
      -Math.round(route.distance * (0.26 + Math.random() * 0.06)),
      -Math.round(route.distance * (0.76 + Math.random() * 0.06)),
    ];

    this.clearStage();
    const esc = getDayEscalation(this.day, this.difficulty);
    this.stage = buildRoadStage(this.templates, route, this.day, esc);
    this.scene.add(this.stage.group);

    applyWeatherAtmosphere(route.weather, this.scene, this.skyUniforms, this.sunLight, this.hemiLight, this.rainPoints);

    this.phase = 'driving';
    this.prevDrivePhase = 'driving';
    this.resetVehicleAt(0, 0, false);
    this.vehicle.engineOn = true;
    this.vehicle.gear = 0;
    this.vehicle.rpm = 900;
    this.weaponView.group.visible = false;

    const line =
      route.weather === 'rain'
        ? '激しい豪雨だよ！路面が滑りやすいから低速ギアの踏みすぎ注意、ブレーキも早めにね！'
        : route.weather === 'toxic_fog'
          ? '有毒な霧が立ち込める峠道…アップダウンがあるからギアをこまめに落として走り抜けよう！'
          : route.weather === 'landslide'
            ? '落石が多い旧道だよ！岩を避けつつ、停車＋サイドB [B] でいつでも降りて物資を探せるよ！'
            : `「${route.name}」へ出発！まずはクラッチを踏んで1速に入れて発進しよう！`;

    this.speakHaruka(line, {
      sub: `DAY ${this.day} — ${route.name}`,
      mood: route.weather === 'toxic_fog' ? 'worried' : 'happy',
    });
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
  }

  triggerEncounter(forcedKind) {
    if (this.screen !== 'playing' || this.activeEncounter) return;
    if (this.phase !== 'driving' && !forcedKind) return;
    const kind = forcedKind ?? pickRandomEncounterKind(this.day, this.usedEncounterKinds);
    this.usedEncounterKinds.add(kind);
    const enc = createRoadEncounter(kind, this.day);
    this.activeEncounter = enc;
    this.keys.clear();
    this.analogPedals = { clutch: null, brake: null, gas: null };
    this.audio.playHarukaVoice(enc.harukaMood, 'vo_encounter');
    this.ui.renderEncounter(enc);
    this.ui.updateScreenVisibility(this.screen, this.phase, false, true);
    this.ui.updateNavGuide(false, '', 0, 0);
  }

  openMerchantModal() {
    this.merchantActive = true;
    this.inventoryOpen = false;
    this.activeEncounter = null;
    this.keys.clear();
    this.analogPedals = { clutch: null, brake: null, gas: null };
    this.audio.play('ui');
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false, false, true);

    const refresh = () => {
      this.ui.renderMerchant(
        this.junk,
        this.inventory,
        this.vehicle,
        (offer) => {
          if (this.junk < offer.price) return;
          this.junk -= offer.price;
          this.audio.play('loot');
          if (offer.id === 'svc_fuel') {
            this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 45);
          } else if (offer.id === 'svc_repair') {
            this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 45);
          } else if (offer.id === 'item_ammo') {
            this.combat.reserveAmmo += 18;
          } else if (offer.id.startsWith('item_')) {
            this.inventory.addItemAutoFit(offer.id.replace('item_', ''));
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
        }
      );
    };
    refresh();
  }

  closeMerchantModal() {
    this.merchantActive = false;
    this.audio.play('ui');
    this.ui.updateScreenVisibility(this.screen, this.phase, this.inventoryOpen, Boolean(this.activeEncounter), this.storyActive, false);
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
        // Noise attracts mutants -> transition to FPS defense!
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
        this.combat.reserveAmmo = Math.max(0, this.combat.reserveAmmo - 8);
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
      if (this.stage) spawnEncounterActors(this.stage, this.templates, enc.kind, this.vehicle.z, this.day, 'combat');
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
      this.speakHaruka('サイドブレーキOK！前方の敵を制圧して物資を回収しよう！', {
        sub: 'WASD移動 / ドラッグ視点 / クリック射撃 / [F] 乗車',
        mood: 'focused',
      });
      return;
    }

    if (choice === 'ram') {
      const armorReduce = Math.max(0.25, 1 - this.inventory.upgrades.armor * 0.25);
      const baseDmg = enc.kind === 'raider_roadblock' ? 16 : enc.kind === 'boar_herd' ? 11 : 6;
      const dmg = Math.round(baseDmg * armorReduce);
      this.vehicle.hull = Math.max(1, this.vehicle.hull - dmg);
      this.vehicle.speed = Math.max(this.vehicle.speed, 13.0);
      this.vehicle.shakeTimer = 0.35;
      this.combat.damageFlash = 0.4;
      const bonus = enc.kind === 'raider_roadblock' ? 120 : enc.kind === 'boar_herd' ? 90 : 70;
      this.score += bonus;
      this.audio.play('damage');
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
      this.speakHaruka(`うわああっ、強行突破成功！（耐久 -${dmg} / +${bonus}pt）`, { mood: 'surprised' });
      return;
    }

    const fuelCost = enc.kind === 'raider_roadblock' ? 10 : enc.kind === 'boar_herd' ? 8 : 0;
    this.vehicle.fuel = Math.max(2, this.vehicle.fuel - fuelCost);
    this.score += 40;
    this.audio.play('loot', 0.9);
    this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
    this.speakHaruka(
      fuelCost > 0 ? `脇道へ迂回して安全に回避！（燃料 -${fuelCost}%）` : '無理せず安全に通り抜けたよ！',
      { mood: 'happy' }
    );
  }

  canDismountNow() {
    const allowed = this.phase === 'driving' || (this.phase === 'tutorial' && this.tutorial.step >= 2);
    return allowed && Math.abs(this.vehicle.speed) < 0.7 && this.vehicle.handbrake;
  }

  isNearScavengeStop() {
    if (!this.stage?.scavengeZone) return false;
    return Math.hypot(this.vehicle.x - this.stage.scavengeZone.x, this.vehicle.z - this.stage.scavengeZone.z) <= this.stage.scavengeZone.radius;
  }

  isPlayerNearTruck() {
    return Math.hypot(this.combat.x - this.vehicle.x, this.combat.z - this.vehicle.z) <= 5.0;
  }

  dismountOrBoard() {
    if (this.phase === 'driving' || this.phase === 'tutorial') {
      if (Math.abs(this.vehicle.speed) >= 0.7) {
        this.speakHaruka('降りる前にブレーキ [S] で完全に停車してね！', { mood: 'worried', category: 'dm_move', cooldownSec: 3 });
        return;
      }
      if (!this.vehicle.handbrake) {
        this.speakHaruka('サイドブレーキ [B] を引いてから降りよう！車が転がっちゃうよ！', { mood: 'surprised', category: 'dm_hb', cooldownSec: 3 });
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
      this.weaponView.group.visible = true;
      this.audio.play('ui');
      this.speakHaruka('外に出たよ！物資を探したり、敵が出たら左クリックかSpaceで迎撃しよう！', {
        sub: 'WASD移動 / ドラッグ視点 / クリック射撃 / [F] 乗車',
        mood: 'normal',
      });
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
    } else if (this.phase === 'onfoot') {
      if (!this.isPlayerNearTruck()) {
        this.speakHaruka('軽トラの近くに戻ってから乗車 [F] してね！', { mood: 'worried', category: 'bd_far', cooldownSec: 3 });
        return;
      }
      this.phase = this.prevDrivePhase;
      this.adsActive = false;
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      this.weaponView.group.visible = false;
      this.audio.play('ui');
      this.speakHaruka('おかえり！サイドブレーキ [B] を解除して出発しよう！', { mood: 'happy' });
      this.ui.updateScreenVisibility(this.screen, this.phase, false, false);
    }
  }

  toggleInventory(force) {
    this.inventoryOpen = force ?? !this.inventoryOpen;
    this.audio.play('ui');
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.syncCargo3D();
    if (this.inventoryOpen) this.ui.renderInventory(this.inventory, this.vehicle, this.combat);
    this.ui.updateScreenVisibility(this.screen, this.phase, this.inventoryOpen);
  }

  useInventoryItem(itemId) {
    const item = this.inventory.items.find((i) => i.id === itemId);
    if (!item) return;
    if (item.kind === 'fuel') {
      this.vehicle.fuel = Math.min(100, this.vehicle.fuel + 38);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      this.speakHaruka('給油完了！まだまだ走れるよ！', { mood: 'happy' });
    } else if (item.kind === 'ammo') {
      this.combat.reserveAmmo += 18;
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
    } else if (item.kind === 'repair') {
      this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 40);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
      this.speakHaruka('応急修理完了！軽トラの調子が戻ったね！', { mood: 'happy' });
    } else if (item.kind === 'medkit') {
      this.combat.hp = Math.min(this.combat.maxHp, this.combat.hp + 45);
      this.inventory.removeItem(itemId);
      this.audio.play('loot');
    }
    this.syncCargo3D();
  }

  upgradeTruck(type) {
    if (!this.inventory.applyUpgrade(type)) return;
    this.audio.play('cheer');
    if (type === 'armor') {
      this.vehicle.maxHull = 100 + this.inventory.upgrades.armor * 25;
      this.vehicle.hull = Math.min(this.vehicle.maxHull, this.vehicle.hull + 25);
      this.speakHaruka('装甲板を溶接したよ！防御力アップだね！', { mood: 'happy' });
    } else if (type === 'engine') {
      this.speakHaruka('660ccエンジンをチューン！トルクがモリモリ上がったよ！', { mood: 'happy' });
    } else if (type === 'snorkel') {
      if (this.truckRig?.snorkelAssembly) this.truckRig.snorkelAssembly.visible = true;
      this.speakHaruka('シュノーケル装着完了！見た目もタフになったね！これで深い冠水エリアも水没せずに突破できるよ！', { mood: 'happy' });
    } else {
      this.speakHaruka('荷台ラックを拡張したよ！もっとたくさん積めるね！', { mood: 'happy' });
    }
    this.score += 150;
    this.syncCargo3D();
  }

  startReload() {
    if (this.combat.reloading > 0 || this.combat.ammo >= this.combat.magSize || this.combat.reserveAmmo <= 0) return;
    this.combat.reloading = 1.05;
    this.audio.play('shift', 1.25);
  }

  fireWeapon() {
    if (this.phase !== 'onfoot' || this.inventoryOpen) return;
    if (this.combat.fireCooldown > 0 || this.combat.reloading > 0) return;
    if (this.combat.ammo <= 0) {
      this.startReload();
      return;
    }
    this.combat.ammo--;
    this.combat.fireCooldown = 0.22;
    this.combat.weaponRecoil = 1.0;
    this.audio.play('gunshot');
    this.weaponView.muzzleFlash.material.opacity = 0.95;

    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const baseDmg = this.inventory.hasRifleMod() ? 38 : 26;
    let impactPoint = this.camera.position.clone().addScaledVector(this.raycaster.ray.direction, 36);
    if (this.stage) {
      let best = null;
      let bestDist = 48;
      let isHeadshot = false;
      const ray = this.raycaster.ray;
      for (const e of this.stage.enemies) {
        if (!e.alive) continue;
        const center = new THREE.Vector3(e.mesh.position.x, e.mesh.position.y + 0.95, e.mesh.position.z);
        const head = new THREE.Vector3(e.mesh.position.x, e.mesh.position.y + 1.45, e.mesh.position.z);
        const distToHead = ray.distanceToPoint(head);
        const distToBody = ray.distanceToPoint(center);
        const distFromCam = center.distanceTo(this.camera.position);
        const hitRad = e.kind === 'boar' ? 0.98 : 0.88;
        if ((distToHead < 0.42 || distToBody < hitRad) && distFromCam < bestDist) {
          const toTarget = center.clone().sub(this.camera.position).normalize();
          if (toTarget.dot(ray.direction) > 0.8) {
            bestDist = distFromCam;
            best = e;
            isHeadshot = distToHead < 0.42;
            impactPoint = isHeadshot ? head : center;
          }
        }
      }
      if (best) {
        const dmg = isHeadshot ? Math.round(baseDmg * 1.55) : baseDmg;
        best.hp -= dmg;
        best.hitFlash = isHeadshot ? 0.34 : 0.2;
        this.combat.hitMarker = isHeadshot ? 0.26 : 0.16;
        this.audio.play('hit', isHeadshot ? 1.35 : 1.0);
        this.smoke.spawn(impactPoint.x, impactPoint.y, impactPoint.z, isHeadshot ? '#facc15' : '#f87171', 0.45, 0.3, 0.6);
        if (best.hp <= 0) {
          best.alive = false;
          best.mesh.visible = false;
          this.score += isHeadshot ? 170 : 120;
          this.inventory.addItemAutoFit(best.kind === 'sentry' ? 'engine_part' : 'ammo');
          this.syncCargo3D();
          this.audio.play('loot');
          if (isHeadshot) {
            this.speakHaruka('ナイス・ヘッドショット！！一撃で仕留めたね！', {
              mood: 'happy',
              category: 'crit_kill',
              cooldownSec: 8,
            });
          } else if (this.stage.enemies.filter((x) => x.alive).length === 0) {
            this.speakHaruka('周囲の敵を片付けたよ！物資を回収して軽トラに戻ろう！', { mood: 'happy' });
          }
        }
      }
    }

    // Draw visible 3D bullet tracer beam
    const muzzleWorld = new THREE.Vector3(0.18, -0.14, -0.6).applyMatrix4(this.camera.matrixWorld);
    this.tracerLine.geometry.setFromPoints([muzzleWorld, impactPoint]);
    this.tracerLine.material.opacity = 0.92;
    this.tracerTimer = 0.08;

    if (this.combat.ammo === 0 && this.combat.reserveAmmo > 0) this.startReload();
  }

  triggerEnd(victory) {
    this.screen = victory ? 'victory' : 'gameover';
    this.highScore = Math.max(this.highScore, this.score);
    saveJson(HIGH_SCORE_KEY, this.highScore);
    removeKey(SAVE_KEY);
    this.audio.play(victory ? 'cheer' : 'damage');
    this.ui.showEndScreen(victory, this.score, this.day, {
      odometer: this.vehicle.odometer,
      stalls: this.tutorial.stalls,
      bond: this.bond,
      bondLabel: getBondRankLabel(this.bond),
    });
    this.ui.updateScreenVisibility(this.screen, this.phase, false);
  }

  pollGamepad(mode = 'driving') {
    const pads = navigator.getGamepads?.();
    const gp = pads ? pads.find((p) => p && p.connected) : null;
    this.ui.setGamepadConnected(Boolean(gp));
    if (!gp) {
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

    if (mode === 'onfoot') {
      if (justPressed(0)) this.dismountOrBoard(); // A = Board truck
      if (justPressed(2)) this.startReload();     // X = Reload
      if (justPressed(14)) this.toggleInventory();// D-pad Left = Inventory
      if (rt > 0.45) this.fireWeapon();           // RT = Fire
      this.adsActive = lt > 0.35 || this.adsActive;
      if (lt <= 0.1 && !this.pointerDragging) this.adsActive = false;
      return { steer: 0, gas: null, brake: null, clutch: null, moveX: lx, moveY: -ly, lookX: rx, lookY: ry };
    }

    // Driving mode full gamepad map:
    // L-Stick = Steer | RT = Gas | LT = Brake | LB = Full Clutch | R-Stick Down = Analog Half-Clutch (0..100%)
    // RB = Shift Up | X = Shift Down | Y / Start = Ignition | B = Handbrake | A = Dismount
    // D-Pad: Up = 4WD | Down = Headlights | Left = Inventory | Right = Radio | Select = Camera
    if (justPressed(5)) this.shiftSequential(1);       // RB
    if (justPressed(2)) this.shiftSequential(-1);      // X
    if (justPressed(3) || justPressed(9)) this.toggleIgnition(); // Y / Start
    if (justPressed(1)) this.toggleHandbrake();        // B
    if (justPressed(0) && this.dismountLockTimer <= 0) this.dismountOrBoard(); // A
    if (justPressed(8)) this.toggleCamera();           // Select / Back
    if (justPressed(12)) this.toggle4WD();             // D-pad Up
    if (justPressed(13)) this.toggleHeadlights();      // D-pad Down
    if (justPressed(14)) this.toggleInventory();       // D-pad Left
    if (justPressed(15)) this.cycleRadio();            // D-pad Right

    const lbClutch = gp.buttons[4]?.pressed ? 1.0 : 0;
    const analogStickClutch = ry > 0.08 ? Math.min(1, ry) : 0;
    const clutchVal = Math.max(lbClutch, analogStickClutch);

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

  stepSimulation(dt) {
    this.simTime += dt;
    this.ui.tickToast(dt);
    if (this.harukaTalkTimer > 0) this.harukaTalkTimer = Math.max(0, this.harukaTalkTimer - dt);
    for (const [k, rem] of this.harukaCooldowns.entries()) {
      if (rem - dt <= 0) this.harukaCooldowns.delete(k);
      else this.harukaCooldowns.set(k, rem - dt);
    }
    if (this.rollbackWarnCooldown > 0) this.rollbackWarnCooldown = Math.max(0, this.rollbackWarnCooldown - dt);
    if (this.dismountLockTimer > 0) this.dismountLockTimer = Math.max(0, this.dismountLockTimer - dt);
    this.smoke.update(dt);

    if (this.screen === 'title') {
      const ang = Math.sin(this.simTime * 0.35) * 0.42;
      this.camera.position.set(2.5 + Math.sin(ang) * 0.95, 1.75, -3.5 + Math.cos(ang) * 0.55);
      this.camera.lookAt(0, 1.05, -0.5);
      this.animateHaruka(dt);
      return;
    }

    if (
      this.screen !== 'playing' ||
      this.inventoryOpen ||
      this.phase === 'route_select' ||
      this.activeEncounter ||
      this.storyActive ||
      this.merchantActive
    ) {
      this.audio.updateEngine(false, 0, 0, false, 0);
      this.animateHaruka(dt);
      this.updateCargoCamera(dt);
      return;
    }
    this.updateCargoCamera(dt);

    if (this.phase === 'tutorial' || this.phase === 'driving') {
      this.stepDriving(dt);
      this.audio.updateRadio(dt, true);
    } else if (this.phase === 'onfoot') {
      this.stepOnFoot(dt);
    }

    if (this.phase === 'driving') {
      lerpWeatherAtmosphere(this.weather, dt, this.scene, this.skyUniforms, this.sunLight, this.hemiLight, this.rainPoints);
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
    const xrIn = this.xr.pollXrControllers({
      onIgnition: () => this.toggleIgnition(),
      onHandbrake: () => this.toggleHandbrake(),
      onShiftUp: () => this.shiftSequential(1),
      onShiftDown: () => this.shiftSequential(-1),
    });
    const gp = {
      steer: xrIn.steer !== 0 ? xrIn.steer : gpRaw.steer,
      gas: xrIn.gas ?? gpRaw.gas,
      brake: xrIn.brake ?? gpRaw.brake,
      clutch: xrIn.clutch ?? gpRaw.clutch,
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
      // Hold right at half-clutch bite sweet spot (50%)!
      clutchPedal += (0.50 - clutchPedal) * Math.min(1, dt * 7.5);
    } else if (this.keys.has('Space')) {
      clutchPedal = Math.min(1, clutchPedal + 9.5 * dt);
    } else {
      // Releasing Space: naturally slows inside the bite zone (0.22..0.75) so keyboard players can feel half-clutch!
      const inBite = clutchPedal >= 0.22 && clutchPedal <= 0.75;
      const rate = fine ? 0.34 : inBite ? 0.58 : 1.65;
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
    const targetSteer = Math.max(-1, Math.min(1, steerL - steerR + gp.steer + touchSteer));
    const steer = v.steer + (targetSteer - v.steer) * Math.min(1, dt * 11.5);

    // 2. Sample terrain elevation, slope, surface & flooded water depth
    const elev = this.stage ? this.stage.getElevation(v.x, v.z) : { y: 0, slopeForward: 0 };
    const slopeAlongHeading = elev.slopeForward * Math.cos(v.heading);
    const surface = this.stage?.getSurface ? this.stage.getSurface(v.x, v.z) : 'asphalt';
    const waterDepth = this.stage?.getWaterDepth ? this.stage.getWaterDepth(v.x, v.z) : 0;
    const hasSnorkel = (this.inventory.upgrades.snorkel || 0) > 0;
    const esc = getDayEscalation(this.day, this.difficulty);

    // 3. Step our verified 240Hz real MT drivetrain physics!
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
      },
      dt
    );

    if (ev.hydrolockedNow) {
      this.audio.play('damage');
      this.combat.damageFlash = 0.55;
      this.speakHaruka(
        'うわっ、深い水で吸気口が水没（ウォーターハンマー）！耐久 -14！青いポール側の浅瀬へ避けてから [F] で再始動して！',
        { mood: 'surprised', category: 'hydrolock', cooldownSec: 4 }
      );
    }

    if (ev.mudRockProgress) {
      this.audio.play('shift', 0.88);
      this.speakHaruka('ナイス前後揺すり！轍（わだち）が踏み固まってタイヤが浮いてきたよ、そのまま4WD＋1速でじわっと抜けて！', {
        mood: 'happy',
        category: 'mud_rock',
        cooldownSec: 5,
      });
    }

    // Surface dust / mud / puddle / flooded wading splash particles & Haruka coaching
    if (waterDepth >= 0.22) {
      if (Math.abs(v.speed) > 1.0 && Math.random() < dt * 28) {
        const rearX = v.x + Math.sin(v.heading) * 0.9;
        const rearZ = v.z + Math.cos(v.heading) * 0.9;
        this.smoke.spawn(rearX, v.y + 0.28, rearZ, '#7dd3fc', 1.7, 0.65, 1.8);
      }
      if (!hasSnorkel && waterDepth >= 0.35) {
        this.speakHaruka(
          '冠水エリアだよ！赤いポール側は深くてエンジン水没しちゃう！青いポール側の浅瀬を低速＋4WDで渡ろう！（荷台でシュノーケル改造も有効！）',
          { mood: 'worried', category: 'flood_tip', cooldownSec: 26 }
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
          'うわっ、泥に深くハマった！アクセル全開だと空転して沈むよ！[G]で4WD ON＋1速で優しく踏むか、Rと1速を交互に切り替えて前後に揺すって脱出しよう！',
          { mood: 'surprised', category: 'mud_stuck', cooldownSec: 16 }
        );
      } else if (!v.fourWheelDrive) {
        this.speakHaruka('深いぬかるみ（泥濘）だ！[G]で4WDを入れて、1〜2速で空転させないよう丁寧に抜けよう！', {
          mood: 'focused',
          category: 'mud_tip',
          cooldownSec: 24,
        });
      }
    } else if (Math.abs(v.speed) > 2.2) {
      const rearX = v.x + Math.sin(v.heading) * 1.15;
      const rearZ = v.z + Math.cos(v.heading) * 1.15;
      if (surface === 'dirt' && Math.random() < dt * 16) {
        this.smoke.spawn(rearX, v.y + 0.16, rearZ, '#a88966', 1.1, 0.75, 0.65);
        if (!v.fourWheelDrive) {
          this.speakHaruka('未舗装のダート区間だよ！滑りやすいから [G] で4WDに切り替えると安定するよ！', {
            mood: 'focused',
            category: 'dirt_tip',
            cooldownSec: 26,
          });
        }
      } else if (surface === 'puddle' && Math.random() < dt * 24) {
        this.smoke.spawn(rearX, v.y + 0.22, rearZ, '#bae6fd', 1.35, 0.55, 1.35);
        this.speakHaruka('わっ、水たまり！ハンドル取られないように気をつけて！', {
          mood: 'surprised',
          category: 'puddle_tip',
          cooldownSec: 18,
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
      if (v.clutchTemp > 0.72) {
        this.speakHaruka('あっ、クラッチが焦げ臭いよ！半クラッチを長く引きずりすぎないよう早めに繋ごう！', {
          mood: 'worried',
          category: 'clutch_hot',
          cooldownSec: 12,
        });
      }
    }

    if (ev.stalledNow) {
      this.tutorial.stalls++;
      this.audio.play('stall');
      const tailX = v.x + Math.sin(v.heading) * 1.65;
      const tailZ = v.z + Math.cos(v.heading) * 1.65;
      this.smoke.spawn(tailX, v.y + 0.38, tailZ, '#334155', 1.4, 1.1, 1.1);
      if (this.phase === 'tutorial' && this.tutorial.step === 6) {
        this.speakHaruka(
          'エンスト！坂道ではサイドB [B] を引いたまま2300RPM前後＋半クラッチ [C] でリアが沈むのを感じてから、サイドBを解除してね！[F]で再始動！',
          { mood: 'worried', voice: 'vo_stall', category: 'stall', cooldownSec: 2.5 }
        );
      } else if (v.handbrake) {
        this.speakHaruka('サイドブレーキ [B] が引かれたままクラッチを繋ぎすぎたよ！[F]で再始動してね！', {
          mood: 'surprised',
          voice: 'vo_stall',
          category: 'stall',
          cooldownSec: 2.5,
        });
      } else {
        this.speakHaruka(
          'エンストしちゃった！止まる時はクラッチ [Space] を踏むか、発進時は半クラッチでゆっくり繋いでみてね。[F]で再始動！',
          { mood: 'worried', voice: 'vo_stall', category: 'stall', cooldownSec: 2.5 }
        );
      }
    }

    if (ev.handbrakeBiteDetected && this.phase === 'tutorial' && this.tutorial.step === 6 && !this.tutorial.hillBitePraised) {
      this.tutorial.hillBitePraised = true;
      this.speakHaruka('それそれ！車体がグッと沈んで回転が少し落ちた今がミートポイント！このままサイドブレーキ [B] を解除して登ろう！', {
        mood: 'happy',
        category: 'hill_bite',
        cooldownSec: 6,
      });
    }

    if (ev.revMatchEvent === 'perfect') {
      this.score += 35;
      v.clutchTemp = Math.max(0, v.clutchTemp - 0.12);
      this.speakHaruka('うわぁ、完璧な回転合わせ（ブリッピング）！！プロ顔負けのシフトダウンだね！', {
        mood: 'happy',
        category: 'revmatch',
        cooldownSec: 12,
      });
    } else if (ev.revMatchEvent === 'overrev') {
      v.hull = Math.max(1, v.hull - ev.overRevDamage);
      this.audio.play('damage', 1.15);
      this.speakHaruka('きゃっ、オーバーレブ！高速で低いギアに入れすぎたよ、エンジンに負担がかかった！', {
        mood: 'surprised',
        category: 'overrev',
        cooldownSec: 5,
      });
    }

    if (ev.fuelDepletedNow) {
      this.audio.play('stall');
      this.speakHaruka('ガス欠だ！荷台 [I] からガソリン携行缶を使って給油しよう！', {
        mood: 'worried',
        category: 'fuel_empty',
        cooldownSec: 6,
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
        if (Math.hypot(v.x - obs.x, v.z - obs.z) < obs.radius + 0.82) {
          if (obs.isCone) {
            if (!obs.hit) {
              obs.hit = true;
              this.tutorial.coneHits++;
              this.audio.play('damage', 1.3);
              this.speakHaruka('あっ、パイロン接触！1速でゆっくり内輪差を意識してハンドルを切ろう！', {
                mood: 'surprised',
                category: 'cone_hit',
                cooldownSec: 3.5,
              });
            }
          } else {
            const armorReduce = 1 - this.inventory.upgrades.armor * 0.18;
            v.hull = Math.max(0, v.hull - 14 * armorReduce);
            v.speed *= -0.25;
            v.z += 1.2;
            this.combat.damageFlash = 0.45;
            this.audio.play('damage');
            this.speakHaruka('きゃっ、岩にぶつかった！車体にダメージが入ったよ！', {
              mood: 'surprised',
              category: 'rock_hit',
              cooldownSec: 3.0,
            });
            if (v.hull <= 0) {
              this.triggerEnd(false);
              return;
            }
          }
        }
      }
    }

    // 6. Road trip weather, encounters, toxic fog, goal
    if (this.phase === 'driving' && this.stage) {
      if (this.encounterTriggerZs.length > 0 && v.z <= this.encounterTriggerZs[0]) {
        this.encounterTriggerZs.shift();
        this.triggerEncounter();
        return;
      }
      const prog = Math.max(0, -v.z) / Math.max(1, this.stage.stageLength);
      if (this.weatherShiftStage === 0 && prog > 0.35) {
        this.weatherShiftStage = 1;
        this.weather = this.weather === 'clear' ? (this.day % 2 === 1 ? 'rain' : 'toxic_fog') : 'rain';
      } else if (this.weatherShiftStage === 1 && prog > 0.72) {
        this.weatherShiftStage = 2;
        this.weather = this.currentRoute?.weather === 'toxic_fog' ? 'toxic_fog' : 'clear';
      }
      if (this.weather === 'toxic_fog') {
        this.toxicTickTimer += dt;
        if (this.toxicTickTimer >= 2.2) {
          this.toxicTickTimer = 0;
          if (Math.abs(v.speed) < 5.5) {
            v.hull = Math.max(0, v.hull - 3 * (1 - this.inventory.upgrades.armor * 0.2));
            if (v.hull <= 0) {
              this.triggerEnd(false);
              return;
            }
          }
        }
      }
      if (v.fuel <= 0 && Math.abs(v.speed) < 0.2 && this.inventory.countAll('fuel') === 0) {
        this.triggerEnd(false);
        return;
      }
      if (v.z <= this.stage.goalZ) {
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
    if (this.tutorial.step === 2 && v.z <= -54) {
      this.tutorial.step = 3;
      this.score += 50;
      this.audio.play('loot');
      this.speakHaruka(
        this.transmissionMode === 'real_mt'
          ? '半クラ発進バッチリ！次はクラッチ [Space] を踏んで [2] キー（or Hゲート）で2速へシフトアップしてS字入口へ向かおう！'
          : '発進バッチリ！次は [E] で2速に上げてS字入口まで進もう！',
        { sub: '① 発進・変速 (4/8): 2速へシフトアップ → S字入口 CP2', mood: 'happy' }
      );
    } else if (this.tutorial.step === 3 && v.z <= -118) {
      this.tutorial.step = 4;
      this.score += 60;
      this.audio.play('loot');
      this.speakHaruka('ここから②S字クランク！1〜2速でゆっくり、パイロンに当てないように通り抜けよう！', {
        sub: '② S字クランク (5/8): パイロンを避けて出口 CP3 へ',
        mood: 'focused',
      });
    } else if (this.tutorial.step === 4 && v.z <= -244) {
      this.tutorial.step = 5;
      this.score += 100;
      this.audio.play('cheer');
      this.speakHaruka('S字クランク突破！次は名物の③坂道発進！坂の途中のオレンジ線で一旦停止してね（クラッチを踏むのを忘れずに！）', {
        sub: '③ 坂道発進 (6/8): 坂の途中（オレンジ線）で一時停止',
        mood: 'happy',
      });
    } else if (this.tutorial.step === 5 && v.z <= -268 && v.z >= -290 && Math.abs(v.speed) < 0.7) {
      this.tutorial.step = 6;
      this.tutorial.hillStopZ = v.z;
      this.tutorial.hillBitePraised = false;
      this.score += 80;
      this.audio.play('loot');
      this.speakHaruka(
        'ナイス坂道停車！①サイドB [B] を引く → ②1速＆2300RPM＋半クラッチ [C] で車体が沈む感触（半クラ圧）を作る → ③サイドB解除でずり落ちずに発進！',
        { sub: '③ 坂道発進 (7/8): サイドB＋半クラッチで頂上クリア！', mood: 'focused', voice: 'vo_hill' }
      );
    } else if (this.tutorial.step === 6) {
      if (v.z > this.tutorial.hillStopZ + 2.2 && this.rollbackWarnCooldown <= 0) {
        this.rollbackWarnCooldown = 3.2;
        this.speakHaruka('後ろにずり落ちてるよ！サイドB [B] を引いて、半クラ圧バーが伸びるまでクラッチを繋いでから解除してね！', {
          mood: 'worried',
          category: 'hill_rb',
          cooldownSec: 3.2,
        });
      }
      if (v.z <= -300) {
        this.tutorial.step = 7;
        this.score += 120;
        this.audio.play('cheer');
        this.speakHaruka('完璧な坂道発進！！下り坂は2速のままアクセルを離してエンジンブレーキを体感しつつ、卒業ゲート手前で停車しよう！', {
          sub: '④ 卒業検定 (8/8): エンブレで下り、ゲート白線で停車',
          mood: 'happy',
        });
      }
    } else if (this.tutorial.step === 7 && v.z <= -378 && Math.abs(v.speed) < 1.0) {
      this.tutorial.step = 8;
      this.tutorial.completed = true;
      this.score += 250;
      this.audio.play('cheer');
      this.speakHaruka('やったー！卒業検定・合格おめでとう！！ゲートが開いたよ、さあ廃墟の日本横断ロードトリップへ出発しよう！', {
        sub: 'ゲートを通過して旅へ出発！',
        mood: 'happy',
        voice: 'vo_grad',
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

  stepOnFoot(dt) {
    const c = this.combat;
    if (c.fireCooldown > 0) c.fireCooldown = Math.max(0, c.fireCooldown - dt);
    if (c.weaponRecoil > 0) c.weaponRecoil = Math.max(0, c.weaponRecoil - dt * 6);
    if (c.hitMarker > 0) c.hitMarker = Math.max(0, c.hitMarker - dt);
    if (c.damageFlash > 0) c.damageFlash = Math.max(0, c.damageFlash - dt);
    if (this.weaponView.muzzleFlash.material.opacity > 0) {
      this.weaponView.muzzleFlash.material.opacity = Math.max(0, this.weaponView.muzzleFlash.material.opacity - dt * 14);
    }
    if (this.tracerTimer > 0) {
      this.tracerTimer = Math.max(0, this.tracerTimer - dt);
      this.tracerLine.material.opacity = (this.tracerTimer / 0.08) * 0.92;
    }
    if (c.reloading > 0) {
      c.reloading -= dt;
      if (c.reloading <= 0) {
        c.reloading = 0;
        const take = Math.min(c.magSize - c.ammo, c.reserveAmmo);
        c.ammo += take;
        c.reserveAmmo -= take;
      }
    }
    const gp = this.pollGamepad('onfoot');
    if (this.keys.has('ArrowLeft')) c.yaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) c.yaw -= 2.2 * dt;
    if (gp.lookX !== 0) c.yaw -= gp.lookX * 2.4 * dt;
    if (gp.lookY !== 0) c.pitch = Math.max(-0.65, Math.min(0.65, c.pitch - gp.lookY * 1.9 * dt));

    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      gp.moveY +
      this.touchMove.y;
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0) + gp.moveX + this.touchMove.x;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.adsActive;
    const moveSpeed = this.adsActive ? 3.2 : sprinting ? 8.0 : 5.4;
    c.x += (-Math.sin(c.yaw) * fwd + Math.cos(c.yaw) * strafe) * moveSpeed * dt;
    c.z += (-Math.cos(c.yaw) * fwd - Math.sin(c.yaw) * strafe) * moveSpeed * dt;

    // Smooth ADS FOV zoom (70 -> 48 deg)
    const targetFov = this.adsActive ? 48 : 70;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }

    const elev = this.stage ? this.stage.getElevation(c.x, c.z) : { y: 0 };
    c.y = elev.y + 1.55;
    if (this.xr?.active) {
      this.xr.syncRigToSeat(this.truckRig.root, { x: c.x, y: c.y, z: c.z, yaw: c.yaw });
    } else {
      this.camera.position.set(c.x, c.y, c.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(c.pitch, c.yaw, 0);
    }

    const bob = Math.abs(fwd) + Math.abs(strafe) > 0 ? Math.sin(this.simTime * (sprinting ? 14 : 10)) * 0.014 : 0;
    const adsX = this.adsActive ? 0.06 : 0.24;
    const adsY = this.adsActive ? -0.16 : -0.22;
    this.weaponView.group.position.set(adsX, adsY + bob + c.weaponRecoil * 0.03, -0.42 + c.weaponRecoil * 0.06);
    this.weaponView.group.rotation.x = c.weaponRecoil * 0.12;

    if (this.stage) {
      const armorReduce = 1 - this.inventory.upgrades.armor * 0.16;
      const esc = getDayEscalation(this.day, this.difficulty);
      for (const e of this.stage.enemies) {
        if (!e.alive) continue;
        const dx = c.x - e.mesh.position.x;
        const dz = c.z - e.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        e.mesh.rotation.y = Math.atan2(dx, dz);
        if (e.hitFlash > 0) {
          e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.mesh.scale.setScalar(1 + e.hitFlash * 0.35);
        } else e.mesh.scale.setScalar(1);

        if (e.kind === 'boar' && dist > 1.8 && dist < 28) {
          e.mesh.position.x += (dx / dist) * e.speed * dt;
          e.mesh.position.z += (dz / dist) * e.speed * dt;
        } else if (e.kind === 'raider' && dist > 6.5 && dist < 28) {
          e.mesh.position.x += (dx / dist) * e.speed * dt;
          e.mesh.position.z += (dz / dist) * e.speed * dt;
        }
        e.attackCooldown -= dt;
        if (dist <= (e.kind === 'boar' ? 2.4 : 18) && e.attackCooldown <= 0) {
          e.attackCooldown = e.kind === 'boar' ? 1.3 : 1.6;
          c.hp = Math.max(0, c.hp - (e.kind === 'sentry' ? 12 : 9) * armorReduce * esc.enemyDmgMult);
          c.damageFlash = 0.5;
          this.audio.play('damage');
          if (c.hp <= 0) {
            this.triggerEnd(false);
            return;
          }
        }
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
          this.speakHaruka(`物資を回収！（${names.join('・')}＋鉄クズ15）荷台 [I] や行商人で活用しよう！`, { mood: 'happy' });
        }
      }
    }
    this.audio.updateEngine(this.vehicle.engineOn, 900, 0, false, this.weather === 'rain' ? 0.7 : 0);
  }

  getCurrentWaypointTarget() {
    if (!this.stage) return null;
    if (this.phase === 'onfoot') {
      let best = null;
      for (const cr of this.stage.crates) {
        if (cr.collected) continue;
        const d = Math.hypot(cr.x - this.combat.x, cr.z - this.combat.z);
        if (d < 34 && (!best || d < best.d)) best = { x: cr.x, z: cr.z, d };
      }
      return best ? { x: best.x, z: best.z, label: '未回収の物資' } : { x: this.vehicle.x, z: this.vehicle.z, label: '軽トラへ戻る [F]' };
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
      const sz = this.stage.scavengeZone;
      const hasLoot = this.stage.crates.some((c) => !c.collected && sz && Math.hypot(c.x - sz.x, c.z - sz.z) < 22);
      if (sz && hasLoot && this.vehicle.z > sz.z - 10) return { x: sz.x, z: sz.z, label: '廃墟コンビニ（探索）' };
      return { x: 0, z: this.stage.goalZ, label: '目的地（鳥居ゲート）' };
    }
    return null;
  }

  updateNavigationGuide() {
    const target = this.getCurrentWaypointTarget();
    if (!this.stage || !target) {
      this.ui.updateNavGuide(false, '', 0, 0);
      return;
    }
    const beacon = this.stage.waypointBeacon;
    const tElev = this.stage.getElevation(target.x, target.z);
    beacon.visible = this.phase !== 'onfoot' || target.label !== '軽トラへ戻る [F]';
    beacon.position.set(target.x, tElev.y, target.z);
    const diamond = beacon.getObjectByName('BeaconDiamond');
    if (diamond) {
      diamond.position.y = 5.4 + Math.sin(this.simTime * 3.2) * 0.45;
      diamond.rotation.y = this.simTime * 1.8;
    }

    const px = this.phase === 'onfoot' ? this.combat.x : this.vehicle.x;
    const pz = this.phase === 'onfoot' ? this.combat.z : this.vehicle.z;
    const heading = this.phase === 'onfoot' ? this.combat.yaw : this.vehicle.heading;
    const dx = target.x - px;
    const dz = target.z - pz;
    const fwdDot = dx * -Math.sin(heading) + dz * -Math.cos(heading);
    const rightDot = dx * Math.cos(heading) + dz * -Math.sin(heading);
    this.ui.updateNavGuide(true, target.label, Math.hypot(dx, dz), Math.atan2(rightDot, fwdDot));
  }

  toggle4WD() {
    this.vehicle.fourWheelDrive = !this.vehicle.fourWheelDrive;
    this.ui.set4wdUi(this.vehicle.fourWheelDrive);
    this.audio.play('shift', this.vehicle.fourWheelDrive ? 0.78 : 1.05);
    this.speakHaruka(
      this.vehicle.fourWheelDrive
        ? '4WD（四輪駆動）ON！雨やダート、急な坂道でもグイグイ登れるよ！（燃費は少し増えるから舗装路では2WDに戻してね）'
        : '2WD（後輪駆動）に戻したよ！舗装路はこっちの方が軽快で燃費もいいんだよね！',
      { mood: 'happy', category: '4wd_toggle', cooldownSec: 3 }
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
        this.truckRig.lensMat.color.set(this.headlightsOn ? '#fff9db' : '#78716c');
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
    const jolt = v.shakeTimer > 0 ? Math.sin(this.simTime * 68) * 0.025 * Math.min(1, v.shakeTimer * 4) : 0;
    const mudDrop = (v.mudSink || 0) * 0.24;

    r.root.position.set(v.x + jolt + lugVib, v.y + idleVib - mudDrop, v.z);
    r.root.rotation.order = 'YXZ';
    r.root.rotation.set(v.pitch, v.heading, v.roll);

    if (r.steeringWheel) r.steeringWheel.rotation.z = v.steer * 2.4;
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
      const ang = this.weather === 'rain' ? -0.78 + Math.sin(v.wiperPhase) * 0.58 : -1.34;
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
      const localChase = new THREE.Vector3(0, 2.55, 5.2);
      const worldChase = localChase.applyMatrix4(this.truckRig.root.matrixWorld);
      this.camera.position.lerp(worldChase, 0.22);
      const lookTarget = new THREE.Vector3(0, 1.15, -3.5).applyMatrix4(this.truckRig.root.matrixWorld);
      this.camera.lookAt(lookTarget);
      return;
    }
    const localEye = new THREE.Vector3(0.32, 1.44, -0.40);
    const worldEye = localEye.applyMatrix4(this.truckRig.root.matrixWorld);
    this.camera.position.copy(worldEye);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(-0.07 + this.vehicle.pitch, this.vehicle.heading + this.vehicle.steer * 0.07 + 0.06, this.vehicle.roll * 0.6);
  }

  animateHaruka(dt) {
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
    const enemiesRemaining = this.stage ? this.stage.enemies.filter((e) => e.alive).length : 0;
    const cratesRemaining = this.stage ? this.stage.crates.filter((c) => !c.collected).length : 0;
    const clutchReady =
      this.transmissionMode === 'assist_seq' ||
      this.vehicle.clutch >= DRIVETRAIN_CONSTANTS.clutchShiftMinPedal ||
      this.keys.has('Space');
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
      clutchReady,
      hasSnorkel: (this.inventory.upgrades.snorkel || 0) > 0,
      tutorialStep: this.tutorial.step,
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
          vehicle: { ...self.vehicle },
        };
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

import { ITEM_CATALOG, getRotatedCells } from '../game/inventorySystem.js';
import { FAULT_CATALOG, formatFaultLabel } from '../game/truckFaults.js';
import {
  AMMO_ORDER,
  AMMO_TYPES,
  WEAPON_RARITY,
  WEAPON_SPECS,
  getWeaponRarityMeta,
} from '../world/weaponModels.js';

export const HARUKA_PORTRAIT_MAP = {
  normal: 'assets/ui/haruka_portrait.png',
  happy: 'assets/ui/haruka_happy.png',
  worried: 'assets/ui/haruka_worried.png',
  surprised: 'assets/ui/haruka_surprised.png',
  focused: 'assets/ui/haruka_focused.png',
};

const HARUKA_BADGE_MAP = {
  normal: '😊',
  happy: '✨',
  worried: '💦',
  surprised: '❗',
  focused: '🔥',
};

const H_GATE_POSITIONS = {
  1: { x: 18, y: 18 },
  2: { x: 18, y: 82 },
  3: { x: 50, y: 18 },
  4: { x: 50, y: 82 },
  5: { x: 82, y: 18 },
  0: { x: 50, y: 50 },
  [-1]: { x: 82, y: 82 },
};

export class GameUiOverlay {
  constructor(cb) {
    this.cb = cb;
    this.selectedItemId = null;
    this.previewRotation = 0;
    this.radioToastTimer = 0;

    this.titleEl = document.getElementById('title-overlay');
    this.startBtn = document.getElementById('btn-start');
    this.continueBtn = document.getElementById('btn-continue');
    this.startRoadtripBtn = document.getElementById('btn-start-roadtrip');
    this.titleModeRealBtn = document.getElementById('title-mode-real');
    this.titleModeAssistBtn = document.getElementById('title-mode-assist');

    this.hudTopEl = document.getElementById('hud-top');
    this.hudDayEl = document.getElementById('hud-day');
    this.hudDistEl = document.getElementById('hud-dist');
    this.hudWeatherEl = document.getElementById('hud-weather');
    this.hudScoreEl = document.getElementById('hud-score');
    this.modeToggleBtn = document.getElementById('btn-mode-toggle');
    this.wdToggleBtn = document.getElementById('btn-4wd-toggle');
    this.camToggleBtn = document.getElementById('btn-cam-toggle');
    this.lightToggleBtn = document.getElementById('btn-light-toggle');
    this.radioBtnEl = document.getElementById('btn-radio');
    this.radioToastEl = document.getElementById('radio-toast');
    this.revMatchBannerEl = document.getElementById('revmatch-banner');
    this.muteBtn = document.getElementById('btn-mute');

    this.driveHudEl = document.getElementById('drive-hud');
    this.speedEl = document.getElementById('dash-speed');
    this.rpmValEl = document.getElementById('dash-rpm-val');
    this.tachArcEl = document.getElementById('tach-arc');
    this.tachNeedleEl = document.getElementById('tach-needle');
    this.gearEl = document.getElementById('dash-gear');
    this.gearBoxEl = document.getElementById('dash-gear-box');
    this.hGateEl = document.getElementById('h-gate');
    this.hKnobEl = document.getElementById('h-knob');
    this.hGearBtns = Array.from(document.querySelectorAll('.h-gear-btn'));

    this.fuelBarEl = document.getElementById('dash-fuel-fill');
    this.oilBarEl = document.getElementById('dash-oil-fill');
    this.hullBarEl = document.getElementById('dash-hull-fill');
    this.faultsEl = document.getElementById('dash-faults');
    this.biteBarEl = document.getElementById('dash-bite-fill');
    this.clutchBadgeEl = document.getElementById('dash-clutch');
    this.slopeBadgeEl = document.getElementById('dash-slope');
    this.surfaceBadgeEl = document.getElementById('dash-surface');
    this.engbBadgeEl = document.getElementById('dash-engb');
    this.clutchHotBadgeEl = document.getElementById('dash-clutch-hot');
    this.slipBadgeEl = document.getElementById('dash-slip');
    this.engineBadgeEl = document.getElementById('vbtn-ignite');
    this.handbrakeBtnEl = document.getElementById('vbtn-handbrake');
    this.shiftUpBtnEl = document.getElementById('vbtn-shift-up');
    this.shiftDownBtnEl = document.getElementById('vbtn-shift-down');

    this.clutchTrackEl = document.getElementById('pedal-clutch');
    this.clutchPedalFillEl = document.getElementById('pedal-clutch-fill');
    this.clutchPedalValEl = document.getElementById('pedal-clutch-val');
    this.brakePedalFillEl = document.getElementById('pedal-brake-fill');
    this.brakePedalValEl = document.getElementById('pedal-brake-val');
    this.gasPedalFillEl = document.getElementById('pedal-gas-fill');
    this.gasPedalValEl = document.getElementById('pedal-gas-val');

    this.actionPromptEl = document.getElementById('action-prompt');
    this.dialogueEl = document.getElementById('haruka-box');
    this.harukaPortraitEl = document.getElementById('haruka-portrait');
    this.harukaMoodBadgeEl = document.getElementById('haruka-mood-badge');
    this.dialogueTextEl = document.getElementById('haruka-text');
    this.dialogueSubEl = document.getElementById('haruka-sub');
    this.tutorialBtnsEl = document.getElementById('tutorial-btns');

    this.fpsHudEl = document.getElementById('fps-hud');
    this.hpBarEl = document.getElementById('fps-hp-fill');
    this.ammoEl = document.getElementById('fps-ammo');
    this.enemyCountEl = document.getElementById('fps-enemies');
    this.hitmarkerEl = document.getElementById('fps-hitmarker');
    this.damageVignetteEl = document.getElementById('damage-vignette');
    this.toxicVignetteEl = document.getElementById('toxic-vignette');

    this.invModalEl = document.getElementById('inventory-modal');
    this.routeModalEl = document.getElementById('route-modal');
    this.encounterModalEl = document.getElementById('encounter-modal');
    this.endModalEl = document.getElementById('end-modal');
    this.endTitleEl = document.getElementById('end-title');
    this.endDescEl = document.getElementById('end-desc');

    this.bindEvents();
  }

  bindEvents() {
    this.startBtn.addEventListener('click', () => this.cb.onStartNew(false));
    this.continueBtn.addEventListener('click', () => this.cb.onContinue());
    this.startRoadtripBtn.addEventListener('click', () => this.cb.onStartNew(true));
    this.titleModeRealBtn.addEventListener('click', () => this.cb.onSetMode('real_mt'));
    this.titleModeAssistBtn.addEventListener('click', () => this.cb.onSetMode('assist_seq'));
    for (const btn of document.querySelectorAll('[data-diff]')) {
      btn.addEventListener('click', () => this.cb.onSetDifficulty(btn.dataset.diff));
    }
    document.getElementById('btn-title-vr')?.addEventListener('click', () => this.cb.onToggleVr());
    document.getElementById('btn-vr-toggle')?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.cb.onToggleVr();
    });
    this.modeToggleBtn.addEventListener('click', () => {
      this.modeToggleBtn.blur();
      this.cb.onToggleMode();
    });
    this.wdToggleBtn?.addEventListener('click', () => {
      this.wdToggleBtn.blur();
      this.cb.onToggle4WD();
    });
    this.camToggleBtn?.addEventListener('click', () => {
      this.camToggleBtn.blur();
      this.cb.onToggleCamera();
    });
    this.lightToggleBtn?.addEventListener('click', () => {
      this.lightToggleBtn.blur();
      this.cb.onToggleHeadlights();
    });

    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.blur();
      this.cb.onToggleMute();
    });
    this.radioBtnEl.addEventListener('click', () => {
      this.radioBtnEl.blur();
      this.cb.onCycleRadio();
    });
    document.getElementById('btn-skip-tut')?.addEventListener('click', () => this.cb.onSkipTutorial());
    document.getElementById('btn-retry-tut')?.addEventListener('click', () => this.cb.onRetryTutorial());
    document.getElementById('btn-open-inv')?.addEventListener('click', () => this.cb.onToggleInventory());
    document.getElementById('btn-close-inv')?.addEventListener('click', () => this.cb.onToggleInventory());
    document.getElementById('btn-map-open')?.addEventListener('click', () => this.cb.onToggleMap?.());
    document.getElementById('minimap-box')?.addEventListener('click', () => this.cb.onToggleMap?.());
    document.getElementById('btn-close-map')?.addEventListener('click', () => this.cb.onToggleMap?.(false));
    document.getElementById('vbtn-drop-item')?.addEventListener('click', () => this.cb.onDropCarriedItem?.());
    document.getElementById('btn-dismount')?.addEventListener('click', () => this.cb.onDismountOrBoard());
    document.getElementById('btn-fps-board')?.addEventListener('click', () => this.cb.onDismountOrBoard());
    document.getElementById('btn-fps-inv')?.addEventListener('click', () => this.cb.onToggleInventory());
    document.getElementById('btn-route-merchant')?.addEventListener('click', () => this.cb.onOpenMerchant());
    document.getElementById('btn-route-inv')?.addEventListener('click', () => this.cb.onToggleInventory(true));
    document.getElementById('btn-close-merchant')?.addEventListener('click', () => this.cb.onCloseMerchant());
    document.getElementById('btn-merchant-to-inv')?.addEventListener('click', () => {
      this.cb.onCloseMerchant();
      this.cb.onToggleInventory(true);
    });
    document.getElementById('btn-tips-open')?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.cb.onToggleTips?.();
    });
    document.getElementById('btn-close-tips')?.addEventListener('click', () => this.cb.onToggleTips?.(false));
    document.getElementById('tips-toast')?.addEventListener('click', () => this.cb.onToggleTips?.(true));
    document.getElementById('btn-title-ctrl')?.addEventListener('click', () => this.cb.onToggleCtrlSettings?.(true));
    document.getElementById('btn-ctrl-open')?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.cb.onToggleCtrlSettings?.();
    });
    document.getElementById('btn-close-ctrl')?.addEventListener('click', () => this.cb.onToggleCtrlSettings?.(false));
    for (const btn of document.querySelectorAll('[data-ctrl-clutch]')) {
      btn.addEventListener('click', () => this.cb.onSetMode?.(btn.dataset.ctrlClutch));
    }
    for (const btn of document.querySelectorAll('[data-vr-shift]')) {
      btn.addEventListener('click', () => this.cb.onSetVrPref?.('shiftStyle', btn.dataset.vrShift));
    }
    for (const btn of document.querySelectorAll('[data-vr-steer]')) {
      btn.addEventListener('click', () => this.cb.onSetVrPref?.('steerStyle', btn.dataset.vrSteer));
    }
    for (const btn of document.querySelectorAll('[data-vr-reload]')) {
      btn.addEventListener('click', () => this.cb.onSetVrPref?.('reloadStyle', btn.dataset.vrReload));
    }
    document.getElementById('btn-restart')?.addEventListener('click', () => this.cb.onRestart());
    // DEV-ONLY: Remove before commercial release
    document.getElementById('btn-dev-log')?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.toggleDevLog();
    });
    document.getElementById('btn-end-devlog')?.addEventListener('click', () => this.toggleDevLog(true));
    document.getElementById('btn-dev-log-close')?.addEventListener('click', () => this.toggleDevLog(false));
    document.getElementById('btn-dev-log-clear')?.addEventListener('click', () => this.cb.onClearDevLog?.());
    document.getElementById('btn-dev-log-copy')?.addEventListener('click', () => this.cb.onCopyDevLog?.());
    for (const wbtn of document.querySelectorAll('[data-weapon]')) {
      wbtn.addEventListener('click', (e) => {
        e.currentTarget.blur();
        this.cb.onSelectWeapon?.(wbtn.dataset.weapon);
      });
    }

    const bindTap = (el, fn) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.blur?.();
        fn();
      });
    };

    bindTap(this.handbrakeBtnEl, () => this.cb.onToggleHandbrake());
    bindTap(this.engineBadgeEl, () => this.cb.onVirtualAction('ignite'));
    bindTap(this.shiftUpBtnEl, () => this.cb.onVirtualAction('shiftUp'));
    bindTap(this.shiftDownBtnEl, () => this.cb.onVirtualAction('shiftDown'));
    bindTap(this.actionPromptEl, () => (this.cb.onActionPrompt ? this.cb.onActionPrompt() : this.cb.onDismountOrBoard()));
    bindTap(document.getElementById('vbtn-fire'), () => this.cb.onVirtualAction('fire'));
    document.getElementById('vbtn-reload')?.addEventListener('click', () => this.cb.onVirtualAction('reload'));

    // Smooth Mobile Analog Steering Pad (drag left/right with left thumb, auto-centers on release)
    const steerPad = document.getElementById('touch-steer-pad');
    const steerKnob = document.getElementById('touch-steer-knob');
    if (steerPad) {
      let steerPointerId = null;
      const updateSteer = (e) => {
        const rect = steerPad.getBoundingClientRect();
        const normX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1 left .. +1 right
        const clamped = Math.max(-1, Math.min(1, normX));
        // Game steer convention: +1 = left, -1 = right
        this.cb.onAnalogSteer?.(-clamped);
        if (steerKnob) {
          steerKnob.style.left = `${50 + clamped * 38}%`;
          steerKnob.style.transform = `translate(-50%, -50%) rotate(${(clamped * 75).toFixed(0)}deg)`;
        }
      };
      steerPad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        steerPointerId = e.pointerId;
        steerPad.setPointerCapture?.(e.pointerId);
        updateSteer(e);
      });
      steerPad.addEventListener('pointermove', (e) => {
        if (steerPointerId !== e.pointerId) return;
        e.preventDefault();
        updateSteer(e);
      });
      const releaseSteer = (e) => {
        if (steerPointerId !== e.pointerId) return;
        steerPointerId = null;
        this.cb.onAnalogSteer?.(null);
        if (steerKnob) {
          steerKnob.style.left = '50%';
          steerKnob.style.transform = 'translate(-50%, -50%) rotate(0deg)';
        }
      };
      steerPad.addEventListener('pointerup', releaseSteer);
      steerPad.addEventListener('pointercancel', releaseSteer);
    }

    // Mobile FPS Left-Thumb Virtual Movement Joystick (WASD equivalent)
    const fpsPad = document.getElementById('fps-move-pad');
    const fpsKnob = document.getElementById('fps-move-knob');
    if (fpsPad) {
      let movePointerId = null;
      const updateMove = (e) => {
        const rect = fpsPad.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = rect.width * 0.36;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        const normX = dx / maxR; // +1 right, -1 left
        const normY = -dy / maxR; // +1 forward (up), -1 backward (down)
        this.cb.onTouchMove?.(normX, normY);
        if (fpsKnob) {
          fpsKnob.style.left = `${50 + (dx / rect.width) * 100}%`;
          fpsKnob.style.top = `${50 + (dy / rect.height) * 100}%`;
        }
      };
      fpsPad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        movePointerId = e.pointerId;
        fpsPad.setPointerCapture?.(e.pointerId);
        updateMove(e);
      });
      fpsPad.addEventListener('pointermove', (e) => {
        if (movePointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateMove(e);
      });
      const releaseMove = (e) => {
        if (movePointerId !== e.pointerId) return;
        e.stopPropagation();
        movePointerId = null;
        this.cb.onTouchMove?.(0, 0);
        if (fpsKnob) {
          fpsKnob.style.left = '50%';
          fpsKnob.style.top = '50%';
        }
      };
      fpsPad.addEventListener('pointerup', releaseMove);
      fpsPad.addEventListener('pointercancel', releaseMove);
    }

    // Steering hold buttons (desktop fallback)
    const bindHold = (id, ctrl) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (e) => {
        e.preventDefault();
        this.cb.onVirtualControl(ctrl, true);
      };
      const up = (e) => {
        e.preventDefault();
        this.cb.onVirtualControl(ctrl, false);
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    };
    bindHold('vbtn-left', 'left');
    bindHold('vbtn-right', 'right');

    // Draggable vertical analog pedals (Clutch, Brake, Gas + right-hand mobile Assist Brake/Gas)
    const bindAnalogPedal = (id, pedal) => {
      const el = document.getElementById(id);
      if (!el) return;
      let activeId = null;
      const update = (e) => {
        const rect = el.getBoundingClientRect();
        const raw = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
        this.cb.onAnalogPedal(pedal, Math.max(0, Math.min(1, raw)));
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeId = e.pointerId;
        el.setPointerCapture?.(e.pointerId);
        update(e);
      });
      el.addEventListener('pointermove', (e) => {
        if (activeId !== e.pointerId) return;
        e.preventDefault();
        update(e);
      });
      const release = (e) => {
        if (activeId !== e.pointerId) return;
        activeId = null;
        this.cb.onAnalogPedal(pedal, null);
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    };
    bindAnalogPedal('pedal-clutch', 'clutch');
    bindAnalogPedal('pedal-brake', 'brake');
    bindAnalogPedal('pedal-gas', 'gas');
    bindAnalogPedal('pedal-brake-r', 'brake');
    bindAnalogPedal('pedal-gas-r', 'gas');

    // Interactive H-Pattern Shifter (click OR drag into any gate slot!)
    for (const btn of this.hGearBtns) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const g = Number(btn.dataset.gear);
        this.cb.onSelectGear(g);
      });
    }

    let draggingGate = false;
    let lastDraggedGear = null;
    const pickGearFromPointer = (e) => {
      const rect = this.hGateEl.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      let bestGear = 0;
      let bestDist = Infinity;
      for (const [gStr, pos] of Object.entries(H_GATE_POSITIONS)) {
        const d = Math.hypot(px - pos.x, py - pos.y);
        if (d < bestDist) {
          bestDist = d;
          bestGear = Number(gStr);
        }
      }
      if (bestDist < 28 && bestGear !== lastDraggedGear) {
        lastDraggedGear = bestGear;
        this.cb.onSelectGear(bestGear);
      }
    };
    this.hGateEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      draggingGate = true;
      lastDraggedGear = null;
      this.hGateEl.setPointerCapture?.(e.pointerId);
      pickGearFromPointer(e);
    });
    this.hGateEl.addEventListener('pointermove', (e) => {
      if (!draggingGate) return;
      e.preventDefault();
      pickGearFromPointer(e);
    });
    const endGateDrag = () => {
      draggingGate = false;
      lastDraggedGear = null;
    };
    this.hGateEl.addEventListener('pointerup', endGateDrag);
    this.hGateEl.addEventListener('pointercancel', endGateDrag);

    // Rotate selected inventory item on R key
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyR' && !this.invModalEl.classList.contains('hidden') && this.selectedItemId) {
        this.previewRotation = (this.previewRotation + 1) % 4;
        document.dispatchEvent(new CustomEvent('inv-rerender'));
      }
    });
  }

  setReady(hasSave) {
    this.startBtn.disabled = false;
    this.startBtn.textContent = '教習所から始める（MT練習）';
    this.continueBtn.classList.toggle('hidden', !hasSave);
  }

  setTransmissionMode(mode) {
    const isReal = mode === 'real_mt';
    document.body.classList.toggle('mode-assist', !isReal);
    const lbl = document.getElementById('shifter-mode-label');
    if (lbl) lbl.textContent = isReal ? '5MT H-GATE' : 'シーケンシャル';
    this.titleModeRealBtn.classList.toggle('active', isReal);
    this.titleModeAssistBtn.classList.toggle('active', !isReal);
    this.modeToggleBtn.textContent = isReal ? '⚙ リアルMT' : '⚡ 簡易シーケンシャル';
    this.modeToggleBtn.className = `hud-btn ${isReal ? 'mode-mt' : 'mode-seq'}`;
  }

  setGamepadConnected(connected) {
    document.getElementById('hud-pad-badge')?.classList.toggle('hidden', !connected);
  }

  setInputMode(mode) {
    if (this.inputMode === mode) return;
    this.inputMode = mode;
    const isPad = mode === 'gamepad';
    const isTouch = mode === 'touch';
    const k = (kb, pad) => (isPad ? ` [${pad}]` : isTouch ? '' : ` [${kb}]`);

    const openInv = document.getElementById('btn-open-inv');
    if (openInv) openInv.textContent = `📦 荷台${k('I', '◀')}`;
    const closeInv = document.getElementById('btn-close-inv');
    if (closeInv) closeInv.textContent = `閉じる${k('I', 'B/◀')}`;
    const dismBtn = document.getElementById('btn-dismount');
    if (dismBtn) dismBtn.textContent = `🚪 降車${k('F', 'A')}`;
    if (this.shiftUpBtnEl) this.shiftUpBtnEl.textContent = isPad ? '▲ UP [RB]' : '▲ UP';
    if (this.shiftDownBtnEl) this.shiftDownBtnEl.textContent = isPad ? '▼ DN [X]' : '▼ DN';

    const vFire = document.getElementById('vbtn-fire');
    if (vFire) vFire.textContent = isPad ? '射撃 [RT]' : isTouch ? '射撃' : '射撃 [Click]';
    const vReload = document.getElementById('vbtn-reload');
    if (vReload) vReload.textContent = isPad ? 'リロード [X]' : isTouch ? 'リロード' : 'リロード [R]';
    const fpsInv = document.getElementById('btn-fps-inv');
    if (fpsInv) fpsInv.textContent = `荷台${k('I', '◀')}`;
    const fpsBoard = document.getElementById('btn-fps-board');
    if (fpsBoard) fpsBoard.textContent = `乗車${k('F', 'A')}`;

    if (this.lastCamMode) this.setCameraLabel(this.lastCamMode);
    if (this.lastHeadlightsOn !== undefined) this.setHeadlightsUi(this.lastHeadlightsOn);
    if (this.last4wdOn !== undefined) this.set4wdUi(this.last4wdOn);
    if (this.lastRadioMeta) this.showRadioChannel(this.lastRadioMeta, false);
  }

  toggleDevLog(force) {
    const panel = document.getElementById('dev-log-panel');
    if (!panel) return;
    const open = force !== undefined ? force : panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !open);
  }

  renderDevLog(entries) {
    const body = document.getElementById('dev-log-body');
    if (!body) return;
    const frag = document.createDocumentFragment();
    for (let i = Math.max(0, entries.length - 80); i < entries.length; i++) {
      const e = entries[i];
      const div = document.createElement('div');
      div.className = `dev-log-row ${e.level || 'info'}`;
      div.textContent = `[${e.stamp}] [${e.tag}] ${e.message}`;
      frag.appendChild(div);
    }
    body.innerHTML = '';
    body.appendChild(frag);
    body.scrollTop = body.scrollHeight;
  }

  setDifficulty(diffId) {
    for (const btn of document.querySelectorAll('[data-diff]')) {
      btn.classList.toggle('active', btn.dataset.diff === diffId);
    }
  }

  setVrState(supported, active) {
    const titleVr = document.getElementById('btn-title-vr');
    const hudVr = document.getElementById('btn-vr-toggle');
    if (titleVr) {
      titleVr.textContent = active ? '🥽 VR終了' : supported ? '🥽 VRで乗る (WebXR)' : '🥽 VR (対応機器のみ)';
      titleVr.style.opacity = supported ? '1' : '0.62';
    }
    if (hudVr) {
      hudVr.textContent = active ? '🥽 VR終了' : '🥽 VR';
      hudVr.style.background = active ? 'rgba(2,132,199,0.55)' : '';
    }
  }

  setBondUi(bond) {
    const el = document.getElementById('hud-bond');
    if (el) el.textContent = `♥ 絆 ${bond}`;
  }

  setCameraLabel(mode) {
    this.lastCamMode = mode;
    if (!this.camToggleBtn) return;
    const key = this.inputMode === 'gamepad' ? ' [View]' : this.inputMode === 'touch' ? '' : ' [T]';
    this.camToggleBtn.textContent = mode === 'cab' ? `📷 運転席${key}` : `📷 後方視点${key}`;
  }

  setHeadlightsUi(on) {
    this.lastHeadlightsOn = on;
    if (!this.lightToggleBtn) return;
    const key = this.inputMode === 'gamepad' ? ' [▼]' : this.inputMode === 'touch' ? '' : ' [L]';
    this.lightToggleBtn.textContent = on ? `💡 ライトON${key}` : `💡 ライト${key}`;
    this.lightToggleBtn.style.borderColor = on ? '#fbbf24' : '';
    this.lightToggleBtn.style.color = on ? '#fef3c7' : '';
  }

  set4wdUi(on) {
    this.last4wdOn = on;
    if (!this.wdToggleBtn) return;
    const key = this.inputMode === 'gamepad' ? ' [▲]' : this.inputMode === 'touch' ? '' : ' [G]';
    this.wdToggleBtn.textContent = on ? `🟢 4WD ON${key}` : `🛞 2WD${key}`;
    this.wdToggleBtn.classList.toggle('is-4wd', Boolean(on));
  }

  setTipsUnread(count) {
    const dot = document.getElementById('tips-unread-dot');
    if (!dot) return;
    if (count > 0) {
      dot.textContent = `${count}`;
      dot.classList.remove('hidden');
    } else {
      dot.classList.add('hidden');
    }
  }

  showTipUnlockToast(tip) {
    const el = document.getElementById('tips-toast');
    if (!el || !tip) return;
    el.textContent = `📖 Tipsメモ記録: ${tip.icon} ${tip.title}（[H]またはクリックで振り返り）`;
    el.classList.remove('hidden');
    this.tipsToastTimer = 4.6;
  }

  renderTipsArchive(tipsList, unlockedCount, totalCount) {
    const label = document.getElementById('tips-count-label');
    const grid = document.getElementById('tips-grid');
    if (label) {
      label.textContent = `解放済み: ${unlockedCount} / ${totalCount}（ゲーム中に体験した操作・現象が自動記録されます）`;
    }
    if (!grid) return;
    grid.innerHTML = '';
    for (const tip of tipsList) {
      const card = document.createElement('div');
      card.className = `tip-card ${tip.unlocked ? 'unlocked' : 'locked'}`;
      card.innerHTML = tip.unlocked
        ? `<div class="tip-card-head"><span>${tip.icon} ${tip.title}</span><span class="tip-cat">${tip.category}</span></div>
           <div class="tip-body">${tip.body}</div>`
        : `<div class="tip-card-head"><span>🔒 ？？？</span><span class="tip-cat">${tip.category}</span></div>
           <div class="tip-body" style="color:#94a3b8;">旅の中でこの現象・操作を体験すると自動で記録されます。</div>`;
      grid.appendChild(card);
    }
  }

  setMutedIcon(muted) {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  setDialogue(text, sub = '', mood = 'normal') {
    this.dialogueTextEl.textContent = text;
    this.dialogueSubEl.textContent = sub;
    this.harukaPortraitEl.src = HARUKA_PORTRAIT_MAP[mood] ?? HARUKA_PORTRAIT_MAP.normal;
    this.harukaMoodBadgeEl.textContent = HARUKA_BADGE_MAP[mood] ?? '😊';
    this.lastHarukaMood = mood;
    this.dialogueEl.className = `mood-${mood}`;
  }

  setDialogueState(state) {
    // state: 'full' | 'compact' | 'faded'
    this.dialogueEl.classList.toggle('compact', state === 'compact');
    this.dialogueEl.classList.toggle('faded', state === 'faded');
  }

  showRadioChannel(meta, showToast = true) {
    this.lastRadioMeta = meta;
    const key = this.inputMode === 'gamepad' ? ' [▶]' : this.inputMode === 'touch' ? '' : ' [R]';
    this.radioBtnEl.textContent = `📻 ${meta.shortLabel}${key}`;
    if (showToast) {
      this.radioToastEl.textContent = `📻 ${meta.fullLabel} — ${meta.subLabel}`;
      this.radioToastEl.classList.remove('hidden');
      this.radioToastTimer = 2.6;
    }
  }

  tickToast(dt) {
    if (this.radioToastTimer > 0) {
      this.radioToastTimer = Math.max(0, this.radioToastTimer - dt);
      if (this.radioToastTimer <= 0) this.radioToastEl.classList.add('hidden');
    }
    if (this.tipsToastTimer > 0) {
      this.tipsToastTimer = Math.max(0, this.tipsToastTimer - dt);
      if (this.tipsToastTimer <= 0) document.getElementById('tips-toast')?.classList.add('hidden');
    }
  }

  updateNavGuide(visible, label, distMeters, relAngleRad, compassCardinal = 'N (北)') {
    const boxEl = document.getElementById('minimap-box');
    const arrowEl = document.getElementById('nav-arrow');
    const labelEl = document.getElementById('nav-label');
    const distEl = document.getElementById('nav-dist');
    const cardEl = document.getElementById('compass-cardinal');
    if (!boxEl) return;
    boxEl.classList.toggle('hidden', !visible);
    if (!visible) return;
    if (cardEl) cardEl.textContent = compassCardinal;
    if (labelEl) labelEl.textContent = label;
    if (distEl) distEl.textContent = `${Math.max(0, Math.round(distMeters))}m`;
    if (arrowEl) arrowEl.style.transform = `rotate(${((relAngleRad * 180) / Math.PI).toFixed(1)}deg)`;
  }

  setCtrlSettingsUi(transmissionMode, vrPrefs) {
    for (const btn of document.querySelectorAll('[data-ctrl-clutch]')) {
      btn.classList.toggle('active', btn.dataset.ctrlClutch === transmissionMode);
    }
    for (const btn of document.querySelectorAll('[data-vr-shift]')) {
      btn.classList.toggle('active', btn.dataset.vrShift === (vrPrefs?.shiftStyle || 'hybrid'));
    }
    for (const btn of document.querySelectorAll('[data-vr-steer]')) {
      btn.classList.toggle('active', btn.dataset.vrSteer === (vrPrefs?.steerStyle || 'hybrid'));
    }
    for (const btn of document.querySelectorAll('[data-vr-reload]')) {
      btn.classList.toggle('active', btn.dataset.vrReload === (vrPrefs?.reloadStyle || 'auto'));
    }
  }

  updateScreenVisibility(screen, phase, inventoryOpen, encounterActive = false, storyActive = false, merchantActive = false, tipsOpen = false, ctrlOpen = false, mapOpen = false) {
    const modalBusy = inventoryOpen || encounterActive || storyActive || merchantActive || tipsOpen || ctrlOpen || mapOpen;
    this.titleEl.classList.toggle('hidden', screen !== 'title');
    this.hudTopEl.classList.toggle('hidden', screen !== 'playing');
    this.dialogueEl.classList.toggle('hidden', screen !== 'playing' || phase === 'route_select' || modalBusy);
    this.driveHudEl.classList.toggle(
      'hidden',
      screen !== 'playing' || (phase !== 'tutorial' && phase !== 'driving') || modalBusy
    );
    this.tutorialBtnsEl.classList.toggle('hidden', phase !== 'tutorial');
    this.fpsHudEl.classList.toggle('hidden', screen !== 'playing' || phase !== 'onfoot' || modalBusy);
    this.invModalEl.classList.toggle('hidden', screen !== 'playing' || !inventoryOpen);
    this.routeModalEl.classList.toggle(
      'hidden',
      screen !== 'playing' || phase !== 'route_select' || storyActive || merchantActive || inventoryOpen || tipsOpen || ctrlOpen || mapOpen
    );
    this.encounterModalEl.classList.toggle('hidden', screen !== 'playing' || !encounterActive);
    document.getElementById('story-modal')?.classList.toggle('hidden', screen !== 'playing' || !storyActive);
    document.getElementById('merchant-modal')?.classList.toggle('hidden', screen !== 'playing' || !merchantActive);
    document.getElementById('tips-modal')?.classList.toggle('hidden', !tipsOpen);
    document.getElementById('ctrl-modal')?.classList.toggle('hidden', !ctrlOpen);
    document.getElementById('map-modal')?.classList.toggle('hidden', !mapOpen);
    if (modalBusy || screen !== 'playing' || phase === 'route_select') {
      document.getElementById('minimap-box')?.classList.add('hidden');
    }
    this.endModalEl.classList.toggle('hidden', screen !== 'gameover' && screen !== 'victory');
  }

  renderMerchant(junk, inv, vehicle, onBuy, onSell, faults = [], weaponStock = [], day = 1) {
    const balEl = document.getElementById('merchant-balance');
    const buyEl = document.getElementById('merchant-buy-list');
    const sellEl = document.getElementById('merchant-sell-list');
    if (!balEl || !buyEl || !sellEl) return;

    balEl.textContent = `所持 🔩 鉄クズ: ${junk}（燃料 ${Math.round(vehicle.fuel)}% / オイル ${Math.round(vehicle.oil ?? 100)}% / 耐久 ${Math.round(vehicle.hull)}/${vehicle.maxHull}）`;

    const weaponOffers = (weaponStock || [])
      .map((wId) => {
        const spec = WEAPON_SPECS[wId];
        if (!spec) return null;
        const rar = WEAPON_RARITY[spec.rarity] || WEAPON_RARITY.common;
        const ammoMeta = AMMO_TYPES[spec.ammoType] || AMMO_TYPES.pistol;
        return {
          id: `buy_wpn_${wId}`,
          weaponId: wId,
          icon: spec.icon,
          name: `${spec.shortName}`,
          sub: `${rar.stars}${rar.jpLabel} / ${ammoMeta.icon}${ammoMeta.shortName} / 威力${spec.baseDmg}${spec.pellets > 1 ? `×${spec.pellets}` : ''} / 装弾${spec.magSize}`,
          price: spec.shopPrice,
          isWeaponOffer: true,
          rarityColor: rar.color,
          rarityBorder: rar.border,
          rarityBg: rar.bg,
        };
      })
      .filter(Boolean);

    const ammoOffers = AMMO_ORDER.filter((t) => t !== 'magnum' || day >= 3).map((t) => {
      const a = AMMO_TYPES[t];
      return {
        id: `ammo_buy_${t}`,
        ammoType: t,
        ammoAmount: a.packAmount,
        icon: a.icon,
        name: `${a.name} (+${a.packAmount}発)`,
        price: a.shopPrice,
      };
    });

    const buyCatalog = [
      ...faults.map((f) => {
        const def = FAULT_CATALOG[f.id];
        return {
          id: `fix_${f.id}`,
          icon: def?.icon || '🔧',
          name: `【修理】${formatFaultLabel(f)} を完治`,
          price: def?.merchantCost ?? 30,
          isFaultFix: true,
          faultId: f.id,
        };
      }),
      ...weaponOffers,
      ...ammoOffers,
      { id: 'svc_fuel', icon: '⛽', name: '燃料たっぷり給油 (+45%)', price: 25 },
      { id: 'svc_oil', icon: '🛢', name: 'エンジンオイル交換 (+65%)', price: 20 },
      { id: 'svc_repair', icon: '🔧', name: '車体フル点検修理 (+45)', price: 25 },
      { id: 'item_engine_oil', icon: '🛢', name: '予備オイル缶 (荷台へ)', price: 22 },
      { id: 'item_medkit', icon: '➕', name: '救急キット (荷台へ)', price: 25 },
      { id: 'item_scrap', icon: '🛡️', name: '装甲スクラップ (改造・修理材)', price: 40 },
      { id: 'item_engine_part', icon: '⚙️', name: 'エンジン部品 (改造・修理材)', price: 45 },
      { id: 'item_rifle_mod', icon: '🎯', name: '強化バレル (銃威力+40%)', price: 85 },
    ];
    buyEl.innerHTML = '';
    for (const offer of buyCatalog) {
      const canBuy = junk >= offer.price;
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      if (offer.isWeaponOffer) {
        row.style.borderColor = offer.rarityBorder;
        row.style.background = offer.rarityBg;
      }
      row.innerHTML = `
        <div>
          <div style="font-size:12px; font-weight:800; color:${offer.isWeaponOffer ? offer.rarityColor : offer.isFaultFix ? '#fca5a5' : '#f1f5f9'};">${offer.icon} ${offer.name}</div>
          ${offer.sub ? `<div style="font-size:10.5px; color:#cbd5e1; margin-top:2px;">${offer.sub}</div>` : ''}
        </div>
        <button class="mini-btn ${canBuy ? 'accent' : ''}" ${canBuy ? '' : 'disabled'}>🔩 ${offer.price}</button>
      `;
      row.querySelector('button')?.addEventListener('click', () => onBuy(offer));
      buyEl.appendChild(row);
    }

    const sellPrices = {
      fuel: 20,
      engine_oil: 18,
      ammo: 12,
      ammo_pistol: 12,
      ammo_shotgun: 16,
      ammo_rifle: 20,
      ammo_magnum: 30,
      repair: 25,
      medkit: 20,
      scrap: 30,
      engine_part: 35,
      rifle_mod: 55,
    };
    sellEl.innerHTML = '';
    const sellable = inv.items;
    if (!sellable.length) {
      sellEl.innerHTML = '<div style="font-size:12px; color:#94a3b8; padding:8px;">荷台に売却できる物資・余剰武器がありません。</div>';
    } else {
      for (const it of sellable) {
        const tpl = ITEM_CATALOG[it.kind];
        if (!tpl) continue;
        const rar = tpl.rarity ? WEAPON_RARITY[tpl.rarity] : null;
        const val = tpl.sellValue ?? sellPrices[it.kind] ?? 15;
        const row = document.createElement('div');
        row.className = 'upgrade-row';
        if (rar) {
          row.style.borderColor = rar.border;
          row.style.background = rar.bg;
        }
        row.innerHTML = `
          <div style="font-size:12px; font-weight:700; color:${rar ? rar.color : '#e2e8f0'};">${rar ? `${rar.stars} ` : ''}${tpl.icon} ${tpl.name}</div>
          <button class="mini-btn">売る (+🔩${val})</button>
        `;
        row.querySelector('button')?.addEventListener('click', () => onSell(it.id, val));
        sellEl.appendChild(row);
      }
    }
  }

  renderStoryEvent(event, bond, bondRankLabel, onChoose, onNext) {
    const modal = document.getElementById('story-modal');
    if (!modal || !event) {
      modal?.classList.add('hidden');
      return;
    }
    document.getElementById('story-chapter').textContent = event.chapter;
    document.getElementById('story-location').textContent = `📍 ${event.location}`;
    document.getElementById('story-bond-rank').textContent = `${bondRankLabel} (${bond})`;
    document.getElementById('story-portrait').src = HARUKA_PORTRAIT_MAP[event.mood] ?? HARUKA_PORTRAIT_MAP.normal;
    document.getElementById('story-text').textContent = event.opening;

    const choicesEl = document.getElementById('story-choices');
    const nextBtn = document.getElementById('btn-story-next');
    choicesEl.innerHTML = '';
    nextBtn.classList.add('hidden');

    for (const ch of event.choices) {
      const btn = document.createElement('button');
      btn.className = 'enc-opt-btn opt-primary';
      btn.innerHTML = `<span class="enc-opt-label">${ch.label}</span><span class="enc-opt-hint">${ch.rewardText}</span>`;
      btn.addEventListener('click', () => {
        const result = onChoose(ch);
        document.getElementById('story-portrait').src = HARUKA_PORTRAIT_MAP[ch.replyMood] ?? HARUKA_PORTRAIT_MAP.happy;
        document.getElementById('story-text').textContent = ch.reply;
        document.getElementById('story-bond-rank').textContent = `${result.bondRankLabel} (${result.bond})`;
        choicesEl.innerHTML = '';
        nextBtn.textContent = ch.reward?.finishGame
          ? 'エンディングを見る →'
          : ch.reward?.endlessContinue
            ? 'エンドレス遠征へ出発する →'
            : '次のルートを選択する →';
        nextBtn.classList.remove('hidden');
        nextBtn.onclick = () => onNext(ch);
      });
      choicesEl.appendChild(btn);
    }
    modal.classList.remove('hidden');
  }

  renderEncounter(enc) {
    if (!enc) {
      this.encounterModalEl.classList.add('hidden');
      return;
    }
    document.getElementById('enc-badge').textContent = enc.badge;
    document.getElementById('enc-title').textContent = enc.title;
    document.getElementById('enc-desc').textContent = enc.description;
    document.getElementById('enc-haruka-portrait').src = HARUKA_PORTRAIT_MAP[enc.harukaMood] ?? HARUKA_PORTRAIT_MAP.surprised;
    document.getElementById('enc-haruka-line').textContent = `「${enc.harukaLine}」`;
    const optsEl = document.getElementById('enc-options');
    optsEl.innerHTML = '';
    for (const opt of enc.options) {
      const btn = document.createElement('button');
      btn.className = `enc-opt-btn opt-${opt.style}`;
      btn.innerHTML = `<span class="enc-opt-label">${opt.label}</span><span class="enc-opt-hint">${opt.hint}</span>`;
      btn.addEventListener('click', () => this.cb.onSelectEncounterChoice(opt.id));
      optsEl.appendChild(btn);
    }
    this.encounterModalEl.classList.remove('hidden');
  }

  renderRouteChoices(day, maxDays, routes) {
    const title = document.getElementById('route-modal-title');
    title.textContent =
      day > maxDays
        ? `DAY ${day}（エンドレス遠征）— さらなる未踏ルートを選択`
        : day === maxDays
          ? `DAY ${day} — 最終ルート選択（シンヨコハマへ）`
          : `DAY ${day} / ${maxDays} — 次のルートを選択`;
    const list = document.getElementById('route-cards');
    list.innerHTML = '';
    for (const r of routes) {
      const card = document.createElement('button');
      card.className = 'route-card';
      const stars = '★'.repeat(r.danger) + '☆'.repeat(3 - r.danger);
      card.innerHTML = `
        <div class="route-head"><span>${r.biomeLabel || ''} ${r.name}</span><span>危険度 ${stars}</span></div>
        <div class="route-sub">${r.subtitle}</div>
        <div class="route-tags">
          <span style="color:#fde68a;">${r.offroadHint || '分岐路あり'}</span>
          <span>天候: ${r.weatherLabel}</span>
          <span>敵: ${r.enemyHint}</span>
          <span>物資: ${r.lootHint}</span>
          <span>距離: ${r.distance}m</span>
        </div>
      `;
      card.addEventListener('click', () => this.cb.onSelectRoute(r));
      list.appendChild(card);
    }
  }

  showEndScreen(victory, _score, day, stats = {}) {
    const km = ((stats.odometer ?? 0) / 1000).toFixed(2);
    const stalls = stats.stalls ?? 0;
    const bondText = stats.bondLabel ? `${stats.bondLabel} (${stats.bond ?? 0})` : `${stats.bond ?? 0}`;
    const causeEl = document.getElementById('end-cause');

    if (victory) {
      this.endTitleEl.textContent = '希望の港町・シンヨコハマ到達！';
      causeEl?.classList.add('hidden');
      this.endDescEl.textContent = `ハルカ「やったね！ボロボロの軽トラでここまで走り抜いたよ！」\n\nハルカとの絆: ${bondText}\n到達日数: ${day}日\n総走行距離: ${km} km / エンスト回数: ${stalls}回`;
    } else {
      this.endTitleEl.textContent = '旅の途中で力尽きた…';
      if (causeEl) {
        causeEl.textContent = `☠ 死因: ${stats.deathCause || '不明（詳細ログを確認）'}`;
        causeEl.classList.remove('hidden');
      }
      this.endDescEl.textContent = `ハルカ「大丈夫、またここからやり直そう！」\n\nハルカとの絆: ${bondText}\n到達日数: Day ${day}\n総走行距離: ${km} km / エンスト回数: ${stalls}回`;
    }
  }

  updateHud(params) {
    const {
      phase, day, maxDays, distance, stageLength, weather, junk,
      vehicle: v, combat, scavengeAvailable, nearTruck,
      enemiesRemaining, cratesRemaining, canDismount, clutchReady, tutorialStep,
    } = params;

    this.hudDayEl.textContent = phase === 'tutorial' ? '教習所コース' : `DAY ${day} / ${maxDays}`;
    const remain = Math.max(0, Math.round(stageLength - distance));
    this.hudDistEl.textContent = phase === 'tutorial' ? `卒業ゲートまで ${remain}m` : `目的地まで ${remain}m`;

    const weatherMap = {
      clear: '☀ 晴天',
      rain: '🌧 豪雨・スリップ注意',
      toxic_fog: '☣ 有毒霧・視界不良',
      landslide: '🪨 落石注意',
    };
    this.hudWeatherEl.textContent = weatherMap[weather] ?? '☀ 晴天';
    this.hudWeatherEl.classList.toggle('weather-warn', weather === 'toxic_fog' || weather === 'rain');
    this.hudScoreEl.textContent = `🔩 鉄クズ ${junk ?? 0}`;

    this.toxicVignetteEl.style.opacity = phase === 'driving' && weather === 'toxic_fog' ? '0.82' : '0';

    // Analog SVG Tachometer (0..8000 RPM)
    const rpmNorm = Math.max(0, Math.min(1, v.rpm / 8000));
    const dashTotal = 238;
    this.tachArcEl.style.strokeDashoffset = `${dashTotal * (1 - rpmNorm)}`;
    this.tachArcEl.style.stroke = v.rpm > 6800 ? '#ef4444' : v.rpm > 5000 ? '#f59e0b' : '#38bdf8';

    // Needle angle: -225 deg (0 RPM) to +45 deg (8000 RPM)
    const angRad = ((-225 + rpmNorm * 270) * Math.PI) / 180;
    const nx = 60 + Math.cos(angRad) * 41;
    const ny = 62 + Math.sin(angRad) * 41;
    this.tachNeedleEl.setAttribute('x2', nx.toFixed(1));
    this.tachNeedleEl.setAttribute('y2', ny.toFixed(1));
    this.rpmValEl.textContent = `${Math.round(v.rpm)}`;

    // Speedometer
    this.speedEl.textContent = `${Math.round(Math.abs(v.speed) * 3.6)}`;

    // H-Pattern Shifter position & highlight
    const gearText = v.gear === -1 ? 'R' : v.gear === 0 ? 'N' : `${v.gear}`;
    this.gearEl.textContent = gearText;
    this.gearBoxEl.classList.toggle('grind', v.gearGrindFlash > 0);
    const pos = H_GATE_POSITIONS[v.gear] ?? H_GATE_POSITIONS[0];
    this.hKnobEl.style.left = `${pos.x}%`;
    this.hKnobEl.style.top = `${pos.y}%`;
    for (const btn of this.hGearBtns) {
      btn.classList.toggle('active', Number(btn.dataset.gear) === v.gear);
    }

    // 3 Pedals
    const cPct = Math.round(v.clutch * 100);
    const bPct = Math.round(v.brake * 100);
    const gPct = Math.round(v.throttle * 100);
    this.clutchPedalFillEl.style.height = `${cPct}%`;
    this.clutchPedalValEl.textContent = `${cPct}%`;
    this.brakePedalFillEl.style.height = `${bPct}%`;
    this.brakePedalValEl.textContent = `${bPct}%`;
    this.gasPedalFillEl.style.height = `${gPct}%`;
    this.gasPedalValEl.textContent = `${gPct}%`;
    const brR = document.getElementById('pedal-brake-fill-r');
    const gsR = document.getElementById('pedal-gas-fill-r');
    if (brR) brR.style.height = `${bPct}%`;
    if (gsR) gsR.style.height = `${gPct}%`;

    // Status Badges & Bite-zone pedal glow
    const inBite = v.clutch >= 0.22 && v.clutch <= 0.75;
    this.clutchTrackEl?.classList.toggle('in-bite', inBite);

    if (v.gearGrindFlash > 0) {
      this.clutchBadgeEl.textContent = 'ガリッ！クラッチ!';
      this.clutchBadgeEl.className = 'badge warn';
    } else if (clutchReady) {
      this.clutchBadgeEl.textContent = 'クラッチ切 (変速OK)';
      this.clutchBadgeEl.className = 'badge lit';
    } else if (inBite) {
      this.clutchBadgeEl.textContent = '半クラッチ';
      this.clutchBadgeEl.className = 'badge bite';
    } else {
      this.clutchBadgeEl.textContent = '直結';
      this.clutchBadgeEl.className = 'badge';
    }

    // Road Grade / Slope Indicator (%)
    if (this.slopeBadgeEl) {
      const gradePct = Math.round(Math.tan(v.terrainPitch || 0) * 100);
      if (gradePct >= 3) {
        this.slopeBadgeEl.textContent = `▲ 上り ${gradePct}%`;
        this.slopeBadgeEl.className = 'badge slope-up';
      } else if (gradePct <= -3) {
        this.slopeBadgeEl.textContent = `▼ 下り ${Math.abs(gradePct)}%`;
        this.slopeBadgeEl.className = 'badge slope-dn';
      } else {
        this.slopeBadgeEl.textContent = '平坦 0%';
        this.slopeBadgeEl.className = 'badge';
      }
    }

    if (this.surfaceBadgeEl) {
      const wDepth = v.waterDepth || 0;
      const mudSinkPct = Math.round((v.mudSink || 0) * 100);
      if (wDepth >= 0.2) {
        const cm = Math.round(wDepth * 100);
        const limitCm = params.hasSnorkel ? 95 : 50;
        if ((v.waterIntakeLevel || 0) > 0.1) {
          this.surfaceBadgeEl.textContent = `🌊 吸気浸水 ${cm}cm (${Math.round(v.waterIntakeLevel * 100)}%)`;
          this.surfaceBadgeEl.className = 'badge warn';
        } else {
          this.surfaceBadgeEl.textContent = `🌊 冠水 ${cm}cm / 限界${limitCm}cm`;
          this.surfaceBadgeEl.className = 'badge slope-dn';
        }
      } else if (v.surface === 'mud' || mudSinkPct >= 10) {
        if (mudSinkPct >= 45) {
          this.surfaceBadgeEl.textContent = `🟤 ぬかるみ沈込 ${mudSinkPct}% (4WD+1速/R揺すり)`;
          this.surfaceBadgeEl.className = 'badge warn';
        } else {
          this.surfaceBadgeEl.textContent = `🟤 ぬかるみ 沈込 ${mudSinkPct}%`;
          this.surfaceBadgeEl.className = 'badge slope-up';
        }
      } else if (v.surface === 'dirt') {
        this.surfaceBadgeEl.textContent = '🏜 ダート';
        this.surfaceBadgeEl.className = 'badge slope-up';
      } else if (v.surface === 'sand') {
        this.surfaceBadgeEl.textContent = '🏜 砂地 (オフロード)';
        this.surfaceBadgeEl.className = 'badge slope-up';
      } else if (v.surface === 'grass') {
        this.surfaceBadgeEl.textContent = '🌾 草原 (オフロード)';
        this.surfaceBadgeEl.className = 'badge';
      } else if (v.surface === 'puddle') {
        this.surfaceBadgeEl.textContent = '💧 水たまり';
        this.surfaceBadgeEl.className = 'badge slope-dn';
      } else {
        this.surfaceBadgeEl.className = 'badge hidden';
      }
    }

    this.engbBadgeEl.classList.toggle('hidden', v.engineBraking < 0.2);
    this.clutchHotBadgeEl?.classList.toggle('hidden', v.clutchTemp < 0.65);
    this.slipBadgeEl.classList.toggle('hidden', !v.wheelspin);
    this.shiftUpBtnEl.classList.toggle('shift-ready', clutchReady);
    this.shiftDownBtnEl.classList.toggle('shift-ready', clutchReady);

    // Bars (Half-clutch bite, Fuel, Engine Oil, Hull)
    this.biteBarEl.style.width = `${Math.round(v.biteLoad * 100)}%`;
    this.fuelBarEl.style.width = `${Math.max(0, Math.min(100, v.fuel))}%`;
    if (this.oilBarEl) {
      const oilVal = Math.max(0, Math.min(100, v.oil ?? 100));
      this.oilBarEl.style.width = `${oilVal}%`;
      this.oilBarEl.style.background = oilVal < 20 ? '#ef4444' : 'linear-gradient(90deg, #b45309, #f59e0b)';
    }
    this.hullBarEl.style.width = `${Math.max(0, Math.min(100, (v.hull / v.maxHull) * 100))}%`;

    // Active Junker Mechanical Fault Warning Pills
    if (this.faultsEl) {
      const faults = params.faults || [];
      const key = faults.map((f) => `${f.id}:${f.dir}`).join(',');
      if (this._lastFaultKey !== key) {
        this._lastFaultKey = key;
        this.faultsEl.innerHTML = faults
          .map((f) => `<span class="fault-pill">${formatFaultLabel(f)}</span>`)
          .join('');
      }
    }

    // Rev-Match Banner (ブリッピング / 回転合わせ)
    if (v.revMatchTimer > 0 && v.revMatchQuality !== 'none') {
      this.revMatchBannerEl.classList.remove('hidden', 'perfect', 'rough', 'overrev');
      this.revMatchBannerEl.classList.add(v.revMatchQuality);
      this.revMatchBannerEl.textContent =
        v.revMatchQuality === 'perfect'
          ? '✨ 回転合わせ成功！（クラッチ冷却）'
          : v.revMatchQuality === 'overrev'
            ? '⚠ 過回転（オーバーレブ）！エンジン負荷!'
            : '⚡ シフトショック（クラッチ中に軽く吹かすと滑らか）';
    } else {
      this.revMatchBannerEl.classList.add('hidden');
    }

    // Ignition & Handbrake buttons (labels match active input mode: gamepad / touch / keyboard)
    const mode = params.inputMode || (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 780 ? 'touch' : 'keyboard');
    const isPad = mode === 'gamepad';
    const isTouch = mode === 'touch';
    const keyIgn = isPad ? ' [Y]' : isTouch ? '' : ' [F]';
    const keyHb = isPad ? ' [B]' : isTouch ? '' : ' [B]';

    this.engineBadgeEl.textContent = v.engineOn
      ? 'ENG ON'
      : v.stalled
        ? `🔑 再始動${keyIgn}`
        : `🔑 始動${keyIgn}`;
    this.engineBadgeEl.classList.toggle('warn', !v.engineOn);
    this.handbrakeBtnEl.textContent = v.handbrake ? `サイドB ON${keyHb}` : `サイドB OFF${keyHb}`;
    this.handbrakeBtnEl.classList.toggle('hb-on', v.handbrake);

    // Contextual action prompt (prioritizes carry-mode load/pickup & roadside interactions)
    const dismountBtn = document.getElementById('btn-dismount');
    const isDrive = phase === 'driving';
    const stopped = Math.abs(v.speed) < 0.7;
    if (params.carryPrompt) {
      this.actionPromptEl.textContent = params.carryPrompt;
      this.actionPromptEl.classList.remove('hidden');
      dismountBtn?.classList.add('hidden');
    } else if (params.roadsidePrompt) {
      this.actionPromptEl.textContent = params.roadsidePrompt;
      this.actionPromptEl.classList.remove('hidden');
      dismountBtn?.classList.toggle('hidden', !(isDrive && (canDismount || (scavengeAvailable && stopped))));
    } else if (isDrive && canDismount) {
      this.actionPromptEl.textContent = scavengeAvailable
        ? isPad
          ? '🚪 物資・建物あり！ [A] で降車・探索'
          : isTouch
            ? '🚪 タップして降車・探索！'
            : '🚪 物資・建物あり！ [F] またはクリックで降車'
        : isPad
          ? '🚪 サイドB済：[A] で軽トラから降りる'
          : isTouch
            ? '🚪 タップして軽トラから降りる'
            : '🚪 サイドB済：[F] またはクリックで降車';
      this.actionPromptEl.classList.remove('hidden');
      dismountBtn?.classList.remove('hidden');
    } else if (isDrive && scavengeAvailable && stopped && !v.handbrake) {
      this.actionPromptEl.textContent = isPad
        ? '探索エリア：[B] サイドBをONにして [A] で降車'
        : isTouch
          ? '探索エリア：左下の「サイドB」をONにして降車'
          : '探索エリア：[B] サイドブレーキを引いてから [F] 降車';
      this.actionPromptEl.classList.remove('hidden');
      dismountBtn?.classList.remove('hidden');
    } else if (phase === 'onfoot' && nearTruck) {
      this.actionPromptEl.textContent = isPad
        ? '🚗 [A] ボタンで軽トラに乗車'
        : isTouch
          ? '🚗 タップして軽トラに乗車'
          : '🚗 [F] またはクリックで乗車';
      this.actionPromptEl.classList.remove('hidden');
      dismountBtn?.classList.add('hidden');
    } else {
      this.actionPromptEl.classList.add('hidden');
      dismountBtn?.classList.add('hidden');
    }

    // FPS HUD + Two-Hand Carry Mode Banner + Single Equipped Weapon Badge + Reload Status
    this.hpBarEl.style.width = `${Math.max(0, Math.min(100, (combat.hp / combat.maxHp) * 100))}%`;
    const carryBanner = document.getElementById('fps-carry-banner');
    const carryText = document.getElementById('fps-carry-text');
    const carrying = params.carryingItem || null;
    if (carryBanner && carryText) {
      if (carrying) {
        const tpl = ITEM_CATALOG[carrying.kind];
        carryText.textContent = `👐 両手で運搬中: ${tpl?.icon || '📦'} ${tpl?.name || carrying.kind}（射撃不可・軽トラ荷台へ運んで ${isPad ? '[A]' : '[E]'} 積載）`;
        carryBanner.classList.remove('hidden');
      } else {
        carryBanner.classList.add('hidden');
      }
    }

    const wId = combat.weaponId || 'revolver';
    const wSpec = WEAPON_SPECS[wId] || WEAPON_SPECS.revolver;
    const wRar = getWeaponRarityMeta(wId);
    const ammoType = wSpec.ammoType || 'pistol';
    const ammoMeta = AMMO_TYPES[ammoType] || AMMO_TYPES.pistol;
    const pool = combat.ammoPool || { pistol: combat.reserveAmmo ?? 0, shotgun: 0, rifle: 0, magnum: 0 };
    const activeRes = pool[ammoType] ?? combat.reserveAmmo ?? 0;

    const badgeEl = document.getElementById('fps-weapon-badge');
    if (badgeEl) {
      if (carrying) {
        badgeEl.textContent = '👐 荷運びモード（銃収納中）';
        badgeEl.style.borderColor = '#f59e0b';
        badgeEl.style.color = '#fde68a';
      } else {
        badgeEl.textContent = `${wRar.stars} ${wSpec.icon} ${wSpec.shortName}`;
        badgeEl.style.borderColor = wRar.border;
        badgeEl.style.color = wRar.color;
      }
    }
    this.ammoEl.textContent =
      combat.reloading > 0
        ? 'リロード中...'
        : `${ammoMeta.icon} ${combat.ammo} / ${activeRes} (${ammoMeta.shortName})`;

    const poolEl = document.getElementById('fps-ammo-pool');
    if (poolEl) {
      const html = AMMO_ORDER.map((t) => {
        const a = AMMO_TYPES[t];
        const cnt = pool[t] ?? 0;
        const active = t === ammoType;
        return `<span style="color:${active ? a.color : '#94a3b8'}; font-weight:${active ? '800' : '600'};${active ? 'text-decoration:underline;' : ''}">${a.icon}${cnt}</span>`;
      }).join(' ');
      if (this._lastAmmoPoolHtml !== html) {
        this._lastAmmoPoolHtml = html;
        poolEl.innerHTML = html;
      }
    }

    this.enemyCountEl.textContent = `敵: ${enemiesRemaining} / 物資: ${cratesRemaining}`;
    this.hitmarkerEl.style.opacity = combat.hitMarker > 0 ? '1' : '0';
    this.damageVignetteEl.style.opacity = `${Math.min(0.65, combat.damageFlash * 1.4)}`;

    const chEl = document.getElementById('fps-crosshair');
    if (chEl) {
      chEl.style.opacity = carrying ? '0.2' : '1';
      const isSg = wId === 'shotgun' || wId === 'pump_shotgun';
      const baseSpread = isSg ? (params.adsActive ? 10 : 18) : params.adsActive ? 2 : 7;
      const spreadPx = Math.round(baseSpread + (combat.bloom || 0) * 150);
      chEl.style.setProperty('--spread', `${spreadPx}px`);
      chEl.classList.toggle('ads', Boolean(params.adsActive));
    }
    const relEl = document.getElementById('fps-reload-status');
    if (relEl) {
      if (combat.manualReloadState === 'need_ammo') {
        relEl.textContent = '✋ 胸ポーチの弾を空いてる手で掴み、銃へ近づけて装填！';
        relEl.classList.remove('hidden');
      } else if (combat.manualReloadState === 'need_close') {
        relEl.textContent = '🔒 装填完了！再度 [B / Y] で閉鎖して発射準備！';
        relEl.classList.remove('hidden');
      } else if (combat.reloading > 0) {
        const rs = wSpec.reloadStyle || 'cylinder';
        const labels =
          rs === 'break'
            ? { open: '🔓 二連銃身・中折れ開放...', eject: '💨 空シェル排莢！', load: '🔴 12番シェル装填中...', close: '🔒 銃身閉鎖！' }
            : rs === 'bolt'
              ? { open: '🔧 ボルト開放...', eject: '🔧 薬室確認...', load: '🔶 クリップ給弾中...', close: '🔒 ボルト閉鎖！' }
              : rs === 'pump'
                ? { open: '🔴 散弾シェル装填口開放...', eject: '🔴 チューブ給弾中...', load: '🔴 12Gシェル連続装填...', close: '⚙️ ポンプ・ラック完了！' }
                : rs === 'mag'
                  ? { open: '🔓 マガジン排出...', eject: '💨 空マガジン交換...', load: '📦 新マガジン装着！', close: '⚙️ スライド・ボルト前進！' }
                  : { open: '🔓 シリンダー開放...', eject: '💨 空薬莢を排莢！', load: '🔶 弾薬装填中...', close: '🔒 シリンダー固定！' };
        relEl.textContent = labels[combat.reloadStage] || 'リロード中...';
        relEl.classList.remove('hidden');
      } else if (combat.boltTimer > 0) {
        relEl.textContent = '⚙️ ボルト操作＆排莢！';
        relEl.classList.remove('hidden');
      } else if (combat.pumpTimer > 0) {
        relEl.textContent = '⚙️ ポンプ操作＆排莢！';
        relEl.classList.remove('hidden');
      } else {
        relEl.classList.add('hidden');
      }
    }
  }

  rotateSelectedItem(inv, vehicle, combat, faults = []) {
    if (!this.selectedItemId) return;
    const sel = inv.items.find((i) => i.id === this.selectedItemId);
    if (!sel) return;
    this.previewRotation = (this.previewRotation + 1) % 4;
    if (sel.x !== null && sel.y !== null) {
      inv.moveItem(sel.id, sel.x, sel.y, this.previewRotation);
      this.cb.onInventoryChanged?.();
    }
    this.renderInventory(inv, vehicle, combat, faults);
  }

  renderInventory(inv, vehicle, combat, faults = []) {
    const { cols, rows } = inv.dims;
    const gridEl = document.getElementById('cargo-grid');
    const trayEl = document.getElementById('cargo-tray');
    const infoEl = document.getElementById('cargo-selected-info');
    const upgEl = document.getElementById('upgrade-list');
    const faultSec = document.getElementById('fault-repair-section');
    const faultEl = document.getElementById('fault-repair-list');
    const eqSpec = WEAPON_SPECS[combat.weaponId] || WEAPON_SPECS.revolver;
    const eqRar = getWeaponRarityMeta(combat.weaponId);
    const pool = combat.ammoPool || { pistol: combat.reserveAmmo ?? 0, shotgun: 0, rifle: 0, magnum: 0 };
    const ammoSummary = AMMO_ORDER.map((t) => `${AMMO_TYPES[t].icon}${pool[t] ?? 0}`).join(' ');
    document.getElementById('cargo-size-label').textContent =
      `荷台 ${cols}×${rows} ｜ 装備: ${eqRar.stars}${eqSpec.icon}${eqSpec.shortName} ｜ 弾薬: ${ammoSummary}`;

    const cellOwner = new Map();
    for (const it of inv.items) {
      if (it.x === null || it.y === null) continue;
      for (const [dx, dy] of getRotatedCells(it.kind, it.rotation)) {
        cellOwner.set(`${it.x + dx},${it.y + dy}`, it);
      }
    }

    gridEl.style.gridTemplateColumns = `repeat(${cols}, 44px)`;
    gridEl.innerHTML = '';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = document.createElement('button');
        cell.className = 'cargo-cell';
        const owner = cellOwner.get(`${x},${y}`);
        if (owner) {
          const tpl = ITEM_CATALOG[owner.kind] || ITEM_CATALOG.ammo_pistol;
          const rar = tpl.rarity ? WEAPON_RARITY[tpl.rarity] : null;
          cell.style.background = tpl.color;
          if (rar) cell.style.boxShadow = `inset 0 0 0 2px ${rar.border}`;
          if (owner.id === this.selectedItemId) cell.classList.add('selected');
          if (owner.x === x && owner.y === y) cell.textContent = tpl.icon;
          cell.title = rar ? `${rar.stars}${rar.jpLabel} ${tpl.name}` : tpl.name;
        }
        cell.addEventListener('click', () => {
          if (this.selectedItemId) {
            const sel = inv.items.find((i) => i.id === this.selectedItemId);
            if (sel && owner && owner.id === sel.id) {
              this.selectedItemId = null;
            } else if (sel && inv.moveItem(sel.id, x, y, this.previewRotation)) {
              this.selectedItemId = null;
              this.cb.onInventoryChanged?.();
            } else if (owner) {
              this.selectedItemId = owner.id;
              this.previewRotation = owner.rotation;
            }
          } else if (owner) {
            this.selectedItemId = owner.id;
            this.previewRotation = owner.rotation;
          }
          this.renderInventory(inv, vehicle, combat, faults);
        });
        gridEl.appendChild(cell);
      }
    }

    trayEl.innerHTML = '';
    const trayItems = inv.items.filter((i) => i.x === null || i.y === null);
    if (trayItems.length === 0) {
      trayEl.innerHTML = '<div style="font-size:11px; color:#64748b;">未収納の荷物はありません</div>';
    } else {
      for (const it of trayItems) {
        const tpl = ITEM_CATALOG[it.kind] || ITEM_CATALOG.ammo_pistol;
        const rar = tpl.rarity ? WEAPON_RARITY[tpl.rarity] : null;
        const btn = document.createElement('button');
        btn.className = 'tray-item' + (it.id === this.selectedItemId ? ' selected' : '');
        btn.style.borderColor = rar ? rar.border : tpl.color;
        if (rar) btn.style.color = rar.color;
        btn.textContent = `${rar ? `${rar.stars} ` : ''}${tpl.icon} ${tpl.shortName}`;
        btn.addEventListener('click', () => {
          this.selectedItemId = it.id;
          this.previewRotation = it.rotation;
          this.renderInventory(inv, vehicle, combat, faults);
        });
        trayEl.appendChild(btn);
      }
    }

    const sel = inv.items.find((i) => i.id === this.selectedItemId) ?? null;
    if (sel) {
      const tpl = ITEM_CATALOG[sel.kind] || ITEM_CATALOG.ammo_pistol;
      const rar = tpl.rarity ? WEAPON_RARITY[tpl.rarity] : null;
      const rarBadge = rar
        ? `<span style="display:inline-block; margin-left:6px; padding:1px 6px; font-size:10px; border:1px solid ${rar.border}; background:${rar.bg}; color:${rar.color};">${rar.stars} ${rar.jpLabel}</span>`
        : '';
      infoEl.innerHTML = `
        <div style="font-weight:800; font-size:14px; color:${rar ? rar.color : '#fde68a'};">${tpl.icon} ${tpl.name}${rarBadge}</div>
        <div style="font-size:12px; color:#cbd5e1; margin:4px 0 8px;">${tpl.desc}</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button id="btn-inv-rotate" class="mini-btn">回転 (R / X)</button>
          ${tpl.isWeapon ? '<button id="btn-inv-equip" class="mini-btn accent">🔄 この武器と装備を入れ替える</button>' : ''}
          ${tpl.usable ? '<button id="btn-inv-use" class="mini-btn accent">使用する</button>' : ''}
          <button id="btn-inv-drop" class="mini-btn danger">捨てる</button>
        </div>
      `;
      document.getElementById('btn-inv-equip')?.addEventListener('click', () => {
        this.cb.onSwapWeaponFromCargo?.(sel.id);
        this.selectedItemId = null;
        this.cb.onInventoryChanged?.();
        this.renderInventory(inv, vehicle, combat, faults);
      });
      document.getElementById('btn-inv-rotate')?.addEventListener('click', () => {
        this.rotateSelectedItem(inv, vehicle, combat, faults);
      });
      document.getElementById('btn-inv-use')?.addEventListener('click', () => {
        this.cb.onUseItem(sel.id);
        this.selectedItemId = null;
        this.cb.onInventoryChanged?.();
        this.renderInventory(inv, vehicle, combat, faults);
      });
      document.getElementById('btn-inv-drop')?.addEventListener('click', () => {
        inv.removeItem(sel.id);
        this.selectedItemId = null;
        this.cb.onInventoryChanged?.();
        this.renderInventory(inv, vehicle, combat, faults);
      });
    } else {
      infoEl.innerHTML = `<div style="font-size:12px; color:#cbd5e1; line-height:1.5;">荷物選択 → マス配置・整理（3D荷台に反映）。<br>燃料: ${Math.round(vehicle.fuel)}% / オイル: ${Math.round(vehicle.oil ?? 100)}% / 耐久: ${Math.round(vehicle.hull)}/${vehicle.maxHull} / 体力: ${Math.round(combat.hp)}/${combat.maxHp}</div>`;
    }

    // Active Junker Mechanical Faults Repair List!
    if (faultSec && faultEl) {
      if (!faults.length) {
        faultSec.classList.add('hidden');
      } else {
        faultSec.classList.remove('hidden');
        faultEl.innerHTML = '';
        for (const f of faults) {
          const def = FAULT_CATALOG[f.id];
          if (!def) continue;
          const chk = inv.canRepairFault(def);
          const row = document.createElement('div');
          row.className = 'upgrade-row';
          row.innerHTML = `
            <div>
              <div class="upg-name" style="color:#fca5a5;">${formatFaultLabel(f)}</div>
              <div class="upg-desc">${def.desc}</div>
            </div>
            <button class="mini-btn ${chk.ok ? 'accent' : ''}" ${chk.ok ? '' : 'disabled'}>
              修理 (${chk.costText})
            </button>
          `;
          row.querySelector('button')?.addEventListener('click', () => {
            this.cb.onRepairFault?.(f.id);
          });
          faultEl.appendChild(row);
        }
      }
    }

    const upgradeDefs = [
      { key: 'armor', title: '装甲板プレート', desc: '車体耐久と被ダメ軽減を強化', lv: inv.upgrades.armor, max: 3 },
      { key: 'engine', title: 'エンジンチューン', desc: '660ccトルク・加速性能を強化', lv: inv.upgrades.engine, max: 3 },
      { key: 'rack', title: '荷台拡張ラック', desc: '荷台グリッドを拡張 (4×4→5×5→6×5)', lv: inv.upgrades.rack, max: 2 },
      { key: 'snorkel', title: '🤿 シュノーケル吸気管', desc: '吸気限界 50cm→95cm（深い冠水でも水没しない）', lv: inv.upgrades.snorkel || 0, max: 1 },
    ];
    upgEl.innerHTML = '';
    for (const u of upgradeDefs) {
      const check = inv.canUpgrade(u.key);
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div>
          <div class="upg-name">${u.title} <span>Lv.${u.lv}/${u.max}</span></div>
          <div class="upg-desc">${u.desc}</div>
        </div>
        <button class="mini-btn ${check.ok ? 'accent' : ''}" ${check.ok ? '' : 'disabled'}>
          ${check.maxed ? 'MAX' : `強化 (${check.costText})`}
        </button>
      `;
      row.querySelector('button')?.addEventListener('click', () => {
        this.cb.onUpgradeTruck(u.key);
        this.cb.onInventoryChanged?.();
        this.renderInventory(inv, vehicle, combat, faults);
      });
      upgEl.appendChild(row);
    }
  }
}

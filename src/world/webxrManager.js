import * as THREE from 'three';

/**
 * WebXR (VR) Manager for K-tora travel — v4.7 Tactile Cockpit Grab Controls
 *
 * Features:
 * - Places VR camera rig & tracked 3D driver hands inside the RHD Kei Truck cab.
 * - Physical GRAB controls (reach out + hold Grip button):
 *   1) Steering Wheel (1-hand or 2-hand real rotation!)
 *   2) 5MT Floor Gear Shifter (real 3D H-pattern 1-2-3-4-5-N-R throws!)
 *   3) Center Handbrake Lever (pull UP = ON, push DOWN = OFF!)
 * - Pedals:
 *   - Right Trigger = Analog Gas (0..100%)
 *   - Left Trigger  = Analog Brake (0..100%)
 *   - Omni-Directional Thumbstick Clutch (0..100%): tilting the Right Thumbstick
 *     in ANY direction (or Left Thumbstick in ANY direction while gripping the wheel)
 *     smoothly modulates the clutch from 0% to 100%!
 * - Full stick/button fallback (Left stick steer when not gripping wheel, A/B shift,
 *   X ignition, Y handbrake, Stick Click = 4WD) + controller haptic pulses.
 */

function buildVrHandMesh(side = 'right') {
  const group = new THREE.Group();
  const gloveMat = new THREE.MeshStandardMaterial({
    color: '#262b33',
    roughness: 0.72,
    metalness: 0.12,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: '#78350f',
    roughness: 0.8,
    metalness: 0.05,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.45,
  });

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.036, 0.092), gloveMat);
  palm.position.set(0, -0.005, 0.02);
  const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.032, 0.068), gloveMat);
  fingers.position.set(0, -0.012, -0.052);
  fingers.rotation.x = 0.25;
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.052), gloveMat);
  thumb.position.set(side === 'right' ? -0.046 : 0.046, -0.006, -0.015);
  thumb.rotation.y = side === 'right' ? 0.35 : -0.35;
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.045, 10), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.005, 0.082);

  // Subtle status ring around palm (cyan = idle, amber = hover grabbable, emerald = grabbing!)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.0045, 8, 20), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.0, -0.01);

  group.add(palm, fingers, thumb, cuff, ring);
  return { group, fingers, ringMat };
}

function pulseHaptic(gp, intensity = 0.4, durationMs = 40) {
  try {
    const act = gp?.hapticActuators?.[0];
    if (act && typeof act.pulse === 'function') {
      act.pulse(intensity, durationMs);
    }
  } catch {
    // ignore unsupported haptics
  }
}

function wrapAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class WebXrManager {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.renderer.xr.enabled = true;

    // VR Rig carries the camera + tracked 3D hands in VR mode so they ride inside the Kei Truck cab
    this.vrRig = new THREE.Group();
    this.vrRig.name = 'WebXRCameraRig';
    this.scene.add(this.vrRig);

    this.supported = false;
    this.active = false;
    this.session = null;
    this.prevButtons = {};
    this.onStateChange = null;

    // Physical cockpit grab state & user customization prefs
    this.vrPrefs = {
      shiftStyle: 'hybrid', // 'hybrid' (3D H-shifter + A/B) | 'buttons' (A/B one-button only)
      steerStyle: 'hybrid', // 'hybrid' (3D wheel grab + stick) | 'stick' (stick only)
      reloadStyle: 'auto',  // 'auto' (one-button B/Y) | 'manual' (B/Y open -> chest ammo grab -> B/Y close)
    };
    this.vrGrabSteer = 0; // -1 (right) .. +1 (left), matching game steer convention
    this.vrGrabbingWheel = false;

    // VR On-Foot Chest Holster (1 weapon slot) + Manual Reload Chest Ammo Pouch
    this.chestHolster = new THREE.Group();
    const holsterPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.09, 0.045),
      new THREE.MeshStandardMaterial({ color: '#422006', roughness: 0.85, metalness: 0.08 })
    );
    const holsterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.006, 8, 20),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.55 })
    );
    this.chestHolster.add(holsterPlate, holsterRing);
    this.chestHolster.visible = false;
    this.vrRig.add(this.chestHolster);

    this.chestAmmoProp = new THREE.Group();
    const ammoBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.062, 10),
      new THREE.MeshStandardMaterial({ color: '#e6be53', roughness: 0.25, metalness: 0.9 })
    );
    const ammoGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.005, 8, 16),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85 })
    );
    this.chestAmmoProp.add(ammoBody, ammoGlow);
    this.chestAmmoProp.visible = false;
    this.vrRig.add(this.chestAmmoProp);

    this.gunHand = null; // 'left' | 'right' | null (null = weapon stowed in chest holster)
    this.holdingAmmoHand = null; // off-hand grabbing manual reload ammo from chest pouch
    this.vrTwoHanded = false;

    this.hands = [0, 1].map((idx) => {
      const ctrl = this.renderer.xr.getController(idx);
      const mesh = buildVrHandMesh(idx === 0 ? 'left' : 'right');
      mesh.group.visible = false;
      ctrl.add(mesh.group);
      this.vrRig.add(ctrl);

      const state = {
        idx,
        ctrl,
        mesh,
        handedness: idx === 0 ? 'left' : 'right',
        connected: false,
        grabTarget: null, // 'wheel' | 'shifter' | 'handbrake' | 'door' | 'radio' | null
        lastWheelAngle: 0,
        hbStartY: 0,
        hbTriggered: false,
        doorHoldTime: 0,
        doorTriggered: false,
        radioTriggered: false,
        lastShiftedGear: null,
      };
      ctrl.addEventListener('connected', (e) => {
        state.connected = true;
        if (e.data?.handedness === 'left' || e.data?.handedness === 'right') {
          state.handedness = e.data.handedness;
        }
        state.mesh.group.visible = this.active;
      });
      ctrl.addEventListener('disconnected', () => {
        state.connected = false;
        state.grabTarget = null;
        if (this.gunHand === state.handedness) this.gunHand = null;
        if (this.holdingAmmoHand === state.handedness) this.holdingAmmoHand = null;
        state.mesh.group.visible = false;
      });
      return state;
    });

    // Scratch vectors/quats to avoid per-frame allocations
    this._tmpWorld = new THREE.Vector3();
    this._tmpLocal = new THREE.Vector3();
    this._tmpAnchor = new THREE.Vector3();
    this._tmpWorld2 = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpMat = new THREE.Matrix4();
  }

  async checkSupport() {
    try {
      if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
        this.supported = await navigator.xr.isSessionSupported('immersive-vr');
      } else {
        this.supported = false;
      }
    } catch {
      this.supported = false;
    }
    return this.supported;
  }

  async toggleVr() {
    if (this.active && this.session) {
      await this.session.end();
      return false;
    }
    if (!navigator.xr) {
      return false;
    }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      this.session = session;
      this.active = true;
      this.vrGrabSteer = 0;

      // Move camera into VR rig & show VR driver hands
      this.scene.remove(this.camera);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.vrRig.add(this.camera);
      for (const h of this.hands) {
        h.grabTarget = null;
        h.mesh.group.visible = h.connected;
      }

      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(session);

      session.addEventListener('end', () => {
        this.active = false;
        this.session = null;
        this.vrGrabbingWheel = false;
        for (const h of this.hands) {
          h.grabTarget = null;
          h.mesh.group.visible = false;
        }
        this.vrRig.remove(this.camera);
        this.scene.add(this.camera);
        if (this.onStateChange) this.onStateChange(false);
      });

      if (this.onStateChange) this.onStateChange(true);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Aligns the VR rig to the Kei Truck's right-hand driver seat or on-foot position.
   */
  syncRigToSeat(truckRoot, onFootPos = null) {
    if (!this.active) return;
    if (onFootPos) {
      this.vrRig.position.set(onFootPos.x, onFootPos.y - 0.15, onFootPos.z);
      this.vrRig.rotation.set(0, onFootPos.yaw, 0);
      return;
    }
    truckRoot.updateMatrixWorld();
    const localSeat = new THREE.Vector3(0.32, 1.18, -0.38);
    const worldSeat = localSeat.applyMatrix4(truckRoot.matrixWorld);
    this.vrRig.position.copy(worldSeat);
    this.vrRig.quaternion.copy(truckRoot.quaternion);
  }

  setVrPrefs(prefs) {
    if (!prefs) return;
    if (prefs.shiftStyle === 'hybrid' || prefs.shiftStyle === 'buttons') {
      this.vrPrefs.shiftStyle = prefs.shiftStyle;
    }
    if (prefs.steerStyle === 'hybrid' || prefs.steerStyle === 'stick') {
      this.vrPrefs.steerStyle = prefs.steerStyle;
    }
    if (prefs.reloadStyle === 'auto' || prefs.reloadStyle === 'manual') {
      this.vrPrefs.reloadStyle = prefs.reloadStyle;
    }
  }

  /**
   * Evaluates 3D physical cockpit grabs (Steering Wheel, 5MT H-Shifter, Handbrake,
   * Driver Door Handle, Cassette Radio Deck) alongside Trigger Gas/Brake,
   * Omni-Directional Thumbstick Clutch, and Button fallbacks.
   */
  pollXrControllers(callbacks, truckRig = null, dt = 0.016) {
    const out = { steer: 0, gas: null, brake: null, clutch: null, isGrabSteer: false };
    if (!this.active || !this.session) return out;

    const justPressed = (key, pressed) => {
      const prev = Boolean(this.prevButtons[key]);
      this.prevButtons[key] = Boolean(pressed);
      return Boolean(pressed) && !prev;
    };

    // Map live XR inputSources by handedness
    const gpByHand = { left: null, right: null };
    for (const src of this.session.inputSources) {
      if (src.gamepad && (src.handedness === 'left' || src.handedness === 'right')) {
        gpByHand[src.handedness] = src.gamepad;
      }
    }

    // --- 1. Physical 3D Cockpit Grab Interactions (Wheel / H-Shifter / Handbrake / Door / Radio) ---
    let wheelDeltaSum = 0;
    let wheelHandCount = 0;
    const allowWheelGrab = this.vrPrefs.steerStyle !== 'stick';
    const allowShifterGrab = this.vrPrefs.shiftStyle !== 'buttons';

    if (truckRig?.root) {
      truckRig.root.updateMatrixWorld(true);
      this.vrRig.updateMatrixWorld(true);

      // Anchor centers in truck-local space (matches keiTruckModel.js & worldBuilder.js!)
      const wheelCenter = new THREE.Vector3(0.33, 1.04, -0.84);
      const shifterCenter = new THREE.Vector3(0.04, 0.87, -0.78);
      const handbrakeCenter = new THREE.Vector3(0.06, 0.72, -0.52);
      const doorCenter = new THREE.Vector3(0.65, 0.92, -0.68);
      const radioCenter = new THREE.Vector3(-0.02, 0.95, -0.975);

      for (const h of this.hands) {
        if (!h.connected) continue;
        const gp = gpByHand[h.handedness];
        const gripVal = gp?.buttons?.[1]?.value ?? 0;
        const trigVal = gp?.buttons?.[0]?.value ?? 0;
        const gripping = gripVal > 0.55;

        // Animate fingers curling when squeezing grip
        h.mesh.fingers.rotation.x = gripping ? 0.95 : 0.25;

        // Get hand position in truck-local coordinates
        h.ctrl.getWorldPosition(this._tmpWorld);
        this._tmpLocal.copy(this._tmpWorld);
        truckRig.root.worldToLocal(this._tmpLocal);

        const dWheel = allowWheelGrab ? this._tmpLocal.distanceTo(wheelCenter) : 99;
        const dShift = allowShifterGrab ? this._tmpLocal.distanceTo(shifterCenter) : 99;
        const dHb = this._tmpLocal.distanceTo(handbrakeCenter);
        const dDoor = this._tmpLocal.distanceTo(doorCenter);
        const dRadio = this._tmpLocal.distanceTo(radioCenter);

        // Find nearest grabbable within ergonomic VR reach
        let hover = null;
        let bestDist = Infinity;
        if (dWheel < 0.28 && dWheel < bestDist) { hover = 'wheel'; bestDist = dWheel; }
        if (dShift < 0.22 && dShift < bestDist) { hover = 'shifter'; bestDist = dShift; }
        if (dHb < 0.22 && dHb < bestDist) { hover = 'handbrake'; bestDist = dHb; }
        if (dDoor < 0.24 && dDoor < bestDist) { hover = 'door'; bestDist = dDoor; }
        if (dRadio < 0.20 && dRadio < bestDist) { hover = 'radio'; bestDist = dRadio; }

        // Radio deck can be tapped with EITHER Grip OR Trigger!
        const activating = hover === 'radio' ? (gripping || trigVal > 0.55) : gripping;

        if (!activating) {
          h.grabTarget = null;
          h.hbTriggered = false;
          h.doorHoldTime = 0;
          h.doorTriggered = false;
          h.radioTriggered = false;
          h.lastShiftedGear = null;
          h.mesh.ringMat.color.set(hover ? '#f59e0b' : '#38bdf8');
          h.mesh.ringMat.opacity = hover ? 0.85 : 0.35;
          continue;
        }

        // Start grab if just squeezed near a control
        if (!h.grabTarget && hover) {
          h.grabTarget = hover;
          pulseHaptic(gp, 0.45, 35);
          if (hover === 'wheel') {
            h.lastWheelAngle = Math.atan2(this._tmpLocal.y - wheelCenter.y, this._tmpLocal.x - wheelCenter.x);
          } else if (hover === 'handbrake') {
            h.hbStartY = this._tmpLocal.y;
            h.hbTriggered = false;
          } else if (hover === 'door') {
            h.doorHoldTime = 0;
            h.doorTriggered = false;
          } else if (hover === 'radio') {
            h.radioTriggered = false;
          } else if (hover === 'shifter') {
            h.lastShiftedGear = null;
          }
        }

        if (h.grabTarget) {
          h.mesh.ringMat.color.set('#22c55e');
          h.mesh.ringMat.opacity = 0.95;

          if (h.grabTarget === 'wheel') {
            const ang = Math.atan2(this._tmpLocal.y - wheelCenter.y, this._tmpLocal.x - wheelCenter.x);
            const delta = wrapAngleDelta(ang - h.lastWheelAngle);
            h.lastWheelAngle = ang;
            wheelDeltaSum += delta;
            wheelHandCount++;
          } else if (h.grabTarget === 'shifter') {
            const dx = this._tmpLocal.x - shifterCenter.x;
            const dz = this._tmpLocal.z - shifterCenter.z;
            let targetGear = null;
            if (Math.abs(dz) <= 0.032) {
              targetGear = 0; // Neutral
            } else if (dz < -0.048) {
              targetGear = dx < -0.042 ? 1 : dx > 0.042 ? 5 : 3;
            } else if (dz > 0.048) {
              targetGear = dx < -0.042 ? 2 : dx > 0.042 ? -1 : 4;
            }
            if (targetGear !== null && targetGear !== h.lastShiftedGear) {
              h.lastShiftedGear = targetGear;
              const ok = callbacks.onSelectGear?.(targetGear);
              pulseHaptic(gp, ok ? 0.55 : 0.9, ok ? 45 : 95);
            }
          } else if (h.grabTarget === 'handbrake' && !h.hbTriggered) {
            const dy = this._tmpLocal.y - h.hbStartY;
            if (dy > 0.06) {
              h.hbTriggered = true;
              callbacks.onSetHandbrake?.(true);
              pulseHaptic(gp, 0.7, 65);
            } else if (dy < -0.06) {
              h.hbTriggered = true;
              callbacks.onSetHandbrake?.(false);
              pulseHaptic(gp, 0.5, 45);
            }
          } else if (h.grabTarget === 'door' && !h.doorTriggered) {
            // Grip & hold right door handle for 0.35s to unlatch and dismount!
            h.doorHoldTime += dt;
            if (h.doorHoldTime >= 0.35) {
              h.doorTriggered = true;
              pulseHaptic(gp, 0.75, 80);
              callbacks.onDismount?.();
            }
          } else if (h.grabTarget === 'radio' && !h.radioTriggered) {
            h.radioTriggered = true;
            pulseHaptic(gp, 0.5, 40);
            callbacks.onCycleRadio?.();
          }
        } else {
          h.mesh.ringMat.color.set('#38bdf8');
          h.mesh.ringMat.opacity = 0.35;
        }
      }
    }

    this.vrGrabbingWheel = wheelHandCount > 0;
    if (wheelHandCount > 0) {
      const avgDelta = wheelDeltaSum / wheelHandCount;
      this.vrGrabSteer = Math.max(-1, Math.min(1, this.vrGrabSteer + avgDelta / 1.4));
      out.steer = this.vrGrabSteer;
      out.isGrabSteer = true;
    } else {
      this.vrGrabSteer *= 0.85;
      if (Math.abs(this.vrGrabSteer) < 0.01) this.vrGrabSteer = 0;
    }

    // --- 2. Triggers (Gas/Brake), Omni-Directional Thumbstick Clutch, and Button Fallbacks ---
    let stickClutchMax = 0;

    for (const [hand, gp] of Object.entries(gpByHand)) {
      if (!gp) continue;
      const rawX = gp.axes[2] ?? gp.axes[0] ?? 0;
      const rawY = gp.axes[3] ?? gp.axes[1] ?? 0;
      const axX = Math.abs(rawX) > 0.14 ? rawX : 0;
      const stickMag = Math.min(1, Math.hypot(rawX, rawY));
      const omniClutch = stickMag > 0.10 ? Math.min(1, (stickMag - 0.10) / 0.86) : 0;

      const trigger = gp.buttons[0]?.value ?? 0;
      const grip = gp.buttons[1]?.value ?? 0;
      const stickClick = Boolean(gp.buttons[3]?.pressed);
      const btnA = Boolean(gp.buttons[4]?.pressed);
      const btnB = Boolean(gp.buttons[5]?.pressed);

      if (hand === 'left') {
        if (trigger > 0.05) out.brake = trigger;
        if (!this.vrGrabbingWheel && axX !== 0) {
          out.steer = -axX;
        }
        if (this.vrGrabbingWheel && omniClutch > 0) {
          stickClutchMax = Math.max(stickClutchMax, omniClutch);
        } else if (!this.vrGrabbingWheel && grip > 0.08 && !this.hands.some((h) => h.handedness === 'left' && h.grabTarget)) {
          stickClutchMax = Math.max(stickClutchMax, grip);
        }
        if (justPressed('L_A', btnA)) callbacks.onIgnition?.();
        if (justPressed('L_B', btnB)) callbacks.onHandbrake?.();
        if (justPressed('L_STICK', stickClick)) callbacks.onToggle4WD?.();
      } else if (hand === 'right') {
        if (trigger > 0.05) out.gas = trigger;
        if (omniClutch > 0) {
          stickClutchMax = Math.max(stickClutchMax, omniClutch);
        }
        if (justPressed('R_A', btnA)) callbacks.onShiftUp?.();
        if (justPressed('R_B', btnB)) callbacks.onShiftDown?.();
        if (justPressed('R_STICK', stickClick)) callbacks.onToggle4WD?.();
      }
    }

    if (stickClutchMax > 0.02) {
      out.clutch = stickClutchMax;
    }

    return out;
  }

  /**
   * Tactile VR On-Foot Gunplay (v5.0):
   * - NO ADS in VR (true physical hand aiming!)
   * - Single weapon stowed in Chest Holster: reach & hold Grip to draw; release Grip to auto-holster.
   * - 1-handed (Revolver): bringing off-hand close to gun hand reduces sway & recoil!
   * - 2-handed (Shotgun / Rifle): gripping the front half (forend) with off-hand aims 2-handed & cuts recoil!
   * - Reload button: B (right hand) or Y (left hand) on the gun-holding hand.
   *   - Auto mode: one-button reload.
   *   - Manual mode: B/Y opens & ejects -> grab glowing ammo from Chest Pouch with off-hand (Grip or Trigger)
   *     -> bring to cylinder/chamber to load -> press B/Y again to close & ready!
   */
  pollXrOnFoot(callbacks, weaponView, weaponId = 'revolver', manualReloadState = 'idle') {
    const out = {
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
      gunDrawn: false,
      twoHanded: false,
      gunWorldPos: null,
      gunWorldQuat: null,
    };
    if (!this.active || !this.session) {
      this.chestHolster.visible = false;
      this.chestAmmoProp.visible = false;
      return out;
    }

    const justPressed = (key, pressed) => {
      const prev = Boolean(this.prevButtons[key]);
      this.prevButtons[key] = Boolean(pressed);
      return Boolean(pressed) && !prev;
    };

    // Position Chest Holster right below headset (yaw-aligned chest front)
    this.chestHolster.visible = true;
    const headPos = this.camera.position;
    const headEuler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    const yaw = headEuler.y;
    const chestX = headPos.x - Math.sin(yaw) * 0.16;
    const chestY = headPos.y - 0.34;
    const chestZ = headPos.z - Math.cos(yaw) * 0.16;
    this.chestHolster.position.set(chestX, chestY, chestZ);
    this.chestHolster.rotation.set(0, yaw, 0);

    // Map live XR gamepads & hands
    const gpByHand = { left: null, right: null };
    for (const src of this.session.inputSources) {
      if (src.gamepad && (src.handedness === 'left' || src.handedness === 'right')) {
        gpByHand[src.handedness] = src.gamepad;
      }
    }
    const handObj = {
      left: this.hands.find((h) => h.handedness === 'left') || null,
      right: this.hands.find((h) => h.handedness === 'right') || null,
    };

    // Movement & Turn sticks + Interact/Board on A
    for (const [side, gp] of Object.entries(gpByHand)) {
      if (!gp) continue;
      const rawX = gp.axes[2] ?? gp.axes[0] ?? 0;
      const rawY = gp.axes[3] ?? gp.axes[1] ?? 0;
      const axX = Math.abs(rawX) > 0.14 ? rawX : 0;
      const axY = Math.abs(rawY) > 0.14 ? rawY : 0;
      const btnA = Boolean(gp.buttons[4]?.pressed);
      if (side === 'left') {
        out.moveX = axX;
        out.moveY = -axY;
      } else if (side === 'right') {
        out.lookX = axX;
        out.lookY = axY;
        if (justPressed('OF_RA', btnA)) callbacks.onInteractOrBoard?.();
      }
    }

    this.vrRig.updateMatrixWorld(true);
    const holsterWorld = new THREE.Vector3();
    this.chestHolster.getWorldPosition(holsterWorld);

    // 1. Check Grip-Hold Draw / Auto-Holster
    if (this.gunHand) {
      const gp = gpByHand[this.gunHand];
      const gripping = (gp?.buttons?.[1]?.value ?? 0) > 0.45;
      if (!gripping) {
        // Released grip -> auto-return to Chest Holster!
        this.gunHand = null;
        this.vrTwoHanded = false;
        this.holdingAmmoHand = null;
        pulseHaptic(gp, 0.3, 30);
      }
    }
    if (!this.gunHand) {
      for (const side of ['right', 'left']) {
        const h = handObj[side];
        const gp = gpByHand[side];
        if (!h || !h.connected || !gp) continue;
        const gripping = (gp.buttons?.[1]?.value ?? 0) > 0.55;
        h.ctrl.getWorldPosition(this._tmpWorld);
        const dHolster = this._tmpWorld.distanceTo(holsterWorld);
        h.mesh.ringMat.color.set(dHolster < 0.26 ? '#f59e0b' : '#38bdf8');
        h.mesh.ringMat.opacity = dHolster < 0.26 ? 0.9 : 0.35;
        if (gripping && dHolster < 0.26) {
          this.gunHand = side;
          pulseHaptic(gp, 0.55, 45);
          break;
        }
      }
    }

    // 2. If Gun is Drawn: Aiming, Two-Handed Stabilization / Forend Grip, Firing & Reloading!
    if (this.gunHand && handObj[this.gunHand]) {
      out.gunDrawn = true;
      const gHand = handObj[this.gunHand];
      const gGp = gpByHand[this.gunHand];
      const offSide = this.gunHand === 'right' ? 'left' : 'right';
      const oHand = handObj[offSide];
      const oGp = gpByHand[offSide];

      gHand.mesh.fingers.rotation.x = 0.95;
      gHand.mesh.ringMat.color.set('#22c55e');
      gHand.mesh.ringMat.opacity = 0.9;

      gHand.ctrl.getWorldPosition(this._tmpWorld);
      gHand.ctrl.getWorldQuaternion(this._tmpQuat);

      const isLongGun = weaponId === 'shotgun' || weaponId === 'rifle';
      let twoHanded = false;

      if (oHand && oHand.connected && oGp && manualReloadState === 'idle') {
        oHand.ctrl.getWorldPosition(this._tmpWorld2);
        const offGripping = (oGp.buttons?.[1]?.value ?? 0) > 0.55;
        if (!isLongGun) {
          // 1-handed Revolver: bringing off-hand close to gun hand stabilizes sway & recoil!
          const dHands = this._tmpWorld2.distanceTo(this._tmpWorld);
          if (dHands < 0.22) {
            twoHanded = true;
            oHand.mesh.ringMat.color.set('#22c55e');
            oHand.mesh.ringMat.opacity = 0.9;
          } else {
            oHand.mesh.ringMat.color.set('#38bdf8');
            oHand.mesh.ringMat.opacity = 0.35;
          }
        } else {
          // 2-handed Shotgun / Rifle: gripping front half (forend) locks two-handed aim!
          const gunFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this._tmpQuat);
          const forendWorld = this._tmpWorld.clone().addScaledVector(gunFwd, 0.26);
          const dForend = this._tmpWorld2.distanceTo(forendWorld);
          if (dForend < 0.24 && offGripping) {
            twoHanded = true;
            oHand.mesh.fingers.rotation.x = 0.95;
            oHand.mesh.ringMat.color.set('#22c55e');
            oHand.mesh.ringMat.opacity = 0.95;
            // Align weapon barrel cleanly along the two-hand vector (rear hand -> front hand)!
            const aimDir = this._tmpWorld2.clone().sub(this._tmpWorld);
            if (aimDir.lengthSq() > 0.01) {
              const upRef = new THREE.Vector3(0, 1, 0).applyQuaternion(this._tmpQuat);
              this._tmpMat.lookAt(this._tmpWorld, this._tmpWorld2, upRef);
              this._tmpQuat.setFromRotationMatrix(this._tmpMat);
            }
          } else {
            oHand.mesh.ringMat.color.set(dForend < 0.24 ? '#f59e0b' : '#38bdf8');
            oHand.mesh.ringMat.opacity = dForend < 0.24 ? 0.85 : 0.35;
          }
        }
      }

      this.vrTwoHanded = twoHanded;
      out.twoHanded = twoHanded;
      out.gunWorldPos = this._tmpWorld.clone();
      out.gunWorldQuat = this._tmpQuat.clone();

      // Reload button: B (right hand) or Y (left hand) -> buttons[5] on the gun-holding hand!
      const reloadBtnPressed = Boolean(gGp?.buttons?.[5]?.pressed);
      if (justPressed(`OF_REL_${this.gunHand}`, reloadBtnPressed)) {
        if (this.vrPrefs.reloadStyle === 'manual') {
          if (manualReloadState === 'idle') {
            pulseHaptic(gGp, 0.55, 50);
            callbacks.onManualReloadOpen?.();
          } else if (manualReloadState === 'need_close') {
            pulseHaptic(gGp, 0.65, 60);
            callbacks.onManualReloadClose?.();
          }
        } else {
          callbacks.onReloadAuto?.();
        }
      }

      // Manual Reload Chest Ammo Pouch & Physical Insert into Cylinder/Chamber!
      if (manualReloadState === 'need_ammo') {
        this.chestAmmoProp.visible = true;
        if (this.holdingAmmoHand && handObj[this.holdingAmmoHand]) {
          const ah = handObj[this.holdingAmmoHand];
          const aGp = gpByHand[this.holdingAmmoHand];
          const stillHolding = ((aGp?.buttons?.[1]?.value ?? 0) > 0.45) || ((aGp?.buttons?.[0]?.value ?? 0) > 0.45);
          if (!stillHolding) {
            this.holdingAmmoHand = null;
          } else {
            // Attach ammo prop visually to off-hand!
            ah.ctrl.getWorldPosition(this._tmpWorld2);
            this._tmpLocal.copy(this._tmpWorld2);
            this.vrRig.worldToLocal(this._tmpLocal);
            this.chestAmmoProp.position.copy(this._tmpLocal);
            // Bring ammo close to gun's chamber/cylinder -> LOAD!
            if (this._tmpWorld2.distanceTo(this._tmpWorld) < 0.22) {
              this.holdingAmmoHand = null;
              this.chestAmmoProp.visible = false;
              pulseHaptic(aGp, 0.65, 55);
              pulseHaptic(gGp, 0.55, 45);
              callbacks.onManualReloadInsert?.();
            }
          }
        } else {
          // Rest glowing ammo prop beside chest holster so off-hand can grab it
          const pouchX = chestX + Math.cos(yaw) * 0.14;
          const pouchZ = chestZ - Math.sin(yaw) * 0.14;
          this.chestAmmoProp.position.set(pouchX, chestY + 0.02, pouchZ);
          this.chestAmmoProp.rotation.y += 0.05;

          if (oHand && oHand.connected && oGp) {
            const grabAmmo = ((oGp.buttons?.[1]?.value ?? 0) > 0.50) || ((oGp.buttons?.[0]?.value ?? 0) > 0.50);
            oHand.ctrl.getWorldPosition(this._tmpWorld2);
            const pouchWorld = new THREE.Vector3();
            this.chestAmmoProp.getWorldPosition(pouchWorld);
            if (this._tmpWorld2.distanceTo(pouchWorld) < 0.24 && grabAmmo) {
              this.holdingAmmoHand = offSide;
              pulseHaptic(oGp, 0.5, 40);
            }
          }
        }
      } else {
        this.chestAmmoProp.visible = false;
        this.holdingAmmoHand = null;
      }

      // Fire weapon with Trigger on gun-holding hand (only when not open for manual reload!)
      const fireTrig = (gGp?.buttons?.[0]?.value ?? 0) > 0.50;
      if (justPressed(`OF_FIRE_${this.gunHand}`, fireTrig) && manualReloadState === 'idle') {
        pulseHaptic(gGp, twoHanded ? 0.55 : 0.85, twoHanded ? 45 : 70);
        callbacks.onFire?.();
      }
    } else {
      // Stowed in Chest Holster!
      this.chestAmmoProp.visible = false;
      this.holdingAmmoHand = null;
      out.gunWorldPos = holsterWorld.clone();
      out.gunWorldQuat = this.chestHolster.getWorldQuaternion(new THREE.Quaternion());
    }

    return out;
  }
}

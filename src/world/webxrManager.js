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

    // Physical cockpit grab state
    this.vrGrabSteer = 0; // -1 (right) .. +1 (left), matching game steer convention
    this.vrGrabbingWheel = false;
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
        grabTarget: null, // 'wheel' | 'shifter' | 'handbrake' | null
        lastWheelAngle: 0,
        hbStartY: 0,
        hbTriggered: false,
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
        state.mesh.group.visible = false;
      });
      return state;
    });

    // Scratch vectors to avoid per-frame allocations
    this._tmpWorld = new THREE.Vector3();
    this._tmpLocal = new THREE.Vector3();
    this._tmpAnchor = new THREE.Vector3();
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

  /**
   * Evaluates 3D physical cockpit grabs (Steering Wheel, 5MT H-Shifter, Handbrake)
   * alongside Trigger Gas/Brake, Omni-Directional Thumbstick Clutch, and Button fallbacks.
   */
  pollXrControllers(callbacks, truckRig = null) {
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

    // --- 1. Physical 3D Cockpit Grab Interactions (Wheel / H-Shifter / Handbrake) ---
    let wheelDeltaSum = 0;
    let wheelHandCount = 0;

    if (truckRig?.root) {
      truckRig.root.updateMatrixWorld(true);
      this.vrRig.updateMatrixWorld(true);

      // Anchor centers in truck-local space (matches keiTruckModel.js & worldBuilder.js!)
      const wheelCenter = new THREE.Vector3(0.33, 1.04, -0.84);
      const shifterCenter = new THREE.Vector3(0.04, 0.87, -0.78);
      const handbrakeCenter = new THREE.Vector3(0.06, 0.72, -0.52);

      for (const h of this.hands) {
        if (!h.connected) continue;
        const gp = gpByHand[h.handedness];
        const gripVal = gp?.buttons?.[1]?.value ?? 0;
        const gripping = gripVal > 0.55;

        // Animate fingers curling when squeezing grip
        h.mesh.fingers.rotation.x = gripping ? 0.95 : 0.25;

        // Get hand position in truck-local coordinates
        h.ctrl.getWorldPosition(this._tmpWorld);
        this._tmpLocal.copy(this._tmpWorld);
        truckRig.root.worldToLocal(this._tmpLocal);

        const dWheel = this._tmpLocal.distanceTo(wheelCenter);
        const dShift = this._tmpLocal.distanceTo(shifterCenter);
        const dHb = this._tmpLocal.distanceTo(handbrakeCenter);

        // Find nearest grabbable within generous ergonomic VR reach
        let hover = null;
        let bestDist = Infinity;
        if (dWheel < 0.28 && dWheel < bestDist) { hover = 'wheel'; bestDist = dWheel; }
        if (dShift < 0.22 && dShift < bestDist) { hover = 'shifter'; bestDist = dShift; }
        if (dHb < 0.22 && dHb < bestDist) { hover = 'handbrake'; bestDist = dHb; }

        if (!gripping) {
          h.grabTarget = null;
          h.hbTriggered = false;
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
            // Looking toward -Z: counter-clockwise (+delta) turns truck LEFT (+steer)
            wheelDeltaSum += delta;
            wheelHandCount++;
          } else if (h.grabTarget === 'shifter') {
            // Real 3D H-Pattern gate around shifterCenter (0.04, 0.87, -0.78)
            // Truck local: +X = driver right, -X = driver left; -Z = forward, +Z = backward
            const dx = this._tmpLocal.x - shifterCenter.x;
            const dz = this._tmpLocal.z - shifterCenter.z;
            let targetGear = null;
            if (Math.abs(dz) <= 0.032) {
              targetGear = 0; // Neutral
            } else if (dz < -0.048) {
              // Top row: 1 (left), 3 (center), 5 (right)
              targetGear = dx < -0.042 ? 1 : dx > 0.042 ? 5 : 3;
            } else if (dz > 0.048) {
              // Bottom row: 2 (left), 4 (center), R (right)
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
      // Full lock (-1..+1) across ~±1.4 rad (±80° ergonomic VR hand turn)
      this.vrGrabSteer = Math.max(-1, Math.min(1, this.vrGrabSteer + avgDelta / 1.4));
      out.steer = this.vrGrabSteer;
      out.isGrabSteer = true;
    } else {
      // Gently self-center virtual grab wheel when released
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
          out.steer = -axX; // Fallback stick steering when hands aren't gripping the wheel
        }
        // When gripping the wheel, Left Stick in ANY direction also acts as smooth analog clutch!
        if (this.vrGrabbingWheel && omniClutch > 0) {
          stickClutchMax = Math.max(stickClutchMax, omniClutch);
        } else if (!this.vrGrabbingWheel && grip > 0.08 && !this.hands.some((h) => h.handedness === 'left' && h.grabTarget)) {
          // Left Grip still works as clutch when not grabbing any 3D cab control
          stickClutchMax = Math.max(stickClutchMax, grip);
        }
        if (justPressed('L_A', btnA)) callbacks.onIgnition?.();
        if (justPressed('L_B', btnB)) callbacks.onHandbrake?.();
        if (justPressed('L_STICK', stickClick)) callbacks.onToggle4WD?.();
      } else if (hand === 'right') {
        if (trigger > 0.05) out.gas = trigger;
        // Right Stick in ANY direction (omni-directional magnitude!) = 0..100% smooth analog clutch!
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
}

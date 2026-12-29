import * as THREE from 'three';

/**
 * WebXR (VR) Manager for K-tora travel
 *
 * Places the VR camera rig inside the RHD Kei Truck driver seat so Meta Quest / PCVR
 * players can look around the 3D cockpit, analog gauges, and Haruka in stereoscopic VR,
 * and drive using XR controllers (thumbsticks + analog triggers + grips).
 */
export class WebXrManager {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.renderer.xr.enabled = true;

    // VR Rig carries the camera in VR mode so the headset tracks freely relative to the driver seat
    this.vrRig = new THREE.Group();
    this.vrRig.name = 'WebXRCameraRig';
    this.scene.add(this.vrRig);

    this.supported = false;
    this.active = false;
    this.session = null;
    this.prevButtons = {};
    this.onStateChange = null;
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

      // Move camera into VR rig
      this.scene.remove(this.camera);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.vrRig.add(this.camera);

      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(session);

      session.addEventListener('end', () => {
        this.active = false;
        this.session = null;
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
   * Reads Meta Quest / PCVR controller inputs from active WebXR session.
   */
  pollXrControllers(callbacks) {
    const out = { steer: 0, gas: null, brake: null, clutch: null };
    if (!this.active || !this.session) return out;

    const justPressed = (key, pressed) => {
      const prev = Boolean(this.prevButtons[key]);
      this.prevButtons[key] = Boolean(pressed);
      return Boolean(pressed) && !prev;
    };

    for (const src of this.session.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const hand = src.handedness;
      const axX = Math.abs(gp.axes[2] ?? gp.axes[0] ?? 0) > 0.14 ? (gp.axes[2] ?? gp.axes[0] ?? 0) : 0;
      const axY = Math.abs(gp.axes[3] ?? gp.axes[1] ?? 0) > 0.14 ? (gp.axes[3] ?? gp.axes[1] ?? 0) : 0;
      const trigger = gp.buttons[0]?.value ?? 0;
      const grip = gp.buttons[1]?.value ?? 0;
      const btnA = Boolean(gp.buttons[4]?.pressed);
      const btnB = Boolean(gp.buttons[5]?.pressed);

      if (hand === 'left') {
        out.steer = -axX;
        if (trigger > 0.05) out.brake = trigger;
        if (grip > 0.05) out.clutch = Math.max(out.clutch ?? 0, grip);
        if (justPressed('L_A', btnA)) callbacks.onIgnition?.();
        if (justPressed('L_B', btnB)) callbacks.onHandbrake?.();
      } else if (hand === 'right') {
        if (trigger > 0.05) out.gas = trigger;
        if (axY > 0.08) out.clutch = Math.max(out.clutch ?? 0, Math.min(1, axY));
        if (justPressed('R_A', btnA)) callbacks.onShiftUp?.();
        if (justPressed('R_B', btnB)) callbacks.onShiftDown?.();
      }
    }
    return out;
  }
}

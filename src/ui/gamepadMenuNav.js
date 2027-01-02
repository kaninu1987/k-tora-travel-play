/**
 * 100% Gamepad Full-UI Spatial Navigator (v6.0)
 *
 * Allows completing EVERY single screen & menu purely with a Gamepad / Steam Deck (zero mouse needed!):
 *  - Title Screen, Route Selection, Merchant Shop (Buy/Sell/Fault Repair), Cargo Bed Grid & Upgrades,
 *    Story Dialogue Choices, Tips Archive, Control Settings, Fog-of-War Map Modal, and End Screen.
 *
 * Controls:
 *  - D-Pad / Left Stick : 2D spatial focus movement
 *  - A (btn 0)          : Confirm / Click focused button or grid cell
 *  - B (btn 1)          : Back / Close active modal (or cancel selection)
 *  - X (btn 2)          : Aux action (Rotate selected item in Cargo Bed!)
 *  - LB / RB (btn 4/5)  : Jump between sections (e.g. Buy <-> Sell, Grid <-> Upgrades)
 */

const MENU_CONTAINERS = [
  '#ctrl-modal',
  '#map-modal',
  '#tips-modal',
  '#merchant-modal',
  '#inventory-modal',
  '#story-modal',
  '#encounter-modal',
  '#route-modal',
  '#end-modal',
  '#title-overlay',
];

export class GamepadMenuNavigator {
  constructor() {
    this.focusedEl = null;
    this.activeContainer = null;
    this.prevBtns = {};
    this.dirHoldTimer = 0;
    this.lastDir = null;
    this.repeatReady = true;
  }

  getActiveContainer() {
    for (const sel of MENU_CONTAINERS) {
      const el = document.querySelector(sel);
      if (el && !el.classList.contains('hidden')) {
        return el;
      }
    }
    return null;
  }

  getFocusableElements(container) {
    if (!container) return [];
    const nodes = container.querySelectorAll(
      'button:not(:disabled), .cargo-cell, .tray-item, .route-card, .enc-opt-btn'
    );
    const out = [];
    for (const n of nodes) {
      if (n.offsetParent === null) continue; // hidden or inside hidden parent
      const r = n.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      out.push(n);
    }
    return out;
  }

  clearFocus() {
    if (this.focusedEl) {
      this.focusedEl.classList.remove('gp-focus');
      this.focusedEl = null;
    }
  }

  setFocus(el) {
    if (this.focusedEl === el) return;
    if (this.focusedEl) this.focusedEl.classList.remove('gp-focus');
    this.focusedEl = el || null;
    if (this.focusedEl) {
      this.focusedEl.classList.add('gp-focus');
      try {
        this.focusedEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } catch {
        // ignore scroll errors
      }
    }
  }

  /**
   * Moves focus spatially in direction (dx, dy) among visible elements inside active container.
   */
  moveSpatial(elements, dx, dy) {
    if (!elements.length) return;
    if (!this.focusedEl || !elements.includes(this.focusedEl)) {
      this.setFocus(elements[0]);
      return;
    }
    const curRect = this.focusedEl.getBoundingClientRect();
    const cx = curRect.left + curRect.width * 0.5;
    const cy = curRect.top + curRect.height * 0.5;

    let best = null;
    let bestScore = Infinity;

    for (const el of elements) {
      if (el === this.focusedEl) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width * 0.5;
      const ey = r.top + r.height * 0.5;
      const vx = ex - cx;
      const vy = ey - cy;

      // Primary axis progress must be strictly positive in requested direction
      const primary = vx * dx + vy * dy;
      if (primary <= 4) continue;
      const perp = Math.abs(vx * dy - vy * dx);
      // Prefer closely aligned items along the axis, with gentle cone penalty
      const score = primary + perp * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (best) {
      this.setFocus(best);
    } else {
      // Linear fallback wrap so user is NEVER stuck!
      const idx = elements.indexOf(this.focusedEl);
      const step = dx > 0 || dy > 0 ? 1 : -1;
      const next = elements[(idx + step + elements.length) % elements.length];
      this.setFocus(next);
    }
  }

  /**
   * Jumps across logical panels/sections inside a modal (LB / RB).
   */
  jumpSection(container, elements, dir) {
    if (!elements.length) return;
    const sections = Array.from(
      container.querySelectorAll('.cargo-left, .cargo-right, .merchant-col, .ctrl-group, #route-cards, .title-actions')
    ).filter((s) => s.offsetParent !== null);

    if (sections.length >= 2 && this.focusedEl) {
      const curSecIdx = sections.findIndex((s) => s.contains(this.focusedEl));
      const nextSecIdx = (curSecIdx + dir + sections.length) % sections.length;
      const candidate = elements.find((el) => sections[nextSecIdx].contains(el));
      if (candidate) {
        this.setFocus(candidate);
        return;
      }
    }
    const idx = Math.max(0, elements.indexOf(this.focusedEl));
    const nextIdx = (idx + dir * 4 + elements.length) % elements.length;
    this.setFocus(elements[nextIdx]);
  }

  /**
   * Polls the connected Gamepad when a menu or title screen is open.
   * Returns true if a menu is active and handled by the navigator.
   */
  poll(dt, callbacks = {}) {
    const container = this.getActiveContainer();
    if (!container) {
      this.clearFocus();
      this.activeContainer = null;
      return false;
    }

    const pads = navigator.getGamepads?.();
    const gp = pads ? pads.find((p) => p && p.connected) : null;
    if (!gp) {
      return true;
    }

    const elements = this.getFocusableElements(container);
    if (container !== this.activeContainer || !this.focusedEl || !elements.includes(this.focusedEl)) {
      this.activeContainer = container;
      if (elements.length > 0) {
        // Default focus: primary CTA on title/end, or first route card / interactive item
        const preferred =
          container.querySelector('.route-card, .primary-btn:not(:disabled), .enc-opt-btn') || elements[0];
        this.setFocus(elements.includes(preferred) ? preferred : elements[0]);
      }
    }

    const justPressed = (idx) => {
      const now = Boolean(gp.buttons[idx]?.pressed);
      const prev = Boolean(this.prevBtns[idx]);
      this.prevBtns[idx] = now;
      return now && !prev;
    };

    // Direction from D-Pad or Left Stick
    const lx = gp.axes[0] ?? 0;
    const ly = gp.axes[1] ?? 0;
    let dx = 0;
    let dy = 0;
    if (gp.buttons[14]?.pressed || lx < -0.52) dx = -1;
    else if (gp.buttons[15]?.pressed || lx > 0.52) dx = 1;
    if (gp.buttons[12]?.pressed || ly < -0.52) dy = -1;
    else if (gp.buttons[13]?.pressed || ly > 0.52) dy = 1;

    const dirKey = dx !== 0 || dy !== 0 ? `${dx},${dy}` : null;
    if (dirKey) {
      if (dirKey !== this.lastDir) {
        this.lastDir = dirKey;
        this.dirHoldTimer = 0.28;
        this.moveSpatial(elements, dx, dy);
        callbacks.onMove?.();
      } else {
        this.dirHoldTimer -= dt;
        if (this.dirHoldTimer <= 0) {
          this.dirHoldTimer = 0.13;
          this.moveSpatial(elements, dx, dy);
          callbacks.onMove?.();
        }
      }
    } else {
      this.lastDir = null;
      this.dirHoldTimer = 0;
    }

    // LB / RB: Jump between panes (e.g. Buy <-> Sell, Grid <-> Upgrades)
    if (justPressed(4)) {
      this.jumpSection(container, elements, -1);
      callbacks.onMove?.();
    }
    if (justPressed(5)) {
      this.jumpSection(container, elements, 1);
      callbacks.onMove?.();
    }

    // A (btn 0): Activate / Click focused element!
    if (justPressed(0) && this.focusedEl && !this.focusedEl.disabled) {
      this.focusedEl.click();
      callbacks.onConfirm?.();
    }

    // B (btn 1): Close modal / back!
    if (justPressed(1)) {
      callbacks.onCancel?.(container.id);
    }

    // X (btn 2): Rotate item in cargo or quick aux!
    if (justPressed(2)) {
      callbacks.onAux?.(container.id);
    }

    return true;
  }
}

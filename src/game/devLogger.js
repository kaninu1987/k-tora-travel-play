/**
 * ============================================================================
 * DEV-ONLY DIAGNOSTIC LOGGER — 正式リリースにあたっては削除すること
 * (Remove this module and its UI hooks before final commercial release.)
 * ============================================================================
 * Captures timestamped gameplay events (damage sources, enemy state, shots,
 * drivetrain shifts/stalls, hill start telemetry, phase/weather transitions)
 * so QA and developers can inspect exact root causes on screen or copy logs.
 */

export class DevEventLogger {
  constructor(maxEntries = 140) {
    this.maxEntries = maxEntries;
    this.entries = [];
    this.startTimeMs = performance.now();
    this.listeners = new Set();
  }

  reset() {
    this.entries = [];
    this.startTimeMs = performance.now();
    this.notify();
  }

  log(tag, message, level = 'info') {
    const elapsedSec = (performance.now() - this.startTimeMs) / 1000;
    const mins = Math.floor(elapsedSec / 60);
    const secs = (elapsedSec % 60).toFixed(1).padStart(4, '0');
    const stamp = `${String(mins).padStart(2, '0')}:${secs}`;
    const entry = { stamp, tag, message, level };
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }
    this.notify();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) fn(this.entries);
  }

  toPlainText() {
    return this.entries.map((e) => `[${e.stamp}] [${e.tag}] ${e.message}`).join('\n');
  }
}

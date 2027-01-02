/**
 * Fog-of-War Automap & Destination Compass System (v6.0)
 *
 * - Only areas within ~46m of where the player has actually traveled are revealed.
 * - Unexplored main roads, forks, and buildings remain hidden in dark fog!
 * - Always displays a clear Destination Bearing indicator & Compass heading so players
 *   never get hopelessly lost even when exploring branching dead-ends or off-road shortcuts.
 */

const CELL_SIZE = 16; // 16m fog grid cells
const REVEAL_RADIUS = 46; // meters revealed around player/truck

export class FogOfWarMap {
  constructor() {
    this.revealed = new Set(); // "gx,gz"
    this.trail = [];           // [{ x, z }] Breadcrumb path driven/walked
    this.lastTrailX = 0;
    this.lastTrailZ = 0;
    this.discoveredLandmarks = new Map(); // id -> { x, z, icon, color, label }
  }

  reset(startX = 0, startZ = 0) {
    this.revealed.clear();
    this.trail = [{ x: startX, z: startZ }];
    this.lastTrailX = startX;
    this.lastTrailZ = startZ;
    this.discoveredLandmarks.clear();
    this.revealAt(startX, startZ);
  }

  cellKey(gx, gz) {
    return `${gx},${gz}`;
  }

  isRevealed(wx, wz) {
    const gx = Math.round(wx / CELL_SIZE);
    const gz = Math.round(wz / CELL_SIZE);
    return this.revealed.has(this.cellKey(gx, gz));
  }

  revealAt(wx, wz, stage = null, roadsideEvents = null) {
    const rCells = Math.ceil(REVEAL_RADIUS / CELL_SIZE);
    const cx = Math.round(wx / CELL_SIZE);
    const cz = Math.round(wz / CELL_SIZE);
    for (let dx = -rCells; dx <= rCells; dx++) {
      for (let dz = -rCells; dz <= rCells; dz++) {
        if (dx * dx + dz * dz <= rCells * rCells + 1) {
          this.revealed.add(this.cellKey(cx + dx, cz + dz));
        }
      }
    }

    // Record breadcrumb trail every 8m
    if (Math.hypot(wx - this.lastTrailX, wz - this.lastTrailZ) >= 8) {
      this.trail.push({ x: wx, z: wz });
      if (this.trail.length > 800) this.trail.shift();
      this.lastTrailX = wx;
      this.lastTrailZ = wz;
    }

    // Auto-discover buildings & roadside events within sight radius (~52m)
    if (stage?.buildings) {
      for (const b of stage.buildings) {
        if (!this.discoveredLandmarks.has(b.id) && Math.hypot(wx - b.x, wz - b.z) < 56) {
          this.discoveredLandmarks.set(b.id, {
            x: b.x,
            z: b.z,
            kind: 'building',
            color: '#38bdf8',
            label: `${b.label}(${b.rooms}室)`,
          });
        }
      }
    }
    if (stage?.branches) {
      for (const br of stage.branches) {
        if (br.kind === 'deadend' && !this.discoveredLandmarks.has(`end_${br.id}`)) {
          const endPt = br.points[br.points.length - 1];
          if (endPt && Math.hypot(wx - endPt.x, wz - endPt.z) < 42) {
            this.discoveredLandmarks.set(`end_${br.id}`, {
              x: endPt.x,
              z: endPt.z,
              kind: 'deadend',
              color: '#ef4444',
              label: '行き止まり',
            });
          }
        }
      }
    }
    if (roadsideEvents) {
      for (const ev of roadsideEvents) {
        const key = `ev_${ev.kind}_${Math.round(ev.z)}`;
        if (!this.discoveredLandmarks.has(key) && Math.hypot(wx - ev.x, wz - ev.z) < 54) {
          this.discoveredLandmarks.set(key, {
            x: ev.x,
            z: ev.z,
            kind: ev.kind,
            color: ev.kind === 'wandering_merchant' ? '#facc15' : '#fb923c',
            label: ev.label,
          });
        }
      }
    }
  }

  /**
   * Renders either the compact HUD minimap (follow-player) or full-stage exploration map!
   */
  renderToCanvas(canvas, state, fullMode = false) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.imageSmoothingEnabled = false;

    // 1. Dark Fog background
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, w, h);

    // Subtle retro grid lines
    ctx.strokeStyle = 'rgba(56,189,248,0.08)';
    ctx.lineWidth = 1;
    const gridStep = fullMode ? 28 : 20;
    for (let x = 0; x < w; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const { px, pz, heading, truckX, truckZ, goalX, goalZ, stage, biome } = state;
    const stageLen = stage?.stageLength || 800;

    // World-to-screen mapping (North = -Z = UP on map; East = +X = RIGHT)
    let toScreen;
    if (fullMode) {
      const spanZ = stageLen + 140;
      const scale = Math.min((h - 44) / spanZ, (w - 44) / 260);
      const centerX = 0;
      const centerZ = -stageLen * 0.5;
      toScreen = (wx, wz) => ({
        sx: w * 0.5 + (wx - centerX) * scale,
        sy: h * 0.5 + (wz - centerZ) * scale,
      });
    } else {
      const scale = 0.42; // ~300m visible radius across 136px minimap
      toScreen = (wx, wz) => ({
        sx: w * 0.5 + (wx - px) * scale,
        sy: h * 0.5 + (wz - pz) * scale,
      });
    }

    // 2. Paint revealed Fog-of-War ground cells!
    const biomeFill =
      biome === 'desert'
        ? '#4a3a22'
        : biome === 'plains'
          ? '#243a24'
          : biome === 'ruined_city'
            ? '#2a2f3a'
            : '#1c2e24';
    const cellPx = fullMode
      ? Math.max(4, CELL_SIZE * Math.min((h - 44) / (stageLen + 140), (w - 44) / 260) + 1)
      : Math.max(5, CELL_SIZE * 0.42 + 1);

    ctx.fillStyle = biomeFill;
    for (const key of this.revealed) {
      const [gxStr, gzStr] = key.split(',');
      const wx = Number(gxStr) * CELL_SIZE;
      const wz = Number(gzStr) * CELL_SIZE;
      const { sx, sy } = toScreen(wx, wz);
      if (sx < -cellPx || sx > w + cellPx || sy < -cellPx || sy > h + cellPx) continue;
      ctx.fillRect(Math.round(sx - cellPx * 0.5), Math.round(sy - cellPx * 0.5), Math.ceil(cellPx), Math.ceil(cellPx));
    }

    // 3. Draw ONLY revealed segments of the main road & branch roads!
    if (stage?.getRoadCorridor) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = fullMode ? 3.5 : 4.5;
      ctx.lineCap = 'round';
      for (let z = 0; z >= -stageLen; z -= 14) {
        const cx1 = stage.getRoadCorridor(z).centerX;
        const cx2 = stage.getRoadCorridor(z - 14).centerX;
        if (!this.isRevealed(cx1, z) && !this.isRevealed(cx2, z - 14)) continue;
        const p1 = toScreen(cx1, z);
        const p2 = toScreen(cx2, z - 14);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
    }

    if (stage?.branches) {
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = fullMode ? 2.5 : 3.2;
      for (const br of stage.branches) {
        for (let i = 0; i < br.points.length - 1; i++) {
          const a = br.points[i];
          const b = br.points[i + 1];
          if (!this.isRevealed(a.x, a.z) && !this.isRevealed(b.x, b.z)) continue;
          const p1 = toScreen(a.x, a.z);
          const p2 = toScreen(b.x, b.z);
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
        }
      }
    }

    // 4. Player's driven/walked breadcrumb trail (crisp cyan line!)
    if (this.trail.length >= 2) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = fullMode ? 1.8 : 2.0;
      ctx.beginPath();
      this.trail.forEach((pt, idx) => {
        const { sx, sy } = toScreen(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // 5. Discovered landmarks (Multi-room buildings, Merchants, Dead ends)
    for (const lm of this.discoveredLandmarks.values()) {
      const { sx, sy } = toScreen(lm.x, lm.z);
      if (sx < 2 || sx > w - 2 || sy < 2 || sy > h - 2) continue;
      ctx.fillStyle = lm.color;
      if (lm.kind === 'building') {
        ctx.fillRect(Math.round(sx - 4), Math.round(sy - 4), 8, 8);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(sx - 4), Math.round(sy - 4), 8, 8);
      } else if (lm.kind === 'deadend') {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - 4, sy - 4);
        ctx.lineTo(sx + 4, sy + 4);
        ctx.moveTo(sx + 4, sy - 4);
        ctx.lineTo(sx - 4, sy + 4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (fullMode) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(lm.label, sx + 7, sy + 3);
      }
    }

    // 6. Destination Bearing Star (ALWAYS shown: either exact point if in frame or clamped to map rim!)
    const gPt = toScreen(goalX, goalZ);
    const pad = 10;
    const clampedX = Math.max(pad, Math.min(w - pad, gPt.sx));
    const clampedY = Math.max(pad, Math.min(h - pad, gPt.sy));
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(clampedX, clampedY, fullMode ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (fullMode) {
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('★ 目的地 (方角)', Math.min(w - 105, clampedX + 9), Math.max(14, clampedY + 4));
    }

    // 7. Kei Truck marker (green square)
    const tPt = toScreen(truckX, truckZ);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(Math.round(tPt.sx - 3.5), Math.round(tPt.sy - 3.5), 7, 7);

    // 8. Player heading arrow (bright white-gold triangle)
    const pPt = toScreen(px, pz);
    ctx.save();
    ctx.translate(pPt.sx, pPt.sy);
    // heading=0 faces -Z (UP on canvas); +heading turns left (CCW)
    ctx.rotate(-heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // 9. North marker
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('N', w - 13, 12);
  }
}

/**
 * Formats relative goal bearing & cardinal heading string for the persistent Compass Bar.
 */
export function computeCompassInfo(px, pz, heading, goalX, goalZ) {
  // Cardinal facing (heading=0 -> -Z = N; heading=PI/2 -> -X = W; heading=-PI/2 -> +X = E)
  const deg = (((-heading * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N (北)', 'NE (北東)', 'E (東)', 'SE (南東)', 'S (南)', 'SW (南西)', 'W (西)', 'NW (北西)'];
  const cardinal = dirs[Math.round(deg / 45) % 8];

  const dx = goalX - px;
  const dz = goalZ - pz;
  const dist = Math.round(Math.hypot(dx, dz));
  // Relative angle to destination (0 = straight ahead, + = right, - = left)
  const fwdDot = dx * -Math.sin(heading) + dz * -Math.cos(heading);
  const rightDot = dx * Math.cos(heading) + dz * -Math.sin(heading);
  const relRad = Math.atan2(rightDot, fwdDot);
  return { cardinal, deg: Math.round(deg), dist, relRad };
}

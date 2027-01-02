import * as THREE from 'three';

/**
 * Photorealistic Procedural PBR Texture Suite for the 1990s Japanese Kei Truck (v6.1)
 *
 * Generates synchronized Albedo + Normal + Roughness maps for:
 *  - Weathered off-white body paint (panel seams, rust streaks, lower mud splatter, chipped primer)
 *  - Corrugated steel cargo bed (16 pressed ribs, bare metal & rust wear on crests, dust in troughs)
 *  - Drop-side gates & tailgate with authentic Japanese "最大積載量 350kg" & "4WD" decals
 *  - Matte UV-faded black plastic bumper & trim grain
 *  - Interior charcoal molded dashboard grain, HVAC slider panel & retro cassette deck
 *  - Worn 1990s vinyl + plaid moquette seat upholstery with stitching & duct-tape repair patch
 *  - Interior door cards, ribbed muddy floor rubber mats, felt headliner
 *  - 5MT H-pattern shift knob cap, fluted headlight glass, multi-lens taillights
 *  - Knobby 145R12 6PR LT tire tread & sidewall lettering
 *  - Dusty windshield with ceramic frit border, wiper sweep arcs & Japanese shaken/inspection stickers
 *  - Authentic weathered yellow Japanese Kei license plate ("横浜 480 あ 19-87")
 */

let cachedSuite = null;

function hash2(x, y, seed = 42) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbm(u, v, basePeriod, octaves, seed) {
  let amp = 0.5;
  let freq = basePeriod;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(u, v, freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function makeNormalFromHeight(heightField, w, h, strength = 2.5, repeat = true) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = repeat ? (y - 1 + h) % h : Math.max(0, y - 1);
    const yp = repeat ? (y + 1) % h : Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = repeat ? (x - 1 + w) % w : Math.max(0, x - 1);
      const xp = repeat ? (x + 1) % w : Math.min(w - 1, x + 1);
      const dx = (heightField[y * w + xm] - heightField[y * w + xp]) * strength;
      const dy = (heightField[ym * w + x] - heightField[yp * w + x]) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const i = (y * w + x) * 4;
      data[i] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeGrayTex(values, w, h, repeat = true) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function wrapCanvasTex(canvas, repeat = true, anisotropy = 8) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/** 1. Weathered Off-White Kei Truck Paint (Uniformly tileable aged paint, micro rust pits & fine scratches) */
function createWeatheredPaintSet() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grime = fbm(u, v, 5, 4, 11);
      const fine = fbm(u, v, 36, 3, 29);
      const streak = fbm(u * 4.0, v * 0.6, 8, 3, 53);

      // Aged 1990s off-white commercial vehicle enamel paint
      let r = 224 + (grime - 0.5) * 20 + (fine - 0.5) * 7;
      let g = 221 + (grime - 0.5) * 20 + (fine - 0.5) * 7;
      let b = 211 + (grime - 0.5) * 22 + (fine - 0.5) * 7;

      let hVal = 0.5 + fine * 0.05;
      let rVal = 0.36 + grime * 0.16;

      // Natural subtle vertical rain-grime & small localized rust speckles (no ugly edge stripes!)
      const rustSpot = Math.max(0, (streak * 0.55 + grime * 0.55) - 0.77) * 3.2;
      if (rustSpot > 0.02) {
        const k = Math.min(0.85, rustSpot);
        const rr = 114 + fine * 36;
        const rg = 62 + fine * 20;
        const rb = 32 + fine * 12;
        r = r * (1 - k) + rr * k;
        g = g * (1 - k) + rg * k;
        b = b * (1 - k) + rb * k;
        hVal -= k * 0.14 - fine * k * 0.18;
        rVal = rVal * (1 - k) + 0.88 * k;
      }

      // Scattered pinhead stone chips exposing gray primer
      const chip = fbm(u, v, 28, 2, 141);
      if (chip > 0.83 && fine > 0.58) {
        r = 98;
        g = 100;
        b = 103;
        hVal -= 0.14;
        rVal = 0.68;
      }

      const idx = y * size + x;
      img.data[idx * 4] = Math.max(0, Math.min(255, r));
      img.data[idx * 4 + 1] = Math.max(0, Math.min(255, g));
      img.data[idx * 4 + 2] = Math.max(0, Math.min(255, b));
      img.data[idx * 4 + 3] = 255;
      height[idx] = hVal;
      rough[idx] = rVal;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fine hairline branch scratches from narrow mountain passes
  ctx.strokeStyle = 'rgba(72, 62, 52, 0.22)';
  for (let i = 0; i < 28; i++) {
    const sx = hash2(i, 1, 777) * size;
    const sy = hash2(i, 2, 777) * size;
    const len = 22 + hash2(i, 3, 777) * 75;
    ctx.lineWidth = 0.7 + hash2(i, 4, 777) * 0.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy + (hash2(i, 5, 777) - 0.5) * 9);
    ctx.stroke();
  }

  return {
    map: wrapCanvasTex(c, true),
    normalMap: makeNormalFromHeight(height, size, size, 1.9, true),
    roughnessMap: makeGrayTex(rough, size, size, true),
  };
}

/** 2. Corrugated Pressed-Steel Cargo Bed (14 ribs + worn bare steel + rust + dust) */
function createCorrugatedBedSet() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const ribs = 14;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const phase = (u * ribs) % 1;
      let ribH = 0;
      if (phase < 0.14) ribH = phase / 0.14;
      else if (phase < 0.52) ribH = 1.0;
      else if (phase < 0.66) ribH = 1.0 - (phase - 0.52) / 0.14;
      else ribH = 0.0;

      const wear = fbm(u, v, 8, 4, 211);
      const scratch = fbm(u * 2, v * 0.4, 24, 3, 223);
      const fine = fbm(u, v, 40, 2, 241);

      let r = 192 + (wear - 0.5) * 24 - (1 - ribH) * 26;
      let g = 188 + (wear - 0.5) * 22 - (1 - ribH) * 26;
      let b = 178 + (wear - 0.5) * 20 - (1 - ribH) * 24;
      let rVal = 0.52 + (1 - ribH) * 0.25;

      const crestWear = ribH * Math.max(0, wear * 0.78 + scratch * 0.42 - 0.56) * 2.2;
      if (crestWear > 0.05) {
        const k = Math.min(0.88, crestWear);
        const isRust = wear > 0.54;
        const tr = isRust ? 108 + fine * 34 : 88 + fine * 22;
        const tg = isRust ? 58 + fine * 18 : 90 + fine * 22;
        const tb = isRust ? 30 + fine * 12 : 94 + fine * 22;
        r = r * (1 - k) + tr * k;
        g = g * (1 - k) + tg * k;
        b = b * (1 - k) + tb * k;
        rVal = isRust ? 0.9 : 0.42;
      }

      if (ribH < 0.25) {
        const dirtK = Math.min(0.76, (1 - ribH * 4) * (0.38 + wear * 0.52));
        r = r * (1 - dirtK) + 78 * dirtK;
        g = g * (1 - dirtK) + 60 * dirtK;
        b = b * (1 - dirtK) + 44 * dirtK;
        rVal = Math.max(rVal, 0.88);
      }

      const idx = y * size + x;
      img.data[idx * 4] = Math.max(0, Math.min(255, r));
      img.data[idx * 4 + 1] = Math.max(0, Math.min(255, g));
      img.data[idx * 4 + 2] = Math.max(0, Math.min(255, b));
      img.data[idx * 4 + 3] = 255;
      height[idx] = ribH * 0.82 + fine * 0.12 - crestWear * 0.06;
      rough[idx] = rVal;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 42; i++) {
    const sx = hash2(i, 11, 333) * size;
    const sy = hash2(i, 12, 333) * size;
    const len = 35 + hash2(i, 13, 333) * 140;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(126, 62, 28, 0.42)' : 'rgba(62, 66, 72, 0.38)';
    ctx.lineWidth = 1.0 + hash2(i, 14, 333) * 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (hash2(i, 15, 333) - 0.5) * 10, sy + len);
    ctx.stroke();
  }

  return {
    map: wrapCanvasTex(c, true),
    normalMap: makeNormalFromHeight(height, size, size, 4.2, true),
    roughnessMap: makeGrayTex(rough, size, size, true),
  };
}

/** 3. Rear Tailgate Texture with procedural FBM grime, crisp pressed grooves, fine vertical rust streaks & Japanese decals */
function createTailgateTexture() {
  const w = 512;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);

  // Per-pixel photoreal weathered paint + bottom mud road spray + fine vertical rust streaks (no circles!)
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const grime = fbm(u, v, 8, 4, 501);
      const streak = fbm(u * 5.0, v * 0.7, 10, 3, 521);
      const fine = fbm(u, v, 36, 2, 541);

      let r = 224 + (grime - 0.5) * 20 + (fine - 0.5) * 8;
      let g = 220 + (grime - 0.5) * 20 + (fine - 0.5) * 8;
      let b = 208 + (grime - 0.5) * 22 + (fine - 0.5) * 8;

      // Top lip wear & rust drip from upper edge
      const topRust = Math.exp(-v * 18) * (0.45 + streak * 0.8);
      if (topRust > 0.12) {
        const k = Math.min(0.85, topRust);
        r = r * (1 - k) + 110 * k;
        g = g * (1 - k) + 56 * k;
        b = b * (1 - k) + 26 * k;
      }

      // Road spray & dried dust gradient along lower third
      const mudBand = Math.max(0, (v - 0.62) / 0.38);
      const mudK = Math.min(0.75, Math.max(0, mudBand * 0.95 + (grime - 0.5) * 0.55 - 0.12));
      if (mudK > 0.02) {
        r = r * (1 - mudK) + (108 + fine * 20) * mudK;
        g = g * (1 - mudK) + (88 + fine * 16) * mudK;
        b = b * (1 - mudK) + (64 + fine * 12) * mudK;
      }

      const idx = y * w + x;
      img.data[idx * 4] = Math.max(0, Math.min(255, r));
      img.data[idx * 4 + 1] = Math.max(0, Math.min(255, g));
      img.data[idx * 4 + 2] = Math.max(0, Math.min(255, b));
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Two crisp horizontal pressed stiffener channels
  for (const gy of [54, 124]) {
    ctx.fillStyle = 'rgba(42, 38, 34, 0.38)';
    ctx.fillRect(16, gy, w - 32, 6);
    ctx.fillStyle = 'rgba(255, 255, 250, 0.52)';
    ctx.fillRect(16, gy + 6, w - 32, 3);
  }

  // Subtle vertical rust water-drip streaks below latches & hinges
  for (const sx of [24, 168, 344, 488]) {
    const sg = ctx.createLinearGradient(sx, 0, sx, 68);
    sg.addColorStop(0, 'rgba(116, 52, 22, 0.48)');
    sg.addColorStop(1, 'rgba(116, 52, 22, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 3, 0, 6, 68);
  }

  // Left badges: "K-TORA 660" & faded red "4WD" (clear of outer tailgate rubber bump stop!)
  ctx.fillStyle = 'rgba(28, 32, 38, 0.82)';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('K-TORA 660', 58, 42);
  ctx.fillStyle = 'rgba(176, 36, 26, 0.86)';
  ctx.font = 'italic bold 21px sans-serif';
  ctx.fillText('4WD', 58, 112);

  // Right decal: Iconic Japanese Kei Truck "最大積載量 350kg" sticker!
  ctx.fillStyle = 'rgba(22, 24, 28, 0.86)';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('最大積載量 350kg', w - 26, 158);

  return wrapCanvasTex(c, false);
}

/** 4. UV-Faded Matte Black Plastic Grain (Bumpers, Mirrors, Trim) */
function createPlasticGrainSet() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const peb = fbm(u, v, 64, 3, 601);
      const fade = fbm(u, v, 8, 2, 613);
      const lum = 34 + fade * 12 + peb * 10;
      const idx = y * size + x;
      img.data[idx * 4] = lum;
      img.data[idx * 4 + 1] = lum + 1;
      img.data[idx * 4 + 2] = lum + 2;
      img.data[idx * 4 + 3] = 255;
      height[idx] = peb * 0.78 + fade * 0.22;
      rough[idx] = 0.78 + fade * 0.14;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = wrapCanvasTex(c, true);
  const normalMap = makeNormalFromHeight(height, size, size, 1.4, true);
  const roughnessMap = makeGrayTex(rough, size, size, true);
  map.repeat.set(3, 3);
  normalMap.repeat.set(3, 3);
  roughnessMap.repeat.set(3, 3);
  return { map, normalMap, roughnessMap };
}

/** 5. Molded Charcoal Interior Dashboard Grain (Albedo + Normal + Roughness) */
function createDashboardGrainSet() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const leather = fbm(u, v, 64, 3, 701);
      const dust = fbm(u, v, 8, 2, 719);
      const base = 36 + dust * 10 + (leather - 0.5) * 10;
      const idx = y * size + x;
      img.data[idx * 4] = base + 1;
      img.data[idx * 4 + 1] = base + 2;
      img.data[idx * 4 + 2] = base + 4;
      img.data[idx * 4 + 3] = 255;
      height[idx] = leather;
      rough[idx] = 0.80 + dust * 0.14;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = wrapCanvasTex(c, true);
  const normalMap = makeNormalFromHeight(height, size, size, 1.3, true);
  const roughnessMap = makeGrayTex(rough, size, size, true);
  map.repeat.set(3, 3);
  normalMap.repeat.set(3, 3);
  roughnessMap.repeat.set(3, 3);
  return { map, normalMap, roughnessMap };
}

/** 6. Authentic 1990s Kei Truck Center Console Texture (Vents + Manual HVAC Sliders + Cassette Deck) */
function createCenterConsoleTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Molded dark charcoal bezel
  ctx.fillStyle = '#25282d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#141619';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // --- TOP: Dual Rectangular Air Conditioning Louvers + Red Hazard Button ---
  for (const vx of [28, 224]) {
    ctx.fillStyle = '#111317';
    ctx.fillRect(vx, 24, 178, 96);
    ctx.strokeStyle = '#383d45';
    ctx.lineWidth = 3;
    ctx.strokeRect(vx, 24, 178, 96);
    // Horizontal louver fins
    for (let ly = 36; ly <= 108; ly += 14) {
      ctx.fillStyle = '#2c3138';
      ctx.fillRect(vx + 6, ly, 166, 6);
      ctx.fillStyle = '#090b0e';
      ctx.fillRect(vx + 6, ly + 6, 166, 4);
    }
    // Center thumb tab
    ctx.fillStyle = '#474e59';
    ctx.fillRect(vx + 78, 60, 22, 24);
  }
  // Red Hazard Triangle Switch (iconic 90s kei placement!)
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(422, 34, 62, 76);
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 4;
  ctx.strokeRect(422, 34, 62, 76);
  ctx.strokeStyle = '#fef2f2';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(453, 52);
  ctx.lineTo(471, 88);
  ctx.lineTo(435, 88);
  ctx.closePath();
  ctx.stroke();

  // --- MIDDLE: Manual Slider HVAC Control Panel (Blue->Red Temp Bar + Fan + Mode) ---
  ctx.fillStyle = '#16191e';
  ctx.fillRect(28, 142, 456, 118);
  ctx.strokeStyle = '#3c424d';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 142, 456, 118);

  // Temperature gradient bar (Blue Cold -> White -> Red Hot)
  const tempGrad = ctx.createLinearGradient(52, 0, 232, 0);
  tempGrad.addColorStop(0, '#2563eb');
  tempGrad.addColorStop(0.5, '#cbd5e1');
  tempGrad.addColorStop(1, '#dc2626');
  ctx.fillStyle = tempGrad;
  ctx.fillRect(52, 164, 180, 12);
  // Slider track & knob
  ctx.fillStyle = '#07090b';
  ctx.fillRect(52, 184, 180, 12);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(154, 178, 22, 24);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(163, 180, 4, 20);

  // Fan speed slider (OFF 1 2 3 4)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('OFF  1  2  3  4', 274, 172);
  ctx.fillStyle = '#07090b';
  ctx.fillRect(274, 184, 184, 12);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(326, 178, 22, 24);

  // Vent mode / fresh-recirc lower row
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('内気 ⇄ 外気', 54, 234);
  ctx.fillText('FACE  FOOT  DEF', 274, 234);
  ctx.fillStyle = '#07090b';
  ctx.fillRect(148, 224, 84, 10);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(190, 219, 18, 20);

  // --- LOWER: Retro 1-DIN AM/FM Cassette Deck ---
  ctx.fillStyle = '#121519';
  ctx.fillRect(28, 282, 456, 126);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 282, 456, 126);

  // Cassette tape loading slot
  ctx.fillStyle = '#060709';
  ctx.fillRect(54, 304, 210, 34);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 304, 210, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('AUTO REVERSE STEREO', 74, 326);

  // Warm backlit amber digital LCD display
  ctx.fillStyle = '#291b06';
  ctx.fillRect(284, 302, 176, 40);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 21px monospace';
  ctx.fillText('TAPE  84.7', 298, 330);

  // Mechanical preset & transport buttons (1-5)
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = '#2c323b';
    ctx.fillRect(54 + i * 56, 358, 46, 26);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(54 + i * 56, 358, 46, 26);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(i === 0 ? 'EJ' : `${i}`, 69 + i * 56, 376);
  }
  // Volume rotary dial indicator
  ctx.beginPath();
  ctx.arc(432, 371, 20, 0, Math.PI * 2);
  ctx.fillStyle = '#1e2228';
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // --- BOTTOM: Open DIN Cubby Tray + Cigarette Lighter ---
  ctx.fillStyle = '#0c0e11';
  ctx.fillRect(28, 424, 346, 66);
  ctx.strokeStyle = '#333942';
  ctx.strokeRect(28, 424, 346, 66);
  // Cigarette lighter socket
  ctx.beginPath();
  ctx.arc(436, 456, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#1c2026';
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '11px monospace';
  ctx.fillText('12V', 425, 460);

  return wrapCanvasTex(c, false);
}

/** 7. Worn 1990s Vinyl & Plaid Fabric Seat Upholstery (with stitching & silver duct tape patch!) */
function createSeatFabricSet(withTapePatch = false) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const inCenterInsert = u > 0.22 && u < 0.78;
      const wear = fbm(u, v, 7, 3, 811);
      const grain = fbm(u, v, 44, 2, 823);

      let r, g, b, hVal, rVal;
      if (inCenterInsert) {
        // Woven 90s Japanese commercial truck gray plaid moquette
        const weaveX = Math.sin(x * 0.85) * 0.5 + 0.5;
        const weaveY = Math.sin(y * 0.85) * 0.5 + 0.5;
        const stripeX = (x % 32) < 4 || (x % 32) === 16 ? 1 : 0;
        const stripeY = (y % 32) < 4 || (y % 32) === 16 ? 1 : 0;
        const plaid = (stripeX + stripeY) * 14;
        const base = 98 + (wear - 0.5) * 26 + (weaveX * weaveY) * 14 - plaid;
        r = base + 3;
        g = base + 2;
        b = base;
        hVal = 0.45 + (weaveX + weaveY) * 0.22;
        rVal = 0.92;
      } else {
        // Worn vinyl leather side bolsters with shiny rubbed spots
        const base = 78 + (wear - 0.5) * 20 + (grain - 0.5) * 12;
        r = base + 4;
        g = base + 2;
        b = base;
        hVal = 0.52 + grain * 0.28;
        rVal = 0.52 + (1 - wear) * 0.22;
      }

      const idx = y * size + x;
      img.data[idx * 4] = Math.max(0, Math.min(255, r));
      img.data[idx * 4 + 1] = Math.max(0, Math.min(255, g));
      img.data[idx * 4 + 2] = Math.max(0, Math.min(255, b));
      img.data[idx * 4 + 3] = 255;
      height[idx] = hVal;
      rough[idx] = rVal;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Double seam & topstitching along vinyl/fabric boundary
  for (const sx of [Math.round(size * 0.22), Math.round(size * 0.78)]) {
    ctx.strokeStyle = 'rgba(28, 28, 30, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, size);
    ctx.stroke();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = 'rgba(195, 192, 185, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + 6, 0);
    ctx.lineTo(sx + 6, size);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Authentic duct-tape repair patch on beat-up work truck seat!
  if (withTapePatch) {
    ctx.save();
    ctx.translate(size * 0.76, size * 0.34);
    ctx.rotate(0.18);
    ctx.fillStyle = '#aeb5bc';
    ctx.fillRect(-38, -22, 76, 44);
    ctx.strokeStyle = 'rgba(55, 62, 70, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-38, -22, 76, 44);
    // Fabric weave sheen lines on silver duct tape
    ctx.strokeStyle = 'rgba(235, 240, 245, 0.32)';
    ctx.lineWidth = 1;
    for (let ty = -18; ty <= 18; ty += 5) {
      ctx.beginPath();
      ctx.moveTo(-36, ty);
      ctx.lineTo(36, ty);
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    map: wrapCanvasTex(c, false),
    normalMap: makeNormalFromHeight(height, size, size, 2.0, false),
    roughnessMap: makeGrayTex(rough, size, size, false),
  };
}

/** 8. Ribbed Muddy Black Rubber Floor Mat */
function createRubberMatSet() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const rib = Math.sin(x * 0.65) > 0 ? 1 : 0;
      const dust = fbm(u, v, 8, 3, 907);
      const mudK = Math.max(0, dust - 0.44) * 1.4;
      let r = 24 + rib * 12;
      let g = 25 + rib * 12;
      let b = 28 + rib * 12;
      r = r * (1 - mudK) + 112 * mudK;
      g = g * (1 - mudK) + 94 * mudK;
      b = b * (1 - mudK) + 72 * mudK;
      const idx = y * size + x;
      img.data[idx * 4] = r;
      img.data[idx * 4 + 1] = g;
      img.data[idx * 4 + 2] = b;
      img.data[idx * 4 + 3] = 255;
      height[idx] = rib * 0.8 + dust * 0.2;
      rough[idx] = 0.78 + mudK * 0.18;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: wrapCanvasTex(c, true),
    normalMap: makeNormalFromHeight(height, size, size, 3.0, true),
    roughnessMap: makeGrayTex(rough, size, size, true),
  };
}

/** 9. Interior Door Card Trim Panel (Vinyl + Pressed Ribs + Speaker Grille) */
function createDoorCardTexture() {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#31353b';
  ctx.fillRect(0, 0, w, h);

  // Subtle scuffing & grime
  for (let i = 0; i < 65; i++) {
    const rx = hash2(i, 1, 955) * w;
    const ry = hash2(i, 2, 955) * h;
    ctx.fillStyle = 'rgba(20, 22, 26, 0.18)';
    ctx.beginPath();
    ctx.arc(rx, ry, 8 + hash2(i, 3, 955) * 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Molded recessed panel border
  ctx.strokeStyle = '#1b1e23';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 18, w - 40, h - 36);
  ctx.strokeStyle = '#484e57';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 24, w - 52, h - 48);

  // Horizontal styling grooves
  for (const gy of [118, 134]) {
    ctx.fillStyle = '#1c1f24';
    ctx.fillRect(32, gy, w - 64, 5);
  }

  // Lower speaker perforation grille
  ctx.fillStyle = '#14171b';
  for (let sy = 252; sy < 332; sy += 12) {
    for (let sx = 54; sx < 178; sx += 12) {
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Scuff marks near bottom shoe-kick area
  ctx.strokeStyle = 'rgba(138, 124, 106, 0.25)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const kx = 190 + hash2(i, 8, 955) * 280;
    const ky = 270 + hash2(i, 9, 955) * 85;
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(kx + 26, ky - 8);
    ctx.stroke();
  }

  return wrapCanvasTex(c, false);
}

/** 10. Cream-Gray Felt Headliner (Cab Ceiling) */
function createHeadlinerSet() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const stain = fbm(u, v, 5, 3, 1013);
      const fiber = fbm(u, v, 48, 2, 1031);
      const base = 176 + (stain - 0.5) * 32 + (fiber - 0.5) * 14;
      const idx = y * size + x;
      img.data[idx * 4] = base + 4;
      img.data[idx * 4 + 1] = base + 1;
      img.data[idx * 4 + 2] = base - 6;
      img.data[idx * 4 + 3] = 255;
      height[idx] = fiber;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: wrapCanvasTex(c, true),
    normalMap: makeNormalFromHeight(height, size, size, 1.4, true),
  };
}

/** 11. 5MT H-Pattern Shift Knob Cap Texture */
function createShiftPatternTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#383d46';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.stroke();

  // H-gate diagram lines
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(34, 64);
  ctx.lineTo(94, 64);
  for (const gx of [34, 64, 94]) {
    ctx.moveTo(gx, 42);
    ctx.lineTo(gx, 86);
  }
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('1', 34, 34);
  ctx.fillText('3', 64, 34);
  ctx.fillText('5', 94, 34);
  ctx.fillText('2', 34, 106);
  ctx.fillText('4', 64, 106);
  ctx.fillStyle = '#f87171';
  ctx.fillText('R', 94, 106);
  return wrapCanvasTex(c, false);
}

/** 12. Fluted Glass Headlight Lens Texture (Classic 90s Halogen Cut Glass) */
function createHeadlightLensTexture() {
  const w = 256;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Deep parabolic chrome reflector glow
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.56);
  rad.addColorStop(0, '#fffdf2');
  rad.addColorStop(0.28, '#e8e4d4');
  rad.addColorStop(0.65, '#9ea5ae');
  rad.addColorStop(1, '#3b4048');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Bulb dome in center
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, 22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 245, 210, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(80, 88, 98, 0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Vertical glass prism flutes
  for (let x = 8; x < w; x += 10) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(x, 0, 3, h);
    ctx.fillStyle = 'rgba(30, 36, 44, 0.22)';
    ctx.fillRect(x + 3, 0, 2, h);
  }
  // Horizontal optical divider lines
  for (const y of [48, 96, 144]) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(0, y, w, 2);
  }
  // Outer dark rubber seal rim
  ctx.strokeStyle = '#181b20';
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  return wrapCanvasTex(c, false);
}

/** 13. Prism-Cut Tail Lamp Lens Texture (Red Brake / Amber Turn / White Reverse) */
function createTailLensTexture(colorHex, highlightHex) {
  const w = 128;
  const h = 96;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, w, h);
  // Reflective diamond/grid prism cuts
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? highlightHex : 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, y, 6, 6);
    }
  }
  ctx.strokeStyle = '#14171a';
  ctx.lineWidth = 6;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  return wrapCanvasTex(c, false);
}

/** 14. Muddy Knobby Tire Tread + Sidewall Lettering ("145R12 6PR LT") */
function createTireSets() {
  // Tread wrap
  const tw = 256;
  const th = 256;
  const tc = document.createElement('canvas');
  tc.width = tw;
  tc.height = th;
  const tctx = tc.getContext('2d');
  const timg = tctx.createImageData(tw, th);
  const tHeight = new Float32Array(tw * th);
  const tRough = new Float32Array(tw * th);

  for (let y = 0; y < th; y++) {
    const v = y / th;
    for (let x = 0; x < tw; x++) {
      const u = x / tw;
      const groove = (x % 32) < 8 || (y % 28) < 7;
      const dust = fbm(u, v, 10, 3, 1117);
      const isMud = groove && dust > 0.36;
      let r = groove ? 20 : 34;
      let g = groove ? 21 : 35;
      let b = groove ? 23 : 38;
      if (isMud) {
        r = 92 + dust * 28;
        g = 74 + dust * 22;
        b = 52 + dust * 16;
      }
      const idx = y * tw + x;
      timg.data[idx * 4] = r;
      timg.data[idx * 4 + 1] = g;
      timg.data[idx * 4 + 2] = b;
      timg.data[idx * 4 + 3] = 255;
      tHeight[idx] = groove ? 0.15 : 0.92;
      tRough[idx] = isMud ? 0.95 : 0.84;
    }
  }
  tctx.putImageData(timg, 0, 0);

  // Sidewall disc with dusty brown ring & subtle tire spec text
  const sc = document.createElement('canvas');
  sc.width = 256;
  sc.height = 256;
  const sctx = sc.getContext('2d');
  sctx.fillStyle = '#1d1f23';
  sctx.fillRect(0, 0, 256, 256);
  // Subtle dry mud ring near outer shoulder
  const mGrad = sctx.createRadialGradient(128, 128, 68, 128, 128, 126);
  mGrad.addColorStop(0, 'rgba(30,32,36,0)');
  mGrad.addColorStop(0.62, 'rgba(110,88,62,0.22)');
  mGrad.addColorStop(1, 'rgba(104,82,56,0.58)');
  sctx.fillStyle = mGrad;
  sctx.fillRect(0, 0, 256, 256);
  // Molded concentric sidewall bead rings
  sctx.strokeStyle = 'rgba(255,255,255,0.08)';
  sctx.lineWidth = 2;
  for (const r of [84, 102, 114]) {
    sctx.beginPath();
    sctx.arc(128, 128, r, 0, Math.PI * 2);
    sctx.stroke();
  }

  return {
    treadMap: wrapCanvasTex(tc, true),
    treadNormal: makeNormalFromHeight(tHeight, tw, th, 4.0, true),
    treadRough: makeGrayTex(tRough, tw, th, true),
    sidewallMap: wrapCanvasTex(sc, false),
  };
}

/** 15. Windshield Glass Texture (Black Ceramic Frit Border + Shaken/Inspection Stickers + Subtle Wiper Sweep Dust) */
function createWindshieldTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Subtle ambient road dust film (very low alpha so view remains crystal clear!)
  ctx.fillStyle = 'rgba(195, 205, 198, 0.09)';
  ctx.fillRect(0, 0, w, h);

  // Clear dual wiper sweep arcs (cleans away dust where blades wipe!)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const [px, rad] of [[w * 0.28, 195], [w * 0.68, 195]]) {
    ctx.beginPath();
    ctx.moveTo(px, h + 18);
    ctx.arc(px, h + 18, rad, Math.PI * 1.12, Math.PI * 1.88);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fill();
  }
  ctx.restore();

  // Subtle wiper arc edge smudge lines
  ctx.strokeStyle = 'rgba(180, 174, 158, 0.14)';
  ctx.lineWidth = 3;
  for (const [px, rad] of [[w * 0.28, 195], [w * 0.68, 195]]) {
    ctx.beginPath();
    ctx.arc(px, h + 18, rad, Math.PI * 1.15, Math.PI * 1.86);
    ctx.stroke();
  }

  // Authentic black ceramic frit border around glass perimeter
  ctx.strokeStyle = 'rgba(16, 18, 22, 0.94)';
  ctx.lineWidth = 18;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Subtle top sun-shade tint band
  const tint = ctx.createLinearGradient(0, 10, 0, 48);
  tint.addColorStop(0, 'rgba(20, 45, 58, 0.28)');
  tint.addColorStop(1, 'rgba(20, 45, 58, 0)');
  ctx.fillStyle = tint;
  ctx.fillRect(12, 12, w - 24, 36);

  // Authentic Japanese Yellow Shaken (車検標章) square sticker at top center!
  ctx.fillStyle = '#eab308';
  ctx.fillRect(w * 0.5 - 12, 18, 24, 24);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(w * 0.5 - 12, 18, 24, 24);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('12', w * 0.5, 35);

  // Authentic Japanese Round 12-Month Inspection Sticker (点検整備済) at top left!
  ctx.beginPath();
  ctx.arc(46, 36, 14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(235, 242, 246, 0.85)';
  ctx.fill();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('7', 46, 40);

  return wrapCanvasTex(c, false);
}

/** 16. Weathered Yellow Japanese Kei Commercial License Plate */
function createWeatheredPlateTexture(textTop = '横浜 480', textBottom = 'あ 19-87') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 128);
  // Subtle grime & sun fade
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,240,0.12)');
  g.addColorStop(1, 'rgba(84,58,28,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 246, 118);

  // Left & Right mounting bolt heads
  for (const bx of [46, 210]) {
    ctx.beginPath();
    ctx.arc(bx, 22, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#9ca3af';
    ctx.fill();
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(textTop, 128, 44);
  ctx.font = 'bold 50px monospace';
  ctx.fillText(textBottom, 128, 102);

  return wrapCanvasTex(c, false);
}

/** 17. Hand-Painted Japanese Daruma Dashboard Mascot Texture */
function createDarumaTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 128, 128);
  // Face oval
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(64, 52, 34, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  // Bold crane eyebrows & beard
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, 42);
  ctx.quadraticCurveTo(50, 34, 60, 42);
  ctx.moveTo(68, 42);
  ctx.quadraticCurveTo(78, 34, 88, 42);
  ctx.stroke();
  // Eyes
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(50, 52, 6, 0, Math.PI * 2);
  ctx.arc(78, 52, 6, 0, Math.PI * 2);
  ctx.fill();
  // Gold belly stripes & kanji
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 24px serif';
  ctx.textAlign = 'center';
  ctx.fillText('安全', 64, 106);
  return wrapCanvasTex(c, false);
}

export function getKeiTruckTextureSuite() {
  if (cachedSuite) return cachedSuite;
  const paint = createWeatheredPaintSet();
  const bed = createCorrugatedBedSet();
  const plastic = createPlasticGrainSet();
  const dash = createDashboardGrainSet();
  const seatClean = createSeatFabricSet(false);
  const seatPatched = createSeatFabricSet(true);
  const mat = createRubberMatSet();
  const headliner = createHeadlinerSet();
  const tires = createTireSets();

  cachedSuite = {
    paint,
    bed,
    tailgateMap: createTailgateTexture(),
    plastic,
    dash,
    consoleMap: createCenterConsoleTexture(),
    seatClean,
    seatPatched,
    mat,
    doorCardMap: createDoorCardTexture(),
    headliner,
    shiftPatternMap: createShiftPatternTexture(),
    headlightLensMap: createHeadlightLensTexture(),
    tailRedMap: createTailLensTexture('#991b1b', 'rgba(248, 113, 113, 0.55)'),
    tailAmberMap: createTailLensTexture('#b45309', 'rgba(251, 191, 36, 0.65)'),
    tailWhiteMap: createTailLensTexture('#cbd5e1', 'rgba(255, 255, 255, 0.7)'),
    tires,
    windshieldMap: createWindshieldTexture(),
    plateMap: createWeatheredPlateTexture(),
    darumaMap: createDarumaTexture(),
  };
  return cachedSuite;
}

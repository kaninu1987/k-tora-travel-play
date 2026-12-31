import * as THREE from 'three';

/**
 * Photorealistic PBR Material, Procedural Normal/Roughness Map,
 * PMREM HDR Environment (IBL), Animated Water, and Filmic Post-Grade Suite.
 */

const animatedWaterTextures = [];
let cachedMaps = null;

function hash2(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u, v, period, seed) {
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

function tileableFbm(u, v, basePeriod, octaves, seed) {
  let amp = 0.5;
  let freq = basePeriod;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, freq, seed + i * 71) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildNormalTextureFromHeight(heightField, size, strength = 2.6, repeatX = 1, repeatY = 1) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hU = heightField[ym * size + x];
      const hD = heightField[yp * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function buildGrayTexture(values, size, repeatX = 1, repeatY = 1) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const c = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    data[i * 4] = c;
    data[i * 4 + 1] = c;
    data[i * 4 + 2] = c;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an HDR-style PMREM Environment cubemap for realistic PBR reflections (IBL).
 */
export function createProceduralEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#273242');

  // Sky dome gradient inside the light probe
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color('#3a6ea5') },
      midColor: { value: new THREE.Color('#d4b499') },
      horizonColor: { value: new THREE.Color('#f7cba2') },
      groundColor: { value: new THREE.Color('#26231e') },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, mix(midColor, topColor, smoothstep(0.12, 0.72, h)), smoothstep(0.0, 0.35, h))
          : mix(horizonColor * 0.45, groundColor, smoothstep(0.0, -0.35, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Bright HDR sun disc for crisp specular glints on clearcoat paint, wet mud & water
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(7.5, 6.2, 4.4) })
  );
  sunDisc.position.set(16, 22, 12);
  envScene.add(sunDisc);

  // Soft cool skylight bounce panel
  const bounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.8, 2.3), side: THREE.DoubleSide })
  );
  bounce.position.set(-18, 12, -14);
  bounce.lookAt(0, 0, 0);
  envScene.add(bounce);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Generates and caches procedural PBR map suites (Asphalt, MudRunner Deep Mud, Dirt, Terrain, Water).
 */
export function getPbrMaterialSuite(maxAnisotropy = 8) {
  if (cachedMaps) return cachedMaps;

  // 1. Japanese Mountain Asphalt (Albedo + Normal + Roughness)
  const aSize = 256;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aSize;
  aCanvas.height = aSize;
  const aCtx = aCanvas.getContext('2d');
  const aImg = aCtx.createImageData(aSize, aSize);
  const aHeight = new Float32Array(aSize * aSize);
  const aRough = new Float32Array(aSize * aSize);

  for (let y = 0; y < aSize; y++) {
    const v = y / aSize;
    for (let x = 0; x < aSize; x++) {
      const u = x / aSize;
      const grain = tileableFbm(u, v, 32, 3, 101);
      const patch = tileableFbm(u, v, 6, 3, 202);
      const crackVal = Math.abs(tileableFbm(u, v, 10, 2, 303) - 0.5);
      const crack = crackVal < 0.016 ? 1 : 0;

      // Dual tire tracks wear the asphalt darker & smoother
      const trackL = Math.exp(-Math.pow((u - 0.28) / 0.09, 2));
      const trackR = Math.exp(-Math.pow((u - 0.72) / 0.09, 2));
      const trackWear = Math.max(trackL, trackR);

      let lum = 62 + grain * 30 + (patch - 0.5) * 20 - trackWear * 11 - crack * 26;
      let r = lum;
      let g = lum + 1;
      let b = lum + 3;

      // Subtle mossy shoulder encroachment
      const shoulder = Math.max(0, 1 - Math.min(u, 1 - u) / 0.065);
      if (shoulder > 0 && patch > 0.45) {
        r = r * (1 - shoulder * 0.45) + 64 * shoulder * 0.45;
        g = g * (1 - shoulder * 0.45) + 84 * shoulder * 0.45;
        b = b * (1 - shoulder * 0.45) + 52 * shoulder * 0.45;
      }

      // Weathered white edge lines & dashed amber center line
      const edgeLine = (u > 0.055 && u < 0.088) || (u > 0.912 && u < 0.945);
      const centerLine = u > 0.486 && u < 0.514 && (y % 64) < 34;
      if (edgeLine && grain > 0.26) {
        r = 212;
        g = 214;
        b = 210;
      } else if (centerLine && grain > 0.24) {
        r = 224;
        g = 158;
        b = 58;
      }

      const idx = y * aSize + x;
      aImg.data[idx * 4] = Math.max(0, Math.min(255, r));
      aImg.data[idx * 4 + 1] = Math.max(0, Math.min(255, g));
      aImg.data[idx * 4 + 2] = Math.max(0, Math.min(255, b));
      aImg.data[idx * 4 + 3] = 255;

      aHeight[idx] = grain * 0.72 + patch * 0.28 - crack * 0.55;
      // Polished tire tracks + damp micro-patches create realistic specular variation
      aRough[idx] = Math.max(0.28, Math.min(0.95, 0.86 - trackWear * 0.24 - (patch > 0.64 ? 0.22 : 0)));
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  const asphaltMap = new THREE.CanvasTexture(aCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;
  const asphaltNormal = buildNormalTextureFromHeight(aHeight, aSize, 2.2);
  const asphaltRough = buildGrayTexture(aRough, aSize);

  // 2. MudRunner Deep Wet Mud (High-contrast sculpted tire ruts, glossy wet troughs, clumpy mud)
  const mSize = 256;
  const mCanvas = document.createElement('canvas');
  mCanvas.width = mSize;
  mCanvas.height = mSize;
  const mCtx = mCanvas.getContext('2d');
  const mImg = mCtx.createImageData(mSize, mSize);
  const mHeight = new Float32Array(mSize * mSize);
  const mRough = new Float32Array(mSize * mSize);

  for (let y = 0; y < mSize; y++) {
    const v = y / mSize;
    for (let x = 0; x < mSize; x++) {
      const u = x / mSize;
      const clod = tileableFbm(u, v, 14, 4, 511);
      const fine = tileableFbm(u, v, 36, 2, 619);
      // Deep longitudinal tire ruts meandering slightly along road
      const sway = Math.sin(v * Math.PI * 2) * 0.045;
      const rut1 = Math.exp(-Math.pow((u - (0.28 + sway)) / 0.075, 2));
      const rut2 = Math.exp(-Math.pow((u - (0.72 + sway)) / 0.075, 2));
      const rut3 = Math.exp(-Math.pow((u - (0.50 - sway * 0.8)) / 0.06, 2)) * 0.65;
      const rutDepth = Math.min(1, Math.max(rut1, rut2, rut3));

      // Raised churned mud berms beside the ruts
      const berm1 = Math.exp(-Math.pow((Math.abs(u - (0.28 + sway)) - 0.11) / 0.045, 2));
      const berm2 = Math.exp(-Math.pow((Math.abs(u - (0.72 + sway)) - 0.11) / 0.045, 2));
      const berm = Math.max(berm1, berm2);

      // Glossy water-slick pools collect inside the deep ruts
      const wetPool = Math.min(1, Math.max(0, rutDepth * 1.15 + (0.48 - clod) * 0.6));

      // Deep dark peat/clay palette (wet mud is noticeably darker than dry earth)
      const dryR = 88 + clod * 34 + fine * 14;
      const dryG = 63 + clod * 24 + fine * 10;
      const dryB = 42 + clod * 16 + fine * 8;

      const wetR = 34 + fine * 10;
      const wetG = 25 + fine * 8;
      const wetB = 18 + fine * 6;

      const r = dryR * (1 - wetPool * 0.72) + wetR * (wetPool * 0.72);
      const g = dryG * (1 - wetPool * 0.72) + wetG * (wetPool * 0.72);
      const b = dryB * (1 - wetPool * 0.72) + wetB * (wetPool * 0.72);

      const idx = y * mSize + x;
      mImg.data[idx * 4] = Math.max(0, Math.min(255, r));
      mImg.data[idx * 4 + 1] = Math.max(0, Math.min(255, g));
      mImg.data[idx * 4 + 2] = Math.max(0, Math.min(255, b));
      mImg.data[idx * 4 + 3] = 255;

      mHeight[idx] = Math.max(0, Math.min(1, 0.55 - rutDepth * 0.48 + berm * 0.28 + (clod - 0.5) * 0.45 + (fine - 0.5) * 0.16));
      // Mirror-slick water inside ruts (0.09) vs thick wet clay berms (0.58)
      mRough[idx] = Math.max(0.08, Math.min(0.84, 0.68 - wetPool * 0.58));
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  const mudMap = new THREE.CanvasTexture(mCanvas);
  mudMap.colorSpace = THREE.SRGBColorSpace;
  mudMap.wrapS = THREE.RepeatWrapping;
  mudMap.wrapT = THREE.RepeatWrapping;
  mudMap.anisotropy = maxAnisotropy;
  const mudNormal = buildNormalTextureFromHeight(mHeight, mSize, 4.4);
  const mudRough = buildGrayTexture(mRough, mSize);

  // 3. Unpaved Mountain Dirt / Gravel
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 256;
  dCanvas.height = 256;
  const dCtx = dCanvas.getContext('2d');
  const dImg = dCtx.createImageData(256, 256);
  const dHeight = new Float32Array(256 * 256);
  const dRough = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    const v = y / 256;
    for (let x = 0; x < 256; x++) {
      const u = x / 256;
      const n1 = tileableFbm(u, v, 10, 4, 733);
      const peb = tileableFbm(u, v, 40, 2, 827);
      const idx = y * 256 + x;
      dImg.data[idx * 4] = Math.min(255, 102 + n1 * 48 + peb * 24);
      dImg.data[idx * 4 + 1] = Math.min(255, 79 + n1 * 38 + peb * 19);
      dImg.data[idx * 4 + 2] = Math.min(255, 56 + n1 * 28 + peb * 14);
      dImg.data[idx * 4 + 3] = 255;
      dHeight[idx] = n1 * 0.55 + peb * 0.45;
      dRough[idx] = 0.82 + (1 - n1) * 0.14;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  const dirtMap = new THREE.CanvasTexture(dCanvas);
  dirtMap.colorSpace = THREE.SRGBColorSpace;
  dirtMap.wrapS = THREE.RepeatWrapping;
  dirtMap.wrapT = THREE.RepeatWrapping;
  dirtMap.anisotropy = maxAnisotropy;
  const dirtNormal = buildNormalTextureFromHeight(dHeight, 256, 3.0);
  const dirtRough = buildGrayTexture(dRough, 256);

  // 4. Mountain Forest Ground / Overgrown Mossy Soil
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 256;
  const gCtx = gCanvas.getContext('2d');
  const gImg = gCtx.createImageData(256, 256);
  const gHeight = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    const v = y / 256;
    for (let x = 0; x < 256; x++) {
      const u = x / 256;
      const macro = tileableFbm(u, v, 8, 4, 911);
      const blade = tileableFbm(u, v, 36, 2, 977);
      const idx = y * 256 + x;
      gImg.data[idx * 4] = 54 + macro * 42 + blade * 16;
      gImg.data[idx * 4 + 1] = 74 + macro * 48 + blade * 20;
      gImg.data[idx * 4 + 2] = 42 + macro * 26 + blade * 10;
      gImg.data[idx * 4 + 3] = 255;
      gHeight[idx] = macro * 0.6 + blade * 0.4;
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  const terrainMap = new THREE.CanvasTexture(gCanvas);
  terrainMap.colorSpace = THREE.SRGBColorSpace;
  terrainMap.wrapS = THREE.RepeatWrapping;
  terrainMap.wrapT = THREE.RepeatWrapping;
  terrainMap.repeat.set(16, 48);
  terrainMap.anisotropy = maxAnisotropy;
  const terrainNormal = buildNormalTextureFromHeight(gHeight, 256, 2.5, 16, 48);

  // 5. Animated Rippling Water Normal Map
  const wSize = 256;
  const wHeight = new Float32Array(wSize * wSize);
  for (let y = 0; y < wSize; y++) {
    const v = y / wSize;
    for (let x = 0; x < wSize; x++) {
      const u = x / wSize;
      const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.25;
      const w2 = Math.cos((u * 3 - v * 5) * Math.PI * 2) * 0.22;
      const rip = tileableFbm(u, v, 12, 3, 1201) * 0.55;
      wHeight[y * wSize + x] = 0.5 + w1 * 0.35 + w2 * 0.35 + (rip - 0.27);
    }
  }
  const waterNormalBase = buildNormalTextureFromHeight(wHeight, wSize, 2.1, 3, 3);

  cachedMaps = {
    asphaltMap,
    asphaltNormal,
    asphaltRough,
    mudMap,
    mudNormal,
    mudRough,
    dirtMap,
    dirtNormal,
    dirtRough,
    terrainMap,
    terrainNormal,
    waterNormalBase,
  };
  return cachedMaps;
}

/**
 * Creates a glossy, rippling photorealistic water material with live UV animation.
 */
export function createPhotorealWaterMaterial({
  color = '#1b5d70',
  opacity = 0.80,
  repeatX = 3,
  repeatY = 3,
  speedX = 0.045,
  speedY = 0.08,
  normalScale = 0.55,
} = {}) {
  const suite = getPbrMaterialSuite();
  const nMap = suite.waterNormalBase.clone();
  nMap.needsUpdate = true;
  nMap.wrapS = THREE.RepeatWrapping;
  nMap.wrapT = THREE.RepeatWrapping;
  nMap.repeat.set(repeatX, repeatY);

  animatedWaterTextures.push({ tex: nMap, speedX, speedY });

  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.07,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.95,
    envMapIntensity: 1.95,
    normalMap: nMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    transparent: true,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

/**
 * Advances all water normal maps smoothly each frame for living river/puddle ripples.
 */
export function updateAnimatedWater(dt) {
  for (const item of animatedWaterTextures) {
    item.tex.offset.x = (item.tex.offset.x + item.speedX * dt) % 1;
    item.tex.offset.y = (item.tex.offset.y + item.speedY * dt) % 1;
  }
}

/**
 * Upgrades loaded GLB materials with clearcoat automotive paint, IBL reflections, and soft shadows.
 */
export function upgradeGlbPbrMaterials(root, role = 'prop', maxAnisotropy = 8) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const upgradeOne = (mat) => {
      if (!mat) return mat;
      if (mat.map) mat.map.anisotropy = maxAnisotropy;
      if (mat.normalMap) mat.normalMap.anisotropy = maxAnisotropy;

      const name = `${obj.name} ${mat.name || ''}`.toLowerCase();
      if (role === 'truck' && mat.isMeshStandardMaterial) {
        const isGlass = mat.transparent || name.includes('glass') || name.includes('window');
        const isTire = name.includes('wheel') || name.includes('tire') || name.includes('rubber');
        const isChrome = name.includes('chrome') || name.includes('mirror') || name.includes('light');

        if (isGlass) {
          return new THREE.MeshPhysicalMaterial({
            color: mat.color,
            map: mat.map,
            roughness: 0.08,
            metalness: 0.15,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
            transparent: true,
            opacity: Math.min(0.42, mat.opacity || 0.35),
            envMapIntensity: 2.0,
          });
        }
        if (!isTire && !name.includes('interior') && !name.includes('seat') && !name.includes('dash')) {
          return new THREE.MeshPhysicalMaterial({
            color: mat.color,
            map: mat.map,
            normalMap: mat.normalMap,
            roughness: isChrome ? 0.18 : Math.min(0.42, mat.roughness ?? 0.38),
            metalness: isChrome ? 0.85 : Math.max(0.14, mat.metalness ?? 0.16),
            clearcoat: isChrome ? 0.4 : 0.82,
            clearcoatRoughness: 0.18,
            envMapIntensity: isChrome ? 1.85 : 1.35,
          });
        }
        mat.envMapIntensity = isTire ? 0.55 : 0.95;
        return mat;
      }

      if (mat.isMeshStandardMaterial) {
        mat.envMapIntensity = role === 'haruka' ? 0.88 : 1.15;
      }
      return mat;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(upgradeOne);
    } else {
      obj.material = upgradeOne(obj.material);
    }
  });
}

/**
 * Authentic PlayStation 1 (PS1) Hardware Post-Process Filter:
 * - True 240p vertical virtual resolution (320x240 at 4:3, 426x240 at 16:9)
 * - 15-bit RGB555 color quantization (32 levels per channel = 32,768 colors)
 * - Hardware-style 4x4 Bayer ordered dithering in virtual pixel space
 * - Subtle CRT scanline & warm golden-hour contrast
 */
export const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVirtualRes: { value: new THREE.Vector2(426, 240) },
    colorLevels: { value: 31.0 }, // 5-bit per channel (0..31) = authentic PS1 15-bit RGB555!
    ditherStrength: { value: 0.72 },
    scanlineStrength: { value: 0.08 },
    vignetteStrength: { value: 0.22 },
    saturation: { value: 1.06 },
    contrast: { value: 1.06 },
    warmth: { value: 0.025 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uVirtualRes;
    uniform float colorLevels;
    uniform float ditherStrength;
    uniform float scanlineStrength;
    uniform float vignetteStrength;
    uniform float saturation;
    uniform float contrast;
    uniform float warmth;
    varying vec2 vUv;

    // Authentic 4x4 Bayer ordered dithering matrix (values -0.5 .. +0.5)
    float bayer4x4(vec2 p) {
      int x = int(mod(p.x, 4.0));
      int y = int(mod(p.y, 4.0));
      int idx = y * 4 + x;
      float m = 0.0;
      if (idx == 0) m = 0.0;
      else if (idx == 1) m = 8.0;
      else if (idx == 2) m = 2.0;
      else if (idx == 3) m = 10.0;
      else if (idx == 4) m = 12.0;
      else if (idx == 5) m = 4.0;
      else if (idx == 6) m = 14.0;
      else if (idx == 7) m = 6.0;
      else if (idx == 8) m = 3.0;
      else if (idx == 9) m = 11.0;
      else if (idx == 10) m = 1.0;
      else if (idx == 11) m = 9.0;
      else if (idx == 12) m = 15.0;
      else if (idx == 13) m = 7.0;
      else if (idx == 14) m = 13.0;
      else m = 5.0;
      return (m / 16.0) - 0.5;
    }

    void main() {
      // 1. Snap UV to crisp PS1 240p virtual pixel grid
      vec2 pixCoord = floor(vUv * uVirtualRes);
      vec2 snappedUv = (pixCoord + 0.5) / uVirtualRes;
      vec4 tex = texture2D(tDiffuse, snappedUv);
      vec3 col = tex.rgb;

      // 2. Warm retro grade + contrast
      col.r *= (1.0 + warmth);
      col.b *= (1.0 - warmth * 0.6);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, saturation);
      col = (col - 0.5) * contrast + 0.5;

      // 3. Gentle CRT vignette
      vec2 centered = snappedUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * vignetteStrength * 2.1;
      col *= clamp(vig, 0.66, 1.0);

      // 4. PS1 4x4 Bayer ordered dithering + 15-bit RGB555 quantization (32 levels/channel)
      float d = bayer4x4(pixCoord) * (ditherStrength / colorLevels);
      col = clamp(col + d, 0.0, 1.0);
      col = floor(col * colorLevels + 0.5) / colorLevels;

      // 5. Subtle 240p CRT horizontal scanline feel
      float scan = 1.0 - scanlineStrength * (0.5 - 0.5 * cos(vUv.y * uVirtualRes.y * 6.2831853));
      col *= scan;

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildMultiRoomBuilding } from './buildingGenerator.js';
import { buildCarryableItemMesh } from './cargoBed3D.js';
import {
  buildDesertScenery,
  buildPowerLineNetwork,
  buildRealisticCedarForest,
  buildRoadsideGrassAndFerns,
  buildRuinedCityBlocks,
  buildSculptedValleyTerrain,
  sampleValleyTerrainY,
} from './foliageAndTerrain.js';
import { buildHighDetailKeiTruck } from './keiTruckModel.js';
import {
  createPhotorealWaterMaterial,
  getPbrMaterialSuite,
  upgradeGlbPbrMaterials,
} from './pbrMaterials.js';
import {
  augmentTruckCockpit,
  buildDrivingSchoolBuilding,
  buildGuardrailStrip,
  buildVendingMachine,
  buildWeatheredBoulder,
  createRoadSign,
} from './sceneryProps.js';

export async function loadAllAssets() {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();

  const [truckGltf, harukaGltf, enemiesGltf, propsGltf, asphaltTex, groundTex] = await Promise.all([
    gltfLoader.loadAsync('assets/models/kei_truck.glb'),
    gltfLoader.loadAsync('assets/models/haruka.glb'),
    gltfLoader.loadAsync('assets/models/enemies.glb'),
    gltfLoader.loadAsync('assets/models/props.glb'),
    texLoader.loadAsync('assets/textures/asphalt_cracked.png'),
    texLoader.loadAsync('assets/textures/ground_overgrown.png'),
  ]);

  asphaltTex.colorSpace = THREE.SRGBColorSpace;
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.anisotropy = 8;

  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.wrapS = THREE.RepeatWrapping;
  groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.anisotropy = 8;

  upgradeGlbPbrMaterials(truckGltf.scene, 'truck', 8);
  upgradeGlbPbrMaterials(harukaGltf.scene, 'haruka', 8);
  upgradeGlbPbrMaterials(enemiesGltf.scene, 'prop', 8);
  upgradeGlbPbrMaterials(propsGltf.scene, 'prop', 8);

  const findTop = (scene, name) => {
    const found = scene.getObjectByName(name);
    if (!found) throw new Error(`Missing GLB node: ${name}`);
    return found;
  };

  return {
    truckScene: truckGltf.scene,
    harukaScene: harukaGltf.scene,
    enemyTemplates: {
      boar: findTop(enemiesGltf.scene, 'MutantBoar'),
      raider: findTop(enemiesGltf.scene, 'Raider'),
      sentry: findTop(enemiesGltf.scene, 'Sentry'),
    },
    propTemplates: {
      ToriiGate: findTop(propsGltf.scene, 'ToriiGate'),
      UtilityPole: findTop(propsGltf.scene, 'UtilityPole'),
      KonbiniRuin: findTop(propsGltf.scene, 'KonbiniRuin'),
      LootCrate: findTop(propsGltf.scene, 'LootCrate'),
      TrafficCone: findTop(propsGltf.scene, 'TrafficCone'),
      GateBarrier: findTop(propsGltf.scene, 'GateBarrier'),
    },
    asphaltTex,
    groundTex,
  };
}

export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color('#1f4870') },
    uHorizon: { value: new THREE.Color('#f0a875') },
    uGround: { value: new THREE.Color('#272d26') },
    uSunDir: { value: new THREE.Vector3(0.42, 0.34, -0.84).normalize() },
    uSunColor: { value: new THREE.Color('#fff2d1') },
    uSunStrength: { value: 1.0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(mat3(modelMatrix) * position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -1.0, 1.0);
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(max(h, 1e-4), 0.50))
          : mix(uHorizon, uGround, pow(max(-h, 1e-4), 0.45));

        // Atmospheric Mie scattering halo + HDR sun disc (feeds UnrealBloomPass!)
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float mie = pow(sunDot, 12.0) * 0.42 + pow(sunDot, 96.0) * 0.85;
        float disc = smoothstep(0.9975, 0.9993, sunDot) * 2.6;
        col += uSunColor * (mie + disc) * uSunStrength * smoothstep(-0.08, 0.05, h);

        // Soft high-altitude wispy cloud bands
        float cloud = sin(dir.x * 7.0 + dir.z * 3.5) * cos(dir.z * 6.0 - dir.x * 2.5);
        float cloudMask = smoothstep(0.08, 0.45, h) * smoothstep(0.88, 0.35, h) * smoothstep(0.15, 0.75, cloud * 0.5 + 0.5);
        col = mix(col, mix(uHorizon * 1.15, vec3(1.0), 0.35), cloudMask * 0.22);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), mat);
  return { mesh, uniforms };
}

export function createRainSystem() {
  const count = 1800;
  const positions = new Float32Array(count * 2 * 3);
  const streakLen = 0.82;
  const windTiltX = -0.14;
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 34;
    const y = Math.random() * 18;
    const z = (Math.random() - 0.5) * 34;
    const base = i * 6;
    positions[base] = x;
    positions[base + 1] = y;
    positions[base + 2] = z;
    positions[base + 3] = x + windTiltX;
    positions[base + 4] = y - streakLen;
    positions[base + 5] = z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: '#d8ecff',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.visible = false;
  lines.frustumCulled = false;
  lines.userData = { streakLen, windTiltX };
  return lines;
}

const WEATHER_PRESETS = {
  clear: {
    zenith: new THREE.Color('#214b74'),
    horizon: new THREE.Color('#f0a672'),
    ground: new THREE.Color('#282e26'),
    fogColor: new THREE.Color('#d9a882'),
    fogDensity: 0.0052,
    sunColor: new THREE.Color('#fff0d2'),
    sunIntensity: 2.7,
    hemiIntensity: 1.35,
  },
  rain: {
    zenith: new THREE.Color('#1a2430'),
    horizon: new THREE.Color('#4d5f70'),
    ground: new THREE.Color('#181f24'),
    fogColor: new THREE.Color('#475866'),
    fogDensity: 0.013,
    sunColor: new THREE.Color('#9db9d4'),
    sunIntensity: 1.15,
    hemiIntensity: 0.92,
  },
  toxic_fog: {
    zenith: new THREE.Color('#2a3b1f'),
    horizon: new THREE.Color('#809e40'),
    ground: new THREE.Color('#1f2818'),
    fogColor: new THREE.Color('#77963a'),
    fogDensity: 0.022,
    sunColor: new THREE.Color('#c7df75'),
    sunIntensity: 1.25,
    hemiIntensity: 1.0,
  },
  landslide: {
    zenith: new THREE.Color('#3b4c5e'),
    horizon: new THREE.Color('#d29a6b'),
    ground: new THREE.Color('#322922'),
    fogColor: new THREE.Color('#bf926c'),
    fogDensity: 0.0082,
    sunColor: new THREE.Color('#ffe0b5'),
    sunIntensity: 2.2,
    hemiIntensity: 1.2,
  },
};

export function applyWeatherAtmosphere(weather, scene, skyUniforms, sunLight, hemiLight, rainPoints) {
  const p = WEATHER_PRESETS[weather] ?? WEATHER_PRESETS.clear;
  skyUniforms.uZenith.value.copy(p.zenith);
  skyUniforms.uHorizon.value.copy(p.horizon);
  skyUniforms.uGround.value.copy(p.ground);
  if (skyUniforms.uSunStrength) {
    skyUniforms.uSunStrength.value = weather === 'rain' ? 0.12 : weather === 'toxic_fog' ? 0.35 : 1.0;
  }
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.copy(p.fogColor);
    scene.fog.density = p.fogDensity;
  }
  sunLight.color.copy(p.sunColor);
  sunLight.intensity = p.sunIntensity;
  hemiLight.intensity = p.hemiIntensity;
  rainPoints.visible = weather === 'rain';
}

export function lerpWeatherAtmosphere(weather, dt, scene, skyUniforms, sunLight, hemiLight, rainPoints) {
  const p = WEATHER_PRESETS[weather] ?? WEATHER_PRESETS.clear;
  const k = Math.min(1, dt * 1.1);
  skyUniforms.uZenith.value.lerp(p.zenith, k);
  skyUniforms.uHorizon.value.lerp(p.horizon, k);
  skyUniforms.uGround.value.lerp(p.ground, k);
  if (skyUniforms.uSunStrength) {
    const targetSun = weather === 'rain' ? 0.12 : weather === 'toxic_fog' ? 0.35 : 1.0;
    skyUniforms.uSunStrength.value += (targetSun - skyUniforms.uSunStrength.value) * k;
  }
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.lerp(p.fogColor, k);
    scene.fog.density += (p.fogDensity - scene.fog.density) * k;
  }
  sunLight.color.lerp(p.sunColor, k);
  sunLight.intensity += (p.sunIntensity - sunLight.intensity) * k;
  hemiLight.intensity += (p.hemiIntensity - hemiLight.intensity) * k;
  rainPoints.visible = weather === 'rain';
}

function createContactShadow(radius = 1.4) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { uOpacity: { value: 0.48 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float alpha = (1.0 - smoothstep(0.15, 1.0, d)) * uOpacity;
        gl_FragColor = vec4(0.02, 0.03, 0.05, alpha);
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.03;
  return m;
}

/**
 * Creates a live-updating 1990s Japanese Kei Truck analog instrument cluster
 * with warm amber incandescent backlighting, mechanical 6-digit odometer, fuel/oil/temp sub-gauges,
 * central speedometer, right tachometer, and warning lamps (PKB / OIL / ENG / 4WD / CLU).
 */
function create3DDashCluster() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const draw = (v) => {
    const lit = Boolean(v.engineOn);
    // Matte recessed cluster housing
    ctx.fillStyle = lit ? '#0c0a08' : '#090a0c';
    ctx.fillRect(0, 0, 512, 176);

    // Subtle warm amber incandescent backlight glow when engine/ignition is ON
    if (lit) {
      const bgGlow = ctx.createRadialGradient(256, 88, 20, 256, 88, 240);
      bgGlow.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
      bgGlow.addColorStop(1, 'rgba(120, 53, 15, 0.04)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, 512, 176);
    }

    ctx.strokeStyle = '#252930';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 506, 170);

    const dialInk = lit ? '#f5c26b' : '#7b828c';
    const needleCol = lit ? '#ff6b2b' : '#b8532a';

    // Helper for authentic 90s analog dial
    const drawDial = (cx, cy, r, maxVal, val, redStart, label, step, showNums = false) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#111316';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#3c424c';
      ctx.stroke();

      const startAng = Math.PI * 0.78;
      const sweep = Math.PI * 1.44;

      if (redStart < maxVal) {
        const rs = startAng + (redStart / maxVal) * sweep;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 7, rs, startAng + sweep);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 5;
        ctx.stroke();
      }

      for (let i = 0; i <= maxVal; i += step) {
        const ang = startAng + (i / maxVal) * sweep;
        const inner = r - 12;
        const outer = r - 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
        ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
        ctx.strokeStyle = i >= redStart ? '#ef4444' : dialInk;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (showNums) {
          ctx.fillStyle = i >= redStart ? '#f87171' : dialInk;
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(i), cx + Math.cos(ang) * (r - 22), cy + Math.sin(ang) * (r - 22) + 4);
        }
      }

      ctx.fillStyle = lit ? '#c49854' : '#64748b';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, cy - 16);

      // Tapered incandescent needle
      const clamped = Math.max(0, Math.min(maxVal, val));
      const nAng = startAng + (clamped / maxVal) * sweep;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(nAng) * 8, cy - Math.sin(nAng) * 8);
      ctx.lineTo(cx + Math.cos(nAng) * (r - 11), cy + Math.sin(nAng) * (r - 11));
      ctx.strokeStyle = needleCol;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#2c3138';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    };

    // Left Sub-Dial: Fuel Gauge (E..F) + Oil Level mini bar
    drawDial(84, 74, 48, 100, v.fuel ?? 80, 101, 'FUEL', 25, false);
    ctx.fillStyle = dialInk;
    ctx.font = 'bold 10px monospace';
    ctx.fillText('E', 50, 106);
    ctx.fillText('F', 112, 106);

    // Center Large Speedometer (0..140 km/h) + Mechanical 6-Digit Drum Odometer ("184392")!
    const kmh = Math.abs(v.speed) * 3.6;
    drawDial(248, 86, 72, 140, kmh, 140, 'km/h', 20, true);
    ctx.fillStyle = '#07080a';
    ctx.fillRect(212, 110, 72, 18);
    ctx.strokeStyle = '#333942';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(212, 110, 72, 18);
    const odoKm = 184392 + Math.floor(Math.max(0, -(v.z || 0)) / 100);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(odoKm).padStart(6, '0'), 248, 123);

    // Right Tachometer (0..8 x1000 RPM)
    drawDial(412, 82, 62, 8, (v.rpm || 0) / 1000, 7, 'x1000', 1, true);

    // Bottom Warning Indicator Lamp Strip (PKB / OIL / ENG / 4WD / CLU)
    const drawLamp = (x, y, text, active, color) => {
      ctx.fillStyle = active ? color : '#171b20';
      ctx.fillRect(x, y, 42, 19);
      ctx.strokeStyle = '#2a3038';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, 42, 19);
      ctx.fillStyle = active ? '#0b0e11' : '#3d4550';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(text, x + 21, y + 13);
    };

    const lowOil = (v.oil ?? 100) < 22;
    drawLamp(24, 144, 'PKB', v.handbrake, '#ef4444');
    drawLamp(72, 144, 'OIL', !lit || lowOil, '#ef4444');
    drawLamp(120, 144, 'ENG', !lit, '#f59e0b');
    drawLamp(364, 144, '4WD', v.fourWheelDrive, '#22c55e');
    drawLamp(412, 144, 'CLU', v.clutch >= 0.62, '#38bdf8');

    // Gear badge box at bottom right corner
    const gText = v.gear === -1 ? 'R' : v.gear === 0 ? 'N' : `${v.gear}`;
    ctx.fillStyle = '#0c1015';
    ctx.fillRect(462, 138, 34, 28);
    ctx.strokeStyle = v.gearGrindFlash > 0 ? '#ef4444' : '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(462, 138, 34, 28);
    ctx.fillStyle = v.gear === -1 ? '#f87171' : v.gear === 0 ? '#38bdf8' : '#fbbf24';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(gText, 479, 159);

    texture.needsUpdate = true;
  };

  return { texture, draw };
}

export function buildTruckRig(templates) {
  const root = new THREE.Group();
  root.name = 'PlayerKeiTruck';

  const truckClone = buildHighDetailKeiTruck();
  root.add(truckClone);

  const shadow = createContactShadow(2.2);
  shadow.scale.set(0.86, 1, 1.34);
  root.add(shadow);

  // Passenger seat Haruka (left seat in RHD kei truck)
  const harukaRoot = new THREE.Group();
  const harukaClone = templates.harukaScene.clone(true);
  harukaRoot.add(harukaClone);
  harukaRoot.position.set(-0.38, 0.69, -0.58);
  root.add(harukaRoot);

  // Live 3D Instrument Cluster recessed inside molded binnacle hood behind steering wheel!
  const dashCluster = create3DDashCluster();
  const clusterGeo = new THREE.PlaneGeometry(0.36, 0.118);
  const clusterMat = new THREE.MeshBasicMaterial({ map: dashCluster.texture });
  const clusterMesh = new THREE.Mesh(clusterGeo, clusterMat);
  clusterMesh.position.set(0.32, 1.136, -1.112);
  clusterMesh.rotation.x = -0.05;
  root.add(clusterMesh);

  // 3D Handbrake Lever between driver & passenger seats (exact VR grab center: 0.06, 0.72, -0.52!)
  const hbBoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.055, 0.19),
    new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.85 })
  );
  hbBoot.position.set(0.06, 0.615, -0.52);
  root.add(hbBoot);

  const handbrakePivot = new THREE.Group();
  handbrakePivot.position.set(0.06, 0.62, -0.52);
  const hbBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.014, 0.24, 10),
    new THREE.MeshStandardMaterial({ color: '#272c33', roughness: 0.55, metalness: 0.5 })
  );
  hbBar.position.set(0, 0.11, -0.045);
  hbBar.rotation.x = -0.42;
  const hbGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.017, 0.105, 12),
    new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.78 })
  );
  hbGrip.position.set(0, 0.215, -0.09);
  hbGrip.rotation.x = -0.42;
  const hbBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 10),
    new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.22, metalness: 0.9 })
  );
  hbBtn.position.set(0, 0.264, -0.112);
  hbBtn.rotation.x = -0.42;
  handbrakePivot.add(hbBar, hbGrip, hbBtn);
  root.add(handbrakePivot);

  // Subtle warm cab instrument ambient light so dashboard grain & steering wheel read naturally without bloom blowout
  const cabLight = new THREE.PointLight('#ffbe70', 0.26, 2.2);
  cabLight.position.set(0.14, 1.32, -0.78);
  root.add(cabLight);

  const cockpitExtra = augmentTruckCockpit(root);

  const steeringWheel = truckClone.getObjectByName('SteeringWheelPivot') ?? null;
  const gearShifter = truckClone.getObjectByName('GearShifterPivot') ?? null;
  const wiperL = truckClone.getObjectByName('WiperLPivot') ?? null;
  const wiperR = truckClone.getObjectByName('WiperRPivot') ?? null;
  const snorkelAssembly = truckClone.getObjectByName('SnorkelAssembly') ?? null;
  const wheelSteerFL = truckClone.getObjectByName('WheelSteerFL') ?? null;
  const wheelSteerFR = truckClone.getObjectByName('WheelSteerFR') ?? null;
  const pedalClutch = truckClone.getObjectByName('PedalClutchPivot') ?? null;
  const pedalBrake = truckClone.getObjectByName('PedalBrakePivot') ?? null;
  const pedalGas = truckClone.getObjectByName('PedalGasPivot') ?? null;
  const ignitionKey = truckClone.getObjectByName('IgnitionKeyPivot') ?? null;
  const wheels = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']
    .map((n) => truckClone.getObjectByName(n))
    .filter(Boolean);

  const harukaHead = harukaClone.getObjectByName('HeadPivot') ?? null;

  const cargoBedGroup = new THREE.Group();
  cargoBedGroup.name = 'CargoBed3D';
  root.add(cargoBedGroup);

  const truckMats = truckClone.userData?.mats || {};

  return {
    root,
    steeringWheel,
    gearShifter,
    handbrakePivot,
    wiperL,
    wiperR,
    snorkelAssembly,
    cargoBedGroup,
    wheels,
    wheelSteerFL,
    wheelSteerFR,
    pedalClutch,
    pedalBrake,
    pedalGas,
    ignitionKey,
    brakeLightMat: truckMats.tailRedMat ?? null,
    reverseLightMat: truckMats.tailWhiteMat ?? null,
    harukaRoot,
    harukaHead,
    mascotPivot: cockpitExtra.mascotPivot,
    headlights: cockpitExtra.headlights,
    lensMat: cockpitExtra.lensMat,
    updateDashCluster: dashCluster.draw,
  };
}

export function buildWeaponViewmodel() {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.30,
    metalness: 0.74,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#374151',
    roughness: 0.40,
    metalness: 0.68,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#6b3f20',
    roughness: 0.72,
    metalness: 0.05,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#e5b94c',
    roughness: 0.25,
    metalness: 0.92,
  });
  const spentBrassMat = new THREE.MeshStandardMaterial({
    color: '#5c4b2a',
    roughness: 0.58,
    metalness: 0.65,
  });
  const tritiumMat = new THREE.MeshBasicMaterial({ color: '#4ade80' });

  // Main frame (receiver + top strap)
  const frameLower = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.13), steelMat);
  frameLower.position.set(0, 0.008, -0.02);
  const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, 0.125), steelMat);
  topStrap.position.set(0, 0.068, -0.025);
  group.add(frameLower, topStrap);

  // Heavy ribbed 6-inch barrel + underlug
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0165, 0.255, 8), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.052, -0.21);
  const barrelRib = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.245), darkSteelMat);
  barrelRib.position.set(0, 0.067, -0.205);
  const underlug = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.024, 0.225), darkSteelMat);
  underlug.position.set(0, 0.031, -0.195);
  const bore = new THREE.Mesh(
    new THREE.CircleGeometry(0.0085, 10),
    new THREE.MeshBasicMaterial({ color: '#05070a' })
  );
  bore.position.set(0, 0.052, -0.339);
  bore.rotation.y = Math.PI;
  group.add(barrel, barrelRib, underlug, bore);

  // Rear iron sight (notched) + Front glowing tritium sight post (aligned along x=0, y=0.086)
  const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.013, 0.016), darkSteelMat);
  rearSightL.position.set(-0.009, 0.081, 0.032);
  const rearSightR = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.013, 0.016), darkSteelMat);
  rearSightR.position.set(0.009, 0.081, 0.032);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.016, 0.018), darkSteelMat);
  frontPost.position.set(0, 0.081, -0.322);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.0042, 0.005), tritiumMat);
  frontDot.position.set(0, 0.086, -0.312);
  group.add(rearSightL, rearSightR, frontPost, frontDot);

  // Swing-out 6-shot Cylinder Pivot (swings out to the left on reload!)
  const cylinderPivot = new THREE.Group();
  cylinderPivot.position.set(-0.024, 0.016, -0.028);
  const cylinderMesh = new THREE.Group();
  cylinderMesh.position.set(0.024, 0.022, 0);

  const cylBody = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.068, 12), darkSteelMat);
  cylBody.rotation.x = Math.PI / 2;
  cylinderMesh.add(cylBody);

  // 6 visible brass cartridge rims in the cylinder chambers
  const chamberRounds = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const roundMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.072, 8), brassMat.clone());
    roundMesh.rotation.x = Math.PI / 2;
    roundMesh.position.set(Math.sin(ang) * 0.0155, Math.cos(ang) * 0.0155, 0.003);
    cylinderMesh.add(roundMesh);
    chamberRounds.push(roundMesh);
  }

  // Ejector rod attached to cylinder crane
  const ejectorRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.095, 8), steelMat);
  ejectorRod.rotation.x = Math.PI / 2;
  ejectorRod.position.set(0, 0, -0.068);
  cylinderMesh.add(ejectorRod);

  cylinderPivot.add(cylinderMesh);
  group.add(cylinderPivot);

  // Exposed Hammer (cocks back and drops on shot)
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, 0.046, 0.044);
  const hammerSpur = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.026, 0.022), darkSteelMat);
  hammerSpur.position.set(0, 0.012, 0.008);
  hammerSpur.rotation.x = -0.35;
  hammerPivot.add(hammerSpur);
  group.add(hammerPivot);

  // Trigger guard & walnut grip
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 12, Math.PI * 1.15), darkSteelMat);
  guard.position.set(0, -0.025, -0.005);
  guard.rotation.y = Math.PI / 2;
  guard.rotation.z = Math.PI * 0.9;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.115, 0.046), woodMat);
  grip.position.set(0, -0.062, 0.062);
  grip.rotation.x = 0.34;
  group.add(guard, grip);

  // Exact muzzle tip anchor & multi-plane star muzzle flash (aligned 1:1 with barrel bore!)
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.052, -0.345);
  group.add(muzzlePoint);

  const flashMat = new THREE.MeshBasicMaterial({
    color: '#ffe484',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), flashMat);
  muzzleFlash.scale.set(1.0, 1.0, 2.2);
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.position.z -= 0.04;
  group.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight('#ffbe55', 0, 5.5);
  muzzleLight.position.copy(muzzlePoint.position);
  group.add(muzzleLight);

  group.visible = false;
  return {
    group,
    muzzlePoint,
    muzzleFlash,
    muzzleLight,
    cylinderPivot,
    cylinderMesh,
    ejectorRod,
    hammerPivot,
    chamberRounds,
    brassColor: brassMat.color.clone(),
    spentColor: spentBrassMat.color.clone(),
  };
}

/**
 * Physical 3D spent brass shell casings ejected from the revolver cylinder during reload!
 */
export function createShellCasingSystem(scene) {
  const casings = [];
  const geo = new THREE.CylinderGeometry(0.0065, 0.0072, 0.036, 7);
  const mat = new THREE.MeshStandardMaterial({
    color: '#e6be53',
    roughness: 0.24,
    metalness: 0.94,
  });

  return {
    eject(originWorld, cameraQuat, count = 4) {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraQuat);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cameraQuat);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cameraQuat);
      const n = Math.max(1, Math.min(6, count));
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(originWorld);
        mesh.position.addScaledVector(right, -0.02 + (Math.random() - 0.5) * 0.04);
        mesh.position.addScaledVector(up, (Math.random() - 0.5) * 0.03);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        scene.add(mesh);
        const vel = new THREE.Vector3()
          .addScaledVector(right, -0.75 - Math.random() * 0.75)
          .addScaledVector(up, 0.9 + Math.random() * 0.75)
          .addScaledVector(fwd, -0.35 - Math.random() * 0.45);
        casings.push({
          mesh,
          vel,
          spin: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18),
          life: 2.8,
          floorY: originWorld.y - 1.38,
        });
      }
    },
    update(dt) {
      for (let i = casings.length - 1; i >= 0; i--) {
        const c = casings[i];
        c.life -= dt;
        if (c.life <= 0) {
          scene.remove(c.mesh);
          casings.splice(i, 1);
          continue;
        }
        c.vel.y -= 9.8 * dt;
        c.mesh.position.addScaledVector(c.vel, dt);
        c.mesh.rotation.x += c.spin.x * dt;
        c.mesh.rotation.y += c.spin.y * dt;
        c.mesh.rotation.z += c.spin.z * dt;
        if (c.mesh.position.y < c.floorY) {
          c.mesh.position.y = c.floorY;
          c.vel.y = Math.abs(c.vel.y) * 0.32;
          c.vel.x *= 0.6;
          c.vel.z *= 0.6;
          c.spin.multiplyScalar(0.5);
        }
      }
    },
  };
}

function createWaypointBeacon() {
  const beacon = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(0.32, 0.65, 16, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 8;
  beacon.add(beam);

  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.75, 0),
    new THREE.MeshBasicMaterial({ color: '#fde047' })
  );
  diamond.name = 'BeaconDiamond';
  diamond.position.y = 5.4;
  beacon.add(diamond);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 1.9, 24),
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  beacon.add(ring);

  return beacon;
}

/**
 * Builds a ribbon road mesh following centerX(z) and elevation(z) cleanly.
 */
function buildRoadRibbon(zStart, zEnd, step, halfWidth, getCenterX, getY, asphaltTex, isWet = false) {
  const numRows = Math.ceil(Math.abs(zEnd - zStart) / step) + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < numRows; i++) {
    const z = zStart - i * step;
    const cx = getCenterX(z);
    const y = getY(z) + 0.02;
    const vCoord = (i * step) / 6.0;

    positions.push(cx - halfWidth, y, z);
    uvs.push(0, vCoord);
    positions.push(cx + halfWidth, y, z);
    uvs.push(1, vCoord);

    if (i < numRows - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const pbr = getPbrMaterialSuite();
  const mat = new THREE.MeshPhysicalMaterial({
    map: pbr.asphaltMap,
    normalMap: pbr.asphaltNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: pbr.asphaltRough,
    roughness: isWet ? 0.34 : 0.92,
    metalness: isWet ? 0.14 : 0.04,
    clearcoat: isWet ? 0.85 : 0.08,
    clearcoatRoughness: isWet ? 0.12 : 0.65,
    envMapIntensity: isWet ? 1.85 : 0.85,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a MudRunner-style sculpted 3D mud bog with deep tire ruts, raised churned berms,
 * glossy wet-mud PBR clearcoat, and shimmering water ribbons pooling inside the ruts.
 */
function buildMudBogRibbon(zStart, zEnd, halfWidth, getCenterX, getY) {
  const group = new THREE.Group();
  const pbr = getPbrMaterialSuite();
  const cols = 20;
  const stepZ = 1.6;
  const rows = Math.max(4, Math.ceil(Math.abs(zEnd - zStart) / stepZ) + 1);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < rows; r++) {
    const tZ = r / (rows - 1);
    const z = zStart + (zEnd - zStart) * tZ;
    const cx = getCenterX(z);
    const baseY = getY(z);
    const edgeFade = Math.sin(tZ * Math.PI); // Smooth entry/exit taper
    const sway = Math.sin(tZ * Math.PI * 3.0) * 0.65;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const localX = (u - 0.5) * 2 * halfWidth;
      // Sculpted twin deep tire ruts + raised wet mud berms beside each rut
      const dLeft = Math.abs(localX - (-2.3 + sway));
      const dRight = Math.abs(localX - (2.3 + sway));
      const dMid = Math.abs(localX - sway * 0.4);
      const rutL = Math.exp(-(dLeft * dLeft) / 0.55);
      const rutR = Math.exp(-(dRight * dRight) / 0.55);
      const rutM = Math.exp(-(dMid * dMid) / 0.65) * 0.55;
      const bermL = Math.exp(-Math.pow(dLeft - 1.05, 2) / 0.25);
      const bermR = Math.exp(-Math.pow(dRight - 1.05, 2) / 0.25);
      const clodNoise = Math.sin(localX * 3.1 + z * 0.85) * Math.cos(localX * 1.7 - z * 0.6) * 0.055;

      const sideTaper = Math.sin(u * Math.PI);
      const relief = (-0.11 * Math.max(rutL, rutR, rutM) + 0.14 * Math.max(bermL, bermR) + clodNoise) * edgeFade * sideTaper;
      const y = baseY + 0.075 * edgeFade + relief;

      positions.push(cx + localX, y, z);
      uvs.push(u * 1.5, Math.abs(z - zStart) / 5.5);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mudMat = new THREE.MeshPhysicalMaterial({
    map: pbr.mudMap,
    normalMap: pbr.mudNormal,
    normalScale: new THREE.Vector2(2.2, 2.2),
    roughnessMap: pbr.mudRough,
    roughness: 0.72,
    metalness: 0.06,
    clearcoat: 0.94,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const mudMesh = new THREE.Mesh(geo, mudMat);
  mudMesh.receiveShadow = true;
  group.add(mudMesh);

  // Muddy water pooling inside the deep tire troughs (live rippling reflections!)
  const rutWaterMat = createPhotorealWaterMaterial({
    color: '#2c2419',
    opacity: 0.74,
    repeatX: 2,
    repeatY: 4,
    speedX: 0.015,
    speedY: 0.03,
    normalScale: 0.45,
  });
  for (let z = zStart - 3; z >= zEnd + 3; z -= 6.5) {
    const cx = getCenterX(z);
    const y = getY(z);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 1.45, 6.8), rutWaterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(cx, y + 0.055, z);
    group.add(pool);
  }

  return group;
}

function addPaintedLine(group, zStart, zEnd, step, offsetX, width, color, getCenterX, getY, dashed = false) {
  const mat = new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -2 });
  const len = Math.abs(zEnd - zStart);
  const seg = dashed ? 3.5 : step;
  for (let d = 0; d < len; d += dashed ? 7.5 : step) {
    const z0 = zStart - d;
    const z1 = Math.max(zEnd, z0 - seg);
    const zm = (z0 + z1) * 0.5;
    const cx0 = getCenterX(z0) + offsetX;
    const cx1 = getCenterX(z1) + offsetX;
    const y0 = getY(z0) + 0.04;
    const y1 = getY(z1) + 0.04;
    const dx = cx1 - cx0;
    const dz = z1 - z0;
    const dy = y1 - y0;
    const segLen = Math.hypot(dx, dz, dy);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, segLen), mat);
    mesh.position.set((cx0 + cx1) * 0.5, (y0 + y1) * 0.5, zm);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(-dx, -dz);
    mesh.rotation.x = -Math.PI / 2 + Math.atan2(dy, Math.hypot(dx, dz));
    group.add(mesh);
  }
}

function addStopLine(group, x, z, y, width, color = '#f8fafc') {
  const bar = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 0.65),
    new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  bar.rotation.x = -Math.PI / 2;
  bar.position.set(x, y + 0.05, z);
  group.add(bar);
}

/**
 * Overhauled Driving School Course (教習所コース):
 *  - Straightaway launch + 2nd gear shift (0 .. -120)
 *  - Authentic S-Curve & Crank (-120 .. -245)
 *  - Real 9.5 deg Hill Start Ramp (-245 .. -340, mid-slope stop at -278, crest at -302)
 *  - Downhill Engine-Brake descent to Graduation Gate (-340 .. -410)
 */
export function buildTutorialStage(templates) {
  const group = new THREE.Group();
  const stageLength = 408;

  const getCenterX = (z) => {
    if (z > -120) return 0;
    if (z > -245) {
      const t = (-120 - z) / 125; // 0..1
      // Smooth S-curve followed by tighter crank bend
      return Math.sin(t * Math.PI * 2) * 7.2;
    }
    return 0;
  };

  const getElevation = (_x, z) => {
    // Hill ramp between z=-252 and z=-336, crest at z=-302 (+5.2m -> ~9.5 deg climb!)
    if (z <= -252 && z >= -302) {
      const t = (-252 - z) / 50; // 0..1
      const y = 2.6 * (1 - Math.cos(t * Math.PI));
      const dyDz = -2.6 * Math.sin(t * Math.PI) * (Math.PI / 50); // negative because z decreases
      const slopeForward = Math.atan(-dyDz); // positive when climbing toward -Z
      return { y, slopeForward };
    }
    if (z < -302 && z >= -342) {
      const t = (-302 - z) / 40; // 0..1
      const y = 2.6 * (1 + Math.cos(t * Math.PI));
      const dyDz = 2.6 * Math.sin(t * Math.PI) * (Math.PI / 40);
      const slopeForward = Math.atan(-dyDz); // negative downhill
      return { y, slopeForward };
    }
    return { y: 0, slopeForward: 0 };
  };

  const getRoadCorridor = (z) => {
    const cx = getCenterX(z);
    // Guardrails sit at ±5.65m and truck half-width is ~0.78m -> keep center inside ±4.65m!
    const halfWidth = z <= -114 && z >= -347 ? 4.65 : 5.2;
    return { centerX: cx, halfWidth };
  };

  // Continuous 3D sculpted valley terrain (mountain embankments & ridges, flat yard for HQ)
  const getY = (z) => getElevation(0, z).y;
  const tutFlatZones = [{ x: -15, z: -18, radius: 14 }];
  group.add(buildSculptedValleyTerrain(stageLength, 5.8, getCenterX, getY, templates.groundTex, tutFlatZones));

  // Road surface ribbon
  const road = buildRoadRibbon(
    18,
    -430,
    2.5,
    5.4,
    getCenterX,
    getY,
    templates.asphaltTex
  );
  group.add(road);

  // Road markings
  addPaintedLine(group, 10, -420, 4, -4.6, 0.16, '#e2e8f0', getCenterX, getY);
  addPaintedLine(group, 10, -420, 4, 4.6, 0.16, '#e2e8f0', getCenterX, getY);
  addPaintedLine(group, 10, -420, 4, 0, 0.14, '#facc15', getCenterX, getY, true);

  // Hill ramp support embankments (visual realism so the hill looks solid!)
  const rampWallMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.9 });
  for (let z = -256; z >= -338; z -= 4) {
    const h = getElevation(0, z).y;
    if (h < 0.25) continue;
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, h, 4.2), rampWallMat);
      wall.position.set(side * 5.6, h * 0.5, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
    }
  }

  // Stop lines at key checkpoints
  addStopLine(group, 0, -55, 0, 9.2, '#38bdf8');
  addStopLine(group, 0, -120, 0, 9.2, '#38bdf8');
  addStopLine(group, 0, -278, getElevation(0, -278).y, 9.2, '#f97316'); // Hill stop line!
  addStopLine(group, 0, -385, 0, 9.2, '#f8fafc'); // Graduation stop line!

  // Cones lining S-curve & crank
  const obstacles = [];
  const coneTpl = templates.propTemplates.TrafficCone;
  for (let z = -124; z >= -240; z -= 9.5) {
    const cx = getCenterX(z);
    for (const side of [-1, 1]) {
      const ox = cx + side * 4.55;
      const c = coneTpl.clone(true);
      c.position.set(ox, 0, z);
      group.add(c);
      obstacles.push({ x: ox, z, radius: 0.42, isCone: true, hit: false });
    }
  }

  // Utility poles + sagging overhead power lines
  const poleTpl = templates.propTemplates.UtilityPole;
  const tutPoles = [];
  for (let z = -20; z >= -380; z -= 42) {
    const cx = getCenterX(z);
    const py = getY(z);
    const px = cx + 8.2;
    const pole = poleTpl.clone(true);
    pole.position.set(px, py, z);
    pole.rotation.z = 0.04;
    group.add(pole);
    tutPoles.push({ x: px, y: py, z, side: 1 });
  }
  group.add(buildPowerLineNetwork(tutPoles));

  // Driving School Headquarters building beside the start line
  const hq = buildDrivingSchoolBuilding();
  hq.position.set(-16.5, 0, -16);
  hq.rotation.y = Math.PI * 0.38;
  group.add(hq);

  // Roadside illuminated vending machine angled toward oncoming driver
  const vend = buildVendingMachine();
  vend.position.set(-8.6, 0, -22);
  vend.rotation.y = Math.PI * 0.24;
  group.add(vend);

  // Authentic Japanese road signs
  const signScurve = createRoadSign('SCURVE');
  signScurve.position.set(6.2, 0, -112);
  group.add(signScurve);

  const signHill = createRoadSign('HILL');
  signHill.position.set(6.2, 0, -246);
  group.add(signHill);

  const signStopHill = createRoadSign('STOP');
  signStopHill.position.set(6.2, getElevation(0, -278).y, -278);
  group.add(signStopHill);

  const signGrad = createRoadSign('GRAD');
  signGrad.position.set(6.8, 0, -378);
  group.add(signGrad);

  // Continuous metal guardrails along S-curve & Hill Ramp
  group.add(buildGuardrailStrip(-115, -345, 4.0, -5.65, getCenterX, getY));
  group.add(buildGuardrailStrip(-115, -345, 4.0, 5.65, getCenterX, getY));

  // Realistic branching Japanese cedar forest, distant sprites & roadside grass/ferns
  group.add(buildRealisticCedarForest(stageLength, 5.8, getCenterX, getY, 0.95, tutFlatZones));
  group.add(buildRoadsideGrassAndFerns(stageLength, 5.4, getCenterX, getY, 0.9));

  // Graduation Gate Barrier
  const gateClone = templates.propTemplates.GateBarrier.clone(true);
  gateClone.position.set(0, 0, -392);
  group.add(gateClone);
  const gateArmPivot = gateClone.getObjectByName('GateArmPivot') ?? gateClone.children[0] ?? null;

  // Distant Torii beyond exit gate
  const torii = templates.propTemplates.ToriiGate.clone(true);
  torii.position.set(0, 0, -412);
  torii.scale.setScalar(1.3);
  group.add(torii);

  const waypointBeacon = createWaypointBeacon();
  group.add(waypointBeacon);

  // Build exact 3D ground height sampler & solid colliders for on-foot character physics
  const getGroundY = (x, z) => {
    const roadY = getElevation(x, z).y;
    const cx = getCenterX(z);
    if (Math.abs(x - cx) <= 5.6) return roadY;
    const terrainY = sampleValleyTerrainY(x, z, 5.8, getCenterX, getY, stageLength, tutFlatZones);
    return Math.max(roadY - 0.14, terrainY);
  };

  group.updateMatrixWorld(true);
  const colliders = [];
  const addBoxCollider = (obj, pad = 0.08) => {
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty()) {
      colliders.push({
        type: 'box',
        minX: box.min.x - pad,
        maxX: box.max.x + pad,
        minZ: box.min.z - pad,
        maxZ: box.max.z + pad,
      });
    }
  };
  addBoxCollider(hq, 0.12);
  addBoxCollider(vend, 0.08);
  for (const p of tutPoles) {
    colliders.push({ type: 'circle', x: p.x, z: p.z, r: 0.36 });
  }

  return {
    group,
    stageLength,
    roadHalfWidth: 5.4,
    obstacles,
    colliders,
    enemies: [],
    crates: [],
    scavengeZone: null,
    gateArmPivot,
    waypointBeacon,
    goalZ: -408,
    getElevation,
    getGroundY,
    getRoadCorridor,
    getSurface: () => 'asphalt',
    getWaterDepth: () => 0,
  };
}

/**
 * Helper to build a continuous dirt/gravel side-branch road ribbon along a 2D polyline.
 */
function buildBranchRoadRibbon(points, halfWidth, getYAt, mat) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let accumLen = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    // Right-hand perpendicular vector
    const nx = -tz / tLen;
    const nz = tx / tLen;
    if (i > 0) accumLen += Math.hypot(p.x - prev.x, p.z - prev.z);

    const lx = p.x - nx * halfWidth;
    const lz = p.z - nz * halfWidth;
    const rx = p.x + nx * halfWidth;
    const rz = p.z + nz * halfWidth;
    const ly = getYAt(lx, lz) + 0.055;
    const ry = getYAt(rx, rz) + 0.055;

    positions.push(lx, ly, lz, rx, ry, rz);
    uvs.push(0, accumLen * 0.14, 1, accumLen * 0.14);

    if (i < points.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Overhauled v6.0 Post-Apocalyptic Road Trip Stage:
 *  - ZERO guardrails (open shoulders, branching forks, off-road freedom!)
 *  - 4 distinct Biomes: mountain_pass, plains, desert, ruined_city
 *  - Longer, sweeping winding roads + 3 branching side-roads (buildings, depots, dead-end ambushes!)
 *  - Enterable Multi-Room Ruined Buildings (scaling 2 -> 4 -> 6 rooms by Day) with carryable 3D loot items
 *  - Roaming wild boars on roads & off-road terrain (damages hull if rammed!)
 */
export function buildRoadStage(templates, route, day, escalation = null) {
  const group = new THREE.Group();
  const stageLength = route.distance;
  const biome = route.biome || 'mountain_pass';
  const openOffroad = biome === 'plains' || biome === 'desert';
  const seed = day * 2.13 + (biome === 'desert' ? 4.3 : biome === 'plains' ? 1.9 : biome === 'ruined_city' ? 6.1 : 0.7);
  const slopeMult = escalation?.slopeAmpMult ?? 1.0;
  const rockMult = escalation?.rockCountMult ?? 1.0;
  const puddleMult = escalation?.puddleCountMult ?? 1.0;
  const enemyHpMult = escalation?.enemyHpMult ?? 1.0;

  // Sweeping, winding road curves (gentler in ruined city, dramatic in mountain pass & plains!)
  const curveAmp1 = biome === 'ruined_city' ? 11.0 : biome === 'mountain_pass' ? 24.0 : 28.0;
  const curveAmp2 = biome === 'ruined_city' ? 5.5 : 15.0;
  const getCenterX = (z) => {
    if (z > -25) return 0;
    const d = -z;
    const fade = Math.min(1, d / 55) * Math.min(1, Math.max(0, (stageLength - d) / 65));
    return (Math.sin(d * 0.0092 + seed) * curveAmp1 + Math.sin(d * 0.0044 - seed * 0.5) * curveAmp2) * fade;
  };

  const getRoadY = (z) => {
    const d = Math.max(0, -z);
    if (d < 25 || d > stageLength - 25) return 0;
    const env = Math.min(1, (d - 25) / 40) * Math.min(1, (stageLength - 25 - d) / 40);
    const freq = biome === 'mountain_pass' ? 0.015 : 0.0105;
    const baseAmp =
      biome === 'mountain_pass'
        ? (route.weather === 'toxic_fog' ? 4.4 : 3.4)
        : biome === 'desert'
          ? 2.1
          : biome === 'plains'
            ? 1.5
            : 0.75;
    return (1 - Math.cos((d - 25) * freq)) * baseAmp * slopeMult * env;
  };

  // --- Plan 3 Branching Fork Side-Roads & Multi-Room Building Flat Zones FIRST ---
  const branches = [];
  const flatZones = [];
  const branchConfigs = [
    {
      id: 'branch_early',
      frac: 0.27,
      side: day % 2 === 0 ? -1 : 1,
      lenX: 46,
      lenZ: -38,
      kind: 'building',
      label: day >= 3 ? '旧ロードサイド診療所' : '旧ロードサイド商店',
      size: day >= 4 ? 'medium' : 'small',
      loot: ['engine_oil', 'fuel', 'repair', 'ammo'],
    },
    {
      id: 'branch_mid',
      frac: 0.55,
      side: day % 2 === 0 ? 1 : -1,
      lenX: 52,
      lenZ: -44,
      kind: 'building',
      label: day >= 5 ? '旧スーパーマーケット廃墟' : day >= 3 ? '旧整備工場＆事務所' : '廃墟ドライブイン',
      size: day >= 5 ? 'large' : day >= 3 ? 'medium' : 'small',
      loot: day >= 3 ? ['engine_oil', 'fuel', 'engine_part', 'scrap', 'rifle_mod'] : ['engine_oil', 'fuel', 'engine_part', 'medkit'],
    },
    {
      id: 'branch_late',
      frac: 0.77,
      side: day % 2 === 0 ? -1 : 1,
      lenX: 48,
      lenZ: -32,
      kind: Math.random() < 0.55 ? 'deadend' : 'building',
      label: '奥地の廃倉庫',
      size: day >= 4 ? 'large' : 'medium',
      loot: ['engine_oil', 'fuel', 'engine_part', 'repair', 'medkit'],
    },
  ];

  for (const cfg of branchConfigs) {
    const startZ = -Math.round(stageLength * cfg.frac);
    const startX = getCenterX(startZ);
    const baseY = getRoadY(startZ);
    const pts = [];
    const segs = 10;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const curveBulge = Math.sin(t * Math.PI) * 9.0 * cfg.side;
      const px = startX + cfg.side * (cfg.lenX * t) + curveBulge * 0.35;
      const pz = startZ + cfg.lenZ * t;
      pts.push({ x: px, z: pz });
      flatZones.push({ x: px, z: pz, y: baseY, radius: i === segs ? 18 : 8.5 });
    }
    branches.push({
      ...cfg,
      startX,
      startZ,
      baseY,
      points: pts,
    });
  }

  // Also add a main-roadside scavenge building clearing at ~42% distance
  const mainBldgZ = -Math.round(stageLength * 0.42);
  const mainBldgSide = day % 2 === 0 ? 1 : -1;
  const mainBldgX = getCenterX(mainBldgZ) + mainBldgSide * 15.5;
  const mainBldgY = getRoadY(mainBldgZ);
  flatZones.push({ x: mainBldgX, z: mainBldgZ, y: mainBldgY, radius: 17 });

  // Exact 3D ground height & 2D slope sampler for BOTH road & off-road terrain!
  const getGroundY = (x, z) => {
    const roadY = getRoadY(z);
    const cx = getCenterX(z);
    if (Math.abs(x - cx) <= 6.5) return roadY;
    const terrainY = sampleValleyTerrainY(x, z, 6.8, getCenterX, getRoadY, stageLength, flatZones, biome);
    return terrainY;
  };

  const getElevation = (x, z) => {
    const y = getGroundY(x, z);
    const eps = 1.2;
    const yAhead = getGroundY(x, z - eps);
    const yBehind = getGroundY(x, z + eps);
    const slopeForward = Math.atan((yAhead - yBehind) / (2 * eps));
    return { y, slopeForward };
  };

  // Helper: distance to nearest branch road polyline
  const distToBranch = (x, z) => {
    let best = Infinity;
    for (const br of branches) {
      for (let i = 0; i < br.points.length - 1; i++) {
        const a = br.points[i];
        const b = br.points[i + 1];
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const lenSq = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
        const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
        if (d < best) best = d;
      }
    }
    return best;
  };

  // Dynamic road corridor (WIDE OPEN in plains/desert; branches & flat clearings open everywhere!)
  const getRoadCorridor = (z) => {
    const cx = getCenterX(z);
    if (openOffroad) {
      return { centerX: cx, halfWidth: 84 };
    }
    // Mountain Pass / Ruined City: widen corridor smoothly whenever near a branch or roadside building!
    let minX = cx - 10.5;
    let maxX = cx + 10.5;
    for (const fz of flatZones) {
      if (Math.abs(z - fz.z) < fz.radius + 14) {
        minX = Math.min(minX, fz.x - fz.radius - 4);
        maxX = Math.max(maxX, fz.x + fz.radius + 4);
      }
    }
    return { centerX: (minX + maxX) * 0.5, halfWidth: (maxX - minX) * 0.5, mainRoadX: cx };
  };

  const pbrSuite = getPbrMaterialSuite();
  group.add(buildSculptedValleyTerrain(stageLength, 6.8, getCenterX, getRoadY, templates.groundTex, flatZones, biome));

  // Main winding highway ribbon (NO guardrails anywhere!)
  const road = buildRoadRibbon(
    20,
    -stageLength - 35,
    3.5,
    6.4,
    getCenterX,
    getRoadY,
    templates.asphaltTex,
    route.weather === 'rain'
  );
  group.add(road);

  addPaintedLine(group, 10, -stageLength - 20, 6, -5.5, 0.18, '#e2e8f0', getCenterX, getRoadY);
  addPaintedLine(group, 10, -stageLength - 20, 6, 5.5, 0.18, '#e2e8f0', getCenterX, getRoadY);
  addPaintedLine(group, 10, -stageLength - 20, 6, 0, 0.16, '#f59e0b', getCenterX, getRoadY, true);

  // Build visible Branching Side-Road Ribbons + Fork Signposts!
  const dirtMat = new THREE.MeshStandardMaterial({
    map: pbrSuite.dirtMap,
    normalMap: pbrSuite.dirtNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: pbrSuite.dirtRough,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const br of branches) {
    group.add(buildBranchRoadRibbon(br.points, 4.4, getGroundY, dirtMat));
    // Place rustic fork warning sign at branch mouth
    const fSign = createRoadSign('SCURVE');
    fSign.position.set(br.startX + br.side * 7.6, br.baseY, br.startZ + 4.0);
    group.add(fSign);
  }

  // Biome-specific environment scenery (NO guardrails!)
  if (biome === 'desert') {
    group.add(buildDesertScenery(stageLength, 6.8, getCenterX, getRoadY, flatZones));
  } else if (biome === 'ruined_city') {
    group.add(buildRuinedCityBlocks(stageLength, 6.8, getCenterX, getRoadY, flatZones));
  } else if (biome === 'plains') {
    group.add(buildRealisticCedarForest(stageLength, 24.0, getCenterX, getRoadY, 0.42, flatZones));
    group.add(buildRoadsideGrassAndFerns(stageLength, 6.8, getCenterX, getRoadY, 0.95));
  } else {
    group.add(buildRealisticCedarForest(stageLength, 7.6, getCenterX, getRoadY, 1.15, flatZones));
    group.add(buildRoadsideGrassAndFerns(stageLength, 6.4, getCenterX, getRoadY, 1.0));
  }

  // Roadside utility poles + sagging power lines (keep clear of branch mouths & flat zones!)
  const poleTpl = templates.propTemplates.UtilityPole;
  const toriiTpl = templates.propTemplates.ToriiGate;
  const roadPoles = [];
  for (let z = -34; z >= -stageLength + 25; z -= 44) {
    const cx = getCenterX(z);
    const y = getRoadY(z);
    const px = cx + 8.6;
    if (flatZones.some((fz) => Math.hypot(px - fz.x, z - fz.z) < fz.radius + 3)) continue;
    const pole = poleTpl.clone(true);
    pole.position.set(px, y, z);
    pole.rotation.z = 0.05;
    group.add(pole);
    roadPoles.push({ x: px, y, z, side: 1 });

    if (biome === 'mountain_pass' && route.weather === 'toxic_fog' && Math.abs(z) % 88 < 44) {
      const t = toriiTpl.clone(true);
      t.position.set(cx, y, z);
      t.scale.setScalar(1.35);
      group.add(t);
    }
  }
  group.add(buildPowerLineNetwork(roadPoles));

  const signDest = createRoadSign('YOKOHAMA');
  signDest.position.set(getCenterX(-40) + 7.8, getRoadY(-40), -40);
  group.add(signDest);

  // Obstacles (weathered boulders / rubble)
  const obstacles = [];
  const rockCount = Math.max(4, Math.round((route.weather === 'landslide' ? 16 : 6) * rockMult));
  for (let i = 0; i < rockCount; i++) {
    const rz = -65 - ((stageLength - 130) * (i + 0.5)) / rockCount;
    const cx = getCenterX(rz);
    const rx = cx + (i % 2 === 0 ? -2.9 : 2.9);
    if (flatZones.some((fz) => Math.hypot(rx - fz.x, rz - fz.z) < fz.radius + 2)) continue;
    const ry = getGroundY(rx, rz);
    const radius = 0.82 + (i % 3) * 0.24;
    const rock = buildWeatheredBoulder(radius, i + day * 7);
    rock.position.set(rx, ry + radius * 0.56, rz);
    rock.rotation.set(i * 0.7, i * 1.1, 0.25);
    group.add(rock);
    obstacles.push({ x: rx, z: rz, radius, isCone: false });
  }

  // Stage containers
  const colliders = [];
  const enemies = [];
  const crates = [];
  const worldItems = [];
  const buildings = [];

  const stageRef = { group, colliders, enemies, crates, worldItems, buildings };

  // --- Spawn Enterable Multi-Room Buildings (Main Roadside + Branch Destinations!) ---
  const mainBldgSize = day >= 5 ? 'large' : day >= 3 ? 'medium' : 'small';
  const mainBldg = buildMultiRoomBuilding(stageRef, templates, {
    id: 'bldg_main_road',
    label: biome === 'ruined_city' ? '廃墟スーパー・1号館' : '街道沿いの廃墟コンビニ',
    x: mainBldgX,
    y: mainBldgY,
    z: mainBldgZ,
    rotQuarters: mainBldgSide > 0 ? 3 : 1, // Entrance faces toward the main road!
    size: mainBldgSize,
    biome,
    day,
    enemyHpMult,
    lootKinds: day >= 3 ? ['engine_oil', 'fuel', 'engine_part', 'repair', 'ammo'] : ['engine_oil', 'fuel', 'scrap'],
  });
  buildings.push(mainBldg);

  // Branch end landmarks (Buildings OR Dead-End Ambush Traps!)
  for (const br of branches) {
    const endPt = br.points[br.points.length - 1];
    if (br.kind === 'building') {
      const b = buildMultiRoomBuilding(stageRef, templates, {
        id: `bldg_${br.id}`,
        label: br.label,
        x: endPt.x + br.side * 5.5,
        y: br.baseY,
        z: endPt.z - 4.0,
        rotQuarters: br.side > 0 ? 3 : 1,
        size: br.size,
        biome,
        day,
        enemyHpMult,
        lootKinds: br.loot,
      });
      buildings.push(b);
    } else {
      // Dead-End Ruin & Ambush Trap! Collapsed rocks + glowing bait oil/fuel + lurking boars/raiders!
      for (let r = -1; r <= 1; r++) {
        const blk = buildWeatheredBoulder(1.7, Math.abs(Math.round(endPt.z)) + r * 5);
        blk.position.set(endPt.x + r * 3.1, br.baseY + 1.1, endPt.z - 5.5);
        group.add(blk);
        obstacles.push({ x: endPt.x + r * 3.1, z: endPt.z - 5.5, radius: 1.7, isCone: false });
      }
      // Bait carryable items at dead-end
      for (const [idx, kind] of ['engine_oil', 'fuel'].entries()) {
        const ix = endPt.x + (idx === 0 ? -1.8 : 1.8);
        const iz = endPt.z - 1.5;
        const m = buildCarryableItemMesh(kind, true);
        m.position.set(ix, br.baseY + 0.05, iz);
        group.add(m);
        worldItems.push({
          id: `witem_dead_${br.id}_${idx}`,
          kind,
          mesh: m,
          x: ix,
          y: br.baseY + 0.05,
          z: iz,
          collected: false,
          carried: false,
        });
      }
      // Ambush guardians at the dead-end!
      for (let g = 0; g < 2; g++) {
        const ek = g === 0 ? 'raider' : 'boar';
        const tpl = templates.enemyTemplates[ek];
        if (!tpl) continue;
        const em = tpl.clone(true);
        em.position.set(endPt.x + (g === 0 ? -3.0 : 3.2), br.baseY, endPt.z - 3.5);
        group.add(em);
        enemies.push({
          id: `en_dead_${br.id}_${g}`,
          kind: ek,
          mesh: em,
          hp: Math.round(60 * enemyHpMult),
          maxHp: Math.round(60 * enemyHpMult),
          alive: true,
          speed: ek === 'boar' ? 4.5 : 2.8,
          attackCooldown: 1.1,
          hitFlash: 0,
          baseY: br.baseY,
          isRoamingRoadBeast: ek === 'boar',
        });
      }
    }
  }

  // --- Roaming Wild Beasts (Mutant Boars) crossing roads & off-road fields (ramming damages truck!) ---
  const roadBeastCount = 5 + day;
  const boarTpl = templates.enemyTemplates.boar;
  if (boarTpl) {
    for (let i = 0; i < roadBeastCount; i++) {
      const bz = -95 - ((stageLength - 180) * (i + 0.35)) / roadBeastCount;
      const cx = getCenterX(bz);
      const offroadSpread = openOffroad && i % 2 === 1 ? (i % 4 === 1 ? 18 : -18) : (i % 2 === 0 ? -2.4 : 2.4);
      const bx = cx + offroadSpread;
      const by = getGroundY(bx, bz);
      const em = boarTpl.clone(true);
      em.position.set(bx, by, bz);
      group.add(em);
      enemies.push({
        id: `en_roam_boar_${i}`,
        kind: 'boar',
        mesh: em,
        hp: Math.round((54 + day * 8) * enemyHpMult),
        maxHp: Math.round((54 + day * 8) * enemyHpMult),
        alive: true,
        speed: 4.3,
        attackCooldown: 1.0,
        hitFlash: 0,
        baseY: by,
        isRoamingRoadBeast: true,
        roamCenterX: bx,
        roamPhase: i * 1.37,
        roamAmp: openOffroad ? 7.5 : 4.2,
      });
    }
  }

  const scavengeZone = { x: mainBldg.entranceX, z: mainBldg.entranceZ, radius: 15.0 };

  // Surface hazard zones: PBR dirt, MudRunner deep mud bogs, & puddles
  const surfaceZones = [];
  const puddleMat = createPhotorealWaterMaterial({
    color: '#284a63',
    opacity: 0.80,
    repeatX: 2,
    repeatY: 2,
    speedX: 0.03,
    speedY: 0.045,
    normalScale: 0.55,
  });

  if (biome !== 'desert') {
    const dirtSegments = [
      { zMin: -Math.round(stageLength * 0.38), zMax: -Math.round(stageLength * 0.28) },
      { zMin: -Math.round(stageLength * 0.86), zMax: -Math.round(stageLength * 0.74) },
    ];
    for (const seg of dirtSegments) {
      surfaceZones.push({ type: 'dirt', zMin: seg.zMin, zMax: seg.zMax, xCenter: null, radius: 0 });
      for (let z = seg.zMax; z >= seg.zMin; z -= 8) {
        const cx = getCenterX(z);
        const y = getRoadY(z);
        const patch = new THREE.Mesh(new THREE.PlaneGeometry(11.8, 8.4), dirtMat);
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(cx, y + 0.045, z);
        patch.receiveShadow = true;
        group.add(patch);
      }
    }

    // MudRunner Deep Mud Bogs (not in arid desert!)
    const mudSegments =
      day >= 3 || route.weather === 'rain' || route.weather === 'landslide'
        ? [
            { zMax: -Math.round(stageLength * 0.22), zMin: -Math.round(stageLength * 0.22) - 28 },
            { zMax: -Math.round(stageLength * 0.68), zMin: -Math.round(stageLength * 0.68) - 32 },
          ]
        : [{ zMax: -Math.round(stageLength * 0.32), zMin: -Math.round(stageLength * 0.32) - 26 }];

    for (const seg of mudSegments) {
      surfaceZones.push({ type: 'mud', zMin: seg.zMin, zMax: seg.zMax, xCenter: null, radius: 0 });
      group.add(buildMudBogRibbon(seg.zMax, seg.zMin, 5.9, getCenterX, getRoadY));
      const signZ = seg.zMax + 7;
      const mudSign = createRoadSign('MUD');
      mudSign.position.set(getCenterX(signZ) + 7.2, getRoadY(signZ), signZ);
      group.add(mudSign);
    }

    const puddleCount = Math.max(2, Math.round((route.weather === 'rain' ? 8 : 4) * puddleMult));
    for (let i = 0; i < puddleCount; i++) {
      const pz = -55 - ((stageLength - 110) * (i + 0.35)) / puddleCount;
      const cx = getCenterX(pz);
      const px = cx + (i % 2 === 0 ? -1.8 : 1.8);
      const py = getRoadY(pz);
      const rad = 2.6 + (i % 2) * 0.8;
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(rad, 22), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(px, py + 0.055, pz);
      group.add(puddle);
      surfaceZones.push({ type: 'puddle', zMin: pz - rad, zMax: pz + rad, xCenter: px, radius: rad });
    }
  }

  const getSurface = (x, z) => {
    const cx = getCenterX(z);
    const onMainRoad = Math.abs(x - cx) <= 6.6;
    if (onMainRoad) {
      for (const sz of surfaceZones) {
        if (sz.type === 'mud' && z >= sz.zMin && z <= sz.zMax) return 'mud';
      }
      for (const sz of surfaceZones) {
        if (sz.type === 'puddle') {
          if (Math.hypot(x - sz.xCenter, z - (sz.zMin + sz.zMax) * 0.5) <= sz.radius) return 'puddle';
        }
      }
      for (const sz of surfaceZones) {
        if (sz.type === 'dirt' && z >= sz.zMin && z <= sz.zMax) return 'dirt';
      }
      return 'asphalt';
    }
    if (distToBranch(x, z) <= 4.8) return 'dirt';
    if (biome === 'desert') return 'sand';
    if (biome === 'plains') return 'grass';
    return 'dirt';
  };

  // Flooded road crossings (Day 3+ or rainy routes, not in dry desert)
  const floodedZones = [];
  if (biome !== 'desert' && (day >= 3 || route.weather === 'rain')) {
    const floodSpecs =
      day >= 4 || route.weather === 'rain'
        ? [
            { zMid: -Math.round(stageLength * 0.35), halfLen: 18, deepSign: 1 },
            { zMid: -Math.round(stageLength * 0.65), halfLen: 20, deepSign: -1 },
          ]
        : [{ zMid: -Math.round(stageLength * 0.64), halfLen: 18, deepSign: 1 }];

    const shallowMat = createPhotorealWaterMaterial({
      color: '#257c8f',
      opacity: 0.72,
      repeatX: 3,
      repeatY: 2,
      speedX: 0.04,
      speedY: 0.075,
      normalScale: 0.65,
    });
    const deepMat = createPhotorealWaterMaterial({
      color: '#061a2c',
      opacity: 0.90,
      repeatX: 2,
      repeatY: 2,
      speedX: -0.035,
      speedY: 0.09,
      normalScale: 0.78,
    });
    const safePoleMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.5 });
    const dangerPoleMat = new THREE.MeshStandardMaterial({ color: '#f87171', emissive: '#ef4444', emissiveIntensity: 1.7 });

    for (const spec of floodSpecs) {
      const zMin = spec.zMid - spec.halfLen;
      const zMax = spec.zMid + spec.halfLen;
      floodedZones.push({ zMin, zMax, deepSign: spec.deepSign, maxDepth: day >= 4 ? 0.84 : 0.74 });

      const fSignZ = zMax + 8;
      const fSign = createRoadSign('FLOOD');
      fSign.position.set(getCenterX(fSignZ) + 7.2, getRoadY(fSignZ), fSignZ);
      group.add(fSign);

      for (let z = zMax; z >= zMin; z -= 6) {
        const cx = getCenterX(z);
        const y = getRoadY(z);
        const fullWater = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 6.4), shallowMat);
        fullWater.rotation.x = -Math.PI / 2;
        fullWater.position.set(cx, y + 0.18, z);
        group.add(fullWater);

        const deepChannel = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 6.4), deepMat);
        deepChannel.rotation.x = -Math.PI / 2;
        deepChannel.position.set(cx + spec.deepSign * 2.8, y + 0.21, z);
        group.add(deepChannel);
      }

      for (const pz of [zMax - 2, spec.zMid, zMin + 2]) {
        const cx = getCenterX(pz);
        const y = getRoadY(pz);
        const safePole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.85, 8), safePoleMat);
        safePole.position.set(cx - spec.deepSign * 5.8, y + 0.92, pz);
        group.add(safePole);

        const dangerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.85, 8), dangerPoleMat);
        dangerPole.position.set(cx + spec.deepSign * 5.8, y + 0.92, pz);
        group.add(dangerPole);
      }
    }
  }

  const getWaterDepth = (x, z) => {
    for (const fz of floodedZones) {
      if (z >= fz.zMin && z <= fz.zMax) {
        const cx = getCenterX(z);
        if (Math.abs(x - cx) > 7.5) return 0; // Going around off-road avoids road flooding!
        const sideNorm = Math.max(-1, Math.min(1, ((x - cx) * fz.deepSign) / 5.2));
        const t = (sideNorm + 1) * 0.5;
        return 0.24 + t * (fz.maxDepth - 0.24);
      }
    }
    return getSurface(x, z) === 'puddle' ? 0.15 : 0;
  };

  // Goal Torii Gate
  const goalZ = -stageLength;
  const goalX = getCenterX(goalZ);
  const goalTorii = toriiTpl.clone(true);
  goalTorii.position.set(goalX, 0, goalZ);
  goalTorii.scale.setScalar(1.65);
  group.add(goalTorii);

  const waypointBeacon = createWaypointBeacon();
  group.add(waypointBeacon);

  // Add rock/pole/torii colliders (building wall colliders were already added by buildMultiRoomBuilding!)
  for (const obs of obstacles) {
    if (!obs.isCone) colliders.push({ type: 'circle', x: obs.x, z: obs.z, r: obs.radius + 0.12 });
  }
  for (const p of roadPoles) {
    colliders.push({ type: 'circle', x: p.x, z: p.z, r: 0.36 });
  }
  colliders.push({ type: 'circle', x: goalX - 3.2, z: goalZ, r: 0.45 });
  colliders.push({ type: 'circle', x: goalX + 3.2, z: goalZ, r: 0.45 });

  return {
    group,
    biome,
    openOffroad,
    stageLength,
    roadHalfWidth: 6.4,
    obstacles,
    colliders,
    enemies,
    crates,
    worldItems,
    buildings,
    branches,
    scavengeZone,
    floodedZones,
    gateArmPivot: null,
    waypointBeacon,
    goalX,
    goalZ,
    getElevation,
    getGroundY,
    getRoadCorridor,
    getSurface,
    getWaterDepth,
  };
}

export function spawnEncounterActors(stage, templates, kind, truckZ, day, mode) {
  const baseZ = truckZ - 15;
  const cx = stage.getRoadCorridor(baseZ).centerX;
  const elevY = stage.getElevation(cx, baseZ).y;

  if (mode === 'combat') {
    const kinds =
      kind === 'boar_herd'
        ? ['boar', 'boar', 'boar']
        : kind === 'raider_roadblock'
          ? ['raider', 'raider', 'sentry']
          : ['boar', 'sentry'];
    kinds.forEach((ek, i) => {
      const tpl = templates.enemyTemplates[ek];
      if (!tpl) return;
      const m = tpl.clone(true);
      m.position.set(cx + (i - 1) * 3.4, elevY, baseZ - i * 2.5);
      stage.group.add(m);
      stage.enemies.push({
        id: `enc_en_${Date.now()}_${i}`,
        kind: ek,
        mesh: m,
        hp: 55 + day * 10,
        maxHp: 55 + day * 10,
        alive: true,
        speed: ek === 'boar' ? 4.6 : ek === 'raider' ? 2.9 : 0,
        attackCooldown: 0.9 + i * 0.3,
        hitFlash: 0,
        baseY: elevY,
      });
    });

    const lootTable =
      kind === 'raider_roadblock'
        ? [['engine_part', 'scrap'], ['fuel', 'ammo']]
        : [['fuel', 'medkit']];
    lootTable.forEach((loot, i) => {
      const cr = templates.propTemplates.LootCrate.clone(true);
      const x = cx + (i === 0 ? -2.2 : 2.2);
      const z = baseZ - 7.5;
      cr.position.set(x, elevY + 0.4, z);
      stage.group.add(cr);
      stage.crates.push({
        id: `enc_cr_${Date.now()}_${i}`,
        mesh: cr,
        collected: false,
        loot,
        x,
        z,
      });
    });
  }
}

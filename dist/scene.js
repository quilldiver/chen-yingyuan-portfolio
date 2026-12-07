import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const stage = document.querySelector('#stage');
const viewport = document.querySelector('#viewport');
const assets = new URL('./assets/', import.meta.url);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let sceneFailed = false;

function showReferenceFallback(error) {
  console.warn('Using the campus render as the background.', error);
  sceneFailed = true;
  stage.dataset.ready = 'false';
  stage.dataset.fallback = 'true';
  window.resolvePortfolioScene(false);
}

function worldShader(material, key, apply) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScenePosition;')
      .replace('#include <project_vertex>', 'vScenePosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vScenePosition;');
    apply(shader);
  };
  return material;
}

function groundMaterial(texture) {
  return worldShader(new THREE.MeshStandardMaterial({ color: 0x2b2e32, roughness: .71, metalness: .12 }), 'campus-ground', shader => {
    shader.uniforms.terrainPattern = { value: texture };
    shader.fragmentShader = shader.fragmentShader
      .replace('varying vec3 vScenePosition;', 'varying vec3 vScenePosition;\nuniform sampler2D terrainPattern;')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 site = vScenePosition.xz - vec2(2.7, 72.52);
        vec2 aligned = mat2(0.9998, -0.0194, 0.0194, 0.9998) * site;
        float pattern = texture2D(terrainPattern, aligned / 544.0 + vec2(0.18, 0.27)).r;
        vec2 cell = aligned / 14.75;
        vec2 cellDistance = abs(fract(cell + 0.5) - 0.5);
        vec2 aa = max(fwidth(cell), vec2(0.002));
        vec2 line = 1.0 - smoothstep(vec2(0.012), vec2(0.012) + aa, cellDistance);
        float gridFade = (1.0 - smoothstep(0.14, 0.6, max(aa.x, aa.y)))
          * (1.0 - smoothstep(430.0, 730.0, length(aligned)));
        float fill = 1.0 - smoothstep(110.0, 580.0, distance(aligned, vec2(290.0, 440.0)));
        diffuseColor.rgb *= 0.72 + 0.62 * pattern + 0.33 * fill;
        diffuseColor.rgb += (0.008 * max(line.x, line.y) + 0.06 * line.x * line.y) * gridFade;
      `);
  });
}

// Play the original two-band Blender sweep at twice its 30 fps timeline speed.
const perimeterSweepsPerSecond = 2 * (2 * 6 * 30) / (1200 - 1);

function perimeterMaterial(sweep) {
  return worldShader(new THREE.MeshBasicMaterial({
    color: new THREE.Color(.075, .66, 1.32),
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), 'campus-perimeter', shader => {
    shader.uniforms.perimeterSweep = sweep;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float perimeterSweep;')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float level = clamp(vScenePosition.y / 4.3166, 0.0, 1.0);
        float band = level * 2.0;
        float distanceToBand = abs(fract(band - perimeterSweep + 0.5) - 0.5);
        float pixel = clamp(fwidth(band) * 0.38, 0.01, 0.12);
        float core = 1.0 - smoothstep(0.025, 0.055 + pixel, distanceToBand);
        float halo = 1.0 - smoothstep(0.04, 0.21, distanceToBand);
        float scan = (0.76 * core + 0.24 * halo) * smoothstep(0.02, 0.42, level);
        float rim = smoothstep(0.73, 1.0, level);
        diffuseColor.a *= min(1.0, 0.15 + 0.68 * rim + 0.61 * scan);
        diffuseColor.rgb *= 0.58 + 0.60 * level;
        diffuseColor.rgb += scan * vec3(0.16, 0.64, 1.02);
      `);
  });
}

function makeRisingLights(time) {
  // Anchors follow the original perimeter mesh. Heights and timing vary between streaks.
  const anchors = [
    [116, 167, 42], [138, 84, 49], [114, 100, 30], [115, 62, 36],
    [112, -54, 47], [-44, -63, 38], [-56, -67, 27],
    [-182, -107, 46], [-162, -99, 35], [-157, -64, 28],
    [-240, -23, 32], [-305, -18, 43], [-302, 62, 33],
    [-163, 282, 45], [-37, 285, 37], [-30, 279, 28], [-24, 197, 43],
  ];
  const baseHeight = 3.8;
  const tailScale = 24;
  const originalTailLength = .34;
  const tailLength = originalTailLength * tailScale;
  const trackHeight = 1 + tailLength - originalTailLength;
  const headStart = -.07;
  const headEnd = trackHeight + tailLength + .04;
  // Compensate for the longer travel distance, then increase the rise speed by 50%.
  const cycleRateScale = 1.5 * (1.38 - headStart) / (headEnd - headStart);
  const positions = [];
  const uvs = [];
  const motion = [];
  const indices = [];
  anchors.forEach(([x, z, height], index) => {
    const first = positions.length / 3;
    const width = (2.6 + (index % 3) * .65) * .5;
    const cyclesPerSecond = cycleRateScale / (3.1 + (index % 5) * .46);
    const phase = (index * .38197) % 1;
    const top = baseHeight + (height - baseHeight) * trackHeight;
    positions.push(x, baseHeight, z, x, baseHeight, z, x, top, z, x, top, z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let corner = 0; corner < 4; corner++) motion.push(width, cyclesPerSecond, phase);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('streamMotion', new THREE.Float32BufferAttribute(motion, 3));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      streamTime: time,
      streamTrackHeight: { value: trackHeight },
      streamHeadRange: { value: new THREE.Vector2(headStart, headEnd) },
      streamTailFade: { value: new THREE.Vector2(.035 * tailScale, tailLength) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 streamMotion;
      varying vec2 vStreamUv;
      varying vec2 vStreamMotion;
      varying float vStreamDepth;
      void main() {
        vStreamUv = uv;
        vStreamMotion = streamMotion.yz;
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        viewPosition.x += (uv.x - 0.5) * streamMotion.x;
        vStreamDepth = -viewPosition.z;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform float streamTime;
      uniform float streamTrackHeight;
      uniform vec2 streamHeadRange;
      uniform vec2 streamTailFade;
      varying vec2 vStreamUv;
      varying vec2 vStreamMotion;
      varying float vStreamDepth;
      void main() {
        float cycle = fract(streamTime * vStreamMotion.x + vStreamMotion.y);
        float height = vStreamUv.y * streamTrackHeight;
        float gap = mix(streamHeadRange.x, streamHeadRange.y, cycle) - height;
        float tail = smoothstep(-0.025, 0.015, gap) * (1.0 - smoothstep(streamTailFade.x, streamTailFade.y, gap));
        float tip = 1.0 - smoothstep(0.007, 0.055, abs(gap));
        float across = abs(vStreamUv.x - 0.5);
        float core = 1.0 - smoothstep(0.025, 0.19, across);
        float glow = 1.0 - smoothstep(0.09, 0.50, across);
        float ends = smoothstep(0.0, 0.09, height) * smoothstep(0.0, 0.23, streamTrackHeight - height);
        float distanceFade = 1.0 - smoothstep(950.0, 1730.0, vStreamDepth);
        float opacity = (tail * (0.22 * glow + 0.54 * core) + 0.34 * tip * core) * ends * distanceFade;
        vec3 color = mix(vec3(0.045, 0.62, 1.24), vec3(0.46, 1.33, 2.15), tip);
        gl_FragColor = vec4(color, opacity);
      }
    `,
  });
  const lights = new THREE.Mesh(geometry, material);
  lights.name = '厂区上升流光';
  lights.renderOrder = 3;
  return lights;
}

const roadLengths = [2288, 3029, 3542, 2847, 3017, 3278];
const reversedRoads = new Set(['光线路径.002', '光线路径.005', '光线路径.006']);
const roadPulseSpacing = 560;

function roadFlowMaterial(travel) {
  const material = new THREE.MeshBasicMaterial({
    color: 0x2d788d,
    opacity: .46,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.flowTravel = travel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float flowCoordinate;\nvarying float vFlowCoordinate;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlowCoordinate = flowCoordinate;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float flowTravel;\nvarying float vFlowCoordinate;')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float phase = fract(vFlowCoordinate - flowTravel);
        float falloff = 1.0 - smoothstep(0.983, 0.999, phase);
        float tail = smoothstep(0.73, 0.97, phase) * falloff;
        float head = smoothstep(0.948, 0.983, phase) * falloff;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 1.02, 1.96), tail);
        diffuseColor.rgb += head * vec3(0.72, 1.05, 1.30);
        diffuseColor.a = mix(diffuseColor.a, 0.98, tail);
      `);
  };
  return material;
}

function makeRoadGuide(data, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('flowCoordinate', new THREE.Float32BufferAttribute(data.progress, 1));
  geometry.setIndex(data.indices);
  const guide = new THREE.Mesh(geometry, material);
  guide.name = '光线路径';
  guide.renderOrder = 1;
  return guide;
}

function cyanReflectionMap(studio, { bandCenter = .36, bandWidth = .105, fillStrength = .12, softboxStrength = 1 } = {}) {
  // Vertical glass reflects the lower hemisphere, while rooftop panels reflect the sky.
  const width = 512;
  const height = 256;
  const pixels = new Uint16Array(width * height * 4);
  const source = studio?.image;
  const { fromHalfFloat, toHalfFloat } = THREE.DataUtils;
  const opaque = toHalfFloat(1);
  const softboxes = Array.from({ length: width }, (_, x) => {
    const angle = (x + .5) / width * Math.PI * 2;
    return 1.2 * Math.max(0, Math.cos(angle - 3.58)) ** 13
      + .84 * Math.max(0, Math.cos(angle - 1.59)) ** 15
      + .72 * Math.max(0, Math.cos(angle - 5.51)) ** 11;
  });
  for (let y = 0; y < height; y++) {
    const v = (y + .5) / height;
    const band = softboxStrength * Math.exp(-Math.pow((v - bandCenter) / bandWidth, 4));
    const fill = fillStrength * Math.exp(-Math.pow((v - bandCenter - .01) / .17, 2));
    for (let x = 0; x < width; x++) {
      const light = fill + band * softboxes[x];
      const i = (y * width + x) * 4;
      const j = source ? (Math.floor(v * source.height) * source.width + Math.floor(x * source.width / width)) * 4 : 0;
      pixels[i] = toHalfFloat((source ? fromHalfFloat(source.data[j]) : 0) + light * .72);
      pixels[i + 1] = toHalfFloat((source ? fromHalfFloat(source.data[j + 1]) : 0) + light * .89);
      pixels[i + 2] = toHalfFloat((source ? fromHalfFloat(source.data[j + 2]) : 0) + light);
      pixels[i + 3] = opaque;
    }
  }
  const reflection = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  reflection.mapping = THREE.EquirectangularReflectionMapping;
  reflection.colorSpace = THREE.LinearSRGBColorSpace;
  reflection.minFilter = reflection.magFilter = THREE.LinearFilter;
  reflection.needsUpdate = true;
  return reflection;
}

const facadeProbes = {
  SM_B_TaoCi1: { position: [114, 24, 4], curtainCenter: [98, 10, 4] },
  SM_B_DunYuan1: { position: [112, 24, 138], curtainCenter: [96, 10, 138] },
  SM_B_TC: { position: [110, 24, 73], curtainCenter: [97, 14, 73] },
  SM_B_CVD: { position: [-166, 23, -29] },
  SM_B_FSL: { position: [-54, 18, -89] },
  SM_B_TaoCi2: { position: [-108, 24, -112] },
  SM_B_TaoCi3: { position: [-142, 24, -20] },
  TaoCi1SideEntrances: { position: [-18, 7.6, -48.5] },
  DunYuan1SideEntrances: { position: [-65, 29, 208] },
};

// These small exported meshes contain the actual door panels beneath the entrance canopies.
const sideEntrances = {
  SM_B_TaoCi1: {
    probe: 'TaoCi1SideEntrances',
    object: 'SM_B_TaoCi1_02.001',
    material: 'M_Building_TaoCi1_Chuang_02',
  },
  SM_B_DunYuan1: {
    probe: 'DunYuan1SideEntrances',
    object: 'SM_B_DunYuan1_01.001',
    material: 'M_Building_TaoCi1_NeiQiang_01',
  },
};

function captureFacadeReflections(renderer, scene, facadeMaterials) {
  // Capture the site once before assigning any local maps to the facades.
  const reflections = Array.from(facadeMaterials, ([building, surfaces]) => {
    const { position, curtainCenter } = facadeProbes[building];
    const target = new THREE.WebGLCubeRenderTarget(curtainCenter ? 256 : 128, { type: THREE.HalfFloatType });
    const probe = new THREE.CubeCamera(2, 2000, target);
    probe.position.fromArray(position);
    probe.update(renderer, scene);
    return { surfaces, position: probe.position, curtainCenter, texture: target.texture };
  });

  for (const { surfaces, position, curtainCenter, texture } of reflections) {
    for (const { material, curtain, entranceMetal, doorPanel } of surfaces) {
      material.envMap = texture;
      worldShader(material, curtain ? 'campus-curtain-reflection' : 'campus-opening-reflection', shader => {
        shader.uniforms.reflectionOrigin = { value: curtain ? new THREE.Vector3(...curtainCenter) : position };
        shader.uniforms.reflectionRoughness = { value: entranceMetal ? material.roughness : .12 };
        shader.uniforms.doorParallax = { value: doorPanel ? .075 : 0 };
        const tint = doorPanel ? [.28, .46, .56] : entranceMetal ? [.18, .21, .24] : [.20, .31, .37];
        shader.uniforms.reflectionTint = { value: new THREE.Vector3(...tint) };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `
            #include <common>
            uniform vec3 reflectionOrigin;
            uniform float reflectionRoughness;
            uniform float doorParallax;
            uniform vec3 reflectionTint;
          `)
          .replace('#include <envmap_physical_pars_fragment>',
            THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
              'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
              `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
              vec3 offset = vScenePosition - reflectionOrigin;
              ${curtain ? `
                float front = 1.0 - smoothstep(5.0, 22.0, abs(offset.x));
                float inverseDistance = max(0.14, -reflectVec.y) / 24.0;
                reflectVec = normalize(reflectVec + vec3(0.0, offset.y, offset.z) * front * inverseDistance);
              ` : `
                // Shift the lookup with the pane position while limiting distortion on long facades.
                vec2 correction = offset.xz * max(0.15, -reflectVec.y) / 54.0;
                correction /= max(1.0, length(correction) / 0.65);
                float elevation = doorParallax * clamp(vScenePosition.y - 2.5, -2.5, 2.5);
                reflectVec = normalize(reflectVec + vec3(correction.x, elevation, correction.y));
              `}`,
            ))
          .replace('#include <opaque_fragment>', `
            vec3 sceneReflection = getIBLRadiance(normalize(vViewPosition), normal, reflectionRoughness);
            outgoingLight += min(sceneReflection * reflectionTint, vec3(0.52));
            #include <opaque_fragment>`);
      });
      material.needsUpdate = true;
    }
  }
}

function styleCampus(root, texture, roadLight, perimeter, roofReflection) {
  const pavement = groundMaterial(texture);
  const outline = new THREE.LineBasicMaterial({ color: 0x7e8991, transparent: true, opacity: .43, depthWrite: false });
  const panelFrame = new THREE.MeshStandardMaterial({ color: 0x555e63, roughness: .75, metalness: .13, envMapIntensity: .28 });
  const panelCell = new THREE.MeshPhysicalMaterial({
    color: 0x30444c,
    roughness: .23,
    metalness: .24,
    clearcoat: .85,
    clearcoatRoughness: .16,
    envMap: roofReflection,
    envMapIntensity: 1.42,
    side: THREE.DoubleSide,
  });
  const openingMaterials = new Map();
  const facadeMaterials = new Map();
  root.traverse(object => {
    if (object.parent === root && object.userData.name?.startsWith('太阳能板')) {
      // Keep the array layout while matching the low panel profile in the reference.
      object.scale.y *= .24;
      object.position.y += .15;
    }
    if (!object.isMesh) return;
    const family = object.userData.name ?? object.parent?.userData.name ?? object.name;
    const name = object.material.name;
    object.receiveShadow = true;

    if (name === '地面-网格' || family === '罐子-结构' || family === '罐子-内容物') {
      object.visible = false;
    } else if (name === '地面-暗色纹理') {
      object.material = pavement;
      object.position.y -= .09;
    } else if (family === '厂区外圈光') {
      object.material = perimeter;
      object.renderOrder = 2;
    } else if (/^光线路径\.00[1-6]$/.test(family)) {
      const route = Number(family.at(-1)) - 1;
      const direction = reversedRoads.has(family) ? -1 : 1;
      const span = direction * roadLengths[route] / roadPulseSpacing;
      const uv = object.geometry.getAttribute('uv');
      const coordinates = new Float32Array(uv.count);
      for (let i = 0; i < uv.count; i++) {
        coordinates[i] = uv.getX(i) * span + route * .173;
      }
      object.geometry.setAttribute('flowCoordinate', new THREE.BufferAttribute(coordinates, 1));
      object.material = roadLight;
      object.renderOrder = 1;
    } else if (name === '材质.004') {
      object.castShadow = true;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(object.geometry, 32), outline);
      edges.position.y = .16;
      object.add(edges);
    } else {
      object.castShadow = !name.startsWith('路面') && !family.startsWith('厂区') && !family.startsWith('太阳能板');
    }

    if (name === '材质.006') object.material = panelFrame;
    const isPanelCell = family.startsWith('太阳能板') && name === 'M_Building_TaoCi1_BoLi';
    const mainCurtain = family === 'SM_B_TaoCi1_01' || family === 'SM_B_DunYuan1_02';
    const curtain = mainCurtain || family === 'SM_B_TC_LangDao_a';
    const glazing = /^(?:M_Building_TaoCi1_)?BoLi[12]?$/.test(name) || /^M_Building_TaoCi1_Chuang_0[1-6]$/.test(name);
    const building = family.split('_').slice(0, 3).join('_');
    const entrance = sideEntrances[building];
    const doorPanel = entrance?.object === family && entrance.material === name;
    const sideCanopy = Boolean(entrance) && name === 'M_Building_TaoCi1_Men2';
    const entranceMetal = /^M_Building_TaoCi1_Men(?:1_0[45]|2)$/.test(name);
    const sideEntrance = doorPanel || sideCanopy;
    const probe = sideEntrance ? entrance.probe : building;
    if (isPanelCell) {
      object.material = panelCell;
    } else if (Object.hasOwn(facadeProbes, probe) && (glazing || entranceMetal || doorPanel)) {
      const source = object.material;
      const key = `${probe}:${source.uuid}:${curtain}`;
      if (!openingMaterials.has(key)) {
        const material = new THREE.MeshPhysicalMaterial({
          name,
          color: source.color,
          roughness: entranceMetal ? (sideCanopy ? .20 : .26) : .11,
          metalness: entranceMetal ? .43 : (doorPanel ? .78 : .65),
          clearcoat: entranceMetal ? .55 : .82,
          clearcoatRoughness: entranceMetal ? .21 : .10,
          envMapIntensity: doorPanel ? 3.8 : sideCanopy ? 2.9 : entranceMetal ? 2.1 : 3.4,
          // Cull the inward-facing layer of the nearly coincident curtain-wall panes.
          side: mainCurtain ? THREE.FrontSide : source.side,
        });
        openingMaterials.set(key, material);
        if (!facadeMaterials.has(probe)) facadeMaterials.set(probe, []);
        facadeMaterials.get(probe).push({ material, curtain, entranceMetal, doorPanel });
      }
      object.material = openingMaterials.get(key);
    }
    const fineWindowGrid = (family === 'SM_B_TaoCi1_02' && /ChuangKuang_0[12]$/.test(name))
      || (family === 'SM_B_DunYuan1_01' && /ChuangKuang_0[67]$/.test(name));
    if (fineWindowGrid) {
      // The thin mullions shimmer once they are smaller than a screen pixel.
      const grid = object.material.clone();
      grid.transparent = true;
      grid.depthWrite = false;
      grid.forceSinglePass = true;
      grid.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          diffuseColor.a *= 1.0 - smoothstep(290.0, 570.0, length(vViewPosition));
        `);
      };
      object.material = grid;
      object.castShadow = false;
    }
  });
  return facadeMaterials;
}

async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load ${url}`);
  return response.json();
}

async function loadViewer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    showReferenceFallback(new Error('WebGL context lost'));
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  viewport.append(renderer.domElement);

  const draco = new DRACOLoader().setDecoderPath(new URL('./vendor/draco/', import.meta.url).href).setWorkerLimit(3);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const [metadata, guideData, model, texture, hdr] = await Promise.all([
    loadJson(new URL('camera.json', assets)),
    loadJson(new URL('road-guide.json', assets)),
    loader.loadAsync(new URL('campus.glb', assets).href).finally(() => draco.dispose()),
    new THREE.TextureLoader().loadAsync(new URL('terrain.webp', assets).href),
    new EXRLoader().loadAsync(new URL('studio.exr', assets).href).catch(() => null),
  ]);

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3c4246);
  scene.fog = new THREE.Fog(0x3c4246, 950, 1730);
  if (hdr) {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    scene.environmentIntensity = .62;
  }

  const sky = new THREE.HemisphereLight(0xf3f7ff, 0x5a626a, hdr ? 1.28 : 1.85);
  const key = new THREE.DirectionalLight(0xf3f7ff, 1.55);
  key.position.fromArray(metadata.sun).multiplyScalar(670);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -640;
  key.shadow.camera.right = 640;
  key.shadow.camera.top = 590;
  key.shadow.camera.bottom = -590;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 1800;
  key.shadow.normalBias = .55;
  key.shadow.bias = -.00018;
  key.shadow.radius = 3;
  scene.add(sky, key);
  const travel = { value: 0 };
  const roadLight = roadFlowMaterial(travel);
  const sweep = { value: 0 };
  const risingTime = { value: 0 };
  const roofReflection = cyanReflectionMap(hdr, { bandCenter: .70, bandWidth: .11, fillStrength: .24, softboxStrength: 1.45 });
  const facadeMaterials = styleCampus(model.scene, texture, roadLight, perimeterMaterial(sweep), roofReflection);
  scene.add(model.scene, makeRoadGuide(guideData, roadLight));
  captureFacadeReflections(renderer, scene, facadeMaterials);
  scene.add(makeRisingLights(risingTime));

  // A closer near plane wastes depth precision at the campus's normal viewing distance.
  const camera = new THREE.PerspectiveCamera(25, 1, 12, 5300);
  const referenceHalfWidth = Math.tan(THREE.MathUtils.degToRad(metadata.fovX / 2));
  camera.position.fromArray(metadata.eye);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableZoom = false;
  orbit.enablePan = false;
  orbit.rotateSpeed = .45;
  orbit.minPolarAngle = Math.PI * .12;
  orbit.maxPolarAngle = Math.PI * .46;
  // Keep vertical touch scrolling available while mouse drags rotate the campus.
  renderer.domElement.style.touchAction = 'pan-y';
  orbit.target.fromArray(metadata.target);
  orbit.autoRotateSpeed = .5; // One revolution every 120 seconds.
  orbit.update();
  orbit.autoRotate = true;

  const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: Math.min(2, renderer.capabilities.maxSamples),
  });
  const composer = new EffectComposer(renderer, renderTarget);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), .39, .52, .72));
  composer.addPass(new OutputPass());
  let scheduled = false;
  let visible = true;
  let previousFrame;

  function draw() {
    if (scheduled || (!visible && stage.dataset.ready === 'true') || document.hidden || sceneFailed) return;
    scheduled = true;
    requestAnimationFrame(timestamp => {
      scheduled = false;
      if ((!visible && stage.dataset.ready === 'true') || document.hidden || sceneFailed) return;
      if (!motion.matches) {
        const delta = Math.min((timestamp - (previousFrame ?? timestamp)) * .001, .1);
        orbit.update(delta);
        travel.value = (timestamp * .00036) % 1;
        sweep.value = (timestamp * .001 * perimeterSweepsPerSecond) % 1;
        risingTime.value = timestamp * .001;
      }
      previousFrame = timestamp;
      composer.render();
      if (stage.dataset.ready !== 'true') {
        stage.dataset.ready = 'true';
        window.resolvePortfolioScene(true);
      }
      if (!motion.matches) draw();
    });
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(referenceHalfWidth / metadata.aspect, .33 / aspect);
    camera.fov = THREE.MathUtils.radToDeg(Math.atan(halfHeight) * 2);
    // Lift the campus above the cards while keeping space for the introductory text.
    camera.setViewOffset(width, height, 0, height * .025, width, height);
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    draw();
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) draw();
  }).observe(stage);
  document.addEventListener('visibilitychange', draw);
  motion.addEventListener('change', draw);
  orbit.addEventListener('change', draw);
  new ResizeObserver(resize).observe(viewport);
  resize();
}

loadViewer().catch(showReferenceFallback);

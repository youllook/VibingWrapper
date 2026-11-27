/* =====================================================================================
 * sea3d — a 3D open-sea surface for three.js wallpapers (template, 2026-10-27; first used by 大海怪 3D stage 1,
 * the user: "the waves are nearly perfect, put them in a template").
 *
 *  - Swell: N Gerstner waves around the wind (default 10, 3–48 m), displacing a fine grid that follows a point you
 *    give it (the boat, the camera target); the waves themselves stay put in the world.
 *  - Detail: one tileable ripple normal map, made here once (Water.js style), sampled in five layers 0.5–12 m that
 *    drift across each other; two gust fields roughen the fine layers in patches (cat's paws).
 *  - Light: a procedural sky mirrored by Fresnel; the sun's glint as a Beckmann lobe widened by the ripple slope the
 *    pixel can't resolve, so near water sparkles and far water turns to a sheen; a deep water body you can see into
 *    (alpha by Fresnel — swap in refraction when you have an underwater pass).
 *  - waveAt(x, z, t): the same swell on the CPU, for floating things (height and slope).
 *
 * Usage (the page needs an import map for "three"):
 *   import { createSea } from '../_lib/sea3d/sea3d.js';
 *   const sea = createSea({ sunDir: new THREE.Vector3(-0.22, 0.62, -0.75) });
 *   scene.add(sea.mesh);
 *   // every frame: sea.update(t, camera, followPoint)
 *   const w = sea.waveAt(x, z, t);   // { y, sx, sz }
 * Units: metres, +Y up. README.md in this folder lists every option.
 *
 * 破浪（wave-ride）版：從 claude/sea-monster-ocean-fish-remake-7ed481 的 themes/_lib/sea3d/sea3d.js 複製後加的東西
 * （外觀公式沒動；不給新選項時行為與原版相同）：
 *  - setTravel(x, z)：海水相對場景的位移（船固定在原點、海往後流）。長浪相位、漣漪 UV、陣風場都在 CPU 用 double 折好再送。
 *  - setAmp(long, short)：長浪／短浪振幅倍率（狀態切換用）。waveAt() 與頂點著色器共用同一組相位與振幅（lib/swell.js）。
 *  - geometry：自訂網格（makeSeaGrid()：近處細、往外等比放大到地平線）；頂點屬性 aCell＝格距，
 *    格子撐不起的短浪在頂點淡出，淡掉的坡度變成反光的粗糙度。
 *  - opaque：不透明＋寫深度（後面沒有水下景；直看的透明度改成跟 under 色混）。
 *  - foamGLSL／foamUniforms：泡沫掛點 float extraFoam(vec3 w, float crest)（船尾跡、白頭浪）。
 *  - uFogCol／uFogSun／uFogDen：距離霧（預設 0＝沒有）；uSunCol：太陽顏色。
 * 滑板下坡（skate-ride）版再加一個掛點（不給時行為不變）：
 *  - bodyGLSL：vec3 seaBody(vec3 body, vec3 w)，水體顏色掛點（岸邊淺灘的藍綠）。在泡沫掛點之前呼叫。
 * ===================================================================================== */
import * as THREE from 'three';
import { makeSwell, seeded } from './swell.js';

// tileable ripple slopes: a height field summed from sharpened waves whose wave vectors are whole cycles per tile;
// RG = slope, ±4 rms → 0..1, mipmapped so a layer finer than the pixels averages itself flat
function makeRipples(seed = 7, N = 256) {
  const r = seeded(seed), comps = [];
  for (let i = 0; i < 70; i++) {
    const km = 2 + Math.pow(r(), 1.5) * 26, ang = 0.93 + (r() - 0.5) * 2.4;
    const kx = Math.round(km * Math.cos(ang)), ky = Math.round(km * Math.sin(ang));
    if (kx || ky) comps.push([kx * 2 * Math.PI / N, ky * 2 * Math.PI / N, Math.pow(Math.hypot(kx, ky), -1.8), r() * 2 * Math.PI]);
  }
  const h = new Float32Array(N * N), M = N - 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (const [kx, ky, a, p] of comps) { const v = 0.5 + 0.5 * Math.sin(kx * x + ky * y + p); s += a * v * v; }   // squared: sharp crests
    h[y * N + x] = s;
  }
  const g = new Float32Array(N * N * 2); let ms = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = (h[y * N + ((x + 1) & M)] - h[y * N + ((x - 1) & M)]) * 0.5, gy = (h[((y + 1) & M) * N + x] - h[((y - 1) & M) * N + x]) * 0.5;
    g[(y * N + x) * 2] = gx; g[(y * N + x) * 2 + 1] = gy; ms += gx * gx + gy * gy;
  }
  const rms = Math.sqrt(ms / (N * N) / 2), px = new Uint8Array(N * N * 4), q = v => Math.max(0, Math.min(255, Math.round((0.5 + v / rms / 8) * 255)));
  for (let i = 0; i < N * N; i++) { px[i * 4] = q(g[i * 2]); px[i * 4 + 1] = q(g[i * 2 + 1]); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const DEFAULTS = {
  sunDir: new THREE.Vector3(-0.22, 0.62, -0.75),   // toward the sun
  body: new THREE.Color(0.019, 0.12, 0.19),        // the water's own colour looking in
  skyHorizon: new THREE.Color(0.42, 0.56, 0.70), skyZenith: new THREE.Color(0.10, 0.24, 0.44),
  alphaIn: 0.55,                                   // how opaque the water is looking straight in (1 = no see-through)
  size: 500, segments: 600,                        // grid (m, quads per side)
  ahead: 120,                                      // grid centre this far ahead (−Z) of the follow point
  waves: { count: 10, lamMax: 48, lamMin: 3, wind: -1.9, spread: 1.6, steepMin: 0.05, steepMax: 0.11, q: 0.55, seed: 11 },
  // ripple layers: tile size (m), drift x, z (m/s), rms slope, rotation (rad), gust mix
  ripples: [[12, 0.20, -0.25, 0.05, 0.0, 0.0], [5.5, -0.12, -0.30, 0.07, 0.6, 0.3], [2.4, 0.25, -0.10, 0.09, -0.5, 0.7], [1.1, -0.08, -0.22, 0.11, 1.2, 1.0], [0.5, 0.12, 0.06, 0.10, -1.4, 1.0]],
  rippleSeed: 7,
  gust: { wind: [0.6, -0.8], scaleA: 0.045, scaleB: 0.11, speedA: 0.4, speedB: 0.6 },
  glint: { rough: 0.0008, strength: 0.9 },
  geometry: null, opaque: false, under: new THREE.Color(0.003, 0.016, 0.033),
  foamGLSL: 'float extraFoam(vec3 w, float crest){ return 0.; }', foamUniforms: {}, foamColor: new THREE.Color(0.9, 0.93, 0.95),
  bodyGLSL: 'vec3 seaBody(vec3 body, vec3 w){ return body; }',
};

// 近處等距（near 公尺 × nearCells 格），再往外每格 × growth，一路鋪到地平線。aCell＝該頂點附近的格距。
export function makeSeaGrid({ near = 0.4, nearCells = 110, cells = 210, growth = 1.068, centerZ = 0 } = {}) {
  const axis = [0], cell = [near];
  for (let i = 1; i <= cells; i++) { const d = i <= nearCells ? near : near * Math.pow(growth, i - nearCells); axis.push(axis[i - 1] + d); cell.push(d); }
  const n = cells * 2 + 1, pos = new Float32Array(n * n * 3), ac = new Float32Array(n * n), idx = new Uint32Array((n - 1) * (n - 1) * 6);
  const co = i => (i < cells ? -axis[cells - i] : axis[i - cells]), ce = i => cell[Math.abs(i - cells)];
  for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++, p++) { pos[p * 3] = co(i); pos[p * 3 + 2] = co(j) + centerZ; ac[p] = Math.max(ce(i), ce(j)); }
  for (let j = 0, q = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCell', new THREE.BufferAttribute(ac, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

export function createSea(opts = {}) {
  const o = { ...DEFAULTS, ...opts, waves: { ...DEFAULTS.waves, ...opts.waves }, gust: { ...DEFAULTS.gust, ...opts.gust }, glint: { ...DEFAULTS.glint, ...opts.glint } };
  const sunDir = o.sunDir.clone().normalize();
  const swell = makeSwell(o.waves), waves = swell.waves;
  const NW = waves.length, NR = o.ripples.length;
  const uniforms = {
    uT: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: sunDir }, uBody: { value: o.body.clone() },
    uSkyH: { value: o.skyHorizon.clone() }, uSkyZ: { value: o.skyZenith.clone() }, uAlphaIn: { value: o.alphaIn },
    uWA: { value: waves.map(v => new THREE.Vector4(v.dx, v.dz, v.k, v.a)) }, uWB: { value: waves.map(v => new THREE.Vector4(v.q, v.w, v.ph, 0)) }, uPh: { value: new Float32Array(NW) },
    uRip: { value: makeRipples(o.rippleSeed) },
    uRipA: { value: o.ripples.map(([P, vx, vz, s]) => new THREE.Vector4(P, vx, vz, s)) },
    uRipB: { value: o.ripples.map(([, , , , rot, gm]) => new THREE.Vector4(Math.cos(rot), Math.sin(rot), gm, 0)) },
    uGust: { value: new THREE.Vector4(o.gust.wind[0], o.gust.wind[1], o.gust.scaleA, o.gust.scaleB) }, uGustV: { value: new THREE.Vector2(o.gust.speedA, o.gust.speedB) },
    uGlint: { value: new THREE.Vector2(o.glint.rough, o.glint.strength) },
    uRipO: { value: o.ripples.map(() => new THREE.Vector2()) }, uGustO: { value: new THREE.Vector4() },
    uSunCol: { value: new THREE.Vector3(1, 0.93, 0.8) }, uUnder: { value: o.under.clone() }, uFoamCol: { value: o.foamColor.clone() },
    uFogCol: { value: new THREE.Vector3(0.6, 0.7, 0.8) }, uFogSun: { value: new THREE.Vector3(1, 0.9, 0.8) }, uFogDen: { value: 0 },
    ...o.foamUniforms,
  };
  const material = new THREE.ShaderMaterial({
    transparent: !o.opaque, depthWrite: !!o.opaque, uniforms,
    vertexShader: `
      uniform float uPh[${NW}]; uniform vec4 uWA[${NW}], uWB[${NW}];
      attribute float aCell;
      varying vec3 vW, vN; varying float vCrest, vLost;
      void main(){
        vec3 p = (modelMatrix * vec4(position, 1.)).xyz, d = p;
        vec3 n = vec3(0., 1., 0.); float crest = 0., lost = 0.;
        for (int i = 0; i < ${NW}; i++) {
          vec4 A = uWA[i], B = uWB[i];
          float th = A.z * dot(A.xy, p.xz) + uPh[i], c = cos(th), s = sin(th);
          float keep = 1. - smoothstep(.18, .42, aCell * A.z * .159155);   // 格距／波長：格子撐不起這道浪就淡掉
          float am = A.w * keep, k0 = A.z * A.w;
          lost += (1. - keep * keep) * k0 * k0 * .5;
          d.x += B.x * am * A.x * c; d.z += B.x * am * A.y * c; d.y += am * s;
          float ka = A.z * am;
          n.x -= A.x * ka * c; n.z -= A.y * ka * c; n.y -= B.x * ka * s;
          crest += B.x * ka * s;
        }
        vW = d; vN = normalize(n); vCrest = crest; vLost = lost;
        gl_Position = projectionMatrix * viewMatrix * vec4(d, 1.);
      }`,
    fragmentShader: `
      uniform float uT, uAlphaIn; uniform vec3 uCamPos, uSunDir, uBody, uSkyH, uSkyZ;
      uniform sampler2D uRip; uniform vec4 uRipA[${NR}], uRipB[${NR}], uGust, uGustO; uniform vec2 uGustV, uGlint, uRipO[${NR}];
      uniform vec3 uSunCol, uUnder, uFoamCol, uFogCol, uFogSun; uniform float uFogDen;
      varying vec3 vW, vN; varying float vCrest, vLost;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float h2w(vec2 i){ return h21(mod(i, 256.)); }   // 256 格一循環：行進位移折回時不跳
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
        return mix(mix(h2w(i), h2w(i + vec2(1, 0)), u.x), mix(h2w(i + vec2(0, 1)), h2w(i + vec2(1, 1)), u.x), u.y); }
      ${o.bodyGLSL}
      ${o.foamGLSL}
      vec3 sky(vec3 d){
        vec3 c = mix(uSkyH, uSkyZ, pow(clamp(d.y, 0., 1.), .5));
        float sd = max(dot(d, uSunDir), 0.);
        return c + uSunCol * (pow(sd, 8.) * .25 + pow(sd, 900.) * 40.);
      }
      void main(){
        vec3 V = normalize(uCamPos - vW);
        float gA = smoothstep(.15, .85, vnoise(vW.xz * uGust.z + uGustO.xy));
        float gB = smoothstep(.15, .85, vnoise(vW.xz * uGust.w + 3.3 + uGustO.zw));
        vec2 g = vec2(0.); float lost = 0., fw = length(fwidth(vW.xz));   // metres per pixel here
        for (int i = 0; i < ${NR}; i++) {
          vec4 A = uRipA[i], B = uRipB[i];
          float sl = A.w * mix(1., .25 + 1.5 * mix(gA, gB, float(i & 1)), B.z);
          float keep = smoothstep(2., 10., A.x / (16. * fw));
          lost += (1. - keep) * sl * sl;
          mat2 R = mat2(B.x, B.y, -B.y, B.x);
          g += sl * keep * (((texture(uRip, R * vW.xz / A.x + uRipO[i]).rg - .5) * 8.) * R);
        }
        vec3 N = normalize(vN + vec3(-g.x, 0., -g.y));
        float F = .02 + .98 * pow(1. - max(dot(V, N), 0.), 5.);
        vec3 refl = sky(reflect(-V, N));
        vec3 H = normalize(V + uSunDir);
        float nh = max(dot(N, H), 0.), m2 = uGlint.x + lost + vLost;
        float D = exp((nh * nh - 1.) / (m2 * nh * nh)) / (3.1416 * m2 * pow(nh, 4.) + 1e-4);
        float thin = clamp(vCrest * 1.5, 0., 1.) * max(dot(-V, uSunDir) * .5 + .5, 0.);
        vec3 body = seaBody(uBody, vW) + vec3(0., .05, .05) * thin;
        vec3 col = mix(body, refl, F) + uSunCol * vec3(1., 1.02, 1.06) * D * F * uGlint.y;
        float alpha = mix(uAlphaIn, 1., F);
        ${o.opaque ? 'col = mix(uUnder, col, alpha); alpha = 1.;' : ''}
        float foam = clamp(extraFoam(vW, vCrest), 0., 1.);
        col = mix(col, uFoamCol * (.82 + .18 * N.y + g.x * .6), foam); alpha = max(alpha, foam);
        vec3 toP = vW - uCamPos; float dist = length(toP);
        float fg = 1. - exp(-dist * uFogDen);
        col = mix(col, mix(uFogCol, uFogSun, pow(max(dot(toP / dist, uSunDir), 0.), 6.)), fg);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  let geo = o.geometry;
  if (!geo) { geo = new THREE.PlaneGeometry(o.size, o.size, o.segments, o.segments); geo.rotateX(-Math.PI / 2); }
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 10; mesh.frustumCulled = false;
  function syncPhase() { const p = uniforms.uPh.value; for (let i = 0; i < NW; i++) { p[i] = swell.phase[i]; uniforms.uWA.value[i].w = waves[i].a; } }
  // 長浪的 CPU 端：跟頂點著色器同一組相位、振幅（t 省略＝上一次 update 的時間）
  const tmpW = {};
  function waveAt(x, z, t) {
    if (t !== undefined && t !== swell.t) { swell.advance(t); syncPhase(); }
    return swell.at(x, z, tmpW);
  }
  const fr = v => v - Math.floor(v), wrap = (v, m) => ((v % m) + m) % m;
  function update(t, camera, follow) {
    uniforms.uT.value = t % 3600;
    swell.advance(t); syncPhase();
    const ox = swell.offX, oz = swell.offZ;
    o.ripples.forEach(([P, vx, vz, , rot], i) => {   // R·(海水座標 − 漂移·t)／P 的小數部分
      const px = ox - vx * t, pz = oz - vz * t, c = Math.cos(rot), s = Math.sin(rot);
      uniforms.uRipO.value[i].set(fr((c * px - s * pz) / P), fr((s * px + c * pz) / P));
    });
    const gu = o.gust;
    uniforms.uGustO.value.set(wrap(ox * gu.scaleA - gu.wind[0] * t * gu.speedA, 256), wrap(oz * gu.scaleA - gu.wind[1] * t * gu.speedA, 256),
      wrap(ox * gu.scaleB - gu.wind[0] * t * gu.speedB, 256), wrap(oz * gu.scaleB - gu.wind[1] * t * gu.speedB, 256));
    uniforms.uCamPos.value.copy(camera.position);
    if (follow) mesh.position.set(follow.x, 0, follow.z - o.ahead);
  }
  syncPhase();
  return { mesh, material, uniforms, waves, swell, waveAt, update, sunDir, setTravel: swell.setTravel, setAmp: swell.setAmp };
}

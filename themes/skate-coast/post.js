// 複製自 themes/_lib/post.js（2026-12-09）；改那邊要同步過來
// 共用後製（2026-12-04，從夢境之門 post.js 抽出來再補齊）
// 用法：主題先把場景畫進 post.target（HDR 半浮點、4× MSAA、有深度），再呼叫 post.render(t) 輸出到螢幕。
//   const post = createPost(renderer, { bloom: 0.2, grain: 0.015 });
//   post.setSize(w, h);  …  renderer.setRenderTarget(post.target); renderer.render(scene, camera); post.render(t);
// 流程：亮部擷取 → 多層光暈 → 曝光 → 色調對應（none／aces／agx／neutral）→ sRGB → LUT（選配）
//      → 飽和／對比 → 冷暗部、暖亮部 → 暗角 → 底片顆粒 → 抖動（消色階）
// lens＝鏡頭自然暗角（cos⁴ 光學衰減，在色調對應前的線性光上做：中間亮處不受影響、四角柔和壓暗）
// 預設參數＝完全不改畫面（跟直接畫到螢幕一樣），每一項都要主題自己打開。
// 主題包只打包 themes/<id>/，所以各主題用的是複製一份（檔頭註明來源），改這裡要同步過去。
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quadGeo = new THREE.PlaneGeometry(2, 2);
function pass(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(quadGeo, m); mesh.frustumCulled = false;
  const s = new THREE.Scene(); s.add(mesh); return { m, s };
}
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const TONE = { none: 0, aces: 1, agx: 2, neutral: 3 };

export const POST_DEFAULTS = {
  exposure: 1, tone: 'none',          // 色調對應
  bloom: 0, threshold: 1.0,           // 光暈強度、亮部門檻（線性值）
  sat: 1, contrast: 1,                // 飽和、對比（sRGB 上做）
  warm: 0, cool: 0,                   // 亮部偏暖、暗部偏冷
  vignette: 0, grain: 0,              // 暗角、底片顆粒
  lens: 0,                            // 鏡頭自然暗角強度（0.4–0.8 有電影感）
  dither: 1,                          // 抖動：消掉 8 位元輸出的色階（幾乎不花效能，預設開）
  lut: null, lutMix: 1,               // LUT：32³ 色表攤平成 1024×32 PNG 的網址；lutMix 0–1
};

export function createPost(renderer, P = {}) {
  const prm = { ...POST_DEFAULTS, ...P };
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const LV = 6;
  let W = 1, H = 1, bright, mips = [], ups = [];
  const target = rt(1, 1, { depthBuffer: true, samples: 4 });

  const brightP = pass(`uniform sampler2D t; uniform float thr; varying vec2 vUv;
    void main(){ vec3 c = texture2D(t, vUv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); c = min(c, vec3(32.)); float l = max(c.r, max(c.g, c.b));
      float k = clamp(l - thr + .25, 0., .5); k = k * k * 2.;
      gl_FragColor = vec4(c * max(k, l - thr) / max(l, 1e-4), 1.); }`, { t: { value: null }, thr: { value: prm.threshold } });
  const downP = pass(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    void main(){ vec3 c = texture2D(t, vUv).rgb * 4.;
      c += texture2D(t, vUv + px * vec2(-1,-1)).rgb + texture2D(t, vUv + px * vec2(1,-1)).rgb + texture2D(t, vUv + px * vec2(-1,1)).rgb + texture2D(t, vUv + px * vec2(1,1)).rgb;
      gl_FragColor = vec4(c / 8., 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  const upP = pass(`uniform sampler2D t, base; uniform vec2 px; varying vec2 vUv;
    void main(){ vec3 c = vec3(0.);
      c += texture2D(t, vUv + px * vec2(-2, 0)).rgb + texture2D(t, vUv + px * vec2(2, 0)).rgb + texture2D(t, vUv + px * vec2(0, -2)).rgb + texture2D(t, vUv + px * vec2(0, 2)).rgb;
      c += (texture2D(t, vUv + px * vec2(-1,-1)).rgb + texture2D(t, vUv + px * vec2(1,-1)).rgb + texture2D(t, vUv + px * vec2(-1,1)).rgb + texture2D(t, vUv + px * vec2(1,1)).rgb) * 2.;
      gl_FragColor = vec4(c / 12. + texture2D(base, vUv).rgb, 1.); }`, { t: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() } });

  const compP = pass(`uniform sampler2D tScene, tBloom, tLut;
    uniform float exposure, bloom, sat, contrast, vignette, grain, warm, cool, dither, lutMix, time, lens; uniform int tone; uniform bool useBloom, useLut; uniform vec2 res;
    varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    // AgX（Troy Sobotka；常見的多項式近似版）
    vec3 agxCurve(vec3 x){ vec3 x2 = x * x, x4 = x2 * x2;
      return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232; }
    vec3 agx(vec3 c){
      const mat3 inM = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
      const mat3 outM = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
      c = inM * c; c = clamp(log2(max(c, 1e-10)), -12.47393, 4.026069); c = (c + 12.47393) / 16.49999;
      c = agxCurve(c); c = outM * c; return clamp(pow(max(c, 0.), vec3(2.2)), 0., 1.); }
    // Khronos PBR Neutral
    vec3 neutral(vec3 c){ const float sc = .8 - .04, ds = .15; float x = min(c.r, min(c.g, c.b)); float off = x < .08 ? x - 6.25 * x * x : .04; c -= off;
      float pk = max(c.r, max(c.g, c.b)); if (pk < sc) return c; float d = 1. - sc; float np = 1. - d * d / (pk + d - sc); c *= np / pk;
      float g = 1. - 1. / (ds * (pk - np) + 1.); return mix(c, vec3(np), g); }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    vec3 lut(vec3 c){ const float N = 32.; c = clamp(c, 0., 1.); float b = c.b * (N - 1.); float s0 = floor(b), s1 = min(s0 + 1., N - 1.);
      vec2 uv = vec2((c.r * (N - 1.) + .5) / (N * N), (c.g * (N - 1.) + .5) / N);
      vec3 a = texture2D(tLut, uv + vec2(s0 / N, 0.)).rgb, d = texture2D(tLut, uv + vec2(s1 / N, 0.)).rgb; return mix(a, d, b - s0); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tScene, vUv).rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.);
      if (useBloom) c += texture2D(tBloom, vUv).rgb * bloom;
      if (lens > 0.) { vec2 lq = (vUv - .5) * vec2(res.x / res.y, 1.); float lf = 1. + lens * dot(lq, lq) * 1.6; c /= lf * lf; }
      c *= exposure;
      if (tone == 1) c = aces(c); else if (tone == 2) c = agx(c); else if (tone == 3) c = neutral(c); else c = clamp(c, 0., 1.);
      c = toSRGB(c);
      if (useLut) c = mix(c, lut(c), lutMix);
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, sat);
      c = (c - .5) * contrast + .5;
      c += vec3(-.35, -.1, .45) * cool * (1. - smoothstep(.0, .55, l));
      c += vec3(.45, .2, -.3) * warm * smoothstep(.45, 1., l);
      vec2 q = vUv - .5; q.x *= res.x / res.y;
      c *= 1. - vignette * smoothstep(.35, 1.05, length(q));
      c += (hash(vUv * res) - .5) * grain;
      c += (hash(vUv * res + 17.17) + hash(vUv * res + 3.7) - 1.) * dither / 255.;   // 三角分布抖動，正負各約 1 階
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }`, { tScene: { value: null }, tBloom: { value: null }, tLut: { value: null }, exposure: { value: 1 }, bloom: { value: 0 }, sat: { value: 1 }, contrast: { value: 1 },
    vignette: { value: 0 }, grain: { value: 0 }, warm: { value: 0 }, cool: { value: 0 }, dither: { value: 1 }, lutMix: { value: 1 }, time: { value: 0 }, lens: { value: 0 },
    tone: { value: 0 }, useBloom: { value: false }, useLut: { value: false }, res: { value: new THREE.Vector2() } });

  let lutTex = null, lutUrl = null;
  function loadLut(url) {
    lutUrl = url;
    if (!url) { lutTex = null; return; }
    new THREE.TextureLoader().load(url, (tx) => {
      if (lutUrl !== url) return;
      tx.flipY = false; tx.generateMipmaps = false; tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.colorSpace = THREE.NoColorSpace;
      tx.needsUpdate = true; lutTex = tx;
    });
  }

  function setSize(w, h) {
    W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h));
    target.setSize(W, H);
    [bright, ...mips, ...ups].forEach((r) => r && r.dispose());
    bright = rt(W >> 1, H >> 1);
    mips = []; ups = [];
    for (let i = 0, w2 = W >> 1, h2 = H >> 1; i < LV; i++) { w2 = Math.max(1, w2 >> 1); h2 = Math.max(1, h2 >> 1); mips.push(rt(w2, h2)); ups.push(rt(w2, h2)); }
    compP.m.uniforms.res.value.set(W, H);
  }
  const draw = (p, out) => { renderer.setRenderTarget(out); renderer.render(p.s, ortho); };

  function render(t = 0, out = null) {
    const u = compP.m.uniforms;
    if (prm.lut !== lutUrl) loadLut(prm.lut);
    const useBloom = prm.bloom > 0;
    if (useBloom) {
      brightP.m.uniforms.thr.value = prm.threshold;
      brightP.m.uniforms.t.value = target.texture; draw(brightP, bright);
      let src = bright;
      for (let i = 0; i < LV; i++) { downP.m.uniforms.t.value = src.texture; downP.m.uniforms.px.value.set(1 / src.width, 1 / src.height); draw(downP, mips[i]); src = mips[i]; }
      let up = mips[LV - 1];
      for (let i = LV - 2; i >= 0; i--) { upP.m.uniforms.t.value = up.texture; upP.m.uniforms.base.value = mips[i].texture; upP.m.uniforms.px.value.set(1 / up.width, 1 / up.height); draw(upP, ups[i]); up = ups[i]; }
      u.tBloom.value = up.texture;
    }
    u.useBloom.value = useBloom;
    u.tScene.value = target.texture;
    u.useLut.value = !!lutTex && prm.lutMix > 0; u.tLut.value = lutTex;
    for (const k of ['exposure', 'bloom', 'sat', 'contrast', 'vignette', 'grain', 'warm', 'cool', 'dither', 'lutMix', 'lens']) u[k].value = prm[k];
    u.tone.value = TONE[prm.tone] ?? 0;
    u.time.value = t % 100;
    draw(compP, out);
  }
  return { target, render, setSize, params: prm };
}

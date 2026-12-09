// 複製自 themes/_lib/integrate.js（2026-12-10）；改那邊要同步過來
// 真 3D 主角融進畫面（plate integration，2026-12-10）
// 投影上去的圖是「畫的」，主角是「算的」，直接疊在一起常一眼看出是貼上去的。合成師的固定四招：
//   1 黑位對齊 black   主角最暗的地方不比圖暗：暗部抬到圖的黑位（線性值，從圖上最暗的陰影取色）
//   2 光包邊   wrap    背景的光滲進主角邊緣幾個像素（逆光、亮天空前最明顯）
//   3 柔化     soften  主角跟圖一樣軟（放大過的圖沒有 CG 那麼銳利）
//   4 接地陰影 createContactShadow  主角跟地面接觸處一塊柔和的暗，不靠陰影貼圖
// 顆粒不用另外對：post.js 的 grain 是整張一起加的，主角和圖本來就同一層顆粒。
//
// 用法（接在 post.js 前面）：
//   import { createIntegrate, createContactShadow, HERO_LAYER } from './integrate.js';
//   hero.traverse(o => o.layers.enable(HERO_LAYER));          // 主角打開這一層（layer 0 照舊保留）
//   const integ = createIntegrate(renderer, { wrap: 0.4, soften: 0.3, black: [0.012, 0.014, 0.02] });
//   integ.setSize(w, h);
//   每格：renderer.setRenderTarget(post.target); renderer.render(scene, cam); integ.apply(scene, cam, post.target); post.render(t);
//   接地：const cs = createContactShadow({ radius: 0.5 }); scene.add(cs.mesh); 每格 cs.place(腳下位置, 地面法線, 朝向, 離地高度);
//
// 遮罩做法：先用純黑畫一次場景（只為了寫深度，讓前景能擋住主角），再只畫主角層、純白。
// 半透明、alphaTest 的物件（樹葉卡、霧片、粒子）不參與遮擋，否則整塊四邊形會把主角挖掉。
// 用 shader 在頂點上做位移的物件（風吹、海浪），遮罩裡是沒位移的形狀；只在它剛好擋住主角邊緣時差幾個像素。
// 預設參數＝完全不改畫面，每一項都要主題自己打開。主題包只打包 themes/<id>/，所以各主題用複製的一份（檔頭註明來源）。
import * as THREE from 'three';

export const HERO_LAYER = 5;
export const INTEGRATE_DEFAULTS = {
  wrap: 0,             // 光包邊強度（0.2–0.6）
  wrapRadius: 10,      // 包邊寬度，以全解析度像素算
  soften: 0,           // 主角柔化（0–1，0.3 左右就夠）
  black: null,         // 圖的黑位，線性 RGB，例如 [0.012, 0.014, 0.02]；null＝不做
  blackMix: 1,         // 黑位對齊強度
  layer: HERO_LAYER,
};

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quadGeo = new THREE.PlaneGeometry(2, 2);
function pass(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(quadGeo, m); mesh.frustumCulled = false;
  const s = new THREE.Scene(); s.add(mesh); return { m, s };
}

export function createIntegrate(renderer, P = {}) {
  const prm = { ...INTEGRATE_DEFAULTS, ...P };
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blackMat = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const hfOpt = { type: THREE.HalfFloatType, depthBuffer: false };
  const mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });            // 半解析度
  const blurA = new THREE.WebGLRenderTarget(1, 1, hfOpt), blurB = new THREE.WebGLRenderTarget(1, 1, hfOpt);  // 四分之一
  const out = new THREE.WebGLRenderTarget(1, 1, hfOpt);
  let W = 1, H = 1;

  // 背景（扣掉主角）預乘 → 模糊：rgb＝背景色×背景覆蓋，a＝背景覆蓋。除回去就是「主角後面大概是什麼光」
  const downP = pass(`uniform sampler2D tScene, tMask; varying vec2 vUv;
    void main(){ float b = 1. - texture2D(tMask, vUv).r; gl_FragColor = vec4(texture2D(tScene, vUv).rgb * b, b); }`,
    { tScene: { value: null }, tMask: { value: null } });
  const blurP = pass(`uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
    void main(){ vec4 s = texture2D(t, vUv) * .2270270;
      s += (texture2D(t, vUv + dir * 1.3846154) + texture2D(t, vUv - dir * 1.3846154)) * .3162162;
      s += (texture2D(t, vUv + dir * 3.2307692) + texture2D(t, vUv - dir * 3.2307692)) * .0702703;
      gl_FragColor = s; }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
  const compP = pass(`uniform sampler2D tScene, tMask, tBlur; uniform vec2 px; uniform float wrap, soften, blackMix; uniform vec3 black; uniform bool useBlack;
    varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tScene, vUv).rgb; float m = texture2D(tMask, vUv).r;
      if (m > .002) {
        if (soften > 0.) {
          vec3 s = texture2D(tScene, vUv + vec2(px.x, 0.)).rgb + texture2D(tScene, vUv - vec2(px.x, 0.)).rgb
                 + texture2D(tScene, vUv + vec2(0., px.y)).rgb + texture2D(tScene, vUv - vec2(0., px.y)).rgb;
          c = mix(c, s * .25, clamp(soften, 0., 1.) * m);
        }
        if (useBlack) c = mix(c, black + c * (1. - black), m * blackMix);
        if (wrap > 0.) { vec4 b = texture2D(tBlur, vUv); vec3 bg = b.rgb / max(b.a, 1e-3); c += bg * (m * b.a) * wrap; }
      }
      gl_FragColor = vec4(c, 1.);
    }`, { tScene: { value: null }, tMask: { value: null }, tBlur: { value: null }, px: { value: new THREE.Vector2() },
    wrap: { value: 0 }, soften: { value: 0 }, blackMix: { value: 1 }, black: { value: new THREE.Vector3() }, useBlack: { value: false } });
  const copyP = pass(`uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }`, { t: { value: null } });

  const draw = (p, rt) => { renderer.setRenderTarget(rt); renderer.render(p.s, ortho); };
  const skip = (o) => o.isPoints || o.isLine || o.isSprite || (o.material && [].concat(o.material).some(m => m.transparent || m.alphaTest > 0));
  const hidden = [], cc = new THREE.Color();

  function setSize(w, h) {
    W = Math.max(1, w); H = Math.max(1, h);
    mask.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    blurA.setSize(Math.ceil(W / 4), Math.ceil(H / 4)); blurB.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
    out.setSize(W, H);
  }

  function renderMask(scene, cam) {
    const bg = scene.background, ov = scene.overrideMaterial, lm = cam.layers.mask, ac = renderer.autoClear, su = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;   // 遮罩不需要陰影，別讓它把陰影貼圖再算兩次
    renderer.getClearColor(cc); const ca = renderer.getClearAlpha();
    scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) if (skip(o)) { o.visible = false; hidden.push(o); } });
    scene.background = null;
    renderer.setRenderTarget(mask); renderer.setClearColor(0x000000, 1); renderer.clear();
    renderer.autoClear = false;
    scene.overrideMaterial = blackMat; renderer.render(scene, cam);
    scene.overrideMaterial = whiteMat; cam.layers.set(prm.layer); renderer.render(scene, cam);
    cam.layers.mask = lm; scene.overrideMaterial = ov; scene.background = bg; renderer.autoClear = ac; renderer.shadowMap.autoUpdate = su;
    renderer.setClearColor(cc, ca);
    for (const o of hidden) o.visible = true; hidden.length = 0;
  }

  // target：已經畫好場景的 render target（post.target）。結果寫回同一個 target。
  function apply(scene, cam, target) {
    const on = prm.wrap > 0 || prm.soften > 0 || prm.black;
    if (!on) return;
    renderMask(scene, cam);
    const u = compP.m.uniforms;
    if (prm.wrap > 0) {
      downP.m.uniforms.tScene.value = target.texture; downP.m.uniforms.tMask.value = mask.texture; draw(downP, blurA);
      const r = prm.wrapRadius / 4 / 2;   // 四分之一解析度上，每邊兩趟
      for (let i = 0; i < 2; i++) {
        blurP.m.uniforms.t.value = blurA.texture; blurP.m.uniforms.dir.value.set(r / blurA.width, 0); draw(blurP, blurB);
        blurP.m.uniforms.t.value = blurB.texture; blurP.m.uniforms.dir.value.set(0, r / blurA.height); draw(blurP, blurA);
      }
    }
    u.tScene.value = target.texture; u.tMask.value = mask.texture; u.tBlur.value = blurA.texture;
    u.px.value.set(1 / W, 1 / H); u.wrap.value = prm.wrap; u.soften.value = prm.soften;
    u.useBlack.value = !!prm.black; if (prm.black) u.black.value.fromArray(prm.black); u.blackMix.value = prm.blackMix;
    draw(compP, out);
    copyP.m.uniforms.t.value = out.texture; draw(copyP, target);
  }

  return { apply, setSize, params: prm, mask };
}

// 接地陰影：一片貼地的柔和暗圓。radius 公尺；stretch>1 沿前進方向拉長（滑板、車）。
// place(位置, 地面法線, 朝向弧度, 離地高度)：離地越高越淡，超過 2×radius 消失。
export function createContactShadow({ radius = 0.5, opacity = 0.55, stretch = 1, softness = 0.6 } = {}) {
  const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(Math.max(0.01, 1 - softness), 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  const tex = new THREE.CanvasTexture(cv);
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // alphaMap 讀綠色通道：把黑圓的透明度搬到綠色
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>',
    'diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).a;'); };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  mesh.scale.set(radius * 2 * stretch, 1, radius * 2); mesh.renderOrder = 1;
  const Y = new THREE.Vector3(0, 1, 0), qh = new THREE.Quaternion();
  function place(pos, normal = Y, heading = 0, height = 0) {
    mesh.position.copy(pos);
    mesh.quaternion.setFromUnitVectors(Y, normal).multiply(qh.setFromAxisAngle(Y, heading));
    material.opacity = opacity * THREE.MathUtils.clamp(1 - height / (radius * 2), 0, 1);
  }
  return { mesh, place, material };
}

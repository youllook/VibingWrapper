// 遠景：前方的海岸與岬角、海上的小島、礁岩上的燈塔。全部掛在同一個 landscape transform（140 秒閉環），
// 整組沉到海平面（y＝−SEA）。高度場的做法沿用「破浪」的島：底部沉在海面下，海岸線＝高度過 0 的地方。
import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { U, LIGHT_GLSL, SEA } from './common.js';

const RIDGE_MAT = () => new THREE.ShaderMaterial({
  uniforms: Object.assign({}, U),
  vertexShader: /* glsl */`varying vec3 vW, vN, vP; varying float vY;
    void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vY = position.y; vP = position; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: /* glsl */`
    ${LIGHT_GLSL}
    varying vec3 vW, vN, vP; varying float vY;
    void main(){
      vec3 n = normalize(vN);
      // 紋理用島自己的座標（整組遠景在走閉環，用場景座標會在島上滑）
      float tx = texture2D(uNoise, vP.xz/90.).r, tx2 = texture2D(uNoise, vec2(vP.x+vP.z, vP.y*2.)/60.).b, tx3 = texture2D(uNoise, vP.xz/420.).a;
      vec3 rock = mix(vec3(0.17,0.15,0.135), vec3(0.34,0.31,0.26), tx)*(0.8 + 0.4*tx2);
      vec3 wood = mix(vec3(0.02,0.075,0.036), vec3(0.085,0.19,0.04), smoothstep(0.3, 0.7, tx*0.6 + tx3*0.4));
      float green = smoothstep(0.50, 0.74, n.y + (tx-.5)*0.3)*smoothstep(3., 14., vY);          // 平一點的地方都長樹，陡的露岩
      vec3 alb = mix(rock, wood, green);
      alb = mix(alb, alb*0.4, smoothstep(6., 0.5, vY));                                           // 潮間帶：濕、暗
      alb = mix(alb, vec3(0.86,0.90,0.92), smoothstep(2.4, 0.2, vY)*0.75);                        // 腳下一圈碎浪
      gl_FragColor = vec4(applyFog(celLit(alb, n, vW, 1.), vW), 1.);
    }`,
});
const PAINT_MAT = () => new THREE.ShaderMaterial({
  uniforms: Object.assign({}, U), vertexColors: true,
  vertexShader: /* glsl */`varying vec3 vW, vN, vC;
    void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vC = color; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: /* glsl */`
    ${LIGHT_GLSL}
    varying vec3 vW, vN, vC;
    void main(){ gl_FragColor = vec4(applyFog(celLit(vC, normalize(vN), vW, 1.), vW), 1.); }`,
});
function paint(geo, hex) { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; }

export function makeLandscape(noise) {
  const land = new THREE.Group(); land.position.y = -SEA;
  const ridged = (u, v) => { let s = 0, a = 1, f = 1, tot = 0; for (let o = 0; o < 4; o++) { const n = noise.sample(o % 2, u * f + o * 0.31, v * f + o * 0.17); s += (1 - Math.abs(2 * n - 1)) * a; tot += a; a *= 0.5; f *= 2.1; } return s / tot; };
  // cliff＝把高度往崖頂推平（海蝕崖）；sink＝底部沉在海面下的比例
  function isle({ x, z, w, depth, h, seed, yaw = 0, cliff = 0.5, sink = 0.16 }) {
    const g = new THREE.PlaneGeometry(w, depth, 130, 36); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + 0.5, v = p.getZ(i) / depth + 0.5;
      const env = Math.pow(Math.sin(Math.PI * v), 0.7) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.45);
      const r = ridged(u * w / 1900 + seed, v * depth / 1900 + seed * 1.7), big = noise.sample(1, u * w / 3600 + seed * 0.7, 0.5);
      let k = env * (0.3 + 0.7 * big) * Math.pow(r, 1.3);
      k = k + (Math.min(1, k * 2.6) * (0.55 + 0.45 * big) - k) * cliff;   // 推成台地：岸邊陡、頂上平
      p.setY(i, (k - sink) * h);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, RIDGE_MAT()); m.position.set(x, 0, z); m.rotation.y = yaw; m.frustumCulled = false;
    land.add(m); return m;
  }
  // 路的平均走向是 −Z、海在 +X：前方左邊是一路延伸的海岸山脈，一道一道岬角往右伸進海裡；右邊海上幾座島
  isle({ x: -1500, z: -2600, w: 3600, depth: 1500, h: 520, seed: 0.37, yaw: 0.5, cliff: 0.35 });      // 前方左：接著近景山坡的海岸山
  isle({ x: 300, z: -3300, w: 3000, depth: 1000, h: 330, seed: 0.57, yaw: -0.25, cliff: 0.6 });       // 正前方伸出來的岬角
  isle({ x: 1900, z: -4700, w: 5200, depth: 1300, h: 420, seed: 0.91, yaw: -0.5, cliff: 0.4 });       // 更遠一層海岸
  isle({ x: 1500, z: -1500, w: 760, depth: 420, h: 150, seed: 0.13, yaw: 0.3, cliff: 0.75 });         // 右前方的島
  isle({ x: 2900, z: -500, w: 1200, depth: 700, h: 200, seed: 0.22, yaw: -1.1, cliff: 0.6 });         // 右方外海的島
  isle({ x: 2300, z: 1400, w: 1500, depth: 800, h: 230, seed: 0.74, yaw: 1.0, cliff: 0.7 });          // 右後方
  isle({ x: -2600, z: 500, w: 3800, depth: 1900, h: 600, seed: 0.66, yaw: 1.45, cliff: 0.3 });        // 左邊山後面更高的山

  // 地標：礁岩上的燈塔（原創造型）
  const lh = new THREE.Group(); lh.position.set(900, 0, -880); land.add(lh);
  const rock = new THREE.Mesh(new THREE.ConeGeometry(60, 46, 20, 6), RIDGE_MAT());
  { const p = rock.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + 0.6 * noise.sample(0, p.getX(i) / 160 + 0.3, p.getZ(i) / 160 + 0.8); p.setX(i, p.getX(i) * k * 1.5); p.setZ(i, p.getZ(i) * k); p.setY(i, Math.min(p.getY(i), 6 + 5 * k) + 8); } rock.geometry.computeVertexNormals(); }
  rock.frustumCulled = false; lh.add(rock);
  const by = 15, TH = 34;
  const tower = new THREE.Mesh(mergeGeometries([
    paint(new THREE.CylinderGeometry(5.2, 6.2, 5, 14).translate(0, by + 2.5, 0), '#8a857c'),
    paint(new THREE.CylinderGeometry(2.4, 4.4, TH, 14).translate(0, by + 5 + TH * 0.5, 0), '#f1eee6'),
    paint(new THREE.CylinderGeometry(3.9, 3.5, 0.9, 14).translate(0, by + 5 + TH + 0.45, 0), '#3a3a3c'),
    paint(new THREE.CylinderGeometry(2.0, 2.0, 3.4, 10).translate(0, by + 5 + TH + 2.6, 0), '#20262c'),
    paint(new THREE.ConeGeometry(2.7, 2.6, 10).translate(0, by + 5 + TH + 5.6, 0), '#2a62c8'),
    paint(new THREE.BoxGeometry(9, 5, 6).translate(9, by + 2.5, 2), '#e9e4d8'),
    paint(new THREE.ConeGeometry(6.6, 3, 4).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(9, by + 6.5, 2), '#c2562c'),
  ]), PAINT_MAT());
  tower.frustumCulled = false; lh.add(tower);
  const N = 64, px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, v = Math.pow(Math.max(0, 1 - d), 2.6); px.set([255, 255, 255, v * 255], (y * N + x) * 4); }
  const gt = new THREE.DataTexture(px, N, N); gt.magFilter = gt.minFilter = THREE.LinearFilter; gt.needsUpdate = true;
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: '#ffd9a0', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
  beacon.position.set(0, by + 5 + TH + 2.6, 0); beacon.scale.setScalar(26); beacon.renderOrder = 15; lh.add(beacon);
  land.userData.beacon = beacon;
  return land;
}

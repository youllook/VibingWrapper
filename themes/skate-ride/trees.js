// 闊葉樹：樹幹＋枝＋一團一團的葉叢＋輪廓上的小葉片。釘在 station 上的 instance（一圈 P），跟條帶同一個 mapPos()。
//  - 葉叢是抖過的二十面體；法線不用面的，用「葉叢球心＋整個樹冠中心」往外的方向（transferred normals）——整團像雲一樣柔和地受光。
//  - 輪廓：每團表面撒菱形小葉片（不透明、不用 alpha），把圓滾滾的外形打碎。
//  - 明暗：頂面受光是黃綠、背光與底面是偏藍的深綠；明暗交界用葉影貼圖（物件座標）打碎成葉叢的形狀。
//  - 風：每團各自擺（相位不同），葉片再多抖一點。
import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { U, P, WALL, TERRAIN_GLSL, LIGHT_GLSL } from './common.js';

const rnd = (() => { let x = 24680135; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); })();

// aK＝(種類 0 樹幹／1 葉叢／2 小葉片, 葉叢相位, 擺動量, 高度比)
function finish(g, nor, kind, phase, sway) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, k = new Float32Array(n * 4), p = g.attributes.position;
  for (let i = 0; i < n; i++) k.set([kind, phase, sway, p.getY(i) / 6], i * 4);
  g.setAttribute('aK', new THREE.BufferAttribute(k, 4)); if (nor) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.deleteAttribute('uv');
  return g;
}
function treeGeo(nClump, nCard) {
  const parts = [], crown = new THREE.Vector3(0.9, 4.0, 0), v = new THREE.Vector3(), d = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  // 樹幹：往路那邊（+X）微彎；兩根主枝
  const trunk = new THREE.CylinderGeometry(0.09, 0.2, 3.6, 7, 5).translate(0, 1.8, 0); { const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.25 * Math.sin(y * 0.6) + 0.05 * y); } trunk.computeVertexNormals(); }
  parts.push(finish(trunk, null, 0, 0, 0));
  const limb = (a, b, r) => { const g = new THREE.CylinderGeometry(r * 0.6, r, a.distanceTo(b), 5).translate(0, a.distanceTo(b) / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.subVectors(b, a).normalize())); g.translate(a.x, a.y, a.z); parts.push(finish(g, null, 0, 0, 0)); };
  const fork = new THREE.Vector3(0.35, 3.3, 0);
  const centres = [];
  for (let i = 0; i < nClump; i++) {
    const a = i / nClump * Math.PI * 2 + rnd() * 0.7, top = i >= nClump - 2, r = top ? 0.6 + rnd() * 0.5 : 1.5 + rnd() * 0.7;
    centres.push({ c: new THREE.Vector3(crown.x + Math.cos(a) * r * 1.15, crown.y + (top ? 1.0 + rnd() * 0.4 : (rnd() - 0.5) * 1.1), crown.z + Math.sin(a) * r), r: top ? 1.15 + rnd() * 0.3 : 0.95 + rnd() * 0.45, ph: rnd() });
  }
  // 伸到路面上方的低枝：兩團比較低、往 +X（路那邊）探出去
  centres.push({ c: new THREE.Vector3(2.5, 3.1, 0.7), r: 1.0, ph: rnd() }, { c: new THREE.Vector3(2.9, 3.7, -0.9), r: 0.9, ph: rnd() }, { c: new THREE.Vector3(3.7, 2.5, 0.2), r: 0.85, ph: rnd() }, { c: new THREE.Vector3(3.3, 2.2, 1.5), r: 0.7, ph: rnd() });
  centres.slice(0, 3).forEach(k => limb(fork, k.c, 0.07)); limb(fork, centres[centres.length - 2].c, 0.06); limb(new THREE.Vector3(0.3, 2.6, 0), centres[centres.length - 1].c, 0.05);
  for (const k of centres) {
    const g = new THREE.IcosahedronGeometry(k.r, 1), p = g.attributes.position, seen = new Map(), nor = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(3)).join(','); if (!seen.has(key)) seen.set(key, 0.8 + rnd() * 0.4); const s = seen.get(key);
      v.set(p.getX(i) * s, p.getY(i) * s * 0.78, p.getZ(i) * s).add(k.c); p.setXYZ(i, v.x, v.y, v.z);
      d.subVectors(v, k.c).normalize().multiplyScalar(0.55).add(t1.subVectors(v, crown).normalize().multiplyScalar(0.45)).normalize(); nor.set([d.x, d.y, d.z], i * 3);
    }
    parts.push(finish(g, nor, 1, k.ph, 0.6));
    // 小葉片：菱形，貼在葉叢外側，朝外再歪一點
    const pos = [], nn = [];
    for (let j = 0; j < nCard; j++) {
      d.set(rnd() - 0.5, rnd() - 0.42, rnd() - 0.5).normalize(); if (t1.subVectors(k.c, crown).dot(d) < -0.3) d.negate();
      const c = v.copy(k.c).addScaledVector(d, k.r * (0.86 + rnd() * 0.28)).clone();
      t1.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(d).normalize(); t2.crossVectors(d, t1).addScaledVector(d, (rnd() - 0.5) * 0.9).normalize();
      const L = 0.2 + rnd() * 0.16, Wd = L * 0.5, A = c.clone().addScaledVector(t2, L), B = c.clone().addScaledVector(t2, -L), Cc = c.clone().addScaledVector(t1, Wd), D = c.clone().addScaledVector(t1, -Wd);
      for (const q of [A, Cc, B, A, B, D]) pos.push(q.x, q.y, q.z);
      const n2 = d.clone().multiplyScalar(0.6).add(t1.subVectors(c, crown).normalize().multiplyScalar(0.4)).normalize(); for (let q = 0; q < 6; q++) nn.push(n2.x, n2.y, n2.z);
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    parts.push(finish(cg, new Float32Array(nn), 2, k.ph, 1));
  }
  return mergeGeometries(parts);
}

export function makeTrees(small) {
  const geo = treeGeo(small ? 6 : 8, small ? 14 : 22);
  const inst = [], n = small ? 260 : 400;
  for (let i = 0; i < n; i++) {
    const r = rnd(), sea = rnd() < 0.1;
    // 牆頂那一排最密、樹冠伸到路面上方；往山上越來越疏
    const S = rnd() * P, gap = Math.sin((S - 632) * Math.PI * 2 / 120) + 0.5 * Math.sin((S - 648) * Math.PI * 2 / 53) < -0.15;   // 樹一群一群的，群與群之間約四成的路段沒有樹
    const a = sea ? 4.9 + rnd() * 2.2 : -(WALL + 0.9 + (r < 0.34 && !gap ? rnd() * 2.0 : 6 + Math.pow(rnd(), 1.6) * 70));
    inst.push({ S, a, rot: !sea && -a < WALL + 3.2 ? (rnd() - 0.5) * 0.8 : rnd() * 6.283, scale: sea ? 0.16 + rnd() * 0.14 : 0.8 + rnd() * 0.55 + (-a > 20 ? 0.45 : 0), b: [rnd(), rnd(), rnd(), sea ? 1 : 0] });
  }
  const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aK']) g.attributes[k] = geo.attributes[k];
  const a = new Float32Array(inst.length * 4), b = new Float32Array(inst.length * 4);
  inst.forEach((v, i) => { a.set([v.S, v.a, v.rot, v.scale], i * 4); b.set(v.b, i * 4); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = inst.length;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: Object.assign({ uTail: { value: 90 } }, U),
    vertexShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      attribute vec4 iA, iB, aK;
      uniform float uTail;
      varying vec3 vW, vN, vL, vT; varying vec3 vK;
      vec3 rotY(vec3 q, float c, float s){ return vec3(c*q.x + s*q.z, q.y, -s*q.x + c*q.z); }
      void main(){
        float z = mod(uD - iA.x + (${P}. - uTail), ${P}.) - (${P}. - uTail), c0 = cos(iA.z), s0 = sin(iA.z);
        vec3 lp = position*vec3(1., 0.9 + 0.3*iB.x, 1.);
        // 風：整棵慢慢擺＋每團各自的相位＋葉片的細抖
        float ph = aK.y*6.283 + iA.x, w = uWind*(0.4 + 0.6*sin(uTime*0.5 + iA.x));
        lp.xz += (vec2(sin(uTime*1.1 + ph), cos(uTime*0.9 + ph*1.7))*0.07*aK.z + vec2(-0.05, 0.03)*lp.y*0.35)*w;
        lp.y += sin(uTime*1.7 + ph*2.3)*0.035*aK.z*w;
        if (aK.x > 1.5) lp += vec3(sin(uTime*5.3 + position.x*9. + ph), sin(uTime*4.1 + position.z*8.), cos(uTime*4.7 + position.y*7.))*0.025*w;
        vec3 q = rotY(lp*iA.w, c0, s0);
        vec3 base = mapPos(iA.y, z); base.y -= 0.3*iA.w;
        vec3 p = base + q;
        vW = p; vL = position + iA.x; vN = rotY(normal, c0, s0); vK = aK.xyw; vT = vec3(iB.x, iB.z, iB.w);
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      varying vec3 vW, vN, vL, vT; varying vec3 vK;
      void main(){
        vec3 n = normalize(vN);
        float cs = cloudShade(vW);
        if (vK.x < 0.5) {                                                         // 樹幹與枝
          float bark = texture2D(uNoise, vec2(vL.x + vL.z, vL.y*0.35)).a;
          vec3 alb = mix(vec3(0.030,0.022,0.020), vec3(0.085,0.058,0.040), bark);
          vec3 col = alb*(uSunCol*celBand(dot(n, uSun)*0.7 + 0.25)*cs*0.8 + uAmbCol*0.7);
          gl_FragColor = vec4(applyFog(col, vW), 1.); return;
        }
        // 葉影貼圖當葉叢紋理：三個方向各取一次（物件座標，跟著樹走）
        vec3 bw = abs(n); bw /= (bw.x + bw.y + bw.z);
        float lf = texture2D(uLeaf, vL.yz/5.).r*bw.x + texture2D(uLeaf, vL.xz/5.).r*bw.y + texture2D(uLeaf, vL.xy/5.).r*bw.z;
        float ndl = dot(n, uSun)*0.75 + n.y*0.25 + (lf - .78)*0.9 + (vK.x > 1.5 ? 0.12 : 0.);
        vec3 under = vec3(0.012,0.060,0.062), mid = vec3(0.040,0.130,0.040), lit = vec3(0.070,0.150,0.030), top = vec3(0.125,0.195,0.032);
        mid = mix(mid, vec3(0.05,0.14,0.025), vT.y*0.6); lit = mix(lit, vec3(0.09,0.16,0.03), vT.x*0.5);
        vec3 alb = mix(under, mid, smoothstep(-0.30, -0.22, ndl));
        alb = mix(alb, lit, smoothstep(0.14, 0.21, ndl)); alb = mix(alb, top, smoothstep(0.62, 0.70, ndl));
        float lightK = 0.08 + 0.80*smoothstep(-0.35, 0.45, ndl);
        vec3 V = normalize(cameraPosition - vW);
        vec3 col = alb*(uSunCol*lightK*cs + uAmbCol*(0.50 + 0.35*n.y));
        col += lit*uSunCol*pow(max(dot(-V, uSun), 0.), 4.)*0.35*cs*smoothstep(0.3, 0.6, lf);      // 逆光時葉子透光
        gl_FragColor = vec4(applyFog(col, vW), 1.);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false;
  // 樹影印章的格子（沿路每 8 公尺一格、一圈 120 格）：這一格附近真的有牆頂的樹才放一張，亂數決定選哪張、轉幾度、多大、偏多少
  const N = 120, has = new Uint8Array(N), px = new Uint8Array(N * 4), slots = [];
  for (const t of inst) if (t.a < 0 && -t.a < WALL + 3.2) has[Math.floor(t.S / 8) % N] = 1;
  for (let i = 0; i < N; i++) { const v = [has[i] ? 255 : 0, Math.floor(rnd() * 256), Math.floor(rnd() * 256), Math.floor(rnd() * 256)]; px.set(v, i * 4); slots.push(v.map(x => x / 255)); }
  const tex = new THREE.DataTexture(px, N, 1); tex.wrapS = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  U.uTreeGate.value = tex;
  // CPU 版（打在她身上的整體明暗）：跟 road.js 的 komorebi() 同一個公式
  const fr = x => x - Math.floor(x), sm = (e0, e1, x) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };
  m.userData.shade = (a, s) => { const k0 = Math.floor(s / 8); let sh = 0;
    for (let i = -1; i <= 1; i++) { const k = k0 + i, t = slots[((k % N) + N) % N]; if (t[0] < 0.5) continue; const ca = -1.9 + 1.7 * fr(t[1] * 7.3), cs = (k + 0.5 + (fr(t[2] * 5.1) - 0.5) * 0.5) * 8, sz = 10 + 4 * t[3]; sh = Math.max(sh, sm(0.46, 0.22, Math.hypot(a - ca, s - cs) / sz)); }
    return sh; };
  return m;
}

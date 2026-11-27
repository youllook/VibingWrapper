// 鏡頭周圍飄過的東西（食譜 2 的粒子那一半）：大多是細的花粉／水霧，少數是看得出形狀的花瓣與葉子；
// 暴風時全開、殘影拉長，海側多一批往山上吹的浪沫。
// 固定一池 instanced quad；深度 = mod(seedZ + travel + flutter, 34) − 24（相對鏡頭、沿鏡頭朝向），兩端淡出；
// 用「上一格」與「這一格」各自的鏡頭矩陣投影拉出動態殘影。走廊跟著鏡頭的偏航轉（路是彎的）。
import * as THREE from 'three';
import { U } from './common.js';

export const CORRIDOR = 34, SIDE = 22;

export function makeParticles(count, leaves = false) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  let x = leaves ? 977 : 4242; const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const s = new Float32Array(count * 4), r = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const big = leaves || rnd() < 0.2;   // 花瓣／葉子
    s.set([rnd() * SIDE, 0.1 + Math.pow(rnd(), 1.5) * 4.6, rnd() * CORRIDOR, leaves ? 0.045 + rnd() * 0.05 : big ? 0.028 + rnd() * 0.03 : 0.008 + rnd() * 0.013], i * 4);
    r.set([rnd(), leaves ? 3 + Math.floor(rnd() * 2) : big ? 1 + Math.floor(rnd() * 3) : 0, i / count, rnd()], i * 4);
  }
  g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('iR', new THREE.InstancedBufferAttribute(r, 4));
  g.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: Object.assign({
      uTravel: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() }, uTimeP: { value: new THREE.Vector2() },   // (這一格, 上一格)
      uPrevVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uYaw: { value: new THREE.Vector2(1, 0) }, uSlope: { value: 0 },
      uActive: { value: 0.6 }, uStreak: { value: 1 }, uAspect: { value: 1.78 }, uPx: { value: 1 / 800 },
    }, U),
    vertexShader: /* glsl */`
      attribute vec4 iS, iR;
      uniform vec2 uTravel, uDrift, uTimeP, uYaw; uniform mat4 uPrevVP; uniform vec3 uCam;
      uniform float uActive, uStreak, uAspect, uPx, uWind, uSlope;
      varying vec2 vQ; varying float vA; varying float vKind; varying vec3 vDir; varying float vSpin;
      float pmod(float v, float m){ return mod(mod(v, m) + m, m); }
      vec3 ppos(float travel, float drift, float time){
        float fl = sin(time*0.7 + iR.x*6.283)*0.6;
        float z = pmod(iS.z + travel + fl, ${CORRIDOR}.) - 24.;
        float x = pmod(iS.x + drift + sin(time*(0.5+iR.w) + iR.x*9.)*0.4, ${SIDE}.) - ${SIDE / 2}.;
        float y = iS.y + sin(time*1.3 + iR.x*20.)*0.2*(1.+uWind) + z*uSlope;       // 跟著坡度（鏡頭後方是上坡）
        // 走廊沿鏡頭朝向：(x, z) 轉到場景
        return vec3(uCam.x + uYaw.x*x - uYaw.y*z, uCam.y - 2.3 + y, uCam.z + uYaw.y*x + uYaw.x*z);
      }
      void main(){
        vec3 pc = ppos(uTravel.x, uDrift.x, uTimeP.x);
        vec3 pp = ppos(uTravel.y, uDrift.y, uTimeP.y);
        if (distance(pc, pp) > 6.) pp = pc;                                        // 剛繞回：這一格不拉殘影
        vec4 cc = projectionMatrix*viewMatrix*vec4(pc,1.), cp = uPrevVP*vec4(pp,1.);
        float depth = cc.w;
        float vis = smoothstep(0.72, 2.15, depth)*(1. - smoothstep(15., 23., depth))*step(iR.z, uActive);
        if (cp.w < 0.3) cp = cc;
        vec2 b = cc.xy/cc.w, a = cp.xy/cp.w;
        a = b + (a - b)*uStreak;
        vec2 dv = (b - a)*vec2(uAspect, 1.); float len = length(dv);
        vec2 dir = len > 1e-5 ? dv/len : vec2(1., 0.); vec2 nrm = vec2(-dir.y, dir.x);
        float big = step(0.5, iR.y);
        float size = max(iS.w*projectionMatrix[1][1]/depth, uPx*1.5);            // NDC 高度單位；不小於 1.5 像素
        float fadeSmall = min(1., iS.w*projectionMatrix[1][1]/depth/(uPx*1.5));
        // 花瓣翻面：寬度隨時間縮放
        vSpin = sin(uTimeP.x*(3. + 4.*iR.w) + iR.x*30.);
        vec2 off = dir*(position.x*(size + len)) + nrm*position.y*size*mix(1., 0.35 + 0.65*abs(vSpin), big);
        vec2 mid = (a + b)*0.5;
        vQ = position.xy*2.; vKind = iR.y;
        vA = vis*fadeSmall*size/(size + len*mix(0.7, 0.3, big));
        vDir = normalize(pc - cameraPosition);
        if (vis < 0.002 || depth < 0.3) { gl_Position = vec4(2., 2., 2., 1.); return; }
        gl_Position = vec4((mid + off/vec2(uAspect, 1.))*cc.w, cc.z, cc.w);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uSunCol, uAmbCol;
      varying vec2 vQ; varying float vA; varying float vKind; varying vec3 vDir; varying float vSpin;
      void main(){
        float r = length(vQ);
        float soft = smoothstep(1., 0.25, r);
        float back = pow(max(dot(vDir, uSun), 0.), 5.);
        vec3 tint = vec3(0.95,0.97,1.0); float a = soft*vA*0.8;
        if (vKind > 0.5) {
          soft = smoothstep(1., 0.8, r);                                          // 花瓣／葉子：實心的小片
          tint = vKind < 1.5 ? vec3(1.0,0.80,0.84) : (vKind < 2.5 ? vec3(0.98,0.97,0.90) : (vKind < 3.5 ? vec3(0.30,0.52,0.14) : vec3(0.62,0.55,0.18)));
          tint *= 0.78 + 0.22*vSpin; a = soft*vA*0.95;
        }
        vec3 col = tint*(uAmbCol*0.7 + uSunCol*(0.30 + 1.2*back*(vKind > 0.5 ? 0.3 : 1.)));
        gl_FragColor = vec4(col*a, a);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 22;
  return m;
}

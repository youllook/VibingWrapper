// 天空、體積雲與海霧（食譜 2 的雲那一半）。雲與低霧沿用「破浪」，海霧的底改到海平面（y＝uMistBase），會漫上公路。
import * as THREE from 'three';
import { U, LIGHT_GLSL } from './common.js';

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: Object.assign({ uSkyTop: { value: new THREE.Vector3() }, uSkyHor: { value: new THREE.Vector3() }, uSunVis: { value: 1 }, uStars: { value: 0 } }, U),
    vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*viewMatrix*vec4(position + cameraPosition, 1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      uniform vec3 uSkyTop, uSkyHor; uniform float uSunVis, uStars;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = max(d.y, 0.);
        vec3 col = mix(uSkyHor, uSkyTop, pow(h, 0.42));
        col = mix(col, uFogCol, smoothstep(0.06, -0.02, d.y));
        float sd = max(dot(d, uSun), 0.);
        col += uSunCol*uSunVis*(smoothstep(0.99955,0.9998,sd)*14. + pow(sd,220.)*0.9 + pow(sd,24.)*0.13 + pow(sd,4.)*0.03);
        if (uStars > 0.01) { vec2 g = d.xz/(d.y+0.4)*90.; vec2 c = floor(g); float r = fract(sin(dot(c, vec2(127.1,311.7)))*43758.5); col += uStars*step(0.985, r)*smoothstep(0.35,0.05,length(fract(g)-.5))*h*2.; }
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat); m.frustumCulled = false; m.renderOrder = -10;
  return m;
}


// ── 體積雲＋低霧：低解析度 raymarch，每步 T *= exp(−密度×步長)，最後在合成那一關放大 ──
export function makeCloudPass(noise) {
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: Object.assign({
      uDepth: { value: null }, uNoise3: { value: noise.tex3 }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
      uNearFar: { value: new THREE.Vector2(0.3, 9000) }, uDark: { value: 0 }, uCloudOff: { value: new THREE.Vector2() }, uMistOff: { value: new THREE.Vector2() },
      uSkyHor: { value: new THREE.Vector3() }, uNearMask: { value: 9 }, uMistTop: { value: 4 }, uFlash: { value: 0 }, uFrame: { value: 0 }, uRain: { value: 0 }, uMistBase: { value: 0 },
    }, U),
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      ${LIGHT_GLSL}
      uniform sampler2D uDepth; uniform sampler3D uNoise3;
      uniform mat4 uProjInv, uCamWorld; uniform vec2 uNearFar, uCloudOff, uMistOff;
      uniform float uDark, uNearMask, uMistTop, uFrame, uFlash, uRain, uMistBase;
      uniform vec3 uSkyHor;
      varying vec2 vUv;
      const float BASE = 320., TOP = 1500.;
      float cloudD(vec3 p){
        float hN = (p.y - BASE)/(TOP - BASE);
        vec2 w = p.xz + uCloudOff;
        float cov = texture2D(uNoise, w/7200.).r*0.62 + texture2D(uNoise, w/2600. + .31).g*0.38;
        float topH = mix(0.28, 1.0, smoothstep(0.38, 0.72, cov));                 // 厚的地方長得高（積雲塔）
        float prof = smoothstep(0., 0.07, hN)*smoothstep(topH, topH*0.35, hN);
        vec4 n = texture(uNoise3, vec3(w.x, p.y*1.25, w.y)/1300.);
        float shape = (cov*0.58 + n.r*0.42)*prof;
        float th = mix(0.74, 0.30, uCover);
        float d = smoothstep(th, th + 0.045, shape);
        float det = texture(uNoise3, vec3(w.x, p.y, w.y)/330. + .5).g;
        return clamp(d*1.25 - (1.-det)*0.5*(1.-d*0.6), 0., 1.);
      }
      float mistD(vec3 p){
        p.y -= uMistBase;
        vec2 g = p.xz + uMistOff;                                                  // 海水座標（折到 240 公尺的雜訊週期內）
        float n = texture2D(uNoise, g/240.).r*0.6 + texture2D(uNoise, g/60. + p.y*0.03).a*0.4;
        float wisp = smoothstep(uMistTop*(0.4+1.2*n), -2., p.y)*smoothstep(0.42, 0.7, n)*uMist;   // 貼著海面飄過的霧帶
        float haze = smoothstep(uMistTop*1.6, 0., p.y)*uMist*(0.12 + 0.5*uRain);                 // 均勻的一層水氣；下雨時變成雨幕
        return wisp*0.3 + haze;
      }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        vec4 v4 = uProjInv*vec4(vUv*2.-1., -1., 1.); vec3 vd = normalize(v4.xyz/v4.w);
        vec3 rd = normalize(mat3(uCamWorld)*vd), ro = cameraPosition;
        float dep = texture2D(uDepth, vUv).r;
        float zN = dep*2.-1.;
        float lin = 2.*uNearFar.x*uNearFar.y/(uNearFar.y + uNearFar.x - zN*(uNearFar.y - uNearFar.x));
        float tGeo = dep > 0.99999 ? 1e9 : lin/max(-vd.z, 1e-4);
        float jit = 0.2 + 0.6*ign(gl_FragCoord.xy + uFrame*5.3);
        float sd = max(dot(rd, uSun), 0.);
        vec3 col = vec3(0.); float T = 1.;
        // 低霧（在雲的前面，先走）
        {
          float yTop = uMistTop*1.7 + 1.;
          float tA = 5., tB = min(tGeo, 2600.);
          float roY = ro.y - uMistBase;
          if (rd.y > 1e-4) tB = min(tB, (yTop - roY)/rd.y);
          if (rd.y < -1e-4 && roY > yTop) tA = max(tA, (yTop - roY)/rd.y);
          if (tB > tA) {
            const int M = 12; float t = tA, lt = log(tB/tA);
            vec3 mc = mix(uFogCol, uFogSun, pow(sd, 5.)*0.8)*1.05;
            for (int i = 0; i < M; i++) {
              float t2 = tA*exp(lt*(float(i)+1.)/float(M)), st = t2 - t;      // 指數步長：近處細、遠處粗
              vec3 p = ro + rd*(t + st*jit);
              float a = 1. - exp(-mistD(p)*st*0.012);
              col += T*a*mc; T *= 1.-a; t = t2;
            }
          }
        }
        // 雲
        float tg = tGeo < uNearMask ? 1e9 : tGeo;                                 // uNearMask＝15 公尺                                  // 近物不擋雲（合成時再用全解析深度蓋掉）
        if (rd.y > 0.004 && T > 0.02) {
          float t0 = (BASE - ro.y)/rd.y, t1 = min(min((TOP - ro.y)/rd.y, tg), mix(16000., 9000., uDark));
          if (t1 > t0) {
            const int N = 26; float st = (t1 - t0)/float(N), t = t0 + st*jit;
            float phase = 0.55 + 2.4*pow(sd, 9.) + 0.5*pow(sd, 2.);
            vec3 sunC = uSunCol*phase*(1.-uDark*0.55), ambTop = (uAmbCol*0.95 + uSkyHor*0.35)*(1.-uDark*0.72), ambBot = ambTop*mix(0.5, 0.10, uDark)*mix(vec3(0.72,0.84,1.12), vec3(1.), uDark);
            ambTop += uFlash*vec3(0.9,0.95,1.2)*2.2; ambBot += uFlash*vec3(0.9,0.95,1.2)*3.;
            for (int i = 0; i < N; i++) {
              vec3 p = ro + rd*t; float d = cloudD(p);
              if (d > 0.003) {
                float dl = cloudD(p + uSun*110.)*110. + cloudD(p + uSun*320.)*210.;
                float sh = exp(-dl*0.0065)*0.92 + 0.08;
                float hN = (p.y - BASE)/(TOP - BASE);
                vec3 Lc = sunC*sh*(0.55 + 0.45*(1.-exp(-d*3.))) + mix(ambBot, ambTop, smoothstep(0., 0.6, hN));
                Lc = mix(Lc, uFogCol*1.02, 1.-exp(-t*0.00011*(1.+uMist)));        // 遠處的雲融進天際
                float a = 1. - exp(-d*st*0.011);
                col += T*a*Lc; T *= 1.-a;
                if (T < 0.02) break;
              }
              t += st;
            }
          }
        }
        gl_FragColor = vec4(col, T);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  return { mat, scene };
}

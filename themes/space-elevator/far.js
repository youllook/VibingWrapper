// far 場景（公里單位）的材質：地球、天空、雲殼、積雲堆（體積）。
// 全部是 ShaderMaterial：帶對數深度、輸出經過 three 的色調映射與色彩空間轉換，和 near 場景一致。
// ids=1 時各自輸出分層遮罩色（地球藍、雲綠、天空不畫）。
import * as THREE from 'three';

export const R = 6371;
const D2R = Math.PI / 180;

const VS = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vW; varying vec3 vO;
void main(){ vO=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
#include <logdepthbuf_vertex>
}`;
const FS_HEAD = `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vW; varying vec3 vO;
uniform float ids; uniform vec3 sunDir; uniform vec3 camPos;`;
const FS_OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

export const NOISE = `
float h3(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=.5; } return s; }`;

// 大氣色：天頂深、地平線亮藍（氛圍優先，不跑真的散射）
const ATMO = `
vec3 HAZE = vec3(0.30, 0.55, 1.00);`;

export function makeFar({ ids, sunDir, camPos, tex }) {
  const common = { ids: { value: ids ? 1 : 0 }, sunDir: { value: sunDir }, camPos: { value: camPos } };

  // ---------- 地球 ----------
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      ...common,
      dayG: { value: tex.dayG }, dayD: { value: tex.dayD },
      dB: { value: new THREE.Vector4(90 * D2R, 180 * D2R, 5 * D2R, 50 * D2R) }, // 細節圖範圍：經度 0–1、緯度 0–1
    },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}
      uniform sampler2D dayG, dayD; uniform vec4 dB;
      void main(){
#include <logdepthbuf_fragment>
        if(ids>0.5){ gl_FragColor=vec4(0,0,1,1); return; }
        vec3 n=normalize(vO); float lat=asin(clamp(n.y,-1.,1.)), lon=atan(-n.z,n.x);
        vec3 col=texture2D(dayG, vec2((lon+PI)/(2.*PI), 0.5+lat/PI)).rgb;
        vec2 du=vec2((lon-dB.x)/(dB.y-dB.x), (lat-dB.z)/(dB.w-dB.z));
        float inD=smoothstep(0.,.03,du.x)*smoothstep(1.,.97,du.x)*smoothstep(0.,.03,du.y)*smoothstep(1.,.97,du.y);
        if(inD>0.) col=mix(col, texture2D(dayD, du).rgb, inD);
        vec3 N=normalize(vW+vec3(0.,${R}.,0.)); // 地心在 (0,-R,0)
        vec3 V=normalize(camPos-vW);
        float dif=max(dot(N,sunDir),0.);
        float water=smoothstep(0.02,0.10,col.b-max(col.r,col.g)); // 海：偏藍
        col=mix(col, vec3(0.05,0.20,0.40), water*0.55);                // 海拉亮成藍綠（Blue Marble 的海太黑）
        col=mix(vec3(dot(col,vec3(.3,.59,.11))), col, 1.35); vec3 c=col*(0.06+1.6*dif);
        vec3 Hh=normalize(sunDir+V); float spec=(pow(max(dot(N,Hh),0.),300.)*3.+pow(max(dot(N,Hh),0.),40.)*0.35)*water*dif;
        c+=vec3(1.0,0.88,0.7)*spec;
        float graze=1.-max(dot(N,V),0.);
        float haze=pow(graze,2.6)*0.8+0.06;
        c=mix(c, HAZE*(0.25+0.9*dif), clamp(haze,0.,1.));
        gl_FragColor=vec4(c,1.);
${FS_OUT}
      }`,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 384, 192), earthMat);
  earth.position.set(0, -R, 0);

  // ---------- 天空（跟著相機的大球，背面朝內） ----------
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { ...common, dip: { value: 0 } },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}
      uniform float dip;
      void main(){
#include <logdepthbuf_fragment>
        vec3 d=normalize(vW-camPos);
        float e=d.y+sin(dip);                 // 相對地平線的仰角
        float t=clamp(e/0.55,0.,1.);
        vec3 c=mix(vec3(0.03,0.16,0.62), vec3(0.003,0.008,0.04), pow(t,0.5));
        float glow=exp(-max(e,0.)*45.)*1.1;    // 大氣邊緣那圈亮藍
        c+=HAZE*glow;
        float s=pow(max(dot(d,sunDir),0.),400.)*4.+pow(max(dot(d,sunDir),0.),24.)*0.05;
        c+=vec3(1.,.85,.6)*s;
        gl_FragColor=vec4(c,1.);
${FS_OUT}
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 64, 32), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false; sky.visible = !ids;

  // ---------- 雲殼（低空雲海，從高處看是一層貼地的雲） ----------
  const cloudMat = new THREE.ShaderMaterial({
    transparent: !ids, depthWrite: false,
    uniforms: { ...common, cov: { value: 0.48 }, freq: { value: 0.017 } },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}${NOISE}
      uniform float cov, freq;
      void main(){
#include <logdepthbuf_fragment>
        vec3 p=vW*freq; p+=vec3(fbm(p*0.7), fbm(p*0.7+5.2), fbm(p*0.7+9.1))*0.55; // 拉一點流線
        float n=fbm(p);
        float a=smoothstep(1.0-cov, 1.0-cov+0.07, n);
        if(ids>0.5){ if(a<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
        vec3 N=normalize(vW+vec3(0.,${R}.,0.)); vec3 V=normalize(camPos-vW);
        float dif=max(dot(N,sunDir),0.);
        // 假立體：往太陽方向（切平面）偏一點再取一次，前面比較厚＝背光面
        vec3 st=normalize(sunDir-N*dot(sunDir,N));
        float ns=fbm((vW+st*2.2)*freq + (p-vW*freq));
        float shade=clamp(0.5+(n-ns)*5.0,0.,1.);
        float thick=smoothstep(1.0-cov, 1.0-cov+0.3, n);
        vec3 c=mix(vec3(0.42,0.52,0.75), vec3(1.0,0.95,0.86), shade*0.75+thick*0.25)*(0.12+1.3*dif);
        float graze=1.-max(dot(N,V),0.);
        c=mix(c, HAZE*(0.3+0.9*dif), pow(graze,2.5)*0.7);
        gl_FragColor=vec4(c, a*0.97);
${FS_OUT}
      }`,
  });
  const cloudShell = new THREE.Mesh(new THREE.SphereGeometry(R + 8, 384, 192), cloudMat);
  cloudShell.position.copy(earth.position);

  // ---------- 積雲堆（體積光線行進；單位球物件空間） ----------
  const bankMat = new THREE.ShaderMaterial({
    transparent: !ids, depthWrite: false, depthTest: false, side: THREE.BackSide,
    uniforms: { ...common, camObj: { value: new THREE.Vector3() }, sunObj: { value: new THREE.Vector3(1, 0, 0) }, seed: { value: 3.7 } },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${NOISE}
      uniform vec3 camObj, sunObj; uniform float seed;
      float dens(vec3 p){
        vec3 q=p*vec3(0.5,1.05,0.68);                      // 寬扁的一團（跟灰模球堆同範圍）
        float shape=1.0-length(q);
        float base=smoothstep(-0.55,-0.3,p.y);              // 平底
        float n=fbm(p*1.5+seed)*0.8+fbm(p*4.6+seed*2.)*0.5-0.1;
        float d=shape*1.25+n-0.78; d-= (1.-smoothstep(0.,0.35,d))*fbm(p*11.+seed)*0.35; return clamp(d*5.,0.,1.)*base;
      }
      void main(){
#include <logdepthbuf_fragment>
        vec3 ro=camObj, rd=normalize(vO-camObj);
        float b=dot(ro,rd), c=dot(ro,ro)-4.84, h=b*b-c; if(h<0.) discard;
        h=sqrt(h); float t0=max(-b-h,0.), t1=-b+h;
        const int ST=64; float dt=(t1-t0)/float(ST);
        float T=1.; vec3 C=vec3(0.);
        for(int i=0;i<ST;i++){
          vec3 p=ro+rd*(t0+(float(i)+0.5)*dt);
          float d=dens(p); if(d<0.01) continue;
          float l=0.; for(int j=1;j<=4;j++) l+=dens(p+sunObj*0.16*float(j));
          float light=exp(-l*2.2);
          vec3 col=mix(vec3(0.34,0.42,0.60), vec3(1.0,0.96,0.90), light)+vec3(1.,.8,.55)*pow(light,4.)*0.25;
          float a=1.-exp(-d*dt*16.);
          C+=T*a*col; T*=1.-a; if(T<0.02) break;
        }
        float A=1.-T;
        if(ids>0.5){ if(A<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
        if(A<0.004) discard;
        gl_FragColor=vec4(C/max(A,1e-3), A);
${FS_OUT}
      }`,
  });
  const bank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 4.4), bankMat);
  bank.frustumCulled = false; bank.renderOrder = 10; // 盒子下半截埋進地表，不做深度測試、最後畫

  return { earth, earthMat, sky, skyMat, cloudShell, cloudMat, bank, bankMat };
}

// 把地球轉到「鏡頭正下方是 (lat0, lon0)、鏡頭正前方（−Z）朝 heading（0＝北、90＝東）」
export function orientEarth(mesh, lat0, lon0, heading) {
  const la = lat0 * D2R, lo = lon0 * D2R, h = heading * D2R;
  const up = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
  const north = new THREE.Vector3(-Math.sin(la) * Math.cos(lo), Math.cos(la), Math.sin(la) * Math.sin(lo));
  const east = new THREE.Vector3().crossVectors(north, up);
  const fwd = north.clone().multiplyScalar(Math.cos(h)).addScaledVector(east, Math.sin(h));
  const right = new THREE.Vector3().crossVectors(fwd, up);
  const L = new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate());       // 物件空間：右、上、後
  const W = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
  mesh.quaternion.setFromRotationMatrix(W.multiply(L.transpose()));
}

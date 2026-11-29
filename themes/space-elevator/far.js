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
uniform float ids; uniform vec3 sunDir; uniform vec3 camPos; uniform float night, air, time;`;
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

export const U = { night: { value: 0 }, air: { value: 0 }, time: { value: 0 }, stars: { value: 0 }, gold: { value: 0 } };

export function makeFar({ ids, sunDir, camPos, tex }) {
  const common = { ids: { value: ids ? 1 : 0 }, sunDir: { value: sunDir }, camPos: { value: camPos }, night: U.night, air: U.air, time: U.time };

  // ---------- 地球 ----------
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      ...common,
      dayG: { value: tex.dayG }, dayD: { value: tex.dayD }, nightG: { value: tex.nightG }, nightD: { value: tex.nightD },
      dB: { value: new THREE.Vector4(90 * D2R, 180 * D2R, 5 * D2R, 50 * D2R) }, // 細節圖範圍：經度 0–1、緯度 0–1
    },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}
      uniform sampler2D dayG, dayD, nightG, nightD; uniform vec4 dB;
      void main(){
#include <logdepthbuf_fragment>
        if(ids>0.5){ gl_FragColor=vec4(0,0,1,1); return; }
        vec3 n=normalize(vO); float lat=asin(clamp(n.y,-1.,1.)), lon=atan(-n.z,n.x);
        vec2 gu=vec2((lon+PI)/(2.*PI), 0.5+lat/PI); vec3 col=texture2D(dayG, gu).rgb; vec3 lit=texture2D(nightG, gu).rgb;
        vec2 du=vec2((lon-dB.x)/(dB.y-dB.x), (lat-dB.z)/(dB.w-dB.z));
        float inD=smoothstep(0.,.03,du.x)*smoothstep(1.,.97,du.x)*smoothstep(0.,.03,du.y)*smoothstep(1.,.97,du.y);
        if(inD>0.){ col=mix(col, texture2D(dayD, du).rgb, inD); lit=mix(lit, texture2D(nightD, du).rgb, inD); }
        vec3 N=normalize(vW+vec3(0.,${R}.,0.)); // 地心在 (0,-R,0)
        vec3 V=normalize(camPos-vW);
        float dif=max(dot(N,sunDir),0.);
        float water=smoothstep(0.02,0.10,col.b-max(col.r,col.g)); // 海：偏藍
        col=mix(col, vec3(0.05,0.20,0.40), water*0.55);                // 海拉亮成藍綠（Blue Marble 的海太黑）
        col=mix(vec3(dot(col,vec3(.3,.59,.11))), col, 1.35); vec3 c=col*(0.06+1.6*dif);
        vec3 Hh=normalize(sunDir+V); float spec=(pow(max(dot(N,Hh),0.),300.)*3.+pow(max(dot(N,Hh),0.),40.)*0.35)*water*dif;
        c+=vec3(1.0,0.88,0.7)*spec;
        float graze=1.-max(dot(N,V),0.);
        float haze=pow(graze,2.6)*0.8+0.06+air*(0.12+0.5*pow(graze,1.3));
        c=mix(c, HAZE*(0.25+0.9*dif), clamp(haze,0.,1.));
        // 夜：日面壓暗、城市燈（暖黃）浮出來；大氣邊緣留一點藍
        float L=clamp((dot(lit,vec3(.33))-0.07)*1.5,0.,1.);
        vec3 nc=col*0.02+vec3(1.0,0.6,0.26)*pow(L,1.8)*0.9+HAZE*pow(graze,3.)*0.12;
        c=mix(c, nc, night);
        gl_FragColor=vec4(c,1.);
${FS_OUT}
      }`,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 384, 192), earthMat);
  earth.position.set(0, -R, 0);

  // ---------- 天空（跟著相機的大球，背面朝內） ----------
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { ...common, dip: { value: 0 }, stars: U.stars, gold: U.gold },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}
      uniform float dip, stars, gold;
      float sh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){
#include <logdepthbuf_fragment>
        vec3 d=normalize(vW-camPos);
        float e=d.y+sin(dip);                 // 相對地平線的仰角
        float t=clamp(e/mix(0.55,1.1,air),0.,1.);
        vec3 hor=mix(vec3(0.03,0.16,0.62), vec3(0.50,0.70,0.98), air);
        vec3 zen=mix(vec3(0.003,0.008,0.04), vec3(0.08,0.30,0.82), air);
        vec3 c=mix(hor, zen, pow(t,0.5));
        // 大氣邊緣：一條亮線＋往上散開的藍；太陽那側帶金（晨昏線）
        vec2 dh=normalize(d.xz+1e-5), sh2=normalize(sunDir.xz+1e-5);
        float side=pow(max(dot(dh,sh2),0.),2.);
        vec3 gc=mix(HAZE, vec3(1.0,0.55,0.22)*1.3, gold*side);
        float ee=max(e,0.);
        float glow=(exp(-ee*30.)*1.3+exp(-ee*160.)*1.2)*(1.-air*0.6);
        c+=gc*glow;
        float s=pow(max(dot(d,sunDir),0.),400.)*4.+pow(max(dot(d,sunDir),0.),24.)*0.05;
        c+=vec3(1.,.85,.6)*s*(1.-night*0.8);
        c*=1.-night*0.93;
        // 星空：方向格點，一格最多一顆；越高、越晚越多
        if(stars>0.001){
          vec3 g=d*110.; vec3 gi=floor(g); float r=sh(gi);
          if(r>0.975){ vec3 o=gi+0.5+(vec3(sh(gi+1.3),sh(gi+2.7),sh(gi+4.1))-0.5)*0.6;
            float k=1.-smoothstep(0.,0.16+0.12*(r-0.975)*40.,length(g-o)); float tw=0.75+0.25*sin(time*(1.+r*3.)+r*40.);
            c+=vec3(0.9,0.95,1.)*k*k*stars*smoothstep(0.02,0.12,e)*(0.35+(r-0.975)*80.)*tw; }
        }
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
      float det(vec3 q){ return (fbm(q*7.)-0.5)*0.3+(fbm(q*19.)-0.5)*0.12; }   // 低空才看得到的小尺度雲頂起伏
      void main(){
#include <logdepthbuf_fragment>
        vec3 p=vW*freq+vec3(time*0.004,time*0.0015,time*0.003); p+=vec3(fbm(p*0.7), fbm(p*0.7+5.2), fbm(p*0.7+9.1))*0.55; // 拉一點流線
        float n=fbm(p)+air*det(p);
        n+=air*0.14*(1.-smoothstep(60.,500.,length(vW.xz)));   // 低空：腳下一定是雲海（月台在雲上）
        float a=smoothstep(1.0-cov, 1.0-cov+0.07, n);
        if(ids>0.5){ if(a<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
        vec3 N=normalize(vW+vec3(0.,${R}.,0.)); vec3 V=normalize(camPos-vW);
        float dif=max(dot(N,sunDir),0.);
        // 假立體：往太陽方向（切平面）偏一點再取一次，前面比較厚＝背光面
        vec3 st=normalize(sunDir-N*dot(sunDir,N));
        vec3 ps=(vW+st*mix(2.2,0.9,air))*freq + (p-vW*freq); float ns=fbm(ps)+air*det(ps);
        float shade=clamp(0.5+(n-ns)*(5.0+air*16.),0.,1.);
        float thick=smoothstep(1.0-cov, 1.0-cov+0.3, n);
        vec3 c=mix(vec3(0.42,0.52,0.75), vec3(1.0,0.95,0.86), shade*0.75+thick*0.25)*(0.12+1.3*dif+air*0.45);
        float graze=1.-max(dot(N,V),0.);
        c=mix(c, HAZE*(0.3+0.9*dif), pow(graze,2.5)*0.7+air*0.12*pow(graze,1.5));
        c*=mix(vec3(1.), vec3(.07,.09,.15), night);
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
        if(shape<-0.42 || p.y<-0.55) return 0.;            // 外圍空的：不算雜訊（省效能）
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
        float t=t0+0.5*dt;
        for(int i=0;i<ST;i++){
          if(t>t1) break;
          vec3 p=ro+rd*t;
          float d=dens(p); if(d<0.01){ t+=dt*2.5; continue; }   // 空的地方大步跳過
          t+=dt;
          float l=0.; for(int j=1;j<=4;j++) l+=dens(p+sunObj*0.16*float(j));
          float light=exp(-l*2.2);
          vec3 col=mix(vec3(0.34,0.42,0.60)+air*vec3(.12,.14,.16), vec3(1.0,0.96,0.90), light)+vec3(1.,.8,.55)*pow(light,4.)*0.25;
          float a=1.-exp(-d*dt*16.);
          C+=T*a*col; T*=1.-a; if(T<0.02) break;
        }
        float A=1.-T;
        if(ids>0.5){ if(A<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
        if(A<0.004) discard;
        vec3 cc=C/max(A,1e-3); cc=mix(cc, vec3(.10,.13,.22)*dot(cc,vec3(.33)), night*0.85);
        gl_FragColor=vec4(cc, A);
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

// 戴森環：地球低軌遠望太陽，太陽外是一組規則的多環戴森群（渾天儀式）。
// 集能片平常收成細線（陽光穿過），「捕獲」時一片片展開迎向太陽：環變成熔金寬帶、太陽被包住、地球沉入夜色。
// 單位＝地球半徑。地心在原點，鏡頭在低軌（1+ALT）。太陽系統放在鏡頭前方遠處，用畫面位置＋視角大小擺（氛圍優先，不照真實比例）。
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? +q.get(k) : d);
const PARAMS = {
  res: num('res', 0.5),
  fov: 50,
  alt: 0.10,           // 鏡頭高度（地球半徑）
  pitch: -17,          // 鏡頭俯仰（度）：地平線落在畫面下 1/3
  sunScreen: [0.37, 0.355], // 太陽在畫面的位置（左→右、上→下）
  sunDist: 60,
  sunAng: 1.1,         // 太陽視半徑（度）。真實比例約 0.27°（環 14.5° 的 1/54）；5.2→3.2（第 6 輪）→1.1（第 8 輪：太陽太大會讓整組讀成「就在地球隔壁」）
  ringAng: 14.5,       // 經線環視半徑（度）
  mainAng: 25,         // 主環（赤道環）視半徑（度）
  meridians: 6,
  spin: 0.0012,        // 整組環繞軸自轉（rad/s）；第 8 輪 0.012→0.0012：巨構要慢，原本 9 分鐘一圈像玩具
  tscale: num('tscale', 1),
};
const P = PARAMS;
const D2R = Math.PI / 180;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(P.res);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0);
const cam = new THREE.PerspectiveCamera(P.fov, 16 / 9, 0.0005, 2000);
cam.position.set(0, 1 + P.alt, 0);
cam.rotation.set(P.pitch * D2R, 0, 0, 'YXZ');
cam.updateMatrixWorld();

const U = { time: { value: 0 }, cap: { value: 0 }, dim: { value: 1 }, sunPos: { value: new THREE.Vector3() }, eSun: { value: new THREE.Vector3() } };

const NOISE = `
float h3(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=.5; } return s; }`;
const VS = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vW; varying vec3 vO; varying vec3 vN;
void main(){ vO=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
#include <logdepthbuf_vertex>
}`;
const FH = `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vW; varying vec3 vO; varying vec3 vN;
uniform float time, cap, dim; uniform vec3 sunPos, eSun;`;
const FOUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// ---------- 太陽系統的擺位：畫面位置 → 世界座標 ----------
const sunC = new THREE.Vector3(P.sunScreen[0] * 2 - 1, 1 - P.sunScreen[1] * 2, 0.5).unproject(cam).sub(cam.position).normalize();
const fwd = sunC.clone();
sunC.multiplyScalar(P.sunDist).add(cam.position);
U.sunPos.value.copy(sunC);
const angR = (deg) => P.sunDist * Math.tan(deg * D2R);
const RCOR = angR(5.2);   // 日冕看板照原本 5.2° 的太陽大小
const RS = angR(P.sunAng), RM = angR(P.ringAng), RMAIN = angR(P.mainAng);
// 地球打光方向（氛圍：讓鏡頭底下的地球是白天、太陽那側有反光）
U.eSun.value.copy(new THREE.Vector3(fwd.x, 0, fwd.z).normalize().multiplyScalar(0.9).add(new THREE.Vector3(0, 0.45, 0)).normalize());   // 質感第 3 輪：反光落在太陽下方

// 環組的對稱軸：往鏡頭倒一點、往右上斜（主環看起來是一個斜斜的扁橢圓）
const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
const upV = new THREE.Vector3().crossVectors(right, fwd).normalize();
const AXIS = upV.clone().multiplyScalar(0.93).addScaledVector(fwd, -0.26).addScaledVector(right, -0.26).normalize();

// ---------- 星空 ----------
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
  uniforms: { ...U }, side: THREE.BackSide, depthWrite: false,
  vertexShader: VS,
  fragmentShader: `${FH}
    float sh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
    void main(){
#include <logdepthbuf_fragment>
      vec3 d=normalize(vW-cameraPosition); vec3 c=vec3(0.);
      float st=0.05+0.3*cap;   // 質感第 2 輪：曝光夠亮時看不到星星   // 太陽被包住後星星浮出來
      for(int k=0;k<2;k++){ float sc=k==0?260.:520.; vec3 g=floor(d*sc); float r=sh(g);
        if(r>0.9){ vec3 o=vec3(sh(g+1.7),sh(g+3.1),sh(g+5.3)); float dd=length(d*sc-(g+o));
          float m=smoothstep(0.3,0.,dd)*pow((r-0.9)*10.,3.)*(k==0?1.1:0.55);
          c+=mix(vec3(0.75,0.82,1.),vec3(1.,0.9,0.75),sh(g+9.))*m*st*(0.75+0.25*sin(time*(1.+r*3.)+r*40.)); } }
      vec3 ts=normalize(sunPos-cameraPosition); float a=max(dot(d,ts),0.);
      c+=vec3(1.,0.85,0.7)*(pow(a,500.)*0.3+pow(a,60.)*0.025)*(1.-0.75*cap);   // 太陽周圍的散光
      gl_FragColor=vec4(c,1.);
${FOUT}
    }`,
}));
sky.position.copy(cam.position);
scene.add(sky);

// ---------- 太陽 ----------
const sunMat = new THREE.ShaderMaterial({
  uniforms: { ...U },
  vertexShader: VS,
  fragmentShader: `${FH}${NOISE}
    void main(){
#include <logdepthbuf_fragment>
      vec3 n=normalize(vO); vec3 V=normalize(cameraPosition-vW); float mu=max(dot(normalize(vN),V),0.);
      vec3 p=n*7.+vec3(0.,time*0.03,0.);
      float g=fbm(p+fbm(p*1.7+time*0.05)*1.2);           // 米粒組織＋緩慢翻滾
      float cell=vn(n*38.+time*0.2);
      vec3 c=mix(vec3(0.9,0.22,0.02), vec3(1.0,0.62,0.20), smoothstep(0.3,0.75,g))*(0.7+0.6*cell);
      c*=0.45+0.55*pow(mu,0.45);                          // 臨邊昏暗
      c+=vec3(1.,0.5,0.1)*pow(1.-mu,3.)*0.6;
      c*=mix(1.5, 0.45, cap);
      vec3 hot=mix(vec3(1.,0.86,0.66), vec3(1.,0.42,0.1), cap)*(1.6+9.*pow(mu,1.3))*(0.75+0.5*g);   // 第 6 輪：亮度遠超 1，交給溢光做刺眼感    // 質感第 3 輪：中心刺眼白、邊緣看得到顆粒
      c=mix(c, hot*mix(1.,1.3,cap), 1.-0.25*cap);   // 第 4、5 輪：包在環裡時是熔融金橙
      gl_FragColor=vec4(c,1.);
${FOUT}
    }`,
});
const sun = new THREE.Mesh(new THREE.SphereGeometry(RS, 96, 48), sunMat);
sun.position.copy(sunC);
scene.add(sun);
// 日冕：看板（加法混合；擋在前面的集能片會自然把它切成一道道漏光）
const coronaMat = new THREE.ShaderMaterial({
  uniforms: { ...U, rs: { value: RS }, rin: { value: RS / RCOR } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
    varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
#include <logdepthbuf_vertex>
    }`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
    varying vec2 vUv; uniform float time, cap, rin;
    float hh(float x){ return fract(sin(x*91.7)*4375.85); }
    void main(){
#include <logdepthbuf_fragment>
      float r0=length(vUv)*5.;   // 單位＝原本的太陽半徑（看板半寬＝5 個）
      if(r0<0.98*rin){ discard; }
      float r=1.+max(r0-rin,0.);   // 質感第 6 輪：太陽縮小了，日冕與光柱仍照原本的大小從太陽邊緣量起
      if(r<0.98){ discard; }
      float a=atan(vUv.y,vUv.x);
      float ray=0.; for(int i=0;i<3;i++){ float f=float(i)*7.+5.; ray+=pow(abs(sin(a*f+time*0.05*float(i+1)+hh(f))),18.)*(0.5-0.12*float(i)); }
      float halo=exp(-(r-1.)*9.)*0.6+exp(-(r-1.)*3.)*0.25+exp(-(r-1.)*1.2)*0.05;   // 第 6 輪：近處光暈交給溢光   // 第 4 輪：邊緣漫開，不是硬邊圓盤
      float spike=0.;   // 質感第 2 輪：星芒像鏡頭特效 → 拿掉
      float rays=ray*exp(-(r-1.)*(1.6-0.7*cap))*(0.12+1.3*cap);   // 捕獲時：光被切成光柱
      vec3 c=mix(vec3(1.,0.55,0.16), vec3(1.,0.9,0.8), 0.65*(1.-cap))*(halo*(1.-0.55*cap)+rays)+vec3(1.,0.95,0.9)*spike;
      c*=smoothstep(5.,3.,r);
      gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`,
});
const corona = new THREE.Mesh(new THREE.PlaneGeometry(RCOR * 10, RCOR * 10), coronaMat);
function placeCorona(cover) {   // 質感第 5 輪：環沒展開時日冕貼著太陽（邊緣漫光），展開後推到整組環後面（不蓋到內側的熔金）
  const off = THREE.MathUtils.lerp(RS * 1.2, RMAIN * 1.3, THREE.MathUtils.smoothstep(cover, 0.02, 0.3));
  corona.position.copy(sunC).addScaledVector(fwd, off); corona.scale.setScalar((P.sunDist + off) / P.sunDist);
}
placeCorona(0);
scene.add(corona);

// ---------- 戴森群：主環（赤道）＋經線環 ----------
// 每一片集能片＝一個 instance；CPU 每格更新矩陣（約 600 片，很便宜）。
// 展開量 d：0＝收成細條（沿環的一條線，陽光穿過），1＝整片攤開、正面迎向太陽（連成寬帶）。
const RINGS = [];
// 佈置（Fable 建議，2026-11-29）：6 圈傾斜環，傾角一律 60°、升交點每 60° 一圈，半徑一圈比一圈大（巢狀、互不相交、沒有共同交點），
// 沿軸看是六重對稱的編織紋，兩極各留一個洞。主環＝外圍細細的輸電環（不擋光，只負責能量束）。
// 展開順序：主環先亮 → 1、3、5 圈先合成三角籠 → 2、4、6 圈補縫。
const ORDER = [0, 2, 4, 1, 3, 5];
RINGS.push({ R: RMAIN, W: RMAIN * 0.055, n: 160, main: true, ord: 0 });
for (let k = 0; k < P.meridians; k++) {
  const R = RM * (0.88 + 0.06 * k);
  RINGS.push({ R, W: R * 0.42, n: Math.round(84 * R / RM), inc: 60 * D2R, node: k * Math.PI / 3, ord: 1 + ORDER.indexOf(k) });
}
const NS = RINGS.reduce((s, r) => s + r.n, 0);
const slatGeo = new THREE.BoxGeometry(1, 1, 1);
const aRU = new Float32Array(NS * 3);
{ let k = 0; RINGS.forEach((r, ri) => { r.start = k; for (let j = 0; j < r.n; j++, k++) { aRU[k * 3] = ri; aRU[k * 3 + 1] = j / r.n; aRU[k * 3 + 2] = Math.random(); } }); }
const slatMat = new THREE.ShaderMaterial({
  uniforms: { ...U },
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
    attribute vec3 aRU; attribute float aD;
    varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vRU; varying float vD;
    void main(){ vRU=aRU; vD=aD; vL=position;
      mat4 m=modelMatrix*instanceMatrix; vN=normalize(mat3(m)*normal); vec4 w=m*vec4(position,1.); vW=w.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
#include <logdepthbuf_vertex>
    }`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
    varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vRU; varying float vD;
    uniform float time, cap; uniform vec3 sunPos;
    float dif0(float f){ return max(f,0.)*1.5; }
    void main(){
#include <logdepthbuf_fragment>
      vec3 N=normalize(vN); vec3 Ls=normalize(sunPos-vW); vec3 V=normalize(cameraPosition-vW);
      float face=dot(N,Ls);
      // 局部座標：x＝沿環（-0.5..0.5），y＝寬度方向，z＝厚度
      // 質感第 4 輪：外側深藍玻璃（映出地球與太陽）、內側被太陽燒成白熱熔金、縫隙透光、長邊燒金
      float front=step(0.,face);
      float ay=abs(vL.y)*2.;
      float pid=fract(sin(dot(vRU.yz,vec2(91.7,47.3)))*43758.5);
      vec2 cg=vec2((vL.x+.5)*2., (vL.y+.5)*7.);
      vec2 ci=floor(cg), cf=fract(cg);
      float cid=fract(sin(dot(ci+vRU.yz*91.7,vec2(12.9898,78.233)))*43758.5);
      float gap=max(smoothstep(.47,.5,abs(cf.x-.5)), smoothstep(.45,.5,abs(cf.y-.5)));
      float edgeY=smoothstep(0.955,0.985,ay);
      float var=0.75+0.5*vRU.z;
      float heat=vD*vD*(0.4+0.6*cap)*var;
      vec3 gold=vec3(1.0,0.46,0.10);
      vec3 V2=normalize(V);
      // 玻璃：每片、每格角度差一點，反射出來的東西就各不相同（一條條亮帶）
      vec3 Nj=normalize(N+(vec3(pid,fract(pid*7.31),fract(pid*13.7))-.5)*0.10);
      vec3 Rv=reflect(-V2,Nj);
      vec3 toE=normalize(-vW);                                           // 往地球（原點）
      float eDot=dot(Rv,toE);
      float earthR=smoothstep(0.985,0.995,eDot);                         // 反射到地球本體
      float limbR=exp(-abs(eDot-0.99)*180.);                              // 反射到地球邊緣的藍線
      float band=sin(dot(Rv,vec3(3.1,7.3,4.7))*2.6+pid*3.);
      vec3 env=vec3(0.16,0.30,0.55)*smoothstep(0.35,1.,band)*(0.6+0.6*pid)+vec3(0.18,0.32,0.55)*earthR+vec3(0.35,0.6,1.)*limbR*0.8;   // 藍色天光條帶
      env*=(1.-0.85*cap);
      float sunR=pow(max(dot(Rv,Ls),0.),300.)*6.+pow(max(dot(Rv,Ls),0.),30.)*0.25;
      vec3 glass=mix(vec3(0.006,0.012,0.035), vec3(0.012,0.016,0.03), pid)*(0.8+0.4*pid);
      // 第 9 輪照物理：外側＝背對太陽，從 0.7 AU 外看地球只是一個點，幾乎沒東西可反射 → 近乎全黑的剪影，只留一點天光條帶
      vec3 outer=glass*0.5+env*0.12+vec3(1.,0.85,0.6)*sunR*(1.-0.6*cap);
      outer=mix(outer, vec3(0.07,0.075,0.085)*(0.6+0.8*max(dot(N,normalize(Ls+V2)),0.))+vec3(0.6,0.5,0.35)*heat*0.08, gap);   // 格線：細銀框
      // 內側：被太陽燒
      float fz=max(face,0.);
      vec3 molten=mix(vec3(0.40,0.04,0.003), vec3(1.,0.24,0.035), fz*fz)*(0.25+1.6*fz*fz);   // 第 6 輪：正對太陽處亮到溢光   // 質感第 5 輪：線性色彩要很低的綠藍，輸出轉 sRGB 後才是熔金（之前一直被抬成米白）
      vec3 inner=vec3(0.004,0.004,0.006)*(0.5+fz*2.)+molten*heat*(0.75+0.5*pid)*(0.9+0.2*cid)*(1.-0.55*gap);
      vec3 c=mix(outer, inner, front);
      // 長邊：細銀框，朝太陽那一側邊緣燒成金線
      float fsp=pow(max(dot(reflect(-V2,N),Ls),0.),24.);
      vec3 frameC=vec3(0.14,0.14,0.15)*(0.3+max(face,0.)*1.2)+vec3(1.,0.9,0.75)*fsp*0.6+vec3(1.,0.3,0.04)*heat*2.2;
      c=mix(c, frameC, edgeY);
      float pz=fract(vRU.y*(vRU.x<0.5?8.:4.)-time*0.22+vRU.x*0.31);
      float pulse=smoothstep(0.025,0.,abs(pz-0.5))*vD*vD;
      c+=gold*pulse*edgeY*1.2;
      c*=smoothstep(0.0,0.3,vD);   // 第 9 輪：收合時看不見（只剩擋在太陽前的剪影）
      // 正在翻開的那一刻：白熱一閃
      float flash=pow(sin(3.14159*clamp(vD,0.,1.)),6.);
      c+=vec3(1.,0.5,0.15)*flash*0.6;   // 翻面的白熱一閃（停在半開時不要一直亮成白）
      // 收起時沿環的小導航燈
      float node=smoothstep(0.14,0.,length(vec2(vL.x,vL.y*0.3)))*(1.-vD)*step(0.9,fract(vRU.y*(vRU.x<0.5?40.:21.)));
      c+=vec3(1.,0.65,0.3)*node*(0.6+0.4*sin(time*2.+vRU.z*30.))*0.;   // 第 9 輪：導航燈拿掉（那麼遠的燈要亮到不合理）
      gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`,
});
const slats = new THREE.InstancedMesh(slatGeo, slatMat, NS);
slatGeo.setAttribute('aRU', new THREE.InstancedBufferAttribute(aRU, 3));
const aD = new THREE.InstancedBufferAttribute(new Float32Array(NS), 1); aD.setUsage(THREE.DynamicDrawUsage);
slatGeo.setAttribute('aD', aD);
slats.frustumCulled = false;
slats.position.copy(sunC);
scene.add(slats);
// 環的骨架：每圈一條細管（收起時看得到的那條線）
const railMat = new THREE.ShaderMaterial({
  uniforms: { ...U, ud: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `${FH}
    uniform float ud;
    void main(){
#include <logdepthbuf_fragment>
      float ang=atan(vO.y,vO.x); float f=fract(ang/6.2832*300.); float sid=fract(sin(floor(ang/6.2832*300.)*12.9898)*43758.5);
      vec3 N=normalize(vN), Ls=normalize(sunPos-vW), V=normalize(cameraPosition-vW);
      float lit=max(dot(N,Ls),0.);
      float back=max(dot(-V,Ls),0.);                                   // 太陽在骨架後面（近側）
      float rim=pow(1.-abs(dot(N,V)),4.)*back;                         // 逆光的亮邊
      vec3 c=vec3(0.50,0.49,0.50)*(0.8+0.4*sid)*(0.04+0.96*lit)+vec3(1.,0.85,0.65)*rim*1.6;   // 第 8 輪：近側是剪影、只有邊亮
      c*=1.-0.25*smoothstep(0.08,0.,abs(f-0.5)-0.4);                // 節點
      c+=vec3(1.,0.92,0.8)*pow(max(dot(reflect(-V,N),Ls),0.),30.)*step(0.6,sid)*1.5;   // 一節一節的閃光
      c*=(1.-0.6*cap);
      // 第 9 輪：收合時隱形；只有少數節點剛好把太陽反射進鏡頭，偶爾閃一下
      float vis=smoothstep(0.,0.5,ud);
      float gid=fract(sin(floor(ang/6.2832*300.)*78.233)*43758.5);
      float tw=pow(0.5+0.5*sin(time*(0.25+0.3*gid)+gid*60.),12.);
      float glint=step(0.975,gid)*tw*smoothstep(-0.2,0.6,lit);
      c=c*vis+vec3(1.,0.95,0.85)*glint*3.*(1.-vis);
      gl_FragColor=vec4(c,1.);
${FOUT}
    }`,
});
const ringGroup = new THREE.Group();
ringGroup.position.copy(sunC);
scene.add(ringGroup);
RINGS.forEach((r) => {
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, ud: { value: 0 } }, vertexShader: railMat.vertexShader, fragmentShader: railMat.fragmentShader });   // 每圈自己的展開量
  const t = new THREE.Mesh(new THREE.TorusGeometry(r.R, r.main ? RM * 0.012 : RM * 0.008, 6, 256), mat);
  r.rail = t; ringGroup.add(t);
});

// ---------- 地球 ----------
const texL = new THREE.TextureLoader();
const ltex = (f, srgb = true) => { const t = texL.load('textures/' + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const earthMat = new THREE.ShaderMaterial({
  uniforms: { ...U, day: { value: ltex('earth_day_4k.webp') }, lights: { value: ltex('earth_night_4k.webp') }, clouds: { value: ltex('clouds_4k.webp', false) }, spinC: { value: 0 }, eSunO: { value: new THREE.Vector3() },
    dayHR: { value: ltex('earth_day_hr.webp') }, litHR: { value: ltex('earth_night_hr.webp') }, hrBox: { value: new THREE.Vector4(102, 158, 4, 22) } },
  vertexShader: VS,
  fragmentShader: `${FH}${NOISE}
    uniform sampler2D day, lights, clouds, dayHR, litHR; uniform float spinC; uniform vec3 eSunO; uniform vec4 hrBox;
    // 質感第 1 輪：雲圖只當大尺度覆蓋率，細節靠程式積雲（近看不糊）
    float cloudD(vec3 n, float cm){
      vec3 q=n+vec3(time*0.00002,0.,0.);
      float w=vn(q*55.);
      float d1=fbm(q*170.+w*1.8);
      float d2=vn(q*800.)*.6+vn(q*2100.)*.4;
      float big=fbm(q*22.+vec3(3.1));
      float streak=vn(vec3(q.x*90.,q.y*420.,q.z*90.)+w);   // 雲街
      return cm*1.1+(big-0.5)*1.0+(d1-0.5)*1.0+(d2-0.5)*0.35+(streak-0.5)*0.25-0.22;
    }
    void main(){
#include <logdepthbuf_fragment>
      vec3 n=normalize(vO); float lat=asin(clamp(n.y,-1.,1.)), lon=atan(-n.z,n.x);
      vec2 uv=vec2((lon+PI)/(2.*PI), 0.5+lat/PI);
      vec3 col=texture2D(day,uv).rgb; vec3 lit=texture2D(lights,uv).rgb;
      // 質感第 7 輪：鏡頭底下那一片用 NASA 1 km 實拍（全球 4K 約 10 km 一像素，近看糊）；邊緣淡回全球圖
      vec2 hu=vec2((degrees(lon)-hrBox.x)/(hrBox.y-hrBox.x), (degrees(lat)-hrBox.z)/(hrBox.w-hrBox.z));
      float hw=smoothstep(0.,0.05,hu.x)*smoothstep(1.,0.95,hu.x)*smoothstep(0.,0.1,hu.y)*smoothstep(1.,0.9,hu.y);
      vec3 cH=texture2D(dayHR,clamp(hu,0.,1.)).rgb;
      lit=mix(lit, texture2D(litHR,clamp(hu,0.,1.)).rgb, hw);
      vec3 Lt=normalize(eSunO-n*dot(eSunO,n));
      float cm=texture2D(clouds, uv+vec2(spinC,0.)).r;
      float dn=cloudD(n,cm);
      float cl=max(smoothstep(0.0,0.2,dn)*0.97, smoothstep(-0.25,0.2,dn)*0.22);   // 質感第 3 輪：積雲邊緣銳利＋一層薄雲
      float cLit=clamp(0.7+(dn-cloudD(n+Lt*0.0015,cm))*4.,0.35,1.3);   // 迎光面亮、背光面暗
      float cs=smoothstep(0.,0.25,cloudD(n-Lt*0.004,cm));                  // 雲影落在背光那側
      vec3 N=normalize(vN), V=normalize(cameraPosition-vW), L=eSun;
      float dif=max(dot(N,L),0.);
      vec2 wp=(vec2(fbm(n*240.),fbm(n*240.+7.3))-0.5)*vec2(3.2/4096.,3.2/2048.)+(vec2(vn(n*1200.),vn(n*1200.+3.1))-0.5)*vec2(0.9/4096.,0.9/2048.);
      vec3 cw=texture2D(day,uv+wp).rgb;
      float water=smoothstep(0.40,0.48,cw.b/(cw.r+cw.g+cw.b+1e-3));       // 質感第 2 輪：海岸線碎形（扭曲取樣位置）
      float waterH=max(smoothstep(0.36,0.44,cH.b/(cH.r+cH.g+cH.b+1e-3)), 1.-smoothstep(0.006,0.016,dot(cH,vec3(.3,.59,.11))));   // 高解析：真的海岸線（極暗的深海像素也算海，不然變黑點）
      water=mix(water, waterH, hw);
      vec3 cb=texture2D(day,uv,3.5).rgb; float shallow=1.-smoothstep(0.45,0.62,cb.b/(cb.r+cb.g+cb.b+1e-3));   // 近岸淺水   // 質感第 1 輪：海岸線碎形、銳利
      float rough=fbm(n*330.+vn(n*60.)*1.5);                                        // 山脊、谷地
      float lum=dot(col,vec3(.3,.59,.11));
      vec3 hue=col/max(lum,0.02)*0.22;                                  // 去掉海岸的暗化，只留色相
      hue=mix(vec3(0.22,0.20,0.14), hue, 0.22);   // 第 5 輪：偏褐、灰綠                         // 低飽和橄欖、褐
      float ridge=1.-abs(fbm(n*1100.)*2.-1.);
      float rough2=fbm((n+Lt*0.0009)*330.+vn(n*60.)*1.5);
      float relief=clamp(1.+(rough2-rough)*9.,0.4,1.6);                 // 山坡受光面亮、背光面暗
      vec3 landProc=hue*0.75*(0.6+0.7*rough)*(0.85+0.3*pow(ridge,3.))*relief*mix(vec3(0.7,0.95,0.7), vec3(1.2,1.05,0.85), smoothstep(0.5,0.75,rough));   // 谷地深綠、高地褐
      float lumH=dot(cH,vec3(.3,.59,.11));
      vec3 landH=mix(vec3(lumH), cH, 0.7)*vec3(1.05,1.,0.9)*1.15*(0.9+0.2*rough);   // 高解析：實拍的山脈、河谷，稍微降飽和
      vec3 land=mix(landProc, landH, hw);
      shallow*=smoothstep(0.25,0.75,fbm(n*500.));
      shallow=mix(shallow, smoothstep(0.14,0.34,cH.b)*0.55, hw);   // 高解析：海底地形，只有最淺的礁、灘才偏青
      vec3 sea=mix(vec3(0.015,0.05,0.12), vec3(0.07,0.2,0.22), shallow*0.85)*(0.9+0.2*vn(n*300.));   // 第 4 輪：深藍海，淺灘寬窄不一   // 灰藍海，近岸一圈淺水青
      col=mix(land, sea, water);
      vec3 c=col*(0.03+2.0*dif)*(1.-0.85*cs*(1.-cl));
      vec3 Hh=normalize(L+V); float nh=max(dot(N,Hh),0.);
      c+=vec3(1.,0.9,0.75)*(pow(nh,250.)*2.0+pow(nh,40.)*0.7+pow(nh,12.)*0.15)*water*smoothstep(0.,0.15,dif)*(1.-0.85*cl);   // 大片海面反光
      c=mix(c, vec3(0.93,0.95,1.)*(0.04+1.8*dif)*cLit*(0.72+0.38*smoothstep(0.,0.6,dn)), cl);             // 雲：厚處亮、薄處灰
      float graze=1.-max(dot(N,V),0.);
      c=mix(c, vec3(0.32,0.48,0.75)*(0.03+0.55*dif), 0.05+0.4*pow(graze,3.));   // 質感第 2、4 輪：大氣散射（近處不罩霧）
      c=mix(c, vec3(0.30,0.55,1.0)*(0.2+0.9*dif), clamp(pow(graze,7.)*0.75,0.,1.));
      // 戴森群捕獲：世界暗下來，只剩環反射的暗金，城市燈亮起
      c*=dim;
      c+=col*vec3(1.,0.6,0.25)*0.06*cap*(0.3+0.7*dif)+vec3(0.22,0.26,0.34)*cl*cLit*0.05*cap;   // 環反射的暗金照出雲
      float Lc=clamp(dot(lit,vec3(.33))*2.6-0.04,0.,1.);
      float spk=smoothstep(0.62,0.92,vn(n*2600.)*0.5+vn(n*7000.)*0.5);   // 第 4 輪：細碎光點
      c+=vec3(1.,0.58,0.22)*(pow(Lc,2.)*0.35+pow(Lc,0.5)*spk*5.0)*(1.-water)*(1.-0.75*cl)*smoothstep(0.25,0.85,1.-dim);   // 城市燈：大城一團、小鎮一串金點
      gl_FragColor=vec4(c,1.);
${FOUT}
    }`,
});
const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 768, 384), earthMat);
const earthPivot = new THREE.Group();
earthPivot.rotation.x = 1.2;   // 北極往鏡頭後方倒：鏡頭底下約北緯 20°
earthPivot.add(earth); scene.add(earthPivot);
earth.rotation.y = -0.7;   // 鏡頭前方是西太平洋（北緯 10–20°）
// 大氣邊緣：背面朝內的殼，只畫地球邊緣外那一圈藍光
const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.028, 192, 96), new THREE.ShaderMaterial({
  uniforms: { ...U }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: VS,
  fragmentShader: `${FH}
    void main(){
#include <logdepthbuf_fragment>
      vec3 ro=cameraPosition, rd=normalize(vW-ro);
      float tc=-dot(ro,rd); float dmin=length(ro+rd*max(tc,0.));     // 視線離地心最近的距離
      float hgt=max((dmin-1.)/0.028,0.);   // 質感第 3 輪：不再丟掉，補上地球多邊形邊緣的縫
      float g=exp(-hgt*9.)*1.1+exp(-hgt*2.5)*0.08;   // 質感第 1 輪：一條薄而銳利的藍線
      vec3 c=mix(vec3(0.12,0.38,1.0), vec3(0.7,0.85,1.0), exp(-hgt*30.))*g;
      c*=mix(1., 0.12, cap);                                          // 捕獲時只剩一條細暗藍線
      gl_FragColor=vec4(c,1.);
${FOUT}
    }`,
}));
scene.add(atmo);

// ---------- 前景：接收碟（左下） ----------
const dish = new THREE.Group();
const dmat = new THREE.MeshStandardMaterial({ color: 0x8a8d93, roughness: 0.45, metalness: 0.7 });
const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.6, metalness: 0.6 });
const pts = []; for (let i = 0; i <= 16; i++) { const x = i / 16; pts.push(new THREE.Vector2(x, x * x * 0.45)); }
const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide }));
const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), dark); feed.position.y = 0.31;
const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb060 })); tip.position.y = 0.64;
const bowlG = new THREE.Group(); bowlG.add(bowl, feed, tip);
const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.9, 10), dmat); mast.position.y = -0.45;
const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 1.6), dark); base.position.set(-0.6, -1.0, 0.2);
const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.2), dmat); deck.position.set(-0.4, -0.72, 0.2);
const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.5), new THREE.MeshBasicMaterial({ color: 0xffa040 })); lamp.position.set(0.6, -0.95, 1.0);
dish.add(bowlG, mast, base, deck, lamp);
dish.visible = false; scene.add(dish);   // 接收碟先不用：能量束直接打到地面
const sunL = new THREE.DirectionalLight(0xffd2a0, 3.0);
const rimL = new THREE.DirectionalLight(0x6fa8ff, 0.6);
const amb = new THREE.AmbientLight(0x223044, 0.6);
scene.add(sunL, sunL.target, rimL, rimL.target, amb);
// 碟子放在鏡頭座標的左下角（跟著鏡頭）
function placeDish() {
  const s = 0.0011;
  const p = new THREE.Vector3(-0.93, -0.83, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(0.012).add(cam.position);
  dish.position.copy(p); dish.scale.setScalar(s);
  dish.quaternion.copy(cam.quaternion);
  dish.rotateY(0.5); dish.rotateX(0.12);
  bowlG.lookAt(sunC); bowlG.rotateX(Math.PI / 2);   // 碗口朝向環
  sunL.position.copy(dish.position).add(sunC.clone().sub(dish.position).normalize());
  sunL.target.position.copy(dish.position);
  rimL.position.copy(dish.position).add(new THREE.Vector3(0.3, -1, 0.4));
  rimL.target.position.copy(dish.position);
}
placeDish();

// ---------- 能量束：主環上離碟子最近的發射點 → 碟子 ----------
const beamMat = new THREE.ShaderMaterial({
  uniforms: { ...U, k: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
    varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
#include <logdepthbuf_vertex>
    }`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
    varying vec2 vUv; uniform float time, k;
    void main(){
#include <logdepthbuf_fragment>
      float x=abs(vUv.x-0.5)*2.;
      float core=exp(-x*x*18.)*1.6+exp(-x*x*3.)*0.35;
      float flow=0.75+0.25*sin(vUv.y*120.-time*14.);
      gl_FragColor=vec4(vec3(1.,0.62,0.25)*core*flow*k,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`,
});
const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 64), beamMat);
beam.frustumCulled = false;
scene.add(beam);
const emitter = new THREE.Vector3();
// 落點：畫面左下的地面（鏡頭視線與地球的交點）
const IMPACT = (() => { const d = new THREE.Vector3(-0.62, -0.62, 0.5).unproject(cam).sub(cam.position).normalize(), o = cam.position;
  const b = o.dot(d), c = o.lengthSq() - 1, t = -b - Math.sqrt(Math.max(b * b - c, 0)); return o.clone().addScaledVector(d, t); })();
const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  uniforms: { ...U, k: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
    varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
#include <logdepthbuf_vertex>
    }`,
  fragmentShader: `varying vec2 vUv; uniform float k, time;
    void main(){ float r=length(vUv*vec2(1.,2.6)); float g=(exp(-r*r*9.)*1.5+exp(-r*3.)*0.35)*smoothstep(1.,0.6,length(vUv));
      gl_FragColor=vec4(vec3(1.,0.6,0.22)*g*k*(0.9+0.1*sin(time*9.)),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`,
}));
flare.position.copy(IMPACT); flare.scale.setScalar(0.028); flare.frustumCulled = false;
scene.add(flare);
function placeBeam(k) {
  beamMat.uniforms.k.value = k; flare.material.uniforms.k.value = k; flare.visible = k > 0.01; flare.quaternion.copy(cam.quaternion);
  beam.visible = k > 0.01;
  if (!beam.visible) return;
  const a = emitter, b = IMPACT;
  // 面向鏡頭的長條：寬度從環那端（粗）收到碟子那端（細）
  const pos = beam.geometry.attributes.position;
  const dir = b.clone().sub(a), view = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const v = 1 - Math.floor(i / 2) / 64, side = (i % 2) - 0.5; // PlaneGeometry：每列兩點
    const p = a.clone().addScaledVector(dir, 1 - v);
    view.copy(cam.position).sub(p);
    const w = new THREE.Vector3().crossVectors(dir, view).normalize();
    const width = THREE.MathUtils.lerp(RM * 0.05, 0.0025, Math.pow(1 - v, 0.6)) * (0.6 + 0.4 * k);
    p.addScaledVector(w, side * width);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
}

// ---------- 每格：環的轉動、集能片展開 ----------
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), SC = new THREE.Vector3(), PO = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const S = { cap: 0, capT: 0, spin: 0, t: 0, ringD: new Float32Array(RINGS.length) };
const CAM0 = cam.position.clone(), SUN0 = sunC.clone(), CAM_R = CAM0.length();
const DRIFT = { amp: q.has('nodrift') ? 0 : 0.028, period: 300 };
function driftCam(t) {
  const a = DRIFT.amp * Math.sin(t * 2 * Math.PI / DRIFT.period), b = DRIFT.amp * 0.35 * Math.sin(t * 2 * Math.PI / (DRIFT.period * 1.7) + 1.3);
  cam.position.set(-CAM_R * Math.sin(a) * Math.cos(b), CAM_R * Math.cos(a) * Math.cos(b), -CAM_R * Math.sin(b));
  cam.updateMatrixWorld();
  sunC.copy(SUN0).add(cam.position).sub(CAM0);   // 天空跟著鏡頭走＝無限遠
  sun.position.copy(sunC); slats.position.copy(sunC); ringGroup.position.copy(sunC); sky.position.copy(cam.position);
  U.sunPos.value.copy(sunC);
}
function ringBasis(r, spin) {
  // 回傳環平面的兩個軸 e1,e2 與法線 nrm（世界方向）
  const A = AXIS;
  const ref = Math.abs(A.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const b1 = new THREE.Vector3().crossVectors(A, ref).normalize(), b2 = new THREE.Vector3().crossVectors(A, b1);
  if (r.main) {
    const c = Math.cos(spin * 0.5), s = Math.sin(spin * 0.5);
    return { e1: b1.clone().multiplyScalar(c).addScaledVector(b2, s), e2: b2.clone().multiplyScalar(c).addScaledVector(b1, -s), nrm: A.clone() };
  }
  const l = r.node + spin;   // 傾斜環：升交點方向 m，法線對軸 A 傾 inc；整組繞 A 轉
  const m = b1.clone().multiplyScalar(Math.cos(l)).addScaledVector(b2, Math.sin(l));
  const nrm = A.clone().multiplyScalar(Math.cos(r.inc)).addScaledVector(new THREE.Vector3().crossVectors(A, m), Math.sin(r.inc)).normalize();
  return { e1: m, e2: new THREE.Vector3().crossVectors(nrm, m), nrm };
}
function updateRings() {
  const dAttr = aD.array;
  let best = Infinity;
  const dishP = IMPACT;
  RINGS.forEach((r, ri) => {
    const { e1, e2, nrm } = ringBasis(r, S.spin);
    r.rail.quaternion.setFromRotationMatrix(M4.makeBasis(e1, e2, nrm));
    const dk = S.ringD[ri];
    r.rail.material.uniforms.ud.value = dk;
    for (let j = 0; j < r.n; j++) {
      const u = j / r.n, th = u * Math.PI * 2;
      // 展開的波：從環上的起點往前一路傳過去
      const d = THREE.MathUtils.clamp((dk * 1.6 - 0.6 * (r.main ? (u + 0.37) % 1 : u)), 0, 1);
      const dd = d * d * (3 - 2 * d);
      dAttr[r.start + j] = dd;
      Z.copy(e1).multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th));   // 徑向（遠離太陽）
      X.copy(e1).multiplyScalar(-Math.sin(th)).addScaledVector(e2, Math.cos(th));  // 切向
      Y.copy(nrm);
      PO.copy(Z).multiplyScalar(r.R);
      // 收起：片子繞切向轉 80°（側立）並收窄；攤開：正面朝太陽（法線＝徑向）
      Q.setFromRotationMatrix(M4.makeBasis(X, Y, Z));
      Q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (1 - dd) * 1.4);
      Q.multiply(Q2);
      const L = (2 * Math.PI * r.R / r.n) * (r.main ? 0.985 : 0.9);   // 質感第 2 輪：片間留縫，太陽從縫裡漏光
      SC.set(L, r.W * (0.04 + 0.96 * dd), r.W * 0.012);
      M4.compose(PO, Q, SC);
      slats.setMatrixAt(r.start + j, M4);
      if (r.main && j % 4 === 0) {   // 能量束發射點：主環上離碟子最近的節點
        const wp = PO.clone().add(sunC), dist = wp.distanceTo(dishP);
        if (dist < best) { best = dist; emitter.copy(wp); }
      }
    }
  });
  slats.instanceMatrix.needsUpdate = true; aD.needsUpdate = true;
}

// ---------- 狀態 ----------
// cap：0＝環全收（陽光照常），1＝全捕獲（太陽被包住、世界黯淡）。各環依序展開：主環先、經線環一圈接一圈。
const STATES = {
  absent: { cap: 0.0, tc: 6 },
  clear: { cap: 0.06, tc: 5 },
  overcast: { cap: 0.55, tc: 10 },
  storm: { cap: 1.0, tc: 7 },
  clearing: { cap: 0.12, tc: 10 },
  waiting: { cap: 0.38, tc: 8, breathe: 0.06 },
};
const CONFIG = { polling: !q.has('state') && !q.has('cap'), clockHours: q.has('day') ? 10.5 : q.has('night') ? 22 : null };
let cur = q.get('state') || 'absent';
function applyState(s) { cur = s && STATES[s] ? s : 'absent'; }
async function requestState() {
  if (!CONFIG.polling) return;
  try { const j = await (await fetch('state.json', { cache: 'no-store' })).json(); applyState(j.state); } catch { /* 開發時沒有 bridge */ }
}
if (CONFIG.polling) { requestState(); setInterval(requestState, 1000); }

const _q = new THREE.Quaternion();
function step(dt) {
  S.t += dt;
  driftCam(S.t);
  const st = STATES[cur];
  let tgt = q.has('cap') ? +q.get('cap') : st.cap + (st.breathe ? st.breathe * Math.sin(S.t * 0.5) : 0);
  if (cur === 'clear' && !q.has('cap')) tgt += 0.05 * Math.max(0, Math.sin(S.t * 0.21)) ** 8; // 待命：偶爾一小段翻面
  const k = q.has('cap') ? 1 : 1 - Math.exp(-dt * P.tscale / st.tc * 3);
  S.cap += (tgt - S.cap) * k;
  S.spin += dt * P.spin;
  // 各環的展開量：主環最先、經線環一圈接一圈
  const n = RINGS.length;
  for (let i = 0; i < n; i++) S.ringD[i] = THREE.MathUtils.clamp(S.cap * (n + 1) - RINGS[i].ord, 0, 1);
  // 遮住多少太陽：經線環的展開量平均（主環不擋）
  let cover = 0; for (let i = 1; i < n; i++) cover += S.ringD[i]; cover /= (n - 1);
  U.cap.value = cover;
  U.dim.value = 1 - 0.985 * cover;
  U.time.value = S.t;
  earthMat.uniforms.spinC.value = S.t * 0.0004;
  earth.rotation.y = -0.7 + 0.30 * Math.sin(S.t * 2 * Math.PI / 10800);   // 質感第 7 輪：在高解析區上方來回漂（±17°、3 小時一趟）
  earth.updateMatrixWorld(); earthMat.uniforms.eSunO.value.copy(U.eSun.value).applyQuaternion(earth.getWorldQuaternion(_q).invert());
  sunL.intensity = 3.0 * (1 - 0.85 * cover);
  updateRings();
  placeBeam(THREE.MathUtils.clamp(S.ringD[0] * 1.2 - 0.2, 0, 1) * (0.25 + 0.75 * cover));
  placeCorona(cover);
}

// ---------- 迴圈、暫停、自動解析度 ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  if (window.__dysonPost) sizePost();   // 後製緩衝在檔案後面才建立
}
addEventListener('resize', resize); resize();
let paused = false, last = performance.now(), lastDraw = 0;
const AR = { res: P.res, ema: 33, slow: 0, good: 0, t: 0, upAt: -1e9, cap: P.res, on: !q.has('res') };
const RES_MIN = 0.3;
function autoRes(iv) {
  if (!AR.on || iv > 500) return;
  AR.t += iv; AR.ema += (iv - AR.ema) * 0.1;
  AR.slow = AR.ema > 40 ? AR.slow + iv : 0;
  AR.good = AR.ema < 35 ? AR.good + iv : 0;
  let r = AR.res;
  if (AR.slow > 2000 && AR.res > RES_MIN) { if (AR.t - AR.upAt < 30000) AR.cap = AR.res * 0.99; r = Math.max(RES_MIN, AR.res * 0.85); }
  else if (AR.good > 20000 && AR.res / 0.85 <= AR.cap + 1e-6) { r = Math.min(P.res, AR.res / 0.85); AR.upAt = AR.t; }
  if (r !== AR.res) { AR.res = r; AR.slow = AR.good = 0; AR.ema = 33; renderer.setPixelRatio(r); resize(); }
}
// ---------- 後製：HDR 溢光（質感第 6 輪）----------
// 場景先畫進半浮點緩衝（不做色調映射，保留 >1 的亮度）→ 取亮處 → 五層由細到粗的模糊 → 疊回去 → 最後才做色調映射。
// 太陽、熔金內側、能量束、海面反光的光會漫過前面的環帶邊緣，像真的鏡頭。
const HF = { type: THREE.HalfFloatType };
const rtMain = new THREE.WebGLRenderTarget(1, 1, { ...HF, samples: 4 });
const BL = 5, bloomA = [], bloomB = [];
for (let i = 0; i < BL; i++) { bloomA.push(new THREE.WebGLRenderTarget(1, 1, HF)); bloomB.push(new THREE.WebGLRenderTarget(1, 1, HF)); }
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene();
const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsQuad.frustumCulled = false; fsScene.add(fsQuad);
const VSQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const qMat = (uniforms, fs, toneMapped = false) => new THREE.ShaderMaterial({ uniforms, vertexShader: VSQ, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped });
const POST = { thr: 0.8, k: 0.55 };
const brightMat = qMat({ t: { value: null }, px: { value: new THREE.Vector2() }, thr: { value: POST.thr } }, `uniform sampler2D t;uniform vec2 px;uniform float thr;varying vec2 vUv;
  void main(){
    vec3 c=(texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,1.)).rgb)*.25;
    c=min(c,vec3(30.));
    float l=max(max(c.r,c.g),c.b); float x=max(l-thr,0.); x=x*x/(x+0.6);   // 軟門檻：只有夠亮的才溢
    gl_FragColor=vec4(c*(x/max(l,1e-4)),1.);
  }`);
const downMat = qMat({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 px;varying vec2 vUv;
  void main(){ gl_FragColor=vec4((texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,1.)).rgb)*.25,1.); }`);
const blurMat = qMat({ t: { value: null }, dir: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 dir;varying vec2 vUv;
  void main(){
    vec3 c=texture2D(t,vUv).rgb*.2270270;
    c+=(texture2D(t,vUv+dir*1.3846154).rgb+texture2D(t,vUv-dir*1.3846154).rgb)*.3162162;
    c+=(texture2D(t,vUv+dir*3.2307692).rgb+texture2D(t,vUv-dir*3.2307692).rgb)*.0702703;
    gl_FragColor=vec4(c,1.);
  }`);
const compMat = qMat({ t: { value: rtMain.texture }, b0: { value: bloomA[0].texture }, b1: { value: bloomA[1].texture }, b2: { value: bloomA[2].texture }, b3: { value: bloomA[3].texture }, b4: { value: bloomA[4].texture }, k: { value: POST.k } },
  `uniform sampler2D t,b0,b1,b2,b3,b4;uniform float k;varying vec2 vUv;
  void main(){
    vec3 c=texture2D(t,vUv).rgb;
    vec3 b=texture2D(b0,vUv).rgb*.32+texture2D(b1,vUv).rgb*.26+texture2D(b2,vUv).rgb*.2+texture2D(b3,vUv).rgb*.13+texture2D(b4,vUv).rgb*.09;
    c+=b*k;
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`, true);
function pass(mat, target) { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
const _db = new THREE.Vector2();
function sizePost() {
  renderer.getDrawingBufferSize(_db);
  rtMain.setSize(_db.x, _db.y);
  for (let i = 0; i < BL; i++) { const w = Math.max(1, _db.x >> (i + 1)), h = Math.max(1, _db.y >> (i + 1)); bloomA[i].setSize(w, h); bloomB[i].setSize(w, h); }
}
function draw() {
  renderer.setRenderTarget(rtMain); renderer.render(scene, cam);
  brightMat.uniforms.thr.value = POST.thr; compMat.uniforms.k.value = POST.k;
  brightMat.uniforms.t.value = rtMain.texture; brightMat.uniforms.px.value.set(0.5 / rtMain.width, 0.5 / rtMain.height); pass(brightMat, bloomA[0]);
  for (let i = 0; i < BL; i++) {
    const A = bloomA[i], B = bloomB[i];
    if (i > 0) { downMat.uniforms.t.value = bloomA[i - 1].texture; downMat.uniforms.px.value.set(0.5 / bloomA[i - 1].width, 0.5 / bloomA[i - 1].height); pass(downMat, A); }
    blurMat.uniforms.t.value = A.texture; blurMat.uniforms.dir.value.set(1 / A.width, 0); pass(blurMat, B);
    blurMat.uniforms.t.value = B.texture; blurMat.uniforms.dir.value.set(0, 1 / A.height); pass(blurMat, A);
  }
  pass(compMat, null);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (paused || document.hidden) { last = now; return; }
  if (now - lastDraw < 1000 / 30 - 2) return;
  autoRes(now - lastDraw);
  lastDraw = now;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  step(dt); draw();
}
function jump(state, secs) { applyState(state); for (let i = 0; i < secs * 10; i++) step(0.1); draw(); }
window.__dysonPost = true; sizePost();
window.theme = { POST, compMat, brightMat, PARAMS, STATES, CONFIG, S, U, AR, applyState, requestState, step, draw, jump, renderer, scene, cam, RINGS };
window.wpPause = (on) => { paused = !!on; };
step(0.016);
requestAnimationFrame(loop);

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
  // 雲殼與地球共用（地上的雲影）。cloudT＝NASA GEOS-5 全球雲圖（公有領域）分離出的雲量；eInv＝世界→地球物件空間（算經緯度）
  const CL = { cov: { value: 0.48 }, freq: { value: 0.017 }, cAlt: { value: 7 }, cloudT: { value: tex.cloud }, eInv: { value: new THREE.Matrix3() }, ref: { value: new THREE.Vector2() } };
  const COVER = `
      uniform sampler2D cloudT; uniform mat3 eInv;
      vec2 llUV(vec3 w){ vec3 n=normalize(eInv*(w-vec3(0.,-${R}.,0.))); float lat=asin(clamp(n.y,-1.,1.)), lon=atan(-n.z,n.x);
        return vec2((lon+PI)/(2.*PI), 0.5+lat/PI); }
      // 雲量：衛星雲圖決定哪裡有雲（鋒面、漩渦），程式 fbm 只加一點邊緣變化；低空腳下補滿（月台在雲上）
      float cover(vec3 w, vec3 p){ float t=texture2D(cloudT, llUV(w)).r;
        return 0.22+t*0.8+(fbm(p)-0.5)*0.2+(fbm(p*vec3(5.,5.,2.))-0.5)*0.14; }
      // 低空（雲層附近）：地表經緯度座標（km，相對起點、跟著地球轉、慢慢隨風飄）上的 5 km 級積雲田
      uniform vec2 ref;
      vec2 locXY(vec3 q){ vec3 no=normalize(eInv*q); float la=asin(clamp(no.y,-1.,1.)), lo=atan(-no.z,no.x);
        return vec2((lo-ref.x)*cos(la), la-ref.y)*${R}.+vec2(0.04,0.025)*time; }
      float fbm3(vec3 p){ return vn(p)*0.57+vn(p*2.03)*0.29+vn(p*4.1)*0.14; }
      float lowCov(vec2 x, float t, vec3 w){ return 0.3*(0.22+t*0.8)+0.8*fbm3(vec3(x.x,0.,x.y)*0.2)
        +0.25*exp(-dot(w.xz,w.xz)/16.); }   // 電梯那一柱一定有雲（穿得過去）`;
  const common = { ids: { value: ids ? 1 : 0 }, sunDir: { value: sunDir }, camPos: { value: camPos }, night: U.night, air: U.air, time: U.time };

  // ---------- 地球 ----------
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      ...common,
      dayG: { value: tex.dayG }, dayD: { value: tex.dayD }, nightG: { value: tex.nightG }, nightD: { value: tex.nightD },
      dB: { value: new THREE.Vector4(90 * D2R, 180 * D2R, 5 * D2R, 50 * D2R) }, // 細節圖範圍：經度 0–1、緯度 0–1
      cov: CL.cov, freq: CL.freq, cAlt: CL.cAlt, cloudT: CL.cloudT, eInv: CL.eInv, ref: CL.ref,
    },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}${NOISE}${COVER}
      uniform sampler2D dayG, dayD, nightG, nightD; uniform vec4 dB; uniform float cov, freq, cAlt;
      float cloudN(vec3 w){ return cover(w, w*freq+vec3(time*0.004,time*0.0015,time*0.003)); }   // 雲殼同一套（地上的雲影）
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
        // 參考破壞星球（Solar Smash）的地球：深寶藍海＋大片太陽反光、陸地飽和、表面清透、雲在地上投影
        col=mix(col, vec3(0.015,0.08,0.26), water*0.6);
        col=mix(vec3(dot(col,vec3(.3,.59,.11))), col, 1.55);
        float term=smoothstep(-0.05,0.25,dot(N,sunDir));                      // 晨昏線：窄、帶一點暖
        vec3 c=col*(0.04+1.7*dif)+col*vec3(1.,.55,.3)*0.25*term*(1.-term)*4.*(1.-water);
        float cs=smoothstep(1.-cov, 1.-cov+0.12, cloudN(vW+sunDir*cAlt/max(dot(N,sunDir),0.25)));
        c*=1.-0.55*cs*(1.-air*0.6);                                            // 雲影
        vec3 Nw=N;
        if(air>0.05 && water>0.1){ vec3 q=vO*6.; float w0=vn(q), wx=vn(q+vec3(.15,0.,0.)), wz=vn(q+vec3(0.,0.,.15));
          Nw=normalize(N+vec3(wx-w0,0.,wz-w0)*1.2*air); }                        // 低空看得到浪（約 150 m 級）
        vec3 Hh=normalize(sunDir+V); float nh=max(dot(Nw,Hh),0.);
        float spec=(pow(nh,300.)*3.+pow(nh,60.)*0.9+pow(nh,10.)*0.12)*water*dif*(1.-0.8*cs);
        c+=vec3(1.0,0.9,0.75)*spec;
        float graze=1.-max(dot(N,V),0.);
        float haze=pow(graze,3.2)*0.75+0.02+air*(0.12+0.5*pow(graze,1.3));
        c=mix(c, HAZE*(0.25+0.9*dif), clamp(haze,0.,1.));
        c+=vec3(0.35,0.7,1.0)*pow(graze,9.)*(0.9-air*0.6)*(0.3+0.7*dif);
        // 夜：日面壓暗、城市燈（暖黃）浮出來；大氣邊緣留一點藍
        // 只留亮的核心（城市），中間調壓下去才不會糊成一整片；飽和橘、不過曝（過曝經色調映射會變米白）
        float L=clamp((dot(lit,vec3(.33))-0.06)*1.3,0.,1.);
        // 貼圖亮區是一整片（3 km／像素）：用 1–3 km 的細雜訊拆成一點點燈群；離太遠（一像素好幾公里）就淡回平均，免得閃
        float gr=vn(vO*0.35)*0.6+vn(vO*1.1)*0.4, fwo=length(fwidth(vO));
        float spk=mix(0.45, smoothstep(0.45,0.8,gr), 1.-smoothstep(1.5,5.,fwo));
        vec3 nc=col*0.02+vec3(1.0,0.46,0.13)*(pow(L,3.)*0.18+pow(L,2.2)*spk*0.75)+HAZE*pow(graze,3.)*0.12;
        if(night>0.01) nc*=1.-0.8*smoothstep(1.-cov, 1.-cov+0.15, cloudN(vW));   // 雲底下的城市燈被遮住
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
        float t=clamp(e/mix(0.18,1.1,air),0.,1.);
        vec3 hor=mix(vec3(0.005,0.02,0.08), vec3(0.55,0.74,0.98), air);
        vec3 zen=mix(vec3(0.0,0.0,0.004), vec3(0.10,0.34,0.85), air);
        vec3 c=mix(hor, zen, pow(t,0.5));
        // 大氣邊緣：一條亮線＋往上散開的藍；太陽那側帶金（晨昏線）
        vec2 dh=normalize(d.xz+1e-5), sh2=normalize(sunDir.xz+1e-5);
        float side=pow(max(dot(dh,sh2),0.),2.);
        // x04：地平線上一條粗的亮青藍光帶（白芯），金色只在太陽那側淡淡帶一點
        vec3 gc=mix(vec3(0.30,0.66,1.0), vec3(1.0,0.62,0.30), gold*side*0.35);
        float ee=max(e,0.);
        float glow=(exp(-ee*18.)*0.9+exp(-ee*60.)*1.3)*(1.-air*0.6);
        c+=gc*glow+vec3(0.75,0.9,1.0)*exp(-ee*220.)*1.4*(1.-air*0.7);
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

  // ---------- 雲殼（低空雲海，從高處看是一層貼地的積雲田） ----------
  // 覆蓋率：大尺度 fbm（哪裡有雲）；形狀與立體：多層 Worley 圓丘（積雲一球一球）當高度場，
  // 用數值梯度算法線、跟低角度太陽打光（亮頂、藍灰底、逆光金邊）。小層依像素大小淡出（不閃、省效能）。
  const cloudMat = new THREE.ShaderMaterial({
    transparent: !ids, depthWrite: false, side: THREE.DoubleSide,   // 雲層底下也看得到（從下面看）
    uniforms: { ...common, cov: CL.cov, freq: CL.freq, gold: U.gold, cloudT: CL.cloudT, eInv: CL.eInv, cAlt: CL.cAlt, ref: CL.ref },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}${NOISE}${COVER}
      uniform float cov, freq, gold, cAlt;
      vec2 hh2(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
      float wor(vec2 x){ vec2 i=floor(x), f=fract(x); float acc=0.;   // 平滑 F1：圓丘之間是圓滑的谷，不出折線
        for(int y=-1;y<=1;y++) for(int k=-1;k<=1;k++){ vec2 g=vec2(k,y);
          vec2 r=g+hh2(i+g)*0.8+0.1-f; acc+=exp(-7.*dot(r,r)*(1.5+1.5*hh2(i+g+17.3).x)); }   // 每顆大小不同
        return -log(max(acc,1e-6))/7.; }
      // 高度（km）：每層一顆顆半球，cell 越小越淡出
      float puffs(vec2 x, float fw){ float h=0., s=1./12., a=0.55;
        for(int i=0;i<5;i++){ float fade=1.-smoothstep(.18,.45,fw*s); if(fade<=0.) break;
          float b=max(0.,1.-wor(x*s+float(i)*7.31)); h+=a*fade*sqrt(b)*smoothstep(0.,0.25,b)/s; s*=2.7; a*=0.7; }  // 圓頂、邊緣斜率有限（不出折線）
        return h; }
      void main(){
#include <logdepthbuf_fragment>
        vec3 p=vW*freq+vec3(time*0.004,time*0.0015,time*0.003);
        float n=cover(vW,p);
        // 地表經緯度座標（km，東、北）：雲的圓丘跟著地球轉
        vec3 no=normalize(eInv*(vW+vec3(0.,${R}.,0.))); float la=asin(clamp(no.y,-1.,1.)), lo=atan(-no.z,no.x);
        vec2 x=locXY(vW+vec3(0.,${R}.,0.));   // 相對起點經緯度（數值小、不失精度）
        float fw=max(length(fwidth(x)),1e-3);
        vec3 eo=vec3(-sin(lo),0.,-cos(lo)), nO=vec3(-sin(la)*cos(lo), cos(la), sin(la)*sin(lo));
        float H=puffs(x,fw);
        float Hn=H/7.;                                          // 約 0–1
        float thr=1.0-cov;
        // 雲層底下：衛星雲圖太粗（10 km／像素），改用 5 km 級的積雲田＋強圓丘邊，留藍天縫
        float camAlt=length(camPos+vec3(0.,${R}.,0.))-${R}.;
        bool under=camAlt<cAlt;
        float lowM=under?1.:1.-smoothstep(cAlt+2.,cAlt+30.,camAlt);   // 雲層附近（上下）都用積雲田；越高越換成衛星雲圖
        n=mix(n, lowCov(x, texture2D(cloudT, llUV(vW)).r, vW), lowM); thr=mix(thr, 0.66, lowM);
        float D=n+mix(0.08,0.2,lowM)*(Hn-0.35)*mix(smoothstep(thr, thr+0.3, n),1.,lowM);   // 只有厚雲的邊緣跟著圓丘走；薄雲邊緣是平滑的
        float a=smoothstep(thr-0.06, thr+0.22, D);   // 軟：衛星雲圖的薄雲半透明、看得到鋒面紋理
        if(ids>0.5){ if(a<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
        // 體積雲接手的範圍（鏡頭 110 km 內）這層平的就讓開
        float volOn=1.-smoothstep(cAlt+12.,cAlt+25.,camAlt);
        a*=mix(1., smoothstep(70.,110.,length(vW-camPos)), volOn);
        if(a<0.003) discard;
        vec3 N=normalize(vW+vec3(0.,${R}.,0.)); vec3 V=normalize(camPos-vW);
        float dif=max(dot(N,sunDir),0.);
        // 圓丘法線（切平面近似成世界 xz）
        float e=max(fw*1.2,0.04);
        float gx=(puffs(x+vec2(e,0.),fw)-H)/e, gz=(puffs(x+vec2(0.,e),fw)-H)/e;
        float edge=smoothstep(thr, thr+0.3, D);                // 雲塊內部厚、邊緣薄
        vec3 gw=(gx*eo+gz*nO)*eInv;                            // 物件→世界（轉置）
        vec3 nn=normalize(N*1.0-gw*(0.1+1.4*edge*edge));   // 薄雲平、厚雲才鼓
        float ld=dot(nn,sunDir);
        float lit=smoothstep(-0.2,0.6,ld);
        // 大尺度假立體：往太陽方向偏一點再取一次覆蓋率
        vec3 st=normalize(sunDir-N*dot(sunDir,N));
        float ns=cover(vW+st*mix(14.,3.,air), p+st*freq*mix(14.,3.,air));   // 雲系的大尺度明暗（往太陽偏一點再取一次）
        float macro=clamp(0.5+(n-ns)*6.,0.,1.);
        float ao=mix(0.5,1.,smoothstep(0.05,0.6,Hn))*mix(0.78,1.,edge);
        vec3 shadowC=vec3(0.30,0.40,0.66), litC=vec3(1.0,0.97,0.92);
        vec3 c=mix(shadowC, litC, lit*(0.65+0.35*macro))*ao;
        c+=vec3(1.0,0.72,0.42)*pow(clamp(ld,0.,1.),5.)*(0.22+0.35*gold);   // 太陽那面的暖光
        c=mix(c, litC*0.92, (1.-edge)*0.6);                    // 薄雲：平的、偏白、透光
        c*=0.16+1.25*dif+air*0.35;
        float graze=1.-max(dot(N,V),0.);
        c=mix(c, HAZE*(0.3+0.9*dif), pow(graze,2.5)*0.7+air*0.12*pow(graze,1.5));
        // 從雲層底下看：雲底灰藍、厚的地方暗、薄邊被陽光透亮；越遠越融進地平線的天色
        if(under){
          float dv=abs(dot(N,V));
          c=mix(vec3(0.66,0.71,0.80), vec3(1.0,0.99,0.97), (1.-edge)*0.8+0.15*macro)*mix(1.,0.82,Hn*edge)*(0.6+0.6*dif);
          c=mix(c, vec3(0.66,0.78,0.95)*(0.5+0.6*dif), pow(1.-dv,6.)*0.85);
        }
        c*=mix(vec3(1.), vec3(.07,.09,.15), night);
        gl_FragColor=vec4(c, a*0.97);
${FS_OUT}
      }`,
  });
  const cloudShell = new THREE.Mesh(new THREE.SphereGeometry(R + 8, 384, 192), cloudMat);
  cloudShell.position.copy(earth.position);

  // ---------- 體積雲層（雲層附近才開）：雲層 cAlt 往上 TH km 的一片厚雲，光線行進 ----------
  // 雲量跟雲殼同一套（lowCov），所以 110 km 外接回平的雲殼看不出接縫；雲底平、雲頂一團團鼓起、邊緣被雜訊吃掉。
  const slabMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide,
    uniforms: { ...common, cAlt: CL.cAlt, cloudT: CL.cloudT, eInv: CL.eInv, ref: CL.ref, on: { value: 0 } },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${ATMO}${NOISE}${COVER}
      uniform float cAlt, on;
      const float TH=1.8, MAXD=110.;
      float hash1(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float dens(vec3 w){
        vec3 q=w+vec3(0.,${R}.,0.); float h=length(q)-${R}.-cAlt;
        if(h<0.||h>TH) return 0.;
        float n=lowCov(locXY(q), texture2D(cloudT, llUV(w)).r, w);
        float T=clamp((n-0.66)/0.16,0.,1.); if(T<=0.) return 0.;
        float e=vn(w*1.6)*0.65+vn(w*4.3)*0.35;               // 雲邊的蓬鬆（約 0.6 km 級）
        return clamp((T*TH-h)/(0.3*TH)+(e-0.5)*1.1,0.,1.)*smoothstep(0.,0.1,h);
      }
      vec2 sph(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(-1.); h=sqrt(h); return vec2(-b-h,-b+h); }
      void main(){
#include <logdepthbuf_fragment>
        if(ids>0.5 || on<0.002) discard;
        vec3 d=normalize(vW-camPos), o=camPos+vec3(0.,${R}.,0.);
        float rc=length(o), rb=${R}.+cAlt, rt=rb+TH;
        vec2 ib=sph(o,d,rb), it=sph(o,d,rt);
        float t0, t1;
        if(rc<rb){ t0=ib.y; t1=it.y; }                                       // 雲層底下往上看
        else if(rc<rt){ t0=0.; t1=(ib.x>0.)?ib.x:it.y; }                      // 在雲裡
        else { if(it.x<0.) discard; t0=it.x; t1=(ib.x>0.)?ib.x:it.y; }        // 雲層上往下看
        t1=min(t1,MAXD); if(t0<0.||t1<=t0) discard;
        const int ST=32; float dt=(t1-t0)/float(ST);
        float t=t0+dt*hash1(gl_FragCoord.xy+fract(time)*13.);
        float T=1.; vec3 C=vec3(0.);
        float dif=max(dot(normalize(o),sunDir),0.);
        for(int i=0;i<ST;i++){
          if(t>t1) break;
          vec3 w=camPos+d*t; float de=dens(w);
          if(de>0.01){
            float ls=dens(w+sunDir*0.45);
            float hh=clamp((length(w+vec3(0.,${R}.,0.))-rb)/TH,0.,1.);
            float light=exp(-ls*2.6)*mix(0.55,1.,hh);
            vec3 col=mix(vec3(0.50,0.57,0.70), vec3(1.0,0.98,0.95), light)*(0.55+0.65*dif)+vec3(1.,.8,.55)*pow(light,4.)*0.15;
            col=mix(col, vec3(0.66,0.78,0.95)*(0.5+0.6*dif), 1.-exp(-t/70.));   // 遠處融進天色
            float a=1.-exp(-de*dt*3.2);
            C+=T*a*col; T*=1.-a; if(T<0.02) break;
          }
          t+=dt;
        }
        float A=(1.-T)*on*(1.-smoothstep(70.,MAXD,t0));
        if(A<0.004) discard;
        vec3 cc=C/max(1.-T,1e-3); cc*=mix(vec3(1.), vec3(.07,.09,.15), night);
        gl_FragColor=vec4(cc,A);
${FS_OUT}
      }`,
  });
  const slab = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), slabMat);
  slab.frustumCulled = false; slab.renderOrder = 8; slab.visible = !ids;

  // ---------- 積雲堆（體積光線行進；單位球物件空間） ----------
  // 積雲（體積光線行進）：做成工廠，雲層附近的一朵朵積雲都用它（共用 night/air/time，各自的相機座標與種子）
  const cumulusMat = (seed, st = 64, ls = 4) => new THREE.ShaderMaterial({
    transparent: !ids, depthWrite: false, depthTest: false, side: THREE.BackSide,
    defines: { ST: st, LS: ls },
    uniforms: { ...common, camObj: { value: new THREE.Vector3() }, sunObj: { value: new THREE.Vector3(1, 0, 0) }, seed: { value: seed }, fade: { value: 1 } },
    vertexShader: VS,
    fragmentShader: `${FS_HEAD}${NOISE}
      uniform vec3 camObj, sunObj; uniform float seed, fade;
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
        float dt=(t1-t0)/float(ST);
        float T=1.; vec3 C=vec3(0.);
        float t=t0+0.5*dt;
        for(int i=0;i<ST;i++){
          if(t>t1) break;
          vec3 p=ro+rd*t;
          float d=dens(p); if(d<0.01){ t+=dt*2.5; continue; }   // 空的地方大步跳過
          t+=dt;
          float l=0.; for(int j=1;j<=LS;j++) l+=dens(p+sunObj*(0.64/float(LS))*float(j));
          float light=exp(-l*2.2);
          vec3 col=mix(vec3(0.34,0.42,0.60)+air*vec3(.12,.14,.16), vec3(1.0,0.96,0.90), light)+vec3(1.,.8,.55)*pow(light,4.)*0.25;
          float a=1.-exp(-d*dt*16.);
          C+=T*a*col; T*=1.-a; if(T<0.02) break;
        }
        float A0=1.-T, A=A0*fade;
        if(ids>0.5){ if(A<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
        if(A<0.004) discard;
        vec3 cc=C/max(A0,1e-3); cc=mix(cc, vec3(.07,.09,.16)*dot(cc,vec3(.33)), night*0.95);   // 夜：跟雲殼同一個暗度
        gl_FragColor=vec4(cc, A);
${FS_OUT}
      }`,
  });
  const bankMat = cumulusMat(3.7);
  const bank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 4.4), bankMat);
  bank.visible = false;   // 用戶：移除左側大積雲（2026-11-29）
  const cuBox = new THREE.BoxGeometry(4.4, 4.4, 4.4);
  const makeCumulus = (seed) => { const m = new THREE.Mesh(cuBox, cumulusMat(seed, 40, 3)); m.frustumCulled = false; m.renderOrder = 10; return m; };
  bank.frustumCulled = false; bank.renderOrder = 10; // 盒子下半截埋進地表，不做深度測試、最後畫

  // ---------- 月球（目標）：程式月面（月海＋隕石坑），太陽打光；出了大氣才浮現 ----------
  const moonMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { sunDir: { value: sunDir }, show: { value: 0 }, night: U.night },
    vertexShader: VS,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
      varying vec3 vW; varying vec3 vO; uniform vec3 sunDir; uniform float show, night;
      ${NOISE}
      vec3 h33(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
      // 隕石坑：3D 細胞，坑底暗、坑緣亮
      float crater(vec3 p){ vec3 i=floor(p), f=fract(p); float r=0.;
        for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z); vec3 h=h33(i+g);
          float rad=0.18+0.25*h.x; float d=length(g+h-f)/rad; if(d<1.3) r+=(d<1.? -0.35*(1.-d*d):0.25*(1.-abs(d-1.15)/0.15))*step(0.45,h.y); }
        return r; }
      void main(){
#include <logdepthbuf_fragment>
        if(show<0.002) discard;
        vec3 n=normalize(vO);
        float maria=smoothstep(0.52,0.62,fbm(n*2.3+7.));
        float alb=mix(0.62,0.34,maria)*(0.9+0.2*fbm(n*9.));
        alb*=1.+crater(n*5.)*0.6+crater(n*13.)*0.35;
        vec3 N=n;   // 月球沒有旋轉：物件法線＝世界法線
        float dif=max(dot(N,sunDir),0.);
        vec3 c=vec3(1.0,0.97,0.92)*alb*(0.02+1.5*pow(dif,0.8));
        c+=vec3(0.04,0.05,0.07)*(1.-dif)*0.4;                     // 地球照：暗面一點點灰藍
        gl_FragColor=vec4(c,show);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }`,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), moonMat);
  moon.renderOrder = -5; moon.frustumCulled = false; moon.visible = !ids;

  return { earth, earthMat, sky, skyMat, cloudShell, cloudMat, bank, bankMat, CL, makeCumulus, moon, moonMat, slab, slabMat };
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

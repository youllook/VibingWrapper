// 路線與地形的公式：JS 與 GLSL 同一組常數（這支不載 three，node check.mjs 可以直接 import）。
// 座標：滑板手固定在原點；路的平均走向是 −Z、海在 +X、山在 −X。station s = 里程 − z；路中線 x = roadC(s)。
// 所有跟 s 有關的項都是 P＝960 的整數倍頻，GPU 只拿「里程 mod P」，跑一整天也不掉精度。
export const P = 960, SEA = 40;                  // 海面在滑板手腳下 40 公尺
export const GRADE = 0.14, LD = 200;             // 下坡：腳下坡度 14%，往前以 200 公尺的尺度趨平（跑步機式的下坡，永遠在坡上）
export const RW = 3.3, WALL = 4.6, RAIL = 3.95;  // 路半寬、山側擋土牆、海側護欄（都是到路中線的垂直距離）
export const K = 2 * Math.PI / P;
const CA = [34, 8, 4], CN = [3, 5, 8], CP = [0, 1.3, 2.6];     // 路中線：三個諧波（最大偏航約 49°）
const EA = [0.9, 0.35], EN = [4, 9], EP = [0.5, 2.1];          // 路面起伏
const sum = (A, N, Ph, f) => s => { let v = 0; for (let i = 0; i < A.length; i++) v += f(A[i], K * N[i], K * N[i] * s + Ph[i]); return v; };
export const roadC = sum(CA, CN, CP, (a, k, p) => a * Math.sin(p));
export const roadC1 = sum(CA, CN, CP, (a, k, p) => a * k * Math.cos(p));
export const roadC2 = sum(CA, CN, CP, (a, k, p) => -a * k * k * Math.sin(p));
export const roadE = sum(EA, EN, EP, (a, k, p) => a * Math.sin(p));
export const roadE1 = sum(EA, EN, EP, (a, k, p) => a * k * Math.cos(p));
export const tiltF = z => (z < 0 ? -GRADE * LD * (1 - Math.exp(z / LD)) : GRADE * z);
// 滑板手座標 z 處的路面高度（d＝里程）
export const roadY = (z, d) => roadE(d - z) - roadE(d) + tiltF(z);

export const f = v => (Number.isInteger(v) ? v + '.' : String(v));
const glsum = (A, N, Ph, fn) => A.map((a, i) => fn(f(a), `KP*${f(N[i])}`, `KP*${f(N[i])}*s+${f(Ph[i])}`)).join(' + ');
export const TERRAIN_GLSL = /* glsl */`
uniform float uD, uXA, uEd;      // 里程 mod P、滑板手的絕對橫向位置、roadE(里程)
const float KP = ${K}, SEA = ${f(SEA)}, RW = ${f(RW)}, WALL = ${f(WALL)}, RAIL = ${f(RAIL)};
float roadC(float s){ return ${glsum(CA, CN, CP, (a, k, p) => `${a}*sin(${p})`)}; }
float roadC1(float s){ return ${glsum(CA, CN, CP, (a, k, p) => `${a}*${k}*cos(${p})`)}; }
float roadE(float s){ return ${glsum(EA, EN, EP, (a, k, p) => `${a}*sin(${p})`)}; }
float roadK(float s){ float c = roadC1(s); return inversesqrt(1. + c*c); }      // cos(偏航)
float tiltF(float z){ return z < 0. ? ${f(-GRADE * LD)}*(1. - exp(z/${f(LD)})) : ${f(GRADE)}*z; }
float roadY(float z){ return roadE(uD - z) - uEd + tiltF(z); }
float wallH(float s){ return 1.5 + 1.9*texture2D(uNoise, vec2(0.37, s/240.)).r; }
// a＝到路中線的垂直距離（＋海側、−山側）。山側：擋土牆→陡坡→山；海側：路肩→崖→海床
float landY(float a, float z){
  float s = uD - z, ry = roadY(z), y;
  if (a < 0.) {
    float b = -a, t = max(b - (WALL + 0.12), 0.);
    float n1 = texture2D(uNoise, vec2(b/320., s/320.)).r, n2 = texture2D(uNoise, vec2(b/60., s/60.) + .4).g;
    float rise = t*0.9/(1. + t/45.) + t*0.26;
    y = ry + wallH(s)*smoothstep(WALL, WALL + 0.06, b) + rise*(0.55 + 0.9*n1) + (n2 - .5)*min(t, 14.)*0.9;
  } else {
    float t = max(a - 4.7, 0.);
    float w = 13. + 30.*texture2D(uNoise, vec2(0.61, s/480.)).g;
    float m = smoothstep(0., 1., t/w);
    float n = texture2D(uNoise, vec2(a/40., s/40.)).a;
    y = mix(ry, -SEA - 9., m) + (n - .5)*18.*m*(1. - m);
    float q = 2.6, yq = y/q + n*1.5, st = (floor(yq) + smoothstep(0.30, 0.52, fract(yq)) - n*1.5)*q;   // 岩層的階：平台＋陡面
    y = mix(y, st, smoothstep(0.03, 0.2, m)*0.85);
  }
  float cape = smoothstep(-900., -1380., z);                                     // 最遠端：整片陸地沉進海裡，變成前方的岬角
  return mix(y, -SEA - 14., cape*cape*(3. - 2.*cape));
}
// 木漏れ日＝一棵樹（一群樹）一張手繪的樹影「印章」：
//  路沿 s 每 8 公尺一格（一圈 120 格），格子資料在 uTreeGate（r＝這格有沒有樹影，gba＝亂數：選哪張、轉幾度、多大、偏多少）。
//  片段著色器（KOMO_GLSL 的 komorebiF）查自己那格與前後兩格，把手繪的樹影圖（textures/komorebi.webp，2×2 四張）貼上去：
//  影子的輪廓、裡面一叢一叢的碎光都是畫出來的，不是程式撒的點。沒有印章的地方就是整片太陽。
//  下面這個是頂點著色器也能用的簡化版（草用）：只有印章的大概範圍，沒有碎光。
vec4 komoSlot(float k){ return texture2D(uTreeGate, vec2((mod(k, 120.) + .5)/120., .5)); }
vec3 komoGeom(float k, vec4 t){ return vec3(-1.9 + 1.7*fract(t.g*7.3), (k + 0.5 + (fract(t.b*5.1) - .5)*0.5)*8., 10. + 4.*t.a); }   // 印章中心 (a, s) 與邊長
float komorebi(float a, float s, float h){
  vec2 L = uSun.xz/max(uSun.y, 0.3)*h, p = vec2(a + L.x, s - L.y); float k0 = floor(p.y/8.), sh = 0.;
  for (int i = -1; i <= 1; i++) { float k = k0 + float(i); vec4 t = komoSlot(k); vec3 g = komoGeom(k, t); sh = max(sh, step(.5, t.r)*smoothstep(0.46, 0.22, length((p - g.xy)/g.z))); }
  return 1. - sh*0.6*uKomo;
}
// (a, z) → 場景座標。橫斷面沿 X 軸切（不沿路的法線），路彎得再急也不會摺到自己；近路處把橫向除以 cos 維持真實寬度
vec3 mapPos(float a, float z){
  float s = uD - z, k = roadK(s);
  float sc = a > 0. ? 1./k : mix(1./k, 1., smoothstep(8., 40., -a));
  return vec3(a*sc + roadC(s) - uXA, landY(a, z), z);
}
`;


// 手繪樹影印章（片段著色器專用，放在 TERRAIN_GLSL 之後）。gWarm＝這個點是不是樹影裡照到太陽的碎光（暖色只給它）
export const KOMO_GLSL = /* glsl */`
float gWarm = 0.;
float komorebiF(float a, float s, float h){
  vec2 L = uSun.xz/max(uSun.y, 0.3)*h, p = vec2(a + L.x, s - L.y) + step(0.02, h)*vec2(0., 2.6);   // 牆面沿路錯開一點，不跟牆腳的路面對齊
  float k0 = floor(p.y/8.), light = 1., ins = 0.;
  vec2 gx = dFdx(p), gy = dFdy(p);                                                 // 貼圖的微分自己給：格子交界處迴圈的對應會換，自動的 mip 會在那裡畫出一條線
  for (int i = -1; i <= 1; i++) {
    float k = k0 + float(i); vec4 t = komoSlot(k); vec3 g = komoGeom(k, t);
    float an = t.b*6.283, cs = cos(an), sn = sin(an);
    // 整張印章跟著樹慢慢晃；裡面的碎光再各自抖一點（風）
    vec2 c = g.xy + vec2(sin(uTime*0.5 + k*1.7), cos(uTime*0.43 + k*2.3))*0.06*(0.3 + uWind);
    vec2 d = (p - c)/g.z; d = vec2(cs*d.x + sn*d.y, -sn*d.x + cs*d.y); if (t.a > .5) d.x = -d.x;
    d += vec2(sin(uTime*1.9 + d.y*40. + k), cos(uTime*1.6 + d.x*37. + k*3.))*0.0016*(0.4 + uWind);
    float r = max(abs(d.x), abs(d.y)), in1 = step(.5, t.r)*smoothstep(0.5, 0.47, r), id = floor(t.g*3.999);
    vec2 uv = (clamp(d + 0.5, 0.004, 0.996) + vec2(mod(id, 2.), floor(id*0.5)))*0.5;
    vec2 ux = vec2(cs*gx.x + sn*gx.y, -sn*gx.x + cs*gx.y)*(0.5/g.z), uy = vec2(cs*gy.x + sn*gy.y, -sn*gy.x + cs*gy.y)*(0.5/g.z);
    float v = textureGrad(uStamp, uv, ux, uy).r;
    light = min(light, mix(1., v, in1)); ins = max(ins, in1*smoothstep(0.42, 0.30, length(d)));
  }
  float kk = uKomo*(1. - smoothstep(4.5, 6.8, a));
  gWarm = ins*smoothstep(0.45, 0.85, light)*kk;
  return 1. - (1. - light)*0.9*kk + gWarm*0.35;
}
`;

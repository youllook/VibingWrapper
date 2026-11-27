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
// 木漏れ日：回傳 1＝全亮、越小越在葉影裡。h＝離路面的高度（牆面用）。JS 版在 scene.js（打在滑板手身上）
float komoGate(float a, float s){ return smoothstep(0.2, 0.55, texture2D(uTreeGate, vec2(s/960., 0.5)).r)*(1. - smoothstep(0.3, 5.5, a))*uKomo; }   // uTreeGate＝沿路哪裡真的有樹（牆頂那排）
float komorebi(float a, float s, float h){
  vec2 L = uSun.xz/max(uSun.y, 0.3)*(6. - h);
  vec2 p = vec2(a - L.x, s + L.y), w = vec2(sin(uTime*0.9 + s*KP*32.), cos(uTime*0.7 + a*0.3))*0.012*(0.4 + uWind);
  float m = texture2D(uLeaf, p/4. + w).r, open = smoothstep(0.60, 0.74, texture2D(uNoise, p/32.).r);   // 影子裡的小光斑＋偶爾一塊整片照到
  return 1. - smoothstep(0.3, 0.7, m)*(1. - open)*0.86*komoGate(a, s);
}
// (a, z) → 場景座標。橫斷面沿 X 軸切（不沿路的法線），路彎得再急也不會摺到自己；近路處把橫向除以 cos 維持真實寬度
vec3 mapPos(float a, float z){
  float s = uD - z, k = roadK(s);
  float sc = a > 0. ? 1./k : mix(1./k, 1., smoothstep(8., 40., -a));
  return vec3(a*sc + roadC(s) - uXA, landY(a, z), z);
}
`;


// 水彩後製：場景先畫進 wc.target（線性 HDR），再 wc.render() 輸出到螢幕。
// 效果：筆觸暈開（UV 微擾）→ 顏料邊緣加深（亮度梯度）→ 冷壓紙紋＋顏料沉積 → 亮部透出紙白 → sRGB
import * as THREE from 'three';

export const WC_DEFAULTS = {
  wobble: 1.6,     // 筆觸暈開（像素）
  edge: 0.55,      // 顏料邊緣加深
  paper: 0.10,     // 紙紋強度
  granul: 0.10,    // 顏料沉積（中間調的顆粒）
  paperWhite: [0.985, 0.965, 0.925],   // 紙色
  bleach: 0.25,    // 亮部往紙白靠
  exposure: 1.0,
};

export function createWatercolor(renderer, P = {}) {
  const prm = { ...WC_DEFAULTS, ...P };
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      t: { value: target.texture }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 },
      wobble: { value: prm.wobble }, edge: { value: prm.edge }, paper: { value: prm.paper }, granul: { value: prm.granul },
      paperWhite: { value: new THREE.Vector3(...prm.paperWhite) }, bleach: { value: prm.bleach }, exposure: { value: prm.exposure },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
      uniform sampler2D t; uniform vec2 res; uniform float time, wobble, edge, paper, granul, bleach, exposure; uniform vec3 paperWhite;
      varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
      vec3 toSRGB(vec3 c){ c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      vec3 tap(vec2 uv){ return toSRGB(texture2D(t, uv).rgb * exposure); }
      void main(){
        vec2 px = 1. / res, fc = vUv * res;
        // 筆觸暈開：低頻雜訊推 UV（不隨時間變，畫面才不會抖）
        vec2 w = vec2(fbm(fc / 38.), fbm(fc / 38. + 9.3)) - .5;
        vec2 uv = vUv + w * wobble * 2. * px;
        vec3 c = tap(uv);
        // 顏料邊緣：亮度梯度大的地方顏料堆積、變深
        float gx = lum(tap(uv + vec2(px.x * 1.5, 0.))) - lum(tap(uv - vec2(px.x * 1.5, 0.)));
        float gy = lum(tap(uv + vec2(0., px.y * 1.5))) - lum(tap(uv - vec2(0., px.y * 1.5)));
        float g = clamp(length(vec2(gx, gy)) * 3., 0., 1.);
        c *= 1. - edge * g * .35;
        // 冷壓紙紋：高頻紙纖維＋中頻起伏；顏料在中間調沉積成顆粒
        float fib = fbm(fc / 2.2) * .6 + fbm(fc / 9.) * .4;
        float L = lum(c);
        c *= 1. - paper * (fib - .5) * 1.4;
        c *= 1. - granul * smoothstep(.15, .6, L) * (1. - smoothstep(.6, .95, L)) * (n(fc / 1.6) - .5) * 1.6;
        // 大片暈染不均（水漬）
        c *= 1. - .05 * (fbm(fc / 220. + 3.) - .5);
        // 亮部透出紙白
        c = mix(c, paperWhite, bleach * smoothstep(.72, 1., L));
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    target, prm, uniforms: mat.uniforms,
    setSize(w, h) { target.setSize(w, h); mat.uniforms.res.value.set(w, h); },
    render(time = 0) {
      mat.uniforms.time.value = time;
      renderer.setRenderTarget(null); renderer.render(sc, ortho);
    },
  };
}

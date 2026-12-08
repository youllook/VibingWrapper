/*!
00GameDevs exported assets — original code only
This license applies only to original code delivered by the VFX, Shader and Object copy/download functions. Website UI code, branding, avatars and promotional images are not licensed by this notice. Third-party code retains its own copyright and license.

The MIT License

Copyright (c) 2026 00GameDevs (@00vchannel)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

Third-party dependency: Three.js (including its addons).
Keep the notices supplied with each dependency when distributing your game.
The notice below does not replace any additional notices in imported modules.

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
// 00GameDevs — Watercolor Tree 1 / 水彩樹 1; three@0.187.0.
// const tree = createGameObject(); scene.add(tree.group);
// In your render loop: tree.update(deltaSeconds). Or use tree.setTime(seconds).
// The 10-second animation uses procedural Canvas 2D textures. No scene lights required.
// Units: meters; Y up; origin at the trunk base. Call tree.dispose() when finished.
import * as THREE from "three";
var __vfxModule = (function(exports, three) {

Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") {
			for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) {
					__defProp(to, key, {
						get: ((k) => from[k]).bind(null, key),
						enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
					});
				}
			}
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));

//#endregion
let three$1 = __toESM(three, 1);
three = __toESM(three);

//#region src/objects/watercolor-tree-core.js
	function createWatercolorTreeVFX(THREE, userConfig) {
		const cfg = Object.assign({}, {
			leafLightColor: "#84c960",
			leafMidColor: "#4e9657",
			leafShadowColor: "#264a44",
			barkColor: "#4a5545",
			barkWhiteColor: "#e6ebe3",
			glowColor: "#c8f285",
			windStrength: 1,
			leafDensity: 1,
			swayLag: 1,
			grainStrength: .8,
			glowIntensity: .52,
			ribbonOpacity: 1,
			bgLightness: 0,
			cycleDuration: 10
		}, userConfig || {});
		const root = new THREE.Group();
		root.name = "WatercolorTreeVFX";
		function mulberry32(seed) {
			let a = seed >>> 0;
			return function() {
				a |= 0;
				a = a + 1831565813 | 0;
				let t = Math.imul(a ^ a >>> 15, 1 | a);
				t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
				return ((t ^ t >>> 14) >>> 0) / 4294967296;
			};
		}
		const rand = mulberry32(20261201);
		const disposableGeos = [];
		const disposableMats = [];
		const disposableTexs = [];
		function makeGeometryOnlyTexture() {
			const texture = new THREE.Texture();
			disposableTexs.push(texture);
			return texture;
		}
		const sharedUniforms = {
			uTime: { value: 0 },
			uCycle: { value: cfg.cycleDuration },
			uGust: { value: 0 },
			uBend: { value: 0 },
			uCanopyBend: { value: 0 },
			uFlutter: { value: 0 },
			uWindStrength: { value: cfg.windStrength },
			uGrain: { value: cfg.grainStrength },
			uGlowIntensity: { value: cfg.glowIntensity },
			uRibbonOpacity: { value: cfg.ribbonOpacity },
			uBgLightness: { value: cfg.bgLightness },
			uLightDir: { value: new THREE.Vector3(.64, .7, .34).normalize() },
			uLeafLight: { value: new THREE.Color(cfg.leafLightColor) },
			uLeafMid: { value: new THREE.Color(cfg.leafMidColor) },
			uLeafShadow: { value: new THREE.Color(cfg.leafShadowColor) },
			uBarkColor: { value: new THREE.Color(cfg.barkColor) },
			uBarkWhite: { value: new THREE.Color(cfg.barkWhiteColor) },
			uGlowColor: { value: new THREE.Color(cfg.glowColor) }
		};
		function makeLeafClusterTexture() {
			if (typeof document === "undefined") return makeGeometryOnlyTexture();
			const size = 384;
			const canvas = document.createElement("canvas");
			canvas.width = size;
			canvas.height = size;
			const ctx = canvas.getContext("2d");
			ctx.clearRect(0, 0, size, size);
			const r2 = mulberry32(9088);
			const cx = size * .5;
			const cy = size * .5;
			const s = size / 512;
			function drawPointedLeaf(x, y, len, wid, rot, lum, alpha) {
				ctx.save();
				ctx.translate(x, y);
				ctx.rotate(rot);
				ctx.beginPath();
				ctx.moveTo(-len * .46, 0);
				ctx.bezierCurveTo(-len * .12, -wid, len * .34, -wid * .7, len * .66, 0);
				ctx.bezierCurveTo(len * .34, wid * .7, -len * .12, wid, -len * .46, 0);
				ctx.closePath();
				const grad = ctx.createLinearGradient(-len * .4, 0, len * .64, 0);
				const v0 = Math.max(108, Math.min(255, Math.floor(lum - 24)));
				const v1 = Math.max(134, Math.min(255, Math.floor(lum + 18)));
				grad.addColorStop(0, `rgba(${v0},${v0},${v0},${alpha})`);
				grad.addColorStop(.72, `rgba(${v1},${v1},${v1},${alpha})`);
				grad.addColorStop(1, `rgba(${v0 - 10},${v0 - 10},${v0 - 10},${alpha})`);
				ctx.fillStyle = grad;
				ctx.fill();
				ctx.restore();
			}
			for (let i = 0; i < 64; i++) {
				const ang = r2() * Math.PI * 2;
				const dist = Math.sqrt(r2()) * 104 * s;
				const x = cx + Math.cos(ang) * dist;
				const y = cy + Math.sin(ang) * dist * .9;
				const len = (40 + r2() * 34) * s;
				drawPointedLeaf(x, y, len, len * (.3 + r2() * .12), ang + (r2() - .5) * 1.05, 186 + r2() * 64 - (y - cy) * .2, .96);
			}
			const sprigGroups = 24;
			for (let g = 0; g < sprigGroups; g++) {
				const baseAng = g / sprigGroups * Math.PI * 2 + (r2() - .5) * .18;
				const baseDist = (98 + r2() * 68) * s;
				for (let k = -1; k <= 1; k++) {
					const ang = baseAng + k * (.14 + r2() * .08);
					const dist = baseDist + (k === 0 ? 18 : 4) * s;
					const x = cx + Math.cos(ang) * dist;
					const y = cy + Math.sin(ang) * dist * .9;
					const len = (30 + r2() * 26) * s * (k === 0 ? 1.15 : .92);
					drawPointedLeaf(x, y, len, len * (.22 + r2() * .09), ang + (r2() - .5) * .28, 196 + r2() * 56 - (y - cy) * .22, .98);
				}
			}
			const tex = new THREE.CanvasTexture(canvas);
			tex.needsUpdate = true;
			disposableTexs.push(tex);
			return tex;
		}
		function makeSingleLeafTexture() {
			if (typeof document === "undefined") return makeGeometryOnlyTexture();
			const size = 192;
			const canvas = document.createElement("canvas");
			canvas.width = size;
			canvas.height = size;
			const ctx = canvas.getContext("2d");
			const sc = size / 256;
			ctx.save();
			ctx.translate(size * .5, size * .5);
			ctx.scale(sc, sc);
			ctx.beginPath();
			ctx.moveTo(-104, 0);
			ctx.bezierCurveTo(-48, -78, 48, -68, 114, 0);
			ctx.bezierCurveTo(48, 68, -48, 78, -104, 0);
			ctx.closePath();
			const g = ctx.createLinearGradient(-98, -28, 108, 28);
			g.addColorStop(0, "rgba(175,175,175,1)");
			g.addColorStop(.52, "rgba(255,255,255,1)");
			g.addColorStop(1, "rgba(195,195,195,1)");
			ctx.fillStyle = g;
			ctx.fill();
			ctx.lineWidth = 5;
			ctx.strokeStyle = "rgba(118,118,118,0.68)";
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(-92, 0);
			ctx.quadraticCurveTo(0, -4, 92, 0);
			ctx.lineWidth = 3.5;
			ctx.strokeStyle = "rgba(255,255,255,0.58)";
			ctx.stroke();
			ctx.restore();
			const tex = new THREE.CanvasTexture(canvas);
			tex.needsUpdate = true;
			disposableTexs.push(tex);
			return tex;
		}
		function makeWindBrushTexture() {
			if (typeof document === "undefined") return makeGeometryOnlyTexture();
			const w = 384, h = 128;
			const canvas = document.createElement("canvas");
			canvas.width = w;
			canvas.height = h;
			const ctx = canvas.getContext("2d");
			const r3 = mulberry32(8849);
			const spineG = ctx.createLinearGradient(0, 0, w, 0);
			spineG.addColorStop(0, "rgba(255,255,255,0)");
			spineG.addColorStop(.18, "rgba(255,255,255,0.82)");
			spineG.addColorStop(.65, "rgba(255,255,255,0.92)");
			spineG.addColorStop(1, "rgba(255,255,255,0)");
			ctx.strokeStyle = spineG;
			ctx.lineWidth = 18;
			ctx.lineCap = "round";
			ctx.beginPath();
			ctx.moveTo(w * .04, h * .52);
			ctx.bezierCurveTo(w * .32, h * .34, w * .68, h * .68, w * .96, h * .48);
			ctx.stroke();
			for (let i = 0; i < 28; i++) {
				const xStart = r3() * w * .25;
				const segLen = w * (.4 + r3() * .52);
				const yBase = h * (.2 + r3() * .6);
				const yWave = (r3() - .5) * 28;
				const grad = ctx.createLinearGradient(xStart, 0, xStart + segLen, 0);
				grad.addColorStop(0, "rgba(255,255,255,0)");
				grad.addColorStop(.2, `rgba(255,255,255,${.65 + r3() * .3})`);
				grad.addColorStop(.72, `rgba(255,255,255,${.7 + r3() * .28})`);
				grad.addColorStop(1, "rgba(255,255,255,0)");
				ctx.strokeStyle = grad;
				ctx.lineWidth = 2 + r3() * 5;
				ctx.lineCap = "round";
				ctx.beginPath();
				ctx.moveTo(xStart, yBase);
				ctx.bezierCurveTo(xStart + segLen * .33, yBase + yWave, xStart + segLen * .66, yBase - yWave * .75, xStart + segLen, yBase + yWave * .2);
				ctx.stroke();
			}
			ctx.globalCompositeOperation = "destination-out";
			for (let i = 0; i < 20; i++) {
				const gx = r3() * w;
				const gy = h * (.18 + r3() * .64);
				const rx = 5 + r3() * 14;
				const ry = 1.2 + r3() * 3.5;
				ctx.fillStyle = `rgba(0,0,0,${.2 + r3() * .32})`;
				ctx.beginPath();
				ctx.ellipse(gx, gy, rx, ry, (r3() - .5) * .25, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.globalCompositeOperation = "source-over";
			const tex = new THREE.CanvasTexture(canvas);
			tex.wrapS = THREE.RepeatWrapping;
			tex.wrapT = THREE.ClampToEdgeWrapping;
			tex.needsUpdate = true;
			disposableTexs.push(tex);
			return tex;
		}
		function makePigmentWispTexture() {
			if (typeof document === "undefined") return makeGeometryOnlyTexture();
			const w = 256, h = 160;
			const canvas = document.createElement("canvas");
			canvas.width = w;
			canvas.height = h;
			const ctx = canvas.getContext("2d");
			const rw = mulberry32(5521);
			for (let i = 0; i < 16; i++) {
				const x0 = w * (.12 + rw() * .28);
				const x1 = w * (.58 + rw() * .34);
				const y0 = h * (.22 + rw() * .56);
				const dy = (rw() - .5) * 44;
				const g = ctx.createLinearGradient(x0, y0, x1, y0 + dy);
				g.addColorStop(0, "rgba(255,255,255,0)");
				g.addColorStop(.35, `rgba(245,245,245,${.24 + rw() * .26})`);
				g.addColorStop(.75, `rgba(220,220,220,${.18 + rw() * .22})`);
				g.addColorStop(1, "rgba(210,210,210,0)");
				ctx.strokeStyle = g;
				ctx.lineWidth = 10 + rw() * 24;
				ctx.lineCap = "round";
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.quadraticCurveTo((x0 + x1) * .5, y0 + dy * 1.2, x1, y0 + dy * .4);
				ctx.stroke();
			}
			const tex = new THREE.CanvasTexture(canvas);
			tex.needsUpdate = true;
			disposableTexs.push(tex);
			return tex;
		}
		const leafClusterTex = makeLeafClusterTexture();
		const singleLeafTex = makeSingleLeafTexture();
		const windBrushTex = makeWindBrushTexture();
		const pigmentWispTex = makePigmentWispTexture();
		function mergeIndexedGeometries(geos) {
			let totalVerts = 0;
			let totalIndices = 0;
			for (let i = 0; i < geos.length; i++) {
				totalVerts += geos[i].attributes.position.count;
				totalIndices += geos[i].index.count;
			}
			const pos = new Float32Array(totalVerts * 3);
			const norm = new Float32Array(totalVerts * 3);
			const uv = new Float32Array(totalVerts * 2);
			const extra = new Float32Array(totalVerts * 4);
			const idx = new Uint32Array(totalIndices);
			let vOff = 0;
			let iOff = 0;
			for (let g = 0; g < geos.length; g++) {
				const geo = geos[g];
				const count = geo.attributes.position.count;
				pos.set(geo.attributes.position.array, vOff * 3);
				norm.set(geo.attributes.normal.array, vOff * 3);
				uv.set(geo.attributes.uv.array, vOff * 2);
				if (geo.attributes.aExtra) extra.set(geo.attributes.aExtra.array, vOff * 4);
				const gIdx = geo.index.array;
				for (let k = 0; k < gIdx.length; k++) idx[iOff + k] = gIdx[k] + vOff;
				vOff += count;
				iOff += gIdx.length;
				geo.dispose();
			}
			const merged = new THREE.BufferGeometry();
			merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
			merged.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
			merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
			merged.setAttribute("aExtra", new THREE.BufferAttribute(extra, 4));
			merged.setIndex(new THREE.BufferAttribute(idx, 1));
			disposableGeos.push(merged);
			return merged;
		}
		function buildSmoothBranch(points, rStart, rEnd, tubularSegs, radialSegs, branchId, capBase) {
			const curve = new THREE.CatmullRomCurve3(points);
			const frames = curve.computeFrenetFrames(tubularSegs, false);
			const baseVerts = (tubularSegs + 1) * (radialSegs + 1);
			const vertCount = baseVerts + (capBase ? 1 : 0);
			const positions = new Float32Array(vertCount * 3);
			const normals = new Float32Array(vertCount * 3);
			const uvs = new Float32Array(vertCount * 2);
			const extras = new Float32Array(vertCount * 4);
			const indices = [];
			const p = new THREE.Vector3();
			const n = new THREE.Vector3();
			for (let i = 0; i <= tubularSegs; i++) {
				const t = i / tubularSegs;
				curve.getPointAt(t, p);
				const N = frames.normals[i];
				const B = frames.binormals[i];
				let radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, .85));
				if (branchId === 0 && t < .14) {
					const flare = 1 - t / .14;
					radius += flare * flare * .044;
				}
				for (let j = 0; j <= radialSegs; j++) {
					const u = j / radialSegs;
					const theta = u * Math.PI * 2;
					const sinT = Math.sin(theta);
					const cosT = Math.cos(theta);
					const flute = branchId === 0 && t < .22 ? 1 + .028 * Math.sin(theta * 5 + t * 4) * (1 - t / .22) : 1;
					n.set(cosT * N.x + sinT * B.x, cosT * N.y + sinT * B.y, cosT * N.z + sinT * B.z).normalize();
					const idx = i * (radialSegs + 1) + j;
					positions[idx * 3 + 0] = p.x + radius * flute * n.x;
					positions[idx * 3 + 1] = p.y + radius * flute * n.y;
					positions[idx * 3 + 2] = p.z + radius * flute * n.z;
					normals[idx * 3 + 0] = n.x;
					normals[idx * 3 + 1] = n.y;
					normals[idx * 3 + 2] = n.z;
					uvs[idx * 2 + 0] = u;
					uvs[idx * 2 + 1] = t;
					extras[idx * 4 + 0] = t;
					extras[idx * 4 + 1] = branchId;
					extras[idx * 4 + 2] = radius;
				}
			}
			for (let i = 0; i < tubularSegs; i++) for (let j = 0; j < radialSegs; j++) {
				const a = i * (radialSegs + 1) + j;
				const b = (i + 1) * (radialSegs + 1) + j;
				const c = (i + 1) * (radialSegs + 1) + (j + 1);
				const d = i * (radialSegs + 1) + (j + 1);
				indices.push(a, d, b);
				indices.push(b, d, c);
			}
			if (capBase) {
				const capIdx = baseVerts;
				curve.getPointAt(0, p);
				positions[capIdx * 3 + 0] = p.x;
				positions[capIdx * 3 + 1] = p.y - .04;
				positions[capIdx * 3 + 2] = p.z;
				normals[capIdx * 3 + 1] = -1;
				uvs[capIdx * 2 + 0] = .5;
				uvs[capIdx * 2 + 1] = 0;
				extras[capIdx * 4 + 1] = branchId;
				for (let j = 0; j < radialSegs; j++) indices.push(capIdx, j, j + 1);
			}
			const geo = new THREE.BufferGeometry();
			geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
			geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
			geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
			geo.setAttribute("aExtra", new THREE.BufferAttribute(extras, 4));
			geo.setIndex(indices);
			return geo;
		}
		const trunkGeo = mergeIndexedGeometries([
			buildSmoothBranch([
				new THREE.Vector3(.05, 0, 0),
				new THREE.Vector3(.06, 1.35, .06),
				new THREE.Vector3(-.02, 2.48, -.04),
				new THREE.Vector3(-.2, 3.65, -.12),
				new THREE.Vector3(-.06, 4.85, .05),
				new THREE.Vector3(.18, 6.05, .08)
			], .242, .065, 36, 14, 0, true),
			buildSmoothBranch([
				new THREE.Vector3(0, 2.38, -.02),
				new THREE.Vector3(.52, 2.94, .34),
				new THREE.Vector3(1.06, 3.42, .66),
				new THREE.Vector3(1.44, 3.8, .88)
			], .142, .048, 18, 10, 1, false),
			buildSmoothBranch([
				new THREE.Vector3(.56, 2.96, .28),
				new THREE.Vector3(.95, 3.3, -.35),
				new THREE.Vector3(1.22, 3.65, -.92)
			], .088, .028, 12, 8, 2, false),
			buildSmoothBranch([
				new THREE.Vector3(-.16, 3.45, -.06),
				new THREE.Vector3(-.72, 4.02, .42),
				new THREE.Vector3(-1.32, 4.68, .86)
			], .128, .042, 14, 10, 3, false),
			buildSmoothBranch([
				new THREE.Vector3(-.12, 2.92, -.08),
				new THREE.Vector3(-.62, 3.12, -.58),
				new THREE.Vector3(-1.14, 3.3, -1.08)
			], .105, .034, 12, 8, 4, false),
			buildSmoothBranch([
				new THREE.Vector3(-.04, 4.65, .02),
				new THREE.Vector3(.68, 4.94, -.46),
				new THREE.Vector3(1.4, 5.18, -.92)
			], .102, .034, 12, 8, 5, false),
			buildSmoothBranch([
				new THREE.Vector3(-.12, 3.35, -.04),
				new THREE.Vector3(-.34, 3.68, .56),
				new THREE.Vector3(-.54, 3.94, 1.12)
			], .095, .03, 12, 8, 6, false),
			buildSmoothBranch([
				new THREE.Vector3(-.06, 4.45, -.04),
				new THREE.Vector3(.05, 4.82, -.68),
				new THREE.Vector3(.14, 5.1, -1.22)
			], .098, .032, 12, 8, 7, false)
		]);
		const trunkMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			side: THREE.FrontSide,
			vertexShader: `
          uniform float uBend;
          uniform float uWindStrength;
          attribute vec4 aExtra;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          varying vec2 vUv;
          varying vec4 vExtra;

          void main() {
            vUv = uv;
            vExtra = aExtra;
            vLocalPos = position;

            float hNorm = clamp(position.y / 7.4, 0.0, 1.0);
            float bendFactor = hNorm * hNorm * uBend * uWindStrength;

            vec3 pos = position;
            pos.x += bendFactor * 0.62;
            pos.y -= abs(bendFactor) * hNorm * 0.10;
            pos.z += bendFactor * 0.10;

            vec3 nrm = normal;
            nrm.x -= hNorm * uBend * uWindStrength * 0.14;
            nrm = normalize(nrm);

            vec4 wp = modelMatrix * vec4(pos, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * nrm);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
			fragmentShader: `
          uniform vec3 uLightDir;
          uniform vec3 uBarkColor;
          uniform vec3 uBarkWhite;
          uniform float uGrain;
          uniform float uBgLightness;

          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          varying vec2 vUv;
          varying vec4 vExtra;

          float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }
          float noise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
              mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }

          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 V = normalize(cameraPosition - vWorldPos);
            float ndl = dot(N, normalize(uLightDir));

            float paper = noise2(vLocalPos.xy * 6.5 + vLocalPos.zy * 4.5) * 0.65 + noise2(vLocalPos.xy * 15.0) * 0.35;
            float dryBrush = noise2(vec2(vUv.x * 28.0, vLocalPos.y * 2.4)) * 0.65
                           + noise2(vec2(vUv.x * 54.0, vLocalPos.y * 5.2)) * 0.35;

            float whiteEdge = 1.12 + (dryBrush - 0.5) * 0.48 + sin(vUv.x * 6.28318 - 0.8) * 0.14;
            float isMainTrunk = 1.0 - step(0.5, vExtra.y);
            float whiteMask = isMainTrunk * (1.0 - smoothstep(whiteEdge - 0.05, whiteEdge + 0.05, vLocalPos.y));

            vec3 paintedWhite = uBarkWhite * mix(vec3(0.96, 0.97, 0.95), vec3(0.90, 0.92, 0.90), uBgLightness * 0.55);
            vec3 baseCol = mix(uBarkColor, paintedWhite, whiteMask);
            // [watercolor-arches 改] 樹皮兩色都淺＝白樺：主幹加黑色橫紋（皮孔）與暖色斑
            float birch = isMainTrunk * step(0.5, dot(uBarkColor, vec3(0.333)));   // 線性色：#e2d9c8≈0.68，一般樹皮 <0.2
            float lent = smoothstep(0.74, 0.86, noise2(vec2(vUv.x * 7.0, vLocalPos.y * 26.0)))
                       * smoothstep(0.4, 0.62, noise2(vec2(vUv.x * 3.0 + 9.0, vLocalPos.y * 5.0)));
            baseCol = mix(baseCol, vec3(0.16, 0.14, 0.12), birch * lent * 0.9);
            baseCol *= mix(vec3(1.0), vec3(1.0, 0.95, 0.86), birch * noise2(vec2(vUv.x * 3.0, vLocalPos.y * 1.5)));

            float litBand = smoothstep(-0.22, 0.28, ndl + (paper - 0.5) * 0.20 * uGrain);
            float hiBand = smoothstep(0.48, 0.78, ndl + (paper - 0.5) * 0.14);

            vec3 shadowTint = mix(vec3(0.40, 0.48, 0.46), vec3(0.48, 0.55, 0.54), whiteMask);
            vec3 litTint = mix(vec3(1.06, 1.05, 1.00), vec3(1.02, 1.01, 0.98), whiteMask);
            vec3 shaded = baseCol * mix(shadowTint, litTint, litBand);
            shaded += baseCol * hiBand * 0.11;
            shaded *= 1.0 - 0.24 * smoothstep(3.2, 5.4, vLocalPos.y);

            float fresnel = 1.0 - clamp(dot(N, V), 0.0, 1.0);
            float inkEdge = smoothstep(0.55, 0.92, fresnel) * (0.38 + 0.34 * uBgLightness) * uGrain;
            vec3 inkCol = mix(shaded * vec3(0.48, 0.56, 0.53), vec3(0.38, 0.46, 0.44), uBgLightness * whiteMask);
            shaded = mix(shaded, inkCol, clamp(inkEdge, 0.0, 0.72));
            shaded *= 1.0 + (paper - 0.5) * 0.15 * uGrain;

            gl_FragColor = vec4(shaded, 1.0);
          }
        `
		});
		disposableMats.push(trunkMat);
		const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
		trunkMesh.name = "Layer01_WatercolorTrunk";
		root.add(trunkMesh);
		const twigGeo = mergeIndexedGeometries([
			buildSmoothBranch([
				new THREE.Vector3(.06, 5.45, .06),
				new THREE.Vector3(.45, 6.02, .62),
				new THREE.Vector3(.78, 6.5, .92)
			], .05, .016, 8, 6, 10, false),
			buildSmoothBranch([
				new THREE.Vector3(.1, 5.65, .06),
				new THREE.Vector3(-.35, 6.18, -.52),
				new THREE.Vector3(-.58, 6.66, -.82)
			], .048, .015, 8, 6, 11, false),
			buildSmoothBranch([
				new THREE.Vector3(.14, 5.82, .07),
				new THREE.Vector3(.36, 6.38, -.48),
				new THREE.Vector3(.54, 6.82, -.78)
			], .042, .014, 8, 6, 12, false),
			buildSmoothBranch([
				new THREE.Vector3(1.1, 5.08, -.72),
				new THREE.Vector3(1.58, 5.36, -.58),
				new THREE.Vector3(1.96, 5.55, -.42)
			], .042, .014, 8, 6, 13, false),
			buildSmoothBranch([
				new THREE.Vector3(1.18, 5.12, -.78),
				new THREE.Vector3(1.62, 5.02, -1.25),
				new THREE.Vector3(1.98, 4.94, -1.52)
			], .04, .013, 8, 6, 14, false),
			buildSmoothBranch([
				new THREE.Vector3(-1.02, 4.38, .64),
				new THREE.Vector3(-1.52, 4.86, 1.12),
				new THREE.Vector3(-1.9, 5.24, 1.38)
			], .044, .015, 8, 6, 15, false),
			buildSmoothBranch([
				new THREE.Vector3(-1.12, 4.46, .72),
				new THREE.Vector3(-1.6, 4.92, .35),
				new THREE.Vector3(-2.02, 5.18, .12)
			], .042, .014, 8, 6, 16, false),
			buildSmoothBranch([
				new THREE.Vector3(-.9, 3.22, -.86),
				new THREE.Vector3(-1.38, 3.34, -1.28),
				new THREE.Vector3(-1.74, 3.42, -1.52)
			], .038, .013, 8, 6, 18, false),
			buildSmoothBranch([
				new THREE.Vector3(1.18, 3.56, .72),
				new THREE.Vector3(1.6, 3.92, 1.18),
				new THREE.Vector3(1.95, 4.18, 1.42)
			], .042, .014, 8, 6, 20, false),
			buildSmoothBranch([
				new THREE.Vector3(.1, 4.95, -.96),
				new THREE.Vector3(.28, 5.25, -1.52),
				new THREE.Vector3(.42, 5.45, -1.82)
			], .04, .013, 8, 6, 21, false),
			buildSmoothBranch([
				new THREE.Vector3(1.06, 3.48, -.66),
				new THREE.Vector3(1.36, 3.74, -1.16),
				new THREE.Vector3(1.6, 3.92, -1.46)
			], .038, .013, 8, 6, 22, false)
		]);
		const twigMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			side: THREE.FrontSide,
			vertexShader: `
          uniform float uCanopyBend;
          uniform float uWindStrength;
          varying vec3 vNormal;
          void main() {
            float hNorm = clamp(position.y / 7.4, 0.0, 1.0);
            float bend = hNorm * hNorm * uCanopyBend * uWindStrength;
            vec3 pos = position;
            pos.x += bend * 0.72;
            pos.y -= abs(bend) * hNorm * 0.10;
            pos.z += bend * 0.11;
            vNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
			fragmentShader: `
          uniform vec3 uLightDir;
          uniform vec3 uBarkColor;
          varying vec3 vNormal;
          void main() {
            float ndl = dot(normalize(vNormal), normalize(uLightDir)) * 0.5 + 0.5;
            // Shaded inner canopy wood
            vec3 col = uBarkColor * mix(0.42, 0.78, smoothstep(0.2, 0.85, ndl));
            gl_FragColor = vec4(col, 1.0);
          }
        `
		});
		disposableMats.push(twigMat);
		const twigMesh = new THREE.Mesh(twigGeo, twigMat);
		twigMesh.name = "Layer02_InnerTwigsAndBoughs";
		root.add(twigMesh);
		const canopyClusters = [
			{
				center: new THREE.Vector3(.22, 6.22, .08),
				radii: new THREE.Vector3(1.3, 1.18, 1.28),
				shadeBias: .2,
				phase: 0,
				innerCount: 46,
				outerCount: 92
			},
			{
				center: new THREE.Vector3(1.46, 5.18, -.92),
				radii: new THREE.Vector3(1.04, .88, 1.06),
				shadeBias: .14,
				phase: .7,
				innerCount: 34,
				outerCount: 66
			},
			{
				center: new THREE.Vector3(-1.38, 4.92, .86),
				radii: new THREE.Vector3(1.16, .94, 1.12),
				shadeBias: .16,
				phase: 1.3,
				innerCount: 38,
				outerCount: 76
			},
			{
				center: new THREE.Vector3(-.56, 3.96, 1.12),
				radii: new THREE.Vector3(.84, .66, .86),
				shadeBias: .12,
				phase: 1.9,
				innerCount: 24,
				outerCount: 48
			},
			{
				center: new THREE.Vector3(-1.18, 3.26, -1.08),
				radii: new THREE.Vector3(1.06, .94, 1.06),
				shadeBias: -.46,
				phase: 2.5,
				innerCount: 32,
				outerCount: 64
			},
			{
				center: new THREE.Vector3(1.38, 3.88, .88),
				radii: new THREE.Vector3(1.08, .78, 1.04),
				shadeBias: .16,
				phase: 3.1,
				innerCount: 34,
				outerCount: 68
			},
			{
				center: new THREE.Vector3(.14, 5.08, -1.22),
				radii: new THREE.Vector3(1.06, .92, 1.06),
				shadeBias: -.18,
				phase: 3.8,
				innerCount: 30,
				outerCount: 58
			},
			{
				center: new THREE.Vector3(1.04, 3.72, -.94),
				radii: new THREE.Vector3(.88, .72, .88),
				shadeBias: -.24,
				phase: 4.5,
				innerCount: 24,
				outerCount: 46
			}
		];
		const dummy = new THREE.Object3D();
		const tmpDir = new THREE.Vector3();
		const tmpPos = new THREE.Vector3();
		function buildCrossedTuftGeo(size) {
			const p1 = new THREE.PlaneGeometry(size, size, 1, 1);
			const p2 = new THREE.PlaneGeometry(size, size, 1, 1);
			p2.rotateY(Math.PI * .48);
			p2.rotateX(.32);
			return mergeIndexedGeometries([p1, p2]);
		}
		const innerCardGeo = buildCrossedTuftGeo(.88);
		let totalInnerCards = 0;
		for (let c = 0; c < canopyClusters.length; c++) totalInnerCards += canopyClusters[c].innerCount;
		const innerNormAttr = new Float32Array(totalInnerCards * 3);
		const innerMetaAttr = new Float32Array(totalInnerCards * 4);
		const innerLeafMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uMap: { value: leafClusterTex } }),
			side: THREE.DoubleSide,
			transparent: false,
			vertexShader: `
          uniform float uTime;
          uniform float uCycle;
          uniform float uCanopyBend;
          uniform float uWindStrength;
          uniform float uFlutter;
          attribute vec3 aClusterNormal;
          attribute vec4 aCardMeta;
          varying vec2 vUv;
          varying vec3 vClusterNormal;
          varying vec4 vCardMeta;
          varying vec3 vWorldPos;

          void main() {
            vUv = uv;
            vClusterNormal = aClusterNormal;
            vCardMeta = aCardMeta;
            vec4 instLocal = instanceMatrix * vec4(position, 1.0);
            float hNorm = clamp(instLocal.y / 7.4, 0.0, 1.0);
            float bend = hNorm * hNorm * uCanopyBend * uWindStrength;
            float phase = aCardMeta.y;
            float wBase = 6.2831853 / uCycle;

            instLocal.x += bend * 0.74 + sin(uTime * wBase * 8.0 + phase) * 0.036 * uFlutter;
            instLocal.y -= abs(bend) * hNorm * 0.11;
            instLocal.z += bend * 0.11;

            vec4 wp = modelMatrix * instLocal;
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
			fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uLightDir;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uLeafShadow;
          uniform float uGrain;
          varying vec2 vUv;
          varying vec3 vClusterNormal;
          varying vec4 vCardMeta;
          varying vec3 vWorldPos;

          void main() {
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.42) discard;

            vec3 N = normalize(vClusterNormal);
            vec3 L = normalize(uLightDir);
            vec3 V = normalize(cameraPosition - vWorldPos);

            // Inner foliage naturally sits deeper in cool ambient-occluded watercolor shadow
            float ndl = dot(N, L) * 0.36 + 0.34 + vCardMeta.x * 0.85;
            float tone = clamp(ndl + (tex.r - 0.75) * 0.45 + vCardMeta.z * 0.10, 0.0, 1.0);

            vec3 coolShadow = uLeafShadow * vec3(0.88, 0.96, 1.05);
            vec3 col = mix(coolShadow, uLeafMid * 0.90, smoothstep(0.10, 0.65, tone));
            col = mix(col, uLeafLight * 0.85, smoothstep(0.68, 0.96, tone));

            // Keep lower-left shadow mass readable on dark studio BG
            float darkClusterMask = step(vCardMeta.x, -0.2);
            col += vec3(0.04, 0.09, 0.085) * pow(1.0 - abs(dot(N, V)), 1.6) * darkClusterMask;
            gl_FragColor = vec4(col, 1.0);
          }
        `
		});
		disposableMats.push(innerLeafMat);
		const innerLeafInst = new THREE.InstancedMesh(innerCardGeo, innerLeafMat, totalInnerCards);
		innerLeafInst.name = "Layer03_DeepInnerLeafTufts";
		innerLeafInst.frustumCulled = false;
		let innerIdx = 0;
		for (let c = 0; c < canopyClusters.length; c++) {
			const cl = canopyClusters[c];
			for (let i = 0; i < cl.innerCount; i++) {
				const u = (i + .5) / cl.innerCount;
				const phi = Math.acos(1 - 2 * u);
				const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - .5) * .7;
				const rIn = .18 + Math.sqrt(rand()) * .48;
				tmpDir.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
				tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * rIn, cl.center.y + tmpDir.y * cl.radii.y * rIn, cl.center.z + tmpDir.z * cl.radii.z * rIn);
				dummy.position.copy(tmpPos);
				dummy.rotation.set((rand() - .5) * Math.PI, rand() * Math.PI * 2, (rand() - .5) * Math.PI);
				const sc = (.78 + rand() * .44) * (cl.radii.x / 1.12);
				dummy.scale.set(sc, sc * (.88 + rand() * .24), sc);
				dummy.updateMatrix();
				innerLeafInst.setMatrixAt(innerIdx, dummy.matrix);
				const softN = tmpDir.clone().add(new THREE.Vector3(.05, .12, .05)).normalize();
				innerNormAttr[innerIdx * 3 + 0] = softN.x;
				innerNormAttr[innerIdx * 3 + 1] = softN.y;
				innerNormAttr[innerIdx * 3 + 2] = softN.z;
				innerMetaAttr[innerIdx * 4 + 0] = cl.shadeBias;
				innerMetaAttr[innerIdx * 4 + 1] = cl.phase + rand() * 1.4;
				innerMetaAttr[innerIdx * 4 + 2] = (rand() - .5) * 2;
				innerMetaAttr[innerIdx * 4 + 3] = tmpPos.y / 7.4;
				innerIdx++;
			}
		}
		innerCardGeo.setAttribute("aClusterNormal", new THREE.InstancedBufferAttribute(innerNormAttr, 3));
		innerCardGeo.setAttribute("aCardMeta", new THREE.InstancedBufferAttribute(innerMetaAttr, 4));
		innerLeafInst.instanceMatrix.needsUpdate = true;
		root.add(innerLeafInst);
		const leafCardGeo = buildCrossedTuftGeo(.82);
		let totalLeafCards = 0;
		for (let c = 0; c < canopyClusters.length; c++) totalLeafCards += canopyClusters[c].outerCount;
		const cardNormalAttr = new Float32Array(totalLeafCards * 3);
		const cardMetaAttr = new Float32Array(totalLeafCards * 4);
		const leafCardsMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uMap: { value: leafClusterTex } }),
			side: THREE.DoubleSide,
			transparent: false,
			vertexShader: `
          uniform float uTime;
          uniform float uCycle;
          uniform float uCanopyBend;
          uniform float uWindStrength;
          uniform float uFlutter;
          attribute vec3 aClusterNormal;
          attribute vec4 aCardMeta;
          varying vec2 vUv;
          varying vec3 vClusterNormal;
          varying vec4 vCardMeta;
          varying vec3 vWorldPos;

          void main() {
            vUv = uv;
            vClusterNormal = aClusterNormal;
            vCardMeta = aCardMeta;

            vec4 instLocal = instanceMatrix * vec4(position, 1.0);
            float hNorm = clamp(instLocal.y / 7.4, 0.0, 1.0);
            float bend = hNorm * hNorm * uCanopyBend * uWindStrength;
            float phase = aCardMeta.y;
            float edgeWeight = length(uv - 0.5) * 2.0;
            float wBase = 6.2831853 / uCycle;

            float gustFlutter = sin(uTime * wBase * 11.0 + phase * 3.1 + instLocal.x * 2.2) * 0.072 * uFlutter * edgeWeight;
            float calmSway = sin(uTime * wBase * 3.0 + phase + instLocal.y * 0.8) * 0.026 * edgeWeight;

            instLocal.x += bend * 0.82 + gustFlutter + calmSway;
            instLocal.y -= abs(bend) * hNorm * 0.12 - cos(uTime * wBase * 8.0 + phase) * 0.024 * uFlutter * edgeWeight;
            instLocal.z += bend * 0.12 + cos(uTime * wBase * 7.0 + phase * 2.0) * 0.028 * uFlutter * edgeWeight;

            vec4 wp = modelMatrix * instLocal;
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
			fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uLightDir;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uLeafShadow;
          uniform float uGrain;
          uniform float uGlowIntensity;
          varying vec2 vUv;
          varying vec3 vClusterNormal;
          varying vec4 vCardMeta;
          varying vec3 vWorldPos;

          float hash21(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float noise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
              mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }

          void main() {
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.44) discard;

            vec3 N = normalize(vClusterNormal);
            vec3 L = normalize(uLightDir);
            vec3 V = normalize(cameraPosition - vWorldPos);

            float paper = (noise2(vWorldPos.xy * 11.0) * 0.65 + noise2(vWorldPos.xy * 26.0) * 0.35 - 0.5) * 0.12 * uGrain;
            float underAO = clamp(N.y, -1.0, 1.0) * 0.22;
            float ndl = dot(N, L) * 0.42 + 0.50 + vCardMeta.x + underAO;
            float brushLum = (tex.r - 0.72) * 0.56;
            float tone = clamp(ndl + brushLum + vCardMeta.z * 0.13 + paper, 0.0, 1.0);

            vec3 coolShadow = uLeafShadow * vec3(0.92, 1.00, 1.08);
            vec3 warmLight = uLeafLight * vec3(1.02, 1.01, 0.95);
            vec3 col = mix(coolShadow, uLeafMid, smoothstep(0.08, 0.54, tone));
            col = mix(col, warmLight, smoothstep(0.58, 0.92, tone));

            float rimLight = pow(1.0 - abs(dot(N, V)), 2.0) * smoothstep(0.52, 0.96, ndl);
            col += uLeafLight * rimLight * (0.13 + 0.13 * uGlowIntensity);

            float darkClusterMask = step(vCardMeta.x, -0.2);
            col += vec3(0.055, 0.115, 0.105) * pow(1.0 - abs(dot(N, V)), 1.6) * darkClusterMask;

            float edgeBackrun = smoothstep(0.44, 0.55, tex.a) * (1.0 - smoothstep(0.55, 0.78, tex.a));
            col = mix(col, col * vec3(0.78, 0.85, 0.81), edgeBackrun * 0.34 * uGrain);

            gl_FragColor = vec4(col, 1.0);
          }
        `
		});
		disposableMats.push(leafCardsMat);
		const leafClusterInst = new THREE.InstancedMesh(leafCardGeo, leafCardsMat, totalLeafCards);
		leafClusterInst.name = "Layer04_OuterFringedLeafClouds";
		leafClusterInst.frustumCulled = false;
		let cardIdx = 0;
		for (let c = 0; c < canopyClusters.length; c++) {
			const cl = canopyClusters[c];
			for (let i = 0; i < cl.outerCount; i++) {
				const u = (i + .5) / cl.outerCount;
				const phi = Math.acos(1 - 2 * u);
				const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - .5) * .5;
				const rShell = .62 + rand() * .38;
				tmpDir.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
				tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * rShell, cl.center.y + tmpDir.y * cl.radii.y * rShell, cl.center.z + tmpDir.z * cl.radii.z * rShell);
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + tmpDir.y * .82 + .12, tmpPos.z + tmpDir.z);
				dummy.rotateZ(rand() * Math.PI * 2);
				const sc = (.72 + rand() * .44) * (cl.radii.x / 1.12);
				dummy.scale.set(sc, sc * (.88 + rand() * .24), sc);
				dummy.updateMatrix();
				leafClusterInst.setMatrixAt(cardIdx, dummy.matrix);
				const softN = tmpDir.clone().add(new THREE.Vector3(.08, .16, .08)).normalize();
				cardNormalAttr[cardIdx * 3 + 0] = softN.x;
				cardNormalAttr[cardIdx * 3 + 1] = softN.y;
				cardNormalAttr[cardIdx * 3 + 2] = softN.z;
				cardMetaAttr[cardIdx * 4 + 0] = cl.shadeBias;
				cardMetaAttr[cardIdx * 4 + 1] = cl.phase + rand() * 1.4;
				cardMetaAttr[cardIdx * 4 + 2] = (rand() - .5) * 2;
				cardMetaAttr[cardIdx * 4 + 3] = tmpPos.y / 7.4;
				cardIdx++;
			}
		}
		leafCardGeo.setAttribute("aClusterNormal", new THREE.InstancedBufferAttribute(cardNormalAttr, 3));
		leafCardGeo.setAttribute("aCardMeta", new THREE.InstancedBufferAttribute(cardMetaAttr, 4));
		leafClusterInst.instanceMatrix.needsUpdate = true;
		root.add(leafClusterInst);
		const sunlitCount = 56;
		const sunlitGeo = new THREE.PlaneGeometry(.64, .64, 1, 1);
		disposableGeos.push(sunlitGeo);
		const sunlitMeta = /* @__PURE__ */ new Float32Array(224);
		const sunlitMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uMap: { value: leafClusterTex } }),
			side: THREE.DoubleSide,
			transparent: false,
			vertexShader: `
          uniform float uTime;
          uniform float uCycle;
          uniform float uCanopyBend;
          uniform float uWindStrength;
          uniform float uFlutter;
          attribute vec4 aSunMeta;
          varying vec2 vUv;
          varying float vShimmer;
          void main() {
            vUv = uv;
            vec4 instLocal = instanceMatrix * vec4(position, 1.0);
            float hNorm = clamp(instLocal.y / 7.4, 0.0, 1.0);
            float bend = hNorm * hNorm * uCanopyBend * uWindStrength;
            float phase = aSunMeta.x;
            float wBase = 6.2831853 / uCycle;
            instLocal.x += bend * 0.86 + sin(uTime * wBase * 9.0 + phase) * 0.058 * (0.25 + uFlutter);
            instLocal.y -= abs(bend) * hNorm * 0.12;
            instLocal.z += bend * 0.13;
            vShimmer = 0.5 + 0.5 * sin(uTime * wBase * 4.0 + phase);
            gl_Position = projectionMatrix * modelViewMatrix * instLocal;
          }
        `,
			fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uLeafLight;
          uniform vec3 uGlowColor;
          uniform float uGlowIntensity;
          varying vec2 vUv;
          varying float vShimmer;
          void main() {
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.48) discard;
            vec3 col = mix(uLeafLight, uGlowColor, 0.20 + 0.26 * uGlowIntensity * (0.65 + 0.35 * vShimmer));
            col *= (0.92 + tex.r * 0.15);
            gl_FragColor = vec4(col, 1.0);
          }
        `
		});
		disposableMats.push(sunlitMat);
		const sunlitInst = new THREE.InstancedMesh(sunlitGeo, sunlitMat, sunlitCount);
		sunlitInst.name = "Layer05_SunlitCrownSprigs";
		sunlitInst.frustumCulled = false;
		const litClusters = [
			0,
			1,
			2,
			3,
			5
		];
		for (let i = 0; i < sunlitCount; i++) {
			const cl = canopyClusters[litClusters[i % litClusters.length]];
			tmpDir.set(.2 + rand() * .8, .4 + rand() * .6, -.2 + rand() * .85).normalize();
			tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * (.84 + rand() * .15), cl.center.y + tmpDir.y * cl.radii.y * (.84 + rand() * .14), cl.center.z + tmpDir.z * cl.radii.z * (.82 + rand() * .14));
			dummy.position.copy(tmpPos);
			dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + tmpDir.y, tmpPos.z + tmpDir.z);
			dummy.rotateZ(rand() * Math.PI * 2);
			const sc = .52 + rand() * .36;
			dummy.scale.set(sc, sc, sc);
			dummy.updateMatrix();
			sunlitInst.setMatrixAt(i, dummy.matrix);
			sunlitMeta[i * 4 + 0] = rand() * 6.28318;
		}
		sunlitGeo.setAttribute("aSunMeta", new THREE.InstancedBufferAttribute(sunlitMeta, 4));
		sunlitInst.instanceMatrix.needsUpdate = true;
		root.add(sunlitInst);
		for (let i = 0; i < 48; i++) rand();
		function build3DLeafGeometry(w, h) {
			const geo = new THREE.PlaneGeometry(w, h, 4, 2);
			const pos = geo.attributes.position;
			for (let i = 0; i < pos.count; i++) {
				const x = pos.getX(i);
				const y = pos.getY(i);
				pos.setZ(i, Math.sin(x * 7.8) * .034 + Math.abs(y) * .22);
			}
			geo.computeVertexNormals();
			disposableGeos.push(geo);
			return geo;
		}
		const heroLeafCount = 108;
		const heroLeafGeo = build3DLeafGeometry(.44, .28);
		const leafOriginAttr = /* @__PURE__ */ new Float32Array(324);
		const leafParamAttr = /* @__PURE__ */ new Float32Array(432);
		for (let i = 0; i < heroLeafCount; i++) {
			const cl = canopyClusters[i % canopyClusters.length];
			const ang = rand() * Math.PI * 2;
			const elev = (rand() - .35) * 1.3;
			leafOriginAttr[i * 3 + 0] = cl.center.x + Math.cos(ang) * cl.radii.x * (.65 + rand() * .35);
			leafOriginAttr[i * 3 + 1] = cl.center.y + elev * cl.radii.y * .55;
			leafOriginAttr[i * 3 + 2] = cl.center.z + Math.sin(ang) * cl.radii.z * (.65 + rand() * .35);
			const isEarlyGust = i < 28;
			const isAmbient = i >= 28 && i < 42;
			leafParamAttr[i * 4 + 0] = isEarlyGust ? 1.25 + rand() * 1.35 : isAmbient ? rand() * 9.2 : 2.1 + Math.pow(rand(), 1.2) * 3.1;
			leafParamAttr[i * 4 + 1] = 2.8 + rand() * 2.1;
			leafParamAttr[i * 4 + 2] = rand();
			const tier = i % 20;
			leafParamAttr[i * 4 + 3] = tier < 3 ? 1.22 + rand() * .32 : tier < 14 ? .82 + rand() * .28 : .56 + rand() * .2;
		}
		heroLeafGeo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(leafOriginAttr, 3));
		heroLeafGeo.setAttribute("aParam", new THREE.InstancedBufferAttribute(leafParamAttr, 4));
		const heroLeafUniforms = Object.assign({}, sharedUniforms, {
			uMap: { value: singleLeafTex },
			uDensity: { value: cfg.leafDensity }
		});
		const heroLeafMat = new THREE.ShaderMaterial({
			uniforms: heroLeafUniforms,
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			vertexShader: `
          uniform float uTime;
          uniform float uWindStrength;
          uniform float uDensity;
          uniform float uCycle;
          attribute vec3 aOrigin;
          attribute vec4 aParam;
          varying vec2 vUv;
          varying float vAlpha;
          varying float vSeed;
          varying float vFacing;

          mat3 rotXYZ(vec3 r) {
            float cx = cos(r.x), sx = sin(r.x);
            float cy = cos(r.y), sy = sin(r.y);
            float cz = cos(r.z), sz = sin(r.z);
            return mat3(
              cy * cz, -cy * sz, sy,
              sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy,
              -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy
            );
          }

          void main() {
            vUv = uv;
            vSeed = aParam.z;
            if (aParam.z > uDensity) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            float localT = mod(uTime - aParam.x + uCycle, uCycle);
            float age = localT / aParam.y;
            if (age < 0.0 || age > 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }

            float windPush = (1.65 + aParam.z * 1.75) * (0.45 + 0.65 * uWindStrength);
            float glideFreq = 3.2 + aParam.z * 2.5;
            float xOff = windPush * pow(age, 0.82) + sin(age * glideFreq + aParam.z * 12.0) * 0.48 * age;
            float yOff = -(0.55 * age + 3.65 * age * age) * (0.85 + 0.3 * aParam.z)
                         + sin(age * glideFreq * 1.5 + aParam.z * 6.0) * 0.16;
            float zOff = cos(age * glideFreq * 0.9 + aParam.z * 9.0) * 0.55 * age + (aParam.z - 0.5) * 0.95 * age;

            vec3 worldCenter = aOrigin + vec3(xOff, yOff, zOff);
            float groundFade = smoothstep(0.10, 0.58, worldCenter.y);
            vAlpha = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.78, 1.0, age)) * groundFade;

            vec3 rotAngles = vec3(
              age * (3.8 + aParam.z * 3.0) + aParam.z * 6.28,
              age * (2.8 + aParam.z * 2.0) + sin(age * glideFreq) * 0.85,
              sin(age * glideFreq + aParam.z * 4.0) * 1.15
            );
            mat3 R = rotXYZ(rotAngles);
            vec3 localPos = R * (position * aParam.w);
            vec3 nrm = normalize(R * normal);
            vFacing = abs(nrm.y) * 0.65 + (nrm.x * 0.5 + 0.5) * 0.35;

            gl_Position = projectionMatrix * modelViewMatrix * vec4(worldCenter + localPos, 1.0);
          }
        `,
			fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uLeafShadow;
          uniform vec3 uGlowColor;
          varying vec2 vUv;
          varying float vAlpha;
          varying float vSeed;
          varying float vFacing;
          void main() {
            if (vAlpha <= 0.01) discard;
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.25) discard;
            vec3 base = mix(uLeafMid, uLeafLight, smoothstep(0.14, 0.74, vSeed * 0.45 + vFacing * 0.65));
            base = mix(uLeafShadow * 1.18, base, 0.42 + 0.58 * vFacing);
            base = mix(base, uGlowColor, pow(vFacing, 2.6) * 0.28);
            base *= (0.88 + tex.r * 0.24);
            gl_FragColor = vec4(base, tex.a * vAlpha);
          }
        `
		});
		disposableMats.push(heroLeafMat);
		const heroLeafInst = new THREE.InstancedMesh(heroLeafGeo, heroLeafMat, heroLeafCount);
		heroLeafInst.name = "Layer07_HeroFallingLeaves";
		heroLeafInst.frustumCulled = false;
		root.add(heroLeafInst);
		const microCount = 96;
		const microGeo = new THREE.PlaneGeometry(.2, .12, 1, 1);
		disposableGeos.push(microGeo);
		const microOrigin = /* @__PURE__ */ new Float32Array(288);
		const microParam = /* @__PURE__ */ new Float32Array(384);
		for (let i = 0; i < microCount; i++) {
			const cl = canopyClusters[i % canopyClusters.length];
			const a = rand() * Math.PI * 2;
			microOrigin[i * 3 + 0] = cl.center.x + Math.cos(a) * cl.radii.x * .85;
			microOrigin[i * 3 + 1] = cl.center.y + (rand() - .5) * cl.radii.y;
			microOrigin[i * 3 + 2] = cl.center.z + Math.sin(a) * cl.radii.z * .85;
			microParam[i * 4 + 0] = i < 26 ? 1.4 + rand() * 1.35 : 1.95 + rand() * 3.5;
			microParam[i * 4 + 1] = 1.9 + rand() * 1.6;
			microParam[i * 4 + 2] = rand();
			microParam[i * 4 + 3] = .65 + rand() * .68;
		}
		microGeo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(microOrigin, 3));
		microGeo.setAttribute("aParam", new THREE.InstancedBufferAttribute(microParam, 4));
		const microMat = new THREE.ShaderMaterial({
			uniforms: heroLeafUniforms,
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			vertexShader: `
          uniform float uTime;
          uniform float uWindStrength;
          uniform float uDensity;
          uniform float uCycle;
          attribute vec3 aOrigin;
          attribute vec4 aParam;
          varying vec2 vUv;
          varying float vAlpha;
          varying float vSeed;
          varying float vFlip;

          mat3 rotXYZ(vec3 r) {
            float cx = cos(r.x), sx = sin(r.x);
            float cy = cos(r.y), sy = sin(r.y);
            float cz = cos(r.z), sz = sin(r.z);
            return mat3(
              cy * cz, -cy * sz, sy,
              sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy,
              -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy
            );
          }

          void main() {
            vUv = uv;
            vSeed = aParam.z;
            if (aParam.z > uDensity) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            float localT = mod(uTime - aParam.x + uCycle, uCycle);
            float age = localT / aParam.y;
            if (age < 0.0 || age > 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            float sweep = (2.15 + aParam.z * 1.85) * (0.42 + 0.68 * uWindStrength);
            vec3 pos = aOrigin + vec3(
              sweep * pow(age, 0.78) + sin(age * 8.0 + aParam.z * 10.0) * 0.28,
              -2.1 * age * age + sin(age * 6.0 + aParam.z * 7.0) * 0.28,
              cos(age * 5.0 + aParam.z * 8.0) * 0.48 * age
            );
            float groundFade = smoothstep(0.12, 0.55, pos.y);
            vAlpha = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.72, 1.0, age)) * groundFade;

            mat3 R = rotXYZ(vec3(
              age * 6.5 + aParam.z * 6.28,
              age * 5.2 + aParam.z * 4.1,
              age * 8.0 + aParam.z * 3.3
            ));
            vec3 rp = R * (position * aParam.w);
            vFlip = abs((R * vec3(0.0, 0.0, 1.0)).y);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos + rp, 1.0);
          }
        `,
			fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          varying vec2 vUv;
          varying float vAlpha;
          varying float vSeed;
          varying float vFlip;
          void main() {
            if (vAlpha <= 0.01) discard;
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.28) discard;
            vec3 col = mix(uLeafMid, uLeafLight, clamp(vSeed * 0.55 + vFlip * 0.55, 0.0, 1.0));
            gl_FragColor = vec4(col * (0.88 + tex.r * 0.2), tex.a * vAlpha * 0.90);
          }
        `
		});
		disposableMats.push(microMat);
		const microInst = new THREE.InstancedMesh(microGeo, microMat, microCount);
		microInst.name = "Layer08_MicroLeafSlivers";
		microInst.frustumCulled = false;
		root.add(microInst);
		function buildWindRibbon(pts, halfW, ribbonIdx) {
			const curve = new THREE.CatmullRomCurve3(pts);
			const segs = 42;
			const pos = /* @__PURE__ */ new Float32Array(258);
			const nrm = /* @__PURE__ */ new Float32Array(258);
			const uvs = /* @__PURE__ */ new Float32Array(172);
			const extras = /* @__PURE__ */ new Float32Array(344);
			const indices = [];
			const p = new THREE.Vector3();
			const tang = new THREE.Vector3();
			const up = new THREE.Vector3(0, 1, 0);
			const side = new THREE.Vector3();
			for (let i = 0; i <= segs; i++) {
				const t = i / segs;
				curve.getPointAt(t, p);
				curve.getTangentAt(t, tang);
				side.crossVectors(tang, up).normalize();
				if (side.lengthSq() < .01) side.set(0, 0, 1);
				const w = halfW * Math.pow(Math.sin(t * Math.PI), 1.15);
				const v0 = i * 2;
				const v1 = i * 2 + 1;
				pos[v0 * 3 + 0] = p.x + side.x * w * .35;
				pos[v0 * 3 + 1] = p.y + w;
				pos[v0 * 3 + 2] = p.z + side.z * w * .35;
				pos[v1 * 3 + 0] = p.x - side.x * w * .35;
				pos[v1 * 3 + 1] = p.y - w;
				pos[v1 * 3 + 2] = p.z - side.z * w * .35;
				nrm[v0 * 3 + 1] = 1;
				nrm[v1 * 3 + 1] = 1;
				uvs[v0 * 2 + 0] = t;
				uvs[v0 * 2 + 1] = 0;
				uvs[v1 * 2 + 0] = t;
				uvs[v1 * 2 + 1] = 1;
				extras[v0 * 4 + 0] = ribbonIdx;
				extras[v1 * 4 + 0] = ribbonIdx;
				if (i < segs) {
					indices.push(v0, v1, v0 + 2);
					indices.push(v1, v1 + 2, v0 + 2);
				}
			}
			const geo = new THREE.BufferGeometry();
			geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
			geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
			geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
			geo.setAttribute("aExtra", new THREE.BufferAttribute(extras, 4));
			geo.setIndex(indices);
			return geo;
		}
		const ribbonGeo = mergeIndexedGeometries([
			buildWindRibbon([
				new THREE.Vector3(-3.3, 5.1, .35),
				new THREE.Vector3(-1.9, 6.45, 1.05),
				new THREE.Vector3(.35, 7.15, .85),
				new THREE.Vector3(2.35, 6.2, .3),
				new THREE.Vector3(3.65, 4.75, -.35)
			], .34, 0),
			buildWindRibbon([
				new THREE.Vector3(-3.1, 3.6, -.35),
				new THREE.Vector3(-1.6, 2.75, .85),
				new THREE.Vector3(.75, 3.35, 1.15),
				new THREE.Vector3(2.45, 3.85, .65),
				new THREE.Vector3(3.75, 2.35, -.25)
			], .3, 1),
			buildWindRibbon([
				new THREE.Vector3(-2.4, 6.8, -.65),
				new THREE.Vector3(-.2, 7.35, .35),
				new THREE.Vector3(2.1, 6.55, -.15),
				new THREE.Vector3(3.6, 5.45, -.7)
			], .26, 2)
		]);
		const ribbonMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uBrushMap: { value: windBrushTex } }),
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			vertexShader: `
          uniform float uTime;
          uniform float uCycle;
          attribute vec4 aExtra;
          varying vec2 vUv;
          varying float vRibbonIdx;
          void main() {
            vUv = uv;
            vRibbonIdx = aExtra.x;
            float wBase = 6.2831853 / uCycle;
            vec3 pos = position;
            pos.y += sin(uv.x * 9.0 - uTime * wBase * 6.0 + vRibbonIdx * 2.0) * 0.12;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
			fragmentShader: `
          uniform sampler2D uBrushMap;
          uniform float uTime;
          uniform float uCycle;
          uniform float uGust;
          uniform float uRibbonOpacity;
          uniform float uBgLightness;
          uniform vec3 uGlowColor;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uLeafShadow;
          varying vec2 vUv;
          varying float vRibbonIdx;
          void main() {
            float head = fract((uTime / uCycle) * 4.0 - 0.52 - vRibbonIdx * 0.16);
            float dist = vUv.x - head;
            float packet = smoothstep(-0.62, -0.08, dist) * (1.0 - smoothstep(0.0, 0.20, dist));
            vec2 scrollUv = vec2(vUv.x * 1.2 - (uTime / uCycle) * 5.0, vUv.y);
            float brush = texture2D(uBrushMap, scrollUv).a;
            float envFade = pow(sin(vUv.x * 3.14159), 1.1) * sin(vUv.y * 3.14159);

            float bgBoost = 1.0 + 0.35 * uBgLightness;
            float alpha = clamp(brush * packet * envFade * (0.24 + 0.76 * uGust) * 0.90 * uRibbonOpacity * bgBoost, 0.0, 0.86);
            if (alpha < 0.01) discard;

            float core = smoothstep(0.45, 0.92, brush);
            vec3 darkBgCol = mix(mix(uLeafMid, uLeafLight, 0.55), uGlowColor, core * 0.65);
            vec3 lightBgCol = mix(uLeafShadow, uLeafMid, 0.45 + core * 0.25);
            gl_FragColor = vec4(mix(darkBgCol, lightBgCol, uBgLightness), alpha);
          }
        `
		});
		disposableMats.push(ribbonMat);
		const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
		ribbonMesh.name = "Layer09_WindBrushRibbons";
		root.add(ribbonMesh);
		const puffCount = 20;
		const puffGeo = new THREE.PlaneGeometry(1.55, .85);
		disposableGeos.push(puffGeo);
		const puffOrigin = /* @__PURE__ */ new Float32Array(60);
		const puffParam = /* @__PURE__ */ new Float32Array(80);
		for (let i = 0; i < puffCount; i++) {
			const cl = canopyClusters[i % canopyClusters.length];
			puffOrigin[i * 3 + 0] = cl.center.x + (.25 + rand() * .75) * cl.radii.x;
			puffOrigin[i * 3 + 1] = cl.center.y + (rand() - .5) * cl.radii.y * .8;
			puffOrigin[i * 3 + 2] = cl.center.z + (rand() - .5) * cl.radii.z * .5;
			puffParam[i * 4 + 0] = 1.85 + rand() * 2.2;
			puffParam[i * 4 + 1] = 1.9 + rand() * 1.2;
			puffParam[i * 4 + 2] = rand();
			puffParam[i * 4 + 3] = .72 + rand() * .6;
		}
		puffGeo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(puffOrigin, 3));
		puffGeo.setAttribute("aParam", new THREE.InstancedBufferAttribute(puffParam, 4));
		const puffMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uWispMap: { value: pigmentWispTex } }),
			transparent: true,
			depthWrite: false,
			vertexShader: `
          uniform float uTime;
          uniform float uWindStrength;
          uniform float uCycle;
          attribute vec3 aOrigin;
          attribute vec4 aParam;
          varying vec2 vUv;
          varying float vAlpha;
          varying float vSeed;
          void main() {
            vUv = uv;
            vSeed = aParam.z;
            float localT = mod(uTime - aParam.x + uCycle, uCycle);
            float age = localT / aParam.y;
            if (age < 0.0 || age > 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            vAlpha = sin(age * 3.14159) * 0.34 * clamp(uWindStrength, 0.25, 1.5);
            vec3 center = aOrigin + vec3(age * 1.85 * uWindStrength, age * 0.10 - age * age * 0.32, 0.0);
            float sc = aParam.w * (0.62 + age * 0.85);
            // Slight downward wind tilt on elongated wisp
            float ang = -0.18 + (aParam.z - 0.5) * 0.24;
            float c = cos(ang), s = sin(ang);
            vec2 p = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * sc;
            vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
            mvCenter.xy += p;
            gl_Position = projectionMatrix * mvCenter;
          }
        `,
			fragmentShader: `
          uniform sampler2D uWispMap;
          uniform float uBgLightness;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uGlowColor;
          varying vec2 vUv;
          varying float vAlpha;
          varying float vSeed;
          void main() {
            if (vAlpha <= 0.005) discard;
            vec4 tex = texture2D(uWispMap, vUv);
            vec3 darkCol = mix(uLeafLight, uGlowColor, 0.42 + 0.22 * vSeed);
            vec3 lightCol = mix(uLeafMid, uLeafLight, 0.35);
            gl_FragColor = vec4(mix(darkCol, lightCol, uBgLightness), tex.a * vAlpha);
          }
        `
		});
		disposableMats.push(puffMat);
		const puffInst = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
		puffInst.name = "Layer10_WatercolorPigmentWisps";
		puffInst.frustumCulled = false;
		root.add(puffInst);
		const moteCount = 86;
		const motePos = /* @__PURE__ */ new Float32Array(258);
		const moteSeed = /* @__PURE__ */ new Float32Array(258);
		for (let i = 0; i < moteCount; i++) {
			const cl = canopyClusters[i % canopyClusters.length];
			motePos[i * 3 + 0] = cl.center.x + (rand() - .5) * cl.radii.x * 2.5;
			motePos[i * 3 + 1] = Math.max(.9, cl.center.y + (rand() - .5) * cl.radii.y * 2.2);
			motePos[i * 3 + 2] = cl.center.z + (rand() - .5) * cl.radii.z * 2.2;
			moteSeed[i * 3 + 0] = rand() * 6.28318;
			moteSeed[i * 3 + 1] = 1 + Math.floor(rand() * 2);
			moteSeed[i * 3 + 2] = rand();
		}
		const moteGeo = new THREE.BufferGeometry();
		moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
		moteGeo.setAttribute("aSeed", new THREE.BufferAttribute(moteSeed, 3));
		disposableGeos.push(moteGeo);
		const moteMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			transparent: true,
			depthWrite: false,
			blending: THREE.NormalBlending,
			vertexShader: `
          uniform float uTime;
          uniform float uCycle;
          uniform float uGust;
          uniform float uWindStrength;
          uniform float uGlowIntensity;
          attribute vec3 aSeed;
          varying float vAlpha;
          void main() {
            float wBase = 6.2831853 / uCycle;
            float harm = aSeed.y;
            vec3 p = position;
            p.x += sin(uTime * wBase * harm + aSeed.x) * 0.25 + uGust * 0.65 * uWindStrength * aSeed.z;
            p.y += cos(uTime * wBase * harm + aSeed.x) * 0.22;
            p.z += sin(uTime * wBase * harm + aSeed.x * 1.3) * 0.20;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float baseSize = (19.0 + 22.0 * aSeed.z) * (0.68 + 0.52 * uGlowIntensity);
            gl_PointSize = clamp(baseSize / max(1.0, -mv.z) * 5.2, 2.8, 22.0);
            vAlpha = (0.38 + 0.62 * (0.5 + 0.5 * sin(uTime * wBase * 3.0 + aSeed.x))) * (0.32 + 0.68 * uGlowIntensity);
          }
        `,
			fragmentShader: `
          uniform vec3 uGlowColor;
          uniform float uBgLightness;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float core = exp(-d * d * 7.5);
            float halo = exp(-d * d * 2.1) * 0.48;
            vec3 darkCol = mix(uGlowColor, vec3(1.0, 1.0, 0.92), core * 0.58);
            vec3 lightCol = mix(vec3(0.72, 0.76, 0.22), vec3(0.94, 0.86, 0.32), core * 0.75);
            vec3 col = mix(darkCol, lightCol, uBgLightness);
            gl_FragColor = vec4(col, clamp((core + halo) * vAlpha * 0.85, 0.0, 0.92));
          }
        `
		});
		disposableMats.push(moteMat);
		const motePoints = new THREE.Points(moteGeo, moteMat);
		motePoints.name = "Layer11_SunDappledMotes";
		root.add(motePoints);
		function buildLightVeil(x, y, z, w, h, rotZ, veilId) {
			const g = new THREE.PlaneGeometry(w, h, 1, 1);
			g.rotateZ(rotZ);
			g.translate(x, y, z);
			const count = g.attributes.position.count;
			const extras = new Float32Array(count * 4);
			for (let i = 0; i < count; i++) extras[i * 4 + 0] = veilId;
			g.setAttribute("aExtra", new THREE.BufferAttribute(extras, 4));
			return g;
		}
		function buildSideLightVeil(x, y, z, w, h, rotX, veilId) {
			const g = new THREE.PlaneGeometry(w, h, 1, 1);
			g.rotateY(Math.PI / 2);
			g.rotateX(rotX);
			g.translate(x, y, z);
			const count = g.attributes.position.count;
			const extras = new Float32Array(count * 4);
			for (let i = 0; i < count; i++) extras[i * 4 + 0] = veilId;
			g.setAttribute("aExtra", new THREE.BufferAttribute(extras, 4));
			return g;
		}
		const veilGeo = mergeIndexedGeometries([
			buildLightVeil(.72, 5.25, .85, 1.15, 4.6, -.52, 0),
			buildLightVeil(1.48, 4.3, .55, 1, 4, -.54, 1),
			buildLightVeil(-.32, 4.8, .9, .92, 3.7, -.48, 2),
			buildSideLightVeil(.65, 5.1, .45, 1.1, 4.4, .48, 3),
			buildSideLightVeil(-.45, 4.65, -.55, .95, 3.8, .44, 4)
		]);
		const veilMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			blending: THREE.NormalBlending,
			vertexShader: `
          attribute vec4 aExtra;
          varying vec2 vUv;
          varying float vId;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vId = aExtra.x;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
			fragmentShader: `
          uniform float uTime;
          uniform float uCycle;
          uniform float uGlowIntensity;
          uniform float uBgLightness;
          uniform vec3 uGlowColor;
          varying vec2 vUv;
          varying float vId;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec3 V = normalize(cameraPosition - vWorldPos);
            float viewFade = pow(abs(dot(normalize(vWorldNormal), V)), 1.4);
            float wBase = 6.2831853 / uCycle;
            float horiz = sin(vUv.x * 3.14159);
            float rays = 0.65 + 0.35 * sin(vUv.x * 15.70796 + vId * 1.4);
            float vert = smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.58, 1.0, vUv.y));
            float pulse = 0.74 + 0.26 * sin(uTime * wBase * 2.0 + vId * 2.1);

            float a = horiz * horiz * rays * vert * pulse * viewFade * 0.30 * (0.42 + 0.58 * uGlowIntensity);
            if (a < 0.004) discard;
            vec3 col = mix(uGlowColor, vec3(0.90, 0.82, 0.38), uBgLightness * 0.78);
            gl_FragColor = vec4(col, a);
          }
        `
		});
		disposableMats.push(veilMat);
		const veilMesh = new THREE.Mesh(veilGeo, veilMat);
		veilMesh.name = "Layer12_DappledLightVeils";
		root.add(veilMesh);
		const dewCount = 26;
		const dewGeo = new THREE.PlaneGeometry(.044, .16, 1, 1);
		disposableGeos.push(dewGeo);
		const dewOrigin = /* @__PURE__ */ new Float32Array(78);
		const dewParam = /* @__PURE__ */ new Float32Array(104);
		for (let i = 0; i < dewCount; i++) {
			const cl = canopyClusters[i % canopyClusters.length];
			dewOrigin[i * 3 + 0] = cl.center.x + (rand() - .5) * cl.radii.x * 1.3;
			dewOrigin[i * 3 + 1] = cl.center.y - cl.radii.y * (.35 + rand() * .45);
			dewOrigin[i * 3 + 2] = cl.center.z + (rand() - .5) * cl.radii.z * 1.1;
			dewParam[i * 4 + 0] = 2.15 + rand() * 1.35;
			dewParam[i * 4 + 1] = .82 + rand() * .42;
			dewParam[i * 4 + 2] = rand();
			dewParam[i * 4 + 3] = .78 + rand() * .48;
		}
		dewGeo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(dewOrigin, 3));
		dewGeo.setAttribute("aParam", new THREE.InstancedBufferAttribute(dewParam, 4));
		const dewMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			transparent: true,
			depthWrite: false,
			vertexShader: `
          uniform float uTime;
          uniform float uWindStrength;
          uniform float uCycle;
          attribute vec3 aOrigin;
          attribute vec4 aParam;
          varying vec2 vUv;
          varying float vAlpha;
          void main() {
            vUv = uv;
            float localT = mod(uTime - aParam.x + uCycle, uCycle);
            float age = localT / aParam.y;
            if (age < 0.0 || age > 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            vec3 center = aOrigin + vec3(0.85 * age * uWindStrength, -4.6 * age * age, 0.0);
            float groundFade = smoothstep(0.15, 0.55, center.y);
            vAlpha = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.70, 1.0, age)) * groundFade;

            vec3 velWorld = vec3(0.85 * uWindStrength, -9.2 * max(age, 0.08), 0.0);
            vec2 velView = normalize((viewMatrix * vec4(velWorld, 0.0)).xy);
            vec2 upAxis = -velView;
            vec2 rightAxis = vec2(upAxis.y, -upAxis.x);

            vec4 mv = modelViewMatrix * vec4(center, 1.0);
            mv.xy += (rightAxis * position.x + upAxis * position.y) * aParam.w;
            gl_Position = projectionMatrix * mv;
          }
        `,
			fragmentShader: `
          uniform vec3 uGlowColor;
          uniform float uBgLightness;
          varying vec2 vUv;
          varying float vAlpha;
          void main() {
            if (vAlpha <= 0.01) discard;
            float dx = (vUv.x - 0.5) * 2.0;
            float head = exp(-(dx * dx * 6.0 + pow((vUv.y - 0.24) * 3.8, 2.0)));
            float tail = exp(-(dx * dx * 9.0 + pow((vUv.y - 0.52) * 1.9, 2.0))) * 0.45;
            float a = (head + tail) * vAlpha * mix(0.68, 0.42, uBgLightness);
            if (a < 0.01) discard;
            vec3 darkCol = mix(vec3(0.80, 0.98, 0.92), uGlowColor, 0.35);
            vec3 lightCol = vec3(0.42, 0.68, 0.62);
            gl_FragColor = vec4(mix(darkCol, lightCol, uBgLightness), a);
          }
        `
		});
		disposableMats.push(dewMat);
		const dewInst = new THREE.InstancedMesh(dewGeo, dewMat, dewCount);
		dewInst.name = "Layer13_DewDropletStreaks";
		dewInst.frustumCulled = false;
		root.add(dewInst);
		const bouquetCount = 70;
		const fringeCount = 210;
		const fringeGeo = new THREE.PlaneGeometry(.24, .14, 1, 1);
		disposableGeos.push(fringeGeo);
		const fringeNorm = /* @__PURE__ */ new Float32Array(630);
		const fringeMeta = /* @__PURE__ */ new Float32Array(840);
		const fringeMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uMap: { value: singleLeafTex } }),
			side: THREE.DoubleSide,
			transparent: false,
			vertexShader: `
          uniform float uTime;
          uniform float uCycle;
          uniform float uCanopyBend;
          uniform float uWindStrength;
          uniform float uFlutter;
          attribute vec3 aClusterNormal;
          attribute vec4 aCardMeta;
          varying vec2 vUv;
          varying vec3 vClusterNormal;
          varying vec4 vCardMeta;
          void main() {
            vUv = uv;
            vClusterNormal = aClusterNormal;
            vCardMeta = aCardMeta;
            vec4 instLocal = instanceMatrix * vec4(position, 1.0);
            float hNorm = clamp(instLocal.y / 7.4, 0.0, 1.0);
            float bend = hNorm * hNorm * uCanopyBend * uWindStrength;
            float ph = aCardMeta.y;
            float wBase = 6.2831853 / uCycle;
            instLocal.x += bend * 0.88 + sin(uTime * wBase * 12.0 + ph) * 0.075 * (0.25 + uFlutter);
            instLocal.y -= abs(bend) * hNorm * 0.12 - cos(uTime * wBase * 10.0 + ph) * 0.03 * uFlutter;
            instLocal.z += bend * 0.13;
            gl_Position = projectionMatrix * modelViewMatrix * instLocal;
          }
        `,
			fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uLightDir;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uLeafShadow;
          varying vec2 vUv;
          varying vec3 vClusterNormal;
          varying vec4 vCardMeta;
          void main() {
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.38) discard;
            float ndl = dot(normalize(vClusterNormal), normalize(uLightDir)) * 0.44 + 0.48 + vCardMeta.x;
            vec3 col = mix(uLeafShadow, uLeafMid, smoothstep(0.10, 0.52, ndl));
            col = mix(col, uLeafLight, smoothstep(0.54, 0.88, ndl));
            gl_FragColor = vec4(col * (0.86 + tex.r * 0.20), 1.0);
          }
        `
		});
		disposableMats.push(fringeMat);
		const fringeInst = new THREE.InstancedMesh(fringeGeo, fringeMat, fringeCount);
		fringeInst.name = "Layer14_OuterFringeLeafBouquets";
		fringeInst.frustumCulled = false;
		let fIdx = 0;
		for (let b = 0; b < bouquetCount; b++) {
			const cl = canopyClusters[b % 8];
			const u = rand();
			const phi = Math.acos(1 - 2 * u);
			const theta = rand() * Math.PI * 2;
			tmpDir.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
			const rBase = .94 + rand() * .14;
			const bx = cl.center.x + tmpDir.x * cl.radii.x * rBase;
			const by = cl.center.y + tmpDir.y * cl.radii.y * rBase;
			const bz = cl.center.z + tmpDir.z * cl.radii.z * rBase;
			const bPhase = cl.phase + rand() * 6.28318;
			const softN = tmpDir.clone().add(new THREE.Vector3(.08, .16, .08)).normalize();
			for (let k = -1; k <= 1; k++) {
				const spread = k * .12;
				tmpPos.set(bx + tmpDir.x * (k === 0 ? .08 : 0) - tmpDir.y * spread, by + tmpDir.y * (k === 0 ? .08 : 0) + tmpDir.x * spread, bz + (rand() - .5) * .08);
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + tmpDir.y, tmpPos.z + tmpDir.z);
				dummy.rotateZ(Math.atan2(tmpDir.y, tmpDir.x) + k * .35 + (rand() - .5) * .25);
				const sc = (.72 + rand() * .52) * (k === 0 ? 1.12 : .92);
				dummy.scale.set(sc, sc, sc);
				dummy.updateMatrix();
				fringeInst.setMatrixAt(fIdx, dummy.matrix);
				fringeNorm[fIdx * 3 + 0] = softN.x;
				fringeNorm[fIdx * 3 + 1] = softN.y;
				fringeNorm[fIdx * 3 + 2] = softN.z;
				fringeMeta[fIdx * 4 + 0] = cl.shadeBias;
				fringeMeta[fIdx * 4 + 1] = bPhase;
				fIdx++;
			}
		}
		fringeGeo.setAttribute("aClusterNormal", new THREE.InstancedBufferAttribute(fringeNorm, 3));
		fringeGeo.setAttribute("aCardMeta", new THREE.InstancedBufferAttribute(fringeMeta, 4));
		fringeInst.instanceMatrix.needsUpdate = true;
		root.add(fringeInst);
		function buildVortexWash(xBase, yTop, yBot, rad, turns, id) {
			const pts = [];
			const steps = 32;
			for (let i = 0; i <= steps; i++) {
				const t = i / steps;
				const ang = t * Math.PI * 2 * turns + id * 2.2;
				const r = rad * (.42 + .68 * t);
				pts.push(new THREE.Vector3(xBase + t * 1.65 + Math.cos(ang) * r, THREE.MathUtils.lerp(yTop, yBot, t), Math.sin(ang) * r));
			}
			return buildWindRibbon(pts, .25, id);
		}
		const vortexGeo = mergeIndexedGeometries([buildVortexWash(1.35, 4.1, .85, .52, 1.15, 0), buildVortexWash(.75, 3.3, .65, .58, 1.05, 1)]);
		const vortexMat = new THREE.ShaderMaterial({
			uniforms: Object.assign({}, sharedUniforms, { uBrushMap: { value: windBrushTex } }),
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			vertexShader: `
          attribute vec4 aExtra;
          varying vec2 vUv;
          varying float vId;
          void main() {
            vUv = uv;
            vId = aExtra.x;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
			fragmentShader: `
          uniform sampler2D uBrushMap;
          uniform float uTime;
          uniform float uCycle;
          uniform float uRibbonOpacity;
          uniform float uBgLightness;
          uniform vec3 uLeafLight;
          uniform vec3 uLeafMid;
          uniform vec3 uLeafShadow;
          uniform vec3 uGlowColor;
          varying vec2 vUv;
          varying float vId;
          void main() {
            float windowA = smoothstep(2.9, 4.0, uTime) * (1.0 - smoothstep(6.6, 8.2, uTime));
            float brush = texture2D(uBrushMap, vec2(vUv.x * 1.2 - (uTime / uCycle) * 4.0, vUv.y)).a;
            float env = sin(vUv.x * 3.14159) * pow(sin(vUv.y * 3.14159), 1.2);
            float a = clamp(brush * env * windowA * 0.72 * uRibbonOpacity * (1.0 + 0.30 * uBgLightness), 0.0, 0.80);
            if (a < 0.01) discard;
            vec3 darkCol = mix(uLeafLight, uGlowColor, 0.52);
            vec3 lightCol = mix(uLeafShadow, uLeafMid, 0.52);
            gl_FragColor = vec4(mix(darkCol, lightCol, uBgLightness), a);
          }
        `
		});
		disposableMats.push(vortexMat);
		const vortexMesh = new THREE.Mesh(vortexGeo, vortexMat);
		vortexMesh.name = "Layer15_DowndraftWatercolorSwirls";
		root.add(vortexMesh);
		function evaluateGustEnvelope(t) {
			return THREE.MathUtils.smoothstep(t, 1.4, 2.75) * (1 - THREE.MathUtils.smoothstep(t, 4.1, 6.8));
		}
		function evaluateTrunkBend(t) {
			const ambient = Math.sin(t / cfg.cycleDuration * Math.PI * 2) * .1;
			const gust = evaluateGustEnvelope(t);
			const rebound = Math.exp(-Math.max(0, t - 5.1) * 1.15) * Math.sin(Math.max(0, t - 5.1) * 3.8) * THREE.MathUtils.smoothstep(t, 5.1, 5.5) * (1 - THREE.MathUtils.smoothstep(t, 8.5, 9.8)) * -.36;
			return ambient + gust * 1.18 + rebound;
		}
		function setTime(t) {
			const cycle = cfg.cycleDuration;
			const ct = (t % cycle + cycle) % cycle;
			const ctLag = ((ct - .24 * cfg.swayLag) % cycle + cycle) % cycle;
			const gust = evaluateGustEnvelope(ct);
			const trunkBend = evaluateTrunkBend(ct);
			const canopyBend = evaluateTrunkBend(ctLag) * 1.14;
			const flutter = .16 + gust * 1.12 + Math.abs(canopyBend - trunkBend) * 1.45;
			sharedUniforms.uTime.value = ct;
			sharedUniforms.uGust.value = gust;
			sharedUniforms.uBend.value = trunkBend;
			sharedUniforms.uCanopyBend.value = canopyBend;
			sharedUniforms.uFlutter.value = flutter;
		}
		function setParams(partial) {
			Object.assign(cfg, partial);
			if (partial.leafLightColor) sharedUniforms.uLeafLight.value.set(partial.leafLightColor);
			if (partial.leafMidColor) sharedUniforms.uLeafMid.value.set(partial.leafMidColor);
			if (partial.leafShadowColor) sharedUniforms.uLeafShadow.value.set(partial.leafShadowColor);
			if (partial.barkColor) sharedUniforms.uBarkColor.value.set(partial.barkColor);
			if (partial.barkWhiteColor) sharedUniforms.uBarkWhite.value.set(partial.barkWhiteColor);
			if (partial.glowColor) sharedUniforms.uGlowColor.value.set(partial.glowColor);
			if (partial.windStrength !== void 0) sharedUniforms.uWindStrength.value = partial.windStrength;
			if (partial.grainStrength !== void 0) sharedUniforms.uGrain.value = partial.grainStrength;
			if (partial.glowIntensity !== void 0) sharedUniforms.uGlowIntensity.value = partial.glowIntensity;
			if (partial.ribbonOpacity !== void 0) sharedUniforms.uRibbonOpacity.value = partial.ribbonOpacity;
			if (partial.bgLightness !== void 0) sharedUniforms.uBgLightness.value = partial.bgLightness;
			if (partial.leafDensity !== void 0) heroLeafUniforms.uDensity.value = partial.leafDensity;
		}
		function dispose() {
			for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
			for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
			for (let i = 0; i < disposableTexs.length; i++) disposableTexs[i].dispose();
		}
		setTime(3.1);
		return {
			group: root,
			setTime,
			setParams,
			dispose,
			cycleDuration: cfg.cycleDuration,
			layerCount: 14
		};
	}

//#endregion
//#region src/objects/watercolor-tree-spec.js
/** @typedef {{key:string,label:string,en:string,type?:string,min?:number,max?:number,step?:number,default:number|string}} Control */
	/** @returns {Control} */
	const color = (key, label, en, value) => ({
		key,
		label,
		en,
		type: "color",
		default: value
	});
	/** @returns {Control} */
	const range = (key, label, en, min, max, value) => ({
		key,
		label,
		en,
		min,
		max,
		step: .05,
		default: value
	});
	const watercolorTreeSpec = {
		model: "watercolor-tree",
		zh: "水彩樹 1",
		english: "Watercolor Tree 1",
		category: "plants",
		description: {
			zh: "一棵水彩風的綠樹，枝葉隨風擺動，落葉在樹旁打轉，適合放在森林和庭院。",
			en: "A green watercolor tree with swaying branches and swirling leaves, for forests and gardens."
		},
		colors: [
			"#84c960",
			"#4a5545",
			"#4e9657"
		],
		weapon: false,
		plant: true,
		materialFamily: "watercolor-tree",
		builderSource: "watercolor-tree",
		controls: [
			color("leafLightColor", "亮葉顏色", "Light leaf color", "#84c960"),
			color("leafMidColor", "葉片顏色", "Leaf color", "#4e9657"),
			color("leafShadowColor", "暗葉顏色", "Shadow leaf color", "#264a44"),
			color("barkColor", "樹皮顏色", "Bark color", "#4a5545"),
			color("barkWhiteColor", "淺樹皮顏色", "Pale bark color", "#e6ebe3"),
			color("glowColor", "微光顏色", "Glint color", "#c8f285"),
			range("windStrength", "風力", "Wind strength", 0, 2, 1),
			range("leafDensity", "飄葉密度", "Drifting leaf density", 0, 1, 1),
			range("swayLag", "枝葉擺動延遲", "Sway delay", 0, 2, 1),
			range("grainStrength", "紙紋強度", "Paper grain", 0, 1, .8),
			range("glowIntensity", "微光強度", "Glint intensity", 0, 1, .52),
			range("ribbonOpacity", "風痕濃淡", "Wind trail opacity", 0, 1, 1)
		]
	};

//#endregion
//#region src/objects/stats.js
	function countObjectTriangles(group) {
		let total = 0;
		group.traverse((o) => {
			if (!o.isMesh || o.userData.previewHelper || o.userData.objectEffect) return;
			const g = o.geometry, available = g.index?.count ?? g.attributes.position.count;
			const start = Math.min(available, g.drawRange.start), count = Math.min(available - start, g.drawRange.count);
			total += Math.floor(count / 3) * (o.isInstancedMesh ? o.count : 1);
		});
		return total;
	}

//#endregion
//#region src/objects/watercolor-tree.js
	const startTime = 3.1;
	function createWatercolorTree(THREE, options = {}) {
		const settings = {};
		function apply(values) {
			for (const c of watercolorTreeSpec.controls) {
				const v = values[c.key];
				if (c.type === "color") {
					if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) settings[c.key] = v;
				} else if (Number.isFinite(v)) settings[c.key] = Math.min(c.max, Math.max(c.min, v));
			}
		}
		apply(Object.fromEntries(watercolorTreeSpec.controls.map((c) => [c.key, c.default])));
		apply(options);
		const initial = { ...settings }, asset = createWatercolorTreeVFX(THREE, settings);
		const group = new THREE.Group();
		group.name = watercolorTreeSpec.model;
		group.userData = {
			units: "meters",
			origin: "base-center"
		};
		group.add(asset.group);
		asset.group.position.set(-.05, .04, 0);
		const materials = [...new Set(asset.group.children.map((o) => o.material))];
		for (const o of asset.group.children) {
			const layer = Number(o.name.slice(5, 7));
			if (layer >= 7 && layer !== 14) o.userData.objectEffect = true;
		}
		group.updateMatrixWorld(true);
		const modelBounds = new THREE.Box3();
		for (const o of asset.group.children) if (!o.userData.objectEffect) modelBounds.expandByObject(o);
		const stats = Object.freeze({ triangles: countObjectTriangles(group) });
		let time = startTime, disposed = false;
		function setTime(seconds) {
			if (disposed || !Number.isFinite(seconds)) return;
			const cycle = asset.cycleDuration;
			time = (seconds % cycle + cycle) % cycle;
			asset.setTime(time);
		}
		function setOptions(values = {}) {
			if (!disposed) {
				apply(values);
				asset.setParams(settings);
			}
		}
		return {
			group,
			materials,
			modelBounds,
			stats,
			cycleDuration: asset.cycleDuration,
			setTime,
			setOptions,
			get settings() {
				return { ...settings };
			},
			update(dt) {
				if (Number.isFinite(dt) && dt > 0) setTime(time + dt);
			},
			reset() {
				if (!disposed) {
					setOptions(initial);
					setTime(startTime);
				}
			},
			dispose() {
				if (disposed) return;
				disposed = true;
				group.removeFromParent();
				asset.group.traverse((o) => {
					if (o.isInstancedMesh) o.dispose();
				});
				asset.dispose();
				group.clear();
			}
		};
	}

//#endregion
//#region src/objects/scifi-material.js
	const sciFiEnvironments = /* @__PURE__ */ new WeakMap();
	function createSciFiEnvironment(renderer) {
		let entry = sciFiEnvironments.get(renderer);
		if (!entry) {
			const width = 256, height = 128, data = new Float32Array(width * height * 4);
			for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
				const u = (x + .5) / width, v = (y + .5) / height, sky = .16 + .28 * Math.sin(v * Math.PI), i = (y * width + x) * 4;
				const softbox = (cx, cy, w, h) => Math.max(0, 1 - Math.pow(Math.abs(u - cx) / w, 10)) * Math.max(0, 1 - Math.pow(Math.abs(v - cy) / h, 10));
				const key = softbox(.2, .34, .07, .21) * 3.8, fill = softbox(.69, .4, .12, .13) * 2.1, rim = softbox(.92, .37, .025, .24) * 3;
				data[i] = sky + key + fill * .82 + rim;
				data[i + 1] = sky + key * .97 + fill * .92 + rim * .91;
				data[i + 2] = sky + key * .9 + fill + rim * .78;
				data[i + 3] = 1;
			}
			const source = new three$1.DataTexture(data, width, height, three$1.RGBAFormat, three$1.FloatType);
			source.mapping = three$1.EquirectangularReflectionMapping;
			source.needsUpdate = true;
			const saved = {
				target: renderer.getRenderTarget(),
				face: renderer.getActiveCubeFace(),
				mip: renderer.getActiveMipmapLevel(),
				viewport: renderer.getViewport(new three$1.Vector4()),
				scissor: renderer.getScissor(new three$1.Vector4()),
				test: renderer.getScissorTest(),
				auto: renderer.autoClear
			};
			const pmrem = new three$1.PMREMGenerator(renderer);
			let target;
			try {
				target = pmrem.fromEquirectangular(source);
			} finally {
				source.dispose();
				pmrem.dispose();
				renderer.setRenderTarget(saved.target, saved.face, saved.mip);
				renderer.setViewport(saved.viewport);
				renderer.setScissor(saved.scissor);
				renderer.setScissorTest(saved.test);
				renderer.autoClear = saved.auto;
			}
			entry = {
				target,
				refs: 0
			};
			sciFiEnvironments.set(renderer, entry);
		}
		entry.refs++;
		let released = false;
		return {
			texture: entry.target.texture,
			dispose() {
				if (released) return;
				released = true;
				if (--entry.refs === 0) {
					entry.target.dispose();
					sciFiEnvironments.delete(renderer);
				}
			}
		};
	}

//#endregion
//#region src/objects/demo.js
	function buildObjectDemo(T, spec, renderer, options, createObject) {
		const object = createObject(spec, options), scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, .01, 100);
		const authoredTree = spec.materialFamily === "watercolor-tree", spreadingTree = spec.model === "watercolor-tree-v4";
		scene.background = new T.Color(authoredTree ? "#1b2320" : "#e4e0d6");
		scene.add(object.group);
		const environment = spec.materialFamily === "scifi" ? createSciFiEnvironment(renderer) : null;
		if (environment) scene.environment = environment.texture;
		const light = new T.DirectionalLight("#fff4df", 2.5);
		light.position.set(-3, 6, 5);
		scene.add(light, light.target);
		scene.add(new T.HemisphereLight("#eff6ff", "#a19383", 2));
		const baseline = authoredTree ? [] : object.createBaseline?.() ?? object.materials.map((m) => new T.MeshStandardMaterial({
			color: m.color,
			roughness: 1,
			vertexColors: m.vertexColors
		}));
		let width = 640, height = 440, time = 0, turn = 0, disposed = false;
		let motion = {
			rotate: true,
			wind: !!spec.plant,
			fire: true
		};
		const settings = {
			...object.settings,
			...Object.fromEntries((spec.controls ?? []).filter((c) => c.type !== "color").map((c) => [c.key, options?.[c.key] ?? c.default]))
		};
		object.group.updateMatrixWorld(true);
		const bounds = object.animationBounds?.clone() ?? object.modelBounds?.clone() ?? new T.Box3().setFromObject(object.group), center = bounds.getCenter(new T.Vector3());
		let radius = 0;
		const point = new T.Vector3();
		object.group.traverse((o) => {
			if (!o.isMesh || o.userData.objectEffect || o.userData.previewHelper) return;
			const p = o.geometry.attributes.position;
			for (let i = 0; i < p.count; i++) {
				point.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
				radius = Math.max(radius, point.distanceTo(center));
			}
		});
		radius += spec.plant ? .18 : 0;
		if (object.animationBounds) radius = Math.max(radius, bounds.getBoundingSphere(new T.Sphere()).radius);
		const baseCenter = center.clone(), orbitTarget = baseCenter.clone();
		const initialDirection = new T.Vector3(3, spreadingTree ? 1.15 : 2, 4).normalize(), framingDirection = initialDirection.clone();
		let distance = 1, fireFraming = false;
		const markerResources = [], markers = [];
		if (object.firePoints) {
			const dot = new T.SphereGeometry(.033, 10, 6), tip = new T.ConeGeometry(.035, .09, 8), line = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, .2)]), material = new T.MeshBasicMaterial({
				color: "#f09034",
				depthWrite: false
			}), lineMaterial = new T.LineBasicMaterial({
				color: "#db7428",
				depthWrite: false
			});
			markerResources.push(dot, tip, line, material, lineMaterial);
			for (const anchor of object.firePoints) {
				const marker = new T.Group();
				marker.name = "preview-marker-" + anchor.name;
				marker.visible = false;
				if (spec.weapon) marker.scale.setScalar(.4);
				const sphere = new T.Mesh(dot, material), cone = new T.Mesh(tip, material);
				cone.rotation.x = Math.PI / 2;
				cone.position.z = .2;
				marker.add(sphere, cone, new T.Line(line, lineMaterial));
				marker.traverse((o) => o.userData.previewHelper = true);
				anchor.add(marker);
				markers.push({
					anchor,
					marker
				});
			}
		}
		function setFirePointMarkers(show, id = "auto") {
			for (const { anchor, marker } of markers) marker.visible = show && (id === "auto" || anchor.name === id);
		}
		function fit() {
			object.group.updateMatrixWorld(true);
			const framed = fireFraming && object.fireBounds ? bounds.clone().union(object.fireBounds).applyMatrix4(object.group.matrixWorld) : null, fitPoints = [];
			if (framed) {
				for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) fitPoints.push(new T.Vector3(x, y, z).applyMatrix4(object.group.matrixWorld));
				for (const anchor of object.firePoints) {
					const start = anchor.getWorldPosition(new T.Vector3()), direction = new T.Vector3(0, 0, 1).applyQuaternion(anchor.getWorldQuaternion(new T.Quaternion()));
					for (const d of [0, object.fireDistance]) {
						const p = start.clone().addScaledVector(direction, d), pad = spec.model === "arc-turret" ? .95 : spec.model === "missile-turret" ? .28 : .21;
						for (const x of [-pad, pad]) for (const y of [-pad, pad]) for (const z of [-pad, pad]) fitPoints.push(p.clone().add(new T.Vector3(x, y, z)));
					}
				}
				framed.setFromPoints(fitPoints);
			}
			const focus = framed ? framed.getCenter(new T.Vector3()) : baseCenter, extent = framed ? framed.getBoundingSphere(new T.Sphere()).radius : radius;
			orbitTarget.copy(focus).multiplyScalar(settings.scale ?? 1);
			distance = extent * (settings.scale === void 0 ? spreadingTree ? 2.05 : 3.3 : 3.8 * Math.max(1, settings.scale / 1.2)) / Math.min(1, camera.aspect);
			if (framed) {
				const right = new T.Vector3().crossVectors(camera.up, framingDirection).normalize(), up = new T.Vector3().crossVectors(framingDirection, right).normalize(), tanV = Math.tan(camera.fov * Math.PI / 360), tanH = tanV * camera.aspect;
				distance = 0;
				for (const point of fitPoints) {
					const v = point.clone().sub(focus);
					distance = Math.max(distance, v.dot(framingDirection) + Math.max(Math.abs(v.dot(up)) / tanV, Math.abs(v.dot(right)) / tanH));
				}
				distance *= 1.08;
			}
			camera.position.copy(orbitTarget).addScaledVector(framed ? framingDirection : initialDirection, distance);
			camera.near = Math.max(.002, radius * .015);
			camera.far = Math.max(radius, extent) * 40 + 10;
			camera.lookAt(orbitTarget);
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();
		}
		function resize(w, h, ratio = 1) {
			width = Math.max(1, Math.round(w * ratio));
			height = Math.max(1, Math.round(h * ratio));
			const oldAspect = camera.aspect;
			camera.aspect = width / height;
			camera.updateProjectionMatrix();
			if (oldAspect !== camera.aspect) fit();
		}
		function render({ view = "after" } = {}) {
			if (disposed) return;
			const saved = {
				size: renderer.getSize(new T.Vector2()),
				ratio: renderer.getPixelRatio(),
				target: renderer.getRenderTarget(),
				viewport: renderer.getViewport(new T.Vector4()),
				scissor: renderer.getScissor(new T.Vector4()),
				test: renderer.getScissorTest(),
				auto: renderer.autoClear,
				color: renderer.getClearColor(new T.Color()),
				alpha: renderer.getClearAlpha(),
				space: renderer.outputColorSpace,
				tone: renderer.toneMapping,
				exposure: renderer.toneMappingExposure,
				shadow: renderer.shadowMap.enabled
			};
			const assign = (plain) => object.group.traverse((o) => {
				if (o.isMesh) {
					const i = (plain ? object.materials : baseline).indexOf(o.material);
					if (i >= 0) o.material = (plain ? baseline : object.materials)[i];
				}
			});
			baseline.forEach((m, i) => {
				const source = object.materials[i];
				if (m.uniforms) {
					for (const key of ["uTime", "uBrush"]) m.uniforms[key].value = source.uniforms[key].value;
					for (const key of [
						"uPrimary",
						"uSecondary",
						"uAccent"
					]) m.uniforms[key].value.copy(source.uniforms[key].value);
				} else m.color.copy(source.color);
			});
			try {
				renderer.setPixelRatio(1);
				renderer.setSize(width, height, false);
				renderer.setRenderTarget(null);
				renderer.setViewport(0, 0, width, height);
				renderer.setScissorTest(false);
				renderer.autoClear = true;
				renderer.outputColorSpace = T.SRGBColorSpace;
				renderer.toneMapping = spec.materialFamily === "scifi" ? T.ACESFilmicToneMapping : T.NoToneMapping;
				renderer.toneMappingExposure = 1;
				renderer.shadowMap.enabled = false;
				if (baseline.length && view === "before") {
					assign(true);
					renderer.render(scene, camera);
				} else if (baseline.length && view === "split") {
					renderer.setScissorTest(true);
					renderer.setScissor(0, 0, Math.floor(width / 2), height);
					assign(true);
					renderer.render(scene, camera);
					assign(false);
					renderer.setScissor(Math.floor(width / 2), 0, width - Math.floor(width / 2), height);
					renderer.render(scene, camera);
				} else renderer.render(scene, camera);
			} finally {
				assign(false);
				renderer.setRenderTarget(saved.target);
				renderer.setViewport(saved.viewport);
				renderer.setScissor(saved.scissor);
				renderer.setScissorTest(saved.test);
				renderer.autoClear = saved.auto;
				renderer.setClearColor(saved.color, saved.alpha);
				renderer.outputColorSpace = saved.space;
				renderer.toneMapping = saved.tone;
				renderer.toneMappingExposure = saved.exposure;
				renderer.shadowMap.enabled = saved.shadow;
			}
		}
		function setOptions(values = {}) {
			const v = { ...values };
			const oldScale = settings.scale;
			object.setOptions(v);
			Object.assign(settings, object.settings);
			for (const c of spec.controls ?? []) {
				if (c.type === "color" || !Number.isFinite(v[c.key])) continue;
				settings[c.key] = Math.min(c.max, Math.max(c.min, v[c.key]));
			}
			object.group.scale.setScalar(settings.scale ?? 1);
			for (const m of object.materials) {
				if (m.userData.watercolor) {
					for (const [u, k] of [
						["wcWash", "wash"],
						["wcPaper", "paper"],
						["wcPigment", "pigment"]
					]) if (settings[k] !== void 0) m.userData.watercolor[u].value = settings[k];
				}
				if (m.uniforms?.uBrush && settings.brush !== void 0) m.uniforms.uBrush.value = settings.brush;
			}
			if (oldScale !== settings.scale) fit();
		}
		function reset() {
			time = turn = 0;
			object.reset();
			setOptions(settings);
			object.group.rotation.y = 0;
			fireFraming = false;
			fit();
		}
		function fire(pointId) {
			if (!object.fire) return;
			framingDirection.copy(camera.position).sub(orbitTarget).normalize();
			motion.fire = true;
			fireFraming = true;
			object.fire(pointId && pointId !== "auto" ? { pointId } : {});
			fit();
		}
		setOptions(options);
		fit();
		resize(width, height);
		return {
			scene,
			camera,
			object,
			orbitTarget,
			orbitMin: radius * .7,
			orbitMax: radius * (spec.firing ? 20 : 12),
			render,
			resize,
			reset,
			fire,
			stopFire() {
				object.stopFire?.();
			},
			setFirePointMarkers,
			setMotion(v) {
				motion = {
					...motion,
					...v
				};
			},
			update(dt) {
				const delta = Math.max(0, Math.min(.1, dt || 0));
				time += delta;
				if (motion.wind || motion.fire && object.firing?.active) object.update(delta);
				if (motion.rotate) {
					turn += delta;
					object.group.rotation.y = turn * .3;
				}
			},
			setOptions,
			dispose() {
				if (disposed) return;
				disposed = true;
				for (const { marker } of markers) marker.removeFromParent();
				markerResources.forEach((r) => r.dispose());
				object.dispose();
				baseline.forEach((m) => m.dispose());
				scene.environment = null;
				environment?.dispose();
				scene.clear();
			},
			get isAnimating() {
				return motion.rotate || motion.wind || !!(motion.fire && object.firing?.active);
			},
			get settings() {
				return { ...settings };
			},
			get dimensions() {
				return {
					width,
					height
				};
			},
			get elapsed() {
				return time;
			}
		};
	}

//#endregion
//#region src/objects/__standalone-entry.js
	function createRuntimeObject(options) {
		return createWatercolorTree(three, options);
	}

//#endregion
exports.buildObjectDemo = buildObjectDemo;
exports.createRuntimeObject = createRuntimeObject;
return exports;
})({}, THREE);
const buildObjectDemo = __vfxModule.buildObjectDemo;
const createRuntimeObject = __vfxModule.createRuntimeObject;

export const defaultOptions={"leafLightColor":"#84c960","leafMidColor":"#4e9657","leafShadowColor":"#264a44","barkColor":"#4a5545","barkWhiteColor":"#e6ebe3","glowColor":"#c8f285","windStrength":1,"leafDensity":1,"swayLag":1,"grainStrength":0.8,"glowIntensity":0.52,"ribbonOpacity":1};
export function createGameObject(options={}){return createRuntimeObject({...defaultOptions,...options});}
export default createGameObject;

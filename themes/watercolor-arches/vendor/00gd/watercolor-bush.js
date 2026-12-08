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
// 00GameDevs — Watercolor Bush / 水彩灌木; three@0.187.0.
// const bush = createGameObject(); scene.add(bush.group);
// In your render loop: bush.update(deltaSeconds). Or use bush.setTime(seconds).
// The 10-second animation uses procedural Canvas 2D textures. No scene lights required.
// Units: meters; Y up; origin at the base center. Call bush.dispose() when finished.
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
three = __toESM(three, 1);

//#region src/objects/watercolor-bush-spec.js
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
	const watercolorBushSpec = {
		model: "watercolor-bush",
		zh: "水彩灌木",
		english: "Watercolor Bush",
		category: "plants",
		description: {
			zh: "一叢水彩風的矮灌木，風起時葉子輕晃、落葉飛舞，適合擺在小徑或庭院。",
			en: "A low watercolor bush that sways and sends leaves fluttering in the wind, for paths and gardens."
		},
		colors: [
			"#84c960",
			"#4e9657",
			"#67cf3c"
		],
		weapon: false,
		plant: true,
		materialFamily: "watercolor-tree",
		builderSource: "watercolor-bush",
		controls: [
			color("leafLightColor", "亮葉顏色", "Light leaf color", "#84c960"),
			color("leafMidColor", "葉片顏色", "Leaf color", "#4e9657"),
			color("leafShadowColor", "暗葉顏色", "Shadow leaf color", "#264a44"),
			color("mossColor", "苔蘚顏色", "Moss color", "#67cf3c"),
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
//#region src/objects/watercolor-bush.js
	const __wcBushSharedCache = typeof WeakMap !== "undefined" ? /* @__PURE__ */ new WeakMap() : null;
	function createWatercolorBushVFX(THREE, userConfig) {
		const cfg = Object.assign({}, {
			leafLightColor: "#84c960",
			leafMidColor: "#4e9657",
			leafShadowColor: "#264a44",
			mossColor: "#67cf3c",
			glowColor: "#c8f285",
			windStrength: 1,
			leafDensity: 1,
			swayLag: 1,
			grainStrength: .8,
			glowIntensity: .52,
			ribbonOpacity: 1,
			bgLightness: 0,
			cycleDuration: 10,
			quality: "high"
		}, userConfig || {});
		const qKey = cfg.quality === "low" ? "low" : cfg.quality === "medium" ? "medium" : "high";
		const qScale = qKey === "low" ? .55 : qKey === "medium" ? .78 : 1;
		const root = new THREE.Group();
		root.name = "WatercolorBushVFX";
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
		function smoothstep(x, min, max) {
			if (x <= min) return 0;
			if (x >= max) return 1;
			const t = (x - min) / (max - min);
			return t * t * (3 - 2 * t);
		}
		function buildSharedAtlas() {
			if (typeof document === "undefined") return new THREE.Texture();
			const S = 512;
			const canvas = document.createElement("canvas");
			canvas.width = S;
			canvas.height = S;
			const ctx = canvas.getContext("2d", { willReadFrequently: true });
			ctx.clearRect(0, 0, S, S);
			ctx.save();
			ctx.beginPath();
			ctx.rect(4, 4, 248, 248);
			ctx.clip();
			{
				const r2 = mulberry32(9088);
				const cx = 128, cy = 128, sc = 248 / 512;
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
				for (let i = 0; i < 66; i++) {
					const ang = r2() * Math.PI * 2;
					const dist = Math.sqrt(r2()) * 106 * sc;
					const x = cx + Math.cos(ang) * dist;
					const y = cy + Math.sin(ang) * dist * .9;
					const len = (38 + r2() * 34) * sc;
					drawPointedLeaf(x, y, len, len * (.3 + r2() * .12), ang + (r2() - .5) * 1.05, 186 + r2() * 64 - (y - cy) * .3, .96);
				}
				const sprigGroups = 26;
				for (let g = 0; g < sprigGroups; g++) {
					const baseAng = g / sprigGroups * Math.PI * 2 + (r2() - .5) * .18;
					const baseDist = (96 + r2() * 68) * sc;
					for (let k = -1; k <= 1; k++) {
						const ang = baseAng + k * (.14 + r2() * .08);
						const dist = baseDist + (k === 0 ? 18 : 4) * sc;
						const x = cx + Math.cos(ang) * dist;
						const y = cy + Math.sin(ang) * dist * .9;
						const len = (28 + r2() * 25) * sc * (k === 0 ? 1.15 : .92);
						drawPointedLeaf(x, y, len, len * (.22 + r2() * .09), ang + (r2() - .5) * .28, 196 + r2() * 56 - (y - cy) * .32, .98);
					}
				}
			}
			ctx.restore();
			ctx.save();
			ctx.translate(320, 64);
			ctx.scale(120 / 256, 120 / 256);
			ctx.beginPath();
			ctx.moveTo(-104, 0);
			ctx.bezierCurveTo(-48, -78, 48, -68, 114, 0);
			ctx.bezierCurveTo(48, 68, -48, 78, -104, 0);
			ctx.closePath();
			{
				const g = ctx.createLinearGradient(-98, -28, 108, 28);
				g.addColorStop(0, "rgba(175,175,175,1)");
				g.addColorStop(.52, "rgba(255,255,255,1)");
				g.addColorStop(1, "rgba(195,195,195,1)");
				ctx.fillStyle = g;
				ctx.fill();
			}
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
			ctx.save();
			ctx.translate(388, 4);
			ctx.scale(120 / 192, 120 / 192);
			{
				function drawBudLeaf(x, y, len, wid, rot, lum) {
					ctx.save();
					ctx.translate(x, y);
					ctx.rotate(rot);
					ctx.beginPath();
					ctx.moveTo(0, 0);
					ctx.bezierCurveTo(len * .24, -wid, len * .72, -wid * .72, len, 0);
					ctx.bezierCurveTo(len * .72, wid * .72, len * .24, wid, 0, 0);
					ctx.closePath();
					const g = ctx.createLinearGradient(0, 0, len, 0);
					g.addColorStop(0, `rgba(${lum - 28},${lum - 28},${lum - 28},0.96)`);
					g.addColorStop(.65, `rgba(${Math.min(255, lum + 18)},${Math.min(255, lum + 18)},${Math.min(255, lum + 18)},0.98)`);
					g.addColorStop(1, `rgba(${lum - 6},${lum - 6},${lum - 6},0.94)`);
					ctx.fillStyle = g;
					ctx.fill();
					ctx.restore();
				}
				const cx = 96;
				drawBudLeaf(86, 127, 54, 19, -2.55, 195);
				drawBudLeaf(106, 127, 52, 18, -.58, 202);
				drawBudLeaf(90, 121, 62, 20, -2.1, 214);
				drawBudLeaf(102, 121, 60, 20, -1.04, 220);
				drawBudLeaf(94, 115, 68, 21, -1.78, 232);
				drawBudLeaf(99, 115, 64, 19, -1.32, 240);
				drawBudLeaf(cx, 111, 56, 17, -1.56, 250);
			}
			ctx.restore();
			ctx.save();
			ctx.beginPath();
			ctx.rect(260, 132, 248, 120);
			ctx.clip();
			ctx.translate(260, 132);
			{
				const w = 248, h = 120;
				const rw = mulberry32(5521);
				for (let i = 0; i < 16; i++) {
					const x0 = w * (.12 + rw() * .28);
					const x1 = w * (.58 + rw() * .34);
					const y0 = h * (.22 + rw() * .56);
					const dy = (rw() - .5) * 36;
					const g = ctx.createLinearGradient(x0, y0, x1, y0 + dy);
					g.addColorStop(0, "rgba(255,255,255,0)");
					g.addColorStop(.35, `rgba(245,245,245,${.24 + rw() * .26})`);
					g.addColorStop(.75, `rgba(220,220,220,${.18 + rw() * .22})`);
					g.addColorStop(1, "rgba(210,210,210,0)");
					ctx.strokeStyle = g;
					ctx.lineWidth = 8 + rw() * 20;
					ctx.lineCap = "round";
					ctx.beginPath();
					ctx.moveTo(x0, y0);
					ctx.quadraticCurveTo((x0 + x1) * .5, y0 + dy * 1.2, x1, y0 + dy * .4);
					ctx.stroke();
				}
			}
			ctx.restore();
			{
				const wb = document.createElement("canvas");
				wb.width = 512;
				wb.height = 128;
				const wctx = wb.getContext("2d", { willReadFrequently: true });
				const w = 512, h = 128;
				const r3 = mulberry32(8849);
				const spineG = wctx.createLinearGradient(0, 0, w, 0);
				spineG.addColorStop(0, "rgba(255,255,255,0)");
				spineG.addColorStop(.18, "rgba(255,255,255,0.82)");
				spineG.addColorStop(.65, "rgba(255,255,255,0.92)");
				spineG.addColorStop(1, "rgba(255,255,255,0)");
				wctx.strokeStyle = spineG;
				wctx.lineWidth = 18;
				wctx.lineCap = "round";
				wctx.beginPath();
				wctx.moveTo(w * .04, h * .52);
				wctx.bezierCurveTo(w * .32, h * .34, w * .68, h * .68, w * .96, h * .48);
				wctx.stroke();
				for (let i = 0; i < 28; i++) {
					const xStart = r3() * w * .25;
					const segLen = w * (.4 + r3() * .52);
					const yBase = h * (.2 + r3() * .6);
					const yWave = (r3() - .5) * 28;
					const grad = wctx.createLinearGradient(xStart, 0, xStart + segLen, 0);
					grad.addColorStop(0, "rgba(255,255,255,0)");
					grad.addColorStop(.2, `rgba(255,255,255,${.65 + r3() * .3})`);
					grad.addColorStop(.72, `rgba(255,255,255,${.7 + r3() * .28})`);
					grad.addColorStop(1, "rgba(255,255,255,0)");
					wctx.strokeStyle = grad;
					wctx.lineWidth = 2 + r3() * 5;
					wctx.lineCap = "round";
					wctx.beginPath();
					wctx.moveTo(xStart, yBase);
					wctx.bezierCurveTo(xStart + segLen * .33, yBase + yWave, xStart + segLen * .66, yBase - yWave * .75, xStart + segLen, yBase + yWave * .2);
					wctx.stroke();
				}
				wctx.globalCompositeOperation = "destination-out";
				for (let i = 0; i < 20; i++) {
					const gx = r3() * w;
					const gy = h * (.18 + r3() * .64);
					const rx = 6 + r3() * 16;
					const ry = 1.2 + r3() * 3.5;
					wctx.fillStyle = `rgba(0,0,0,${.2 + r3() * .32})`;
					wctx.beginPath();
					wctx.ellipse(gx, gy, rx, ry, (r3() - .5) * .25, 0, Math.PI * 2);
					wctx.fill();
				}
				ctx.drawImage(wb, 0, 264);
			}
			const tex = new THREE.CanvasTexture(canvas);
			tex.generateMipmaps = true;
			tex.minFilter = THREE.LinearMipmapLinearFilter;
			tex.magFilter = THREE.LinearFilter;
			tex.wrapS = THREE.ClampToEdgeWrapping;
			tex.wrapT = THREE.ClampToEdgeWrapping;
			tex.needsUpdate = true;
			return tex;
		}
		function buildSharedGeometries() {
			const rand = mulberry32(20261205);
			const scaleCount = (n) => Math.max(4, Math.round(n * qScale));
			const bushMounds = [
				{
					center: new THREE.Vector3(-.3, 1.62, -.12),
					radii: new THREE.Vector3(1.06, .84, .98),
					shadeBias: .18,
					phase: 0,
					innerCount: scaleCount(24),
					outerCount: scaleCount(62)
				},
				{
					center: new THREE.Vector3(1.36, 1.18, .22),
					radii: new THREE.Vector3(.96, .72, .88),
					shadeBias: .14,
					phase: .75,
					innerCount: scaleCount(20),
					outerCount: scaleCount(52)
				},
				{
					center: new THREE.Vector3(-1.38, 1.04, .14),
					radii: new THREE.Vector3(.94, .7, .86),
					shadeBias: -.1,
					phase: 1.4,
					innerCount: scaleCount(20),
					outerCount: scaleCount(50)
				},
				{
					center: new THREE.Vector3(1.12, .56, .72),
					radii: new THREE.Vector3(.84, .48, .76),
					shadeBias: -.06,
					phase: 2.1,
					innerCount: scaleCount(16),
					outerCount: scaleCount(44)
				},
				{
					center: new THREE.Vector3(-1.1, .52, .68),
					radii: new THREE.Vector3(.86, .48, .76),
					shadeBias: -.34,
					phase: 2.8,
					innerCount: scaleCount(16),
					outerCount: scaleCount(44)
				},
				{
					center: new THREE.Vector3(.06, .78, .86),
					radii: new THREE.Vector3(.94, .56, .82),
					shadeBias: -.04,
					phase: 3.4,
					innerCount: scaleCount(20),
					outerCount: scaleCount(52)
				},
				{
					center: new THREE.Vector3(1.04, .98, -.88),
					radii: new THREE.Vector3(.92, .7, .86),
					shadeBias: -.18,
					phase: 4,
					innerCount: scaleCount(18),
					outerCount: scaleCount(46)
				},
				{
					center: new THREE.Vector3(-1.02, .9, -.9),
					radii: new THREE.Vector3(.94, .72, .86),
					shadeBias: -.34,
					phase: 4.7,
					innerCount: scaleCount(18),
					outerCount: scaleCount(46)
				},
				{
					center: new THREE.Vector3(.72, 1.78, -.34),
					radii: new THREE.Vector3(.66, .52, .64),
					shadeBias: .22,
					phase: 5.3,
					innerCount: scaleCount(12),
					outerCount: scaleCount(34)
				}
			];
			const dummy = new THREE.Object3D();
			const tmpDir = new THREE.Vector3();
			const tmpPos = new THREE.Vector3();
			const tmpV = new THREE.Vector3();
			const UV_CLUSTER = [
				4 / 512,
				260 / 512,
				248 / 512,
				248 / 512
			];
			const UV_SINGLE = [
				260 / 512,
				388 / 512,
				120 / 512,
				120 / 512
			];
			const UV_BUD = [
				388 / 512,
				388 / 512,
				120 / 512,
				120 / 512
			];
			const UV_WISP = [
				260 / 512,
				260 / 512,
				248 / 512,
				120 / 512
			];
			const opPos = [];
			const opNorm = [];
			const opUv = [];
			const opLocalUv = [];
			const opMeta = [];
			const opIdx = [];
			function pushQuad(matrix, w, h, yPivotShift, uvRect, normX, normY, normZ, shadeBias, phase, randVar, modeId, extraRotY, extraRotX) {
				const baseV = opPos.length / 3;
				const hw = w * .5;
				const hh = h * .5;
				const corners = [
					[
						-hw,
						-hh + yPivotShift,
						0,
						0,
						0
					],
					[
						hw,
						-hh + yPivotShift,
						0,
						1,
						0
					],
					[
						hw,
						hh + yPivotShift,
						0,
						1,
						1
					],
					[
						-hw,
						hh + yPivotShift,
						0,
						0,
						1
					]
				];
				const cosY = extraRotY ? Math.cos(extraRotY) : 1;
				const sinY = extraRotY ? Math.sin(extraRotY) : 0;
				const cosX = extraRotX ? Math.cos(extraRotX) : 1;
				const sinX = extraRotX ? Math.sin(extraRotX) : 0;
				for (let k = 0; k < 4; k++) {
					let x = corners[k][0];
					let y = corners[k][1];
					let z = corners[k][2];
					if (extraRotX) {
						const y1 = y * cosX - z * sinX;
						const z1 = y * sinX + z * cosX;
						y = y1;
						z = z1;
					}
					if (extraRotY) {
						const x1 = x * cosY + z * sinY;
						const z1 = -x * sinY + z * cosY;
						x = x1;
						z = z1;
					}
					tmpV.set(x, y, z).applyMatrix4(matrix);
					opPos.push(tmpV.x, tmpV.y, tmpV.z);
					opNorm.push(normX, normY, normZ);
					opUv.push(uvRect[0] + corners[k][3] * uvRect[2], uvRect[1] + corners[k][4] * uvRect[3]);
					opLocalUv.push(corners[k][3], corners[k][4]);
					opMeta.push(shadeBias, phase, randVar, modeId);
				}
				opIdx.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
			}
			function pushCrossedTuft(matrix, size, uvRect, nx, ny, nz, shadeBias, phase, randVar, modeId) {
				pushQuad(matrix, size, size, 0, uvRect, nx, ny, nz, shadeBias, phase, randVar, modeId, 0, 0);
				pushQuad(matrix, size, size, 0, uvRect, nx, ny, nz, shadeBias, phase, randVar, modeId, Math.PI * .48, .32);
			}
			const skirtCount = scaleCount(46);
			for (let i = 0; i < skirtCount; i++) {
				const ang = i / skirtCount * Math.PI * 2 + (rand() - .5) * .35;
				const ring = Math.sqrt(rand());
				tmpPos.set(Math.cos(ang) * 1.55 * ring, .24 + (1 - ring) * .24 + (rand() - .5) * .1, Math.sin(ang) * 1.12 * ring);
				tmpDir.set(Math.cos(ang) * .85, .22 + rand() * .3, Math.sin(ang) * .85).normalize();
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + Math.max(tmpDir.y, -.25), tmpPos.z + tmpDir.z);
				dummy.rotateZ(rand() * Math.PI * 2);
				const sc = .74 + rand() * .38;
				dummy.scale.set(sc, sc * .82, sc);
				dummy.updateMatrix();
				pushCrossedTuft(dummy.matrix, .88, UV_CLUSTER, tmpDir.x, tmpDir.y, tmpDir.z, -.26, rand() * 6.28318, (rand() - .5) * 2, 0);
			}
			for (let c = 0; c < bushMounds.length; c++) {
				const cl = bushMounds[c];
				for (let i = 0; i < cl.innerCount; i++) {
					const u = (i + .5) / cl.innerCount;
					const phi = Math.acos(1 - 2 * u);
					const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - .5) * .7;
					const rIn = .16 + Math.sqrt(rand()) * .46;
					tmpDir.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
					tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * rIn, Math.max(.24, cl.center.y + tmpDir.y * cl.radii.y * rIn), cl.center.z + tmpDir.z * cl.radii.z * rIn);
					dummy.position.copy(tmpPos);
					dummy.rotation.set((rand() - .5) * 2.4, rand() * Math.PI * 2, (rand() - .5) * 2.4);
					const sc = (.74 + rand() * .4) * (cl.radii.x / 1.02);
					dummy.scale.set(sc, sc * (.86 + rand() * .24), sc);
					dummy.updateMatrix();
					const softN = tmpDir.clone().add(new THREE.Vector3(.05, .12, .05)).normalize();
					pushCrossedTuft(dummy.matrix, .9, UV_CLUSTER, softN.x, softN.y, softN.z, cl.shadeBias, cl.phase + rand() * 1.4, (rand() - .5) * 2, 1);
				}
			}
			for (let c = 0; c < bushMounds.length; c++) {
				const cl = bushMounds[c];
				for (let i = 0; i < cl.outerCount; i++) {
					const u = (i + .5) / cl.outerCount;
					const phi = Math.acos(1 - 2 * u);
					const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - .5) * .5;
					const rShell = .62 + rand() * .38;
					tmpDir.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
					tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * rShell, Math.max(.24, cl.center.y + tmpDir.y * cl.radii.y * rShell), cl.center.z + tmpDir.z * cl.radii.z * rShell);
					dummy.position.copy(tmpPos);
					const lookY = Math.max(tmpDir.y * .82 + .12, -.35);
					dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + lookY, tmpPos.z + tmpDir.z);
					dummy.rotateZ(rand() * Math.PI * 2);
					const sc = (.64 + rand() * .4) * (cl.radii.x / 1.02);
					dummy.scale.set(sc, sc * (.86 + rand() * .24), sc);
					dummy.updateMatrix();
					const softN = tmpDir.clone().add(new THREE.Vector3(.06, .14, .06)).normalize();
					pushCrossedTuft(dummy.matrix, .78, UV_CLUSTER, softN.x, softN.y, softN.z, cl.shadeBias, cl.phase + rand() * 1.4, (rand() - .5) * 2, 2);
				}
			}
			const sunlitCount = scaleCount(52);
			const litMounds = [
				0,
				1,
				8,
				0,
				1,
				5
			];
			for (let i = 0; i < sunlitCount; i++) {
				const cl = bushMounds[litMounds[i % litMounds.length]];
				tmpDir.set(.24 + rand() * .76, .56 + rand() * .44, -.1 + rand() * .72).normalize();
				tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * (.85 + rand() * .13), cl.center.y + tmpDir.y * cl.radii.y * (.85 + rand() * .13), cl.center.z + tmpDir.z * cl.radii.z * (.82 + rand() * .14));
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + tmpDir.y, tmpPos.z + tmpDir.z);
				dummy.rotateZ(rand() * Math.PI * 2);
				const sc = .44 + rand() * .3;
				dummy.scale.set(sc, sc, sc);
				dummy.updateMatrix();
				pushQuad(dummy.matrix, .54, .54, 0, UV_CLUSTER, tmpDir.x, tmpDir.y, tmpDir.z, .2, rand() * 6.28318, 0, 3, 0, 0);
			}
			const budCount = scaleCount(54);
			for (let i = 0; i < budCount; i++) {
				const cl = bushMounds[i % bushMounds.length];
				const theta = i / budCount * Math.PI * 2 + (rand() - .5) * .5;
				const elev = .25 + rand() * .72;
				tmpDir.set(Math.cos(theta) * Math.sqrt(1 - elev * elev), elev, Math.sin(theta) * Math.sqrt(1 - elev * elev)).normalize();
				const rNest = .82 + rand() * .12;
				tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * rNest, Math.max(.42, cl.center.y + tmpDir.y * cl.radii.y * rNest), cl.center.z + tmpDir.z * cl.radii.z * rNest);
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + tmpDir.y * .7 + .15, tmpPos.z + tmpDir.z);
				dummy.rotateZ((rand() - .5) * .65);
				const sc = .62 + rand() * .42;
				dummy.scale.set(sc, sc * (.88 + rand() * .24), sc);
				dummy.updateMatrix();
				pushQuad(dummy.matrix, .36, .36, .12, UV_BUD, tmpDir.x, tmpDir.y, tmpDir.z, cl.shadeBias, cl.phase + rand() * 6.28318, 0, 4, 0, 0);
			}
			const mossTuftCount = scaleCount(32);
			const mossMounds = [
				1,
				2,
				3,
				4,
				5
			];
			for (let i = 0; i < mossTuftCount; i++) {
				const cl = bushMounds[mossMounds[i % mossMounds.length]];
				const theta = -.3 + rand() * 3.8;
				const elev = -.15 + rand() * .55;
				tmpDir.set(Math.cos(theta) * Math.sqrt(1 - elev * elev), elev, Math.sin(theta) * Math.sqrt(1 - elev * elev)).normalize();
				tmpPos.set(cl.center.x + tmpDir.x * cl.radii.x * .88, Math.max(.28, cl.center.y + tmpDir.y * cl.radii.y * .85), cl.center.z + tmpDir.z * cl.radii.z * .88);
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + Math.max(tmpDir.y, -.25), tmpPos.z + tmpDir.z);
				dummy.rotateZ(rand() * Math.PI * 2);
				const sc = .58 + rand() * .36;
				dummy.scale.set(sc, sc, sc);
				dummy.updateMatrix();
				pushQuad(dummy.matrix, .44, .44, 0, UV_CLUSTER, tmpDir.x, tmpDir.y, tmpDir.z, 0, rand() * 6.28318, rand(), 5, 0, 0);
			}
			const creviceCount = scaleCount(36);
			const crevicePockets = [
				[
					.52,
					1.18,
					.34
				],
				[
					-.82,
					1.12,
					.24
				],
				[
					.68,
					.8,
					.72
				],
				[
					-.58,
					.74,
					.7
				],
				[
					.18,
					1.38,
					.2
				],
				[
					-.08,
					.42,
					.88
				]
			];
			for (let i = 0; i < creviceCount; i++) {
				const pk = crevicePockets[i % crevicePockets.length];
				tmpPos.set(pk[0] + (rand() - .5) * .42, Math.max(.24, pk[1] + (rand() - .5) * .28), pk[2] + (rand() - .5) * .32);
				dummy.position.copy(tmpPos);
				dummy.lookAt(tmpPos.x * 1.4, tmpPos.y + .12, tmpPos.z * 1.4 + .5);
				dummy.rotateZ(rand() * Math.PI * 2);
				const sc = .68 + rand() * .36;
				dummy.scale.set(sc, sc, sc);
				dummy.updateMatrix();
				pushQuad(dummy.matrix, .62, .52, 0, UV_CLUSTER, 0, 1, 0, -.4, rand() * 6.28318, 0, 6, 0, 0);
			}
			const bouquetCount = scaleCount(80);
			for (let b = 0; b < bouquetCount; b++) {
				const cl = bushMounds[b % bushMounds.length];
				const u = rand();
				const phi = Math.acos(1 - 2 * u);
				const theta = rand() * Math.PI * 2;
				tmpDir.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
				const rBase = .94 + rand() * .12;
				const bx = cl.center.x + tmpDir.x * cl.radii.x * rBase;
				const by = Math.max(.24, cl.center.y + tmpDir.y * cl.radii.y * rBase);
				const bz = cl.center.z + tmpDir.z * cl.radii.z * rBase;
				const bPhase = cl.phase + rand() * 6.28318;
				const softN = tmpDir.clone().add(new THREE.Vector3(.06, .14, .06)).normalize();
				for (let k = -1; k <= 1; k++) {
					const spread = k * .1;
					tmpPos.set(bx + tmpDir.x * (k === 0 ? .07 : 0) - tmpDir.y * spread, by + tmpDir.y * (k === 0 ? .07 : 0) + tmpDir.x * spread, bz + (rand() - .5) * .07);
					dummy.position.copy(tmpPos);
					dummy.lookAt(tmpPos.x + tmpDir.x, tmpPos.y + Math.max(tmpDir.y, -.35), tmpPos.z + tmpDir.z);
					dummy.rotateZ(Math.atan2(tmpDir.y, tmpDir.x) + k * .35 + (rand() - .5) * .25);
					const sc = (.72 + rand() * .5) * (k === 0 ? 1.12 : .92);
					dummy.scale.set(sc, sc, sc);
					dummy.updateMatrix();
					pushQuad(dummy.matrix, .21, .125, 0, UV_SINGLE, softN.x, softN.y, softN.z, cl.shadeBias, bPhase, 0, 7, 0, 0);
				}
			}
			const opaqueGeo = new THREE.BufferGeometry();
			opaqueGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(opPos), 3));
			opaqueGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(opNorm), 3));
			opaqueGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(opUv), 2));
			opaqueGeo.setAttribute("aLocalUv", new THREE.BufferAttribute(new Float32Array(opLocalUv), 2));
			opaqueGeo.setAttribute("aMeta", new THREE.BufferAttribute(new Float32Array(opMeta), 4));
			opaqueGeo.setIndex(new THREE.BufferAttribute(new Uint16Array(opIdx), 1));
			opaqueGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(.05, 1.1, 0), 3.4);
			const ptPos = [];
			const ptNorm = [];
			const ptUv = [];
			const ptOrigin = [];
			const ptParam = [];
			const ptType = [];
			const ptIdx = [];
			function pushParticleTemplate(baseGeo, uvRect, originX, originY, originZ, p0, p1, p2, p3, typeId) {
				const vOff = ptPos.length / 3;
				const gPos = baseGeo.attributes.position;
				const gNrm = baseGeo.attributes.normal;
				const gUv = baseGeo.attributes.uv;
				const gIdx = baseGeo.index;
				for (let i = 0; i < gPos.count; i++) {
					ptPos.push(gPos.getX(i), gPos.getY(i), gPos.getZ(i));
					ptNorm.push(gNrm.getX(i), gNrm.getY(i), gNrm.getZ(i));
					const lu = gUv.getX(i), lv = gUv.getY(i);
					ptUv.push(uvRect ? uvRect[0] + lu * uvRect[2] : lu, uvRect ? uvRect[1] + lv * uvRect[3] : lv);
					ptOrigin.push(originX, originY, originZ);
					ptParam.push(p0, p1, p2, p3);
					ptType.push(typeId);
				}
				for (let k = 0; k < gIdx.count; k++) ptIdx.push(gIdx.getX(k) + vOff);
			}
			const heroTmpl = new THREE.PlaneGeometry(.32, .2, 2, 1);
			for (let i = 0; i < heroTmpl.attributes.position.count; i++) {
				const x = heroTmpl.attributes.position.getX(i);
				const y = heroTmpl.attributes.position.getY(i);
				heroTmpl.attributes.position.setZ(i, Math.sin(x * 8.2) * .028 + Math.abs(y) * .22);
			}
			heroTmpl.computeVertexNormals();
			const heroLeafCount = scaleCount(112);
			for (let i = 0; i < heroLeafCount; i++) {
				const cl = bushMounds[i % bushMounds.length];
				const ang = rand() * Math.PI * 2;
				const elev = .08 + rand() * .9;
				const ox = cl.center.x + Math.cos(ang) * cl.radii.x * (.64 + rand() * .36);
				const oy = Math.max(.55, cl.center.y + elev * cl.radii.y * .74);
				const oz = cl.center.z + Math.sin(ang) * cl.radii.z * (.64 + rand() * .36);
				const isEarly = i < heroLeafCount * .27;
				const isAmb = i >= heroLeafCount * .27 && i < heroLeafCount * .41;
				const p0 = isEarly ? 1.25 + rand() * 1.35 : isAmb ? rand() * 9.2 : 2.05 + Math.pow(rand(), 1.2) * 3.1;
				const p1 = 2.6 + rand() * 2;
				const p2 = rand();
				const tier = i % 20;
				pushParticleTemplate(heroTmpl, UV_SINGLE, ox, oy, oz, p0, p1, p2, tier < 3 ? 1.18 + rand() * .28 : tier < 14 ? .8 + rand() * .26 : .56 + rand() * .2, 0);
			}
			heroTmpl.dispose();
			const microTmpl = new THREE.PlaneGeometry(.16, .095, 1, 1);
			const microCount = scaleCount(96);
			for (let i = 0; i < microCount; i++) {
				const cl = bushMounds[i % bushMounds.length];
				const a = rand() * Math.PI * 2;
				pushParticleTemplate(microTmpl, UV_SINGLE, cl.center.x + Math.cos(a) * cl.radii.x * .85, Math.max(.45, cl.center.y + (rand() - .35) * cl.radii.y), cl.center.z + Math.sin(a) * cl.radii.z * .85, i < microCount * .27 ? 1.35 + rand() * 1.35 : 1.9 + rand() * 3.5, 1.8 + rand() * 1.5, rand(), .65 + rand() * .68, 1);
			}
			microTmpl.dispose();
			const puffTmpl = new THREE.PlaneGeometry(1.25, .7, 1, 1);
			const puffCount = scaleCount(22);
			for (let i = 0; i < puffCount; i++) {
				const cl = bushMounds[i % bushMounds.length];
				pushParticleTemplate(puffTmpl, UV_WISP, cl.center.x + (.28 + rand() * .75) * cl.radii.x, Math.max(.45, cl.center.y + (rand() - .4) * cl.radii.y * .85), cl.center.z + (rand() - .5) * cl.radii.z * .55, 1.85 + rand() * 2.2, 1.85 + rand() * 1.15, rand(), .72 + rand() * .58, 2);
			}
			puffTmpl.dispose();
			const dewTmpl = new THREE.PlaneGeometry(.024, .19, 1, 1);
			const dewCount = scaleCount(34);
			for (let i = 0; i < dewCount; i++) {
				const cl = bushMounds[i % bushMounds.length];
				const ang = -.9 + rand() * 2.4;
				const rOut = 1.02 + rand() * .2;
				pushParticleTemplate(dewTmpl, null, cl.center.x + Math.cos(ang) * cl.radii.x * rOut, Math.max(.62, cl.center.y - cl.radii.y * (.05 + rand() * .35)), cl.center.z + Math.sin(ang) * cl.radii.z * rOut, i < dewCount * .42 ? 2.45 + rand() * .85 : 2.1 + rand() * 2.25, .72 + rand() * .42, rand(), .85 + rand() * .46, 3);
			}
			dewTmpl.dispose();
			const particleGeo = new THREE.BufferGeometry();
			particleGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ptPos), 3));
			particleGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(ptNorm), 3));
			particleGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(ptUv), 2));
			particleGeo.setAttribute("aOrigin", new THREE.BufferAttribute(new Float32Array(ptOrigin), 3));
			particleGeo.setAttribute("aParam", new THREE.BufferAttribute(new Float32Array(ptParam), 4));
			particleGeo.setAttribute("aType", new THREE.BufferAttribute(new Float32Array(ptType), 1));
			particleGeo.setIndex(new THREE.BufferAttribute(new Uint16Array(ptIdx), 1));
			particleGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.2, 1.3, 0), 6.2);
			const rbPos = [], rbNorm = [], rbUv = [], rbExtra = [], rbIdx = [];
			function pushRibbonCurve(pts, halfW, subId, modeId) {
				const curve = new THREE.CatmullRomCurve3(pts);
				const segs = 36;
				const vOff = rbPos.length / 3;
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
					rbPos.push(p.x + side.x * w * .35, p.y + w, p.z + side.z * w * .35);
					rbPos.push(p.x - side.x * w * .35, p.y - w, p.z - side.z * w * .35);
					rbNorm.push(0, 1, 0, 0, 1, 0);
					rbUv.push(t, 0, t, 1);
					rbExtra.push(subId, modeId, 0, 0, subId, modeId, 0, 0);
					if (i < segs) {
						const v0 = vOff + i * 2;
						const v1 = v0 + 1;
						rbIdx.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
					}
				}
			}
			pushRibbonCurve([
				new THREE.Vector3(-2.85, 1.55, .3),
				new THREE.Vector3(-1.45, 2.45, .72),
				new THREE.Vector3(.3, 2.74, .52),
				new THREE.Vector3(2.05, 2.18, .22),
				new THREE.Vector3(3.25, 1.35, -.25)
			], .24, 0, 0);
			pushRibbonCurve([
				new THREE.Vector3(-2.65, .46, .55),
				new THREE.Vector3(-1.15, .24, 1.68),
				new THREE.Vector3(.55, .34, 1.82),
				new THREE.Vector3(2.2, .74, 1.12),
				new THREE.Vector3(3.35, .44, .2)
			], .19, 1, 0);
			pushRibbonCurve([
				new THREE.Vector3(-2.25, 2.15, -.68),
				new THREE.Vector3(-.15, 2.78, -.4),
				new THREE.Vector3(1.85, 2.28, -.58),
				new THREE.Vector3(3.1, 1.62, -.88)
			], .19, 2, 0);
			function pushVeilPlane(x, y, z, w, h, rotY, rotX, rotZ, veilId) {
				const g = new THREE.PlaneGeometry(w, h, 1, 1);
				if (rotY) g.rotateY(rotY);
				if (rotX) g.rotateX(rotX);
				if (rotZ) g.rotateZ(rotZ);
				g.translate(x, y, z);
				const vOff = rbPos.length / 3;
				const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, gi = g.index;
				for (let i = 0; i < gp.count; i++) {
					rbPos.push(gp.getX(i), gp.getY(i), gp.getZ(i));
					rbNorm.push(gn.getX(i), gn.getY(i), gn.getZ(i));
					rbUv.push(gu.getX(i), gu.getY(i));
					rbExtra.push(veilId, 1, 0, 0);
				}
				for (let k = 0; k < gi.count; k++) rbIdx.push(gi.getX(k) + vOff);
				g.dispose();
			}
			pushVeilPlane(.52, 1.75, .78, .95, 2.8, 0, 0, -.52, 0);
			pushVeilPlane(1.32, 1.32, .56, .82, 2.4, 0, 0, -.54, 1);
			pushVeilPlane(-.35, 1.52, .82, .78, 2.3, 0, 0, -.48, 2);
			pushVeilPlane(.6, 1.62, .35, .88, 2.6, Math.PI / 2, .48, 0, 3);
			pushVeilPlane(-.42, 1.42, -.45, .78, 2.3, Math.PI / 2, .44, 0, 4);
			function pushVortex(xBase, yTop, yBot, rad, turns, id) {
				const pts = [];
				for (let i = 0; i <= 28; i++) {
					const t = i / 28;
					const ang = t * Math.PI * 2 * turns + id * 2.2;
					const r = rad * (.42 + .65 * t);
					pts.push(new THREE.Vector3(xBase + t * 1.35 + Math.cos(ang) * r, THREE.MathUtils.lerp(yTop, yBot, t), Math.sin(ang) * r));
				}
				pushRibbonCurve(pts, .2, id, 2);
			}
			pushVortex(1.72, 1.85, .28, .42, 1.15, 0);
			pushVortex(1.22, 1.35, .22, .46, 1.05, 1);
			const ribbonGeo = new THREE.BufferGeometry();
			ribbonGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rbPos), 3));
			ribbonGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(rbNorm), 3));
			ribbonGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(rbUv), 2));
			ribbonGeo.setAttribute("aExtra", new THREE.BufferAttribute(new Float32Array(rbExtra), 4));
			ribbonGeo.setIndex(new THREE.BufferAttribute(new Uint16Array(rbIdx), 1));
			ribbonGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(.4, 1.4, 0), 4.8);
			const moteCount = scaleCount(84);
			const motePos = new Float32Array(moteCount * 3);
			const moteSeed = new Float32Array(moteCount * 3);
			for (let i = 0; i < moteCount; i++) {
				const cl = bushMounds[i % bushMounds.length];
				motePos[i * 3 + 0] = cl.center.x + (rand() - .5) * cl.radii.x * 2.5;
				motePos[i * 3 + 1] = Math.max(.3, cl.center.y + (rand() - .35) * cl.radii.y * 2.3);
				motePos[i * 3 + 2] = cl.center.z + (rand() - .5) * cl.radii.z * 2.2;
				moteSeed[i * 3 + 0] = rand() * 6.28318;
				moteSeed[i * 3 + 1] = 1 + Math.floor(rand() * 2);
				moteSeed[i * 3 + 2] = rand();
			}
			const moteGeo = new THREE.BufferGeometry();
			moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
			moteGeo.setAttribute("aSeed", new THREE.BufferAttribute(moteSeed, 3));
			moteGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(.1, 1.2, 0), 4.2);
			return {
				opaqueGeo,
				particleGeo,
				ribbonGeo,
				moteGeo
			};
		}
		let sharedEntry = null;
		if (__wcBushSharedCache) {
			let byQuality = __wcBushSharedCache.get(THREE);
			if (!byQuality) {
				byQuality = Object.create(null);
				__wcBushSharedCache.set(THREE, byQuality);
			}
			if (!byQuality[qKey]) {
				const geos = buildSharedGeometries();
				byQuality[qKey] = {
					atlas: buildSharedAtlas(),
					opaqueGeo: geos.opaqueGeo,
					particleGeo: geos.particleGeo,
					ribbonGeo: geos.ribbonGeo,
					moteGeo: geos.moteGeo,
					refs: 0,
					parentMap: byQuality,
					key: qKey
				};
			}
			sharedEntry = byQuality[qKey];
			sharedEntry.refs++;
		} else {
			const geos = buildSharedGeometries();
			sharedEntry = {
				atlas: buildSharedAtlas(),
				opaqueGeo: geos.opaqueGeo,
				particleGeo: geos.particleGeo,
				ribbonGeo: geos.ribbonGeo,
				moteGeo: geos.moteGeo,
				refs: 1,
				parentMap: null,
				key: qKey
			};
		}
		const sharedUniforms = {
			uAtlas: { value: sharedEntry.atlas },
			uTime: { value: 0 },
			uCycle: { value: cfg.cycleDuration },
			uGust: { value: 0 },
			uBend: { value: 0 },
			uCanopyBend: { value: 0 },
			uFlutter: { value: 0 },
			uWindStrength: { value: cfg.windStrength },
			uDensity: { value: cfg.leafDensity },
			uGrain: { value: cfg.grainStrength },
			uGlowIntensity: { value: cfg.glowIntensity },
			uRibbonOpacity: { value: cfg.ribbonOpacity },
			uBgLightness: { value: cfg.bgLightness },
			uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
			uLightDir: { value: new THREE.Vector3(.64, .72, .34).normalize() },
			uLeafLight: { value: new THREE.Color(cfg.leafLightColor) },
			uLeafMid: { value: new THREE.Color(cfg.leafMidColor) },
			uLeafShadow: { value: new THREE.Color(cfg.leafShadowColor) },
			uMossColor: { value: new THREE.Color(cfg.mossColor) },
			uGlowColor: { value: new THREE.Color(cfg.glowColor) }
		};
		const opaqueMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			side: THREE.DoubleSide,
			transparent: false,
			vertexShader: `
      uniform float uTime;
      uniform float uCycle;
      uniform float uCanopyBend;
      uniform float uWindStrength;
      uniform float uFlutter;
      attribute vec2 aLocalUv;
      attribute vec4 aMeta;
      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying vec3 vClusterNormal;
      varying vec4 vMeta;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vUv = uv;
        vLocalUv = aLocalUv;
        vClusterNormal = normal;
        vMeta = aMeta;

        vec3 p = position;
        float mode = aMeta.w;
        float phase = aMeta.y;
        float hNorm = clamp(p.y / 2.5, 0.0, 1.0);
        float wBase = 6.2831853 / uCycle;
        float xNorm = clamp((p.x + 2.4) / 4.8, 0.0, 1.0);
        float waveRipple = 1.0 + 0.17 * sin(uTime * wBase * 3.0 - xNorm * 2.5);
        float bend = hNorm * hNorm * uCanopyBend * uWindStrength * waveRipple;
        float edgeWeight = length(aLocalUv - 0.5) * 2.0;

        float bendScale = (mode < 0.5) ? 0.36 : (mode < 1.5) ? 0.42 : (mode > 6.5) ? 0.54 : 0.48;
        float flutterAmp = (mode < 0.5) ? 0.018 : (mode > 6.5) ? 0.062 : (mode > 3.5 && mode < 4.5) ? 0.052 : 0.056;
        float tipBias = (mode > 3.5 && mode < 4.5) ? (aLocalUv.y * aLocalUv.y) : edgeWeight;

        p.x += bend * bendScale + sin(uTime * wBase * 11.0 + phase * 3.0 + p.x * 2.4) * flutterAmp * (0.25 + uFlutter) * tipBias * (0.35 + 0.65 * hNorm);
        p.y -= abs(bend) * hNorm * 0.10 - cos(uTime * wBase * 8.0 + phase) * 0.022 * uFlutter * tipBias;
        p.z += bend * 0.09 + cos(uTime * wBase * 7.0 + phase * 2.0) * 0.024 * uFlutter * tipBias;

        vLocalPos = p;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
			fragmentShader: `
      uniform sampler2D uAtlas;
      uniform float uTime;
      uniform float uCycle;
      uniform vec3 uLightDir;
      uniform vec3 uLeafLight;
      uniform vec3 uLeafMid;
      uniform vec3 uLeafShadow;
      uniform vec3 uMossColor;
      uniform vec3 uGlowColor;
      uniform float uGrain;
      uniform float uGlowIntensity;
      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying vec3 vClusterNormal;
      varying vec4 vMeta;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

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
        vec4 tex = texture2D(uAtlas, vUv);
        float mode = vMeta.w;
        float cut = (mode > 6.5) ? 0.38 : (mode > 2.5 && mode < 3.5) ? 0.48 : 0.43;
        if (tex.a < cut) discard;

        vec3 N = normalize(vClusterNormal);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 col;

        if (mode < 0.5) {
          // Layer01: Grounded basal shadow skirt
          float baseLit = clamp(dot(N, L) * 0.30 + 0.16 + vMeta.x * 0.5, 0.10, 0.65);
          float tone = clamp(baseLit + (tex.r - 0.68) * 0.50 + vMeta.z * 0.08, 0.04, 0.82);
          col = mix(uLeafShadow * vec3(0.84, 0.96, 1.10), uLeafMid * 0.88, smoothstep(0.08, 0.68, tone));
          col += vec3(0.036, 0.085, 0.084) * (smoothstep(0.58, 0.94, tex.r) * 0.5 + pow(1.0 - abs(dot(N, V)), 1.7) * 0.55);
        } else if (mode < 1.5) {
          // Layer02: Deep inner foliage core
          float baseLit = clamp(dot(N, L) * 0.34 + 0.26 + vMeta.x * 0.75, 0.12, 1.0);
          float tone = clamp(baseLit + (tex.r - 0.68) * 0.52 + vMeta.z * 0.10, 0.04, 1.0);
          col = mix(uLeafShadow * vec3(0.84, 0.95, 1.08), uLeafMid * 0.86, smoothstep(0.08, 0.66, tone));
          col = mix(col, uLeafLight * 0.80, smoothstep(0.72, 0.98, tone));
          col += vec3(0.032, 0.075, 0.078) * smoothstep(0.62, 0.96, tex.r);
        } else if (mode < 2.5) {
          // Layer03: Hero outer billowing leaf clouds (single-octave paper grain + watercolor backrun)
          float paper = (noise2(vLocalPos.xy * 13.5) - 0.5) * 0.13 * uGrain;
          float underAO = clamp(N.y, -1.0, 1.0) * 0.28;
          float heightGrad = mix(-0.18, 0.14, smoothstep(0.28, 1.98, vLocalPos.y));
          float ndl = dot(N, L) * 0.46 + 0.34 + vMeta.x + underAO + heightGrad;
          float baseLit = clamp(ndl, 0.14, 1.0);
          float tone = clamp(baseLit + (tex.r - 0.68) * 0.56 + vMeta.z * 0.12 + paper, 0.04, 1.0);
          col = mix(uLeafShadow * vec3(0.88, 1.00, 1.12), uLeafMid, smoothstep(0.08, 0.54, tone));
          col = mix(col, uLeafLight * vec3(1.03, 1.01, 0.94), smoothstep(0.62, 0.94, tone));
          float rimLight = pow(1.0 - abs(dot(N, V)), 2.0) * smoothstep(0.56, 0.96, ndl);
          col += uLeafLight * rimLight * (0.12 + 0.12 * uGlowIntensity);
          float shadowZone = 1.0 - smoothstep(0.12, 0.46, baseLit);
          col += vec3(0.042, 0.098, 0.096) * (smoothstep(0.56, 0.94, tex.r) * 0.55 + pow(1.0 - abs(dot(N, V)), 1.7) * 0.65) * shadowZone;
          float edgeBackrun = smoothstep(0.44, 0.55, tex.a) * (1.0 - smoothstep(0.55, 0.78, tex.a));
          col = mix(col, col * vec3(0.76, 0.84, 0.80), edgeBackrun * 0.38 * uGrain);
        } else if (mode < 3.5) {
          // Layer04: Sunlit crown sprigs
          float shimmer = 0.5 + 0.5 * sin(uTime * (6.2831853 / uCycle) * 4.0 + vMeta.y);
          col = mix(uLeafLight, uGlowColor, 0.22 + 0.28 * uGlowIntensity * (0.65 + 0.35 * shimmer)) * (0.92 + tex.r * 0.15);
        } else if (mode < 4.5) {
          // Layer05: Tender young leaf-bud rosettes
          float ndl = dot(N, L) * 0.46 + 0.40 + vMeta.x * 0.7;
          col = mix(uLeafShadow, uLeafMid, smoothstep(0.08, 0.52, ndl));
          col = mix(col, uLeafLight, smoothstep(0.56, 0.88, ndl));
          col = mix(col, mix(uLeafLight, uGlowColor, 0.32), smoothstep(0.50, 0.92, vLocalUv.y) * 0.36) * (0.88 + tex.r * 0.18);
        } else if (mode < 5.5) {
          // Layer06: Velvety moss tufts
          vec3 base = mix(uLeafMid, uMossColor, 0.55 + 0.30 * vMeta.z);
          col = mix(uLeafShadow * 1.05, base, smoothstep(0.28, 0.90, tex.r));
        } else if (mode < 6.5) {
          // Layer07: Crevice shadow undercut
          col = mix(uLeafShadow * vec3(0.80, 0.94, 1.10), uLeafMid * 0.72, smoothstep(0.45, 0.96, tex.r));
        } else {
          // Layer15: Outer fringe leaf bouquets
          float ndl = dot(N, L) * 0.46 + 0.38 + vMeta.x;
          col = mix(uLeafShadow, uLeafMid, smoothstep(0.08, 0.54, ndl));
          col = mix(col, uLeafLight, smoothstep(0.60, 0.90, ndl)) * (0.86 + tex.r * 0.20);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
		});
		const particleMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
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
      attribute float aType;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      varying float vFacing;
      varying float vType;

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
        vType = aType;

        if (aType < 1.5 && aParam.z > uDensity) {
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

        if (aType < 0.5) {
          // Layer08: Hero 3D curved falling leaves
          float windPush = (1.55 + aParam.z * 1.65) * (0.45 + 0.65 * uWindStrength);
          float glideFreq = 3.4 + aParam.z * 2.5;
          float loft = sin(min(age * 3.2, 3.14159)) * (0.40 + 0.26 * aParam.z) * clamp(uWindStrength, 0.3, 1.5);
          vec3 center = aOrigin + vec3(
            windPush * pow(age, 0.80) + sin(age * glideFreq + aParam.z * 12.0) * 0.42 * age,
            loft - (0.32 * age + 1.85 * age * age) * (0.85 + 0.3 * aParam.z) + sin(age * glideFreq * 1.5 + aParam.z * 6.0) * 0.14,
            cos(age * glideFreq * 0.9 + aParam.z * 9.0) * 0.48 * age + (aParam.z - 0.5) * 0.85 * age
          );
          vAlpha = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.76, 1.0, age)) * smoothstep(0.05, 0.36, center.y);
          mat3 R = rotXYZ(vec3(age * (3.8 + aParam.z * 3.0) + aParam.z * 6.28, age * (2.8 + aParam.z * 2.0) + sin(age * glideFreq) * 0.85, sin(age * glideFreq + aParam.z * 4.0) * 1.15));
          vec3 nrm = normalize(R * normal);
          vFacing = abs(nrm.y) * 0.65 + (nrm.x * 0.5 + 0.5) * 0.35;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(center + R * (position * aParam.w), 1.0);
        } else if (aType < 1.5) {
          // Layer09: Micro leaf slivers
          float sweep = (2.05 + aParam.z * 1.75) * (0.42 + 0.68 * uWindStrength);
          vec3 pos = aOrigin + vec3(
            sweep * pow(age, 0.78) + sin(age * 8.0 + aParam.z * 10.0) * 0.24,
            sin(min(age * 3.14159, 3.14159)) * 0.34 - 1.15 * age * age + sin(age * 6.0 + aParam.z * 7.0) * 0.22,
            cos(age * 5.0 + aParam.z * 8.0) * 0.44 * age
          );
          vAlpha = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.72, 1.0, age)) * smoothstep(0.06, 0.38, pos.y);
          mat3 R = rotXYZ(vec3(age * 6.5 + aParam.z * 6.28, age * 5.2 + aParam.z * 4.1, age * 8.0 + aParam.z * 3.3));
          vFacing = abs((R * vec3(0.0, 0.0, 1.0)).y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos + R * (position * aParam.w), 1.0);
        } else if (aType < 2.5) {
          // Layer11: Watercolor pigment wisps (billboarded)
          vAlpha = sin(age * 3.14159) * 0.34 * clamp(uWindStrength, 0.25, 1.5);
          vFacing = 0.5;
          vec3 center = aOrigin + vec3(age * 1.55 * uWindStrength, age * 0.08 - age * age * 0.22, 0.0);
          float sc = aParam.w * (0.62 + age * 0.80);
          float ang = -0.16 + (aParam.z - 0.5) * 0.22;
          float c = cos(ang), s = sin(ang);
          vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
          mvCenter.xy += vec2(position.x * c - position.y * s, position.x * s + position.y * c) * sc;
          gl_Position = projectionMatrix * mvCenter;
        } else {
          // Layer14: Dew droplet streaks (velocity-aligned with zero-vector guard & modelViewMatrix rotation alignment)
          vec3 center = aOrigin + vec3(0.62 * age * uWindStrength, -1.85 * age * age, 0.0);
          vAlpha = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.72, 1.0, age)) * smoothstep(0.02, 0.18, center.y);
          vFacing = 1.0;
          vec3 velLocal = vec3(0.62 * uWindStrength, -3.7 * max(age, 0.08), 0.0);
          vec2 velRaw = (modelViewMatrix * vec4(velLocal, 0.0)).xy;
          vec2 velView = length(velRaw) > 1e-4 ? normalize(velRaw) : vec2(0.0, -1.0);
          vec2 upAxis = -velView;
          vec2 rightAxis = vec2(upAxis.y, -upAxis.x);
          vec4 mv = modelViewMatrix * vec4(center, 1.0);
          mv.xy += (rightAxis * position.x + upAxis * position.y) * aParam.w;
          gl_Position = projectionMatrix * mv;
        }
      }
    `,
			fragmentShader: `
      uniform sampler2D uAtlas;
      uniform vec3 uLeafLight;
      uniform vec3 uLeafMid;
      uniform vec3 uLeafShadow;
      uniform vec3 uGlowColor;
      uniform float uBgLightness;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      varying float vFacing;
      varying float vType;

      void main() {
        if (vAlpha <= 0.008) discard;
        if (vType < 0.5) {
          vec4 tex = texture2D(uAtlas, vUv);
          if (tex.a < 0.25) discard;
          vec3 base = mix(uLeafMid, uLeafLight, smoothstep(0.14, 0.74, vSeed * 0.45 + vFacing * 0.65));
          base = mix(uLeafShadow * 1.18, base, 0.42 + 0.58 * vFacing);
          base = mix(base, uGlowColor, pow(vFacing, 2.6) * 0.28) * (0.88 + tex.r * 0.24);
          gl_FragColor = vec4(base, tex.a * vAlpha);
        } else if (vType < 1.5) {
          vec4 tex = texture2D(uAtlas, vUv);
          if (tex.a < 0.28) discard;
          vec3 col = mix(uLeafMid, uLeafLight, clamp(vSeed * 0.55 + vFacing * 0.55, 0.0, 1.0));
          gl_FragColor = vec4(col * (0.88 + tex.r * 0.2), tex.a * vAlpha * 0.90);
        } else if (vType < 2.5) {
          vec4 tex = texture2D(uAtlas, vUv);
          vec3 darkCol = mix(uLeafLight, uGlowColor, 0.42 + 0.22 * vSeed);
          vec3 lightCol = mix(uLeafMid, uLeafLight, 0.45);
          gl_FragColor = vec4(mix(darkCol, lightCol, uBgLightness), tex.a * vAlpha);
        } else {
          float dx = (vUv.x - 0.5) * 2.0;
          float head = exp(-(dx * dx * 5.2 + pow((vUv.y - 0.24) * 3.5, 2.0)));
          float tail = exp(-(dx * dx * 8.0 + pow((vUv.y - 0.54) * 1.8, 2.0))) * 0.52;
          float a = clamp((head + tail) * vAlpha * mix(0.74, 0.46, uBgLightness), 0.0, 0.84);
          if (a < 0.01) discard;
          vec3 darkCol = mix(vec3(0.86, 1.0, 0.94), uGlowColor, 0.30);
          vec3 lightCol = vec3(0.32, 0.62, 0.58);
          gl_FragColor = vec4(mix(darkCol, lightCol, uBgLightness), a);
        }
      }
    `
		});
		const ribbonMat = new THREE.ShaderMaterial({
			uniforms: sharedUniforms,
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			vertexShader: `
      uniform float uTime;
      uniform float uCycle;
      attribute vec4 aExtra;
      varying vec2 vUv;
      varying vec2 vExtra;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vExtra = aExtra.xy;
        vec3 pos = position;
        if (aExtra.y < 0.5) {
          float wBase = 6.2831853 / uCycle;
          pos.y += sin(uv.x * 9.0 - uTime * wBase * 6.0 + aExtra.x * 2.0) * 0.08;
        }
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
			fragmentShader: `
      uniform sampler2D uAtlas;
      uniform float uTime;
      uniform float uCycle;
      uniform float uGust;
      uniform float uGlowIntensity;
      uniform float uRibbonOpacity;
      uniform float uBgLightness;
      uniform vec3 uGlowColor;
      uniform vec3 uLeafLight;
      uniform vec3 uLeafMid;
      varying vec2 vUv;
      varying vec2 vExtra;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      float sampleWindBrush(float u, float v) {
        // Atlas windBrush band: u [0..1] tiled via fract, v [120/512..248/512]
        return texture2D(uAtlas, vec2(fract(u), (120.0 + clamp(v, 0.0, 1.0) * 128.0) / 512.0)).a;
      }

      void main() {
        float mode = vExtra.y;
        if (mode < 0.5) {
          // Layer10: Low-sweeping wind brush ribbons
          float head = fract((uTime / uCycle) * 4.0 - 0.52 - vExtra.x * 0.16);
          float dist = vUv.x - head;
          float packet = smoothstep(-0.62, -0.08, dist) * (1.0 - smoothstep(0.0, 0.20, dist));
          float brush = sampleWindBrush(vUv.x * 1.2 - (uTime / uCycle) * 5.0, vUv.y);
          float envFade = pow(sin(vUv.x * 3.14159), 1.1) * sin(vUv.y * 3.14159);
          float bgScale = mix(0.82, 0.52, uBgLightness);
          float frontSoften = (abs(vExtra.x - 1.0) < 0.2) ? 0.58 : 1.0;
          float alpha = clamp(brush * packet * envFade * (0.24 + 0.76 * uGust) * bgScale * frontSoften * uRibbonOpacity, 0.0, 0.78);
          if (alpha < 0.01) discard;
          float core = smoothstep(0.45, 0.92, brush);
          vec3 darkBgCol = mix(mix(uLeafMid, uLeafLight, 0.55), uGlowColor, core * 0.65);
          vec3 lightBgCol = mix(uLeafMid, uLeafLight, 0.35 + core * 0.35);
          gl_FragColor = vec4(mix(darkBgCol, lightBgCol, uBgLightness), alpha);
        } else if (mode < 1.5) {
          // Layer13: Dappled light veils
          vec3 V = normalize(cameraPosition - vWorldPos);
          float viewFade = pow(abs(dot(normalize(vWorldNormal), V)), 1.4);
          float wBase = 6.2831853 / uCycle;
          float horiz = sin(vUv.x * 3.14159);
          float rays = 0.65 + 0.35 * sin(vUv.x * 15.70796 + vExtra.x * 1.4);
          float vert = smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.58, 1.0, vUv.y));
          float pulse = 0.74 + 0.26 * sin(uTime * wBase * 2.0 + vExtra.x * 2.1);
          float a = horiz * horiz * rays * vert * pulse * viewFade * 0.28 * (0.42 + 0.58 * uGlowIntensity);
          if (a < 0.004) discard;
          vec3 col = mix(uGlowColor, vec3(0.90, 0.82, 0.38), uBgLightness * 0.78);
          gl_FragColor = vec4(col, a);
        } else {
          // Layer16: Leeward downdraft watercolor swirls
          float windowA = smoothstep(2.9, 4.0, uTime) * (1.0 - smoothstep(6.6, 8.2, uTime));
          if (windowA < 0.005) discard;
          float brush = sampleWindBrush(vUv.x * 1.2 - (uTime / uCycle) * 4.0, vUv.y);
          float env = sin(vUv.x * 3.14159) * pow(sin(vUv.y * 3.14159), 1.2);
          float bgScale = mix(0.72, 0.52, uBgLightness);
          float a = clamp(brush * env * windowA * bgScale * uRibbonOpacity, 0.0, 0.76);
          if (a < 0.01) discard;
          vec3 darkCol = mix(uLeafLight, uGlowColor, 0.52);
          vec3 lightCol = mix(uLeafMid, uLeafLight, 0.45);
          gl_FragColor = vec4(mix(darkCol, lightCol, uBgLightness), a);
        }
      }
    `
		});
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
      uniform float uPixelRatio;
      attribute vec3 aSeed;
      varying float vAlpha;
      void main() {
        float wBase = 6.2831853 / uCycle;
        float harm = aSeed.y;
        vec3 p = position;
        p.x += sin(uTime * wBase * harm + aSeed.x) * 0.22 + uGust * 0.55 * uWindStrength * aSeed.z;
        p.y += cos(uTime * wBase * harm + aSeed.x) * 0.18;
        p.z += sin(uTime * wBase * harm + aSeed.x * 1.3) * 0.18;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float baseSize = (15.0 + 18.0 * aSeed.z) * (0.68 + 0.52 * uGlowIntensity) * uPixelRatio;
        gl_PointSize = clamp(baseSize / max(1.0, -mv.z) * 4.4, 2.4, 22.0);
        vAlpha = (0.38 + 0.62 * (0.5 + 0.5 * sin(uTime * wBase * 3.0 + aSeed.x))) * (0.32 + 0.68 * uGlowIntensity);
      }
    `,
			fragmentShader: `
      uniform vec3 uGlowColor;
      uniform vec3 uLeafLight;
      uniform float uBgLightness;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 7.5);
        float halo = exp(-d * d * 2.1) * 0.48;
        vec3 darkCol = mix(uGlowColor, vec3(1.0, 1.0, 0.92), core * 0.58);
        vec3 lightCol = mix(mix(uLeafLight, uGlowColor, 0.55), vec3(1.0, 0.99, 0.86), core * 0.78);
        vec3 col = mix(darkCol, lightCol, uBgLightness);
        float bgAlpha = mix(0.84, 0.48, uBgLightness);
        gl_FragColor = vec4(col, clamp((core + halo) * vAlpha * bgAlpha, 0.0, 0.90));
      }
    `
		});
		const opaqueMesh = new THREE.Mesh(sharedEntry.opaqueGeo, opaqueMat);
		opaqueMesh.name = "Batch01_OpaqueFoliage_8Layers";
		opaqueMesh.frustumCulled = true;
		root.add(opaqueMesh);
		const particleMesh = new THREE.Mesh(sharedEntry.particleGeo, particleMat);
		particleMesh.name = "Batch02_FallingParticles_4Layers";
		particleMesh.frustumCulled = true;
		particleMesh.userData.objectEffect = true;
		root.add(particleMesh);
		const ribbonMesh = new THREE.Mesh(sharedEntry.ribbonGeo, ribbonMat);
		ribbonMesh.name = "Batch03_WindAndLightRibbons_3Layers";
		ribbonMesh.frustumCulled = true;
		ribbonMesh.userData.objectEffect = true;
		root.add(ribbonMesh);
		const motePoints = new THREE.Points(sharedEntry.moteGeo, moteMat);
		motePoints.name = "Batch04_SunDappledMotes_1Layer";
		motePoints.frustumCulled = true;
		motePoints.userData.objectEffect = true;
		root.add(motePoints);
		function evaluateGustEnvelope(t) {
			return smoothstep(t, 1.4, 2.75) * (1 - smoothstep(t, 4.1, 6.8));
		}
		function evaluateStemBend(t) {
			const ambient = Math.sin(t / cfg.cycleDuration * Math.PI * 2) * .09;
			const gust = evaluateGustEnvelope(t);
			const dtR = t > 5 ? t - 5 : 0;
			const rebound = Math.exp(-dtR * 1.12) * Math.sin(dtR * 4.2) * smoothstep(t, 5, 5.45) * (1 - smoothstep(t, 8.4, 9.8)) * -.42;
			return ambient + gust * 1.15 + rebound;
		}
		function setTime(t) {
			const cycle = cfg.cycleDuration;
			const ct = (t % cycle + cycle) % cycle;
			const ctLag = ((ct - .22 * cfg.swayLag) % cycle + cycle) % cycle;
			const gust = evaluateGustEnvelope(ct);
			const stemBend = evaluateStemBend(ct);
			const canopyBend = evaluateStemBend(ctLag) * 1.16;
			const flutter = .16 + gust * 1.18 + Math.abs(canopyBend - stemBend) * 1.55;
			sharedUniforms.uTime.value = ct;
			sharedUniforms.uGust.value = gust;
			sharedUniforms.uBend.value = stemBend;
			sharedUniforms.uCanopyBend.value = canopyBend;
			sharedUniforms.uFlutter.value = flutter;
		}
		function setParams(partial) {
			Object.assign(cfg, partial);
			if (partial.leafLightColor) sharedUniforms.uLeafLight.value.set(partial.leafLightColor);
			if (partial.leafMidColor) sharedUniforms.uLeafMid.value.set(partial.leafMidColor);
			if (partial.leafShadowColor) sharedUniforms.uLeafShadow.value.set(partial.leafShadowColor);
			if (partial.mossColor) sharedUniforms.uMossColor.value.set(partial.mossColor);
			if (partial.glowColor) sharedUniforms.uGlowColor.value.set(partial.glowColor);
			if (partial.windStrength !== void 0) sharedUniforms.uWindStrength.value = partial.windStrength;
			if (partial.grainStrength !== void 0) sharedUniforms.uGrain.value = partial.grainStrength;
			if (partial.glowIntensity !== void 0) sharedUniforms.uGlowIntensity.value = partial.glowIntensity;
			if (partial.ribbonOpacity !== void 0) sharedUniforms.uRibbonOpacity.value = partial.ribbonOpacity;
			if (partial.bgLightness !== void 0) sharedUniforms.uBgLightness.value = partial.bgLightness;
			if (partial.leafDensity !== void 0) sharedUniforms.uDensity.value = partial.leafDensity;
		}
		let isDisposed = false;
		function dispose() {
			if (isDisposed) return;
			isDisposed = true;
			opaqueMat.dispose();
			particleMat.dispose();
			ribbonMat.dispose();
			moteMat.dispose();
			if (sharedEntry) {
				sharedEntry.refs--;
				if (sharedEntry.refs <= 0) {
					sharedEntry.atlas.dispose();
					sharedEntry.opaqueGeo.dispose();
					sharedEntry.particleGeo.dispose();
					sharedEntry.ribbonGeo.dispose();
					sharedEntry.moteGeo.dispose();
					if (sharedEntry.parentMap) delete sharedEntry.parentMap[sharedEntry.key];
				}
				sharedEntry = null;
			}
		}
		setTime(3.1);
		return {
			group: root,
			setTime,
			setParams,
			dispose,
			cycleDuration: cfg.cycleDuration,
			layerCount: 16,
			drawCallCount: 4
		};
	}
	const defaultOptions = Object.fromEntries(watercolorBushSpec.controls.map((control) => [control.key, control.default]));
	function createWatercolorBush(options = {}) {
		const settings = { ...defaultOptions };
		function apply(values) {
			for (const control of watercolorBushSpec.controls) {
				const value = values[control.key];
				if (control.type === "color") {
					if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) settings[control.key] = value;
				} else if (Number.isFinite(value)) settings[control.key] = Math.min(control.max, Math.max(control.min, value));
			}
		}
		apply(options);
		const initial = Object.assign({}, settings);
		const asset = createWatercolorBushVFX(three, settings);
		const group = new three.Group();
		group.name = "watercolor-bush";
		group.userData = {
			units: "meters",
			origin: "base-center"
		};
		group.add(asset.group);
		const materials = [...new Set(asset.group.children.map((o) => o.material))];
		group.updateMatrixWorld(true);
		const modelBounds = new three.Box3();
		for (const o of asset.group.children) if (!o.userData.objectEffect) modelBounds.expandByObject(o);
		const stats = Object.freeze({
			triangles: countObjectTriangles(group),
			layers: asset.layerCount
		});
		const startTime = 3.1;
		let time = startTime;
		let disposed = false;
		function setTime(seconds) {
			if (disposed || !Number.isFinite(seconds)) return;
			const cycle = asset.cycleDuration;
			time = (seconds % cycle + cycle) % cycle;
			asset.setTime(time);
		}
		function setOptions(values = {}) {
			if (disposed) return;
			apply(values);
			asset.setParams(settings);
			asset.setTime(time);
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
				return Object.assign({}, settings);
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
			const source = new three.DataTexture(data, width, height, three.RGBAFormat, three.FloatType);
			source.mapping = three.EquirectangularReflectionMapping;
			source.needsUpdate = true;
			const saved = {
				target: renderer.getRenderTarget(),
				face: renderer.getActiveCubeFace(),
				mip: renderer.getActiveMipmapLevel(),
				viewport: renderer.getViewport(new three.Vector4()),
				scissor: renderer.getScissor(new three.Vector4()),
				test: renderer.getScissorTest(),
				auto: renderer.autoClear
			};
			const pmrem = new three.PMREMGenerator(renderer);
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
exports.buildObjectDemo = buildObjectDemo;
exports.createRuntimeObject = createWatercolorBush;
return exports;
})({}, THREE);
const buildObjectDemo = __vfxModule.buildObjectDemo;
const createRuntimeObject = __vfxModule.createRuntimeObject;

export const defaultOptions={"leafLightColor":"#84c960","leafMidColor":"#4e9657","leafShadowColor":"#264a44","mossColor":"#67cf3c","glowColor":"#c8f285","windStrength":1,"leafDensity":1,"swayLag":1,"grainStrength":0.8,"glowIntensity":0.52,"ribbonOpacity":1};
export function createGameObject(options={}){return createRuntimeObject({...defaultOptions,...options});}
export default createGameObject;

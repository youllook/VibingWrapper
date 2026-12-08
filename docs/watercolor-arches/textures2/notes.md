# 水彩素材第 2 批

以內建 ImageGen 逐張生成，四次都使用 `style-ref.png` 作為風格參考。

| 檔案 | 交付尺寸 | 透明背景 |
| --- | --- | --- |
| `forest.png` | 2048 × 768 | 有 RGBA alpha。樹冠上方透明，底邊霧色完全不透明。 |
| `sky.png` | 2048 × 1024 | 無。整張為不透明 RGB。 |
| `grass.png` | 1024 × 1024 | 有 RGBA alpha。草葉間保留透明空隙，草叢貼齊底緣。 |
| `litter.png` | 1024 × 1024 | 有 RGBA alpha。落葉堆置中，最寬和最高處約佔畫布 70%。 |

`forest.png` 可左右平鋪。輸出時對左右邊緣做局部羽化，並將底邊霧色收至完全不透明。已確認最左、最右像素列的 RGBA 逐像素一致，並以深、淺底色目視檢查兩張並排的接縫。

天空由 1774 × 887 等比放大，草叢由 1254 × 1254 等比縮小。落葉堆從 1254 × 1254 原圖等比縮小，再置中於透明畫布。

## 實際生成提示詞

### forest.png

`transparent_background=true`

```text
Use case: stylized-concept.
Asset type: horizontally repeating distant woodland billboard texture for a realtime 3D autumn wallpaper. Generate a single ultra-wide panoramic strip, 2048 × 768 or the closest available 8:3 aspect ratio.
Image 1: style reference. Match the distant autumn forest in the middle-right of the painting. Use hand-painted wet-on-wet watercolor on fine cold-pressed paper, soft pigment blooms, granular brush marks, and restrained detail at atmospheric distance.
Paint a continuous distant forest band in a straight-on, eye-level view, all the way from the left edge to the right edge. Layer muted golden-yellow and amber-orange deciduous crowns in front, dusty blue-green firs behind and between them, and faint silhouettes melting into pale blue mist in the distance. The irregular upper outer edge consists of small rounded treetops and pointed fir tips. Above this skyline must be physically empty RGBA alpha, including the spaces around the treetops. Keep the crowns comfortably clear of the top boundary. Below the treetops, keep the mass filled. Along the full bottom border, fully opaque, light dusty blue-grey watercolor mist runs flush to the edge. No separate ground plane or horizon stroke.
The left and right edges must wrap horizontally with matching canopy height and foliage/mist colors at each corresponding height, as though a single continuous forest were being sampled around a cylinder. Trees and washes flow naturally through both side borders with no margin or visible seam, and no focal tree at the join.
True transparent background outside the silhouette. No checkerboard, white matte, sky fill, frame, stone arch, fence, path, buildings, foreground elements, text, logo or watermark.
```

### sky.png

`transparent_background=false`

```text
Use case: stylized-concept.
Asset type: opaque watercolor sky background for a realtime 3D autumn wallpaper. One wide image, 2048 × 1024 or the closest available 2:1 aspect ratio.
Image 1: style reference. Match the airy sky beyond the trees, with hand-painted pale blue watercolor, soft wet-on-wet pigment blooms and fine cold-pressed paper grain. Adapt the palette and brushwork to a full-frame sky texture.
Paint a light, warm autumn sky only. At the top a thin pale sky-blue wash transitions softly into warm off-white as it moves down, with the lower edge nearly ivory. Place a few loose, fluffy white watercolor clouds mainly in the left half and center, with soft broken edges and subtle shapes. Keep the upper-right quadrant quiet and clean, with pale blue wash and paper texture only. Keep the overall painting airy and low contrast with ample airy negative space and full-bleed pigment wash.
Keep the entire image opaque. No terrain, horizon, tree, branch, falling leaves, stone, structures, lettering, logo, border or watermark.
```

### grass.png

`transparent_background=true`

```text
Use case: stylized-concept.
Asset type: isolated square cutout for a realtime 3D autumn wallpaper, 1024 × 1024. Transparent RGBA canvas.
Image 1: style reference. Match the hand-painted dry grasses in the foreground, with loose soft wet-on-wet watercolor strokes, golden ochre and straw pigment, slight pigment blooms and fine cold-pressed paper grain inside the painted marks.
Paint one broad clump of golden dry grass, straight-on at plant height. Numerous very fine, long tapering blades and delicate stems grow up from the frame's bottom edge and bend conspicuously to the right in the wind, sweeping as graceful, loose brush marks. Weave in a few small white wildflowers and two or three russet-red autumn leaves nestled among the grass. The roots of the clump meet the very bottom pixel edge with no empty strip beneath. The mass spans the width at its base and tapers up to an open uneven top, with transparent breathing room above and transparent gaps between the fine blades. Preserve the finest tips and white petals clearly in alpha.
Show only the plant cutout with genuine transparent background. No ground patch, dirt, shadow plane, white matte, checkerboard, horizon, lettering, logo or watermark.
```

### litter.png

`transparent_background=true`

```text
Use case: stylized-concept.
Asset type: isolated square ground decal for a realtime 3D autumn wallpaper, 1024 × 1024. True transparent RGBA canvas.
Image 1: style reference. Match the leaves scattered across the foreground path, capturing the hand-painted wet watercolor, soft irregular pigment pooling, granular cold-pressed paper texture, warm bright ochres, orange, and russet red.
Paint one natural irregular pile of overlapping red, orange, and golden-yellow maple leaves, viewed straight down from overhead, with varied orientations and identifiable lobed maple silhouettes. Keep the pile centered, about 70 percent of the canvas width and height at its widest points, with a dense layered center and a few loosely scattered individual leaves along the uneven outer edge. Use soft detail in the veins and small painted contact shadows only where leaves overlap. Preserve the irregular edge and transparent gaps between scattered leaves.
The background must be genuine alpha, including generous clear space on all four sides. No ground, rock, branches, surrounding shadow, white paper rectangle, checkerboard, text, logo or watermark.
```


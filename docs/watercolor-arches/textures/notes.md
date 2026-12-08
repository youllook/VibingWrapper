# 水彩無縫貼圖

五張貼圖均以內建 ImageGen 生成，並使用 `style-ref.png` 作為畫風與配色參考。原圖為 1254×1254，交件 PNG 統一為 1024×1024，輸出時對相對邊緣做局部漸變。爬藤貼圖保留 ImageGen 產生的 alpha。

驗證包含相對邊界的像素比對、2×2 平鋪目視檢查，以及原始尺寸接縫交會處檢查。五張圖的左右與上下邊界像素逐值一致。`moss.png` 另疊在 `stone.png` 上檢查，約 27.9% 的像素完全透明。

## stone.png

平鋪確認通過。可沿水平與垂直方向重複，輸出為 RGB PNG。

```text
Use case: stylized-concept.
Create a single 1024 x 1024 square, seamless, repeatable material texture for a real-time 3D wallpaper. The provided style-ref.png is a style and palette reference. Match its transparent watercolor, visible fine cold-pressed paper tooth, soft pigment blooms and granulation, loose yet clearly defined brushwork, breathing room, and soft afternoon light. Use even illumination with no directional cast shadows, no perspective, no camera tilt, no vignette, no frame, and no border. Show the full-bleed tile at 1:1, with no text, logo, or watermark.
Plan the painting on a fully wrapping square canvas. The left and right edges and the top and bottom edges must meet continuously, including tones, paper grain and any motifs crossing a boundary. Keep the tile visually even so its original boundaries disappear when repeated in both directions. Output only one tile.
Subject and view: straight-on orthographic view of the old stone masonry shown on the arch in the reference. Fill the entire square with a close-up of its stonework alone. Paint varied irregular gray-beige limestone blocks, around five to six staggered courses, with gray recessed-looking mortar painted as soft narrow lines, muted sage and ochre weathering, watercolor pooling, and small mostly soft stone chips. Render the stone faces matte and flat-lit. Continue the courses, mortar lines, and partial blocks seamlessly through the edges. Do not depict the arch silhouette, opening, any separate object, or ground.
```

## path.png

平鋪確認通過。可沿水平與垂直方向重複，輸出為 RGB PNG。

```text
Use case: stylized-concept.
Create a single 1024 x 1024 square, seamless, repeatable material texture for a real-time 3D wallpaper. The provided style-ref.png is a style and palette reference. Match its transparent watercolor, visible fine cold-pressed paper tooth, soft pigment blooms and granulation, loose yet clearly defined brushwork, breathing room, and soft afternoon light. Use even illumination with no directional cast shadows, no perspective, no camera tilt, no vignette, no frame, and no border. Show the full-bleed tile at 1:1, with no text, logo, or watermark.
Plan the painting on a fully wrapping square canvas. The left and right edges and the top and bottom edges must meet continuously, including tones, paper grain and any motifs crossing a boundary. Keep the tile visually even so its original boundaries disappear when repeated in both directions. Output only one tile.
Subject and view: exactly overhead view of a warm beige compacted forest footpath surface. Fill the entire square with the path material, using soft warm sand and light buff washes with breathable exposed paper grain. Scatter a modest number of small autumn leaves in muted vermilion, golden yellow, and burnt orange and a few little rounded gray-beige pebbles, all seen from directly above. Leave open earth visible in most of the square, with loose, fairly even scattering. Keep details small relative to the full tile. No visible path outline, banks, grass borders, tracks, or horizon.
```

## ground.png

平鋪確認通過。可沿水平與垂直方向重複，輸出為 RGB PNG。

```text
Use case: stylized-concept.
Create a single 1024 x 1024 square, seamless, repeatable material texture for a real-time 3D wallpaper. The provided style-ref.png is a style and palette reference. Match its transparent watercolor, visible fine cold-pressed paper tooth, soft pigment blooms and granulation, loose yet clearly defined brushwork, breathing room, and soft afternoon light. Use even illumination with no directional cast shadows, no perspective, no camera tilt, no vignette, no frame, and no border. Show the full-bleed tile at 1:1, with no text, logo, or watermark.
Plan the painting on a fully wrapping square canvas. The left and right edges and the top and bottom edges must meet continuously, including tones, paper grain and any motifs crossing a boundary. Keep the tile visually even so its original boundaries disappear when repeated in both directions. Output only one tile.
Subject and view: true top-down orthographic view of the autumn grass beside the woodland path. Fill the square edge-to-edge with close-cropped loose tufts and short strokes of dried yellow grass, muted olive green, warm straw and small earth gaps, plus occasional scattered small red-orange leaves. Use soft earth and olive washes under the grasses, a warm overall palette and a gently darker overall value than a warm beige dirt path. Keep the coverage and value consistent across the tile. No upright scene, individual large plants, path edge, or horizon.
```

## snow.png

平鋪確認通過。可沿水平與垂直方向重複，輸出為 RGB PNG。

```text
Use case: stylized-concept.
Create a single 1024 x 1024 square, seamless, repeatable material texture for a real-time 3D wallpaper. The provided style-ref.png is a style and palette reference. Match its transparent watercolor, visible fine cold-pressed paper tooth, soft pigment blooms and granulation, loose yet clearly defined brushwork, breathing room, and soft afternoon light. Use even illumination with no directional cast shadows, no perspective, no camera tilt, no vignette, no frame, and no border. Show the full-bleed tile at 1:1, with no text, logo, or watermark.
Plan the painting on a fully wrapping square canvas. The left and right edges and the top and bottom edges must meet continuously, including tones, paper grain and any motifs crossing a boundary. Keep the tile visually even so its original boundaries disappear when repeated in both directions. Output only one tile.
Subject and view: exact top-down orthographic view of an even surface of fresh white snow. Keep most of the tile the warm-white color of unpainted paper with quiet cold-pressed tooth. Add only very pale, translucent powder-blue washes for shallow, non-directional soft snow undulations, with delicate feathered edges and exceptionally little detail. Spread these mild tonal variations consistently across the tile so there are no streaks, directional shading, or dominant motifs in repeated use. No footprints, debris, plants, horizon, or scene elements.
```

## moss.png

平鋪確認通過。可沿水平與垂直方向重複，輸出為含 alpha 的 RGBA PNG。

```text
Use case: stylized-concept.
Create a single 1024 x 1024 square, seamless, repeatable material texture for a real-time 3D wallpaper. The provided style-ref.png is a style and palette reference. Match its transparent watercolor, visible fine cold-pressed paper tooth, soft pigment blooms and granulation, loose yet clearly defined brushwork, breathing room, and soft afternoon light. Use even illumination with no directional cast shadows, no perspective, no camera tilt, no vignette, no frame, and no border. Show the full-bleed tile at 1:1, with no text, logo, or watermark.
Plan the painting on a fully wrapping square canvas. The left and right edges and the top and bottom edges must meet continuously, including tones, paper grain and any motifs crossing a boundary. Keep the tile visually even so its original boundaries disappear when repeated in both directions. Output only one tile.
Subject and view: orthographic straight-on view of a sparse, repeating overlay of creeping ivy and moss for layering over the stone material. Small clusters of muted brick-red and burnt-orange ivy leaves on fine twisting brown stems, with distinct low patches of stippled moss in muted warm olive and forest green. Paint the leaves and moss with the reference's watercolor granulation and clean organic silhouettes. Keep broad open gaps between the foliage clusters and moss patches so the underlying stone will show through. Use genuine PNG alpha, with fully transparent empty areas and subtly antialiased organic watercolor edges, no paper fill behind the motifs. Keep the growth naturally scattered across the texture and arrange the transparent spaces and clipped motifs to continue across the corresponding opposite edges. No displayed checkerboard, wall, white backing, background wash, ground, or decorative frame.
```

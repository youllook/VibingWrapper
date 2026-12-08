# 水彩素材第 3 批

七張皆使用內建 ImageGen 生成，每次呼叫皆開啟 `transparent_background: true`。PNG 使用 RGBA。

## 交件與檢查

| 檔名 | 尺寸 | 透明背景與下緣 | 森林左右平鋪 |
|---|---|---|---|
| `forest_winter.png` | 2048 × 768 | 樹冠上方透明，末 8 列完全不透明 | 可 |
| `forest_spring.png` | 2048 × 768 | 樹冠上方透明，末 8 列完全不透明 | 可 |
| `forest_summer.png` | 2048 × 768 | 樹冠上方透明，末 8 列完全不透明 | 可 |
| `grass_spring.png` | 1024 × 1024 | 背景與草葉間隙透明，草叢底部貼齊下緣 | 不適用 |
| `grass_summer.png` | 1024 × 1024 | 背景與草葉間隙透明，草叢底部貼齊下緣 | 不適用 |
| `grass_winter.png` | 1024 × 1024 | 背景與草莖間隙透明，雪堆貼齊下緣 | 不適用 |
| `petals.png` | 1024 × 1024 | 背景與散落物之間透明，主體約占寬 69%、高 71% | 不適用 |

整理輸出時清除近乎透明的殘留像素，並以保留 Alpha 的縮放將草叢與花瓣輸出為方圖。花瓣置中留邊。森林以局部重疊混合銜接左右邊界，並將下緣霧帶漸進補至完全不透明。三張森林的最左與最右像素欄逐列比對，RGBA 完全相同。平鋪接縫和方圖透明區均在深、淺底色上目視檢查。

## 實際生成提示詞

### `forest_winter.png`

初次生成依序傳入 `ref-forest.png` 與 `style-ref.png`。

```text
Use case: lighting-weather. Create one production-ready watercolor parallax forest texture for a real-time 3D wallpaper, an ultra-wide 2048×768 PNG (8:3). The first image (ref-forest.png) is the autumn layout reference: preserve its scale, horizon height, multiple densely interleaved layers, low gently uneven skyline, and the way trees dissolve into blue-white watercolor mist at the base. Keep the upper roughly 30% empty and genuinely transparent, with true alpha immediately above and between the upper treetop silhouettes; no sky, checkerboard or white backdrop. Paint the pale blue-white fog all the way to the bottom; the entire bottom edge must be fully opaque. Continue forest and mist through both side edges, with matching silhouettes, density, color and opacity at the join so the forest repeats seamlessly horizontally. Keep the treetops small in scale as in the reference, no tall central hero, and keep the crop full bleed left, right, and bottom.
Winter: Snow-coated dark blue-green spruces interleaved with leafless gray-violet deciduous trees and delicate open branches with a dusting of fresh snow on their tips. Distant thin silhouettes melt into pale blue-white mist. Preserve blue-green shadow washes, ragged white snow reserves, and fine branchwork. Only change the season of the reference stand.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```


### `forest_spring.png`

初次生成依序傳入 `ref-forest.png` 與 `style-ref.png`。

```text
Use case: lighting-weather. Create one production-ready watercolor parallax forest texture for a real-time 3D wallpaper, an ultra-wide 2048×768 PNG (8:3). The first image (ref-forest.png) is the autumn layout reference: preserve its scale, horizon height, multiple densely interleaved layers, low gently uneven skyline, and the way trees dissolve into blue-white watercolor mist at the base. Keep the upper roughly 30% empty and genuinely transparent, with true alpha immediately above and between the upper treetop silhouettes; no sky, checkerboard or white backdrop. Paint the pale blue-white fog all the way to the bottom; the entire bottom edge must be fully opaque. Continue forest and mist through both side edges, with matching silhouettes, density, color and opacity at the join so the forest repeats seamlessly horizontally. Keep the treetops small in scale as in the reference, no tall central hero, and keep the crop full bleed left, right, and bottom.
Spring: Tender yellow-green deciduous crowns and pale pink-white cherry-blossom clusters, with hints of pale green new growth and muted blue-green firs emerging between and behind them. Far layers fade into light blue fog; the opaque lower mist is blue-white. Use delicate blossom clusters across the stand and small pigment washes around paper-white highlights. Only change the season of the reference stand.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```


### `forest_summer.png`

初次生成依序傳入 `ref-forest.png` 與 `style-ref.png`。

```text
Use case: lighting-weather. Create one production-ready watercolor parallax forest texture for a real-time 3D wallpaper, an ultra-wide 2048×768 PNG (8:3). The first image (ref-forest.png) is the autumn layout reference: preserve its scale, horizon height, multiple densely interleaved layers, low gently uneven skyline, and the way trees dissolve into blue-white watercolor mist at the base. Keep the upper roughly 30% empty and genuinely transparent, with true alpha immediately above and between the upper treetop silhouettes; no sky, checkerboard or white backdrop. Paint the pale blue-white fog all the way to the bottom; the entire bottom edge must be fully opaque. Continue forest and mist through both side edges, with matching silhouettes, density, color and opacity at the join so the forest repeats seamlessly horizontally. Keep the treetops small in scale as in the reference, no tall central hero, and keep the crop full bleed left, right, and bottom.
Summer: Full overlapping crowns of deep green, emerald and blue-green broadleaf trees and firs, with varied layered depths. Preserve watercolor paper reserves between strokes and lighter, sunlit leaves without a hard outline. The far layers fade into pale blue haze; the opaque lower mist is blue-white. No cherry blossoms or autumn colors. Only change the season of the reference stand.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```


### `grass_spring.png`

初次生成依序傳入 `ref-grass.png` 與 `style-ref.png`。

```text
Use case: lighting-weather. Create one 1024×1024 square watercolor foreground sprite on true alpha for a real-time 3D wallpaper, using the first image (ref-grass.png) as the autumn composition and brushwork reference. Match its low-left to high-right windblown arrangement, fine sweeping curves and layered painted marks. Keep the main silhouette in the lower three quarters with an open upper region. The base touches and is clipped flush at the bottom pixel edge, never floating above a margin. Upper and surrounding empty regions and natural openings between blades are genuinely transparent. No sky, ground plane, frame, colored matte, or baked-in checkerboard. Render individual blade edges with delicate watercolor and real alpha.
Spring: Fine tender green grass, slender fresh leaf tips and a few small yellow wildflowers and little purple flowers at different heights, embedded in the blades. The thin blades visibly arc to the right in the wind, with airy gaps and an irregular silhouette. Scale the little flowers like the ones in the reference. Use the dense cluster at the bottom to anchor the sprite, with no autumn leaves or plumes.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```


### `grass_summer.png`

初次生成依序傳入 `ref-grass.png` 與 `style-ref.png`。

```text
Use case: lighting-weather. Create one 1024×1024 square watercolor foreground sprite on true alpha for a real-time 3D wallpaper, using the first image (ref-grass.png) as the autumn composition and brushwork reference. Match its low-left to high-right windblown arrangement, fine sweeping curves and layered painted marks. Keep the main silhouette in the lower three quarters with an open upper region. The base touches and is clipped flush at the bottom pixel edge, never floating above a margin. Upper and surrounding empty regions and natural openings between blades are genuinely transparent. No sky, ground plane, frame, colored matte, or baked-in checkerboard. Render individual blade edges with delicate watercolor and real alpha.
Summer: Densely layered, tall, windblown grasses with dark green and yellow-green leaves rising from the full base and bending distinctly right. Intermix a few small white daisies with yellow centers at different heights, at reference flower scale. Use separate painterly blades, warm pale edge highlights and deep greens between them, with no autumn leaves.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```


交件採用第二次生成。依序傳入第一版成圖與 `style-ref.png`。

```text
Use case: lighting-weather. Edit the first image, the generated summer grass sprite, to make the whole grass tuft read unmistakably as summer. Preserve its 1:1 canvas, flush bottom crop, wind flowing distinctly to the right, density, blade sweep, modest daisy count and placements, white petals and yellow daisy centers, transparent negative space, and subtle cold-pressed paper watercolor texture. Replace all long straw-gold and beige plumes in the upper half with tall fresh grass blades and a few fine immature seed heads painted in lively yellow-green, sage green and medium green. Use rich deep foliage green in the bottom half and bright GREEN highlights all the way up to the tips; the strongest color should be fresh natural green, with no tan, oat-gold or dried wheat apart from the daisy centers. Set the empty top and openings between blades to genuine PNG alpha. The style-ref.png second image guides watercolor handling only, including pigment blooms and paper grain. Intended delivery is a 1024×1024 real-time 3D wallpaper sprite. No text, logos, watermark, backdrop or border.
```


### `grass_winter.png`

初次生成依序傳入 `ref-grass.png` 與 `style-ref.png`。

```text
Use case: lighting-weather. Create one 1024×1024 square watercolor foreground sprite on true alpha for a real-time 3D wallpaper, using the first image (ref-grass.png) as the autumn composition and brushwork reference. Match its low-left to high-right windblown arrangement, fine sweeping curves and layered painted marks. Keep the main silhouette in the lower three quarters with an open upper region. The base touches and is clipped flush at the bottom pixel edge, never floating above a margin. Upper and surrounding empty regions and natural openings between blades are genuinely transparent. No sky, ground plane, frame, colored matte, or baked-in checkerboard. Render individual blade edges with delicate watercolor and real alpha.
Winter: Sparse, airy straw-yellow and gray-brown dry grass stems and thin curled blades bending to the right, each naturally spaced. Paint tiny irregular clumps of white snow on a few tips. Root the stems within one low uneven mound of pale blue-white snow clipped flush by the entire bottom edge where the mound touches it. Keep snowy highlights white with cool sky-blue shadow washes; no fresh green grass, flowers, or falling snow.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```


交件採用第二次生成。依序傳入第一版成圖與 `style-ref.png`。

```text
Use case: lighting-weather. Refine the first image, the generated winter grass sprite, into noticeably sparse winter grass. Preserve the square canvas, wide silhouette that is low on the left and higher on the right, rightward wind, hand-painted cold-pressed watercolor texture, and the existing thin irregular blue-white snow mound cropped flush at the very bottom. Remove at least half the grass, including the large feathered grain plumes and all thicket-like masses, and leave roughly a dozen visibly separated, thread-thin tan, pale straw and cool gray-brown upright-and-curving dry stems, with a few narrow curled leaf remnants. Preserve the heights and spread of a handful of the tallest bending stems. Add tiny flecks of white snow on just a few tips, rather than large snowy caps. Make broad open spaces of genuine PNG alpha between stems and across the entire space above. Keep the snow mound beneath the stems only, with the same flush bottom baseline and watercolor paper grain. The second image, style-ref.png, guides watercolor handling only. Intended delivery is a 1024×1024 real-time 3D wallpaper sprite. No text, logo, watermark, background or border.
```


### `petals.png`

初次生成依序傳入 `ref-litter.png` 與 `style-ref.png`。

```text
Use case: style-transfer. Create one 1024×1024 square watercolor sprite for a real-time 3D wallpaper. The first image (ref-litter.png) supplies only the top-down perspective, compact composition and scale: replace its autumn leaf litter with a spring scatter of individual pale pink and paper-white cherry blossom petals and a few small fresh green leaves. Show petals in varied orientations, from thin curled views to open teardrop shapes, with uneven loose spacing, some overlap in the middle and isolated pieces around the irregular perimeter. Keep it loose and airy. The whole footprint is centered, approximately 70% of the canvas in both dimensions, with a clear transparent perimeter. All space around and between detached pieces is truly transparent alpha, with no ground shadow, colored matte, checkerboard or backdrop. Preserve subtle painted petal veins and irregular watercolor edges. Use detached petals without whole flowers, stems or branches.
Match the second image (style-ref.png) only for its traditional hand-painted watercolor handling: cold-pressed paper grain within the pigment, wet-on-wet blooms, fine drybrush detail, soft washes, reserved paper highlights, and natural restrained color. Do not copy the second image's arch, path or scenery. No text, lettering, logos, watermark, border, or mockup.
```

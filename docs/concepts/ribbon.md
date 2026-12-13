# 首页光带

[浅雾灰首页概念图](02a-pearl.png)是视觉参考。内置 image_gen 从这张图中提取并重绘了[独立光带](../../public/ribbon.png)，保留透明通道。页面的标题、导航和文章均由 Vue 渲染。

## 生成提示词

```text
Use case: professional web hero asset, isolated transparent cutout from the reference. The one input image is the approved screenshot of the design, ONLY extract and faithfully recreate its single beautiful, luminous GLASS RIBBON sculpture that occupies the right half. Output a SQUARE high-resolution transparent PNG containing just this whole free-standing single optical sculpture, centered and filling 92% of the square with just a small safety margin and every edge intact. Ignore all other parts of the website.
Absolutely preserve the silhouette and precise twisting structure of the flowing optical ribbon in the reference, like a wide sinuous soft S or backward 2 floating upright, separate top and lower loops sweeping left to right, a small arch along the top left, and an elegant curl touching the floor on its bottom right. It is a surprisingly intricate, ethereal 3D glass sculpture made of scores of very fine shimmering parallel filaments, beautifully defined crisp refracted tracery, vivid electric ice-blue with iridescent pearlescent white-silver and warm tangerine, amber and rose-gold highlights in the center of the lower fold. Keep the translucent layers, beautiful folds with holes BETWEEN the loops, very clean, physically lit bright studio on all sides, premium quality glossy optical art like the artwork in the reference. Preserve the high contrast of the object and beautiful white light on the fine ridges as if seen on a soft silver background.
Output object only, completely transparent background around the silhouette and transparent empty spaces between its folds, no floor, no cast shadow or reflection on a floor, no base, no glow outside the sculpture. Remove 100% of the text, letters, logos, date, title, author, navigation, dividing lines, thin horizontal line on top, icons, website frame and UI, no words, no square backdrop, no graphic design elements, no cropping at edges. The ONLY subject is the original colored ribbon.
```

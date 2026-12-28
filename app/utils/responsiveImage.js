export const uploadPath = /^\/api\/media\/([a-f0-9-]{36}\.(?:jpg|png|gif))$/

const widths = [320, 800, 1280, 1920]

export function thumbnailUrl(src = '') {
  return uploadPath.test(src) && !src.endsWith('.gif') ? src + '?w=320' : src
}

// 保留 src 供放大和不支持 srcset 的浏览器使用。已知原始尺寸时不声明超出原图的候选宽度。
export function responsiveImage(src = '', sizes = '(max-width: 1000px) 91vw, min(66vw, 994px)', width = Infinity) {
  if (!uploadPath.test(src) || src.endsWith('.gif') || width <= 320) return { src }
  const candidates = widths.filter(w => w < width).map(w => `${src}?w=${w} ${w}w`)
  if (width <= 1920) candidates.push(`${src} ${width}w`)
  return { sizes, srcset: candidates.join(', '), src }
}

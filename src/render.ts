import { drawGraphics, drawStage } from './newsRender'
import type { Caption, Layer, Scene } from './types'

export const width = 1280, height = 720
type Context = CanvasRenderingContext2D

export class LayerReadError extends Error {
  constructor(layer: Layer, cause: unknown) {
    const track = layer.media.kind === 'audio' ? '소리' : '화면'
    const start = +layer.start.toFixed(2)
    super(`${track} ${layer.lane ?? 1}의 ${start}초에 넣은 자료를 읽지 못했어요. 자료를 바꾸고 다시 시도해요.`, {cause})
  }
}

const styles = {
  dark: ['rgba(11,19,36,.9)', '#ffffff'],
  yellow: ['rgba(11,19,36,.9)', '#ffdb47'],
  white: ['#ffffff', '#111c39'],
  blue: ['#234ed3', '#ffffff'],
}

function lines(ctx: Context, text: string, size: number) {
  ctx.font = `750 ${size}px "Pretendard Variable", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const rows: string[] = []
  for (const part of text.split('\n')) {
    let row = ''
    for (const ch of part) {
      if (row && ctx.measureText(row + ch).width > 1120) {
        rows.push(row.trimEnd())
        row = ''
      }
      row += ch
    }
    rows.push(row)
  }
  return rows
}

function caption(ctx: Context, item: Caption, news: boolean) {
  const size = { s: 36, m: 48, l: 60 }[item.size]
  const rows = lines(ctx, item.text, size)
  const rowHeight = size * 1.28
  const boxHeight = rows.length * rowHeight + 20
  const boxWidth = Math.max(...rows.map(row => ctx.measureText(row).width)) + 52
  const top = news ? 100 : 48, bottom = news ? 480 : height - 48
  const scale = Math.min(1, (bottom - top) / boxHeight)
  const y = item.position === 'top' ? top : item.position === 'bottom' ? bottom - boxHeight * scale :
    (top + bottom - boxHeight * scale) / 2
  const [bg, fg] = styles[item.style]
  ctx.save()
  ctx.translate(width / 2, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.roundRect(-boxWidth / 2, 0, boxWidth, boxHeight, 16)
  ctx.fill()
  ctx.fillStyle = fg
  rows.forEach((row, i) => ctx.fillText(row, 0, 10 + (i + .53) * rowHeight))
  ctx.restore()
}

export type Picture = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | OffscreenCanvas

function contain(ctx: Context, source: Picture, layer?: Layer) {
  const w = source instanceof HTMLVideoElement ? source.videoWidth :
    source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const h = source instanceof HTMLVideoElement ? source.videoHeight :
    source instanceof HTMLImageElement ? source.naturalHeight : source.height
  const scale = Math.min(width / w, height / h) * (layer?.size ?? 1)
  const dx = width - w * scale, dy = height - h * scale
  let x = dx / 2, y = dy / 2
  if (layer && layer.size < 1) {
    if (layer.position !== 'center') {
      const pad = Math.min(dx / 2, dy / 2, 28)
      x = layer.position.endsWith('l') ? pad : dx - pad
      y = layer.position.startsWith('t') ? pad : dy - pad
    }
    if (!layer.sticker) {
      ctx.fillStyle = '#fff'
      ctx.fillRect(x - 4, y - 4, w * scale + 8, h * scale + 8)
    }
  }
  ctx.drawImage(source, x, y, w * scale, h * scale)
}

function title(ctx: Context, scene: Scene) {
  const rows = lines(ctx, scene.label, 72)
  const color = parseInt(scene.background.slice(1), 16)
  const light = ((color >> 16) * .299 + ((color >> 8) & 255) * .587 + (color & 255) * .114) > 160
  ctx.fillStyle = light ? '#111c39' : '#ffffff'
  ctx.save()
  ctx.translate(width / 2, height / 2)
  const scale = Math.min(1, 540 / (rows.length * 96))
  ctx.scale(scale, scale)
  rows.forEach((row, i) => ctx.fillText(row, 0, (i - (rows.length - 1) / 2) * 96))
  ctx.restore()
}

// Preview and export always use the same 720p space and scene-relative clock.
export function drawFrame(ctx: Context, scenes: Scene[], index: number, time: number,
  main: Picture | null, side: Picture | null, paused = false, overlays: {layer: Layer, picture: Picture | null}[] = []) {
  const scene = scenes[index]
  ctx.fillStyle = main ? '#111827' : scene.background
  ctx.fillRect(0, 0, width, height)
  if (scene.news) drawStage(ctx, scene.news, main, side)
  else if (main) contain(ctx, main)
  else title(ctx, scene)

  for (const {picture, layer} of overlays) {
    if (picture) contain(ctx, picture, layer)
  }
  if (scene.news) drawGraphics(ctx, scene.news, time, scene.length)
  // Match the span boundary tolerance when converting project time back
  // to a local time (e.g. 1.4 - 1 falls just short of a typed 0.4).
  const at = time + 1e-7
  for (const item of scene.captions) {
    if (item.text.trim() && at >= item.from && at < item.to) caption(ctx, item, !!scene.news)
  }
  // Keep the selected scene visible when navigation lands right on the cut.
  if (paused && (time === 0 || time === scene.length)) return
  const toFade = scene.fade && index + 1 < scenes.length ? scene.length - time : Infinity
  const fromFade = scenes[index - 1]?.fade ? time : Infinity
  const remaining = Math.min(toFade, fromFade)
  if (remaining < .2) {
    ctx.fillStyle = `rgba(0,0,0,${1 - remaining / .2})`
    ctx.fillRect(0, 0, width, height)
  }
}

// PNG images of the ranking, sized for WhatsApp: 1080 px wide and about 4:5, the
// shape WhatsApp shows whole in the chat. The first image has the header and the
// three highlights; when the table does not fit, it goes on in more images.
// Drawn straight on a canvas, with the app's poster fonts and colours.
import '@fontsource/caveat/latin-700.css'
import {
  DEFAULT_KIT,
  GREEN,
  HAIR_PARTS,
  hairFor,
  ICON,
  ICON_BACKGROUND,
  initialsLayout,
  INK,
  PAPER,
  YELLOW,
  type Kit,
} from '@/components/ui/player-icon-shape'
import type { PlayerTotals } from '@/domain/stats'
import { initials } from '@/lib/utils'

export const IMAGE_WIDTH = 1080
/** Full pages come out at this height or a bit less. */
export const IMAGE_HEIGHT = 1350
/** A short ranking still makes at least a square image. */
const MIN_HEIGHT = 1080

const COLOR = {
  paper: '#f5f1e6',
  card: PAPER,
  ink: INK,
  yellow: YELLOW,
  green: GREEN,
  primary: '#0f7a37',
  blue: '#1f3f99',
  muted: '#5c5649',
  zebra: 'rgba(237, 230, 212, 0.55)',
  accentSoft: '#fdf1b8',
  primarySoft: '#e2f0e1',
  line: 'rgba(20, 20, 20, 0.14)',
  medals: ['#f8d31c', '#d5d9de', '#dd9a5c'],
}

const FONT = {
  display: 'Anton, Impact, "Arial Narrow", sans-serif',
  type: '"Special Elite", "Courier New", monospace',
  hand: 'Caveat, "Comic Sans MS", cursive',
  sans: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
}

// Layout, in pixels.
const M = 48
const INNER = IMAGE_WIDTH - 2 * M
const FIRST_HEADER = 290
const HIGHLIGHTS_TOP = FIRST_HEADER + 32
const HIGHLIGHT_HEIGHT = 220
const FIRST_TABLE_TOP = HIGHLIGHTS_TOP + HIGHLIGHT_HEIGHT + 32
const NEXT_HEADER = 180
const NEXT_TABLE_TOP = NEXT_HEADER + 32
const TABLE_HEAD = 56
const ROW = 70
const TABLE_PAD = 8
const LEGEND = 60
const FOOTER = 92
const SHADOW = 6

function rowsThatFit(tableTop: number) {
  return Math.floor((IMAGE_HEIGHT - FOOTER - LEGEND - TABLE_PAD - tableTop - TABLE_HEAD) / ROW)
}

/** Rows on the first image (it also has the highlights) and on the next ones. */
export const FIRST_PAGE_ROWS = rowsThatFit(FIRST_TABLE_TOP)
export const NEXT_PAGE_ROWS = rowsThatFit(NEXT_TABLE_TOP)
/** A last image with this many rows or fewer is joined to the one before (a bit taller). */
const SMALL_TAIL = 2

/** Splits the ranking rows into images. */
export function paginate<T>(items: readonly T[], first = FIRST_PAGE_ROWS, next = NEXT_PAGE_ROWS): T[][] {
  const pages: T[][] = [items.slice(0, first)]
  for (let i = first; i < items.length; i += next) pages.push(items.slice(i, i + next))
  if (pages.length > 1 && pages[pages.length - 1].length <= SMALL_TAIL) {
    const tail = pages.pop()!
    pages[pages.length - 1].push(...tail)
  }
  return pages
}

export interface RankingImageRow {
  name: string
  photoUrl?: string
  totals: PlayerTotals
}

export interface RankingImageHighlight {
  title: string
  /** Null when nobody qualifies. */
  name: string | null
  photoUrl?: string
  value: string | null
  detail: string
}

export interface RankingImageInput {
  groupName: string
  periodLabel: string
  matchCount: number
  rows: RankingImageRow[]
  highlights: RankingImageHighlight[]
}

type Photos = Map<string, HTMLImageElement>

/** Draws the ranking and returns one PNG per image, in order. */
export async function renderRankingImages(input: RankingImageInput): Promise<Blob[]> {
  await loadFonts()
  const urls = [...new Set([...input.rows, ...input.highlights].map((x) => x.photoUrl).filter((u): u is string => !!u))]
  const photos: Photos = new Map()
  const objectUrls: string[] = []
  await Promise.all(
    urls.map(async (url) => {
      const loaded = await loadPhoto(url)
      if (loaded) {
        photos.set(url, loaded.image)
        objectUrls.push(loaded.objectUrl)
      }
    }),
  )
  try {
    const pages = paginate(input.rows)
    const blobs: Blob[] = []
    let start = 0
    for (let p = 0; p < pages.length; p++) {
      blobs.push(await drawPage(input, pages[p], start, p, pages.length, photos))
      start += pages[p].length
    }
    return blobs
  } finally {
    objectUrls.forEach((u) => URL.revokeObjectURL(u))
  }
}

async function loadFonts() {
  const faces = [`80px ${FONT.display}`, `30px ${FONT.type}`, `700 40px ${FONT.hand}`]
  // Without a font the image still comes out, in the fallback font.
  await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => []))).catch(() => {})
}

/**
 * Fetches a photo as a blob, so the canvas is never "tainted" by another site's image
 * and can still be saved. A photo that does not load is drawn as the little player.
 */
async function loadPhoto(url: string): Promise<{ image: HTMLImageElement; objectUrl: string } | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    const objectUrl = URL.createObjectURL(await res.blob())
    const image = new Image()
    image.src = objectUrl
    try {
      await image.decode()
    } catch {
      URL.revokeObjectURL(objectUrl)
      return null
    }
    return { image, objectUrl }
  } catch {
    return null
  }
}

function pageHeight(first: boolean, rows: number) {
  const top = first ? FIRST_TABLE_TOP : NEXT_TABLE_TOP
  return Math.max(MIN_HEIGHT, top + TABLE_HEAD + rows * ROW + TABLE_PAD + LEGEND + FOOTER)
}

async function drawPage(
  input: RankingImageInput,
  rows: RankingImageRow[],
  start: number,
  page: number,
  pages: number,
  photos: Photos,
): Promise<Blob> {
  const first = page === 0
  const height = pageHeight(first, rows.length)
  const canvas = document.createElement('canvas')
  canvas.width = IMAGE_WIDTH
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Este aparelho não conseguiu gerar a imagem.')

  ctx.fillStyle = COLOR.paper
  ctx.fillRect(0, 0, IMAGE_WIDTH, height)

  if (first) {
    drawFirstHeader(ctx, input)
    drawHighlights(ctx, input.highlights, photos)
  } else {
    drawNextHeader(ctx, input)
  }
  drawTable(ctx, first ? FIRST_TABLE_TOP : NEXT_TABLE_TOP, rows, start, photos)
  drawFooter(ctx, height, page, pages)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Este aparelho não conseguiu gerar a imagem.'))), 'image/png'),
  )
}

// ---------------------------------------------------------------- headers

function drawDots(ctx: CanvasRenderingContext2D, height: number) {
  ctx.fillStyle = 'rgba(20, 20, 20, 0.08)'
  ctx.beginPath()
  for (let y = 8; y < height; y += 14) {
    for (let x = (y / 14) % 2 ? 15 : 8; x < IMAGE_WIDTH; x += 14) {
      ctx.moveTo(x + 2.4, y)
      ctx.arc(x, y, 2.4, 0, Math.PI * 2)
    }
  }
  ctx.fill()
}

function drawBand(ctx: CanvasRenderingContext2D, height: number) {
  ctx.fillStyle = COLOR.yellow
  ctx.fillRect(0, 0, IMAGE_WIDTH, height)
  drawDots(ctx, height - 6)
  ctx.fillStyle = COLOR.ink
  ctx.fillRect(0, height - 6, IMAGE_WIDTH, 6)
}

/** The "2 ou 8" stamp of the app, `height` tall, its right edge at `right`. Returns its width. */
function drawLogo(ctx: CanvasRenderingContext2D, right: number, y: number, height: number) {
  const k = height / 132
  ctx.font = `${78 * k}px ${FONT.display}`
  const two = ctx.measureText('2').width
  const eight = ctx.measureText('8').width
  ctx.font = `700 ${38 * k}px ${FONT.hand}`
  const ou = ctx.measureText('ou').width
  const pad = 20 * k
  const gap = 5 * k
  const width = pad + two + gap + ou + gap + eight + pad
  const x = right - width
  box(ctx, x, y, width, height, 20 * k, COLOR.card, 5 * k, 7 * k)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = COLOR.green
  ctx.font = `${78 * k}px ${FONT.display}`
  ctx.fillText('2', x + pad, y + 104 * k)
  ctx.fillText('8', x + pad + two + gap + ou + gap, y + 104 * k)
  ctx.save()
  ctx.translate(x + pad + two + gap + ou / 2, y + 70 * k)
  ctx.rotate(-0.14)
  ctx.textAlign = 'center'
  ctx.fillStyle = COLOR.blue
  ctx.font = `700 ${38 * k}px ${FONT.hand}`
  ctx.fillText('ou', 0, 0)
  ctx.restore()
  return width
}

function drawTitle(ctx: CanvasRenderingContext2D, text: string, x: number, baseline: number, size: number, maxWidth: number) {
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const fitted = fitFont(ctx, text, maxWidth, FONT.display, '', size, size * 0.6)
  const offset = Math.round(fitted / 20)
  ctx.fillStyle = COLOR.ink
  ctx.fillText(text, x + offset, baseline + offset)
  ctx.fillStyle = COLOR.green
  ctx.fillText(text, x, baseline)
}

function drawFirstHeader(ctx: CanvasRenderingContext2D, input: RankingImageInput) {
  drawBand(ctx, FIRST_HEADER)
  const logo = drawLogo(ctx, IMAGE_WIDTH - M, 44, 132)
  const textWidth = INNER - logo - 32

  ctx.fillStyle = COLOR.ink
  ctx.textAlign = 'left'
  fitFont(ctx, input.groupName.toUpperCase(), textWidth, FONT.type, '', 32, 22)
  ctx.fillText(ellipsize(ctx, input.groupName.toUpperCase(), textWidth), M, 78)

  drawTitle(ctx, 'RANKING', M - 4, 210, 136, textWidth)

  const matches = input.matchCount === 1 ? '1 partida' : `${input.matchCount} partidas`
  const period = `${input.periodLabel} · ${matches}`
  ctx.fillStyle = COLOR.ink
  fitFont(ctx, period, INNER, FONT.type, '', 28, 20)
  ctx.fillText(ellipsize(ctx, period, INNER), M, 256)
}

function drawNextHeader(ctx: CanvasRenderingContext2D, input: RankingImageInput) {
  drawBand(ctx, NEXT_HEADER)
  const logo = drawLogo(ctx, IMAGE_WIDTH - M, 34, 100)
  const textWidth = INNER - logo - 32

  const line = `${input.groupName.toUpperCase()} · ${input.periodLabel}`
  ctx.fillStyle = COLOR.ink
  ctx.textAlign = 'left'
  fitFont(ctx, line, textWidth, FONT.type, '', 26, 18)
  ctx.fillText(ellipsize(ctx, line, textWidth), M, 64)

  drawTitle(ctx, 'RANKING', M - 3, 148, 88, 330)
  ctx.save()
  ctx.translate(M + 330, 136)
  ctx.rotate(-0.06)
  ctx.fillStyle = COLOR.blue
  ctx.font = `700 46px ${FONT.hand}`
  ctx.textAlign = 'left'
  ctx.fillText('continuação', 0, 0)
  ctx.restore()
}

// ---------------------------------------------------------------- highlights

function drawHighlights(ctx: CanvasRenderingContext2D, items: RankingImageHighlight[], photos: Photos) {
  const gap = 24
  const width = (INNER - gap * (items.length - 1)) / items.length
  items.forEach((item, i) => {
    const x = M + i * (width + gap)
    const y = HIGHLIGHTS_TOP
    box(ctx, x, y, width, HIGHLIGHT_HEIGHT, 18, COLOR.card, 4, SHADOW)
    const cx = x + width / 2
    const inner = width - 28

    ctx.textAlign = 'center'
    ctx.fillStyle = COLOR.muted
    fitFont(ctx, item.title.toUpperCase(), inner, FONT.type, '', 21, 15)
    ctx.fillText(item.title.toUpperCase(), cx, y + 38)

    const avatar = 76
    if (item.name) {
      drawAvatar(ctx, cx - avatar / 2, y + 52, avatar, item.name, item.photoUrl ? photos.get(item.photoUrl) : undefined)
      ctx.fillStyle = COLOR.ink
      fitFont(ctx, item.name, inner, FONT.sans, '700', 27, 22)
      ctx.fillText(ellipsize(ctx, item.name, inner), cx, y + 160)
      drawValueLine(ctx, item.value ?? '', item.detail, cx, y + 200, inner)
    } else {
      ctx.setLineDash([7, 6])
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(20, 20, 20, 0.3)'
      ctx.beginPath()
      ctx.arc(cx, y + 52 + avatar / 2, avatar / 2 - 2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = COLOR.muted
      fitFont(ctx, item.detail, inner, FONT.sans, '600', 24, 18)
      ctx.fillText(item.detail, cx, y + 172)
    }
  })
}

/** "7 GOLS  3 assistências", centred: the value big in green, the detail small. */
function drawValueLine(ctx: CanvasRenderingContext2D, value: string, detail: string, cx: number, baseline: number, maxWidth: number) {
  const big = value.toUpperCase()
  let bigSize = 34
  let smallSize = 19
  const gap = 12
  const measure = () => {
    ctx.font = `${bigSize}px ${FONT.display}`
    const a = ctx.measureText(big).width
    ctx.font = `${smallSize}px ${FONT.type}`
    const b = ctx.measureText(detail).width
    return { a, b, total: a + gap + b }
  }
  let m = measure()
  while (m.total > maxWidth && smallSize > 13) {
    bigSize -= 1.5
    smallSize -= 1
    m = measure()
  }
  const left = cx - Math.min(m.total, maxWidth) / 2
  ctx.textAlign = 'left'
  ctx.fillStyle = COLOR.primary
  ctx.font = `${bigSize}px ${FONT.display}`
  ctx.fillText(big, left, baseline)
  ctx.fillStyle = COLOR.muted
  ctx.font = `${smallSize}px ${FONT.type}`
  ctx.fillText(ellipsize(ctx, detail, maxWidth - m.a - gap), left + m.a + gap, baseline)
  ctx.textAlign = 'center'
}

// ---------------------------------------------------------------- table

interface Column {
  label: string
  center: number
  pick: (t: PlayerTotals) => number
}

const RIGHT = M + INNER - 16
const STAT_COLUMNS: Column[] = (() => {
  const spec: [string, number, (t: PlayerTotals) => number][] = [
    ['ASSIST.', 92, (t) => t.assists],
    ['GOLS', 80, (t) => t.goals],
    ['D', 58, (t) => t.losses],
    ['E', 58, (t) => t.draws],
    ['V', 58, (t) => t.wins],
    ['J', 58, (t) => t.matches],
  ]
  let right = RIGHT
  const columns = spec.map(([label, width, pick]) => {
    const column = { label, center: right - width / 2, pick }
    right -= width
    return column
  })
  return columns.reverse()
})()
const POINTS_WIDTH = 104
const POINTS_CENTER = STAT_COLUMNS[0].center - 29 - POINTS_WIDTH / 2
const POSITION_CENTER = M + 44
const AVATAR_X = M + 84
const AVATAR = 52
const NAME_X = AVATAR_X + AVATAR + 14
const NAME_WIDTH = POINTS_CENTER - POINTS_WIDTH / 2 - 12 - NAME_X

function drawTable(ctx: CanvasRenderingContext2D, top: number, rows: RankingImageRow[], start: number, photos: Photos) {
  const height = TABLE_HEAD + rows.length * ROW + TABLE_PAD
  box(ctx, M, top, INNER, height, 18, COLOR.card, 4, SHADOW)

  // Header
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = COLOR.muted
  ctx.font = `20px ${FONT.type}`
  ctx.textAlign = 'center'
  ctx.fillText('#', POSITION_CENTER, top + 36)
  ctx.textAlign = 'left'
  ctx.fillText('JOGADOR', AVATAR_X, top + 36)
  ctx.textAlign = 'center'
  ctx.fillText('PTS', POINTS_CENTER, top + 36)
  for (const c of STAT_COLUMNS) ctx.fillText(c.label, c.center, top + 36)
  ctx.fillStyle = COLOR.ink
  ctx.fillRect(M + 2, top + TABLE_HEAD - 3, INNER - 4, 3)

  // Rows
  rows.forEach((row, i) => {
    const rank = start + i
    const y = top + TABLE_HEAD + i * ROW
    const fill = rank === 0 ? COLOR.accentSoft : rank <= 2 ? COLOR.primarySoft : i % 2 ? COLOR.zebra : null
    if (fill) {
      ctx.fillStyle = fill
      ctx.fillRect(M + 2, y, INNER - 4, ROW)
    }
    if (i > 0) {
      ctx.fillStyle = COLOR.line
      ctx.fillRect(M + 2, y, INNER - 4, 1.5)
    }
    const mid = y + ROW / 2

    // Position: a medal for the top three.
    ctx.textAlign = 'center'
    if (rank < 3) {
      ctx.beginPath()
      ctx.arc(POSITION_CENTER, mid, 22, 0, Math.PI * 2)
      ctx.fillStyle = COLOR.medals[rank]
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = COLOR.ink
      ctx.stroke()
      ctx.fillStyle = COLOR.ink
      ctx.font = `26px ${FONT.display}`
      ctx.fillText(String(rank + 1), POSITION_CENTER, mid + 10)
    } else {
      ctx.fillStyle = COLOR.ink
      ctx.font = `30px ${FONT.display}`
      ctx.fillText(String(rank + 1), POSITION_CENTER, mid + 11)
    }

    drawAvatar(ctx, AVATAR_X, mid - AVATAR / 2, AVATAR, row.name, row.photoUrl ? photos.get(row.photoUrl) : undefined)

    ctx.textAlign = 'left'
    ctx.fillStyle = COLOR.ink
    fitFont(ctx, row.name, NAME_WIDTH, FONT.sans, '700', 30, 24)
    ctx.fillText(ellipsize(ctx, row.name, NAME_WIDTH), NAME_X, mid + 10)

    ctx.textAlign = 'center'
    ctx.fillStyle = COLOR.primary
    ctx.font = `36px ${FONT.display}`
    ctx.fillText(formatPoints(row.totals.points), POINTS_CENTER, mid + 13)

    ctx.font = `600 28px ${FONT.sans}`
    for (const c of STAT_COLUMNS) {
      const v = c.pick(row.totals)
      ctx.fillStyle = v === 0 ? 'rgba(92, 86, 73, 0.6)' : COLOR.ink
      ctx.fillText(String(v), c.center, mid + 10)
    }
  })
}

function formatPoints(points: number) {
  return points.toFixed(1).replace('.', ',')
}

// ---------------------------------------------------------------- footer

function drawFooter(ctx: CanvasRenderingContext2D, height: number, page: number, pages: number) {
  const legend = 'Pontos: vitória 3 · empate 1 · gol 0,5 · assistência 0,3'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = COLOR.muted
  fitFont(ctx, legend, INNER, FONT.type, '', 21, 15)
  ctx.fillText(legend, M, height - FOOTER - 22)

  const top = height - FOOTER
  ctx.fillStyle = COLOR.ink
  ctx.fillRect(0, top, IMAGE_WIDTH, FOOTER)

  ctx.fillStyle = COLOR.yellow
  ctx.font = `42px ${FONT.display}`
  ctx.fillText('DOIS OU OITO', M, top + 62)
  const brand = ctx.measureText('DOIS OU OITO').width
  ctx.fillStyle = COLOR.card
  ctx.font = `700 38px ${FONT.hand}`
  ctx.fillText('pelada app', M + brand + 16, top + 60)

  if (pages > 1) {
    ctx.textAlign = 'right'
    ctx.fillStyle = COLOR.yellow
    ctx.font = `42px ${FONT.display}`
    ctx.fillText(`${page + 1}/${pages}`, IMAGE_WIDTH - M, top + 62)
  }
}

// ---------------------------------------------------------------- avatars

function drawAvatar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, name: string, photo?: HTMLImageElement) {
  if (!photo) {
    drawPlayerIcon(ctx, x, y, size, name, DEFAULT_KIT)
    return
  }
  const r = size / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2)
  ctx.clip()
  // Cover the circle, cropping the longer side.
  const w = photo.naturalWidth || size
  const h = photo.naturalHeight || size
  const side = Math.min(w, h)
  ctx.drawImage(photo, (w - side) / 2, (h - side) / 2, side, side, x, y, size, size)
  ctx.restore()
  ctx.beginPath()
  ctx.arc(x + r, y + r, r - (ICON.ringWidth * size) / 96, 0, Math.PI * 2)
  ctx.lineWidth = (ICON.ringWidth * size) / 48
  ctx.strokeStyle = COLOR.ink
  ctx.stroke()
}

/** The same little player as the app's icon (see player-icon-shape.ts), on a canvas. */
function drawPlayerIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, name: string, kit: Kit) {
  const { radius, neck, head, afro } = ICON
  const circle = () => {
    ctx.beginPath()
    ctx.arc(24, 24, radius, 0, Math.PI * 2)
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 48, size / 48)

  circle()
  ctx.fillStyle = ICON_BACKGROUND
  ctx.fill()

  ctx.save()
  circle()
  ctx.clip()
  ctx.fillStyle = YELLOW
  ctx.beginPath()
  for (let cx = 2; cx < 48; cx += 4) {
    for (let cy = 2; cy < 48; cy += 4) {
      ctx.moveTo(cx + 0.9, cy)
      ctx.arc(cx, cy, 0.9, 0, Math.PI * 2)
    }
  }
  ctx.fill()

  ctx.lineJoin = 'miter'
  ctx.fillStyle = PAPER
  ctx.fillRect(neck.x, neck.y, neck.width, neck.height)
  ctx.lineWidth = neck.strokeWidth
  ctx.strokeStyle = INK
  ctx.strokeRect(neck.x, neck.y, neck.width, neck.height)

  ctx.lineJoin = 'round'
  const shirt = new Path2D(ICON.shirt)
  ctx.fillStyle = kit.shirt
  ctx.fill(shirt)
  ctx.lineWidth = ICON.shirtStrokeWidth
  ctx.stroke(shirt)

  ctx.lineCap = 'round'
  ctx.lineWidth = 2
  ctx.strokeStyle = kit.trim
  ctx.stroke(new Path2D(ICON.collar))
  ctx.lineCap = 'butt'

  ctx.save()
  ctx.translate(0, ICON.headLift)
  const hair = hairFor(name)
  if (hair === 'black') {
    ctx.beginPath()
    ctx.arc(afro.cx, afro.cy, afro.r, 0, Math.PI * 2)
    ctx.fillStyle = INK
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(head.cx, head.cy, head.r, 0, Math.PI * 2)
  ctx.fillStyle = PAPER
  ctx.fill()
  ctx.lineWidth = head.strokeWidth
  ctx.strokeStyle = INK
  ctx.stroke()
  for (const part of HAIR_PARTS[hair]) {
    const path = new Path2D(part.d)
    ctx.fillStyle = part.fill
    ctx.fill(path)
    if (part.stroke) {
      ctx.lineWidth = part.strokeWidth ?? 1
      ctx.strokeStyle = part.stroke
      ctx.stroke(path)
    }
  }
  ctx.restore()

  const text = initials(name)
  const letters = initialsLayout(text)
  ctx.font = `${letters.size}px ${FONT.display}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = kit.trim
  ctx.fillText(text, 24, letters.y)
  ctx.restore()

  circle()
  ctx.lineWidth = ICON.ringWidth
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.restore()
}

// ---------------------------------------------------------------- helpers

/** A rounded card with the poster's black outline and offset shadow. */
function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, border: number, shadow: number) {
  ctx.fillStyle = COLOR.ink
  roundRect(ctx, x + shadow, y + shadow, w, h, r)
  ctx.fill()
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = border
  ctx.strokeStyle = COLOR.ink
  ctx.stroke()
}

/** A rounded rectangle path (by hand: older iPhones have no ctx.roundRect). */
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Sets the largest font, from `size` down to `min`, that fits; returns the size used. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, family: string, weight: string, size: number, min: number) {
  let s = size
  for (;;) {
    ctx.font = `${weight ? `${weight} ` : ''}${s}px ${family}`
    if (s <= min || ctx.measureText(text).width <= maxWidth) return s
    s = Math.max(min, s - 1)
  }
}

/** Cuts the text with "…" to fit the width, in the current font. */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

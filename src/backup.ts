import { separate, projectAssets } from './projectFiles'
import { maxBytes, readAsset } from './media'
import { duration, limit, maxCaptions, maxDuration, newsFields, uid, type Asset, type Layer, type Caption, type News, type Project, type Scene } from './types'

const invalid = '편집용 백업이 손상되었거나 지원하지 않는 형식이에요. 원래 기기에서 다시 백업해 주세요.'
const maxMetadata = 2 * 1024 * 1024

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error(invalid)
}
function object(value: unknown): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}
function str(value: unknown, max = 500) {
  check(typeof value === 'string' && value.length <= max)
  return value
}
function choice<T extends string>(value: unknown, choices: T[]) {
  check(typeof value === 'string' && choices.includes(value as T))
  return value as T
}
function number(value: unknown, max = 1) {
  check(typeof value === 'number' && value >= 0 && value <= max)
  return value
}
function flag(value: unknown) {
  check(typeof value === 'boolean')
  return value
}
function interval(item: Record<string, unknown>, length: number) {
  const from = number(item.from, length + 1e-6)
  const to = number(item.to, length + 1e-6)
  check(from <= to)
  return { from, to }
}
function readCaption(value: unknown, length: number): Caption {
  const c = object(value)
  const times = interval(c, length)
  check(times.from < times.to)
  return {
    id: uid(), text: str(c.text), ...times,
    position: choice(c.position, ['bottom','middle','top']),
    style: choice(c.style, ['dark','yellow','white','blue']),
    size: choice(c.size, ['s','m','l']),
  }
}
type Resolve = (key: unknown, voice?: boolean) => Asset | undefined
function readNews(value: unknown, length: number, resolve: Resolve): News {
  const n = object(value)
  const times = n.times === undefined ? undefined : Object.fromEntries(
    Object.entries(object(n.times)).map(([key, range]) =>
      [choice(key, [...newsFields]), interval(object(range), length)])
  )
  return {
    ...interval(n, length), times, side: resolve(n.side),
    studio: choice(n.studio, ['blue','school','weather']),
    desk: choice(n.desk, ['light','dark','none']), height: number(n.height),
    title: str(n.title), role: str(n.role), logo: str(n.logo),
    place: str(n.place), date: str(n.date), source: str(n.source),
    note: str(n.note, 4096), fullscreen: flag(n.fullscreen), right: flag(n.right),
    capture: n.capture === undefined ? undefined : flag(n.capture),
  }
}
function readScene(value: unknown, resolve: Resolve): Scene {
  const s = object(value)
  const length = number(s.length, maxDuration + 1e-6)
  check(length > 0 && Array.isArray(s.captions) && s.captions.length <= maxCaptions)
  const background = str(s.background)
  check(/^#[0-9a-f]{6}$/i.test(background))
  const media = resolve(s.media)
  const offset = number(s.offset, 86400)
  if (media?.kind === 'video') check(offset + length <= media.duration + 0.05)
  return {
    media, voice: resolve(s.voice, true), offset,
    id: uid(), length, background, label: str(s.label), credit: str(s.credit),
    voiceOffset: number(s.voiceOffset, 86400),
    voiceLength: s.voiceLength === undefined ? undefined : number(s.voiceLength, length + 1e-6),
    volume: number(s.volume), voiceVolume: number(s.voiceVolume), fade: flag(s.fade),
    scriptDraft: s.scriptDraft === undefined ? undefined : str(s.scriptDraft, 3600),
    captions: s.captions.map(c => readCaption(c, length)),
    news: s.news === undefined ? undefined : readNews(s.news, length, resolve),
  }
}
function readProject(value: unknown, assets: Map<string, Asset>, version: 1|2): Project {
  const p = object(value)
  const name = str(p.name, 100)
  check(name.trim() && Array.isArray(p.scenes) && p.scenes.length > 0 && p.scenes.length <= limit)
  const referenced = new Set<string>()
  const resolve: Resolve = (key, voice = false) => {
    if (key === undefined) return
    const id = str(key, 100)
    const asset = assets.get(id)
    check(asset && (asset.kind === 'audio') === voice)
    referenced.add(id)
    return asset
  }
  const scenes = p.scenes.map(scene => readScene(scene, resolve))
  const items = p.layers ?? []
  check(Array.isArray(items) && items.length <= 2 * limit)
  const layers = items.map((item): Layer => {
    const l = object(item)
    const media = resolve(l.media, assets.get(str(l.media))?.kind === 'audio')
    check(media)
    const lane = version === 1 || l.lane === undefined ? 1 : l.lane
    check(lane === 1 || lane === 2)
    return {
      id: uid(), media, start: number(l.start, maxDuration), length: number(l.length, maxDuration),
      offset: number(l.offset, 86400), volume: number(l.volume), size: number(l.size),
      position: choice(l.position, ['tl','tr','bl','br','center']),
      lane, follow: version === 2 && l.follow !== undefined && flag(l.follow),
      name: version === 1 || l.name === undefined ? undefined : str(l.name),
      sticker: version === 2 && l.sticker !== undefined && flag(l.sticker),
      credit: version === 1 || l.credit === undefined ? undefined : str(l.credit),
    }
  })
  check(referenced.size === assets.size)
  const index = number(p.index, scenes.length - 1)
  check(Number.isInteger(index))
  const time = number(p.time, scenes[index].length + 1e-6)
  const project = { id: uid(), updated: Date.now(), name, scenes, index, time, layers }
  check(duration(project) <= maxDuration + 1e-6)
  projectAssets(project)
  return project
}

async function digest(data: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await data.arrayBuffer())
  return new Uint8Array(hash)
}

// Bounded memory even for a 300 MB backup. Keep original media as Blob slices,
// never as base64 strings or compressed archives with unknown expansion ratios.
async function checksum(blob: Blob) {
  const hashes = []
  const size = 4 * 1024 * 1024
  for (let i = 0; i < blob.size; i += size) {
    hashes.push(await digest(blob.slice(i, i + size)))
  }
  return Array.from(await digest(new Blob(hashes))).map(b => b.toString(16).padStart(2, '0')).join('')
}

// Fixed header: 4-byte metadata size (big endian), SHA-256, UTF-8 metadata.
export async function backup(project: Project) {
  const { edits, assets } = separate(project)
  const files = []
  const blobs = []
  for (const { id, blob } of assets.values()) {
    files.push({ id, size: blob.size, hash: await checksum(blob) })
    blobs.push(blob)
  }
  const metadata = new Blob([JSON.stringify({ version: 2, project: JSON.parse(edits), files })])
  check(metadata.size <= maxMetadata)
  const header = new DataView(new ArrayBuffer(4))
  header.setUint32(0, metadata.size)
  return new Blob([header, await digest(metadata), metadata, ...blobs], { type: 'application/octet-stream' })
}

export async function restore(file: Blob): Promise<Project> {
  try {
    const header = new DataView(await file.slice(0, 36).arrayBuffer())
    const length = header.getUint32(0)
    check(length <= maxMetadata && length + 36 <= file.size && file.size - length - 36 <= maxBytes)
    const metadata = file.slice(36, length + 36)
    check((await digest(metadata)).every((byte, i) => byte === header.getUint8(4+i)))
    const data = object(JSON.parse(await metadata.text()))
    check((data.version === 1 || data.version === 2) && Array.isArray(data.files) && data.files.length <= limit * 5)
    const assets = new Map<string, Asset>()
    let start = length + 36
    for (const value of data.files) {
      const entry = object(value)
      const id = str(entry.id, 100)
      const size = number(entry.size, maxBytes)
      check(id && !assets.has(id) && size > 0 && Number.isInteger(size) && start + size <= file.size)
      const blob = file.slice(start, start + size)
      check(await checksum(blob) === entry.hash)
      assets.set(id, await readAsset(blob))
      start += size
    }
    check(start === file.size)
    return readProject(data.project, assets, data.version)
  } catch {
    throw new Error(invalid)
  }
}

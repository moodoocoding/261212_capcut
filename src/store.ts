import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { maxBytes, tooLarge } from './media'
import { checkVideos } from './layers'
import { duration, uid, type Asset, type Project } from './types'
import { projectAssets, separate } from './projectFiles'

export { backup, restore } from './backup'
export { readAsset } from './media'

type Summary = Pick<Project, 'id' | 'name' | 'updated'> & {
  count: number
  duration: number
  thumb: string
}
type Source = Pick<Asset, 'id' | 'kind' | 'duration'>
type Saved = { info: Summary; edits: string; revision: number; sources?: Source[] }
interface Works extends DBSchema {
  projects: { key: string; value: Saved }
  assets: { key: [string, string]; value: Asset }
}

let connection: Promise<IDBPDatabase<Works>> | undefined
function database() {
  return connection ??= openDB<Works>('classroom-video-studio', 1, {
    upgrade(db) {
      db.createObjectStore('projects')
      db.createObjectStore('assets')
    },
    blocking(_old, _new, event) {
      ;(event.target as IDBDatabase).close()
      connection = undefined
    },
    terminated() { connection = undefined },
  }).catch(e => {
    connection = undefined
    throw e
  })
}

export async function remainingSpace(bytes: number) {
  const estimate = await navigator.storage?.estimate?.().catch(() => undefined)
  if (!estimate?.quota || estimate.usage === undefined) return true
  return estimate.quota - estimate.usage >= bytes
}

const filesFor = (id: string) => IDBKeyRange.bound([id], [id, []], false, true)

export async function listProjects(): Promise<Summary[]> {
  const items = await (await database()).getAll('projects')
  return items.map(item => item.info).sort((a,b) => b.updated - a.updated)
}

export class MissingMedia extends Error {
  constructor(
    readonly projectId: string, readonly locations: string[], readonly count: number,
    readonly kinds: Asset['kind'][], readonly seconds: number,
    readonly replace: (asset: Asset) => Promise<Project | MissingMedia>,
  ) {
    super('빠진 자료가 있어요.')
  }
}

// A single source can be shared by several cuts and lanes. Ask for it once,
// checking the end of the furthest cut, including its original offset.
function missingMedia(project: Project, id: string, source: Source | undefined, count: number,
  replace: MissingMedia['replace']) {
  const locations: string[] = []
  let kinds: Asset['kind'][] = source ? [source.kind] : ['image','video','audio']
  let seconds = 0
  project.scenes.forEach((s, i) => {
    if (s.media?.id === id || s.news?.side?.id === id) {
      kinds = kinds.filter(k => k !== 'audio')
      if (s.media?.id === id) {
        locations.push((i+1)+'번 장면')
        seconds = Math.max(seconds, s.offset+s.length)
      }
      if (s.news?.side?.id === id) {
        locations.push((i+1)+'번 장면 뉴스 옆 자료')
        seconds = Math.max(seconds, Math.min(s.offset+s.length, source?.duration ?? Infinity))
      }
    }
    if (s.voice?.id === id) {
      kinds = kinds.filter(k => k === 'audio')
      locations.push((i+1)+'번 장면 녹음')
      const end = s.voiceOffset + (s.voiceLength ?? s.length)
      seconds = Math.max(seconds, Math.min(end, source?.duration ?? Infinity))
    }
  })
  for (const l of project.layers ?? []) {
    if (l.media.id !== id) continue
    if (l.sticker) kinds = kinds.filter(k => k === 'image')
    const lane = !kinds.includes('audio') ? '화면' : kinds.length === 1 ? '소리' : '추가 자료'
    locations.push(lane+' '+(l.lane ?? 1)+' · '+ +l.start.toFixed(2)+'초'+(l.name ? ' · '+l.name : ''))
    seconds = Math.max(seconds, l.offset+l.length)
  }
  return new MissingMedia(project.id, locations, count, kinds, seconds, async asset => {
    if (!kinds.includes(asset.kind)) throw Error('원래 자료와 같은 종류의 파일을 골라 주세요.')
    if (asset.kind !== 'image' && asset.duration+1e-6 < seconds) {
      throw Error('파일이 짧아요. '+ Math.ceil(seconds*100)/100+'초 이상인 파일을 골라 주세요.')
    }
    return replace(asset)
  })
}

export async function loadProject(id: string): Promise<Project> {
  const tx = (await database()).transaction(['projects', 'assets'])
  const [record, files] = await Promise.all([
    tx.objectStore('projects').get(id),
    tx.objectStore('assets').getAll(filesFor(id)),
    tx.done,
  ])
  if (!record) throw new Error('작품을 찾지 못했어요. 작품 목록을 다시 확인해 주세요.')
  const result = hydrate(record, new Map(files.map(asset => [asset.id, asset])), false)
  if (result instanceof MissingMedia) throw result
  return result
}

function hydrate(record: Saved, assets: Map<string, Asset>, copy: boolean): Project | MissingMedia {
  const missing = new Set<string>()
  const project:Project = JSON.parse(record.edits, (key, value) => {
    if (!['media', 'side', 'voice'].includes(key)) return value
    const asset = assets.get(value)
    if (asset?.blob?.size) return asset
    missing.add(value)
    return {id: value} // Keep every reference for the report, never open this partial project.
  })
  if (missing.size) {
    const [key] = missing
    return missingMedia(project, key, record.sources?.find(s => s.id === key), missing.size,
      async asset => {
        const next = new Map(assets).set(key, asset)
        const bytes = [...next.values()].reduce((sum, a) => sum+(a.blob?.size ?? 0), 0)
        if (bytes > maxBytes) throw Error(tooLarge)
        if (!await remainingSpace(bytes)) throw Error('복구본을 저장할 공간이 부족해요. 여유 공간을 만들고 다시 골라요.')
        return hydrate(record, next, true)
      })
  }
  // Migrate only the deserialized copy. Reading a project must not replace
  // the last good save, even when another tab has opened it read-only.
  for (const layer of project.layers ?? []) {
    if (layer.lane === undefined) layer.lane = 1
    layer.follow ??= false
  }
  projectAssets(project)
  if (!copy) return project
  checkVideos({...project, layers: []}, project)
  return {...project, id: uid(), updated: Date.now(), name: project.name.slice(0,96)+' 복구본'}
}

async function commitProject(project: Project) {
  const { id, name, updated, scenes } = project
  const { edits, assets } = separate(project)
  const sources = [...assets.values()].map(({id, kind, duration}) => ({id, kind, duration}))
  const info = {
    id, name, updated, count: scenes.length, duration: duration(project),
    thumb: scenes[0].media?.thumb || scenes[0].news?.side?.thumb || '',
  }
  // Asset IDs are immutable. A single strict transaction advances the revision,
  // adds new sources and retires unused ones, or keeps the previous save intact.
  const tx = (await database()).transaction(['projects', 'assets'], 'readwrite', { durability: 'strict' })
  const works = tx.objectStore('projects')
  const files = tx.objectStore('assets')
  try {
    const previous = await works.get(id)
    const writes: Promise<unknown>[] = []
    for (const key of await files.getAllKeys(filesFor(id))) {
      if (!assets.delete(key[1])) writes.push(files.delete(key))
    }
    for (const [key, asset] of assets) writes.push(files.add(asset, [id, key]))
    writes.push(works.put({ info, edits, sources, revision: (previous?.revision ?? 0) + 1 }, id))
    await Promise.all([...writes, tx.done])
  } catch (e) {
    try { tx.abort() } catch { /* already aborted */ }
    await tx.done.catch(() => {})
    throw e
  }
}

const editing = new Set<string>()
const busy = '다른 창에서 편집 중이에요. 그 창에서 작업을 마친 뒤 다시 시도해 주세요.'

export function lock(id: string): Promise<(() => void) | null> {
  return new Promise((resolve, reject) => {
    if (!navigator.locks) {
      reject(new Error('최신 크롬에서 학교가 안내한 주소로 열어 주세요.'))
      return
    }
    navigator.locks.request('classroom-video:' + id, { ifAvailable: true }, handle => {
      if (!handle) return resolve(null)
      return new Promise<void>(done => {
        editing.add(id)
        let active = true
        resolve(() => {
          if (!active) return
          active = false
          editing.delete(id)
          done()
        })
      })
    }).catch(reject)
  })
}

export async function saveProject(project: Project) {
  if (editing.has(project.id)) return commitProject(project)
  const release = await lock(project.id)
  if (!release) throw new Error(busy)
  try {
    await commitProject(project)
  } finally {
    release()
  }
}

export async function deleteProject(id: string, expected?: Pick<Summary, 'name' | 'updated'>) {
  const release = await lock(id)
  if (!release) throw new Error(busy)
  try {
    const tx = (await database()).transaction(['projects', 'assets'], 'readwrite')
    const works = tx.objectStore('projects')
    if (expected) {
      const current = (await works.get(id))?.info
      if (!current || current.updated !== expected.updated || current.name !== expected.name) {
        await tx.done
        throw new Error('작품이 바뀌어 지우지 않았어요. 목록에서 별칭과 저장 시각을 다시 확인해 주세요.')
      }
    }
    await Promise.all([
      works.delete(id),
      tx.objectStore('assets').delete(filesFor(id)),
      tx.done,
    ])
  } finally {
    release()
  }
}

async function prepareOffline() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !navigator.serviceWorker) return false
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    const worker = registration.active ?? registration.installing ?? registration.waiting
    if (!worker) return false
    if (worker.state === 'activated') return true
    return await new Promise<boolean>(resolve => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve(true)
        if (worker.state === 'redundant') resolve(false)
      })
    })
  } catch {
    return false
  }
}

export const offlineReady = prepareOffline()

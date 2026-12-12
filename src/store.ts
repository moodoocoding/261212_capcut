import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { duration, type Asset, type Project } from './types'
import { projectAssets, separate } from './projectFiles'

export { backup, restore } from './backup'
export { readAsset } from './media'

type Summary = Pick<Project, 'id' | 'name' | 'updated'> & {
  count: number
  duration: number
  thumb: string
}
interface Works extends DBSchema {
  projects: { key: string; value: { info: Summary; edits: string; revision: number } }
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

export async function loadProject(id: string): Promise<Project> {
  const tx = (await database()).transaction(['projects', 'assets'])
  const [record, files] = await Promise.all([
    tx.objectStore('projects').get(id),
    tx.objectStore('assets').getAll(filesFor(id)),
    tx.done,
  ])
  if (!record) throw new Error('작품을 찾지 못했어요. 작품 목록을 다시 확인해 주세요.')
  const assets = new Map(files.map(asset => [asset.id, asset]))
  const project:Project = JSON.parse(record.edits, (key, value) => {
    if (!['media', 'side', 'voice'].includes(key)) return value
    const asset = assets.get(value)
    if (!asset) throw new Error('빠진 자료가 있어요. 편집용 백업을 불러와 주세요.')
    return asset
  })
  // Migrate only the deserialized copy. Reading a project must not replace
  // the last good save, even when another tab has opened it read-only.
  for (const layer of project.layers ?? []) {
    layer.lane ??= 1
    layer.follow ??= false
  }
  projectAssets(project)
  return project
}

async function commitProject(project: Project) {
  const { id, name, updated, scenes } = project
  const { edits, assets } = separate(project)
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
    writes.push(works.put({ info, edits, revision: (previous?.revision ?? 0) + 1 }, id))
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

export async function deleteProject(id: string) {
  const release = await lock(id)
  if (!release) throw new Error(busy)
  try {
    const tx = (await database()).transaction(['projects', 'assets'], 'readwrite')
    await Promise.all([
      tx.objectStore('projects').delete(id),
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

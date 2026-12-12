import { maxBytes, tooLarge } from './media'
import { duration, limit, maxDuration, type Asset, type Project } from './types'

// Both device saves and portable backups reference a single copy of each source.
export function separate(project: Project) {
  if (!project.scenes.length) throw new Error('먼저 자료를 넣어 주세요.')
  if (project.scenes.length > limit || duration(project) > maxDuration + 1e-6) {
    throw new Error('작품을 20장면, 3분 이내로 줄여 주세요.')
  }
  const assets = new Map<string, Asset>()
  let bytes = 0
  const edits = JSON.stringify(project, (key, value) => {
    if (!value || !['media', 'voice', 'side'].includes(key)) return value
    const asset = value as Asset
    const existing = assets.get(asset.id)
    if (existing && existing.blob !== asset.blob) throw new Error('자료가 겹쳤어요. 다시 넣어 주세요.')
    if (!existing) {
      bytes += asset.blob.size
      if (bytes > maxBytes) throw new Error(tooLarge)
      assets.set(asset.id, asset)
    }
    return asset.id
  })
  return { edits, assets }
}

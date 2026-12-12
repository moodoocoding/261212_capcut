import { validateLayers } from './layers'
import { maxBytes, tooLarge } from './media'
import { duration, limit, maxCaptions, maxDuration, type Asset, type Project } from './types'

// Both device saves and portable backups reference a single copy of each source.
export function projectAssets(project: Project) {
  if (!project.scenes.length) throw new Error('먼저 자료를 넣어 주세요.')
  if (project.scenes.length > limit || duration(project) > maxDuration + 1e-6) {
    throw new Error('작품을 20장면, 3분 이내로 줄여 주세요.')
  }
  const assets = new Map<string, Asset>()
  let bytes = 0
  validateLayers(project)
  const sources = project.scenes.flatMap(scene => {
    if (scene.captions.length > maxCaptions) throw new Error('한 장면에 자막을 1,000개까지 넣을 수 있어요.')
    return [scene.media, scene.news?.side, scene.voice]
  })
  for (const layer of project.layers ?? []) sources.push(layer.media)
  for (const asset of sources) {
    if (!asset) continue
    const existing = assets.get(asset.id)
    if (existing && existing.blob !== asset.blob) throw new Error('자료가 겹쳤어요. 다시 넣어 주세요.')
    if (existing) continue
    bytes += asset.blob.size
    if (bytes > maxBytes) throw new Error(tooLarge)
    assets.set(asset.id, asset)
  }
  return assets
}

export function separate(project: Project) {
  const assets = projectAssets(project)
  const edits = JSON.stringify(project, (key, value) =>
    value && ['media', 'voice', 'side'].includes(key) ? value.id : value)
  return { edits, assets }
}

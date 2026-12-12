import { uid, type Asset } from './types'

export const maxBytes = 300_000_000
export const tooLarge = '한 작품에 넣는 자료를 300MB 이내로 줄여 주세요.'
const invalid = '파일이 깨졌거나 이 기기에서 읽을 수 없어요. JPG·PNG 사진이나 MP4 영상을 골라 주세요.'

function thumbnail(image: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(240 / width, 180 / height, 1)
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', 0.8)
}

function verifyName(file: Blob, extensions: string[]) {
  if (file instanceof File && !extensions.includes(file.name.split('.').pop()!.toLowerCase())) {
    throw new Error('확장자와 파일 형식이 달라요. 원래 파일을 골라 주세요.')
  }
}

export async function readAsset(file: Blob): Promise<Asset> {
  if (!file.size) throw new Error('비어 있는 파일이에요. 다른 자료를 골라 주세요.')
  if (file.size > maxBytes) throw new Error(tooLarge)
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  const image = head.startsWith('\xff\xd8\xff') ? 'jpeg'
    : head.startsWith('\x89PNG\r\n\x1a\n') ? 'png'
    : head.startsWith('RIFF') && head.endsWith('WEBP') ? 'webp' : undefined
  if (!image) return readRecording(file)
  verifyName(file, image === 'jpeg' ? ['jpeg', 'jpg', 'jfif'] : [image])
  const blob = file.slice(0, file.size, 'image/' + image)
  const bitmap = await createImageBitmap(blob).catch(() => { throw new Error(invalid) })
  try {
    const thumb = thumbnail(bitmap, bitmap.width, bitmap.height)
    return { id: uid(), kind: 'image', duration: 4, blob, thumb }
  } finally {
    bitmap.close()
  }
}

async function readRecording(file: Blob): Promise<Asset> {
  const { Input, BlobSource, MP4, WEBM, WAVE, OGG, MP3, CanvasSink, AudioSampleSink } = await import('mediabunny')
  // A closed set of local formats excludes playlists with remote references.
  const input = new Input({ source: new BlobSource(file), formats: [MP4, WEBM, WAVE, OGG, MP3] })
  let reason = file.type.startsWith('audio/') ? '이 소리를 읽을 수 없어요. MP3, WAV 또는 M4A 파일을 골라요.' : invalid
  try {
    const format = await input.getFormat()
    const video = await input.getPrimaryVideoTrack()
    const audio = await input.getPrimaryAudioTrack()
    if (!video && !audio) throw new Error()
    const kind = video ? 'video' : 'audio'
    const extension = format === MP4 ? 'mp4' : format === WEBM ? 'webm'
      : format === WAVE ? 'wav' : format === OGG ? 'ogg' : 'mp3'
    const valid = [extension]
    if (extension === 'mp4') valid.push(video ? 'mov' : 'm4a', ...(video ? ['m4v'] : []))
    if (extension === 'ogg') valid.push('opus')
    reason = '확장자와 파일 형식이 달라요. 원래 파일을 골라 주세요.'
    verifyName(file, valid)
    reason = invalid
    const duration = await input.computeDuration()
    if (!(duration > 0 && duration <= 86400)) throw new Error()
    const type = kind + '/' + (extension === 'mp3' ? 'mpeg' : extension)
    const blob = file.slice(0, file.size, type)
    let thumb = ''
    if (audio) {
      reason = '이 자료의 소리를 읽을 수 없어요. 소리가 재생되는 다른 파일을 골라 주세요.'
      if (!(await audio.canDecode())) throw new Error()
      const sink = new AudioSampleSink(audio)
      const start = await audio.getFirstTimestamp()
      const end = await audio.computeDuration()
      for (const time of [start, (start + end) / 2, Math.max(start, end - 0.05)]) {
        const sample = await sink.getSample(time)
        if (!sample) throw new Error()
        sample.close()
      }
    }
    if (video) {
      reason = '영상을 읽을 수 없어요. MP4(H.264) 영상을 골라 주세요.'
      if (!(await video.canDecode())) throw new Error()
      const sink = new CanvasSink(video, { width: 240, height: 135, fit: 'contain', poolSize: 1 })
      const start = await video.getFirstTimestamp()
      const end = await video.computeDuration()
      for (const time of [start, (start + end) / 2, Math.max(start, end - 0.05)]) {
        const frame = await sink.getCanvas(time)
        if (!frame) throw new Error()
        if (!thumb) thumb = thumbnail(frame.canvas, 240, 135)
      }
    }
    return { id: uid(), kind, blob, duration, thumb }
  } catch {
    throw new Error(reason)
  } finally {
    input.dispose()
  }
}

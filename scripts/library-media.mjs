// node scripts/library-media.mjs — check the actual media carried in a portable backup.
import {chromium, expect} from '@playwright/test'
import {createServer} from 'vite'

const server=await createServer({cacheDir:'.scratch/node_modules/library-cache',server:{host:'127.0.0.1',port:5303}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page=await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  const bell=await page.evaluate(async()=>{
    const {libraryAsset}=await import('/src/shell/libraryMedia.ts')
    const {newProject,newScene}=await import('/src/types.ts')
    const {backup,restore}=await import('/src/store.ts')
    const {makeLayer}=await import('/src/layers.ts')
    const p=newProject('출발',[newScene()])
    p.layers=[makeLayer(p,await libraryAsset('bell'),1)]
    const restored=await restore(await backup(p))
    const audio=new AudioContext({sampleRate:24000})
    const sample=await audio.decodeAudioData(await restored.layers[0].media.blob.arrayBuffer())
    await audio.close()
    return [sample.duration,sample.getChannelData(0).slice(0,2000).some(value=>value>.1)]
  })
  expect(bell).toEqual([1.5,true])

  const assets=await page.evaluate(async()=>{
    const {libraryAsset}=await import('/src/shell/libraryMedia.ts')
    const {newProject,newScene}=await import('/src/types.ts')
    const {backup,restore,saveProject,loadProject}=await import('/src/store.ts')
    const {makeLayer}=await import('/src/layers.ts')
    await document.fonts.ready
    const scenes=[]
    for (const id of ['school','relay','cheer','sprout','blue','campus','weather','science',
      'badge','star','observe','location','arrow','circle']) scenes.push(newScene(await libraryAsset(id)))
    scenes[0].length=45
    const p=newProject('자료함',scenes)
    p.layers=[]
    let at=0
    for (const id of ['bell','pop','win','clap','paper','sweep','upbeat','morning','theme','calm']) {
      const clip=makeLayer(p,await libraryAsset(id),at)
      p.layers.push(clip)
      at+=clip.length
    }
    await saveProject(p)
    const copy=await restore(await backup(await loadProject(p.id)))
    const corners=[]
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    for (const s of copy.scenes) {
      const photo=await createImageBitmap(s.media.blob)
      ctx.clearRect(0,0,300,150)
      ctx.drawImage(photo,0,0,300,150)
      photo.close()
      corners.push(ctx.getImageData(0,0,1,1).data[3])
    }
    const audio=new AudioContext({sampleRate:24000})
    const seconds=[]
    for (const clip of copy.layers) {
      const sample=await audio.decodeAudioData(await clip.media.blob.arrayBuffer())
      if (sample.getChannelData(0).some(value=>value>.1)) seconds.push(sample.duration)
    }
    await audio.close()
    return {seconds,corners}
  })
  expect(assets.seconds).toEqual([1.5,1,2,2.5,1,1,16,16,16,16])
  expect(assets.corners).toEqual([...Array(8).fill(255),...Array(6).fill(0)])
  console.log('사진·배경 8개, 투명 스티커 6개, 소리 10개를 담은 작품을 저장하고 백업에서 열었어요.')
} finally {
  await browser.close()
  await server.close()
}

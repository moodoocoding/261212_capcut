// Create three portable, synthetic test projects. Never read the user's IndexedDB.
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium, expect } from '@playwright/test'
import { createServer, preview } from 'vite'

const out='.scratch/classroom'
await mkdir(out,{recursive:true})
const dev=await createServer({server:{host:'127.0.0.1',port:5330,strictPort:true,hmr:false}})
await dev.listen()
const built=await preview({preview:{host:'127.0.0.1',port:5331,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
try {
  const page=await browser.newPage()
  await page.goto(dev.resolvedUrls.local[0]+'src/types.ts')
  for(const [seconds,count] of [[30,3],[60,6],[180,20]]){
    const download=page.waitForEvent('download')
    await page.evaluate(async seconds=>{
      const {newCaption,newScene,newProject,duration}=await import('/src/types.ts')
      const {readAsset}=await import('/src/media.ts')
      const {newsScene}=await import('/src/newsRender.ts')
      const {backup,restore}=await import('/src/backup.ts')
      const sample=async name=>readAsset(await (await fetch('/examples/'+name)).blob())
      // One brief, quiet 880 Hz tone. Its onset matches the first yellow frame.
      function beep(delay){
        const hz=16000, length=hz*(delay+0.25)
        const data=new DataView(new ArrayBuffer(44+2*length))
        const ascii=(i,s)=>[...s].forEach((ch,n)=>data.setUint8(i+n,ch.charCodeAt(0)))
        const word=(i,v)=>data.setUint16(i,v,true)
        const long=(i,v)=>data.setUint32(i,v,true)
        ascii(0,'RIFF');long(4,36+2*length);ascii(8,'WAVEfmt ');long(16,16)
        word(20,1);word(22,1);long(24,hz);long(28,2*hz);word(32,2);word(34,16)
        ascii(36,'data');long(40,2*length)
        for(let i=delay*hz;i<length;i++)data.setInt16(44+2*i,4500*Math.sin(2*Math.PI*880*i/hz),true)
        return readAsset(new Blob([data],{type:'audio/wav'}))
      }
      const files=['sprout.webp','school.webp','relay.webp','cheer.webp','practice.mp4']
      const [plant,school,relay,cheer,movie]=await Promise.all(files.map(sample))
      const photo=(asset,text,length=10)=>({...newScene(asset),length,captions:[newCaption(text,length)]})
      const studio=(kind,title,side,length=10)=>{
        const s=newsScene(kind)
        s.length=length
        Object.assign(s.news,{to:length,side,title,source:'영상실 예시',date:'시험용'})
        return s
      }
      const shots=seconds===30 ? [
        photo(plant,'강낭콩의 잎을 살펴봅시다.'),
        photo(plant,'잎은 어떤 모양인가요?'),
        photo(plant,'관찰한 것과 궁금한 점을 나누어 적어요.')
      ] : seconds===60 ? [
        studio('blue','우리 학교 운동회 소식',school),
        photo(relay,'운동회가 열렸습니다.'),
        photo(cheer,'친구를 응원하는 소리가 들립니다.'),
        studio('school','오늘의 경기 소식',relay),
        photo(school,'내일은 어떤 경기가 열릴까요?'),
        studio('weather','이상 학교 소식이었습니다.',cheer)
      ] : Array.from({length:4},(_,i)=>[
        studio(['blue','school','weather','blue'][i],['학교 소식','운동회','과학 교실','마무리'][i],school,9),
        photo(relay,'이어달리기와 응원',9),
        photo(movie,'움직이는 장면 확인',8),
        photo(plant,'강낭콩 관찰 기록',10),
        {...newScene(),label:(i+1)+'부 끝',length:9}
      ]).flat()
      const marks=[2,seconds/2+1,seconds-2]
      let start=0
      for(const [index,s] of shots.entries()){
        s.credit='우리반 영상실 시험 자료'
        s.volume=0
        s.fade=index%2===0
        const mark=marks.find(t=>t>=start && t<start+s.length)
        if(mark!==undefined){
          const offset=mark-start
          s.voice=await beep(offset)
          s.captions.push({...newCaption('소리 확인   '+mark+'초',offset+1,offset),position:'top',style:'yellow',size:'l'})
        }
        start+=s.length
      }
      const project=newProject('시험 '+seconds+'초 '+({30:'과학 사진',60:'학교 뉴스',180:'혼합 장면'})[seconds],shots)
      const file=await backup(project)
      const copy=await restore(file)
      if(duration(copy)!==seconds || copy.scenes.filter(s=>s.voice).length!==3) throw Error('검수 예시 복원 오류')
      const link=document.createElement('a')
      link.href=URL.createObjectURL(file)
      link.download=project.name+'.vroom'
      link.click()
    },seconds)
    const file=await download
    const path=out+'/'+file.suggestedFilename()
    await file.saveAs(path)
    const check=await browser.newPage({viewport:{width:1280,height:800}})
    await check.goto(built.resolvedUrls.local[0])
    await check.locator('[data-help=restore]').click()
    await check.locator('dialog input[type=file]').setInputFiles(path)
    await expect(check.locator('[data-help=scene]')).toHaveCount(count)
    console.log('복원 확인',path,count+'장면')
    if(process.argv.includes('--export')){
      await check.locator('[data-help=save]').click()
      const started=Date.now()
      await check.getByRole('button',{name:'영상 만들기',exact:true}).click()
      const output=check.locator('dialog a[download]').first()
      await output.waitFor({timeout:420000})
      const ready=Date.now()
      const waiting=check.waitForEvent('download')
      await output.click()
      const result=await waiting
      await result.saveAs(out+'/'+result.suggestedFilename())
      console.log('영상 저장',result.suggestedFilename(),(ready-started)/1000+'초')
    }
    await check.close()
  }
} finally {
  await browser.close()
  await built.close()
  await dev.close()
}

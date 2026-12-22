// Jalankan node test.mjs dari direktori paket. Tidak memanggil jaringan atau layanan TTS.
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFile} from 'node:fs/promises'
import {sounds,estimated,atTime,chooseTimeline} from './src/sync.mjs'
import * as sync from './src/sync.mjs'
const file=path=>readFile(new URL(path,import.meta.url))
// Only the user's file selection may start the avatar loader.
const app=(await file('./src/app.mjs')).toString()
const page=(await file('./index.html')).toString()
const studio=await import('./src/studio.mjs')
assert.equal(studio.textLimit(true,'test-lip-sync.vercel.app'),400)
assert.equal(studio.textLimit(true,'127.0.0.1'),2500)
assert.equal(studio.textLimit(false,'test-lip-sync.vercel.app'),2500)
assert.equal(studio.clock(65.34),'1:05')
assert.equal(studio.clock(NaN),'0:00')
assert.equal(studio.tabIndex('ArrowLeft',0,3),2)
assert.equal(studio.tabIndex('ArrowRight',2,3),0)
assert.equal(studio.tabIndex('End',0,3),2)
assert.equal(studio.tabIndex('Tab',0,3),null)
// Simulate the studio controls without a browser, network access or an API key.
{
 const controls=Object.fromEntries([...page.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,{
  style:{setProperty(){}},setAttribute(){},classList:{toggle(){}}
 }]))
 const {snd,el,txt,go,seek,toggleAudio}=controls
 globalThis.document={
  getElementById:id=>controls[id],addEventListener(){},
  querySelectorAll:selector=>selector==='[name=source]'?[snd,el,controls.silent]:[]
 }
 globalThis.location={hostname:'test-lip-sync.vercel.app'}
 try{
  snd.checked=true;txt.value='x'.repeat(401)
  let ready=false
  const refresh=studio.setupSpeech(()=>ready)
  assert.ok(go.disabled)
  ready=true;refresh()
  assert.equal(go.disabled,false)
  snd.checked=false;el.checked=true;el.onchange()
  assert.ok(go.disabled)
  assert.equal(txt.value.length,401)
  assert.equal(controls.limitHint.hidden,false)
  txt.value=txt.value.slice(0,400);txt.oninput()
  assert.equal(go.disabled,false)
  assert.equal(controls.total.textContent,'400 / 400')
  const events={}
  toggleAudio.querySelector=()=>({getAttribute(){},setAttribute(){}})
  const media={paused:true,currentTime:0,duration:6,addEventListener(name,fn){events[name]=fn},
   play(){this.paused=false},pause(){this.paused=true}}
  studio.setupTransport(media,assert.fail)
  events.loadedmetadata()
  assert.equal(seek.max,6)
  await toggleAudio.onclick()
  assert.equal(media.paused,false)
  seek.value='1.25';seek.oninput();events.seeked()
  assert.equal(media.currentTime,1.25)
  assert.equal(controls.elapsed.textContent,'0:01')
  await toggleAudio.onclick()
  assert.equal(media.paused,true)
  controls.volume.value='0';controls.volume.oninput({target:controls.volume})
  controls.mute.onclick()
  assert.equal(media.muted,false)
  assert.ok(media.volume>0)
 }finally{delete globalThis.document;delete globalThis.location}
}
const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
assert.equal(new Set(ids).size,ids.length,'ID kontrol harus unik')
const ui=await file('./src/studio.mjs')
for(const [,id] of (app+ui).matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),'Kontrol hilang: '+id)
assert.equal(page.match(/<h1\b/g)?.length,1)
assert.equal(page.match(/role="tab"/g)?.length,3)
assert.equal(page.match(/name="source"/g)?.length,3)
assert.match(page,/id="snd"[^>]*checked/)
assert.match(page,/id="counter"/)
assert.match(page,/id="seek"/)
for(const [,id] of page.matchAll(/aria-controls="([^"]+)"/g))assert.ok(ids.includes(id))
for(const id of ['filename','faceCam','bodyCam','visemeCount','filebtn','replace'])assert.ok(ids.includes(id),id)
assert.equal(app.match(/(?<!function )\bopenModel\(/g)?.length,1,'Avatar harus dipilih secara manual')
const picker={click(){this.clicked=true}}
const button={},opened=[]
const handlers=app.match(/\$\('filebtn'\)\.onclick=[\s\S]*?\n\}/)[0]
runInNewContext(handlers,{$:id=>id==='file'?picker:button,stop(){},status(){},openModel:data=>opened.push(data)})
button.onclick()
assert.ok(picker.clicked)
for(const files of [[],[{name:'wrong.txt'}]])picker.onchange({target:{files}})
assert.equal(opened.length,0)
const sample=JSON.parse(await file('./src/sample.json'))
const buf=await file('./Model-Ultah-Jas-Sinkron.glb')
picker.onchange({target:{files:[{name:'avatar.glb',arrayBuffer:()=>buf}]}})
assert.equal(opened[0],buf)
assert.equal(buf.toString('ascii',0,4),'glTF')
assert.equal(buf.readUInt32LE(8),buf.length)
const gltf=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString())
for(const name of ['Face','Teeth','Tongue']){
 const names=gltf.meshes.find(o=>o.name===name).extras.targetNames
 for(const k of sounds)assert.ok(names.includes('Viseme_'+k),name+' / '+k)
}
assert.equal(gltf.animations.length,8)
const plan=chooseTimeline(sample.text,sample,5.59)
// Shared timestamps must not turn the entire utterance into an estimate.
const shared={characters:['b','a',' ','m','i'],character_start_times_seconds:[.2,.2,.4,1,1.1],character_end_times_seconds:[.4,.4,.5,1.1,1.3]}
const grouped=chooseTimeline('ba mi',{alignment:shared},1.4)
assert.equal(grouped.kind,'alignment')
assert.equal(atTime(grouped.cues,.24).code,'MBP')
assert.equal(atTime(grouped.cues,.36).code,'A')
assert.equal(atTime(grouped.cues,.8).code,'SIL')
assert.equal(atTime(grouped.cues,1.05).code,'MBP')
// Device speech must wait for the next word even during long pauses.
const speech=sync.deviceTimeline('Bima, makan.',.1)
assert.equal(speech.boundary(0,0)[0].code,'MBP')
assert.equal(atTime(speech.cues,.65).code,'SIL')
assert.equal(speech.boundary(6,1.2)[0].code,'MBP')
assert.equal(speech.boundary(6,1.21),null)
assert.equal(speech.boundary(0,1.3),null)
assert.equal(atTime(speech.cues,.03,60).code,'A')
assert.equal(atTime(speech.cues,.03,-60).code,'SIL')
assert.equal(plan.kind,'alignment')
for(const [time,code] of [[0,'SIL'],[.174,'A'],[.915,'MBP'],[.415,'O'],[2.42,'NG'],[.175,'A'],[3.28,'SIL'],[6,'SIL']]){
 assert.equal(atTime(plan.cues,time).code,code)
}
const normalized=chooseTimeline('Halo, 12.',{normalized_alignment:sample.alignment},5.59)
assert.equal(normalized.kind,'normalized_alignment')
assert.deepEqual(normalized.cues,plan.cues)
const bad={characters:['a'],character_start_times_seconds:[.3],character_end_times_seconds:[.2]}
assert.equal(chooseTimeline(sample.text,{normalized_alignment:bad,alignment:sample.alignment},5.59).kind,'alignment')
const noTiming=chooseTimeline('coba',{alignment:bad},4)
assert.equal(noTiming.kind,'estimate')
assert.ok(Math.abs(noTiming.cues.at(-1).end-4)<1e-6)
const sequence=estimated('a i u é ê o b f t l r s j k ng ny h w y sy kh',6).filter(v=>v.code!=='SIL').map(v=>v.code)
assert.deepEqual(sequence,sounds)
for(let step=0;step<5600;step++){
 const curr=atTime(plan.cues,step/1000),w=Object.values(curr.weights)
 assert.ok(w.every(v=>v>=0&&v<=1)&&w.reduce((a,b)=>a+b,0)<=1.000001)
}
console.log('Lulus • 21 viseme pada wajah, gigi dan lidah • 8 klip • penanda waktu, jeda, pencarian dan perkiraan durasi')

// Jalankan node test.mjs dari direktori paket. Tidak memanggil jaringan atau layanan TTS.
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFile} from 'node:fs/promises'
import {sounds,estimated,atTime,chooseTimeline} from './src/sync.mjs'
import * as sync from './src/sync.mjs'
const file=path=>readFile(new URL(path,import.meta.url))
// Only the user's file selection may start the avatar loader.
const app=(await file('./src/app.mjs')).toString()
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

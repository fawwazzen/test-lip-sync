// Jalankan secara lokal dengan Node.js 20.6+ dan node --env-file=.env server.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const port=Number(process.env.PORT || 3000)
const key=process.env.ELEVENLABS_API_KEY?.trim()
const voice=process.env.ELEVENLABS_VOICE_ID?.trim()
const model=process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_multilingual_v2'
const types=new Map([
 ['/index.html','text/html; charset=utf-8'],
 ['/app.js','text/javascript; charset=utf-8'],
 ['/Model-Ultah-Jas-Sinkron.glb','model/gltf-binary']
])
const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port])
const json=(res,code,value)=>{
 if(res.destroyed)return
 res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
 res.end(JSON.stringify(value))
}
async function convert(req,res){
 const fail=(n,msg)=>json(res,n,{error:msg})
 if(req.method!=='POST')return fail(405,'Gunakan POST.')
 if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host)return fail(403,'Origin tidak cocok.')
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return fail(415,'Kirim JSON.')
 if(!key||!voice)return fail(503,'Isi ELEVENLABS_API_KEY dan ELEVENLABS_VOICE_ID di server.')
 if(+req.headers['content-length']>16384)return fail(413,'Teks terlalu panjang.')
 const chunks=[]
 let size=0
 for await(const part of req){
  size+=part.length
  if(size>16384)return fail(413,'Teks terlalu panjang.')
  chunks.push(part)
 }
 let text
 try{text=JSON.parse(Buffer.concat(chunks).toString('utf8'))?.text}catch{return fail(400,'JSON tidak valid.')}
 if(typeof text!=='string'||!text.trim()||text.length>2500)return fail(400,'Masukkan 1–2500 karakter.')
 const ctl=new AbortController()
 const timer=setTimeout(()=>ctl.abort(),90000)
 res.once('close',()=>{if(!res.writableEnded)ctl.abort()})
 try{
  const path='https://api.elevenlabs.io/v1/text-to-speech/'+encodeURIComponent(voice)+'/with-timestamps?output_format=mp3_44100_128'
  const upstream=await fetch(path,{
   method:'POST',redirect:'error',signal:ctl.signal,
   headers:{'xi-api-key':key,Accept:'application/json','Content-Type':'application/json'},
   body:JSON.stringify({text:text.trim(),model_id:model})
  })
  if(!upstream.ok){
   const code=upstream.status
   return fail(code===429?429:502,'ElevenLabs mengembalikan HTTP '+code+'. Periksa izin, voice ID, model, dan kuota.')
  }
  const {audio_base64,alignment,normalized_alignment}=await upstream.json()
  if(typeof audio_base64!=='string'||!audio_base64.length)return fail(502,'Audio tidak diterima.')
  return json(res,200,{audio_base64,alignment:alignment??null,normalized_alignment:normalized_alignment??null})
 }catch{
  return fail(ctl.signal.aborted?504:502,'Server suara belum dapat dihubungi.')
 }finally{clearTimeout(timer)}
}
const server=createServer(async (req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 try{
  if(!hosts.has(req.headers.host))return json(res,403,{error:'Host tidak cocok.'})
  const path=req.url.split('?')[0]||'/'
  if(path==='/api/tts')return await convert(req,res)
  const file=path==='/'?'/index.html':path
  if(!types.has(file)||!['GET','HEAD'].includes(req.method))return json(res,404,{error:'Tidak tersedia.'})
  const data=await readFile(new URL('.'+file,import.meta.url))
  res.writeHead(200,{'Content-Type':types.get(file),'Content-Length':data.length,'Cache-Control':'no-cache'})
  res.end(req.method==='HEAD'?undefined:data)
 }catch{json(res,500,{error:'Permintaan belum dapat diproses.'})}
})
server.listen(port,'127.0.0.1',()=>{
 console.log('Buka http://127.0.0.1:'+port)
 if(!key||!voice)console.log('Mode lokal aktif. Untuk ElevenLabs, atur kunci dan voice ID di server.')
})

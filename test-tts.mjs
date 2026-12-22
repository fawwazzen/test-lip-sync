import test from 'node:test'
import assert from 'node:assert/strict'
import handler from './api/tts.js'

test('Vercel forwards matching timestamps but never returns credentials or upstream errors',async t=>{
 const secret='test-only-placeholder'
 let response
 const mock=t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.match(url,/\/with-timestamps/)
  assert.equal(options.headers['xi-api-key'],secret)
  assert.deepEqual(JSON.parse(options.body),{text:'Halo',model_id:'eleven_flash_v2_5'})
  return response
 })
 const send=async(text='Halo')=>{
  const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data}}
  await handler({method:'POST',body:{text}},res)
  assert.ok(!JSON.stringify(res.data).includes(secret))
  return res
 }
 delete process.env.ELEVENLABS_API_KEY
 delete process.env.ELEVENLABS_MODEL_ID
 process.env.ELEVENLABS_VOICE_ID='test'
 assert.equal((await send()).code,503)
 process.env.ELEVENLABS_API_KEY = secret
 assert.equal((await send('a'.repeat(401))).code,400)
 assert.equal(mock.mock.callCount(),0)
 response=new Response(secret,{status:403})
 assert.equal((await send()).code,502)
 response=new Response(secret,{status:429})
 assert.equal((await send()).code,429)
 const timed={audio_base64:'AA==',alignment:{characters:['a']},normalized_alignment:{characters:['A']}}
 response=Response.json({...timed,debug:secret})
 assert.deepEqual((await send()).data,timed)
})

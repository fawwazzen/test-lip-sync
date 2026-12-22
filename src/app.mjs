import * as THREE from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {sounds,plain,peak,estimated,deviceTimeline,chooseTimeline,atTime} from './sync.mjs'
import example from './sample.json'
import {setupTabs,setupSpeech,setupTransport,textLimit,fillTrack} from './studio.mjs'
const $=id=>document.getElementById(id)
const stage=$('stage'), audio=$('player')
const renderer=new THREE.WebGLRenderer({antialias:false,alpha:true,powerPreference:'high-performance'})
renderer.outputColorSpace=THREE.SRGBColorSpace
stage.appendChild(renderer.domElement)
const camera=new THREE.PerspectiveCamera(30,1,.03,20),scene=new THREE.Scene()
camera.position.set(0,.745,.65)
const controls=new OrbitControls(camera,renderer.domElement)
controls.enableDamping=true;controls.target.set(0,.745,0);controls.update()
const hemi=new THREE.HemisphereLight(0xffffff,0xe6eefb,1.55)
const sun=new THREE.DirectionalLight(0xfff2eb,1.4);sun.position.set(-2.1,3,4)
const rim=new THREE.DirectionalLight(0xffefe1,1.2);rim.position.set(2,2,-3)
scene.add(hemi,sun,rim)
let model=null,meshes=[],driven=[],hasJas=false,hasId=false,names=new Set(),mixer=null,clips=[],action=null
let selected=-1,bodyOnly=false,fullBody=false,frameInfo=null,paused=false,playing=false,mode='none',seq=[]
let manual=Object.create(null),requestNo=0,requestController,loaded=0,activeURL='',t0=0,idleIndex=-1,talkIndex=-1
let browserUtterance=null,modelGeneration=0
const faceMeshes=new Set()
const nativeTiming=()=>mode==='media'&&!!activeURL
const status=(msg,bad=false)=>{ $('status').textContent=msg;$('status').className=bad?'bad':'ok' }
setupTabs()
setupTransport(audio,status)
const refreshSpeech=setupSpeech(()=>!!model)
function showCamera(full){
 fullBody=full
 $('faceCam').setAttribute('aria-pressed',String(!full))
 $('bodyCam').setAttribute('aria-pressed',String(full))
 frameCam(full)
}
function frameCam(full){
 if(!frameInfo)return
 const {x,y,z,h,faceY}=frameInfo
 const fill=full?Math.max(1.14,.91/camera.aspect):Math.max(.380,.246/camera.aspect)
 const focus=full?y:faceY+h*.026
 controls.target.set(x,focus,z)
 camera.position.set(x,focus,z+h*fill/(2*Math.tan(Math.PI/12))+(full?0:.05*h))
 camera.near=.012*h;camera.far=28*h;camera.updateProjectionMatrix();controls.update()
}
new ResizeObserver(()=>{
 const w=stage.clientWidth,h=stage.clientHeight
 if(!w||!h)return
 renderer.setPixelRatio(Math.min(Math.max(1.2,devicePixelRatio),1.8,1440/Math.max(w,h)))
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
 if(frameInfo)frameCam(fullBody)
}).observe(stage)
function playClip(i,body,fade=.19){
 if(!mixer||!clips[i])return
 if(i===selected&&body===bodyOnly&&action)return
 const next=mixer.clipAction(body?clips[i].body:clips[i].full)
 if(action&&action!==next){action.fadeOut(fade);next.reset().fadeIn(fade)}else next.reset()
 selected=i;bodyOnly=body;action=next;action.paused=paused;next.play()
 $('clip').value=String(i)
}
function setupAnim(list){
 selected=-1;action=null;paused=false;mixer=new THREE.AnimationMixer(model)
 $('pp').textContent='Jeda gerak';$('clip').replaceChildren()
 clips=list.map((a,i)=>{
  const body=a.clone()
  body.name=a.name+'_Body'
  body.tracks=body.tracks.filter(t=>{
   if(!t.name.endsWith('.morphTargetInfluences'))return true
   const node=t.name.split('.morphTargetInfluences')[0].split('/').at(-1)
   return !faceMeshes.has(node)
  })
  $('clip').add(new Option(a.name+' ('+a.duration.toFixed(1)+' dtk)',i))
  return {full:a,body}
 })
 idleIndex=list.findIndex(x=>x.name==='Idle_Breathing')
 if(idleIndex<0)idleIndex=list.findIndex(c=>/idle|diam|stand/i.test(c.name)&&!/_To_|transition/i.test(c.name))
 talkIndex=list.findIndex(x=>x.name==='Talk_Friendly')
 if(talkIndex<0)talkIndex=list.findIndex(c=>/talk|speak|bicara/i.test(c.name))
 $('autoanim').disabled=idleIndex<0||talkIndex<0
 $('autoanim').checked=!$('autoanim').disabled
 $('animrow').hidden=!list.length
 if(list.length)playClip(Math.max(0,idleIndex),true,0)
}
const oldCodes={E_Taling:'E',E_Pepet:'PEPET',MBP:'BMP',TDN:'TD',NG:'KG',L:'NL',SZ:'S',SY:'CJ',KH:'KG',H:'A'}
function targets(code){
 if(code==='SIL')return {}
 if(hasJas)return {['Viseme_'+code]:peak[code]||1}
 const k=oldCodes[code]||code
 if(hasId)return {['id_'+k]:peak[code]||1}
 return MIX[k]||{}
}
function release(obj){
 if(!obj)return
 const mats=new Set(),tex=new Set()
 obj.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();for(const m of [o.material].flat())if(m)mats.add(m)})
 for(const m of mats){for(const t of Object.values(m))if(t?.isTexture)tex.add(t);m.dispose()}
 for(const t of tex){t.dispose();t.image?.close?.()}
}
function onLoad(gltf){
 stop(false);mixer?.stopAllAction()
 if(model){scene.remove(model);release(model)}
 model=gltf.scene;scene.add(model);model.updateMatrixWorld(true)
 headBone=model.getObjectByName('mixamorigHead')||null
 if(!headBone)model.traverse(o=>{if(!headBone&&o.isBone&&/head$/i.test(o.name))headBone=o})
 headBase=headBone?.quaternion.clone()||null;headPre=headBase?.clone()||null;headFwdLocal=null
 if(headBone){
  const w=headBone.getWorldQuaternion(new THREE.Quaternion()),m=model.getWorldQuaternion(new THREE.Quaternion())
  headFwdLocal=new THREE.Vector3(0,0,1).applyQuaternion(m).applyQuaternion(w.invert())
 }
 hy=hp=ey=ep=0
 names.clear();faceMeshes.clear();meshes=[];manual=Object.create(null)
 model.traverse(o=>{
  if(!o.isMesh)return
  if(o.isSkinnedMesh)o.frustumCulled=false
  const dict=o.morphTargetDictionary
  if(dict&&Object.keys(dict).some(k=>/^(Viseme_|Expr_|id_|viseme_|Blink_|Jaw_|Tongue_|Look_|Brow)/.test(k)||EXPR_KEYS.has(k)||k==='jawOpen')){
   meshes.push(o);faceMeshes.add(o.name);faceMeshes.add(o.uuid);Object.keys(dict).forEach(k=>names.add(k))
  }
 })
 hasJas=names.has('Viseme_A');hasId=names.has('id_A')
 driven=[...names].filter(n=>hasJas?/^(Viseme_|Expr_|Blink_|Brow|Look_|Jaw_|Tongue_|Cheek_)/.test(n):/^(id_|viseme_)/.test(n)||n==='jawOpen'||n==='mouthPucker'||EXPR_KEYS.has(n)).sort()
 for(const k of driven)manual[k]=0
 const box=new THREE.Box3().setFromObject(model,true),center=box.getCenter(new THREE.Vector3()),h=box.max.y-box.min.y
 if(!Number.isFinite(h)||h<=0)throw Error('Model tidak memiliki geometri yang terlihat.')
 const faceY=headBone?headBone.getWorldPosition(new THREE.Vector3()).y+h*.045:box.max.y-h*.19
 frameInfo={...center,h,faceY}
 showCamera(false);setupAnim(gltf.animations||[])
 $('empty').hidden=true
 for(const id of ['reading','camera','fileinfo','replace'])$(id).hidden=false
 $('demo').disabled=false;$('openJson').disabled=false
 for(const pad of $('pads').children)pad.disabled=false
 refreshSpeech()
 const report=$('report'),sl=$('sliders');report.replaceChildren();sl.replaceChildren()
 for(const o of meshes){
  const row=document.createElement('div'),dict=o.morphTargetDictionary
  const count=Object.keys(dict).filter(k=>/^Viseme_/.test(k)).length
  row.textContent=o.name+' · '+Object.keys(dict).length+' kontrol'+(count?' · '+count+' viseme':'')
  report.append(row)
 }
 for(const n of driven){
  const row=document.createElement('div'),title=document.createElement('span'),input=document.createElement('input')
  title.textContent=n;input.type='range';input.setAttribute('aria-label',n);input.min=0;input.max=1;input.step=.01;input.value=0
  input.oninput=()=>{manual[n]=+input.value}
  fillTrack(input)
  row.append(title,input);sl.append(row)
 }
 const count=sounds.filter(k=>Object.keys(targets(k)).some(n=>names.has(n))).length
 $('visemeCount').textContent=(count===sounds.length?'✓ ':'')+count+'/'+sounds.length+' viseme'
 $('visemeCount').classList.toggle('ready',count===sounds.length)
 status(count+' dari 21 viseme cocok · '+clips.length+' animasi. '+(count?'Siap dicoba.':'Periksa nama kontrol mulut.'),count<21)
}
async function openModel(f,filename){
 const id=++modelGeneration
 $('stage').setAttribute('aria-busy','true')
 try{
  const data=await f
  if(id!==modelGeneration)return
  const gltf=await new GLTFLoader().parseAsync(data,'')
  if(id!==modelGeneration){release(gltf.scene);return}
  onLoad(gltf)
  $('filename').textContent=filename
  $('filename').title=filename
 }catch(e){if(id===modelGeneration){$('empty').hidden=!!model;status('Model belum bisa dimuat. Pilih GLB dari perangkat. '+e.message,true)}}
 finally{if(id===modelGeneration)$('stage').removeAttribute('aria-busy')}
}

const MIX = {A:{viseme_aa:1},E:{viseme_E:1},PEPET:{viseme_E:.4,jawOpen:.2},I:{viseme_I:1},O:{viseme_O:1},U:{viseme_U:1},
  W:{viseme_U:.7,mouthPucker:.3},Y:{viseme_I:.6},BMP:{viseme_PP:1},FV:{viseme_FF:1},TD:{viseme_DD:1},NL:{viseme_nn:1},
  NY:{viseme_nn:.7,viseme_I:.3},KG:{viseme_kk:1},CJ:{viseme_CH:1},S:{viseme_SS:1},R:{viseme_RR:1},SIL:{}};

function idVoices(){
  const all = 'speechSynthesis' in window ? speechSynthesis.getVoices() : [];
  return all.filter(v => v.lang.toLowerCase().replace('_', '-').startsWith('id'));
}
function fillVoices(){
  const sel = $('voice'), keep = sel.value, list = idVoices();
  sel.innerHTML = '';
  if (!list.length){
    const o = document.createElement('option');
    o.textContent = 'Suara bawaan browser';
    sel.appendChild(o); return;
  }
  list.forEach(v => {
    const o = document.createElement('option'); o.value = v.name;
    const g = /andika|ardi/i.test(v.name) ? ' (pria)' : /gadis/i.test(v.name) ? ' (wanita)' : '';
    o.textContent = v.name + g; sel.appendChild(o);
  });
  if (keep && list.some(v => v.name === keep)) sel.value = keep;
}
if ('speechSynthesis' in window){ fillVoices(); speechSynthesis.onvoiceschanged = fillVoices; }


const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const EMO = {
  neutral: { mouthSmileLeft: .08, mouthSmileRight: .08 },
  happy: { mouthSmileLeft: .8, mouthSmileRight: .8, cheekSquintLeft: .55, cheekSquintRight: .55, eyeSquintLeft: .35, eyeSquintRight: .35, browInnerUp: .15, browOuterUpLeft: .15, browOuterUpRight: .15 },
  sad: { browInnerUp: .85, browDownLeft: .15, browDownRight: .15, mouthFrownLeft: .55, mouthFrownRight: .55, mouthShrugLower: .2, eyeBlinkLeft: .18, eyeBlinkRight: .18, eyeSquintLeft: .1, eyeSquintRight: .1 },
  angry: { browDownLeft: .9, browDownRight: .9, noseSneerLeft: .4, noseSneerRight: .4, eyeSquintLeft: .4, eyeSquintRight: .4, eyeWideLeft: .15, eyeWideRight: .15, mouthPressLeft: .35, mouthPressRight: .35, mouthFrownLeft: .25, mouthFrownRight: .25, jawForward: .1 },
  surprised: { browInnerUp: .9, browOuterUpLeft: .85, browOuterUpRight: .85, eyeWideLeft: .9, eyeWideRight: .9, jawOpen: .12 },
  thinking: { browInnerUp: .25, browDownLeft: .35, browOuterUpRight: .45, eyeSquintLeft: .2, eyeSquintRight: .15, mouthLeft: .25, mouthPressRight: .15, mouthFunnel: .05 }
};
// away = kecenderungan memalingkan pandangan, dy = arah vertikal saat memalingkan (positif = atas)
const EMO_GAZE = { neutral: { away: .25, dy: 0 }, happy: { away: .15, dy: .05 }, sad: { away: .5, dy: -.5 }, angry: { away: .1, dy: 0 }, surprised: { away: .1, dy: .1 }, thinking: { away: .7, dy: .45 } };
const EMO_BLINK = { neutral: 1, happy: 1, sad: .7, angry: .5, surprised: .35, thinking: 1 };
const IDLE_KEYS = ['eyeBlinkLeft','eyeBlinkRight','eyeLookInLeft','eyeLookInRight','eyeLookOutLeft','eyeLookOutRight',
  'eyeLookUpLeft','eyeLookUpRight','eyeLookDownLeft','eyeLookDownRight','eyeWideLeft','eyeWideRight',
  'browInnerUp','browOuterUpLeft','browOuterUpRight','mouthSmileLeft','mouthSmileRight'];
const EXPR_KEYS = new Set([...IDLE_KEYS, ...Object.values(EMO).flatMap(o => Object.keys(o))]);
const MOUTHKEY = /^(mouth|jaw|tongue|cheekPuff)/;
const SMILEKEY = /^mouthSmile/;
let autoEmo = 'neutral', autoGain = 1, holdUntil = 0, wasPlaying = false, spk = 0;
let curCode = 'SIL', prevSil = true, emph = 0, flick = 0, nextFlick = 4;
let nextBlink = 1.5, blinkStart = -1, blinkVal = 0, nextGaze = 0, nextJit = 0;
let headBone = null, headBase = null, headPre = null, headFwdLocal = null, hy = 0, hp = 0, ey = 0, ep = 0, jx = 0, jy = 0;
const emoCur = {}, att = { away: false, yaw: 0, pitch: 0 };
const _v = new THREE.Vector3(), _hp = new THREE.Vector3(), _mq = new THREE.Quaternion(),
  _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _e = new THREE.Euler();

function detectEmotion(text){
  const s = text.toLowerCase();
  if (/(maaf|sedih|sayang sekali|sayangnya|kecewa|turut berduka)/.test(s)) return 'sad';
  if (/(marah|kesal|jengkel|dilarang|tidak boleh)/.test(s)) return 'angry';
  if (/(wah|astaga|tidak percaya|mengejutkan|kaget)/.test(s)) return 'surprised';
  if (/(hmm|mungkin|sepertinya|kira-kira|bagaimana jika)/.test(s) || s.trim().endsWith('?')) return 'thinking';
  if (/(senang|bahagia|hore|selamat|terima kasih|bagus|haha|hebat|asyik|!)/.test(s)) return 'happy';
  return 'neutral';
}

// sudut koreksi (derajat) dari arah hadap kepala saat ini (sudah termasuk animasi) menuju kamera
function camAngles(){
  if (!headBone || !headFwdLocal) return { yaw: 0, pitch: 0 };
  headBone.getWorldPosition(_hp);
  headBone.getWorldQuaternion(_wq);
  model.getWorldQuaternion(_mq);
  const mi = _mq.clone().invert();
  const fl = headFwdLocal.clone().applyQuaternion(_wq).applyQuaternion(mi);
  const dl = _v.copy(camera.position).sub(_hp).applyQuaternion(mi);
  const yawD = Math.atan2(dl.x, dl.z) / DEG;
  if (Math.abs(yawD) > 100) return { yaw: 0, pitch: 0 };
  const yawF = Math.atan2(fl.x, fl.z) / DEG;
  const pitchD = Math.atan2(dl.y, Math.hypot(dl.x, dl.z)) / DEG;
  const pitchF = Math.atan2(fl.y, Math.hypot(fl.x, fl.z)) / DEG;
  return { yaw: ((yawD - yawF + 540) % 360) - 180, pitch: pitchD - pitchF };
}

// putar tulang kepala di ruang dunia, apa pun orientasi sumbu tulangnya
function applyHead(yaw, pitch){
  _e.set(-pitch * DEG, yaw * DEG, 0, 'YXZ');
  _dq.setFromEuler(_e);
  model.getWorldQuaternion(_mq);
  const D = _mq.clone().multiply(_dq).multiply(_mq.clone().invert());
  headBone.parent.updateWorldMatrix(true, false);
  headBone.parent.getWorldQuaternion(_pq);
  headBone.quaternion.premultiply(_pq).premultiply(D).premultiply(_pq.clone().invert());
}

function decideGaze(t, name){
  const g = EMO_GAZE[name] || EMO_GAZE.neutral;
  const f = +$('look').value;
  const pAway = Math.min(0.95, (1 - f) * g.away / 0.25);
  if (Math.random() < pAway){
    att.away = true;
    nextGaze = t + 0.8 + Math.random() * 1.8;
    att.yaw = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 20);
    att.pitch = g.dy * 20 + (Math.random() - 0.5) * 8;
    if (Math.random() < 0.5) nextBlink = t + 0.05;
  } else {
    att.away = false;
    nextGaze = t + 1.2 + Math.random() * 2.8;
  }
}

function exprFrame(t){
  const out = {};
  const add = (k, v) => { out[k] = (out[k] || 0) + v; };
  // 1. emosi: berubah halus, area mulut dikecilkan saat bicara
  if (wasPlaying && !playing) holdUntil = t + 1.5;
  wasPlaying = playing;
  spk += ((playing ? 1 : 0) - spk) * 0.1;
  const sel = $('emo').value;
  const name = sel !== 'auto' ? sel : (playing || t < holdUntil ? autoEmo : 'neutral');
  const inten = +$('emoI').value * (sel === 'auto' ? autoGain : 1);
  const tgt = EMO[name] || {};
  new Set([...Object.keys(emoCur), ...Object.keys(tgt)]).forEach(k => {
    emoCur[k] = (emoCur[k] || 0) + ((tgt[k] || 0) * inten - (emoCur[k] || 0)) * 0.08;
    const a = MOUTHKEY.test(k) ? 1 - (SMILEKEY.test(k) ? 0.4 : 0.65) * spk : 1;
    add(k, emoCur[k] * a);
  });
  const face = $('face').checked;
  if (!$('idle').checked) return out;
  // 2. penekanan kata dan gerak alis spontan
  const isSil = curCode === 'SIL';
  if (playing && prevSil && !isSil && Math.random() < 0.4) emph = 1;
  prevSil = isSil; emph *= 0.94;
  if (t >= nextFlick){ flick = 1; nextFlick = t + 3 + Math.random() * 5; }
  flick *= 0.95;
  add('browInnerUp', 0.3 * emph + 0.25 * flick + 0.04 + 0.04 * Math.sin(t * 0.7) + 0.02 * Math.sin(t * 1.9 + 1));
  add('browOuterUpLeft', 0.35 * emph + 0.2 * flick);
  add('browOuterUpRight', 0.35 * emph + 0.25 * flick);
  add('eyeWideLeft', 0.1 * emph); add('eyeWideRight', 0.1 * emph);
  const sm = (0.04 + 0.03 * Math.sin(t * 0.5 + 2)) * (1 - 0.6 * spk);
  add('mouthSmileLeft', sm); add('mouthSmileRight', sm * 0.9);
  // 3. kedip: lebih jarang saat terkejut atau marah, lebih lambat saat sedih
  const br = EMO_BLINK[name] || 1;
  if (t >= nextBlink){
    blinkStart = t;
    nextBlink = t + (2.5 + Math.random() * 3.5) / br;
    if (Math.random() < 0.12) nextBlink = t + 0.3;
  }
  blinkVal = 0;
  if (blinkStart >= 0){
    const p = (t - blinkStart) / 0.17;
    if (p >= 1) blinkStart = -1; else blinkVal = Math.sin(p * Math.PI);
  }
  add('eyeBlinkLeft', blinkVal); add('eyeBlinkRight', blinkVal);
  // 4. tatapan: sebagian besar ke kamera, sesekali berpaling sesuai emosi
  if (t >= nextGaze) decideGaze(t, name);
  const cam = face ? camAngles() : { yaw: 0, pitch: 0 };
  if (Math.abs(cam.yaw) > 100){ cam.yaw = 0; cam.pitch = 0; }
  const aw = att.away ? 1 : 0;
  const goalYaw = cam.yaw + att.yaw * aw;
  const goalPitch = cam.pitch + att.pitch * aw;
  // kepala mengikuti pelan dan tidak penuh, mata mengejar lebih cepat
  const hTY = clamp(goalYaw * 0.8, -40, 40) + 1.8 * Math.sin(t * 0.37);
  const hTP = clamp(goalPitch * 0.75, -25, 25) + 1.2 * Math.sin(t * 0.53 + 1) - 4 * emph;
  hy += (hTY - hy) * 0.08; hp += (hTP - hp) * 0.08;
  if (t >= nextJit){ nextJit = t + 0.25 + Math.random() * 0.8; jx = (Math.random() - 0.5) * 1.6; jy = (Math.random() - 0.5) * 1.2; }
  const eTY = clamp(goalYaw - hy, -22, 22) + jx, eTP = clamp(goalPitch - hp, -16, 16) + jy;
  ey += (eTY - ey) * 0.3; ep += (eTP - ep) * 0.3;
  const gx = clamp(ey / 22, -1, 1) * 0.85, gy = clamp(ep / 16, -1, 1) * 0.85;
  if (gx > 0){ add('eyeLookOutLeft', gx); add('eyeLookInRight', gx); } else { add('eyeLookInLeft', -gx); add('eyeLookOutRight', -gx); }
  if (gy > 0){ add('eyeLookUpLeft', gy); add('eyeLookUpRight', gy); } else { add('eyeLookDownLeft', -gy); add('eyeLookDownRight', -gy); }
  // mata yang menutup saat berkedip tidak boleh melebar atau melirik ke atas
  if (blinkVal > 0) ['eyeWideLeft','eyeWideRight','eyeLookUpLeft','eyeLookUpRight'].forEach(k => { if (out[k]) out[k] *= (1 - blinkVal); });
  // 5. tulang kepala
  if (headBone && face) applyHead(hy, hp);
  return out;
}
$('emoI').oninput = e => { $('emoIO').textContent = (+e.target.value).toFixed(2).replace('.',','); };
$('look').oninput = e => { $('lookO').textContent = (+e.target.value).toFixed(2).replace('.',','); };

function applyLight(){
  const cols = { neutral: [0xffffff, 0xe6eefb], blue: [0x9fb8ff, 0x7a6a62], warm: [0xfff0dd, 0x6a5a4a] }[$('lSky').value];
  hemi.color.setHex(cols[0]); hemi.groundColor.setHex(cols[1]);
  hemi.intensity = +$('lHemi').value;
  sun.intensity = +$('lSun').value;
  renderer.toneMapping = { none: THREE.NoToneMapping, aces: THREE.ACESFilmicToneMapping, reinhard: THREE.ReinhardToneMapping, cineon: THREE.CineonToneMapping }[$('lTone').value];
  renderer.toneMappingExposure = +$('lExp').value;
  ['lExp', 'lHemi', 'lSun'].forEach(id => { $(id + 'O').textContent = (+$(id).value).toFixed(2).replace('.',','); });
}
['lExp', 'lHemi', 'lSun', 'lSky', 'lTone'].forEach(id => $(id).addEventListener('input', applyLight));


function cancelVoice(){
 if('speechSynthesis'in window&&browserUtterance)speechSynthesis.cancel()
 browserUtterance=null
}
function stop(announce=true){
 ++requestNo;requestController?.abort();requestController=null;loaded=0;mode='none';playing=false
 seq=[];cancelVoice();audio.pause();audio.removeAttribute('src');audio.load()
 if(activeURL)URL.revokeObjectURL(activeURL)
 activeURL='';$('transport').hidden=true
 $('sourceInfo').hidden=true;$('stop').disabled=true
 refreshSpeech()
 $('stamp').textContent='Siap';$('now').textContent='Diam'
 if(announce)status('Pemutaran dihentikan.')
}
function clearManual(){
 for(const k in manual)manual[k]=0
 for(const el of $('sliders').querySelectorAll('input')){el.value='0';fillTrack(el)}
}
function begin(text){
 if(!model){status('Muat model GLB dulu.',true);return 0}
 stop(false);clearManual();autoEmo=detectEmotion(text);autoGain=text.includes('!')?1.15:1
 $('stop').disabled=false
 return requestNo
}
function decode64(data){
 const buf=atob(data.replace(/^data:.*?;base64,/,'')),bytes=new Uint8Array(buf.length)
 for(let i=0;i<bytes.length;i++)bytes[i]=buf.charCodeAt(i)
 return bytes
}
function setSpeed(){
 audio.playbackRate=+$('rate').value;audio.preservesPitch=true
 $('rateO').textContent=audio.playbackRate.toFixed(2).replace('.',',')+'×'
}
let sourceLabel='',timingLabel=''
function mediaMsg(){
 if(nativeTiming())status(sourceLabel+' · '+timingLabel,timingLabel.startsWith('Perkiraan'))
}
function syncMedia(){
 if(!nativeTiming()||!loaded)return
 playing=!audio.paused&&!audio.ended&&audio.readyState>=2
}
audio.onplaying=()=>{syncMedia();mediaMsg()}
audio.onpause=()=>{syncMedia();if(nativeTiming()&&!audio.ended)status('Audio dijeda. Gerak bibir ikut berhenti.')}
audio.onended=()=>{if(nativeTiming()){playing=false;status('Selesai · '+sourceLabel+' · '+timingLabel)}}
audio.onwaiting=()=>{if(nativeTiming())playing=false}
audio.onseeking=()=>{if(nativeTiming())playing=false}
audio.onseeked=syncMedia
audio.onerror=()=>{if(activeURL){playing=false;status('Audio tidak dapat dibaca. Periksa format respons audio.',true)}}
audio.onratechange=()=>{if(nativeTiming()&&audio.playbackRate>=.5&&audio.playbackRate<=1.5){
 $('rate').value=audio.playbackRate;fillTrack($('rate'))
 $('rateO').textContent=audio.playbackRate.toFixed(2).replace('.',',')+'×'
}}
async function playData(data,text,source,id){
 if(id!==requestNo)return
 const payload=data.audio_base64??data.audioBase64
 if(typeof payload!=='string'||!payload)throw Error('Respons perlu berisi audio_base64 dan penanda waktu dari audio yang sama.')
 const bytes=decode64(payload)
 const type=String.fromCharCode(...bytes.subarray(0,4))==='RIFF'?'audio/wav':'audio/mpeg'
 activeURL=URL.createObjectURL(new Blob([bytes],{type}));const url=activeURL
 mode='media';sourceLabel=source
 audio.src=url;audio.preload='auto';audio.defaultPlaybackRate=+$('rate').value;setSpeed()
 const controller=requestController||new AbortController();requestController=controller
 await new Promise((resolve,reject)=>{
  const done=e=>{
   audio.removeEventListener('loadedmetadata',done);audio.removeEventListener('error',done)
   controller.signal.removeEventListener('abort',done)
   if(e.type==='error')reject(Error('Data suara tidak valid.'));else resolve()
  }
  audio.addEventListener('loadedmetadata',done);audio.addEventListener('error',done)
  controller.signal.addEventListener('abort',done,{once:true})
 })
 if(id!==requestNo||url!==activeURL)return
 const duration=audio.duration
 if(!(duration>0&&Number.isFinite(duration)))throw Error('Durasi audio tidak tersedia.')
 const plan=chooseTimeline(text,data,duration)
 seq=plan.cues;loaded=id;setSpeed()
 $('transport').hidden=false;refreshSpeech()
 timingLabel=plan.kind==='estimate'?'Perkiraan dari durasi audio. Server tidak mengirim timing yang valid.':(source==='Demo lokal'?'Timing suara demo':plan.kind==='normalized_alignment'?'Timing teks normalisasi':'Timing karakter')
 mediaMsg()
 $('stamp').textContent=plan.kind==='estimate'?'Perkiraan':source==='Demo lokal'?'Demo lokal':'Per karakter'
 if(!seq.length)throw Error('Penanda waktu kosong.')
 try{await audio.play()}catch(e){
  if(id!==requestNo)return
  if(e.name==='NotAllowedError'){status('Tekan Putar di pemutar audio untuk mulai.',true);return}
  throw e
 }
 if(id===requestNo){syncMedia();mediaMsg()}
}
function fail(id,err){
 if(id!==requestNo||err.name==='AbortError')return
 stop(false);status(err.message||'Pemutaran gagal.',true)
}
async function eleven(text,id){
 status('Meminta suara dan timing ElevenLabs…')
 requestController=new AbortController()
 try{
  const r=await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:plain(text)}),signal:requestController.signal})
  if(id!==requestNo)return
  if(!r.ok)throw Error(r.status===503?'Server belum dikonfigurasi. Periksa pengaturan ElevenLabs.':r.status===429?'Server suara sedang membatasi permintaan. Coba lagi nanti.':r.status===502?'ElevenLabs tidak mengirim audio. Periksa izin API, voice ID, model, dan kuota.':'Permintaan ke /api/tts gagal (HTTP '+r.status+'). Periksa server suara.')
  const data=await r.json()
  await playData(data,text,'ElevenLabs',id)
 }catch(e){fail(id,e)}
}
function speak(){
 const text=$('txt').value.trim()
 if(!text){status('Isi kalimat dulu.',true);return}
 if(text.length>textLimit($('el').checked,location.hostname)){refreshSpeech();return}
 if($('el').checked&&location.protocol==='file:'){status('Gunakan server untuk ElevenLabs.',true);return}
 const id=begin(text);if(!id)return
 if($('el').checked)return eleven(text,id)
 const rate=+$('rate').value
 const unit=.098*+$('dur').value/rate
 $('stamp').textContent='Perkiraan'
 if($('snd').checked&&'speechSynthesis'in window){
  mode='browser'
  const speech=deviceTimeline(text,unit)
  seq=speech.cues
  const u=new SpeechSynthesisUtterance(plain(text));browserUtterance=u
  const voice=idVoices().find(x=>x.name===$('voice').value)||idVoices()[0]
  if(voice)u.voice=voice
  u.lang='id-ID';u.rate=rate
  u.onstart=()=>{if(id===requestNo){t0=performance.now();playing=true}}
  u.onboundary=e=>{
   if(id!==requestNo||mode!=='browser'||e.name!=='word')return
   const now=performance.now()
   const word=speech.boundary(e.charIndex,now/1000)
   if(!word)return
   seq=word;t0=now
   $('stamp').textContent='Per kata'
   status('Suara perangkat · Awal kata dari browser, gerak tiap bunyi diperkirakan.')
  }
  u.onerror=()=>{if(id===requestNo){playing=false;mode='none';$('stop').disabled=true;status('Suara perangkat tidak tersedia. Coba audio lokal atau ElevenLabs.',true)}}
  u.onend=()=>{if(id===requestNo){playing=false;mode='none';$('stop').disabled=true;status('Suara perangkat selesai.')}}
  status('Suara perangkat · Timing perkiraan.');speechSynthesis.speak(u)
 }else if($('snd').checked){
  stop(false);status('Suara perangkat tidak tersedia. Pilih Tanpa suara atau putar contoh.',true)
 }else{
  seq=estimated(text,0,unit)
  mode='silent';t0=performance.now();playing=true;status('Gerak tanpa audio · Timing perkiraan.')
 }
}
$('demo').onclick=()=>{
 const id=begin(example.text);if(!id)return
 $('sourceInfo').hidden=false;$('sourceInfo').textContent='Rekaman contoh · '+example.text
 playData(example,example.text,'Demo lokal',id).catch(e=>fail(id,e))
}
$('response').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 const text=$('txt').value.trim(),id=begin(text);if(!id)return
 try{
  const data=JSON.parse(await f.text())
  if(id!==requestNo)return
  const ref=data.normalized_alignment?.characters?.join('')||data.alignment?.characters?.join('')||data.text||text
  $('sourceInfo').hidden=false;$('sourceInfo').textContent='JSON lokal · '+String(ref).slice(0,180)
  autoEmo=detectEmotion(ref)
  await playData(data,plain(text.toLowerCase())===plain(ref.toLowerCase())?text:ref,'JSON lokal',id)
 }catch(e){fail(id,e)}
 finally{e.target.value=''}
}
$('go').onclick=speak
$('openJson').onclick=()=>$('response').click()
$('replace').onclick=()=>$('file').click()
$('stop').onclick=()=>stop()
$('filebtn').onclick=()=> $('file').click()
$('file').onchange=e=>{
 const f=e.target.files[0]
 if(!f)return
 e.target.value=''
 if(!/\.glb$/i.test(f.name)){status('Pilih file berformat .glb.',true);return}
 stop(false)
 status('Membaca '+f.name+'…')
 openModel(f.arrayBuffer(),f.name)
}
$('rate').oninput=setSpeed
$('offset').oninput=()=>{$('offsetO').textContent=(+$('offset').value>0?'+':'')+$('offset').value+' ms'}
$('dur').oninput=e=>{$('durO').textContent=(+e.target.value).toFixed(2).replace('.',',')+'×'}
$('pp').onclick=()=>{paused=!paused;if(action)action.paused=paused;$('pp').textContent=paused?'Lanjut gerak':'Jeda gerak'}
$('faceCam').onclick=()=>showCamera(false)
$('bodyCam').onclick=()=>showCamera(true)
$('clip').onchange=()=>{$('autoanim').checked=false;playClip(+$('clip').value,playing)}
function pulse(code){
 const id=begin('');if(!id)return
 mode='pulse';seq=[{code,start:0,end:1}];playing=true;t0=performance.now()
 $('stamp').textContent='Uji bentuk';status('Uji '+code)
}
for(const k of sounds){
 const b=document.createElement('button')
 b.disabled=true;b.textContent=k.replace('_',' ');b.onclick=()=>pulse(k);$('pads').append(b)
}

// Multi-mesh rig. Keep the mouth on the media clock, including the teeth and tongue.
function writePose(hit,t){
 const val=Object.create(null),ex=exprFrame(t)
 const voice=mode==='pulse'||(nativeTiming()&&!audio.ended)||(playing&&mode!=='none')
 if(hasJas){
  const strength=voice?0:1-spk
  const x=k=>ex[k]||0
  val.Expr_Smile=strength*x('mouthSmileLeft')
  val.Expr_Sad=strength*Math.max(0,x('mouthFrownLeft')-.72*x('noseSneerLeft'))*1.4
  val.Expr_Angry=strength*x('noseSneerLeft')*1.9
  val.Expr_Surprise=strength*x('jawOpen')*5.8
  val.Look_Left=x('eyeLookOutLeft');val.Look_Right=x('eyeLookInLeft')
  val.Look_Up=x('eyeLookUpLeft');val.Look_Down=x('eyeLookDownLeft')
  for(const [side,s] of [['Left','L'],['Right','R']]){
   val['Blink_'+s]=x('eyeBlink'+side)+.19*x('eyeSquint'+side)
   val['BrowUp_'+s]=.34*x('browOuterUp'+side)+.22*x('browInnerUp')
   val['BrowDown_'+s]=.52*x('browDown'+side)
  }
 }else{
  for(const [k,v] of Object.entries(ex))if(!voice||!MOUTHKEY.test(k))val[k]=v
 }
 for(const [code,w] of Object.entries(hit.weights)){
  for(const [name,v] of Object.entries(targets(code)))val[name]=(val[name]||0)+w*v
 }
 for(const name in manual)if(manual[name])val[name]=Math.max(manual[name],val[name]||0)
 if(hasJas){
  const blink=clamp(((val.Blink_L||0)+(val.Blink_R||0))/2,0,1)
  for(const e of ['Smile','Grin','Laugh','Surprise'])val['Correct_Blink_'+e]=blink*clamp(val['Expr_'+e]||0,0,1)
 }
 // Only clear facial controls. The suit, shirt, pockets and buttons retain their deformation tracks.
 for(const o of meshes){
  const dst=o.morphTargetInfluences,dict=o.morphTargetDictionary
  dst.fill(0)
  for(const k in val)if(dict[k]!=null)dst[dict[k]]=clamp(val[k],0,1)
 }
}
let lastFrame=0
function tick(ms){
 requestAnimationFrame(tick)
 const dt=lastFrame?Math.min(.1,(ms-lastFrame)/1000):0
 lastFrame=ms
 let hit={code:'SIL',weights:{}}
 if(nativeTiming()&&loaded){
  // Never restart a separate animation timer on 'playing'. Audio time also handles stalls and seeks.
  playing=!audio.paused&&!audio.ended&&!audio.seeking&&audio.readyState>=2
  const pos=audio.currentTime
  if(!audio.ended)hit=atTime(seq,pos,Number($('offset').value))
  const stamp=pos.toFixed(2).replace('.',',')+' dtk'
  if($('pos').textContent!==stamp)$('pos').textContent=stamp
 }else if(playing){
  const sec=(ms-t0)/1000
  hit=atTime(seq,sec,mode==='browser'?Number($('offset').value):0)
  if(mode!=='browser'&&sec>=(seq.at(-1)?.end??0)){
   playing=false;mode='none';$('stop').disabled=true;status('Selesai.');$('stamp').textContent='Siap'
  }
 }
 $('pos').hidden=!nativeTiming()||!loaded
 curCode=hit.code
 const name=curCode==='SIL'?'Diam':curCode.replace('_',' ')
 if($('now').textContent!==name)$('now').textContent=name
 if(model){
  const auto=$('autoanim').checked
  if(auto)playClip(playing&&mode!=='pulse'?talkIndex:idleIndex,true)
  else if(selected>=0)playClip(selected,playing||nativeTiming()||Object.values(manual).some(v=>v>0))
  if(headBone&&headPre)headBone.quaternion.copy(headPre)
  mixer?.update(dt)
  if(headBone&&headPre)headPre.copy(headBone.quaternion)
  if(bodyOnly||!action||playing||nativeTiming())writePose(hit,ms/1000)
 }
 controls.update()
 renderer.render(scene,camera)
}
$('resetManual').onclick=clearManual
applyLight()
requestAnimationFrame(tick)

export function textLimit(eleven,host){
 return eleven&&!['localhost','127.0.0.1'].includes(host)?400:2500
}

export function clock(seconds){
 const s=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
}

export function tabIndex(key,index,length){
 switch(key){
  case 'ArrowLeft': return (index+length-1)%length
  case 'ArrowRight': return (index+1)%length
  case 'Home': return 0
  case 'End': return length-1
  default: return null
 }
}

const $=id=>document.getElementById(id)
export function setupTabs(){
 const tabs=[...document.querySelectorAll('[role=tab]')]
 function select(active){
  for(const tab of tabs){
   const selected=tab===active
   tab.tabIndex=selected?0:-1
   tab.setAttribute('aria-selected',String(selected))
   $(tab.getAttribute('aria-controls')).hidden=!selected
  }
  $('panels').scrollTop=0
 }
 tabs.forEach((tab,index)=>{
  tab.onclick=()=>select(tab)
  tab.onkeydown=e=>{
   const next=tabIndex(e.key,index,tabs.length)
   if(next===null)return
   e.preventDefault()
   select(tabs[next])
   tabs[next].focus()
  }
 })
 $('theme').onclick=()=>{
  const light=document.documentElement.classList.toggle('light')
  $('theme').setAttribute('aria-pressed',String(light))
 }
}

export function fillTrack(input){
 const fill=(+input.value-Number(input.min))/(Number(input.max)-Number(input.min))
 input.style.setProperty('--fill',100*fill+'%')
}

export function setupSpeech(isReady){
 function refresh(){
  const eleven=$('el').checked,device=$('snd').checked
  const limit=textLimit(eleven,location.hostname)
  const text=$('txt').value
  const excess=text.length-limit
  $('total').textContent=text.length+' / '+limit
  $('counter').classList.toggle('over',excess>0)
  $('txt').setAttribute('aria-invalid',String(excess>0))
  $('limitHint').hidden=excess<=0
  $('limitHint').textContent=excess>0?'Kurangi '+excess+' karakter untuk memakai ElevenLabs.':''
  $('go').disabled=!isReady()||excess>0||!text.trim()
  $('voiceRow').hidden=!device
  $('durRow').hidden=eleven
  $('offsetRow').hidden=$('silent').checked&&$('transport').hidden
  $('voiceHint').textContent=eleven?'Ucapkan akan memakai kuota ElevenLabs.':device?
   'Waktu pengucapan diperkirakan oleh perangkat.':'Gerakan bibir tanpa audio, dengan durasi perkiraan.'
 }
 for(const radio of document.querySelectorAll('[name=source]'))radio.onchange=refresh
 $('txt').oninput=refresh
 document.addEventListener('input',e=>{
  if(e.target.type==='range')fillTrack(e.target)
 })
 for(const input of document.querySelectorAll('input[type=range]'))fillTrack(input)
 refresh()
 return refresh
}

// Reuse the media element that drives the mouth. Seeking and replay never call TTS.
export function setupTransport(audio,status){
 const seek=$('seek'),toggle=$('toggleAudio'),mute=$('mute')
 const path=toggle.querySelector('path')
 const playIcon=path.getAttribute('d')
 function updatePlay(){
  path.setAttribute('d',audio.paused?playIcon:'M6 4h3v16H6ZM15 4h3v16h-3Z')
  toggle.setAttribute('aria-label',audio.paused?'Putar audio':'Jeda audio')
 }
 function updateTime(){
  if(!Number.isFinite(audio.duration))return
  seek.max=audio.duration
  seek.value=audio.currentTime
  $('duration').textContent=clock(audio.duration)
  $('elapsed').textContent=clock(audio.currentTime)
  seek.setAttribute('aria-valuetext',clock(audio.currentTime)+' dari '+clock(audio.duration))
  fillTrack(seek)
 }
 toggle.onclick=async()=>{
  if(!audio.paused){audio.pause();return}
  try{await audio.play()}catch(e){
   if(e.name!=='AbortError')status('Audio tidak dapat diputar. Periksa file suara.',true)
  }
 }
 seek.oninput=()=>{audio.currentTime=+seek.value}
 mute.onclick=()=>{
  if(audio.volume===0){audio.volume=1;audio.muted=false}
  else audio.muted=!audio.muted
 }
 $('volume').oninput=e=>{audio.volume=+e.target.value;audio.muted=false}
 audio.onvolumechange=()=>{
  const quiet=audio.muted||audio.volume===0
  mute.setAttribute('aria-pressed',String(quiet))
  $('volume').value=audio.muted?0:audio.volume
  fillTrack($('volume'))
 }
 for(const event of ['play','pause','ended','emptied'])audio.addEventListener(event,updatePlay)
 for(const event of ['loadedmetadata','durationchange','timeupdate','seeked'])audio.addEventListener(event,updateTime)
}

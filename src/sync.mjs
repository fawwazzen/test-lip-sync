// Penanda waktu dibaca langsung dari karakter yang dikembalikan bersama audio.
const single={a:'A',i:'I',u:'U',o:'O',e:'E_Pepet',é:'E_Taling',è:'E_Taling',ê:'E_Pepet',ə:'E_Pepet',p:'MBP',b:'MBP',m:'MBP',f:'FV',v:'FV',t:'TDN',d:'TDN',n:'TDN',l:'L',r:'R',s:'SZ',z:'SZ',x:'SZ',c:'CJ',j:'CJ',k:'KG',g:'KG',q:'KG',h:'H',w:'W',y:'Y'}
const double={ng:'NG',ny:'NY',kh:'KH',sy:'SY'}
const taling={enak:'énak',teh:'téh',mereka:'mêréka',tempe:'têmpé',nenek:'nénék',kakek:'kakék',bebek:'bébék',ember:'émbêr',meja:'méja',merah:'mérah',ekor:'ékor',bensin:'bénsin',kereta:'kêréta',es:'és',besok:'bésok',hebat:'hébat',sore:'soré',apel:'apêl',foto:'foto',boleh:'boléh',lewat:'léwat'}
export const sounds=['A','I','U','E_Taling','E_Pepet','O','MBP','FV','TDN','L','R','SZ','CJ','KG','NG','NY','H','W','Y','SY','KH']
export const peak={A:1,I:.96,U:.99,E_Taling:.97,E_Pepet:.94,O:1,MBP:1,FV:1,TDN:.92,L:.94,R:.93,SZ:.97,CJ:.94,KG:.9,NG:.92,NY:.9,H:.91,W:.99,Y:.96,SY:.94,KH:.93,SIL:0}
export const plain=t=>t.replace(/[êéèə]/gi,'e')
function phonetics(chars,text){
 const raw=chars.join('').toLowerCase()
 // Preserve explicit Indonesian accents only when the letters identify the same spoken text.
 let hint=[...text.toLowerCase()].filter(v=>/[a-zêéèə]/.test(v))
 const spoken=[...raw].filter(v=>/[a-zêéèə]/.test(v))
 if(plain(hint.join(''))!==plain(spoken.join('')))hint=[]
 let n=0
 const annotated=chars.map(c=>{
   const v=c.toLowerCase();if(!/[a-zêéèə]/.test(v))return v
   const x=hint[n++];return /[êéèə]/.test(x||'')?x:v
 }).join('')
 const out=annotated.replace(/[a-zêéèə]+/g,w=>{
   const key=plain(w),known=Object.hasOwn(taling,key)?taling[key]:null
   return w.replace(/e/g,(_,i)=>known?.[i]||((i===w.length-1||(i===w.length-2&&w.at(-1)==='k'))?'é':'ê'))
 })
 return Array.from(out)
}
function tokens(chars,st,en,text){
 const a=phonetics(chars,text),out=[]
 for(let i=0;i<chars.length;i++){
  let j=i
  const two=double[a[i]+(a[i+1]||'')]
  if(two&&i+1<chars.length&&st[i+1]-en[i]<.085)j++
  const code=j===i?(single[a[i]]||'SIL'):two
  const t0=st[i],t1=en[j]
  if(t1>t0)out.push({code,start:t0,end:t1})
  i=j
 }
 return out
}
export function estimated(text,duration,unit=.1){
 const c=Array.from(text),t=c.map((_,i)=>i*.01),seq=tokens(c,t,t.map(v=>v+.01),text)
 let tm=0
 const list=seq.map(s=>{
  const start=tm
  tm+=unit*(s.code==='SIL'?.81:sounds.indexOf(s.code)<6?1:.63)
  return {code:s.code,start,end:tm}
 })
 if(duration>0&&tm>0)for(const x of list){x.start*=duration/tm;x.end*=duration/tm}
 return list
}
// https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/boundary_event
// Without word events the only available clock is an estimate for the utterance.
export function deviceTimeline(text,unit){
 let previous=-1,lastTime=0,pace=unit
 return {
  cues:estimated(text,0,unit),
  boundary(index,seconds){
   if(!Number.isInteger(index)||index<0||index<=previous||index>=text.length)return null
   const word=text.slice(index).match(/^[\p{L}\p{N}]+/u)?.[0]
   if(!word)return null
   // Learn from adjacent words only. Punctuation pauses would skew the rate.
   const span=text.slice(previous,index)
   if(previous>=0&&/^[\p{L}]+\s+$/u.test(span)&&seconds>lastTime){
    const predicted=estimated(span,0,1).at(-1).end
    const measured=(seconds-lastTime)/predicted
    if(measured>=unit*.5&&measured<=unit*1.6)pace=(pace+measured)/2
   }
   previous=index;lastTime=seconds
   this.cues=estimated(word,0,pace)
   return this.cues
  }
 }
}
export function timed(text,al,duration){
 if(!Array.isArray(al?.characters)||!al.characters.length)return null
 const s=al.character_start_times_seconds??al.characterStartTimesSeconds
 const e=al.character_end_times_seconds??al.characterEndTimesSeconds
 if(!Array.isArray(s)||!Array.isArray(e)||al.characters.length!==s.length||s.length!==e.length)return null
 const chars=[],st=[],en=[]
 for(let i=0;i<s.length;i++){
  if(typeof al.characters[i]!=='string'||![s[i],e[i]].every(Number.isFinite)||s[i]<0||e[i]<s[i]||(i&&s[i]<s[i-1]))return null
  // Split one shared interval locally, keeping subsequent timestamps intact.
  const first=i
  while(i+1<s.length&&s[i+1]===s[first]&&e[i+1]===e[first]){
   if(typeof al.characters[++i]!=='string')return null
  }
  const group=[...al.characters.slice(first,i+1).join('')]
  for(let j=0;j<group.length;j++){
   chars.push(group[j]);st.push(s[i]+(e[i]-s[i])*j/group.length);en.push(s[i]+(e[i]-s[i])*(j+1)/group.length)
  }
 }
 if(duration>0&&en.at(-1)>duration+Math.max(.25,.04*duration))return null
 const list=tokens(chars,st,en,text)
 // Resolve tiny gaps and slight overlaps in character boundaries. Preserve audible pauses.
 for(let i=1;i<list.length;i++){
  const l=list[i-1],r=list[i]
  if(l.end>r.end || l.start===r.start)return null
  if(r.start-l.end<.019)l.end=r.start
 }
 if(!list.some(v=>v.code!=='SIL'))return null
 return list
}
export function chooseTimeline(text,data,duration){
 const normalized=data.normalized_alignment??data.normalizedAlignment
 for(const [kind,al] of [['normalized_alignment',normalized],['alignment',data.alignment]]){
  const cues=timed(text,al,duration)
  if(cues)return {kind,cues}
 }
 return {kind:'estimate',cues:estimated(text,duration)}
}
// Absolute media time gives identical poses when scrubbing, resuming or changing playback speed.
export function atTime(seq,t,offsetMs=0){
 t+=offsetMs/1000
 const silent={code:'SIL',weights:{}}
 if(!seq.length||!Number.isFinite(t))return silent
 let a=0,b=seq.length
 while(a<b){let i=(a+b)>>>1;if(seq[i].start<=t)a=i+1;else b=i}
 let i=a-1,p=seq[i],l=seq[i-1],r=seq[i+1]
 if(!p||t>=p.end)return silent
 let q,alpha=0
 const near=(x,y)=>x&&y&&Math.abs(x.end-y.start)<.019
 const arc=(x,y)=>Math.min(.037,(x.end-x.start)*.39,(y.end-y.start)*.39)
 if(near(l,p)&&t-p.start<arc(l,p)){q=l;alpha=.5*(1-(t-p.start)/arc(l,p))}
 else if(near(p,r)&&p.end-t<arc(p,r)){q=r;alpha=.5*(1-(p.end-t)/arc(p,r))}
 alpha=alpha*alpha*(3-2*alpha)
 const weights={}
 if(p.code!=='SIL')weights[p.code]=1-alpha
 if(q&&q.code!=='SIL')weights[q.code]=(weights[q.code]||0)+alpha
 return {code:p.code,weights}
}

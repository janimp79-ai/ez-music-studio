let engine,queue=[],takeStart=null,chunks=[],lastTake
function post(m){
 if(engine)engine(m)
 else queue.push(m)
}
async function initialize(){
 try{
  await ctx.audioWorklet.addModule('deck.js')
  const node=new AudioWorkletNode(ctx,'looppad',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]})
  node.port.onmessage=e=>receive(e.data)
  node.connect(ctx.destination)
  engine=m=>node.port.postMessage(m)
 }catch(error){
  // Older WebKit versions run the same DSP on the main thread.
  const deck=new Turntable(ctx.sampleRate,receive)
  const node=ctx.createScriptProcessor(512,0,1)
  node.onaudioprocess=e=>deck.render(e.outputBuffer.getChannelData(0),e.playbackTime||ctx.currentTime)
  node.connect(ctx.destination)
  engine=m=>deck.message(m)
 }
 queue.forEach(engine)
 queue=[]
}
function unlock(){
 if(!ctx){
  ctx=new AudioContext({latencyHint:'interactive'})
  initialize()
 }
 ctx.resume()
}
function sound(k){post({track:k,samples:data[k],gain:on[k]?vol[k]:0})}
function gain(k){if(start!==null)post({volume:k,gain:on[k]?vol[k]:0})}
function run(){
 unlock()
 start=ctx.currentTime+.06
 post({begin:start,duration:duration(),beat:60/bpm})
 data.forEach((a,k)=>{if(a)sound(k)})
 draw()
}
function stop(restart=false){
 if(rec){cancel();say('Äänitys peruttu.')}
 release()
 if(!restart){
  clearEffects()
  angleOffset=0
  finishTake()
 }
 post({begin:null})
 start=null
 draw()
}
function makeHeader(count,hz){
 const v=new DataView(new ArrayBuffer(44))
 function str(i,s){for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j))}
 str(0,'RIFF');str(8,'WAVEfmt ');str(36,'data')
 for(let [i,x] of [[4,36+2*count],[16,16],[24,hz],[28,hz*2],[40,count*2]])v.setUint32(i,x,true)
 for(let [i,x] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(i,x,true)
 return v
}
function clock(sec){
 return [Math.floor(sec/60),Math.floor(sec%60)].map(n=>String(n).padStart(2,'0')).join(':')
}
function receive(chunk){
 if(chunk!=='done'){chunks.push(chunk);return}
 const n=chunks.reduce((len,c)=>len+c.length,0)
 $('take').disabled=false
 if(n===0){say('Esitys oli liian lyhyt. Kokeile uudelleen.');return}
 if(lastTake)URL.revokeObjectURL(lastTake)
 lastTake=URL.createObjectURL(new Blob([makeHeader(n,ctx.sampleRate),...chunks],{type:'audio/wav'}))
 chunks=[]
 $('previous').hidden=false
 showTake()
}
function showTake(){
 show('Viimeisin esitys','<audio controls src="'+lastTake+'"></audio><a download="LoopPad-Live.wav" href="'+lastTake+'">Lataa esitys WAV-tiedostona</a><small>Tallenna tiedosto ennen uutta esitystä tai sivun sulkemista.</small>')
}
$('previous').onclick=showTake
function finishTake(){
 if(takeStart===null)return
 takeStart=null
 $('take').classList.remove('live')
 $('take').textContent='Esitys'
 $('take').disabled=true
 post({capture:false})
}
$('take').onclick=()=>{
 if(takeStart!==null){finishTake();return}
 if(start===null)run()
 chunks=[]
 takeStart=Math.max(start,ctx.currentTime)
 $('take').classList.add('live')
 $('take').textContent='00:00'
 post({capture:true})
}
const recordPad=$('vinyl'),tau=2*Math.PI,turnSeconds=1.8
let drag=null,angleOffset=0,braking=null
function spinPosition(){
 if(drag)return drag.sec+drag.offset
 if(braking===null)return seconds()+angleOffset
 const t=Math.max(0,Math.min(1,seconds()-braking))
 return braking+angleOffset+t-.5*t*t
}
function brake(down){
 const position=spinPosition()
 braking=down?seconds():null
 angleOffset=position-seconds()
}
function seconds(){return start===null?0:Math.max(0,ctx.currentTime-start)}
function angle(e){
 const r=recordPad.getBoundingClientRect()
 const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
 return Math.hypot(x,y)<r.width*.065?null:Math.atan2(y,x)
}
function grab(id,a){
 if(start===null)run()
 const sec=seconds()
 drag={id,a,sec,offset:spinPosition()-sec}
 recordPad.classList.add('held')
 $('hint').textContent='Vapauta palataksesi biittiin'
 post({touch:sec})
}
function turn(delta){
 drag.sec+=delta*turnSeconds/tau
 post({touch:drag.sec})
}
function release(){
 if(!drag)return
 angleOffset=drag.offset+drag.sec-seconds()
 if(braking!==null)braking=seconds()
 drag=null
 recordPad.classList.remove('held')
 $('hint').textContent='Pyöritä levyä sormella'
 post({touch:null})
}
recordPad.onpointerdown=e=>{
 if(drag||e.button!==0)return
 e.preventDefault()
 recordPad.setPointerCapture(e.pointerId)
 grab(e.pointerId,angle(e))
}
recordPad.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 const a=angle(e)
 if(a!==null&&drag.a!==null){
  const diff=a-drag.a
  turn(Math.atan2(Math.sin(diff),Math.cos(diff)))
 }
 drag.a=a
}
recordPad.onpointercancel=recordPad.onpointerup=recordPad.onlostpointercapture=e=>{
 if(drag?.id===e.pointerId)release()
}
recordPad.onkeydown=e=>{
 if(!['ArrowRight','ArrowLeft'].includes(e.key))return
 e.preventDefault()
 if(!drag)grab('keys',0)
 if(drag.id==='keys')turn(e.key==='ArrowRight'?.35:-.35)
}
recordPad.onkeyup=recordPad.onblur=()=>{if(drag?.id==='keys')release()}
recordPad.oncontextmenu=e=>e.preventDefault()
function animateDJ(){
 const spin=spinPosition()
 $('rotor').style.transform='rotate('+spin/turnSeconds+'turn)'
 if(takeStart!==null){
  const sec=Math.max(0,ctx.currentTime-takeStart)
  if($('take').textContent!==clock(sec))$('take').textContent=clock(sec)
 }
}
const resets=[]
function clearEffects(){resets.forEach(f=>f())}
for(const [effect,label,color,path] of [
 ['echo','Echo','#87f4c4','M3 9v6m4-10v14m4-12v10m4-8v6m4-5v4'],
 ['room','Reverb','#b49aff','M3 8q5 4 0 8m5-11q8 7 0 14m6-17q11 10 0 20'],
 ['filter','Filter','#7fcbff','M2 5h7q3 0 4 4l3 7q1 3 6 3M5 10v9m4-7v7'],
 ['roll','Stutter','#ffaf78','M3 18V6h3v12h4V6h3v12h4V6h3v12'],
 ['brake','Vinyl stop','#ff94c9','M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M6 12q0-4 4-5'],
 ['drop','Drop','#ff858e','M4 5h4l7 14h5M4 15v4h4']
]){
 const b=document.createElement('button')
 b.style.setProperty('--fx',color)
 b.innerHTML=icon(path)+label
 b.setAttribute('aria-pressed','false')
 $('effects').append(b)
 let owner=null
 function set(id){
  if(owner===id)return
  if(start===null&&id!==null)run()
  owner=id
  const down=owner!==null
  if(effect==='brake')brake(down)
  b.classList.toggle('down',down)
  b.setAttribute('aria-pressed',down)
  post({effect,down,time:ctx.currentTime})
 }
 b.onpointerdown=e=>{
  if(owner!==null||e.button!==0)return
  e.preventDefault()
  b.setPointerCapture(e.pointerId)
  set(e.pointerId)
 }
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{if(owner===e.pointerId)set(null)}
 b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();set('keys')}}
 b.onkeyup=b.onblur=()=>{if(owner==='keys')set(null)}
 b.oncontextmenu=e=>e.preventDefault()
 resets.push(()=>set(null))
}
window.addEventListener('blur',()=>{release();clearEffects()})

// The transport clock keeps advancing underneath the finger-controlled playhead.
class Turntable {
 constructor(rate,send){
  this.rate=rate
  this.send=send
  this.tracks=[]
  this.fx={}
  this.delay=new Float32Array(rate)
  this.room=[.0297,.0371,.0411,.0437].map(sec=>new Float32Array(Math.round(sec*rate)))
  this.index=this.tone=this.low=this.echo=this.space=this.silence=this.blend=0
  this.begin=null
  this.touch=null
 }
 message(m){
  if('begin' in m){
   this.begin=m.begin
   this.duration=m.duration
   this.beat=m.beat
   this.touch=null
   this.blend=0
   this.tracks=[]
   this.delay.fill(0)
   this.room.forEach(buf=>buf.fill(0))
   this.low=0
  }
  if('track' in m){
   const old=this.tracks[m.track]
   this.tracks[m.track]={a:m.samples,gain:m.gain,level:old?.level??m.gain,old:old?.a,fade:1}
  }
  if('volume' in m && this.tracks[m.volume])this.tracks[m.volume].gain=m.gain
  if('touch' in m){
   if(m.touch!==null&&this.touch===null){
    this.head=m.touch
    this.speed=0
   }
   this.touch=m.touch
  }
  if(m.effect){
   this.fx[m.effect]=m.down
   if(m.down&&m.effect==='brake')this.brakeAt=m.time
   if(m.down&&m.effect==='roll')this.rollAt=m.time
  }
  if(m.capture===true){
   this.chunk=new Int16Array(8192)
   this.used=0
  }
  if(m.capture===false&&this.chunk){
   this.send(this.chunk.slice(0,this.used))
   this.chunk=null
   this.send('done')
  }
 }
 sample(a,phase){
  const pos=phase*a.length,i=Math.floor(pos)
  return a[i]+(a[i+1===a.length?0:i+1]-a[i])*(pos-i)
 }
 mix(sec){
  let x=0
  const p=sec/this.duration,phase=p-Math.floor(p)
  for(let k=0;k<this.tracks.length;k++){
   const t=this.tracks[k]
   if(!t?.a||t.level<.00001)continue
   let y=this.sample(t.a,phase)
   if(t.old)y+=(this.sample(t.old,phase)-y)*t.fade
   x+=t.level*y
  }
  return x
 }
 render(out,time){
  const dt=1/this.rate,fx=this.fx
  for(let i=0;i<out.length;i++){
   const now=time+i*dt
   if(this.begin===null||now<this.begin){out[i]=0;continue}
   const normal=now-this.begin
   for(let j=0;j<this.tracks.length;j++){
    const t=this.tracks[j]
    if(!t)continue
    t.level+=(t.gain-t.level)*dt*250
    if(t.old&&(t.fade-=dt*80)<=0)t.old=null
   }
   const held=this.touch!==null
   let wet=1
   if(held){
    // Smooth sparse pointer samples. A stationary stylus must produce silence, not DC.
    this.speed=Math.max(-5,Math.min(5,(this.touch-this.head)*65))
    this.head+=dt*this.speed
    wet=Math.min(1,Math.abs(this.speed)*6)
   }else if(fx.brake){
    const t=Math.min(1,Math.max(0,now-this.brakeAt))
    this.head=this.brakeAt-this.begin+t-t*t*.5
    wet=1-t*t
   }else if(fx.roll){
    const slice=this.beat/4
    this.head=Math.floor((this.rollAt-this.begin)/slice)*slice+(now-this.rollAt)%slice
   }else if(this.blend>0){
    this.head+=dt*this.speed
    wet=Math.min(1,Math.abs(this.speed)*6)
   }
   if(!held&&(fx.roll||fx.brake))this.speed=fx.brake?wet:1
   this.blend=Math.max(0,Math.min(1,this.blend+(held||fx.brake||fx.roll?1:-1)*dt*160))
   let x=this.blend<1?this.mix(normal)*(1-this.blend):0
   if(this.blend>0)x+=this.mix(this.head)*wet*this.blend
   this.tone+=(+!!fx.filter-this.tone)*dt*35
   this.low+=(x-this.low)*dt*1900
   x+=(this.low-x)*this.tone
   const j=this.index++,d=j%this.delay.length
   const repeat=this.delay[(d+this.rate-Math.round(this.beat*.75*this.rate))%this.rate]
   this.echo+=(+!!fx.echo-this.echo)*dt*120
   this.delay[d]=x*this.echo+repeat*.47
   this.space+=(+!!fx.room-this.space)*dt*100
   let tail=0
   for(let k=0;k<this.room.length;k++){
    const r=this.room[k],b=j%r.length
    tail+=r[b]
    r[b]=x*this.space+r[b]*.83
   }
   this.silence+=(+!!fx.drop-this.silence)*dt*220
   x=(x+repeat*.54+tail*.11)*(1-this.silence)
   if(Math.abs(x)>.8)x=Math.sign(x)*(.8+.2*Math.tanh((Math.abs(x)-.8)*5))
   out[i]=x
   if(this.chunk){
    this.chunk[this.used++]=x*32767
    if(this.used===this.chunk.length){
     this.send(this.chunk)
     this.chunk=new Int16Array(8192)
     this.used=0
    }
   }
  }
 }
}
if(typeof AudioWorkletProcessor!=='undefined'){
 registerProcessor('looppad',class extends AudioWorkletProcessor{
  constructor(){
   super()
   this.deck=new Turntable(sampleRate,m=>this.port.postMessage(m,m.buffer?[m.buffer]:[]))
   this.port.onmessage=e=>this.deck.message(e.data)
  }
  process(inputs,outputs){
   this.deck.render(outputs[0][0],currentTime)
   return true
  }
 })
}

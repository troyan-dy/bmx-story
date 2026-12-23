import { clamp, random } from '../core/math.ts'
import type { Profile } from '../core/profile.ts'
import type { Ride } from '../core/ride.ts'
import type { Traffic } from '../core/traffic.ts'
import { asset } from '../resources.ts'

export const SONGS=['BossaBossa','Bossa Antigua']
const sound=(name:string)=>asset('sound/'+name+'.mp3')
interface Bed { source:AudioBufferSourceNode; gain:GainNode; filter:BiquadFilterNode }
interface Mixer {
  ctx:AudioContext; output:GainNode; tires:Bed; wind:Bed; ratchet:Bed; cars:Bed; motor:Bed; sea:GainNode
  pan:StereoPannerNode; noise:AudioBuffer; bell?:AudioBuffer; lastBell:number
}

function channel(ctx:AudioContext,out:AudioNode) {
  const gain=ctx.createGain()
  gain.gain.value=0
  gain.connect(out)
  return gain
}

function mechanics():Mixer {
  const ctx=new AudioContext({latencyHint:'interactive'})
  const output=channel(ctx,ctx.destination)
  const rand=random(88712)
  const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
  const wave=noise.getChannelData(0)
  for(let i=0;i<wave.length;i++)wave[i]=rand(-1,1)
  function continuous(filter:BiquadFilterType,hz:number,q:number,out:AudioNode,buffer=noise):Bed{
    const gain=channel(ctx,out)
    const source=ctx.createBufferSource(), tone=ctx.createBiquadFilter()
    source.buffer=buffer
    source.loop=true
    tone.type=filter
    tone.frequency.value=hz
    tone.Q.value=q
    source.connect(tone).connect(gain)
    source.start(0,rand(0,buffer.duration))
    return {gain,source,filter:tone}
  }
  // Twenty-four uneven pawl impulses per revolution, variable with wheel speed.
  const pawls=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
  const impulse=pawls.getChannelData(0)
  for(let tooth=0;tooth<24;tooth++) {
    const start=Math.floor((tooth+rand(0,.044))*ctx.sampleRate/24)
    for(let i=0;i<480;i++){
      const t=i/ctx.sampleRate
      impulse[start+i]=(rand(-.42,.42)+Math.sin(14760*t)*.26)*Math.exp(-t*568)
    }
  }
  const sea=channel(ctx,output)
  const pan=ctx.createStereoPanner()
  pan.connect(output)
  const mixer:Mixer={ctx,output,noise,sea,pan,lastBell:-5,
    wind:continuous('lowpass',427,.5,output),
    tires:continuous('bandpass',1184,1.56,output),
    ratchet:continuous('lowpass',6600,.37,output,pawls),
    cars:continuous('bandpass',857,.82,pan),
    motor:continuous('bandpass',166,3.8,pan),
  }
  for(const key of ['sea','bell'])fetch(sound(key)).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
    if(key==='sea') {
      const source=ctx.createBufferSource()
      source.buffer=buffer
      source.loop=true
      source.connect(sea)
      source.start(0)
    } else mixer.bell=buffer
  }).catch(()=>{ /* Keep the mechanical channels if media decoding is unavailable. */ })
  return mixer
}

export function gameAudio(profile:Profile,onTrack:()=>void) {
  let m:Mixer|undefined,blocked=false
  const radio=new Audio()
  radio.preload='none'
  let track=-1,playing=false,quiet=false,hidden=false
  function sync(){
    if(!m)return
    const audible=profile.audio && !hidden
    m.output.gain.setTargetAtTime(audible ? profile.volume*(quiet?.37:1):0,m.ctx.currentTime,.046)
    if(profile.music && audible){
      if(track!==profile.track) {
        track=profile.track
        radio.src=sound(['bossa','antigua'][track])
        playing=false
      }
      radio.volume=clamp(profile.volume*(quiet?.18:.36))
      if(!playing) {
        playing=true
        void radio.play().catch(()=>{playing=false})
      }
    } else {
      radio.pause()
      playing=false
    }
  }
  function next() {
    profile.track=(profile.track+1)%SONGS.length
    sync()
    onTrack()
  }
  radio.addEventListener('ended',next)
  document.addEventListener('visibilitychange',()=>{
    hidden=document.hidden
    sync()
  })
  function unlock() {
    if(blocked || !profile.audio)return
    try {
      if(!m)m=mechanics()
      if(m.ctx.state==='suspended')void m.ctx.resume()
      sync()
    } catch {blocked=true}
  }
  function pause(paused:boolean){
    if(quiet!==paused){quiet=paused;sync()}
  }
  function bell(pitch=1) {
    if(!m || !profile.audio || m.ctx.currentTime-m.lastBell<.22 || !m.bell)return
    const source=m.ctx.createBufferSource()
    source.buffer=m.bell
    source.playbackRate.value=pitch
    const g=m.ctx.createGain()
    g.gain.value=.46
    source.connect(g).connect(m.output)
    m.lastBell=m.ctx.currentTime
    source.start(0)
  }
  function impact(force:number) {
    if(!m||!profile.audio)return
    const {ctx,noise}=m
    const src=ctx.createBufferSource()
    src.buffer=noise
    const freq=ctx.createBiquadFilter()
    freq.type='lowpass'
    freq.frequency.value=376
    freq.frequency.exponentialRampToValueAtTime(82,ctx.currentTime+.194)
    const g=ctx.createGain()
    g.gain.value=Math.min(.91,force*.109)
    g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.244)
    src.connect(freq).connect(g).connect(m.output)
    src.start(ctx.currentTime,.155,.25)
  }
  function update(b:Ride,traffic:Traffic) {
    if(!profile.audio||!m||hidden)return
    const time=m.ctx.currentTime
    const level=(param:AudioParam,v:number,r=.09)=>param.setTargetAtTime(v,time,r)
    const speed=Math.abs(b.speed)
    const ratio=clamp(speed/16)
    const contact=b.inAir?0:ratio
    const terrain=b.terrain
    const rough=terrain==='stone'||terrain==='grass'
    const sand=terrain==='sand'
    level(m.sea.gain,.026+.37*clamp((b.u+75)/130))
    level(m.wind.gain.gain,ratio*ratio*.315)
    level(m.wind.filter.frequency,198+ratio*460)
    level(m.tires.gain.gain,contact*((sand?.286:rough?.21:profile.wet?.161:.109)+b.braking*.135))
    level(m.tires.filter.frequency, (sand?668:rough?361:801)+ratio*472+b.braking*622)
    level(m.tires.source.playbackRate,.42+ratio*1.1)
    level(m.ratchet.gain.gain,clamp(speed*.51)*(.37-.313*b.pedaling))
    level(m.ratchet.source.playbackRate,clamp(speed/2.117,.12,6.43))
    let max=0,pan=0,hz=100
    for(const car of traffic.cars) {
      const x=car.x-b.x,z=car.z-b.z
      if(Math.abs(x)>35||Math.abs(z)>35)continue
      const d=Math.hypot(x,z)+1
      const gain=Math.min(1,(.2+car.velocity*.085)*(car.type===3?8:5.2)/d)
      if(gain>max) {
        max=gain
        pan=clamp((x*Math.cos(b.yaw)+z*Math.sin(b.yaw))/d,-1,1)
        hz=89+car.velocity*8-z*car.dir/d*26
      }
    }
    level(m.pan.pan,pan,.185)
    level(m.cars.gain.gain,max*.129)
    level(m.motor.gain.gain,max*.226)
    level(m.motor.filter.frequency,hz)
  }
  return {unlock,pause,bell,impact,update,next,sync}
}

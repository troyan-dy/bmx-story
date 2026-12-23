import { Ride } from './ride.ts'
import { angle, clamp, mix } from './math.ts'
import type { Course } from './routes.ts'

const key=(course:Course)=>'orla:ghost:1:'+course.id
const fields=['x','y','z','yaw','lean','pitch','phase','wheel','steer','manual','sprint','spin','pedaling','speed'] as const
const stride=fields.length
const hz=16, maxFrames=hz*8*60
const scale=[100,100,100,1000,1000,1000,1000,1000,100,100,100,100,100,100]
type Trace={samples:number[];splits:number[];time:number}

export class Ghost {
  best:Trace|null=null
  current:Trace={samples:[],splits:[],time:0}
  rider=new Ride()
  off=false
  begin(course:Course,record?:number){
    this.off=course.freestyle
    this.best=null
    this.current={samples:[],splits:[],time:0}
    if(this.off||record===undefined)return
    try {
      const raw=localStorage.getItem(key(course))
      if(raw)this.load(JSON.parse(raw),record,course.gates.length)
    } catch { /* Local storage may be disabled for file URLs. */ }
  }
  load(trace:Trace,record:number,gates:number){
    const data=trace.samples
    if(!Array.isArray(data)||data.length>maxFrames*stride||data.length%stride||data.length<stride*2||
      !Number.isFinite(trace.time)||Math.abs(trace.time-record)>.02||
      !data.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<160000)||
      !Array.isArray(trace.splits)||trace.splits.length!==gates||!trace.splits.every(Number.isFinite)) return
    this.best=trace
  }
  sample(b:Ride,elapsed:number,gateIndex:number) {
    if(this.off)return
    const trace=this.current
    if(trace.splits.length<gateIndex)trace.splits.push(elapsed)
    trace.time=elapsed
    const frame=trace.samples.length/stride
    if(frame>elapsed*hz)return
    if(frame>=maxFrames){this.off=true;return}
    for(let i=0;i<stride;i++)trace.samples.push(Math.round(b[fields[i]]*scale[i]))
  }
  save(course:Course) {
    if(this.off || !this.current.samples.length)return
    try {localStorage.setItem(key(course),JSON.stringify(this.current))}
    catch { /* Best times are stored independently and survive a full quota. */ }
  }
  at(elapsed:number) {
    const trace=this.best
    if(!trace || elapsed>trace.time || elapsed<0)return null
    const t=elapsed*hz
    const a=clamp(Math.floor(t),0,trace.samples.length/stride-2)
    const f=clamp(t-a)
    const values=trace.samples
    for(let i=0;i<stride;i++) {
      const start=values[a*stride+i]/scale[i],end=values[(a+1)*stride+i]/scale[i]
      const k=fields[i]
      const wrap=k==='yaw'||k==='phase'||k==='wheel'
      const snap=(i<=2 && Math.abs(start-end)>2)|| (k==='spin' && Math.abs(start-end)>.5)
      this.rider[k]=wrap ? start+angle(end-start)*f : snap?start:mix(start,end,f)
    }
    this.rider.inAir=this.rider.altitude>.058
    this.rider.clock=elapsed
    return this.rider
  }
}

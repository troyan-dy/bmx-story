import { distance, heading } from './math.ts'
import type { Point, Pose } from './math.ts'
import { coast, LOOKOUTS, ridge, ridgeSpawn, spawn, toWorld } from './map.ts'

export interface Gate extends Pose { radius:number; fromStart:number }
export interface Course {
  id:string; name:string; place:string; theme:string; hint:string
  start:Pose; gates:Gate[]; targets: [number,number,number]; length:number
  time:number; freestyle:boolean
}
export type Medal = 'gold' | 'silver' | 'bronze' | 'finish'

type Waypoint = [number, number, number?]
function route(points:Waypoint[],info:Omit<Course,'start'|'gates'|'length'|'freestyle'>):Course {
  const way = points.map(([u,z])=>toWorld(u,z))
  const start = {...way[0],yaw:heading(way[0],way[1])}
  let length=0
  const gates = way.slice(1).map((point,i)=>{
    length+=distance(point,way[i])
    return {...point,yaw:heading(way[i],point),radius:points[i+1][2]??5.55,fromStart:length}
  })
  return {...info,start,gates,length,freestyle:false}
}
export const COURSES:Course[] = [
  route([[1.05,663],[1,560,3.8],[1,446,3.8],[1,302,3.8],[1,179,3.8],[1,58,3.8],[1,-56,3.8],[1,-168,3.8],
    [1,-283,3.8],[1,-408,3.8],[1,-547,3.8],[1,-657,3.8],[1,-733,3.8]],{
    id:'orla',name:'Вдоль океана',place:'Copacabana → Leme',theme:'Спринт',
    hint:'Держись правой полосы велодорожки. Чередуй ускорение и обычный ход, чтобы восстановить силы.',
    targets:[117,128,154],time:0,
  }),
  route([[-406,256],[-351,256],[-297,256],[-230,256],[-161,256],[-88,256],[-43,256],[2,256,7.2]],{
    id:'queda',name:'Вниз к прибою',place:'Santa Teresa → Atlântica',theme:'Спуск',
    hint:'Пронесись от вершины холма до пляжа. На перекрёстках следи за машинами.',
    targets:[31.25,36,47],time:1,
  }),
  route([[-107,336],[-107,265],[-107,196],[-107,131,8.65],[-144,128],[-202,128,8.3],[-207,90],
    [-207,26],[-207,-57],[-207,-124,8.3],[-168,-128],[-118,-128],[-69,-128],[-12,-128,7],
    [1,-132,8.42],[1,-176,5.25],[1,-258,5.25],[1,-357,5.25],[1,-412,5.25]],{
    id:'volta',name:'Городской вираж',place:'Copacabana → Lapa → Leme',theme:'Техника',
    hint:'Сбавляй скорость перед узкими поворотами. Жёлтая линия на карте ведёт к следующей точке.',
    targets:[106,130,165],time:2,
  }),
  {
    id:'voo',name:'Время полёта',place:'Parque da Orla',theme:'Фристайл',
    start:spawn(-55,-404),gates:[],length:0,time:0,freestyle:true,targets:[1400,900,450],
    hint:'Набирай очки за прыжки, вращение руля в воздухе и езду на заднем колесе. В твоём распоряжении весь город.',
  },
  route(Array.from({length:41},(_,i):Waypoint=>{
    const z=640-i*32
    return [ridge(z),z,6.6]
  }),{
    id:'serra',name:'Серпантин',place:'Serra da Tijuca',theme:'Подъём и спуск',
    time:0,targets:[154,190,245],
    hint:'Следи за изгибами горной дороги. Тормози до входа в поворот и ускоряйся на выходе.',
  }),
]

export function medal(course:Course,result:number):Medal {
  const i=course.targets.findIndex(v=>course.freestyle?result>=v:Math.floor(result*100+.000001)<=Math.round(v*100))
  return (['gold','silver','bronze'] as const)[i] ?? 'finish'
}
export function duration(seconds:number,fraction=true) {
  const t=Math.floor(Math.max(0,seconds)*100+.000001)
  return String(Math.floor(t/6000)).padStart(2,'0')+':'+String(Math.floor(t%6000/100)).padStart(2,'0')+(fraction?'.'+String(t%100).padStart(2,'0'):'')
}
export const displayResult=(course:Course,result:number)=>course.freestyle?Math.round(result)+' очк.':duration(result)
export const metric=(d:number)=>d>=1000?(d/1000).toFixed(2).replace('.',',')+' км':Math.max(0,Math.round(d))+' м'

export const SPOTS = [
  {name:'Копакабана',pt:'Copacabana',pose:spawn(1.05,96),time:0},
  {name:'Леме',pt:'Leme',pose:spawn(-1.07,-675,Math.PI-Math.atan(-.11)),time:2},
  {name:'Арпоадор',pt:'Arpoador',pose:spawn(6.6,679,Math.PI-.17),time:2},
  {name:'Санта-Тереза',pt:'Santa Teresa',pose:spawn(-400,256,Math.PI/2),time:1},
  {name:'Лапа',pt:'Lapa',pose:spawn(-207,-38),time:0},
  {name:'Байк-парк',pt:'Parque da Orla',pose:spawn(-55,-404),time:1},
  {name:'Тижука',pt:'Serra da Tijuca',pose:ridgeSpawn(44),time:0},
]

export const FREESTYLE_SECONDS=75
export class Challenge {
  course:Course | null = null
  gateIndex=0
  elapsed=0
  initialPoints=0
  result:number|null=null
  split=0
  gateAt=-5
  remaining=0
  personalBest=false
  get next(){return this.course?.gates[this.gateIndex]}
  get active(){return !!this.course && this.result===null}

  begin(course:Course,points:number) {
    this.course=course
    this.gateIndex=0
    this.elapsed=0
    this.initialPoints=points
    this.result=null
    this.remaining=course.length
    this.gateAt=-5
    this.personalBest=false
    this.split=0
    return course.start
  }
  clear(){
    this.course=null
    this.result=null
  }
  respawn() {
    const course=this.course
    if(!course || !this.gateIndex) return course?.start
    const prev=course.gates[this.gateIndex-1]
    return {...prev,yaw:this.next ? heading(prev,this.next):prev.yaw}
  }
  update(dt:number,pos:Point,score:number) {
    const course=this.course
    if(!course || !this.active)return
    this.elapsed+=dt
    if(course.freestyle) {
      this.remaining=Math.max(0,FREESTYLE_SECONDS-this.elapsed)
      if(this.remaining<1e-6)this.result=score-this.initialPoints
      return
    }
    const p=course.gates[this.gateIndex]
    const d=distance(pos,p)
    this.remaining=course.length-p.fromStart+d
    if(d > p.radius)return
    this.gateIndex++
    this.gateAt=this.elapsed
    this.split=this.elapsed-course.targets[0]*p.fromStart/course.length
    if(this.gateIndex===course.gates.length)this.result=this.elapsed
  }
}

export function bestSpot(p:Point,found:boolean[]) {
  return LOOKOUTS.findIndex((v,i)=>!found[i] && distance(p,v)<4.4)
}

/** A checkpoint segment parallel to the shore follows its curve on the map. */
export function lineBetween(a:Point,b:Point) {
  const u=a.x-coast(a.z), v=b.x-coast(b.z)
  if(Math.abs(u-ridge(a.z))<.2 && Math.abs(v-ridge(b.z))<.2) {
    return Array.from({length:6},(_,i)=>{
      const z=a.z+(b.z-a.z)*(i+1)/6
      return toWorld(ridge(z),z)
    })
  }
  if(Math.abs(u-v)>3)return [b]
  const n=Math.max(1,Math.ceil(Math.abs(a.z-b.z)/10))
  return Array.from({length:n},(_,i)=>toWorld(u+(v-u)*(i+1)/n,a.z+(b.z-a.z)*(i+1)/n))
}

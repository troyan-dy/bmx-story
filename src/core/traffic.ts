import { BLOCK, coast, EDGE, elevation, slope } from './map.ts'
import { clamp, pick, random, wrap } from './math.ts'
import type { Point } from './math.ts'
import type { Obstacle } from './obstacles.ts'

export interface Vehicle extends Obstacle {
  id:number; u:number; dir:number; type:number; color:number; yaw:number; y:number
  velocity:number; cruise:number; slow:boolean; ahead:number
}

export const paintColors = [0xe8e7da,0xc0c3c0,0x873828,0x374355,0x4b625c,0x863633,0xbfbeba,0x194677,
  0xe9ebea,0x373c44,0x27282b,0x969da4,0x7d817f,0x607a85,0xf2eee6,0x181b27,0xd3c2b6]
const lanes = [
  [-7.19,-1,24,8.5],[-10.9,-1,20,11.44],[-14.28,-1,16,13.47],
  [-18.42,1,16,13.65],[-21.74,1,21,10.05],[-25.39,1,25,8.69],
  [-104.64,-1,11,7.89],[-109.39,1,11,9.33],[-204.65,-1,8,7.9],[-209.37,1,10,7.21],
]
const extent=852
export function signal(clock:number,z:number){
  const phase=wrap(clock-z/10.94+BLOCK,34)
  return phase<23.5 ? 0 : phase<26.2 ? 1 : 2
}
export class Traffic {
  cars:Vehicle[]=[]
  close:Vehicle[]=[]
  clock=0
  constructor() {
    const rand=random(0xd4141)
    for (const [u,dir,n,cruise] of lanes) {
      const first=this.cars.length
      const d=extent*2/n
      const offset=rand(0,d)
      for(let j=0;j<n;j++){
        const type = (u===-7.19 || u===-25.39) && j%6===4 ? 3 : rand()<.242 ? 1 : rand()<.44 ? 2 : 0
        const color=type===1 ? 0xf3b91a : type===3 ? 0xf1eddd : pick(rand,paintColors)
        const z=wrap(j*d+offset+rand(-.206,.206)*d,extent*2)-extent
        const car:Vehicle={
          id:this.cars.length, u,dir, type,color, cruise,z,x:0,y:0,yaw:0,velocity:cruise,slow:false,
          w:type===3 ? 1.23:.914,d:type===3 ? 5.2:2.24, s:0,c:1,radius:0,height:type===3 ? 3.2:1.55,
          ahead:first+wrap(j+dir,n),
        }
        this.align(car)
        this.cars.push(car)
      }
    }
  }
  private align(car:Vehicle) {
    car.x = coast(car.z)+car.u
    car.y = elevation(car.u,car.z)-.038
    car.yaw = Math.atan(slope(car.z))+(car.dir<0 ? Math.PI : 0)
    car.s=Math.sin(car.yaw)
    car.c=Math.cos(car.yaw)
  }
  step(dt:number,bike:Point) {
    this.clock+=dt
    this.close.length=0
    const u=bike.x-coast(bike.z)
    for (const v of this.cars) {
      const leader=this.cars[v.ahead]
      const space=wrap((leader.z-v.z)*v.dir,extent*2)-leader.d-v.d
      const riderAhead=(bike.z-v.z)*v.dir
      const obstacle = Math.abs(u-v.u)<v.w+.67 && riderAhead>0
      let gap = obstacle ? Math.min(space,riderAhead-v.d-.7) : space
      if(v.u>-28) {
        const next=Math.round(v.z/BLOCK)*BLOCK
        const line=(next-v.z)*v.dir-v.d-10
        if(Math.abs(next)<=EDGE && line>0 && signal(this.clock,next)===2) gap=Math.min(gap,line)
      }
      const target = clamp((gap-2.64)*.69,0,v.cruise)
      v.slow=target<v.velocity-.5 || v.velocity<2.1
      v.velocity+=clamp(target-v.velocity,-12*dt,2.77*dt)
      const move=Math.min(v.velocity*dt,Math.max(0,gap-.58))
      v.z=wrap(v.z+extent+v.dir*move,2*extent)-extent
      this.align(v)
      if(Math.abs(bike.z-v.z)<11 && Math.abs(bike.x-v.x)<8) this.close.push(v)
    }
  }
}

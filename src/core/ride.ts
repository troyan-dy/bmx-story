import { angle, clamp, damp, mix, smooth, TAU } from './math.ts'
import type { Pose } from './math.ts'
import { beachEdge, coast, contactHeight, elevation, ground, LEFT, LIMIT, rampHeight, slope, START, surface } from './map.ts'
import { Obstacles, pushOut } from './obstacles.ts'
import type { Obstacle } from './obstacles.ts'

export interface Controls {
  pedal: number; brake: number; turn: number
  sprint: boolean; hop: boolean; manual: boolean; trick: boolean
}
export const neutral = (): Controls => ({ pedal: 0, brake: 0, turn: 0, sprint: false, hop: false, manual: false, trick: false })
export const STEP = 1/120
export const TIRE = .337
export const WHEELBASE = 1.126
export const REAR = -.46
export const FRONT = .666
export const MAX_STAMINA = 8
export interface RideEvent { kind: 'land' | 'bump' | 'jump' | 'trick' | 'edge'; force: number; name?: string }

/** Bike dynamics at a fixed timestep. Yaw is clockwise from -Z. Values are SI. */
export class Ride {
  x = 0
  z = 0
  y = 0
  yaw = 0
  speed = 0
  braking = 0
  steer = 0
  lean = 0
  pitch = 0
  vertical = 0
  manual = 0
  hang = 0
  spin = 0
  pedaling = 0
  sprint = 0
  phase = .2
  wheel = 0
  compression = 0
  stamina = MAX_STAMINA
  odometer = 0
  points = 0
  clock = 0
  lastJump = -1
  lastBump = -1
  lastEdge = -10
  lastManual = 0
  jumpStart = 0
  inAir = false
  exhausted = false
  guide = true
  events: RideEvent[] = []
  private miss = 0
  private pendingHop = false
  private pendingTrick = false
  private jumpQueued = 0
  private trickReady = false
  private manualDistance = 0
  private impact = 0

  constructor(pose = START as Pose) { this.teleport(pose) }
  get u() { return this.x - coast(this.z) }
  get altitude() { return Math.max(0, this.y - ground(this.x,this.z)) }
  get terrain() { return surface(this.u,this.z) }
  get kmh() { return Math.abs(this.speed) * 3.6 }

  /** Fit both wheel contacts. When the front wheel leaves a lip before the
   * rear wheel, keep following the takeoff tangent until the bike is airborne. */
  supportedPitch() {
    const sx=Math.sin(this.yaw),sz=-Math.cos(this.yaw)
    const height=ground(this.x,this.z)
    let a=ground(this.x+sx*REAR,this.z+sz*REAR)
    let b=ground(this.x+sx*FRONT,this.z+sz*FRONT)
    if(b<height-.45 && height-a>0)b=height+(height-a)*FRONT/-REAR
    if(a<height-.45 && height-b>0)a=height+(height-b)*-REAR/FRONT
    if(b>height+.48 && a<=height)b=height
    if(a>height+.32 && b<=height)a=height
    return Math.atan2(b-a,WHEELBASE)
  }

  teleport(pose: Pose) {
    this.x = pose.x
    this.z = pose.z
    this.yaw = pose.yaw
    this.y = ground(this.x,this.z)
    this.speed = this.vertical = this.steer = this.lean = this.manual = this.hang = this.braking = 0
    this.pitch=this.supportedPitch()
    this.compression = this.spin = this.sprint = this.pedaling = this.miss = this.jumpQueued = this.manualDistance = 0
    this.exhausted = this.inAir = this.pendingHop = this.pendingTrick = this.trickReady = false
    this.stamina = MAX_STAMINA
    this.lastJump = this.lastBump = -1
    this.events.length = 0
  }

  private takeoff(v: number) {
    this.inAir = true
    this.vertical = v
    this.lastJump = this.clock
    this.jumpStart = this.odometer
    this.hang = 0
    this.trickReady = true
    this.events.push({kind:'jump', force:v})
  }

  private touchDown() {
    this.inAir = false
    const force = Math.max(0, -this.vertical)
    this.compression = Math.min(1,force*.16)
    this.events.push({kind:'land',force})
    const meters = this.odometer - this.jumpStart
    if (meters > 1.4 && this.hang > .24) {
      const spun = !this.trickReady && this.spin >= .92
      const points = Math.round(meters*9 + (spun ? 230 : 0))
      this.points += points
      this.events.push({kind:'trick',force:points,name: spun ? 'Barspin' : this.hang > .9 ? 'Big air' : 'Bunny hop'})
    }
    this.spin = this.vertical = 0
    this.trickReady = false
  }

  private collide(o: Obstacle, dx: number, dz: number, h: number, dynamic: boolean) {
    if (o.height < h) return
    const ox = this.x, oz = this.z
    const front = pushOut(o, this, .275, dx*.48, dz*.48)
    const rear = pushOut(o, this, .265, -dx*.37, -dz*.37)
    const mid = pushOut(o, this,.31)
    if (!front && !rear && !mid) return
    const a = this.x-ox, b = this.z-oz
    const d = Math.hypot(a,b)
    if (d < 1e-8) return
    const dot = (dx*a + dz*b)/d * Math.sign(this.speed)
    if (dot >= 0) return
    const v = -this.speed*dot
    this.impact = Math.max(this.impact,Math.abs(v))
    this.speed *= 1 - dot*dot*(dynamic ? 1.04 : .97)
    if (Math.abs(dot) > .84 && Math.abs(v) > 2.4) this.speed = -.65*Math.sign(v)
    // Glancing collisions remove the normal component while keeping the tangent.
    if (Math.abs(dot) > .02 && Math.abs(dot) < .96) {
      this.yaw += Math.sign(a*(-dz)+b*dx)*Math.min(.075,Math.abs(dot)*.25)
    }
  }

  step(dt: number, input: Controls, world: Obstacles, moving: readonly Obstacle[] = []) {
    this.clock += dt
    const u = this.u
    const sand = this.terrain === 'sand'
    const rough = this.terrain === 'grass'
    const speed = Math.abs(this.speed)
    const brake = input.brake > .1
    this.braking=damp(this.braking,brake&&this.speed>0 ? input.brake:0,12,dt)
    this.compression = damp(this.compression,0,9,dt)
    this.jumpQueued = input.hop && !this.pendingHop ? .125 : this.jumpQueued - dt
    this.pendingHop = input.hop
    if (this.jumpQueued > 0 && !this.inAir && this.clock-this.lastJump > .76) {
      this.takeoff(3.55 + clamp(this.vertical,0,3.8))
      this.jumpQueued = 0
    }
    if ((input.trick || input.hop && input.manual) && this.trickReady && this.inAir && !this.pendingTrick) {
      this.trickReady = false
      this.spin = .001
    }
    this.pendingTrick = input.trick
    if (this.spin > 0) this.spin = Math.min(1,this.spin+dt/.43)

    const wheelie = input.manual && !this.inAir && this.speed > 2.1 && !brake
    this.manual = damp(this.manual,wheelie ? 1 : 0, wheelie ? 5 : 8,dt)
    if (this.manual > .72 && wheelie) {
      this.manualDistance += speed*dt
      this.lastManual = this.clock
    } else if (this.manualDistance > 0) {
      if (this.manualDistance > 3.5) {
        const points = Math.floor(this.manualDistance * 4)
        this.points += points
        this.events.push({kind:'trick',force:points,name:'Wheelie'})
      }
      this.manualDistance = 0
    }
    const turn = clamp(input.turn,-1,1)
    if (Math.abs(turn) > .035) this.miss = .56
    else this.miss = Math.max(0,this.miss-dt)
    const limit = Math.min(1.86, 11/(speed+.75)) * (sand ? .85 : 1)
    let target = turn
    if (this.guide && !this.miss && speed > 1.25 && !this.inAir && Math.abs(u) < 2.28 && this.speed > 0) {
      const dir = Math.cos(this.yaw) < 0 ? 1 : -1
      const diff = angle(-Math.atan(slope(this.z + dir*speed*.42)) + (dir === 1 ? Math.PI : 0) - this.yaw)
      if (Math.abs(diff) < .28) {
        const safe = clamp(u,-1.23,1.23)
        target = clamp((diff + (u-safe)*dir*.18)*4.4/limit,-.35,.35)
      }
    }
    this.steer = damp(this.steer,target,Math.abs(target)>.05 ? 8.6 : 12,dt)
    const rate = this.steer*limit*(this.speed < -.25 ? -1 : 1)
    this.yaw = angle(this.yaw + rate * dt * (this.inAir ? .35 : 1) * (1-this.manual*.43))
    const lean = Math.atan(rate * this.speed / 9.81)
    this.lean = damp(this.lean,clamp(lean,-.74,.74),6.6,dt)

    const dx = Math.sin(this.yaw), dz = -Math.cos(this.yaw)
    const z0 = this.z - dz*.46, z1 = this.z + dz*.666
    const low = elevation(this.x - dx*.46 - coast(z0),z0)
    const high = elevation(this.x + dx*.666 - coast(z1),z1)
    const grade = (high-low)/WHEELBASE
    const pedaling = input.pedal>.04 && !brake && !this.inAir
    if (this.exhausted && this.stamina > 2.65) this.exhausted = false
    const sprinting = pedaling && input.sprint && !this.exhausted
    this.stamina = clamp(this.stamina + (sprinting ? -dt : dt*.63),0,MAX_STAMINA)
    if (this.stamina <= .0001) this.exhausted = true
    this.sprint = damp(this.sprint, sprinting ? 1 : 0, 5, dt)
    this.pedaling = damp(this.pedaling, pedaling ? 1 : 0, 12, dt)
    if (!this.inAir) {
      const climbGear=3.33*smooth(.175,.49,grade)*(1-smooth(1.45,5.9,speed))
      const pedalForce = pedaling ? input.pedal*(4.15 + this.sprint*2.7 + climbGear)/(1+speed*.092) : 0
      const friction = (sand ? .79 : rough ? .53 : .22)
      const drag = speed*speed*(sand ? .041 : .013) + speed*(rough ? .065 : .013) + Math.abs(this.lean)*.27 + this.manual*.52
      const decel = friction + drag
      const forward = pedalForce - grade*9.81
      if (brake) {
        if (this.speed>.08) this.speed = Math.max(0, this.speed-dt*(7.95*input.brake+decel))
        else this.speed = damp(this.speed, -1.78*input.brake, 3.6, dt)
      } else {
        this.speed += dt*forward
        this.speed = Math.sign(this.speed)*Math.max(0, Math.abs(this.speed)-decel*dt)
        if (!pedaling && Math.abs(this.speed)<.13) this.speed = 0
      }
      this.speed = clamp(this.speed,-3.5,23.5)
    }
    const prev = this.y,fromX=this.x,fromZ=this.z
    const fromRamp=rampHeight(u,fromZ)
    const move = this.speed*dt / Math.sqrt(1+grade*grade)
    this.x += dx*move
    this.z += dz*move
    const uncapped = this.u
    if (Math.abs(this.z)>LIMIT || uncapped<LEFT || uncapped>beachEdge(this.z)+.55) {
      this.z = clamp(this.z,-LIMIT,LIMIT)
      this.x = coast(this.z)+clamp(uncapped,LEFT,beachEdge(this.z)+.55)
      this.speed *= -.18
      if (this.clock - this.lastEdge > 3) {
        this.events.push({kind:'edge',force:0})
        this.lastEdge = this.clock
      }
    }

    this.impact = 0
    const h = Math.max(0,this.y-elevation(this.u,this.z))
    const nearby = world.nearby(this.x,this.z)
    if (nearby) for (const o of nearby) this.collide(o,dx,dz,h,false)
    for (const o of moving) {
      if (Math.abs(this.x-o.x)<7 && Math.abs(this.z-o.z)<7) this.collide(o,dx,dz,h,true)
    }
    if(rampHeight(this.u,this.z) > .21 && ground(this.x,this.z)-prev>.18 && fromRamp<.01) {
      this.impact=Math.max(Math.abs(this.speed),this.impact)
      this.x=fromX
      this.z=fromZ
      this.speed=-.21*this.speed
    }
    if (this.impact > 1.2 && this.clock-this.lastBump > .52) {
      this.lastBump = this.clock
      this.events.push({kind:'bump',force:this.impact})
    }
    const newU = this.u, ramp = rampHeight(newU,this.z)
    const base = contactHeight(newU,this.z)
    const height = base + ramp
    if (!this.inAir && fromRamp>.12 && ramp===0 && prev-height>.1) this.takeoff(Math.max(0,this.vertical))
    if (this.inAir) {
      this.hang += dt
      this.vertical -= 9.81*dt
      this.y += this.vertical*dt
      if (this.y <= height) {
        this.touchDown()
        this.y = height
      }
    } else {
      this.y = height
      this.vertical = clamp((this.y-prev)/dt,-5,7.3)
    }
    const targetPitch = this.inAir ? clamp(this.vertical*.054,-.26,.34) : this.supportedPitch()
    this.pitch = damp(this.pitch,targetPitch,this.inAir?9:ramp>.02?72:22,dt)
    this.odometer += Math.abs(this.speed)*dt
    this.phase = (this.phase + this.pedaling * dt * mix(2.5, 9.65+this.sprint*2.7,smooth(0,12,speed)))%TAU
    this.wheel = (this.wheel + this.speed*dt/TIRE)%TAU
  }
}

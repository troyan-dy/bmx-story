import { clamp, smooth } from './math.ts'
import type { Pose } from './math.ts'

// Metres, Y up. The coastal grid uses u = x - coast(z). Negative u goes inland.
// Geometry, the minimap, collision and ride physics all use this same surface.
export const BLOCK = 128
export const EDGE = 768
export const LIMIT = 814
export const AVENUES = [-16.3, -107, -207, -305, -400] as const
export const CROSS = Array.from({length: 13}, (_, i) => (i - 6) * BLOCK)
export const SEA = -2.35
export const SHORE = 54
export const SAND = 12.4
export const CITY = -423
export const LEFT = -818
export const coast = (z: number) => .00012*z*z + 7.6*Math.sin(.009*z) + 2.4*Math.sin(.018*z) + 8*Math.sin(.003*z)
export const slope = (z: number) => .00024*z + .0684*Math.cos(.009*z) + .0432*Math.cos(.018*z) + .024*Math.cos(.003*z)
export const toWorld = (u: number, z: number) => ({x: coast(z) + u, z})
export function spawn(u: number, z: number, yaw = -Math.atan(slope(z))): Pose {
  return {...toWorld(u,z), yaw}
}
export const START = spawn(1.05, 96)

// The forest road is measured across the local tangent so its true width stays
// consistent through hairpins. Connectors lead back into the regular street grid.
export const BRANCHES = [-768,-640,-384,0,384,640,768]
export const ridge=(z:number)=>-669+49*Math.sin(z*.012)+26*Math.sin(z*.027+.65)+9*Math.sin(z*.04+.2)
export const bend=(z:number)=>slope(z)+.588*Math.cos(z*.012)+.702*Math.cos(z*.027+.65)+.36*Math.cos(z*.04+.2)
export const fromRidge=(u:number,z:number)=>(u-ridge(z))/Math.hypot(1,bend(z))
export const branchDist=(z:number)=>Math.min(Math.abs(z),Math.abs(Math.abs(z)-384),Math.abs(Math.abs(z)-640),Math.abs(Math.abs(z)-768))
export const ridgeSpawn=(z:number)=>spawn(ridge(z),z,-Math.atan(bend(z)))

export const crossDistance = (z: number) => Math.abs(z - Math.round(z/BLOCK) * BLOCK)
export const beachEdge = (z: number) => SHORE + Math.sin(.016*z)*4 + Math.sin(.057*z)*1.5

export function elevation(u: number, z: number) {
  if (u > SAND) {
    const d = (u - SAND) / (beachEdge(z)-SAND)
    return -.08 - 2.27*d + Math.sin(Math.PI * clamp(d)) *
      (.12*Math.sin(.61*u + .096*z) + .06*Math.cos(.3*z-.15*u))
  }
  if (u > -35) return 0
  const foothill = smooth(52, 209, -u)
  const hill = smooth(146, 412, -u)
  const city = foothill * (2.65 + 1.12 * Math.sin(z*.015)) +
    hill * (36 + 7.1 * Math.cos((z+125)*.008) + 3.4*Math.sin(z*.017))
  if(u>=CITY)return city
  const road=ridge(z)
  // Use a continuous eastern slope independent of the switchbacks. This avoids
  // a sideways bank where an access road meets a tight bend on the ridge.
  const forest=smooth(CITY,-577,u)
  const away=smooth(14,79,Math.abs(road-u))
  const altitude=50+59*smooth(731,0,Math.abs(z))+4.1*Math.sin(z*.011)
  const rocks=smooth(road-17,road-176,u)*(34+9*Math.sin(z*.025))
  const ridgeNoise = (Math.sin(z*.075+u*.068)+Math.cos(z*.029-u*.086))*.84
  const natural=city+(altitude-city)*forest+rocks+ridgeNoise*away*smooth(CITY,CITY-33,u)*smooth(5,15,branchDist(z))
  const terrace=smooth(-617,-592,u)*smooth(-523,-548,u)*smooth(-39,-28,z)*smooth(-1,-6,z)
  return natural+(109-1.024-natural)*terrace
}

export type Surface = 'sand' | 'road' | 'cycle' | 'mosaic' | 'grass' | 'stone'
export function surface(u: number, z: number): Surface {
  if(u<CITY)return (Math.abs(fromRidge(u,z))<5.4 || (u>ridge(z) && branchDist(z)<5))?'road':'grass'
  if (u > SAND) return 'sand'
  if (Math.abs(u) < 2.32) return 'cycle'
  if (u > 2.32) return 'mosaic'
  if (u > -5.3) return 'stone'
  if (u > -27.3) return 'road'
  if (crossDistance(z) <= 5 || AVENUES.some(k => Math.abs(u-k) <= 5))
    return u < -225 ? 'stone' : 'road'
  if (isPark(u,z)) return u>-100 ? 'cycle' : 'grass'
  return 'stone'
}

export function isPark(u: number, z: number) {
  return (u < -217 && u > -295 && z > -117 && z < -11)
    || (u < -315 && u > -390 && z > 395 && z < 501)
    || (u < -38 && u > -97 && z > -501 && z < -395)
}

export function district(u: number, z: number, pt = false) {
  if(u<CITY)return pt?'Serra da Tijuca':'Тижука'
  if(isPark(u,z)&&u>-100)return pt?'Parque da Orla':'Байк-парк'
  if (u < -310) return pt ? 'Alto de Santa Teresa' : 'Санта-Тереза'
  if (u < -192) return pt ? 'Lapa' : 'Лапа'
  if (z < -385) return pt ? 'Leme' : 'Леме'
  if (z > 487) return pt ? 'Arpoador' : 'Арпоадор'
  if (u < -32) return pt ? 'Copacabana' : 'Копакабана'
  return pt ? 'Avenida Atlântica' : 'Авенида Атлантика'
}

export interface Ramp { u: number; z: number; length: number; width: number; h: number; dir: 1 | -1 }
export const RAMPS: Ramp[] = [
  {u: 6.5, z: 31, length: 5.3, width: 3.1, h: 1.25, dir: -1},
  {u: 6.5, z: -195, length: 6, width: 3.5, h: 1.55, dir: -1},
  {u: 6.5, z: -455, length: 6, width: 3.1, h: 1.7, dir: -1},
  {u: 6.5, z: 330, length: 5, width: 3.1, h: 1.25, dir: 1},
  {u: 6.5, z: 575, length: 5.6, width: 3.2, h: 1.5, dir: 1},
  {u: -55, z: -432, length: 5.5, width: 4.1, h: 1.4, dir: -1},
  {u: -55, z: -472, length: 5.8, width: 4.1, h: 1.7, dir: -1},
  {u: -79, z: -462, length: 6, width: 4.4, h: 1.9, dir: 1},
  {u: -79, z: -423, length: 5.4, width: 4.4, h: 1.35, dir: 1},
  {u: -67, z: -464, length: 7.5, width: 5.3, h: 2.4, dir: 1},
  {u: -67, z: -429, length: 7.5, width: 5.3, h: 2.4, dir: -1},
  {u: -90, z: -454, length: 6.5, width: 3.9, h: 1.9, dir: -1},
  {u: -44, z: -444, length: 5.8, width: 3.75, h: 1.6, dir: 1},
]
export function rampHeight(u: number, z: number) {
  for (const ramp of RAMPS) {
    if (Math.abs(u-ramp.u) > ramp.width*.5) continue
    const t = .5 + (z-ramp.z)*ramp.dir/ramp.length
    if (t >= 0 && t <= 1) return ramp.h * t * (.45 + .55*t)
  }
  return 0
}
/** Surface of the playable road including gutter height and median.
 * A few centimetres of interpolation models the tyre rolling over the curb. */
export function contactHeight(u:number,z:number) {
  const y=elevation(u,z)
  if(u>2.32||u<CITY)return y
  const cross=crossDistance(z)
  if(u>=-27.41){
    const height=y-.047*smooth(-5.21,-5.43,u)
    const median=(1-smooth(.53,.87,Math.abs(u+16.3)))*smooth(5.87,6.19,cross)
    return height+median*.137
  }
  if(cross<5.12)return y-.025*(1-smooth(4.91,5.12,cross))
  for(let i=1;i<AVENUES.length;i++) {
    const d=Math.abs(u-AVENUES[i])
    if(d<5.18)return y-.033*(1-smooth(4.85,5.18,d))
  }
  return y+(isPark(u,z)?.033:0)
}
export function ground(x: number, z: number) {
  const u = x - coast(z)
  return contactHeight(u,z) + rampHeight(u,z)
}

export const LOOKOUTS = [
  { ...spawn(8, 177), name: 'Посто 5', pt: 'Posto 5', yaw: .9 },
  { ...spawn(27, -590), name: 'Сахарная Голова', pt: 'Pão de Açúcar', yaw: .43 },
  { ...spawn(-45, -450), name: 'Байк-парк', pt: 'Parque da Orla', yaw: -1.35 },
  { ...spawn(-261, -63), name: 'Сады Лапы', pt: 'Jardins da Lapa', yaw: -1.6 },
  { ...spawn(-357, 446), name: 'Мирадор', pt: 'Mirante', yaw: 2.04 },
  { ...spawn(21, 747), name: 'Дойс-Ирманс', pt: 'Dois Irmãos', yaw: 3.05 },
  { ...spawn(-553,-17), name: 'Панорама Рио', pt: 'Vista da Tijuca', yaw: 1.12 },
]

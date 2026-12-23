import { clamp } from './math.ts'
import type { Point } from './math.ts'

/** Rotated rectangles and discs in a coarse spatial index. Heights are relative
 * to the ground so the rider can bunny-hop low street furniture. */
export interface Obstacle extends Point {
  w: number; d: number; s: number; c: number; radius: number; height: number
}
const CELL = 14
const key = (i: number, j: number) => (i+128)*512 + j

export class Obstacles {
  readonly cells = new Map<number,Obstacle[]>()
  readonly footprints: Obstacle[] = []

  box(x: number,z: number,width: number,depth: number,yaw = 0,height = 20,building = false) {
    const shape = { x, z, w: width/2, d: depth/2, c: Math.cos(yaw), s: Math.sin(yaw), radius: 0, height }
    this.add(shape, Math.hypot(shape.w, shape.d))
    if (building) this.footprints.push(shape)
  }
  disc(x: number,z: number,r: number,height = 10) {
    this.add({x,z,w:0,d:0,c:1,s:0,radius:r,height},r)
  }
  private add(item: Obstacle, size: number) {
    const r = size + 1.2
    for (let i=Math.floor((item.x-r)/CELL);i<=Math.floor((item.x+r)/CELL);i++) {
      for (let j=Math.floor((item.z-r)/CELL);j<=Math.floor((item.z+r)/CELL);j++) {
        const id = key(i,j)
        if (!this.cells.has(id)) this.cells.set(id,[])
        this.cells.get(id)!.push(item)
      }
    }
  }
  nearby(x: number,z: number) {
    return this.cells.get(key(Math.floor(x/CELL), Math.floor(z/CELL)))
  }
  contains(x: number,z: number,y: number,r = .2) {
    const cells = this.nearby(x,z)
    return !!cells?.some(o=>o.height > y && inside(o,x,z,r))
  }
}

function inside(o: Obstacle,x: number,z: number,r: number) {
  const a = x-o.x, b = z-o.z
  if (o.radius) return a*a + b*b < (o.radius+r)**2
  return Math.abs(a*o.c - b*o.s) < o.w+r && Math.abs(a*o.s + b*o.c) < o.d+r
}

export function pushOut(o: Obstacle, pos: Point, r: number, dx = 0, dz = 0) {
  const a = pos.x+dx-o.x, b = pos.z+dz-o.z
  let nx: number, nz: number
  if (o.radius) {
    const d2 = a*a + b*b
    if (d2 >= (o.radius+r)**2) return false
    const k = (o.radius+r)/Math.sqrt(d2 || 1) - 1
    nx = d2 === 0 ? o.radius+r : a*k
    nz = b*k
  } else {
    const x = a*o.c-b*o.s, z = a*o.s+b*o.c
    if (Math.abs(x) >= o.w+r || Math.abs(z) >= o.d+r) return false
    const px = x-clamp(x,-o.w,o.w), pz = z-clamp(z,-o.d,o.d)
    const len = Math.hypot(px,pz)
    if (len >= r) return false
    let ux = 0, uz = 0
    if (len > 1e-6) {
      ux = px*(r/len-1)
      uz = pz*(r/len-1)
    } else if (o.w-Math.abs(x) < o.d-Math.abs(z)) {
      ux = (x>=0 ? o.w+r : -o.w-r) - x
    } else uz = (z>=0 ? o.d+r : -o.d-r) - z
    nx = ux*o.c + uz*o.s
    nz = -ux*o.s + uz*o.c
  }
  pos.x += nx
  pos.z += nz
  return true
}

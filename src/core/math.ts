export const TAU = Math.PI * 2
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt))
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const wrap = (a: number, m: number) => ((a % m) + m) % m

/** Deterministic scenery. Keep simulation and visual streams independent. */
export function random(seed: number) {
  return (lo = 0, hi = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return lo + seed * 2.3283064365386963e-10 * (hi - lo)
  }
}
export type Random = ReturnType<typeof random>
export const pick = <T>(rng: Random, list: readonly T[]): T => list[Math.floor(rng(0, list.length))]

export interface Point { x: number; z: number }
export interface Pose extends Point { yaw: number }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const heading = (from: Point, to: Point) => Math.atan2(to.x - from.x, from.z - to.z)

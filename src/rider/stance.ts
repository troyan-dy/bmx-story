import type { Vector3 } from 'three'
export function stance(speed:number,stand:number,air:number,manual:number) {
  return .667 + speed*.139 + stand*.107 + air*.177 + manual*.19
}
export function armatureAngles(shoulder:Vector3,wrist:Vector3,side:number,out:Vector3) {
  const bend=shoulder.y-wrist.y
  out.set(side*(.35+bend*.28),-1,-.38)
}

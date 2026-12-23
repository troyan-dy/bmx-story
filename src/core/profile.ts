import type { Course } from './routes.ts'
import { LOOKOUTS } from './map.ts'
import { clamp } from './math.ts'
export const SAVE_ID='orla:profile:1'
export interface Profile {
  best:Record<string,number>; seen:boolean[]; km:number; highScore:number
  time:number; kit:number; camera:number; audio:boolean; music:boolean; volume:number; guide:boolean
  quality:number; helpSeen:boolean; showHud:boolean; track:number; wet:boolean; ghost:boolean
}
function number(v:unknown,base=0,min=0,max=1e9) {
  return typeof v==='number' && Number.isFinite(v) ? clamp(v,min,max):base
}
export function profile(raw:Partial<Profile>={}):Profile {
  const option=(v:unknown,defaultValue=true)=>typeof v==='boolean' ? v:defaultValue
  const best:Record<string,number>={}
  for (const id of ['orla','queda','volta','voo','serra']){
    if(typeof raw.best?.[id]==='number' && raw.best[id]>=0 && Number.isFinite(raw.best[id]))best[id]=raw.best[id]
  }
  return {
    best, seen:LOOKOUTS.map((_,i)=>raw.seen?.[i]===true),km:number(raw.km),highScore:number(raw.highScore),
    time:Math.round(number(raw.time,0,0,3)),kit:Math.round(number(raw.kit,0,0,3)),camera:Math.round(number(raw.camera,0,0,2)),
    audio:option(raw.audio),music:option(raw.music),volume:number(raw.volume,.52,0,1),guide:option(raw.guide),ghost:option(raw.ghost),
    quality:Math.round(number(raw.quality,-1,-1,3)),helpSeen:option(raw.helpSeen,false),showHud:option(raw.showHud),
    track:Math.round(number(raw.track,0,0,1)),wet:option(raw.wet,typeof window!=='undefined' && !matchMedia('(pointer:coarse)').matches),
  }
}

export function readProfile(){
  try{return profile(JSON.parse(localStorage.getItem(SAVE_ID)??'{}')??{})}
  catch{return profile()}
}
export function saveProfile(p:Profile) {
  try{localStorage.setItem(SAVE_ID,JSON.stringify(p));return true}
  catch{return false}
}
export function record(p:Profile,course:Course,value:number) {
  const prev=p.best[course.id]
  if (prev!==undefined && (course.freestyle ? prev>=value : prev<=value)) return false
  p.best[course.id]=value
  return true
}

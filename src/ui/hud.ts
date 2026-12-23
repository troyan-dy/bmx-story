import { angle, clamp, distance, heading } from '../core/math.ts'
import { district } from '../core/map.ts'
import type { Ride } from '../core/ride.ts'
import { duration, FREESTYLE_SECONDS, metric } from '../core/routes.ts'
import type { Challenge } from '../core/routes.ts'
import type { Profile } from '../core/profile.ts'
import { get } from './layout.ts'
import { icon } from './icons.ts'
import type { Icon } from './icons.ts'
import type { mapView } from './map.ts'
import { tip, TIMES } from './panels.ts'
import { LIGHTS } from '../gfx/sky.ts'
import type { Director } from '../game/camera.ts'

export function hud(p:Profile,challenge:Challenge,map:ReturnType<typeof mapView>) {
  const toast=get('toast'), badge=get('trick'), mini=get('mini')
  const countdown=get('countdown'),hint=get('hint')
  const speed=get('speed'),power=get('power'),score=get('score'),street=get('street'),region=get('region')
  const race=get('event'),gps=get('gps')
  const turn=get('turn'),range=get('gps-range')
  const eventClock=get('event-clock'),progress=get('event-progress'),line=get('event-line')
  let tid=0,combo=0,ready=0,first=false,prevMap=-2
  function notify(text:string,pic:Icon='check') {
    window.clearTimeout(tid)
    toast.innerHTML=icon(pic)
    toast.append(document.createTextNode(text))
    toast.classList.add('visible')
    tid=window.setTimeout(()=>toast.classList.remove('visible'),2270)
  }
  function trick(text:string,points:number) {
    window.clearTimeout(combo)
    badge.textContent=text+' '
    const strong=document.createElement('b')
    strong.textContent='+'+points
    badge.append(strong)
    badge.classList.add('visible')
    combo=window.setTimeout(()=>badge.classList.remove('visible'),1650)
  }
  function updateTools() {
    const clock=LIGHTS[p.time]
    get('home-time').innerHTML=icon(p.time===1?'sun':p.time===3?'moon':'sunset')+TIMES[p.time]+' · '+clock.time
    const mute=document.querySelector<HTMLButtonElement>('#home [data-op="audio"]')!
    mute.innerHTML=icon(p.audio?'sound':'mute')
    mute.title=p.audio?'Выключить звук · V':'Включить звук · V'
    mute.setAttribute('aria-label',mute.title)
    mute.setAttribute('aria-pressed',String(p.audio))
  }
  function start(t:number,pad:boolean,touch:boolean,show=true){
    hint.innerHTML=tip(pad,touch)
    prevMap=-2
    hint.hidden=!show
    ready=t
    first=true
    const course=challenge.course
    race.hidden=!course
    gps.hidden=!challenge.next
    if(course) {
      get('event-type').textContent=course.theme
      get('event-name').textContent=course.name
    }
  }
  function update(b:Ride,down:number) {
    const c=challenge.course
    const showCountdown=down>-.62 && !!c
    countdown.hidden=!showCountdown
    if(showCountdown)countdown.textContent=down>0 ? ''+Math.ceil(down):'СТАРТ'
    if(!p.showHud && down<=0) return
    const elapsed=b.clock-ready
    if(!hint.hidden) {
      if(elapsed>9 || (elapsed>4.5 && b.speed>5) || c) {
        hint.hidden=true
        p.helpSeen=true
      }
    }
    const kmh=String(Math.round(b.kmh))
    if(speed.textContent!==kmh)speed.textContent=kmh
    power.style.transform='scaleX('+clamp(b.stamina/8)+')'
    power.parentElement!.parentElement!.classList.toggle('low',b.exhausted)
    const name=district(b.u,b.z,true)
    if(first || name!==street.textContent) {
      street.textContent=name
      region.textContent='Rio de Janeiro'
      first=false
    }
    const text=b.points>0?b.points.toLocaleString('ru-RU')+' очк.':''
    if(score.textContent!==text)score.textContent=text
    if(!mini.hidden && (prevMap<0 || b.clock-prevMap>.037)){
      prevMap=b.clock
      map.hud(b,Math.abs(b.speed),p.seen,c,challenge.gateIndex)
    }
    if(!c)return
    if(c.freestyle) {
      eventClock.textContent=duration(Math.max(0,FREESTYLE_SECONDS-challenge.elapsed),false)
      progress.textContent=(b.points-challenge.initialPoints)+' очк.'
      line.style.transform='scaleX('+clamp(1-challenge.elapsed/FREESTYLE_SECONDS)+')'
    }else{
      eventClock.textContent=duration(challenge.elapsed)
      progress.textContent=challenge.gateIndex+' / '+c.gates.length
      line.style.transform='scaleX('+clamp(1-challenge.remaining/c.length)+')'
      const next=challenge.next
      if(next){
        turn.style.transform='rotate('+angle(heading(b,next)-b.yaw)+'rad)'
        range.textContent=metric(distance(next,b))
      }
    }
  }
  function plain(){
    toast.classList.remove('visible')
    badge.classList.remove('visible')
  }
  return {notify,trick,updateTools,start,update,plain}
}

export function sliders(director:Director) {
  const rows=[
    ['zoom','Угол обзора',25,83,1],
    ['aperture','Размытие',0,15,.1],
    ['roll','Наклон',-.43,.43,.01],
    ['exposure','Экспозиция',.43,1.8,.01],
    ['warmth','Теплота',-1,1,.02],
  ] as const
  get('sliders').innerHTML=rows.map(([key,label,min,max,step])=>
    `<label>${label}<input type="range" id="pic-${key}" min="${min}" max="${max}" step="${step}" value="${director.photo[key]}"></label>`
  ).join('')
  for(const [key] of rows){
    const range=get<HTMLInputElement>('pic-'+key)
    range.oninput=()=>{director.photo[key]=range.valueAsNumber}
  }
}

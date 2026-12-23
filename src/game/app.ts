import { clamp, distance, wrap } from '../core/math.ts'
import type { Pose } from '../core/math.ts'
import { bend, CITY, coast, LOOKOUTS, ridge, slope, spawn } from '../core/map.ts'
import { Ride, STEP, TIRE } from '../core/ride.ts'
import { bestSpot, Challenge, COURSES, SPOTS } from '../core/routes.ts'
import { record, saveProfile } from '../core/profile.ts'
import type { Profile } from '../core/profile.ts'
import { KITS } from '../rider/kit.ts'
import { help, get } from '../ui/layout.ts'
import { finish, mapPanel, pause, races, settings, TIMES } from '../ui/panels.ts'
import { hud, sliders } from '../ui/hud.ts'
import { mapView } from '../ui/map.ts'
import { CAMERAS, photoSettings } from './camera.ts'
import type { View } from './camera.ts'
import { gameAudio, SONGS } from './audio.ts'
import { inputs } from './input.ts'
import type { World } from './render.ts'

type Page='home'|'drive'|'photo'|'finish'
type Menu='pause'|'races'|'map'|'settings'|'help'|'finish'
const nextFrame = () => new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
export function start(canvas:HTMLCanvasElement,world:World,prefs:Profile) {
  const bike=new Ride(),demo=new Ride()
  const challenge=new Challenge()
  const dialog=get<HTMLDialogElement>('dialog')
  const map=mapView(world.obstacles)
  const ui=hud(prefs,challenge,map)
  const audio=gameAudio(prefs,()=>{
    ui.notify(SONGS[prefs.track]+' · Kevin MacLeod','music')
    saveProfile(prefs)
  })
  const director=world.director
  let page:Page='home',menu:Menu|undefined
  const trail:Menu[]=[]
  let touch=matchMedia('(pointer:coarse)').matches
  let pad=false
  let selected=0,spot=0,clock=0,demoTime=0,down=-2,last=performance.now(),accumulator=0
  let startTime=prefs.time
  let nextSave=0,active=false
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const input=inputs(canvas,director,{
    mode:()=>menu?'menu':page==='finish'?'menu':page,
    action, audio:audio.unlock,gamepad:yes=>{pad=yes;sync()},
  })

  function persist(){
    saveProfile(prefs)
    nextSave=clock+12
  }
  function sync(){
    const mobile=touch&&!pad
    document.documentElement.classList.toggle('touch',mobile)
    get('touch').hidden=!mobile || page!=='drive'||!!menu
    get('home').hidden=page!=='home'
    get('photo').hidden=page!=='photo'
    get('hud').hidden=page!=='drive'||!!menu
    get('hud').classList.toggle('clean',!prefs.showHud)
    get('overlay').dataset.state=menu??page
    get('overlay').dataset.camera=String(prefs.camera)
    bike.guide=prefs.guide
    ui.updateTools()
    world.apply()
    audio.pause(!!menu||page==='photo'||page==='home')
  }
  function go(to:Page) {
    menu=undefined
    trail.length=0
    if(dialog.open)dialog.close()
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    page=to
    accumulator=0
    director.reset()
    input.clear()
    ui.plain()
    last=performance.now()
    sync()
  }
  function redrawMap(){
    if(menu==='map')map.full(get<HTMLCanvasElement>('city-map'),page==='home'?demo:bike,prefs.seen,challenge.active?challenge.course:null,challenge.gateIndex,spot)
    if(menu==='races')map.preview(get<HTMLCanvasElement>('route-map'),COURSES[selected])
  }
  function open(which:Menu,replace=false,focus=''){
    if(menu!==which && menu && !replace)trail.push(menu)
    menu=which
    input.clear()
    ui.plain()
    if(!replace && which==='map'){
      const player=page==='home'?demo:bike
      const distances=SPOTS.map(s=>distance(player,s.pose))
      spot=distances.indexOf(Math.min(...distances))
    }
    const content = {
      settings:()=>settings(challenge.course?{...prefs,time:startTime}:prefs,world.suggested,world.maxQuality),
      pause:()=>pause(challenge,prefs),
      help:()=>help(pad,touch&&!pad),map:()=>mapPanel(prefs,spot,challenge.active),
      races:()=>races(prefs,selected),finish:()=>finish(challenge),
    }
    const scroll=dialog.scrollTop
    dialog.className=which
    dialog.innerHTML=content[which]()
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=replace?scroll:0
    const id=focus || ({pause:'resume',finish:'retry',races:'begin',map:'travel'} as Record<string,string>)[which] || 'escape'
    const button=dialog.querySelector<HTMLButtonElement>('[data-op="'+id+'"]')
    button?.focus({preventScroll:true})
    if(which==='settings') {
      get<HTMLInputElement>('volume').oninput=e=>{
        prefs.volume=(e.currentTarget as HTMLInputElement).valueAsNumber
        audio.sync()
        persist()
      }
    }
    redrawMap()
    sync()
  }

  function ride(pose:Pose,inMotion=false) {
    world.trail.reset()
    bike.teleport(pose)
    if(inMotion)bike.speed=2.4
    down=challenge.active?3:-2
    go('drive')
    ui.start(bike.clock,pad,touch&&!pad,!challenge.active&&!prefs.helpSeen)
  }
  function begin(){
    const c=COURSES[selected]
    startTime=c.time
    ride(challenge.begin(c,bike.points))
    world.ghost.begin(c,prefs.best[c.id])
    world.ghost.sample(bike,0,0)
  }
  function free() {
    challenge.clear()
    down=-2
    go('drive')
    ui.start(bike.clock,pad,touch&&!pad,false)
  }
  function travel(){
    const dest=SPOTS[spot]
    challenge.clear()
    prefs.time=dest.time
    persist()
    ride(dest.pose)
    ui.notify(dest.name,'pin')
  }

  function recover(){
    let pose=challenge.active?challenge.respawn():undefined
    if(!pose) {
      const along=bike.u> -39 ? 1.08 : [-107,-207,-305,-400].reduce((best,u)=>Math.abs(bike.u-u)<Math.abs(bike.u-best)?u:best)
      const z=clamp(bike.z,-765,765)
      const direction=bike.z< -750 || (bike.z<750 && Math.cos(bike.yaw)<0) ? Math.PI:0
      pose=bike.u<CITY-46 ? spawn(ridge(z),z,direction-Math.atan(bend(z))) : spawn(along,z,direction-Math.atan(slope(z)))
    }
    bike.teleport(pose)
    director.reset()
    world.trail.reset()
    ui.notify('Снова на маршруте','refresh')
  }

  function photo(){
    if(page!=='drive')return
    go('photo')
    director.photo=photoSettings()
    get('photo').classList.remove('clean')
    sliders(director)
  }
  function render(dt:number){
    const view:View = page==='home'?'menu':page==='drive'?'ride':page
    const b=page==='home'?demo:bike
    const lighting=challenge.course ? startTime:prefs.time
    world.draw(b,dt,view,clock,challenge,lighting,prefs.showHud)
  }
  function capture(){
    if(page!=='photo')return
    render(0)
    canvas.toBlob(file=>{
      if(!file){
        ui.notify('Не удалось сохранить кадр','info')
        return
      }
      const url=URL.createObjectURL(file)
      const a=document.createElement('a')
      a.href=url
      a.download='ORLA-Rio-'+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),12000)
      const flash=get('flash')
      flash.classList.add('capture')
      setTimeout(()=>flash.classList.remove('capture'),460)
    },'image/png')
  }

  function preference(op:string) {
    const [key,direction]=op.split('-')
    const n=direction==='prev'?-1:1
    switch(key) {
      case 'tone': case 'lighting':case 'time':
        if(challenge.course)startTime=wrap(startTime+n,TIMES.length)
        else prefs.time=wrap(prefs.time+n,TIMES.length)
        if(menu!=='settings' && page!=='home')ui.notify(TIMES[challenge.course?startTime:prefs.time],'sun')
        break
      case 'view': case 'camera':
        if(page==='photo')return
        prefs.camera=wrap(prefs.camera+n,CAMERAS.length)
        if(!menu)ui.notify(CAMERAS[prefs.camera],'view')
        break
      case 'audio':prefs.audio=!prefs.audio;break
      case 'quality':prefs.quality=wrap(prefs.quality+1+n,world.maxQuality+2)-1;break
      case 'kit':prefs.kit=wrap(prefs.kit+n,KITS.length);break
      case 'assist':prefs.guide=!prefs.guide;break
      case 'ghost':
        prefs.ghost=!prefs.ghost
        if(!menu)ui.notify(prefs.ghost?'Соперник включён':'Соперник скрыт','timer')
        break
      case 'wet':
        prefs.wet=!prefs.wet
        if(!menu)ui.notify(prefs.wet?'После дождя':'Сухой асфальт','sun')
        break
      case 'music':prefs.music=!prefs.music;if(prefs.music)prefs.audio=true;break
      case 'hud':
        if(page==='photo'){get('photo').classList.toggle('clean');return}
        prefs.showHud=!prefs.showHud
        if(!menu)ui.notify(prefs.showHud?'Интерфейс включён':'Интерфейс скрыт · H','eye')
        break
      case 'track':case 'radio':
        prefs.music=true
        prefs.audio=true
        audio.next()
        break
      default:return
    }
    audio.unlock()
    audio.sync()
    persist()
    if(menu==='settings')open('settings',true,op)
    else sync()
    if(menu)render(0)
  }

  function back(){
    if(trail.length) {open(trail.pop()!,true);return}
    if(menu){
      if(menu==='finish'){free();return}
      if(page==='finish'){open('finish',true);return}
      go(page)
    }else if(page==='photo')go('drive')
    else if(page==='drive')open('pause')
  }
  function navigate(op:string) {
    const root=menu?dialog:get(page==='home'?'home':'photo')
    const buttons=Array.from(root.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).filter(b=>b.offsetWidth>0)
    if(!buttons.length)return
    const idx=buttons.indexOf(document.activeElement as HTMLButtonElement)
    const first=menu==='races'?'begin':page==='home'?'start':'resume'
    if(op==='accept'){
      const b=idx>=0?buttons[idx]:buttons.find(b=>b.dataset.op===first)??buttons[0]
      b.click()
    }else buttons[wrap(idx+(op==='prev'?-1:1),buttons.length)].focus()
  }

  function action(op:string) {
    if(menu==='finish' && op==='enter')op='retry'
    if(op==='enter')op=page==='home'?'start':page==='photo'?'capture':''
    if(['accept','prev','next'].includes(op)){navigate(op);return}
    if(op.startsWith('race-')) {
      selected=Number(op.slice(5))
      open('races',true,op)
      return
    }
    if(op.startsWith('spot-')){
      spot=Number(op.slice(5))
      open('map',true,op)
      return
    }
    switch(op) {
      case 'home':
        persist()
        challenge.clear()
        go('home')
        break
      case 'start':
        challenge.clear()
        ride(spawn(1.05,demo.z),true)
        break
      case 'pause':if(page==='drive')open('pause');break
      case 'resume':go('drive');break
      case 'escape':back();break
      case 'races':case 'help':case 'settings':case 'map':open(op);break
      case 'begin':begin();break
      case 'retry':if(challenge.course)begin();break
      case 'free':free();break
      case 'travel':travel();break
      case 'reset':if(page==='drive')recover();break
      case 'photo':if(page==='photo')back();else photo();break
      case 'photo-reset':director.photo=photoSettings();sliders(director);break
      case 'hide-photo':get('photo').classList.toggle('clean');break
      case 'capture':capture();break
      case 'bell':audio.bell();break
      case 'fullscreen':
        if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
        else if(document.fullscreenEnabled)void document.documentElement.requestFullscreen().catch(()=>ui.notify('Полный экран недоступен','info'))
        else ui.notify('Полный экран недоступен в этом браузере','info')
        break
      default: preference(op)
    }
  }

  document.addEventListener('click',e=>{
    if(!(e.target instanceof Element))return
    const trigger=e.target.closest<HTMLElement>('[data-op]')
    if(!trigger)return
    audio.unlock()
    action(trigger.dataset.op!)
  })
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&!touch){touch=true;sync()}
  })
  dialog.addEventListener('cancel',e=>{e.preventDefault();back()})
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)back()
  })
  window.addEventListener('resize',()=>{redrawMap();render(0)})
  window.addEventListener('pagehide',persist)
  const freeze=()=>{
    if(page==='drive' && !menu)open('pause')
    last=performance.now()
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)freeze()})
  window.addEventListener('blur',freeze)

  function arrival() {
    challenge.personalBest=record(prefs,challenge.course!,challenge.result!)
    if(challenge.personalBest)world.ghost.save(challenge.course!)
    persist()
    audio.bell(1.25)
    go('finish')
    render(0)
    open('finish')
  }
  function simulate(dt:number,keys:ReturnType<typeof input.read>) {
    clock+=dt
    if(page==='home'){
      demoTime+=dt
      demo.clock=demoTime
      demo.z=96-wrap(demoTime*5.7,764)
      demo.x=coast(demo.z)+1.05
      demo.yaw=-Math.atan(slope(demo.z))
      demo.y=0
      demo.speed=5.7
      demo.pedaling=1
      demo.phase=demoTime*5.9+1.6
      demo.wheel=demoTime*5.7/TIRE
      world.traffic.step(dt,demo)
      return
    }
    world.traffic.step(dt,bike)
    down-=dt
    if(down>0)return
    const before=bike.odometer
    bike.step(dt,keys,world.obstacles,world.traffic.close)
    prefs.km+=(bike.odometer-before)/1000
    for(const ev of bike.events) {
      if(ev.kind==='land'||ev.kind==='bump')audio.impact(ev.force)
      if(ev.kind==='trick') {
        ui.trick(ev.name!,ev.force)
        prefs.highScore=Math.max(prefs.highScore,ev.force)
      }
      if(ev.kind==='edge')ui.notify('Край маршрута · R для возврата','refresh')
    }
    bike.events.length=0
    if(challenge.active){
      const prev=challenge.gateIndex
      challenge.update(dt,bike,bike.points)
      world.ghost.sample(bike,challenge.elapsed,challenge.gateIndex)
      if(challenge.result!==null)arrival()
      else if(challenge.gateIndex>prev) {
        audio.bell(1.48)
        const best=world.ghost.best
        if(best && prefs.ghost && prefs.showHud) {
          const d=challenge.elapsed-best.splits[prev]
          ui.notify((d<0?'−':'+')+Math.abs(d).toFixed(2).replace('.',',')+' с к рекорду','timer')
        }
      }
    }else{
      const index=bestSpot(bike,prefs.seen)
      if(index>=0){
        prefs.seen[index]=true
        const n=prefs.seen.filter(Boolean).length
        ui.notify((n===LOOKOUTS.length?'Коллекция собрана! ':LOOKOUTS[index].name+' · ')+n+'/'+LOOKOUTS.length,'camera')
        audio.bell(1.11)
        persist()
      }
    }
    if(clock>=nextSave)persist()
  }

  let tick=0
  function loop(now:number){
    const dt=clamp((now-last)/1000,0,.135)
    last=now
    const keys=input.read(dt)
    if(menu||document.hidden) {
      active=false
      if(menu==='finish' && ++tick%3===0) {
        clock+=dt*3
        render(dt*3)
      }
    } else {
      if(page==='drive'||(page==='home'&&!reduced)) {
        accumulator+=dt
        while(accumulator+1e-10>=STEP&&!menu){
          accumulator-=STEP
          simulate(STEP,keys)
        }
      }
      if(page==='drive'&&!menu) {
        ui.update(bike,down)
        audio.update(bike,world.traffic)
        if(active)world.evaluate(dt)
      }
      if(page!=='home'||!reduced||!active)render(dt)
      active=true
    }
    requestAnimationFrame(loop)
  }
  simulate(0,input.read(0))
  sync()
  render(0)
  void nextFrame().then(()=>{last=performance.now();requestAnimationFrame(loop)})
}

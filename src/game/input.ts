import { clamp } from '../core/math.ts'
import type { Controls } from '../core/ride.ts'
import type { Director } from './camera.ts'

export const shortcuts:Record<string,string>={
  Escape:'escape',KeyP:'pause',KeyF:'photo',KeyC:'camera',KeyH:'hud',KeyB:'bell',
  KeyR:'reset',KeyM:'map',KeyV:'audio',KeyN:'radio',KeyT:'time',KeyY:'wet',KeyG:'ghost',
  Enter:'enter',KeyJ:'retry',KeyL:'fullscreen',Tab:'help',
}
const steerKeys=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const moves=[...steerKeys,'Space','ShiftLeft','ShiftRight','KeyE','KeyQ','KeyX']
const trim=(x:number)=>Math.sign(x)*clamp((Math.abs(x)-.15)/.85)
type InputMode='drive'|'photo'|'menu'|'home'
export interface Hooks {
  mode:()=>InputMode
  action:(op:string)=>void
  audio:()=>void
  gamepad:(yes:boolean)=>void
}

export function inputs(canvas:HTMLCanvasElement,director:Director,hooks:Hooks) {
  const keys=new Set<string>()
  const pointers=new Map<number,string>()
  const drags=new Map<number,[number,number]>()
  const padKeys=new Set<number>()
  let usingPad=false
  const down=(...list:string[])=>list.some(k=>keys.has(k))
  const touching=(key:string)=>[...pointers.values()].includes(key)
  function clear(){
    keys.clear()
    pointers.clear()
    drags.clear()
    director.dragging=false
    director.lookBack=false
    for(const node of document.querySelectorAll('.pressed'))node.classList.remove('pressed')
  }
  window.addEventListener('blur',clear)
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(usingPad){usingPad=false;hooks.gamepad(false)}
    let view=hooks.mode()
    const active=e.target as HTMLElement
    if(e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat)hooks.action('escape')
      return
    }
    if(view==='menu')return
    if(['INPUT','SELECT','TEXTAREA'].includes(active.tagName) && view!=='drive')return
    if(e.code==='Tab' && view!=='drive')return
    if((view==='home'||view==='photo') && active.tagName==='BUTTON' && (e.code==='Space'||e.code==='Enter'))return
    if(moves.includes(e.code)){
      if (view==='home'&&!e.repeat && ['KeyW','ArrowUp'].includes(e.code)){
        hooks.audio()
        hooks.action('start')
        view=hooks.mode()
      }
      if(view==='home')return
      e.preventDefault()
      keys.add(e.code)
      return
    }
    const action=shortcuts[e.code]
    if(action && !e.repeat) {
      e.preventDefault()
      hooks.audio()
      hooks.action(action)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))

  const buttons = document.querySelectorAll<HTMLElement>('[data-move]')
  for(const button of buttons) {
    button.addEventListener('pointerdown',e=>{
      if(hooks.mode()!=='drive')return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,button.dataset.move!)
      button.classList.add('pressed')
    })
    const release=(e:PointerEvent)=>{
      pointers.delete(e.pointerId)
      if(!touching(button.dataset.move!))button.classList.remove('pressed')
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)button.addEventListener(type,release)
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!['drive','photo'].includes(hooks.mode()))return
    canvas.setPointerCapture(e.pointerId)
    drags.set(e.pointerId,[e.clientX,e.clientY])
    director.dragging=true
  })
  canvas.addEventListener('pointermove',e=>{
    const start=drags.get(e.pointerId)
    if(!start)return
    const photo=hooks.mode()==='photo'
    if(drags.size===2 && photo){
      const other=[...drags.entries()].find(([id])=>id!==e.pointerId)![1]
      const last=Math.hypot(start[0]-other[0],start[1]-other[1])
      const now=Math.hypot(e.clientX-other[0],e.clientY-other[1])
      director.photo.distance=clamp(director.photo.distance*last/Math.max(1,now),1.6,13)
    }else director.orbit(e.clientX-start[0],e.clientY-start[1],photo)
    drags.set(e.pointerId,[e.clientX,e.clientY])
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'] as const) {
    canvas.addEventListener(type,e=>{
      drags.delete(e.pointerId)
      director.dragging=drags.size>0
      director.releaseAt=.78
    })
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{
    if(hooks.mode()!=='photo')return
    e.preventDefault()
    director.photo.distance=clamp(director.photo.distance*Math.exp(e.deltaY*.0012),1.6,13)
  },{passive:false})

  function pad(active:boolean) {
    if(active!==usingPad) { usingPad=active; hooks.gamepad(active) }
  }
  window.addEventListener('gamepaddisconnected',()=>{pad(false);padKeys.clear()})
  function read(dt:number):Controls {
    const controller=navigator.getGamepads?.().find(Boolean)
    const pressed=(i:number)=>!!controller?.buttons[i]?.pressed
    const trigger=(i:number)=>controller?.buttons[i]?.value??0
    const axis=(i:number)=>trim(controller?.axes[i]??0)
    if(controller){
      const play=hooks.mode()==='drive',photo=hooks.mode()==='photo'
      const operations: Record<number,string>=
        play ? {3:'camera',4:'bell',8:'map',9:'pause',11:'photo',12:'radio',13:'reset',14:'time',15:'hud'} :
        photo ? {0:'capture',1:'escape',3:'hud',9:'escape',12:'time'} :
        {0:'accept',1:'escape',9:'escape',12:'prev',13:'next',14:'prev',15:'next'}
      if(trigger(7)>.12||Math.abs(axis(0))>.08||controller.buttons.some(b=>b.pressed))pad(true)
      for(let i=0;i<controller.buttons.length;i++) {
        if(pressed(i)) {
          if(!padKeys.has(i)&&operations[i])hooks.action(operations[i])
          padKeys.add(i)
        }else padKeys.delete(i)
      }
      if(play||photo) {
        const x=axis(2),y=axis(3)
        if(x||y)director.orbit(-x*dt*481,y*dt*325,photo)
        if(photo)director.photo.distance=clamp(director.photo.distance+dt*(trigger(6)-trigger(7))*5,1.6,13)
      }
    }
    const left=down('KeyA','ArrowLeft')||touching('left')
    const right=down('KeyD','ArrowRight')||touching('right')
    const pedal=down('KeyW','ArrowUp')||touching('pedal')||touching('sprint')
    const brake=down('KeyS','ArrowDown')||touching('brake')
    director.lookBack=down('KeyX')||pressed(10)
    if(hooks.mode()==='photo') {
      if(left||right||pedal||brake)director.orbit((Number(left)-Number(right))*dt*283,(Number(pedal)-Number(brake))*dt*212,true)
      if(down('KeyQ','KeyE'))director.photo.height=clamp(director.photo.height+dt*(down('KeyE')?1:-1)*1.8,.1,4.2)
    }
    return {
      turn:clamp(Number(right)-Number(left)+axis(0),-1,1),
      pedal:pedal?1:trigger(7),brake:brake?1:trigger(6),
      sprint:down('ShiftLeft','ShiftRight')||touching('sprint')||pressed(5),
      manual:down('KeyE')||touching('manual')||pressed(2),
      hop:down('Space')||touching('jump')||touching('spin')||pressed(0),
      trick:down('KeyQ')||touching('spin')||pressed(1),
    }
  }
  return {clear,read}
}

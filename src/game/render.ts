import * as T from 'three'
import { clamp, distance } from '../core/math.ts'
import { Ghost } from '../core/ghost.ts'
import type { Ride } from '../core/ride.ts'
import type { Challenge } from '../core/routes.ts'
import type { Profile } from '../core/profile.ts'
import { Obstacles } from '../core/obstacles.ts'
import { atmosphere } from '../gfx/sky.ts'
import { cameraFx } from '../gfx/cameraFx.ts'
import { ocean } from '../gfx/ocean.ts'
import { loadAssets } from '../gfx/assets.ts'
import { vec } from '../gfx/shape.ts'
import { rider } from '../rider/rider.ts'
import { Visibility } from '../world/build.ts'
import { groundMesh } from '../world/ground.ts'
import { architecture } from '../world/architecture.ts'
import { foliage } from '../world/foliage.ts'
import { streets } from '../world/streets.ts'
import { signs } from '../world/signs.ts'
import { shore } from '../world/shore.ts'
import { atlantic } from '../world/atlantic.ts'
import { traffic } from '../world/traffic.ts'
import { crowd } from '../world/people.ts'
import { parks } from '../world/parks.ts'
import { serra } from '../world/serra.ts'
import { markers } from './markers.ts'
import { Director } from './camera.ts'
import { wetRoads } from '../gfx/reflections.ts'
import { lights } from '../gfx/night.ts'
import { traces } from '../gfx/traces.ts'
import type { View } from './camera.ts'

export const QUALITIES=['Экономия','Баланс','Высоко','Ультра']
export function recommended(gl:WebGL2RenderingContext) {
  const hardware=gl.getExtension('WEBGL_debug_renderer_info')
  const name=hardware ? String(gl.getParameter(hardware.UNMASKED_RENDERER_WEBGL)):''
  if(/swiftshader|llvmpipe|mali|adreno|uhd graphics|intel\(r\) hd/i.test(name) || /Android|iPhone|iPad/i.test(navigator.userAgent))return 0
  if(/RTX [3-9]\d[7-9]0|RTX [4-9]060|RX [67][89]00/.test(name))return 3
  if(/nvidia|radeon|apple m/i.test(name))return 2
  return 1
}
const yieldFrame = ()=>new Promise<void>(ok=>requestAnimationFrame(()=>ok()))

export async function createWorld(canvas:HTMLCanvasElement,prefs:Profile,progress:(p:number)=>void) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
  if(!gl)throw new Error('WebGL 2')
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:false,powerPreference:'high-performance'})
  const suggested=recommended(gl)
  const maxQuality=renderer.extensions.has('EXT_color_buffer_float')?3:0
  let quality=Math.min(maxQuality,prefs.quality<0?suggested:prefs.quality)
  const assets=await loadAssets(f=>progress(.024+f*.42))
  renderer.info.autoReset=false
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  const obstacles=new Obstacles()
  const director=new Director()
  const camera=director.camera
  const detail=new Visibility()
  const {maps}=assets
  const sky=atmosphere(scene,renderer,maps,quality)
  const sign=signs()
  progress(.47)
  await yieldFrame()
  ocean(scene,sky,quality)
  const mirror=wetRoads(renderer,camera,groundMesh(scene,maps,detail))
  progress(.55)
  await yieldFrame()
  architecture(scene,maps,detail,obstacles,sign)
  progress(.68)
  await yieldFrame()
  foliage(scene,maps,detail,obstacles,sky,quality)
  const signal=streets(scene,detail,obstacles,sign)
  const tram=parks(scene,maps,detail,obstacles,sign)
  serra(scene,maps,obstacles,detail,sign,quality)
  shore(scene,maps,detail,obstacles,sky,sign)
  progress(.76)
  await yieldFrame()
  const wildlife=atlantic(scene)
  const night=lights(scene)
  const player=rider(scene,assets)
  const trail=traces(scene)
  const ghost=new Ghost()
  let echo:ReturnType<typeof rider>|undefined
  const trace=new T.MeshBasicMaterial({color:0x7bffe6,transparent:true,opacity:.39,depthWrite:true})
  const riderLayer=new T.Group()
  scene.add(riderLayer)
  const people=crowd(scene,assets,obstacles,quality)
  const vehicles=traffic(scene,quality)
  const guide=markers(scene)
  const forward=vec()
  let fx=cameraFx(renderer,camera,sky,quality)
  let time=0,kit=0,dynamic=1
  let width=0,height=0
  const resolution=()=>{
    width=Math.round(canvas.clientWidth)
    height=Math.round(canvas.clientHeight)
    if(!width||!height)return
    const cap=[.84,1.56,2.95,8.35][quality]*1e6
    const dpr= Math.min(window.devicePixelRatio || 1,quality===0?1:2,Math.sqrt(cap/(width*height))) * dynamic
    renderer.setPixelRatio(dpr)
    renderer.setSize(width,height,false)
    detail.factor=[.61,.78,1,1.18][quality]
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    fx.resize()
  }
  resolution()
  function apply() {
    director.mode=prefs.camera
    if(prefs.kit!==kit){
      kit=prefs.kit
      player.kit(kit)
    }
    const next=Math.min(maxQuality,prefs.quality<0?suggested:prefs.quality)
    if(quality!==next) {
      quality=next
      const shadow=sky.sun.shadow
      const s=[1024,1536,2560,3584][quality]
      shadow.mapSize.set(s,s)
      shadow.camera.far=[52,70,94,105][quality]
      shadow.normalBias=[.047,.034,.022,.018][quality]
      shadow.radius=[1.1,1.2,1.65,2.1][quality]
      shadow.map?.dispose()
      shadow.map=null
      shadow.needsUpdate=true
      fx.dispose()
      fx=cameraFx(renderer,camera,sky,quality)
      dynamic=1
      resolution()
    }
  }
  function draw(b:Ride,dt:number,view:View,clock:number,challenge:Challenge,light=prefs.time,display=true) {
    if(width!==canvas.clientWidth||height!==canvas.clientHeight)resolution()
    if(time!==light){
      time=light
      sky.setTime(time)
    }
    sky.uniforms.clock.value=clock
    const v=director.update(b,dt,view,obstacles,clock)
    player.update(b,v.fpv)
    trail.update(b,clock,prefs.wet,view)
    const rival=challenge.active && view==='ride' && prefs.ghost ? ghost.at(challenge.elapsed):null
    const gap=rival?distance(b,rival):Infinity
    riderLayer.visible=gap>1.38 && gap<68
    if(rival && riderLayer.visible) {
      if(!echo){
        echo=rider(scene,assets)
        riderLayer.add(echo.root,echo.occlusion)
        echo.root.traverse(o=>{
          if(o instanceof T.Mesh){
            o.material=trace
            o.castShadow=o.receiveShadow=false
          }
        })
      }
      echo.update(rival)
      echo.occlusion.visible=false
      trace.opacity=.365*clamp((gap-1.38)/1.82)*clamp((68-gap)/12)
    }
    sky.altitude(b.y)
    detail.factor=[.61,.78,1,1.18][quality]+clamp((b.y-38)/63)*(quality>0?1.24:.54)
    detail.update(camera.position.x,camera.position.z)
    camera.getWorldDirection(forward)
    const photo=view==='photo' ? director.photo : null
    fx.uniforms.exposure.value=[1.32,1.29,1.46,2.15][time]*(photo?.exposure??1)
    fx.uniforms.warmth.value=photo?.warmth??0
    fx.uniforms.aperture.value=photo?.aperture??0
    fx.uniforms.focusDist.value=v.focus
    fx.uniforms.rush.value=v.blur
    guide.draw(clock,b,challenge,prefs.seen,view==='ride' && display)
    vehicles.draw(camera.position,forward)
    signal(vehicles.simulation.clock)
    people.draw(camera.position,forward,clock,b)
    wildlife(clock)
    tram(clock)
    night(b,vehicles.simulation.cars)
    mirror(scene,quality,prefs.wet,b.x,b.z,view==='photo')
    fx.frame(scene)
  }
  let elapsed=0,frames=0
  function evaluate(dt:number) {
    if(prefs.quality!==-1 || dt>.159)return
    elapsed+=dt
    frames++
    if(elapsed<2.5)return
    const rate=frames/elapsed
    const scale=clamp(dynamic*(rate<38?.84:rate>56?1.061:1),.59,1)
    if(Math.abs(scale-dynamic)>.025){
      dynamic=scale
      resolution()
    }
    elapsed=frames=0
  }
  apply()
  progress(.865)
  await yieldFrame()
  return {draw,apply,director,obstacles,traffic:vehicles.simulation,evaluate,suggested,maxQuality,renderer,scene,ghost,trail}
}
export type World=Awaited<ReturnType<typeof createWorld>>

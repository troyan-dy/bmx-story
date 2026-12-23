import * as T from 'three'
import { asset } from '../resources.ts'

const files = [
  'asphalt', 'asphalt-n', 'dust', 'dust-n', 'bark', 'bark-n', 'frond', 'sand', 'sand-n',
  'stone', 'stone-n', 'tiles', 'tiles-n', 'earth', 'wall', 'plaster', 'rock',
  'dois', 'corcovado', 'pao', 'ipanema', 'lojas', 'rider', 'dawn', 'noon', 'dusk', 'terraces', 'canopy',
  'casario', 'mural', 'samba','onca','windows','blue',
] as const
export type TextureID = typeof files[number]
export type Textures = Record<TextureID,T.Texture>
export interface Assets { maps: Textures; body: ArrayBuffer; people:ArrayBuffer[] }

export async function loadAssets(progress: (p: number) => void): Promise<Assets> {
  const loader = new T.TextureLoader()
  let done = 0
  const maps = {} as Textures
  const bodies=Promise.all(['rider','male','female'].map(file=>fetch(asset('models/'+file+'.bin')).then(r=>{
    if (!r.ok) throw new Error(file+'.bin HTTP '+r.status)
    return r.arrayBuffer()
  })))
  await Promise.all(files.map(async id => {
    const map = await loader.loadAsync(asset('textures/'+id+'.webp'))
    const sky = ['dawn','noon','dusk','blue'].includes(id)
    const cutout = ['corcovado','pao','dois','rider','frond','canopy'].includes(id)
    if (!id.endsWith('-n') && !sky) map.colorSpace = T.SRGBColorSpace
    if (!cutout) map.wrapS = T.RepeatWrapping
    if (!cutout && !sky) map.wrapT = T.RepeatWrapping
    map.anisotropy = cutout || sky ? 2 : 8
    map.name = id
    maps[id] = map
    progress(++done/(files.length+1))
  }))
  const [body,...people]=await bodies
  return {maps,body,people}
}

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number)=>void
export function print(w: number, h: number, paint: Paint, repeat = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!,w,h)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  if (repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}

export function radial(stops: [number,string][], size=128) {
  return print(size,size,(c,w,h)=>{
    const g = c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
    for (const [offset,color] of stops) g.addColorStop(offset,color)
    c.fillStyle=g
    c.fillRect(0,0,w,h)
  })
}

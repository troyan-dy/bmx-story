// Usage: node tools/rider.mjs path/to/young_lightskinned_male_diffuse_Freckles.png
// Use the original CC0 texture in MakeHuman's skins02 pack (see CREDITS).
import { model } from './human.mjs'
import { Vector3 } from 'three'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'

const {v,faces,uv,joints,weights} = model('male')
const byVertex = v.map(()=>new Map())
for (const [name, group] of Object.entries(weights)) {
  for (const [id,w] of group) byVertex[id]?.set(name,w)
}
const blend = (from,to,k) => Math.min(1,Math.max(0,(k-from)/(to-from)))
const joint = (name,i=0)=>joints[name][i]
const project = (p,a,b) => p.clone().sub(a).dot(b.clone().sub(a)) / a.distanceToSquared(b)

function segment(p) {
  const x = Math.abs(p.x)
  const q = new Vector3(x,p.y,p.z)
  if (p.y > 6.62 && x < 1.18) return 0
  if (p.y < -.87 && p.y > -6.33 && x < 2.85) return p.x > 0 ? 1 : 3
  if (p.y > 1.95 && p.y < 6.1 && x > 2.1 &&
      project(q,joint('upperarm01.L'),joint('lowerarm01.L')) > .18 &&
      project(q,joint('lowerarm01.L'),joint('wrist.L')) < .98) {
    return p.x > 0 ? 5 : 7
  }
  return -1
}

const used = new Map(), verts = [], triangles = []
const normals = v.map(()=>new Vector3())
const size = 2048, atlas = Buffer.alloc(size*size*3,120)
const source = execFileSync('magick',[process.argv[2],'-resize','2048x2048!', '-depth','8', 'rgb:-'],{maxBuffer:32*1024*1024})
function cover(f) {
  // Pack only occupied UV patches into the runtime surface, with a mip gutter.
  const us = f.map(([,j])=>uv[j][0]*size)
  const vs = f.map(([,j])=>(1-uv[j][1])*size)
  const lo = Math.max(0,Math.floor(Math.min(...us))-6), hi = Math.min(size,Math.ceil(Math.max(...us))+6)
  for(let y=Math.max(0,Math.floor(Math.min(...vs))-6);y<Math.min(size,Math.ceil(Math.max(...vs))+6);y++){
    source.copy(atlas,(y*size+lo)*3,(y*size+lo)*3,(y*size+hi)*3)
  }
}
for(const f of faces) {
  const p = f.reduce((a,[i])=>a.add(v[i]),new Vector3()).divideScalar(f.length)
  const bone = segment(p)
  if (bone < 0) continue
  cover(f)
  const ids = f.map(([i,j])=>{
    const key = i+':'+j
    if(used.has(key)) return used.get(key)
    const m = byVertex[i]
    let w = 0
    if (bone===0) w = 1 - blend(6.96,8.07,v[i].y)
    else for (const [name,k] of m) if (/^lower|foot|wrist|finger|metacarpal/.test(name)) w+=k
    const index = verts.length
    used.set(key,index)
    verts.push({i,j,bone,w:Math.min(w,1)})
    return index
  })
  for(let j=2;j<f.length;j++) {
    triangles.push(ids[0],ids[j-1],ids[j])
    const [a,b,c] = [f[0][0],f[j-1][0],f[j][0]]
    const normal = v[b].clone().sub(v[a]).cross(v[c].clone().sub(v[a]))
    for(const id of [a,b,c]) normals[id].add(normal)
  }
}
const data = new Float32Array(2+verts.length*10)
data[0] = verts.length
data[1] = triangles.length
verts.forEach(({i,j,bone,w},k)=>{
  const p = v[i].clone()
  if (bone>=1 && bone<=4) {
    // Hide the covered areas inside the fabric, keeping the exposed knees intact.
    const upper = p.y > -2.24
    const start = joint(upper ? 'upperleg01.L' : 'lowerleg01.L').clone()
    const end = joint(upper ? 'lowerleg01.L' : 'foot.L').clone()
    start.x *= Math.sign(p.x)
    end.x *= Math.sign(p.x)
    const t = project(p,start,end)
    const w=upper ? blend(.77,.57,t)*.62 : blend(.585,.712,t)*.8
    p.lerp(start.lerp(end,t),w)
  }
  data.set([...p.toArray().map(x=>x*.1),...normals[i].normalize().toArray(),...uv[j],bone,w],2+k*10)
})
mkdirSync('public/models',{recursive:true})
const geo = Buffer.concat([Buffer.from(data.buffer),Buffer.from(Uint16Array.from(triangles).buffer)])
writeFileSync('public/models/rider.bin',geo)
execFileSync('magick', ['-size','2048x2048','-depth','8','rgb:-','-quality','90','public/textures/rider.webp'],{input:atlas})
console.log(verts.length,'vertices,',triangles.length/3,'triangles,',geo.length,'bytes')

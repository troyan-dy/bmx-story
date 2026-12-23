// Offline conversion of the CC0 MakeHuman mesh, target offsets and skinning weights.
// The browser will only load the body parts needed by the clothed rider.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { Vector3 } from 'three'

function read(file) {
  const name = '.work/raw/' + file.split('/').pop()
  if (!fs.existsSync(name)) {
    const url = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/' + file
    execFileSync('curl', ['-fsSL', '--retry', '2', url, '-o', name])
  }
  return fs.readFileSync(name,'utf8')
}
fs.mkdirSync('.work/raw', {recursive:true})
const vertices = [], uv = [], faces = []
let group = ''
for (const line of read('3dobjs/base.obj').split('\n')) {
  const [type, ...args] = line.trim().split(/\s+/)
  if (type === 'v') vertices.push(new Vector3(...args.map(Number)))
  if (type === 'vt') uv.push(args.map(Number))
  if (type === 'g') group = args[0]
  if (type === 'f' && group === 'body') faces.push(args.map(a=>a.split('/').map(n=>Number(n)-1)))
}
const rig = JSON.parse(read('rigs/default.mhskel'))
const { weights } = JSON.parse(read('rigs/default_weights.mhw'))
export function model(gender) {
  const v = vertices.map(p=>p.clone())
  for (const [target, w] of [
    ['african-' + gender + '-young', .56], ['caucasian-' + gender + '-young', .44],
    ['universal-' + gender + '-young-averagemuscle-averageweight',gender === 'male' ? .55 : 1],
    ['universal-male-young-maxmuscle-averageweight',gender === 'male' ? .45 : 0],
  ]) {
    if (!w) continue
    for (const line of read('targets/macrodetails/' + target + '.target').split('\n')) {
      if (!/^\d/.test(line)) continue
      const [i, x, y, z] = line.trim().split(/\s+/).map(Number)
      v[i].addScaledVector(new Vector3(x, y, z), w)
    }
  }
  const joint = name => {
    const ids = rig.joints[name]
    return ids.reduce((pos,i)=>pos.add(v[i]),new Vector3()).divideScalar(ids.length)
  }
  const joints = Object.fromEntries(Object.entries(rig.bones).map(([name,b])=>[name, [joint(b.head),joint(b.tail)]]))
  return { v, faces, uv, joints, weights }
}
if (process.argv.includes('--debug')) {
  const {v,joints} = model('male')
  for (const [name, [a,b]] of Object.entries(joints)){
    if (name.endsWith('.R') || !/^(?:spine|upper|lower|neck|head|foot|wrist|clavicle|pelvis|shoulder|finger2|root|eye|jaw)/.test(name)) continue
    console.log(name.padEnd(16),[a,b].map(vec=>vec.toArray().map(n=>n.toFixed(3).padStart(6)).join(' ')).join('    '))
  }
  console.log('Body bounds', ['x','y','z'].map(k=>[Math.min(...v.slice(0,13380).map(p=>p[k])),Math.max(...v.slice(0,13380).map(p=>p[k]))]))
}

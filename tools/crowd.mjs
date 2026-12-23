// Offline conversion of two clothed background character rigs.
// Each vertex carries a material region and two skeletal influences.
import { writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'
import { SphereGeometry, Vector3 } from 'three'
import { model } from './human.mjs'
await MeshoptSimplifier.ready

function jointId(name) {
  const offset = name.endsWith('.R') ? 2 : 0
  if(/^upperarm/.test(name))return 2+offset
  if(/^lowerarm|wrist|finger|metacarpal/.test(name))return 3+offset
  if(/^upperleg/.test(name))return 6+offset
  if(/^lowerleg/.test(name))return 7+offset
  if(/^foot|toe/.test(name))return 10+offset/2
  if(/neck|head|eye|jaw|oris|levator|special|oculi|risorius|temporalis|tongue|orbicularis/.test(name))return 1
  return 0
}

for (const gender of ['male','female']) {
  const {v,faces,joints,weights} = model(gender)
  const woman = gender==='female'
  const floor = Math.min(...v.slice(0,13380).map(p=>p.y))
  function pos(p) {return new Vector3(.1*p.x,.1*(p.y-floor),.1*p.z)}
  const orig = v.map(pos)
  const bind = ['upperarm01.L','lowerarm01.L','wrist.L','upperleg01.L','lowerleg01.L','foot.L','head','neck01'].map(n=>pos(joints[n][0]))
  const [sh,el,wrist,hip,knee,ankle,head,neck]=bind
  const headHeight = Math.max(...orig.slice(0,13380).map(p=>p.y))
  const bone=orig.map(()=>new Float32Array(12))
  for(const [name,entries] of Object.entries(weights))for(const [i,w] of entries)bone[i][jointId(name)]+=w
  const facesIn = faces.flatMap(f=>[f[0][0],f[1][0],f[2][0],f[0][0],f[2][0],f[3][0]])
  const [triangles]=MeshoptSimplifier.simplify(new Uint32Array(facesIn),Float32Array.from(orig.flatMap(v=>v.toArray())),3,3290*3,.02,['Prune','Regularize'])
  const base=orig.map((p,i)=>{
    const groups = [...bone[i]].map((w,j)=>[j,w]).sort((a,b)=>b[1]-a[1])
    const [main,first]=groups[0]
    const [other,second]=groups[1]
    return [main,other,first/(first+second || 1)]
  })
  const norm=orig.map(()=>new Vector3())
  for(let i=0;i<triangles.length;i+=3) {
    const [a,b,c]=triangles.subarray(i,i+3)
    const n=orig[b].clone().sub(orig[a]).cross(orig[c].clone().sub(orig[a]))
    for(const id of [a,b,c])norm[id].add(n)
  }
  norm.forEach(n=>n.normalize())
  const modified=orig.map((p,i)=>{
    const cat=base[i][0]
    const shirt=cat===0 && p.y>hip.y-.06 && p.y<neck.y-.018
    const trousers=cat>=6 && cat<=9 && p.y>knee.y+.072
    const sleeves=cat>=2 && cat<=5 && p.y>el.y+.047
    const shoe=cat>=10 || cat>=6 && p.y<ankle.y+.036
    const v=p.clone()
    if(shirt||trousers||sleeves) {
      v.addScaledVector(norm[i],trousers ? .015 : .0125)
      if(shirt && p.y<sh.y-.07) {
        const height=(p.y-hip.y)/(sh.y-hip.y)
        const radius=woman?.146:.167
        const base=new Vector3(v.x/radius,0,(v.z-.015)/.118)
        const f=Math.max(.0,(.96+.057*Math.cos(height*7.7)-base.length())*.72)
        v.x+=f*base.x*radius
        v.z+=f*base.z*.118
      }
    }
    if(shoe) {v.addScaledVector(norm[i],.011);v.y=Math.max(.006,v.y)}
    if(cat>=2 && cat<=5 && v.y<wrist.y) {
      // Shorten the spread of fingers in the open hand bind pose.
      const t=Math.max(0,Math.min(1,(wrist.y-v.y)/.081))
      v.z+=(wrist.z+.066-v.z)*t*.83
      v.x+=(Math.sign(v.x)*(wrist.x+.03)-v.x)*t*.49
    }
    return v
  })
  const buffer=[],ids=[],seen=new Map()
  function accessory(p,size,id,region,steps=10) {
    const geom=new SphereGeometry(1,steps,Math.round(steps*.68))
    const attr=geom.getAttribute('position')
    const start=buffer.length/11
    for(let i=0;i<attr.count;i++){
      const n=new Vector3().fromBufferAttribute(attr,i)
      const v=n.clone().multiply(new Vector3(...size)).add(new Vector3(...p))
      n.divide(new Vector3(...size)).normalize()
      buffer.push(...v.toArray(),...n.toArray(),id,id,1,region,.84+.16*Math.cos(i))
    }
    for(const i of geom.index.array)ids.push(start+i)
  }
  const brow=head.y+.031
  for(const s of [-1,1]){
    accessory([s*.034,brow,.157],[.042,.022,.018],1,5,12)
    accessory([s*.074,brow+.002,.105],[.008,.005,.054],1,5,6)
  }
  accessory([0,brow+.006,.16],[.029,.006,.013],1,5,8)
  accessory([0,head.y+.085,head.z-.014],[.092,.078,.107],1,4,14)
  accessory([0,head.y+.036,head.z-.053],[.086,.092,.057],1,4,12)
  if(woman) {
    accessory([0,head.y+.055,head.z-.138],[.046,.048,.045],1,4)
    accessory([0,head.y-.028,head.z-.162],[.041,.103,.038],1,4)
  }
  for(let i=0;i<triangles.length;i+=3) {
    const tri=triangles.subarray(i,i+3)
    const p=[...tri].reduce((a,id)=>a.add(orig[id]),new Vector3()).divideScalar(3)
    const member=base[tri[0]][0]
    const arm=member>=2 && member<=5
    let region=0
    if(arm) {
      if(p.y>el.y+.068)region=1
    } else if(p.y>hip.y+.021 && p.y<neck.y-.023) region=1
    else if(p.y>=knee.y+.068 && p.y<=hip.y+.021) region=2
    else if(p.y<ankle.y+.032) region=3
    else if(p.y>head.y+.056+Math.max(-.086,(p.z-head.z)*.81) && p.z<head.z+.078) region=4
    if(p.y>headHeight-.032) region=4
    for(const id of tri) {
      const key=id*8+region
      if(!seen.has(key)) {
        const n=norm[id]
        const pos=modified[id]
        const shade=1-(region===4 ? Math.abs(Math.sin(id))*.28 : .02)
        seen.set(key,buffer.length/11)
        buffer.push(...pos.toArray(),...n.toArray(),...base[id],region,shade)
      }
      ids.push(seen.get(key))
    }
  }
  const bytes=new Float32Array([buffer.length/11,ids.length,...bind.flatMap(v=>v.toArray()),...buffer])
  writeFileSync('public/models/'+gender+'.bin',Buffer.concat([Buffer.from(bytes.buffer),Buffer.from(Uint16Array.from(ids).buffer)]))
  console.log(gender,ids.length/3,'tris',buffer.length/11,'vertices')
}

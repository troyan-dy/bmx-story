import * as T from 'three'
import { radial } from '../gfx/assets.ts'
import { pbr, vec } from '../gfx/shape.ts'
import { Traffic } from '../core/traffic.ts'
import type { Vehicle } from '../core/traffic.ts'
import type { Point } from '../core/math.ts'
import { vehicleModels } from './vehicles.ts'

export function traffic(scene:T.Scene,quality:number) {
  const simulation=new Traffic()
  const paint=pbr(0xffffff,.229,.59,{side:T.DoubleSide,vertexColors:true,envMapIntensity:1.29})
  const trims=pbr(0xffffff,.5,.43,{side:T.DoubleSide,vertexColors:true})
  const windows=pbr(0xffffff,.117,.77,{side:T.DoubleSide,vertexColors:true,envMapIntensity:1.16})
  const lamps=pbr(0xffffff,.28,.25,{side:T.DoubleSide,vertexColors:true})
  lamps.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=diffuseColor.rgb*(diffuseColor.g > .4 ? 1.55 : .8);
    `)
  }
  const shade=new T.MeshBasicMaterial({transparent:true,opacity:.83,map:radial([[0,'#000f'],[.47,'#000c'],[1,'#0000']]),
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  const materials=[paint,trims,windows,lamps,shade]
  const models=vehicleModels().map((geometries,t)=>{
    const plane=new T.PlaneGeometry(t===3?4.1:2.82,t===3?15.7:6.14)
    plane.rotateX(-Math.PI/2).translate(0,.034,0)
    geometries.push(plane)
    return geometries.map((geo,i)=>{
      const mesh=new T.InstancedMesh(geo,materials[i],simulation.cars.length)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.castShadow=i===0||i===1
      mesh.receiveShadow=i!==4
      mesh.frustumCulled=false
      scene.add(mesh)
      return mesh
    })
  })
  const bins:Vehicle[][]=[[],[],[],[]]
  const matrix=new T.Matrix4(),rotation=new T.Quaternion(),pos=vec(),scale=vec(1,1,1),tint=new T.Color(),up=vec(0,1,0)
  function draw(view:Point,forward:T.Vector3) {
    for(const bin of bins) bin.length=0
    for(const car of simulation.cars) {
      const dx=car.x-view.x,dz=car.z-view.z
      const distance2=dx*dx+dz*dz
      const distance=quality===0?122:204
      if(distance2>distance*distance || (distance2>625 && (dx*forward.x+dz*forward.z)<.22*Math.sqrt(distance2)))continue
      bins[car.type].push(car)
    }
    for(let i=0;i<4;i++) {
      const cars=bins[i],chunks=models[i]
      for(let j=0;j<cars.length;j++) {
        const car=cars[j]
        matrix.compose(pos.set(car.x,car.y,car.z),rotation.setFromAxisAngle(up,car.yaw),scale)
        for(const mesh of chunks)mesh.setMatrixAt(j,matrix)
        chunks[0].setColorAt(j,tint.set(car.color))
        chunks[3].setColorAt(j,tint.setScalar(car.slow ? 3.25:1))
      }
      for(const mesh of chunks) {
        mesh.visible=cars.length>0
        mesh.count=cars.length
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      }
    }
  }
  return {simulation,draw}
}

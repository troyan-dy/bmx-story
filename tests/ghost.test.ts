import test from 'node:test'
import assert from 'node:assert/strict'
import { Ghost } from '../src/core/ghost.ts'
import { COURSES } from '../src/core/routes.ts'
import { Ride } from '../src/core/ride.ts'
import { angle } from '../src/core/math.ts'

test('ghost interpolates position and takes the short way around a wrapped rotation',()=>{
  const g=new Ghost(),b=new Ride()
  g.begin(COURSES[0])
  b.x=4
  b.yaw=Math.PI-.03
  g.sample(b,0,0)
  b.x=5
  b.yaw=-Math.PI+.03
  g.sample(b,1/16,1)
  g.load(g.current,1/16,1)
  const p=g.at(1/32)!
  assert.ok(Math.abs(p.x-4.5)<.01)
  assert.ok(Math.abs(angle(p.yaw-Math.PI))<.003)
  assert.equal(g.at(1),null)
})
test('ghost rejects incompatible data and never records freestyle',()=>{
  const g=new Ghost()
  g.load({time:10,samples:[1,2,3],splits:[]},10,0)
  assert.equal(g.at(0),null)
  g.begin(COURSES[3])
  g.sample(new Ride(),0,0)
  assert.equal(g.current.samples.length,0)
})

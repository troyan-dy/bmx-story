import test from 'node:test'
import assert from 'node:assert/strict'
import { Ride, neutral, STEP } from '../src/core/ride.ts'
import { elevation, ground, spawn, toWorld } from '../src/core/map.ts'
import { Obstacles } from '../src/core/obstacles.ts'
import type { Controls } from '../src/core/ride.ts'

const world = new Obstacles()
function run(r: Ride, seconds: number, buttons: Partial<Controls> = {}, obstacles = world) {
  const keys = { ...neutral(), ...buttons }
  for (let i=0; i<Math.round(seconds/STEP); i++) r.step(STEP,keys,obstacles)
}

test('world coordinates, beach and hill match physics',()=>{
  for (const [u,z] of [[-385,143],[0,2],[43,720],[5,592],[-75,-392]]) {
    assert.ok(Math.abs(ground(toWorld(u,z).x,z)-elevation(u,z)) < 1e-6)
  }
  assert.ok(elevation(-400,0)>40 && elevation(47,0)<-1)
  assert.equal(ground(toWorld(-10,65).x,65),-.047)
})

test('the vertical lip of a ramp is solid from behind',()=>{
  const r = new Ride(spawn(6.5,23,Math.PI))
  r.speed=9
  run(r,1.3,{pedal:1})
  assert.ok(r.events.some(e=>e.kind==='bump'))
  assert.ok(r.z<28.36)
})

test('front contact rises before the crank reaches the ramp, preserving its launch tangent',()=>{
  const r=new Ride({ ...toWorld(6.5,33.91),yaw:0 })
  assert.ok(r.pitch>.025)
  r.teleport({ ...toWorld(6.5,28.49),yaw:0 })
  assert.ok(r.pitch>.28 && r.pitch<.38)
})

test('coastal steering aid follows bends and yields to rider input',()=>{
  const r = new Ride(spawn(1,600))
  run(r,110,{pedal:1,sprint:true})
  assert.ok(r.z < -680 && Math.abs(r.u) < 1.65)
  assert.ok(r.kmh>32 && r.kmh<54)
  run(r,1.3,{turn:1})
  assert.ok(r.u>5)
})

test('ramp converts rolling speed to airtime and lands on the surface',()=>{
  const r = new Ride(spawn(6.5,65))
  let peak=0
  for (let i=0;i<720;i++) {
    r.step(STEP,{...neutral(),pedal:1,sprint:true,trick:r.inAir},world)
    peak = Math.max(peak,r.altitude)
  }
  assert.ok(peak>1.8 && peak<4)
  assert.ok(!r.inAir && !r.altitude)
  assert.ok(r.events.some(e=>e.name==='Barspin'))
})

test('a held jump cannot pump height indefinitely',()=>{
  const r = new Ride()
  run(r,2,{hop:true})
  assert.equal(r.events.filter(e=>e.kind==='jump').length,1)
  assert.equal(r.altitude,0)
})

test('downhill acceleration, braking and reverse',()=>{
  const r = new Ride(spawn(-400,0,Math.PI/2))
  run(r,10,{pedal:1,sprint:true})
  assert.ok(r.kmh>55)
  run(r,3,{brake:1})
  assert.ok(r.speed<0 && r.speed>-2)
})

test('a wall cannot be tunneled through at speed',()=>{
  const r = new Ride(spawn(-100,0,Math.PI/2))
  const barrier = new Obstacles()
  barrier.box(-90,0,.15,6)
  r.speed=21
  run(r,1,{pedal:1},barrier)
  assert.ok(r.x< -90.5 && Math.abs(r.speed)<1)
  assert.ok(r.events.some(e=>e.kind==='bump'))
})

test('low obstacle can be cleared and sprint cools down',()=>{
  const r = new Ride(spawn(-90,0,Math.PI/2))
  const barrier = new Obstacles()
  barrier.box(-87,0,.5,6,0,.26)
  r.speed = 9
  run(r,.8,{hop:true},barrier)
  assert.ok(r.x>-85 && r.altitude===0)
  run(r,8.2,{pedal:1,sprint:true})
  assert.ok(r.stamina<1 && r.exhausted)
  run(r,14)
  assert.ok(r.stamina===8 && !r.exhausted)
})

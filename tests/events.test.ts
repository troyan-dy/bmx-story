import test from 'node:test'
import assert from 'node:assert/strict'
import { Challenge, COURSES, FREESTYLE_SECONDS, medal, SPOTS } from '../src/core/routes.ts'
import { profile,record } from '../src/core/profile.ts'
import { STEP } from '../src/core/ride.ts'
import { Traffic } from '../src/core/traffic.ts'
import { toWorld } from '../src/core/map.ts'
import { wrap } from '../src/core/math.ts'

test('gate order, checkpoint recovery and finish are deterministic',()=>{
  for(const course of COURSES.filter(c=>!c.freestyle)){
    const c=new Challenge()
    c.begin(course,0)
    c.update(STEP,course.gates.at(-1)!,0)
    assert.equal(c.gateIndex,0)
    const times=course.targets[1]/course.gates.length
    for(const g of course.gates) {
      c.update(times,g,0)
      assert.equal(c.respawn()!.x,g.x)
    }
    assert.ok(!c.active)
    assert.equal(medal(course,c.result!),'silver')
    const frozen=c.elapsed
    c.update(1,course.start,0)
    assert.equal(c.elapsed,frozen)
  }
})
test('freestyle only counts points since the bell and prefers high scores',()=>{
  const course=COURSES[3], c=new Challenge(), p=profile()
  c.begin(course,530)
  c.update(FREESTYLE_SECONDS,course.start,2050)
  assert.equal(c.result,1520)
  assert.equal(medal(course,c.result),'gold')
  assert.ok(record(p,course,1520))
  assert.ok(!record(p,course,1450))
  assert.equal(p.best.voo,1520)
})
test('races prefer low times and settings tolerate old or damaged saves',()=>{
  const p=profile({time:500,kit:-9,best:{unknown:4,volta:-31},volume:NaN})
  assert.equal(p.time,3)
  assert.equal(p.volume,.52)
  assert.equal(p.kit,0)
  assert.deepEqual(p.best,{})
  assert.ok(record(p,COURSES[2],84))
  assert.ok(!record(p,COURSES[2],90))
  assert.ok(record(p,COURSES[2],79))
  assert.equal(p.best.volta,79)
  assert.equal(SPOTS.length,7)
})
test('traffic yields before a stationary rider and never overtakes in its own lane',()=>{
  const traffic=new Traffic()
  const ref = toWorld(-7.19,42)
  let min=1000
  for(let i=0;i<120*76;i++){
    traffic.step(STEP,ref)
    for(const car of traffic.cars) {
      const ahead=traffic.cars[car.ahead]
      const space=wrap((ahead.z-car.z)*car.dir,1704)-car.d-ahead.d
      assert.ok(space>.35)
      if(car.u===-7.19)min=Math.min(min,Math.abs(car.z-ref.z)-car.d)
    }
  }
  assert.ok(min>.9 && min<4.1)
})

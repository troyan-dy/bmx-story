// Browser acceptance tests use normal keyboard, mouse and touchscreen events.
// Run against dist, or set TEST_URL to the deployed Pages URL.
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

const folder='.work/checks'
mkdirSync(folder,{recursive:true})
const local=process.env.TEST_URL?null:await preview({preview:{host:'127.0.0.1',port:4318,open:false}})
const url=process.env.TEST_URL || local.resolvedUrls.local[0]
const browser=await chromium.launch({
  headless:true,channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':'chromium'),
  args:process.platform==='win32'?['--enable-gpu','--use-angle=d3d11']:['--enable-unsafe-swiftshader']
})
const warnings=[]
const errors=[]
async function openGame(width,height,mobile=false) {
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,acceptDownloads:true})
  const log=(msg)=>{errors.push(msg);console.log('Error',msg)}
  if(url.startsWith('file:')) {
    await page.context().setOffline(true)
    page.on('request',req=>{if(/^https?:/.test(req.url()))log('Network request in offline mode '+req.url())})
  }
  page.on('pageerror',err=>log(err.stack))
  page.on('console',m=>{
    if(m.type()==='error')log(m.text().slice(0,1200))
    if(m.type()==='warning')warnings.push(m.text().slice(0,250))
  })
  page.on('response',r=>{if(r.status()>=400)log(r.status()+' '+r.url())})
  const start=performance.now()
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000})
  const state=()=>page.locator('#overlay').getAttribute('data-state')
  const on=id=>page.locator('[data-op="'+id+'"]:visible').first()
  const tap=id=>mobile ? on(id).tap({timeout:6000}):on(id).click({timeout:6000})
  const shot=async(name)=>{
    await page.waitForTimeout(330)
    await page.screenshot({path:folder+'/'+name+'.jpg',quality:92})
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('dialog[open],button:not([hidden]),#overlay')].filter(e=>
      e.offsetWidth>0 && e.scrollWidth>e.clientWidth+4 && !e.closest('[hidden]')).map(e=>[e.id,e.dataset.op,e.clientWidth,e.scrollWidth]))
    assert.deepEqual(overflow,[],'Horizontal overflow on '+name+': '+JSON.stringify(overflow))
  }
  await page.locator('#loading').waitFor({state:'hidden',timeout:90000})
  await page.evaluate(()=>document.fonts.ready)
  console.log('Ready',width,height,Math.round(performance.now()-start)+'ms')
  assert.equal(await state(),'home')
  return {page,tap,shot,state}
}

async function desktop(){
  const {page,tap,shot,state}=await openGame(1440,810)
  const key=k=>page.keyboard.press(k)
  await shot('home')
  assert.ok((await page.locator('main').ariaSnapshot()).includes('Свободная езда'))
  await tap('settings')
  await shot('preferences')
  await tap('kit-next')
  await tap('lighting-next')
  await tap('quality-next')
  await tap('quality-prev')
  await key('Escape')
  await tap('map')
  await tap('spot-5')
  await shot('map')
  await tap('travel')
  assert.equal(await state(),'drive')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>15,null,{timeout:16000})
  await page.keyboard.down('Space')
  await page.keyboard.down('q')
  await page.waitForTimeout(295)
  await shot('park')
  await page.keyboard.up('Space')
  await page.keyboard.up('q')
  await page.keyboard.up('Shift')
  await key('c');await key('c')
  await shot('camera')
  await page.keyboard.up('w')
  await key('b')
  await key('f')
  assert.equal(await state(),'photo')
  await page.mouse.move(737,400)
  await page.mouse.down()
  await page.mouse.move(1053,365,{steps:10})
  await page.mouse.up()
  await page.mouse.wheel(0,-133)
  const file=page.waitForEvent('download',{timeout:10000})
  await tap('capture')
  const image=await file
  assert.match(image.suggestedFilename(),/^ORLA-Rio-.*\.png$/)
  await image.saveAs(folder+'/photo.png')
  await key('Escape')
  await key('Escape')
  assert.equal(await state(),'pause')
  await tap('help')
  await shot('controls')
  await key('Escape')
  await tap('races')
  await tap('race-1')
  await shot('routes')
  await tap('begin')
  assert.equal(await state(),'drive')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>8,null,{timeout:20000})
  await shot('downhill')
  await page.waitForFunction(()=>document.getElementById('overlay').dataset.state==='finish',null,{timeout:95000})
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  console.log('Downhill',await page.locator('.final-time').innerText())
  await shot('finish')
  await tap('free')
  await key('Escape')
  await tap('home')
  await page.reload()
  await page.locator('#loading').waitFor({state:'hidden',timeout:90000})
  await tap('races')
  assert.ok(await page.locator('[data-op="race-1"] .result').isVisible())
  await key('Escape')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>5,null,{timeout:15000})
  await page.keyboard.up('w')
  assert.equal(await state(),'drive')
  await page.close()
}
async function mobile(){
  const {page,tap,shot,state}=await openGame(390,844,true)
  await shot('mobile-menu')
  await tap('races')
  await shot('mobile-races')
  await tap('escape')
  await tap('start')
  const cdp=await page.context().newCDPSession(page)
  const finger=async(id,i)=>{
    const b=await page.locator('[data-move="'+id+'"]').boundingBox()
    assert.ok(b,'touch control missing: '+id)
    return {x:b.x+b.width/2,y:b.y+b.height/2,id:i}
  }
  const touch=async(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
  const forward=await finger('pedal',1)
  await touch('touchStart',[forward])
  await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>12,null,{timeout:15000})
  await touch('touchStart',[forward,await finger('left',2)])
  await page.waitForTimeout(249)
  await touch('touchEnd',[])
  await shot('mobile-ride')
  await tap('pause')
  assert.equal(await state(),'pause')
  await tap('settings')
  await shot('mobile-prefs')
  await tap('escape')
  await tap('map')
  await shot('mobile-map')
  await page.setViewportSize({width:820,height:390})
  await shot('landscape-map')
  await tap('spot-2')
  await tap('travel')
  await shot('landscape-ride')
  await tap('photo')
  await shot('landscape-photo')
  await tap('escape')
  await tap('pause')
  await tap('home')
  await page.setViewportSize({width:320,height:568})
  await shot('small-home')
  await page.close()
}
try {
  console.log('Testing',url)
  if(!process.argv.includes('--mobile'))await desktop()
  if(!process.argv.includes('--desktop'))await mobile()
  console.log('Warnings',warnings)
  assert.deepEqual(errors,[])
  assert.deepEqual(warnings,[])
  console.log('Browser checks complete')
} finally {
  await browser.close()
  if(local)await local.close()
}

import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e)
  })
  await page.route('**/src/main.js*', async (endpoint) => {
    const response = await endpoint.fetch()
    await endpoint.fulfill({
      response,
      body:
        (await response.text()).replaceAll('requestAnimationFrame(frame)', 'void 0') +
        `
action('new-game')
action('book-0')
frame(prev+1)
window.traverse=async (leg)=>{
 const y=leg?yards[0]:yards.find(y=>y.name==='Keresley Freight')
 const from=leg?yards.find(y=>y.name==='Keresley Freight'):yards[0]
 const path=route(from.x,from.z,y)
 let i=0,stalls=0,frames=0,[px,pz]=from.bay
 for(const [x,z,a] of path.line){
  const n=Math.max(1,Math.ceil(Math.hypot(x-px,z-pz)/.37))
  for(let k=1;k<=n;k++){
    const u=px+(x-px)*k/n,v=pz+(z-pz)*k/n
    if(!world.update(u,v)){stalls++;await world.warm(u,v)}
    if(++frames%12===0)await new Promise(r=>setTimeout(r,0))
  }
  px=x;pz=z;i++
  if(i%340===1){
    Object.assign(p,{x,z,a:a??y.a})
    camHeading=p.a
    state.nav=route(x,z,y)
    draw(0.03)
  }
 }
 await world.warm(...y.bay)
 Object.assign(p,{x:y.bay[0],z:y.bay[1],a:y.a+y.side*Math.PI/2})
 job.target=y;camHeading=p.a;state.nav=route(p.x,p.z,y)
 draw(.12)
 return {metres:path.dist,frames,stalls,stats:world.stats,active:world.active.size,raw:world.raw.size,memory:renderer.info.memory}
}`,
    })
  })
  await page.goto(process.env.SIM_URL || 'http://localhost:5173/')
  await page.waitForFunction(() => !!window.traverse, null, { timeout: 60000 })
  for (const leg of [0, 1]) {
    const r = await page.evaluate((leg) => window.traverse(leg), leg)
    console.log(r)
    assert(r.active < 28 && r.raw < 60 && !r.stats.failures && r.stats.released > 30)
    await page.screenshot({ path: '.checks/stream-' + leg + '.jpg', quality: 92, timeout: 90000 })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

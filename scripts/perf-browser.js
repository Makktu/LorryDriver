import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
// Sample actual WebGL frames in six towns, then return to the starting view.
// The same renderer and traffic pool are reused throughout.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/src/main.js*', async (endpoint) => {
    const response = await endpoint.fetch()
    await endpoint.fulfill({
      response,
      body:
        (await response.text()).replaceAll('requestAnimationFrame(frame)', 'void 0') +
        `
window.profile=async function(town){
 const y=town==='Start'?yards[0]:yards.find(y=>y.town===town), [x,z]=y.bay
 await world.warm(x,z)
 Object.assign(p,{x,z,a:y.a,park:true,v:0,lift:0})
 camHeading=p.a
 state.nav=directions()
 for(let i=0;i<100;i++)ai.update(.05,p,ai.people,weather)
 const times=[]
 const render=(cab,rain)=>{
   state.cab=cab;weather.mode=rain?'Rain':'Clear';weather.wet=rain?.8:0;weather.advance(0)
   for(let i=0;i<6;i++){
     job.clock+=.06;weather.advance(.06);const start=performance.now();draw(.06);renderer.getContext().finish();times.push(performance.now()-start)
   }
 }
 render(false,false);render(true,true)
 return {town,ms:Math.round(times.reduce((a,b)=>a+b)/times.length),geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs.length,tiles:world.active.size,stats:{...world.stats},traffic:ai.cars.filter(c=>!c.idle).length}
}
`,
    })
  })
  await page.goto(process.env.SIM_URL || 'http://localhost:5173/')
  await page.waitForFunction(() => window.profile)
  await page.getByRole('button', { name: 'New Game' }).click()
  await page.locator('.contracts button').first().click()
  for (const town of ['Start', 'Rugby', 'Nuneaton', 'Bedworth', 'Leamington Spa', 'Hinckley', 'Start']) {
    const result = await page.evaluate((town) => window.profile(town), town)
    console.log(JSON.stringify(result))
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

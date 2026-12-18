import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.checks', { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 660 } })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('icon name was not found')) {
      errors.push(m.text().slice(0, 500))
      console.error(errors.at(-1))
    }
  })
  await page.route('**/src/main.js*', async (endpoint) => {
    const orig = await endpoint.fetch()
    const source = await orig.text()
    await endpoint.fulfill({
      response: orig,
      body:
        source.replaceAll('requestAnimationFrame(frame)', 'void 0') +
        '\nwindow.demo={p,keys,state,job,world,ai,renderer,action,ui,camera,walkers,render(ms=115){frame(prev+ms)},step(n){for(let i=0;i<n;i++){job.update(1/60,p);drive(1/60,p,keys,job,world,ai,report,weather);walkers.update(1/60,p,ai.cars);ai.update(1/60,p,walkers.people,weather)}navTimer=0;frame(prev+1)}}',
    })
  })
  await page.goto(process.env.SIM_URL || 'http://localhost:5173/')
  await page.waitForFunction(() => window.demo)
  await page.getByRole('button', { name: 'New Game' }).click()
  const step = async (n) =>
    page.evaluate((n) => {
      const t = window.demo
      t.step(n)
      return {
        x: t.p.x,
        z: t.p.z,
        v: t.p.v,
        wait: t.job.wait,
        loaded: t.job.loaded,
        paid: t.job.earnings,
        inBay: t.job.inBay,
        calls: t.renderer.info.render.calls,
        triangles: t.renderer.info.render.triangles,
        notice: t.state.notice,
      }
    }, n)
  await page.locator('.contracts button').first().click()
  console.log('initial', await step(0))
  assert.match(await page.locator('#slope').textContent(), /87 m.*%/)
  await page.keyboard.press('m')
  await page.getByRole('button', { name: 'Job board' }).click()
  await page.locator('.contracts button').first().click()
  await page.keyboard.press('m')
  await page.screenshot({ path: '.checks/dispatch.jpg' })
  await page.waitForFunction(() => document.querySelector('#profile').onpointermove !== null)
  await page.locator('#profile').hover()
  assert.match(await page.locator('#relief').textContent(), /m   ·   /)
  await page.getByRole('button', { name: 'Streets only' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.mouse.move(550, 300)
  assert(await page.locator('.readout').isVisible())
  assert.match(await page.locator('.readout').textContent(), /\d{6} E .*\d{6} N .*m ODN/)
  await page.screenshot({ path: '.checks/survey.jpg' })
  await page.getByRole('button', { name: 'Fit whole district' }).click()
  await page.getByRole('button', { name: 'Show route' }).click()
  await page.keyboard.press('m')
  await page.keyboard.down('w')
  let r = await step(531)
  assert(r.v > 8)
  console.log('drive', r)
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  r = await step(72)
  await page.keyboard.up('Space')
  await step(30)
  await page.keyboard.down('a')
  await step(125)
  await page.keyboard.up('a')
  await step(167)
  await page.keyboard.down('Space')
  r = await step(54)
  await page.keyboard.up('Space')
  assert.equal(r.v, 0)
  console.log('parked using keys', r)
  assert(r.inBay)
  const place = async (u, v) =>
    page.evaluate(
      async ([u, v]) => {
        const t = window.demo,
          y = t.job.target
        const [x, z] = y.pt(u, v)
        await t.world.warm(x, z)
        Object.assign(t.p, { x, z, a: y.a })
      },
      [u, v],
    )
  console.log('approach', await step(20))
  await page.screenshot({ path: '.checks/approach.jpg' })
  assert.equal(r.inBay, true)
  await page.keyboard.press('e')
  r = await step(147)
  assert(r.loaded)
  console.log('pickup', r)
  await page.screenshot({ path: '.checks/bay.jpg' })
  await page.evaluate(async () => {
    const { post } = await import('/src/career.js')
    post(window.demo.job, 'fines', -65)
  })
  await place(0, 22)
  r = await step(10)
  assert(r.inBay)
  await page.keyboard.press('e')
  r = await step(147)
  assert(r.paid > 0)
  assert(!r.loaded)
  console.log('delivery', r)
  await page.getByRole('dialog', { name: /.+/ }).waitFor()
  assert(await page.locator('.delivery-sheet').isVisible())
  assert(!(await page.locator('.jobs').isVisible()))
  assert(!/fine/i.test(await page.locator('.delivery-sheet').textContent()))
  assert.match(await page.locator('.delivery-rating').textContent(), /Perfect!/)
  await page.waitForFunction(() =>
    document.querySelector('.delivery-sheet')?.classList.contains('settled'),
  )
  assert.equal(
    await page.locator('#delivery-balance').textContent(),
    (r.paid < 0 ? '−' : '') + '£' + Math.abs(r.paid).toLocaleString('en-GB'),
  )
  await page.screenshot({ path: '.checks/delivery.jpg' })
  // The old receipt would automatically advance after 5.4 seconds.
  await page.waitForTimeout(3500)
  assert(await page.locator('.delivery-sheet').isVisible())
  assert(!(await page.locator('.jobs').isVisible()))
  await page.getByRole('button', { name: 'Continue to jobs' }).click()
  await page.locator('.jobs').waitFor({ state: 'visible' })
  await page.locator('.contracts button').first().click()
  await page.keyboard.press('r')
  await page.keyboard.press('c')
  await step(2)
  await page.screenshot({ path: '.checks/cab2.jpg' })
  await page.keyboard.press('Escape')
  assert(await page.getByText('Drive paused').isVisible())
  await page.getByRole('button', { name: 'Route map' }).click()
  await page.getByText('Resume').click()
  assert(!(await page.locator('#overlay').isVisible()))
  for (const [x, sign] of [
    [10, -1],
    [1090, 1],
  ]) {
    await page.mouse.move(x, 310)
    const yaw = await page.evaluate(() => {
      window.demo.render()
      window.demo.render()
      return window.demo.state.yaw
    })
    assert(yaw * sign > 1.3)
  }
  await page.keyboard.press('q')
  assert(
    Math.abs(
      await page.evaluate(() => {
        window.demo.render()
        window.demo.render()
        return window.demo.state.yaw
      }),
    ) < 0.18,
  )
  // Take a night drive without changing the live contract or advancing its timers by 12 hours.
  const climate = () =>
    page.evaluate(() => {
      const { state, p, job } = window.demo
      const { clock, name, elapsed, wet, sweep, speed, autoLights } = state.weather
      return {
        clock,
        name,
        elapsed,
        wet,
        sweep,
        speed,
        autoLights,
        lights: p.lights,
        job: job.target.name,
      }
    })
  const morning = await climate()
  await page.keyboard.press('t')
  await page.keyboard.press('g')
  await page.evaluate(() => window.demo.render(4000))
  const shower = await climate()
  assert.equal(shower.job, morning.job)
  assert.equal(shower.name, 'Rain')
  assert.equal(shower.speed, 'Fast')
  assert(shower.lights && shower.autoLights && shower.wet > 0.9 && shower.sweep > 0)
  assert(shower.clock.startsWith('20:'))
  await page.screenshot({ path: '.checks/night-drive.jpg' })
  // Recovered in a clear lane. Verify the real frame loop passes wetness to
  // both the brake model and the traffic planner.
  await page.keyboard.down('Space')
  const wetStop = await page.evaluate(() => {
    const { p, ai, render } = window.demo
    p.v = 8
    render(120)
    return {
      v: p.v,
      grade: p.grade,
      limited: p.gripLimited,
      pace: Math.max(...ai.cars.map((c) => c.target / c.max)),
    }
  })
  await page.keyboard.up('Space')
  const levelSpeed = wetStop.v + 0.12 * 9.81 * Math.sin(Math.atan(wetStop.grade))
  assert(wetStop.limited && levelSpeed > 7.36 && levelSpeed < 7.44)
  assert(wetStop.pace > 0.65 && wetStop.pace < 0.71)
  await page.screenshot({ path: '.checks/wet-braking.jpg' })
  await page.keyboard.press('l')
  await page.keyboard.press('j')
  await page.keyboard.press('g')
  await page.evaluate(() => window.demo.render())
  const fog = await climate()
  assert.equal(fog.name, 'Fog')
  assert(await page.evaluate(() => window.demo.ai.cars.every((c) => c.target <= 0.61 * c.max)))
  assert.equal(fog.speed, 'Off')
  assert(!fog.lights && fog.autoLights)
  await page.getByRole('button', { name: 'Time and weather' }).click()
  await page.evaluate(() => window.demo.render(30000))
  assert.deepEqual(await climate(), fog)
  await page.getByRole('button', { name: 'Dusk' }).click()
  await page.evaluate(() => window.demo.render())
  assert((await climate()).clock.startsWith('18:'))
  console.log('Weather and clock checks passed')
  const balance = await page.evaluate(() => {
    const { p, ai, job, render } = window.demo
    const balance = job.earnings
    Object.assign(ai.people[0], {
      x: p.x + Math.sin(p.a) * 4.34,
      z: p.z - Math.cos(p.a) * 4.34,
      a: p.a,
      wait: 10,
    })
    p.v = 4
    render()
    return balance
  })
  assert(await page.getByRole('alertdialog').isVisible())
  await page.screenshot({ path: '.checks/penalty.jpg' })
  await page.keyboard.press('Escape')
  assert(await page.getByRole('alertdialog').isVisible())
  await page.getByRole('button', { name: 'Start a new job' }).click()
  assert(!(await page.locator('#overlay').isVisible()))
  assert.equal(await page.evaluate(() => window.demo.job.earnings), balance - 250)
  assert.deepEqual(errors, [])
  console.log('Complete')
} finally {
  await browser.close()
}

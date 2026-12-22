// README pictures, from the running production build: node scripts/shots.mjs http://127.0.0.1:4173
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ args: ['--mute-audio'] })
const open = async (hash, height = 860) => {
  const page = await browser.newPage({ viewport: { width: 1440, height }, deviceScaleFactor: 2 })
  await page.clock.install()
  await page.goto(`${base}/#/${hash}`)
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page
}
const gap = await open('gap')
await gap.screenshot({ path: 'docs/gap.png' })

const drill = await open('practice?team=sen-otters&round=2d264934')
await drill.keyboard.press('Enter')
await drill.clock.runFor(15000)
await drill.keyboard.press('c')
await drill.clock.runFor(700)
await drill.screenshot({ path: 'docs/practice.png' })
await drill.keyboard.press('c')
await drill.clock.runFor(8000)
await drill.locator('.reveal').waitFor()
await drill.mouse.click(1420, 700)
await drill.clock.runFor(1500)
await new Promise((done) => setTimeout(done, 1200)) // the marker circles are drawn by CSS, outside the page clock
await drill.screenshot({ path: 'docs/reveal.png' })

const set = await open('practice?team=sen-otters&seed=first&size=10')
for (let i = 0; i < 10; i++) {
  await set.getByRole('button', { name: 'Play the round' }).waitFor()
  await set.keyboard.press('Enter')
  await set.clock.runFor(9000)
  await set.keyboard.press(i % 3 ? 'a' : 'c')
  if (i % 2) await set.keyboard.press(i % 3 ? 'a' : 'c')
  await set.clock.runFor(40000)
  await set.getByRole('button', { name: /Next round|See the set/ }).click()
}
await set.getByRole('heading', { level: 1 }).waitFor()
await set.screenshot({ path: '.cache/finish.png' })

const scout = await open('scout?team=sen-otters')
await scout.getByLabel('Map').selectOption('split')
await scout.screenshot({ path: 'docs/scout.png' })

const team = await open('team', 1180)
await team.getByRole('button', { name: 'See it with example results' }).click()
await team.screenshot({ path: 'docs/team.png' })
await browser.close()

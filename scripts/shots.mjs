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
  await page.waitForLoadState('networkidle')
  return page
}
/** The marker circles are drawn by CSS, outside the page clock. */
const settle = () => new Promise((done) => setTimeout(done, 1200))

const gap = async () => {
  const page = await open('gap')
  const box = await page.locator('.arriving').boundingBox()
  await page.screenshot({ path: 'docs/gap.png', fullPage: true, clip: { x: 0, y: box.y - 30, width: 1440, height: box.height + 60 } })
}
const drill = async () => {
  const page = await open('practice?team=sen-otters&round=2d264934')
  await page.keyboard.press('Enter')
  await page.clock.runFor(15000)
  await page.keyboard.press('c')
  await page.clock.runFor(700)
  await page.screenshot({ path: 'docs/practice.png' })
  await page.keyboard.press('c')
  await page.clock.runFor(8000)
  await page.locator('.reveal').waitFor()
  await page.mouse.click(1420, 700)
  await page.clock.runFor(1500)
  await settle()
  await page.screenshot({ path: 'docs/reveal.png' })
}
const scout = async () => {
  const page = await open('scout?team=sen-otters&side=defence&map=haven', 1290)
  await page.screenshot({ path: 'docs/scout.png' })
}
const team = async () => {
  const page = await open('team', 1180)
  await page.locator('.example-note').waitFor()
  await page.screenshot({ path: 'docs/team.png' })
}
await Promise.all([gap(), drill(), scout(), team()])
await browser.close()

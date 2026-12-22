// Screens of the running app. node scripts/.shot.mjs <base> <outdir> [round ids...]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const [base, out, ...ids] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--mute-audio'] })
const open = async (w = 1440, h = 900) => {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  p.setDefaultTimeout(9000)
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('console', m.text()))
  p.on('pageerror', (e) => console.log('pageerror', e.message))
  return p
}
const page = async (path, name, wait, full = false, w, h) => {
  const p = await open(w, h)
  await p.goto(`${base}/#/${path}`); await p.waitForSelector(wait); await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: full })
}
const round = async ([team, id, site, wait]) => {
  const p = await open()
  await p.goto(`${base}/#/practice?team=${team}&round=${id}`); await p.waitForSelector('.brief'); await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: `${out}/${id}-ready.png` })
  await p.keyboard.press('Enter'); await p.waitForTimeout(Number(wait) * 1000)
  await p.keyboard.press(site); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${id}-live.png` })
  await p.keyboard.press(site); await p.waitForSelector('.reveal', { timeout: 20000 }); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${id}-reveal.png` })
}
await Promise.all([page('gap', 'gap', '.gap-chart svg', true), page('gap', 'gap-phone', '.gap-chart svg', true, 390, 844), page('practice', 'choose', '.maps'), ...ids.map((x) => round(x.split(':')))])
await b.close()

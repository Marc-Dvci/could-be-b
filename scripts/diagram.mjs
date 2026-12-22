// Renders docs/architecture.svg to docs/architecture.png at 2x, in the app's own font: node scripts/diagram.mjs [extra.png 2400x1600]
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const svg = readFileSync(join(root, 'docs/architecture.svg'), 'utf8')
const font = `data:font/woff2;base64,${readFileSync(join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2')).toString('base64')}`
const style = `@font-face { font-family: 'Archivo Variable'; src: url('${font}') format('woff2'); font-weight: 100 900; }
  html, body { margin: 0; background: #fff; }`
const browser = await chromium.launch()

const render = async (path, width, height, scale, size = 900) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  await page.setContent(`<style>${style} main { width: ${width}px; height: ${height}px; display: grid; place-items: center; } svg { width: ${size}px; height: auto; }</style><main>${svg}</main>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path })
}
await render(join(root, 'docs/architecture.png'), 900, 600, 2)
if (process.argv[2]) await render(process.argv[2], 1200, 800, 2, 1120)
await browser.close()

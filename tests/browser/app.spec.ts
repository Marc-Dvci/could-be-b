import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ROUND = '/#/practice?team=sen-otters&round=cab7713a' // Pearl, A is hit 14 seconds after it becomes clear

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') })
  page.on('pageerror', (e) => { throw e })
})

/** Playwright's clock drives the round, so half a minute of play takes no real time. */
const play = (page: Page, seconds: number) => page.clock.runFor(seconds * 1000)

async function start(page: Page) {
  await expect(page.getByRole('button', { name: 'Play the round' })).toBeVisible()
  await page.keyboard.press('Enter')
}

test('the first page opens on the finding and leads to practice', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The clues gave the site away 58 times. Cloud9 GC had most of its team there for 23.')
  await page.getByRole('link', { name: 'Practise SEN Otters' }).click()
  await expect(page.getByText('Round 1 of 10')).toBeVisible()
})

test('a line of the chart opens the round it stands for', async ({ page }) => {
  await page.goto('/')
  await page.locator('.wait.can rect').first().click()
  await expect(page.getByText('Round 1 of 1')).toBeVisible()
})

test('attackers stay hidden until the round is over', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  await play(page, 10)
  await expect(page.locator('.player.us').first()).toBeVisible()
  await expect(page.locator('.player.them, .route')).toHaveCount(0)
  await play(page, 25)
  await expect(page.locator('.player.them').first()).toBeVisible()
})

test('a key once says could be, twice says it’s, and the reveal judges the call', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  await play(page, 8)
  await expect(page.getByRole('list', { name: 'What your team noticed' }).getByRole('listitem').first()).toBeVisible()
  await page.keyboard.press('a')
  await expect(page.locator('.call.could')).toContainText('Could be A')
  await page.keyboard.press('a')
  await expect(page.locator('.call.its')).toContainText('It’s A')
  await play(page, 10)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('In time.')
  await expect(page.getByRole('heading', { name: /What gave A away, 14.0 s before the hit/ })).toBeVisible()
})

test('the wrong site and silence are both named plainly', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  await play(page, 5)
  await page.keyboard.press('b')
  await page.keyboard.press('b')
  await play(page, 20)
  await expect(page.locator('.reveal')).toContainText('They went A.')
  await expect(page.locator('.reveal')).toContainText('“It’s B” sent the team the wrong way.')
  await page.reload()
  await start(page)
  await play(page, 25)
  await expect(page.locator('.reveal')).toContainText('You did not make a call.')
})

test('a clue in the reveal takes the board back to its moment', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  await play(page, 25)
  const before = await page.getByLabel('Round clock').textContent()
  await page.locator('.worth button').first().click()
  await expect(page.locator('.focus')).toBeVisible()
  expect(await page.getByLabel('Round clock').textContent()).not.toBe(before)
})

test('a finished set travels to the coach in a link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/practice?team=sen-otters&seed=first&size=2')
  for (const name of ['Next round', 'See the set']) {
    await start(page)
    await play(page, 6)
    await page.keyboard.press('a')
    await play(page, 40)
    await page.getByRole('button', { name }).click()
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^[0-2] of 2 right/)
  await page.getByLabel('Your name').fill('Marina')
  await page.getByRole('button', { name: 'Copy the link for your coach' }).click()
  await expect(page.getByRole('status')).toHaveText('Link copied. Send it to your coach.')
  const url = await page.evaluate(() => navigator.clipboard.readText())
  await page.evaluate(() => localStorage.clear())
  await page.goto('about:blank')
  await page.goto(url)
  await expect(page.getByRole('row', { name: /Marina/ })).toBeVisible()
})

test('a pasted link that holds nothing is refused', async ({ page }) => {
  await page.goto('/#/team')
  await page.getByLabel('Result links').fill('https://example.test/nothing')
  await page.getByRole('button', { name: 'Add results' }).click()
  await expect(page.getByRole('status')).toHaveText('That link does not hold a result.')
})

const PAGES = { gap: '/', choose: '/#/practice', ready: ROUND, team: '/#/team' }
for (const [name, url] of Object.entries(PAGES)) {
  test(`the ${name} page has no accessibility violations`, async ({ page }) => {
    await page.goto(url)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (name === 'team') await page.getByRole('button', { name: 'See it with example results' }).click()
    await page.clock.resume()
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
  })
}

test('the reveal has no accessibility violations', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  await play(page, 25)
  await expect(page.locator('.reveal')).toBeVisible()
  await page.clock.resume()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
})

test('a phone shows every page without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const url of Object.values(PAGES)) {
    await page.goto(url)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
})

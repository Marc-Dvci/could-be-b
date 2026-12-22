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

test('one link gives the whole team the same rounds', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/practice')
  await page.getByRole('button', { name: 'Copy the link for your team' }).click()
  await expect(page.getByRole('status')).toHaveText('Link copied. Everyone who opens it gets the same rounds.')
  const url = await page.evaluate(() => navigator.clipboard.readText())
  const seen: (string | null)[] = []
  while (seen.length < 4) {
    await page.goto('about:blank')
    await page.goto(url)
    seen.push(await page.locator('.drill-head').textContent(), await page.locator('.board').getAttribute('aria-label'))
  }
  expect(seen.slice(0, 2)).toEqual(seen.slice(2))
})

test('a reload in the middle of a set goes on from the same round', async ({ page }) => {
  await page.goto('/#/practice?team=sen-otters&seed=first&size=3')
  await start(page)
  await play(page, 45)
  await page.getByRole('button', { name: 'Next round' }).click()
  await expect(page.getByText('Round 2 of 3')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Round 2 of 3')).toBeVisible()
})

test('the round can be watched back with everybody on the board', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  await play(page, 25)
  const arrival = await page.getByLabel('Round clock').textContent()
  await page.getByRole('button', { name: 'Watch it back' }).click()
  await play(page, 1)
  expect(await page.getByLabel('Round clock').textContent()).not.toBe(arrival)
  await expect(page.locator('.player.them').first()).toBeVisible()
  await play(page, 20)
  await expect(page.getByLabel('Round clock')).toHaveText(arrival!)
  await expect(page.getByRole('button', { name: 'Watch it back' })).toBeVisible()
})

test('the coach gets the rounds most players missed, ready to open', async ({ page }) => {
  await page.goto('/#/team')
  await page.getByRole('button', { name: 'See it with example results' }).click()
  const list = page.getByRole('region', { name: 'Go over these together' }).getByRole('listitem')
  await expect(list).toHaveCount(5)
  await expect(list.first()).toContainText('All 5 missed it')
  await list.first().getByRole('link', { name: /Play it/ }).click()
  await expect(page.getByText('Round 1 of 1')).toBeVisible()
})

test('a pasted link that holds nothing is refused', async ({ page }) => {
  await page.goto('/#/team')
  await page.getByLabel('Result links').fill('https://example.test/nothing')
  await page.getByRole('button', { name: 'Add results' }).click()
  await expect(page.getByRole('status')).toHaveText('That link does not hold a result.')
})

test('a good link among bad ones is filed, and the bad one stays in the box', async ({ page }) => {
  const code = Buffer.from(JSON.stringify([1, 'Marina', 'SEN Otters', '2026-12-22', [['x1', 'steps', 0, 1, 8.5, 1, 0]]])).toString('base64url')
  await page.goto('/#/team')
  await page.getByLabel('Result links').fill(`https://example.test/#r=${code} https://example.test/nothing`)
  await page.getByRole('button', { name: 'Add results' }).click()
  await expect(page.getByRole('status')).toHaveText('Added Marina. 1 link left in the box: no result inside.')
  await expect(page.getByLabel('Result links')).toHaveValue('https://example.test/nothing')
})

test('the scout page ties every count and every mark to a round', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Running steps gave SEN Otters away most.')
  const counts = await page.locator('.ways li b').allTextContents()
  expect(counts.reduce((n, c) => n + Number(c.split(' of ')[0]), 0)).toBe(14)
  await page.getByLabel('Map').selectOption('split')
  await page.getByRole('button', { name: 'A', exact: true }).click()
  const mark = page.getByRole('button', { name: /before the hit on A$/ }).first()
  await mark.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.gap-read')).toContainText(/before the hit on A\. Play this round/)
  await page.getByRole('link', { name: 'Play this round' }).click()
  await expect(page.getByText('SEN Otters attack Split')).toBeVisible()
})

test('every mark on every scouting map can be clicked', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters')
  const maps = page.getByLabel('Map')
  for (const key of await maps.locator('option').evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))) {
    await maps.selectOption(key)
    const marks = page.locator('.cast')
    for (let i = 0; i < (await marks.count()); i++) {
      await marks.nth(i).click({ timeout: 2000 })
      await expect(marks.nth(i)).toHaveAttribute('aria-pressed', 'true')
    }
  }
})

test('the arrow keys read every attack of the chart, playable or not', async ({ page }) => {
  await page.goto('/')
  await page.locator('.gap-chart > svg').focus()
  const read = new Set<string | null>()
  for (let i = 0; i < 58; i++) {
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('.wait').nth(i)).toHaveClass(/over/)
    read.add(await page.locator('.gap-read').textContent())
  }
  expect(read.size).toBeGreaterThan(50)
})

test('the slider says the chances of the moment it stands on', async ({ page }) => {
  await page.goto('/#/practice?team=sen-otters&round=06961a18')
  await start(page)
  await play(page, 40)
  await page.getByLabel('Move through the round').fill('19')
  await expect(page.getByLabel('Move through the round')).toHaveAttribute('aria-valuetext', '22.9 seconds before they arrive. A 32%, B 68%')
})

test('two team pages open at once keep each other’s results', async ({ page, context }) => {
  const code = (name: string) => Buffer.from(JSON.stringify([1, name, 'SEN Otters', '2026-12-22', [['x1', 'steps', 0, 1, 8.5, 1, 0]]])).toString('base64url')
  const other = await context.newPage()
  for (const [p, name] of [[page, 'Marina'], [other, 'Theo']] as const) {
    await p.goto('/#/team')
    await p.getByLabel('Result links').waitFor()
    if (p === other) continue
    await p.getByLabel('Result links').fill(code(name))
    await p.getByRole('button', { name: 'Add results' }).click()
  }
  await expect(other.getByRole('rowheader', { name: 'Marina' })).toBeVisible()
  await other.getByLabel('Result links').fill(`${code('Theo')} ${code('Marina')}`)
  await other.getByRole('button', { name: 'Add results' }).click()
  await expect(other.getByRole('status')).toHaveText('Added Theo. Replaced Marina’s earlier result for the same rounds.')
  await expect(page.getByRole('rowheader')).toHaveText(['Marina', 'Theo'])
})

test('result links opened all at once are all kept', async ({ page, context }) => {
  const names = ['Ana', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal']
  const code = (name: string) => Buffer.from(JSON.stringify([1, name, 'SEN Otters', '2026-12-22', [['x1', 'steps', 0, 1, 8.5, 1, 0]]])).toString('base64url')
  const tabs = await Promise.all(names.map(() => context.newPage()))
  await Promise.all(tabs.map((tab, i) => tab.goto(`/#r=${code(names[i]!)}`)))
  await page.goto('/#/team')
  await expect(page.getByRole('rowheader')).toHaveCount(names.length)
  await page.reload()
  await expect(page.getByRole('rowheader')).toHaveCount(names.length)
})

test('enter on a menu link follows the link and does not start the round', async ({ page }) => {
  await page.goto(ROUND)
  await page.getByRole('button', { name: 'Play the round' }).waitFor()
  await page.getByRole('link', { name: 'The gap' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The clues gave the site away')
})

test('the keyboard opens a round from the chart', async ({ page }) => {
  await page.goto('/')
  const line = page.getByRole('link', { name: /^Play .* clear .* ahead$/ }).first()
  await line.focus()
  await expect(page.locator('.gap-read')).toContainText('Click to play it')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Round 1 of 1')).toBeVisible()
})

const PAGES = { gap: '/', scout: '/#/scout', choose: '/#/practice', ready: ROUND, team: '/#/team' }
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

test('a laptop screen shows the whole reveal, the chart included, without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 648 })
  await page.goto(ROUND)
  await start(page)
  await play(page, 40)
  await expect(page.locator('.strip')).toBeInViewport({ ratio: 1 })
  expect(await page.locator('.drill-side').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0)
})

test('a phone shows every page without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const url of Object.values(PAGES)) {
    await page.goto(url)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
})

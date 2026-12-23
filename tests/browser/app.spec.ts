import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ROUND = '/#/practice?team=sen-otters&round=cab7713a' // Pearl, A is hit 14 seconds after it becomes clear

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-22T10:00:01Z')) // time passes only when a test says so, however slow the machine
  page.on('pageerror', (e) => { throw e })
})

/** Playwright's clock drives the round, so half a minute of play takes no real time. */
const play = (page: Page, seconds: number) => page.clock.runFor(seconds * 1000)

async function start(page: Page) {
  await expect(page.getByRole('button', { name: 'Play the round' })).toBeVisible()
  await page.keyboard.press('Enter')
}

test('the first page says what the app does, shows the finding and leads to practice', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Scout what repeats. Practise what doesn’t.')
  await expect(page.locator('.split')).toContainText(/40%.*22%.*39%.*45%/)
  await expect(page.getByRole('img', { name: /the clues go from 56% to 88% right\. The share of living defenders who could still be on the site goes from 84% to 21%, and the share on it from 20% to 21%/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'The clues gave the site away 57 times. On average, 3.2 Cloud9 GC players could still get there. 0.8 did.' })).toBeVisible()
  await page.getByRole('link', { name: 'Practise SEN Otters' }).click()
  await expect(page.getByText('Round 1 of 10')).toBeVisible()
})

test('the first page plays a whole attack on a loop, and it can be paused', async ({ page }) => {
  await page.goto('/')
  const shown = page.locator('.preview')
  await expect(shown.getByText('ROSO GC attack Cloud9 GC, Pearl')).toBeVisible()
  await expect(shown.locator('.player.them')).toHaveCount(0)
  await play(page, 9)
  await expect(shown.locator('.now-heard')).toHaveText('It’s A')
  await play(page, 9)
  await expect(shown.locator('.now-heard')).toHaveText('They hit A. The clues said so 16.5 s before.')
  await expect(shown.locator('.way')).toHaveCount(3)
  await shown.getByRole('button', { name: 'Pause' }).click()
  await play(page, 10)
  await expect(shown.locator('.now-heard')).toContainText('They hit A.')
  await shown.getByRole('button', { name: 'Play' }).click()
  await play(page, 6)
  await expect(shown.locator('.player.them')).toHaveCount(0)
})

test('a visitor who asked for less motion gets the finished picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.preview .now-heard')).toContainText('They hit A.')
  await expect(page.locator('.preview').getByRole('button', { name: 'Play' })).toBeVisible()
})

test('a column of the chart opens the round it stands for', async ({ page }) => {
  await page.goto('/')
  await page.locator('.attack.can rect').first().click()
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('In time, and ahead of Ghost Gaming.')
  await expect(page.locator('.reveal')).toContainText('When the attack arrived, Ghost Gaming had one of its two living players on A.')
  await expect(page.locator('.way')).toHaveCount(3)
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
  await expect(page.locator('.reveal')).toContainText('You did not make a call. Called when the clues were enough, three players could have been there')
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
  await expect(page.locator('.example-note')).toContainText('Example results for five players.')
  const list = page.getByRole('region', { name: 'Go over these together' }).getByRole('listitem')
  await expect(list).toHaveCount(5)
  await expect(list.first()).toContainText('4 of 5 missed it')
  await list.first().getByRole('link', { name: /Play it/ }).click()
  await expect(page.getByText('Round 1 of 1')).toBeVisible()
})

test('a pasted link that holds nothing is refused', async ({ page }) => {
  await page.goto('/#/team')
  await page.getByLabel('Your players’ result links').fill('https://example.test/nothing')
  await page.getByRole('button', { name: 'Add results' }).click()
  await expect(page.getByRole('status')).toHaveText('That link does not hold a result.')
})

test('a good link among bad ones is filed, and the bad one stays in the box', async ({ page }) => {
  const code = Buffer.from(JSON.stringify([1, 'Marina', 'SEN Otters', '2026-12-22', [['x1', 'steps', 0, 1, 8.5, 1, 0]]])).toString('base64url')
  await page.goto('/#/team')
  await page.getByLabel('Your players’ result links').fill(`https://example.test/#r=${code} https://example.test/nothing`)
  await page.getByRole('button', { name: 'Add results' }).click()
  await expect(page.getByRole('status')).toHaveText('Added Marina. 1 link left in the box: no result inside.')
  await expect(page.getByLabel('Your players’ result links')).toHaveValue('https://example.test/nothing')
})

test('the scout page counts what an opponent repeats on attack, and opens a round with it', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&side=attack')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Running steps gave SEN Otters away most.')
  await expect(page.locator('.scout-head .lead')).toContainText('91 attacks on a site, 4 May to 2 September 2026. The clues gave 39 of them away')
  await expect(page.locator('.ways li').first()).toContainText('12 of 39')
  await page.getByLabel('Map').selectOption('haven')
  await page.getByRole('button', { name: 'C', exact: true }).click()
  await page.getByRole('button', { name: 'Omen Dark Cover from C Cubby: 5 of 8 attacks on C' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.gap-read')).toContainText('Omen Dark Cover from C Cubby: 5 of 8 attacks on C.')
  await page.goto('/#/scout?team=sen-otters&side=attack')
  await page.getByRole('link', { name: 'Practise running steps' }).click()
  await expect(page.getByText('Working on: running steps')).toBeVisible()
})

test('every way an attack gave itself away is listed, so the counts add up to the attacks', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&side=attack')
  await expect(page.locator('.ways li')).toHaveCount(9)
  const counts = await page.locator('.ways li > b').allTextContents()
  expect(counts.map((c) => Number(c.split(' of ')[0])).reduce((a, b) => a + b, 0)).toBe(39)
  expect(counts.every((c) => c.endsWith(' of 39'))).toBe(true)
})

test('every Operator carrier is named, and the page says how two in one round count', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&side=defence&map=haven')
  await expect(page.getByText('Carried in 33 of 171 rounds on defence: oasis 18 (Jett), battison 8 (Neon, Raze, Phoenix), invert 8 (Chamber), may2 1 (Omen). A round with two counts for both players.')).toBeVisible()
  await expect(page.locator('.stretch + .note')).toContainText('Each Operator counts, so a round with two counts twice.')
})

test('the scout page shows where an opponent sets up and holds the Operator', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&side=attack')
  await page.getByRole('button', { name: 'When they defend' }).click()
  await expect(page.getByRole('button', { name: 'When they defend' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Map').selectOption('haven')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('On Haven, go A. SEN Otters had a set-up near it in 6 of 58 rounds.')
  await page.locator('.ways .pick button').nth(1).click()
  await expect(page.locator('.gap-read')).toHaveText('Cypher Trapwire from C Window: 17 of 46 rounds.')
  await expect(page.locator('.cast.on')).toHaveCount(1)
  await page.getByRole('button', { name: 'Operator 0 to 20 s' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('SEN Otters held the Operator in front of the site 20 times out of 35 in the first 20 seconds, then 12 of 35.')
  await expect(page.getByRole('button', { name: 'Held from C Site in 5 of 16' })).toBeVisible()
})

test('the game plan says where to attack, what to clear first, what to expect elsewhere and whom to watch', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&map=haven')
  const plan = page.getByRole('region', { name: 'Game plan for Haven' })
  const lines = plan.locator('ol > li')
  await expect(lines).toHaveCount(5)
  await expect(lines.nth(0)).toContainText('Attack AA set-up near it in 6 of 58 rounds, 10%. All teams: 24%.Clear first: Cypher Trapwire from A Site 5 of 46 rounds')
  await expect(lines.nth(1)).toContainText('Expect a set-up at CIn 36 of 58 rounds, 62%.')
  await expect(lines.nth(1)).toContainText('Most often: Cypher Trapwire from C Site 26 of 46 rounds')
  await expect(lines.nth(2)).toContainText('B is set up oftenIn 20 of 58 rounds, 34%.Most often: Chamber Trademark from B Site 12 of 12 rounds')
  await expect(lines.nth(3)).toContainText('Watch their Jett and ChamberIn the rounds with an Operator, on every map: oasis on Jett had it in 18\u00a0of\u00a018, invert on Chamber had it in 8\u00a0of\u00a08.')
  await expect(page.locator('.site-letter.go')).toHaveText('A')
  await plan.getByRole('button', { name: 'Cypher Trapwire from C Site' }).click()
  await expect(page.locator('.gap-read')).toHaveText('Cypher Trapwire from C Site: 26 of 46 rounds.')
  await plan.getByRole('link', { name: 'Practise their attacks' }).click()
  await expect(page.getByText('Round 1 of 10')).toBeVisible()
})

test('a map with few rounds on defence has no plan, and your own team reads what others can plan', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&map=fracture')
  await expect(page.locator('.placed-board')).toBeVisible()
  await expect(page.locator('.plan, .site-letter.go')).toHaveCount(0)
  await page.goto('/#/scout?team=cloud9-gc')
  await expect(page.getByRole('heading', { name: 'The plan your opponent can make for Lotus' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No site is left open: A is set up least' })).toBeVisible()
  await expect(page.locator('.site-letter.go')).toHaveCount(0)
})

test('a coach can look at one agent’s set-ups, or one player with the Operator', async ({ page }) => {
  await page.goto('/#/scout?team=sen-otters&map=haven')
  await page.getByLabel('Agent').selectOption('Chamber')
  await expect(page.locator('.placed-board .cast')).toHaveCount(1)
  await expect(page.locator('.placed-board .cast')).toHaveAccessibleName('Chamber Trademark from B Site: 12 of 12 rounds')
  await page.locator('.plan').getByRole('button', { name: 'oasis' }).click()
  await expect(page.getByLabel('Player')).toHaveValue('oasis')
  await expect(page.locator('.scout-head h1')).toHaveText('oasis held the Operator in front of the site 12 times out of 18 in the first 20 seconds, then 8 of 18.')
  await expect(page.locator('.held-by h2')).toHaveText('oasis with the Operator, on every map')
  await page.getByLabel('Player').selectOption('')
  await expect(page.locator('.scout-head h1')).toContainText('SEN Otters held the Operator in front of the site 20 times out of 35')
})

test('the scout page follows its address, and never leaves an empty view open', async ({ page }) => {
  await page.goto('/#/scout?team=ab3-esports&side=defence&map=lotus')
  await page.getByRole('button', { name: 'Operator 0 to 20 s' }).click()
  await page.getByLabel('Map').selectOption('haven')
  await expect(page).toHaveURL(/map=haven/)
  await expect(page.getByRole('button', { name: 'Set-ups' })).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page.getByLabel('Map')).toHaveValue('lotus')
  await page.reload()
  await expect(page.getByLabel('Map')).toHaveValue('lotus')
})

test('a set filed by one player survives another set of theirs written by a second tab', async ({ page }) => {
  const link = (id: string) => `https://example.test/#r=${Buffer.from(JSON.stringify([1, 'Alex', 'SEN Otters', '2026-12-22', [[id, 'steps', 0, 1, 8.5, 1, 0]], 'one'])).toString('base64url')}`
  await page.goto('/#/team')
  await page.getByLabel('Your players’ result links').fill(link('x1'))
  await page.getByRole('button', { name: 'Add results' }).click()
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('could-be-b/1')!) as { results: { reps: { id: string }[] }[] }
    saved.results[0]!.reps[0]!.id = 'x2'
    const newValue = JSON.stringify(saved)
    localStorage.setItem('could-be-b/1', newValue)
    window.dispatchEvent(new StorageEvent('storage', { key: 'could-be-b/1', newValue }))
  })
  await expect(page.getByRole('row', { name: /Alex/ })).toContainText('2 of 2')
})

test('Cloud9 GC can scout itself, and every team opens', async ({ page }) => {
  await page.goto('/#/scout?team=cloud9-gc&side=defence')
  await expect(page.locator('.scout-head .lead')).toContainText('This is what your next opponent can count about you.')
  const team = page.locator('.scout-head select')
  const files = await team.locator('option').evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))
  expect(files).toHaveLength(64)
  for (const file of files) for (const side of ['attack', 'defence']) {
    await page.goto(`/#/scout?team=${file}&side=${side}`)
    await expect(team).toHaveValue(file)
    await expect(page.locator('.placed-board')).toBeVisible()
  }
})

test('every mark on every scouting map can be clicked', async ({ page }) => {
  for (const side of ['attack', 'defence']) {
    await page.goto(`/#/scout?team=sen-otters&side=${side}`)
    const maps = page.getByLabel('Map')
    for (const key of await maps.locator('option').evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))) {
      await maps.selectOption(key)
      const marks = page.locator('.cast')
      for (let i = 0; i < (await marks.count()); i++) {
        await marks.nth(i).locator('.disc').click({ timeout: 2000 })
        await expect(marks.nth(i)).toHaveAttribute('aria-pressed', 'true')
      }
    }
  }
})

test('teammates do not move on the live board until a clue places them', async ({ page }) => {
  await page.goto(ROUND)
  await start(page)
  const spots = () => page.locator('.player.us').evaluateAll((all) => all.map((g) => g.getAttribute('transform')))
  const marks = () => page.locator('.board .clue').evaluateAll((all) => all.map((g) => g.getAttribute('transform')))
  const posts = await spots()
  for (let i = 0; i < 8; i++) {
    await play(page, 2)
    if (await page.locator('.reveal').count()) break
    const seen = await marks()
    for (const at of await spots()) expect([...posts, ...seen]).toContain(at)
  }
})

test('the same call every round is right four times in ten at most', async ({ page }) => {
  await page.goto('/#/practice?team=sen-otters&seed=first')
  for (let i = 0; i < 10; i++) {
    await start(page)
    await play(page, 0.1)
    await page.keyboard.press('a')
    await page.keyboard.press('a')
    await play(page, 10)
    await page.getByRole('button', { name: i < 9 ? 'Next round' : 'See the set' }).click()
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^4 of 10 right, 4 in time/)
  await expect(page.locator('.finish .lead')).toContainText('4 came before the clues, so count them as guesses.')
})

test('a result needs a name before it can be sent', async ({ page }) => {
  await page.goto('/#/practice?team=sen-otters&seed=first&size=1')
  await start(page)
  await play(page, 45)
  await page.getByRole('button', { name: 'See the set' }).click()
  await page.getByRole('button', { name: 'Copy the link for your coach' }).click()
  await expect(page.getByRole('status')).toHaveText('Write your name first, so your coach knows whose result it is.')
})

test('two players with the same name stay two players', async ({ page }) => {
  const code = (from: string) => Buffer.from(JSON.stringify([1, 'Alex', 'SEN Otters', '2026-12-22', [['x1', 'steps', 0, 1, 8.5, 1, 0]], from])).toString('base64url')
  await page.goto('/#/team')
  await page.getByLabel('Your players’ result links').fill(`<https://example.test/#r=${code('aa')}>, https://example.test/#r=${code('bb')}.`)
  await page.getByRole('button', { name: 'Add results' }).click()
  await expect(page.getByRole('status')).toHaveText('Added Alex. Added Alex (2).')
  await expect(page.getByRole('row', { name: /Alex/ })).toHaveCount(2)
})

test('the arrow keys read every attack of the chart, playable or not', async ({ page }) => {
  await page.goto('/')
  await page.locator('.attacks').focus()
  const read = new Set<string | null>()
  for (let i = 0; i < 57; i++) {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.attack').nth(i)).toHaveClass(/over/)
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
    await p.getByLabel('Your players’ result links').waitFor()
    if (p === other) continue
    await p.getByLabel('Your players’ result links').fill(code(name))
    await p.getByRole('button', { name: 'Add results' }).click()
  }
  await expect(other.getByRole('rowheader', { name: 'Marina' })).toBeVisible()
  await other.getByLabel('Your players’ result links').fill(`${code('Theo')} ${code('Marina')}`)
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
  await page.getByRole('link', { name: 'Scout', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('On Haven, go A.')
})

test('the keyboard opens a round from the chart', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /^Play .* clear .* ahead$/ }).first().focus()
  await expect(page.locator('.gap-read')).toContainText('Click to play it')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Round 1 of 1')).toBeVisible()
})

const PAGES = { gap: '/', scout: '/#/scout', scoutAttack: '/#/scout?side=attack', choose: '/#/practice', ready: ROUND, team: '/#/team' }
for (const [name, url] of Object.entries(PAGES)) {
  test(`the ${name} page has no accessibility violations`, async ({ page }) => {
    await page.goto(url)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (name === 'team') await expect(page.locator('.example-note')).toBeVisible()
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

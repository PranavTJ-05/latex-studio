import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
test('desktop geometry, commands, editing and real PDF', { timeout: 140000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-desktop-')),
    port = String(25000 + Math.floor(Math.random() * 10000))
  const server = spawn(process.execPath, ['server.ts'], {
    env: {
      ...process.env,
      STUDIO_HOME: dir,
      STUDIO_DOWNLOADS: dir,
      STUDIO_SAMPLE: '1',
      STUDIO_PORT: port,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => {
    server.kill()
    rmSync(dir, { recursive: true, force: true })
  })
  await once(server.stdout, 'data')
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] })
  t.after(() => browser.close())
  const p = await browser.newPage({ viewport: { width: 1288, height: 897 } })
  const errors: string[] = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  p.setDefaultTimeout(5000)
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const input = (name: string) => p.getByLabel(name, { exact: true })
  const menu = (name: string) => p.getByRole('menuitem', { name, exact: true })
  const esc = () => p.keyboard.press('Escape')
  // Calibrate the retained compact dark theme against the v2 reference.
  await p.addInitScript(() => {
    localStorage.studioAppearance = 'Dark'
  })
  await p.goto('http://127.0.0.1:' + port)
  await p.locator('.textLayer span').first().waitFor({ timeout: 30000 })
  await p.evaluate(() => document.fonts.ready)
  const geometry: Record<string, number[]> = {
    '.projectHead': [0, 0, 1288, 40],
    '.rail': [0, 40, 40, 857],
    '.sidebarHost': [40, 40, 186, 857],
    '.horizontal': [40, 466, 186, 6],
    '.explorerHandle': [226, 40, 7, 857],
    '.docTabs': [233, 40, 524, 36],
    '.editorTools': [233, 76, 524, 33],
    '.editor': [233, 109, 524, 788],
    '.pdfHandle': [757, 40, 7, 857],
    '.pdfTools': [764, 40, 524, 32],
    '.paper': [764, 72, 524, 825],
  }
  async function check(selector: string, expected: number[]) {
    const { x, y, width, height } = (await p.locator(selector).boundingBox())!
    assert.ok(
      [x, y, width, height].every((v, i) => Math.abs(v - expected[i]) <= 2),
      selector + ' ' + [x, y, width, height],
    )
  }
  for (const [s, expected] of Object.entries(geometry)) await check(s, expected)
  assert.equal(await p.evaluate(() => document.body.scrollHeight), 897)
  assert.equal(await p.locator('.logs sup').innerText(), '1')
  assert.equal(await p.locator('.outlineRows .chosen').innerText(), 'Projects')
  assert.ok(
    await p.locator('.paper').evaluate((el) => el.scrollWidth > el.clientWidth && el.scrollTop > 0),
  )
  assert.ok(await p.locator('.editorTools').evaluate((el) => el.scrollWidth === el.clientWidth))
  for (const name of ['File', 'Edit', 'Insert', 'View', 'Format', 'Help', 'Layout', 'Project options']) {
    await input(name).click()
    await p.getByRole('menu').waitFor()
    await p.keyboard.press('ArrowDown')
    await esc()
  }
  await btn('File').focus()
  await p.keyboard.press('Enter')
  await p.getByRole('menu').waitFor()
  await p.waitForTimeout(120)
  await p.keyboard.press('End')
  await p.waitForTimeout(100)
  await p.keyboard.press('Enter')
  await p.locator('.settingsBox').waitFor()
  await check('.settingsBox', [164, 29, 960, 560])
  for (const tab of [
    'Editor',
    'Spelling and language',
    'Appearance',
    'Project notifications',
    'Account settings',
    'Subscription',
    'References',
    'Compiler',
  ])
    await p.locator('.settingsBox').getByRole('button', { name: tab, exact: true }).click()
  await input('Auto compile').click()
  await esc()
  await btn('Compile options').click()
  assert.equal(await menu('Auto compile').locator('svg').count(), 0)
  await menu('Auto compile').click()
  await p.getByTitle('Settings', { exact: true }).click()
  await btn('Compiler').click()
  assert.equal(await input('Auto compile').getAttribute('aria-checked'), 'true')
  await input('Auto compile').click()
  await esc()
  for (const [selector, x, y] of [
    ['.explorerHandle .divider', 20, 0],
    ['.horizontal', 0, 20],
    ['.pdfHandle .divider', -20, 0],
  ] as const) {
    const el = p.locator(selector),
      a = (await el.boundingBox())!
    const start = [a.x + 4, a.y + 3]
    await p.mouse.move(start[0], start[1])
    await p.mouse.down()
    await p.mouse.move(start[0] + x, start[1] + y)
    await p.mouse.up()
    const b = (await el.boundingBox())!
    assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 12, selector)
  }
  await btn('Hide explorer').click()
  await p.getByRole('tab', { name: 'File tree' }).click()
  await btn('Hide PDF').click()
  await btn('Layout').click()
  await menu('Split view').click()
  for (const tab of [
    'Project search',
    'Integrations',
    'Review panel',
    'Chat',
    'AI assistant',
    'File tree',
  ]) {
    await p.getByRole('tab', { name: tab }).click()
    if (tab === 'Chat') {
      await input('Message').fill('Local note')
      await btn('Send').click()
      await p.getByText('Local note', { exact: true }).first().waitFor()
    }
    if (tab === 'AI assistant') {
      await btn('Move to the right').click()
      await btn('Move to the left').click()
    }
    if (tab === 'Project search') {
      await input('Search all project files').fill('Summary')
      await btn('Search').click()
      await p.locator('.match').first().waitFor()
      assert.equal(await p.locator('.sideScroll strong').count(), 4)
    }
  }
  await btn('Find').click()
  await p.locator('.cm-search').waitFor()
  await esc()
  await btn('Invert PDF preview colors').click()
  assert.ok(await p.locator('.paper.inverted').count())
  assert.equal(await p.locator('.editor').evaluate((el) => getComputedStyle(el).filter), 'none')
  await btn('PDF zoom').click()
  await menu('75%').click()
  await btn('More PDF controls').click()
  assert.ok(await p.getByRole('menu').getByTitle('Previous page').isDisabled())
  assert.ok(await p.getByRole('menu').getByTitle('Next page').isDisabled())
  await esc()
  const forward = p.waitForResponse((r) => r.url().endsWith('/api/sync'), { timeout: 15000 })
  await btn('Locate line in PDF').click()
  assert.match((await (await forward).json()).logs, /Page:1/)
  const backward = p.waitForResponse((r) => r.url().endsWith('/api/sync'), { timeout: 15000 })
  await btn('Locate source').click()
  assert.match((await (await backward).json()).logs, /Line:/)
  const cm = p.locator('.cm-content')
  await cm.click()
  await p.keyboard.press('Control+Home')
  await p.keyboard.insertText('% unique edit\n')
  const first = p.locator('.docTabs button').first()
  await p.locator('.docTabs').getByText('sde-role', { exact: true }).click()
  await p.locator('.docTabs .current').getByText('sde-role', { exact: true }).waitFor()
  await first.click()
  await p.getByText('% unique edit', { exact: true }).waitFor()
  await btn('Undo').click()
  await p.getByText('% unique edit', { exact: true }).waitFor({ state: 'hidden' })
  const before = await cm.innerText()
  await btn('Visual').click()
  await btn('Code').click()
  assert.equal(await cm.innerText(), before)
  await p.keyboard.press('Control+Home')
  await p.getByRole('tab', { name: 'Review panel' }).click()
  await input('Comment').fill('Check the heading')
  await btn('Post').click()
  await btn('Resolve').click()
  await btn('Reopen').waitFor()
  await p.getByRole('tab', { name: 'File tree' }).click()
  await p.locator('.fileLabel').getByText('main', { exact: true }).dblclick()
  await input('Rename file').fill('Draft')
  await input('Rename file').press('Enter')
  await p.locator('.docTabs').getByText('Draft', { exact: true }).waitFor()
  await btn('Download PDF').click()
  await p.getByText(/Saved to .*Draft.pdf/).waitFor({ timeout: 20000 })
  assert.deepEqual(errors, [])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('light and dark modes follow the user between projects without changing PDF colors', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'theme-'))
  const port = String(47000 + Math.floor(Math.random() * 5000))
  const env = { ...process.env, STUDIO_HOME: dir, STUDIO_DOWNLOADS: dir, STUDIO_PORT: port }
  const server = spawn(process.execPath, ['server.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => {
    server.kill()
    rmSync(dir, { recursive: true, force: true })
  })
  await once(server.stdout, 'data')
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1400, height: 880 } })
  const url = 'http://127.0.0.1:' + port
  await page.goto(url)
  await page.locator('.textLayer span').first().waitFor()
  const color = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor)
  const light = await color('.editor')
  const toggle = (mode: string) => page.getByTitle('Switch to ' + mode + ' theme').click()
  await toggle('dark')
  const dark = await color('.editor')
  assert.notEqual(light, dark)
  assert.equal(await color('.projectHead'), dark)
  assert.equal(await page.locator('.sheet').evaluate((e) => getComputedStyle(e).filter), 'none')
  if (process.env.STUDIO_CAPTURE_THEMES) {
    await page.waitForTimeout(800)
    await page.screenshot({ path: 'artifacts/classic-dark.png' })
  }
  await page.reload()
  await page.locator('.editor').waitFor()
  assert.equal(await color('.editor'), dark)
  await page.getByTitle('Settings', { exact: true }).click()
  await page.getByRole('button', { name: 'Appearance' }).click()
  assert.equal(await page.getByLabel('Overall theme').inputValue(), 'Dark')
  await page.getByLabel('Overall theme').selectOption('Light')
  assert.equal(await color('.editor'), light)
  await page.keyboard.press('Escape')
  await page.getByTitle('All projects').click()
  await toggle('dark')
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByPlaceholder('My resume').fill('Theme test')
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.locator('.editor').waitFor()
  assert.equal(await color('.editor'), dark)
  await toggle('light')
  assert.equal(await color('.editor'), light)
  await page.locator('.paper canvas').first().waitFor()
  if (process.env.STUDIO_CAPTURE_THEMES) {
    await page.waitForTimeout(800)
    await page.screenshot({ path: 'artifacts/classic-light.png' })
  }
})

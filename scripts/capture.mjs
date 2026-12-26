import { chromium } from 'playwright'
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 1288, height: 897 } })
p.on('pageerror', (e) => console.log(e.message, e.stack?.slice(0, 420)))
p.on('console', (m) => {
  if (m.type() !== 'debug') console.log(m.text().slice(0, 220))
})
await p.goto('http://127.0.0.1:4390')
await p
  .locator('.textLayer span')
  .first()
  .waitFor({ timeout: 20000 })
  .catch(() => {})
await p.waitForTimeout(1100)
await p.screenshot({ path: 'artifacts/workspace.png' })
console.log(
  await p.evaluate(() =>
    Object.fromEntries(
      [
        '.projectHead',
        '.rail',
        '.sidebarHost',
        '.horizontal',
        '.explorerHandle',
        '.docTabs',
        '.editorTools',
        '.editor',
        '.pdfHandle',
        '.pdfTools',
        '.paper',
        '.cm-gutters',
        '.cm-line',
        '.syncBtns',
        '.entry',
        '.visualToggle',
        '.editorTools>button:last-of-type',
        '.fileRow',
      ].map((k) => {
        const e = document.querySelector(k)
        if (!e) return [k, null]
        const { x, y, width, height } = e.getBoundingClientRect()
        return [k, [x, y, width, height, e.scrollWidth, e.scrollHeight]]
      }),
    ),
  ),
)
await p.getByTitle('Settings', { exact: true }).click()
await p.waitForTimeout(200)
await p.screenshot({ path: 'artifacts/settings.png' })
await b.close()

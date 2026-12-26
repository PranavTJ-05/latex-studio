import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { chromium } from 'playwright'
import { zipSync } from 'fflate'
test('end-to-end editor, isolated TeX builds, MCP and downloads', { timeout: 180000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'))
  const port = String(12500 + Math.floor(Math.random() * 10000)),
    url = 'http://127.0.0.1:' + port
  const env = { ...process.env, STUDIO_HOME: dir, STUDIO_DOWNLOADS: dir, STUDIO_PORT: port }
  const server = spawn(process.execPath, ['server.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => {
    server.kill()
    rmSync(dir, { recursive: true, force: true })
  })
  await once(server.stdout, 'data')
  const client = new Client({ name: 'studio-check', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['mcp.ts'],
      env: env as Record<string, string>,
    }),
  )
  t.after(() => client.close())
  const tool = async (name: string, args: any = {}) => {
    const r = await client.callTool({ name, arguments: args })
    const value = JSON.parse((r.content as any)[0].text)
    if (r.isError) throw Error(value.error || value.logs)
    return value
  }
  const api = async (op: string, data: any) => {
    const r = await fetch(url + '/api/' + op, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    return await r.json()
  }
  const [{ id }] = await tool('list_projects')
  const path = 'main.tex'
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] })
  t.after(() => browser.close())
  const p = await browser.newPage()
  p.setDefaultTimeout(15000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url)
  await p.locator('.paper canvas').waitFor()
  await p.getByTitle('Download PDF', { exact: true }).click()
  await p.locator('.notice').waitFor()
  const pdf = (await p.locator('.notice').innerText()).replace('Saved to ', '')
  assert.equal(readFileSync(pdf).subarray(0, 4).toString(), '%PDF')
  assert.equal(pdf, join(dir, 'main.pdf'))
  assert.deepEqual(
    await api('spelling', { language: 'English (American)', words: ['butterfly', 'foobarrss'] }),
    ['foobarrss'],
  )
  assert.notEqual((await tool('export_pdf', { id })).file, pdf)
  const original = await tool('read_file', { id, path })
  const edited = await tool('edit_file', {
    id,
    path,
    rev: original.rev,
    before: 'Alex Morgan',
    after: 'Example User',
  })
  await p.getByText('Example User', { exact: false }).first().waitFor()
  await assert.rejects(tool('write_file', { id, path, content: 'lost', rev: original.rev }), /conflict/)
  await p.locator('.cm-content').click()
  await p.keyboard.press('Control+Home')
  await p.keyboard.insertText('% Local change\n')
  await p.waitForTimeout(900)
  const local = await tool('read_file', { id, path })
  assert.match(local.content, /Local change/)
  assert.notEqual(local.rev, edited.rev)
  await tool('write_file', {
    id,
    path,
    rev: local.rev,
    content: '\\documentclass{article}\n\\begin{document}\n\\badcommand\n\\end{document}',
  })
  await p.getByTitle('Compile (Ctrl+Enter)').click()
  await p.locator('pre').waitFor()
  assert.match(await p.locator('pre').innerText(), /Undefined control sequence/)
  assert.equal(await p.locator('.paper canvas').count(), 1)
  assert.ok(await p.locator('.result').count())
  await p.keyboard.press('Escape')
  const current = await tool('read_file', { id, path })
  await tool('restore_revision', { id, path, rev: current.rev, sourceRev: original.rev })
  for (const engine of ['pdflatex', 'xelatex', 'lualatex']) {
    const result = await tool('compile_project', { id, engine })
    assert.ok(result.ok)
  }
  const inverse = await api('sync', { id, page: 1, x: 120, y: 180 })

  assert.match(inverse.logs, /Line:/)
  const { file } = await api('export_zip', { id })
  const next = await api('create_project', { name: 'Copy', zip: readFileSync(file).toString('base64') })
  assert.notEqual(next.id, id)
  await tool('compile_project', { id: next.id })
  const bad = await api('create_project', {
    name: 'Escape',
    zip: Buffer.from(zipSync({ '../bad.tex': Buffer.from('a') })).toString('base64'),
  })
  assert.ok(bad.error)
  const other = await tool('create_project', { name: 'Second', template: 'Blank' })
  await tool('write_file', {
    id: other.id,
    path: 'resumes/other.tex',
    rev: 0,
    content: '\\documentclass{article}\n\\usepackage{xcolor}\n\\begin{document}Hello\\end{document}',
  })
  await tool('compile_project', { id: other.id, root: 'resumes/other.tex' })
  for (const format of ['md', 'html', 'docx']) {
    const converted = await tool('export_document', { id: other.id, format, root: 'resumes/other.tex' })
    assert.equal(converted.file, join(dir, 'other.' + format))
    const data = readFileSync(converted.file)
    if (format === 'docx') assert.equal(data.subarray(0, 2).toString(), 'PK')
    else assert.match(data.toString(), /Hello/)
  }
  const variant = await tool('read_file', { id: other.id, path: 'resumes/other.tex' })
  await tool('rename_file', {
    id: other.id,
    path: 'resumes/other.tex',
    rev: variant.rev,
    to: 'resumes/Renamed.tex',
  })
  assert.equal(
    (await tool('read_file', { id: other.id, path: 'resumes/Renamed.tex' })).content,
    variant.content,
  )
  await p.getByTitle('All projects').click()
  await p.getByText('New project').click()
  await p.getByPlaceholder('My resume').fill('New test')
  await p.getByText('Blank', { exact: true }).click()
  await p.getByRole('button', { name: 'Create project' }).click()
  await p.locator('.paper canvas').waitFor()
  await p.reload()
  await p.locator('.paper canvas').waitFor()
  assert.deepEqual(errors, [])
})

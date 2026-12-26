import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

test(
  'MCP project and file lifecycle, isolation, conflicts and recovery',
  { timeout: 90000 },
  async (t) => {
    const registered = process.env.STUDIO_TEST_REGISTERED === '1'
    let command = process.execPath,
      args = ['mcp.ts'],
      env = { ...process.env }
    if (registered) {
      const config = JSON.parse(
        execFileSync('codex', ['mcp', 'get', 'latex-studio', '--json'], { encoding: 'utf8' }),
      )
      assert.ok(config.enabled)
      command = config.transport.command
      args = config.transport.args
      assert.equal(args[0], join(process.cwd(), 'mcp.ts'))
    } else {
      const dir = mkdtempSync(join(tmpdir(), 'studio-crud-'))
      env = {
        ...env,
        STUDIO_HOME: dir,
        STUDIO_DOWNLOADS: dir,
        STUDIO_PORT: String(36000 + Math.floor(Math.random() * 10000)),
      }
      const proc = spawn(process.execPath, ['server.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] })
      t.after(() => {
        proc.kill()
        rmSync(dir, { recursive: true, force: true })
      })
      await once(proc.stdout, 'data')
    }
    const client = new Client({ name: 'crud-check', version: '1' })
    await client.connect(new StdioClientTransport({ command, args, env: env as Record<string, string> }))
    const tools = (await client.listTools()).tools.map((t) => t.name)
    console.log(
      'MCP transport:',
      registered ? 'registered Codex command' : 'isolated app',
      tools.length,
      'tools',
    )
    for (const op of ['delete_project', 'create_file', 'copy_file', 'delete_file', 'update_project'])
      assert.ok(tools.includes(op))
    async function call(name: string, params: Record<string, unknown> = {}) {
      const response = await client.callTool({ name, arguments: params })
      const value = JSON.parse((response.content as any)[0].text)
      if (response.isError) throw Error(value.error || value.logs)
      return value
    }
    const label = 'Studio test ' + randomUUID(),
      owned = new Set<string>()
    const list = () => call('list_projects')
    const before = await list()
    async function remove(id: string) {
      assert.ok(owned.has(id))
      let pr = await call('get_project', { id })
      assert.ok(pr.name.startsWith(label))
      if (!pr.archived) pr = await call('archive_project', { id, expectedUpdated: pr.updated })
      assert.ok(
        (await call('delete_project', { id, expectedUpdated: pr.updated, confirmName: pr.name }))
          .deleted,
      )
      owned.delete(id)
    }
    try {
      const { id } = await call('create_project', { name: label, template: 'Blank' })
      assert.ok(id && !before.some((p: any) => p.id === id))
      owned.add(id)
      const original = await call('get_project', { id })
      assert.equal(original.name, label)
      const path = 'nested/skills.tex',
        content = 'Skills and Skills'
      const fresh = await call('create_file', { id, path, content })
      await assert.rejects(call('create_file', { id, path, content }), /conflict/)
      await assert.rejects(call('create_file', { id, path: '../outside', content }), /Invalid file path/)
      await assert.rejects(
        call('update_project', { id, expectedUpdated: original.updated, name: label + ' stale' }),
        /changed/,
      )
      const edit = { id, path, rev: fresh.rev, before: 'Skills', after: 'Tools' }
      await assert.rejects(call('edit_file', edit), /unique/)
      const edited = await call('edit_file', { ...edit, replaceAll: true })
      assert.equal(edited.replacements, 2)
      assert.equal((await call('read_file', { id, path })).content, 'Tools and Tools')
      assert.equal((await call('search_project', { id, query: '^tools', regex: true })).length, 1)
      await assert.rejects(call('delete_file', { id, path, rev: fresh.rev }), /conflict/)
      await call('delete_file', { id, path, rev: edited.rev })
      await assert.rejects(call('read_file', { id, path }), /missing/)
      assert.equal((await call('get_history', { id, path })).length, 2)
      await call('restore_revision', { id, path, rev: 0, sourceRev: fresh.rev })
      assert.equal((await call('read_file', { id, path })).content, content)
      const main = await call('read_file', { id, path: 'main.tex' })
      const file = { id, path: 'main.tex', rev: main.rev }
      await assert.rejects(call('delete_file', file), /main document/)
      const variant = await call('copy_file', { ...file, to: 'variant.tex' })
      await assert.rejects(call('copy_file', { ...file, to: 'variant.tex' }), /exists/)
      const renamed = await call('rename_file', {
        id,
        path: 'variant.tex',
        rev: variant.rev,
        to: 'resumes/backend.tex',
      })
      await call('write_file', {
        id,
        path: 'resumes/backend.tex',
        rev: renamed.rev,
        content: main.content.replace('Hello, world!', 'MCP verification'),
      })
      const pr = await call('update_project', {
        id,
        expectedUpdated: (await call('get_project', { id })).updated,
        name: label + ' renamed',
        root: 'resumes/backend.tex',
        engine: 'pdflatex',
        folder: 'Temporary',
        favorite: true,
      })
      assert.equal(pr.name, label + ' renamed')
      assert.equal(pr.root, 'resumes/backend.tex')
      assert.equal(pr.favorite, 1)
      assert.equal(pr.folder, 'Temporary')
      assert.equal((await call('list_files', { id })).files.length, 3)
      assert.ok((await call('compile_project', { id })).ok)
      assert.equal((await call('get_compile_logs', { id })).ok, 1)
      if (!registered) {
        assert.ok((await call('export_zip', { id })).file.endsWith('.zip'))
        assert.ok((await call('export_file', { id, path })).file.endsWith('skills.tex'))
      }
      const copy = await call('duplicate_project', { id, name: label + ' copy' })
      assert.ok(copy.id !== id && !before.some((p: any) => p.id === copy.id))
      owned.add(copy.id)
      const other = await call('read_file', { id: copy.id, path })
      await call('write_file', { id: copy.id, path, rev: other.rev, content: 'Independent copy' })
      assert.equal((await call('read_file', { id, path })).content, content)
      await assert.rejects(
        call('delete_project', { id, expectedUpdated: pr.updated, confirmName: pr.name }),
        /Archive/,
      )
      const archived = await call('archive_project', { id, expectedUpdated: pr.updated })
      assert.equal(archived.archived, 1)
      await assert.rejects(
        call('delete_project', { id, expectedUpdated: archived.updated, confirmName: label }),
        /confirm/,
      )
      assert.equal(
        (await call('restore_project', { id, expectedUpdated: archived.updated })).archived,
        0,
      )
      await remove(copy.id)
      await remove(id)
      await assert.rejects(call('get_project', { id }), /Unknown project/)
      const after = await list()
      assert.ok(!after.some((p: any) => p.name.startsWith(label)))
      for (const p of before) assert.ok(after.some((a: any) => a.id === p.id))
    } finally {
      try {
        for (const id of owned) await remove(id)
      } finally {
        await client.close()
      }
    }
  },
)

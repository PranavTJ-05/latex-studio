import { spawn } from 'node:child_process'
import { openSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
export const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 4387)
export async function ensure() {
  let started = false
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(url + '/api/list_projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(2000),
      })
      if (!res.ok || !Array.isArray(await res.json())) throw Error('Studio port occupied')
      return
    } catch (e: any) {
      if (e.message === 'Studio port occupied') throw e
    }
    if (!started) {
      const dir = process.env.STUDIO_HOME || join(homedir(), '.local/share/latex-studio')
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      const log = openSync(join(dir, 'server.log'), 'a')
      spawn(process.execPath, ['server.ts'], {
        cwd: import.meta.dirname,
        stdio: ['ignore', log, log],
        detached: true,
      }).unref()
      started = true
    }
    await new Promise((r) => setTimeout(r, 150))
  }
  throw Error('Cannot start studio. Check server.log')
}
if (import.meta.main) {
  await ensure()
  const browser = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/snap/bin/chromium'].find((p) =>
    existsSync(p),
  )
  spawn(
    browser || 'xdg-open',
    browser ? ['--app=' + url, '--class=LaTeXStudio', '--window-size=1288,897'] : [url],
    { detached: true, stdio: 'ignore' },
  ).unref()
}

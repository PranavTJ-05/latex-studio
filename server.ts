import nspell from 'nspell'
const dictionaries: Record<string, string> = {
  'English (American)': 'dictionary-en',
  'English (British)': 'dictionary-en-gb',
  French: 'dictionary-fr',
  German: 'dictionary-de',
  Spanish: 'dictionary-es',
}
let spelling: { name: string; checker: ReturnType<typeof nspell> } | undefined
async function spellingErrors(language: string, words: string[]) {
  const name = Object.hasOwn(dictionaries, language) && dictionaries[language]
  if (!name) return []
  if (spelling?.name !== name) spelling = { name, checker: nspell((await import(name)).default) }
  const checker = spelling.checker
  return words
    .slice(0, 5000)
    .filter((w) => typeof w === 'string' && w.length < 60 && !checker.correct(w))
}
import { RE2 } from 're2-wasm'
import { sampleFiles } from './sample.ts'
import Fastify from 'fastify'
import serve from '@fastify/static'
import { WebSocketServer } from 'ws'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'
import { zipSync, unzipSync } from 'fflate'
import { run, jobs, engines } from './compiler.ts'
import { template } from './templates.ts'
const home = process.env.STUDIO_HOME || join(homedir(), '.local/share/latex-studio')
const downloads = process.env.STUDIO_DOWNLOADS || join(homedir(), 'Downloads/Resume')
mkdirSync(home, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(join(home, 'studio.sqlite'))
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT,root TEXT,settings TEXT DEFAULT '{}',favorite INTEGER DEFAULT 0,updated INTEGER,version INTEGER DEFAULT 1,archived INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS revisions(rev INTEGER PRIMARY KEY,id TEXT,path TEXT,data BLOB,time INTEGER,author TEXT);
CREATE INDEX IF NOT EXISTS files ON revisions(id,path,rev);
CREATE VIEW IF NOT EXISTS current AS SELECT id,path,max(rev) rev,data FROM revisions GROUP BY id,path HAVING data IS NOT NULL;
CREATE TABLE IF NOT EXISTS messages(mid INTEGER PRIMARY KEY, id TEXT,kind TEXT,path TEXT,body TEXT, time INTEGER,anchor TEXT,parent INTEGER,resolved INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS builds(id TEXT,root TEXT,version INTEGER,engine TEXT,pdf BLOB,map BLOB,logs TEXT,ok INTEGER,PRIMARY KEY(id,root));`)
const get = (s: string, ...args: any[]): any => db.prepare(s).get(...args)
const all = (s: string, ...args: any[]): any[] => db.prepare(s).all(...args)
const sql = (s: string, ...args: any[]) => db.prepare(s).run(...args)
if (!get("select 1 from pragma_table_info('projects') where name='folder'"))
  db.exec("ALTER TABLE projects ADD COLUMN folder TEXT DEFAULT ''")
if (!get("select 1 from pragma_table_info('builds') where name='year'")) {
  db.exec(
    "ALTER TABLE builds ADD COLUMN year TEXT DEFAULT '2026'; ALTER TABLE builds ADD COLUMN draft INTEGER DEFAULT 0",
  )
}
const project = (id: string) => get('SELECT * FROM projects WHERE id=?', id)
function path(p: string) {
  if (
    !p ||
    typeof p !== 'string' ||
    p.length > 500 ||
    p.split('/').some((k) => !k || ['.', '..', '__proto__', 'constructor', 'prototype'].includes(k)) ||
    /[\\\x00-\x1f]/.test(p)
  )
    throw Error('Invalid file path')
  return p
}
function contents(id: string): Record<string, Buffer> {
  return Object.fromEntries(
    all('SELECT * FROM current WHERE id=?', id).map((f) => [f.path, Buffer.from(f.data)]),
  )
}
function save(id: string, p: string, data: Buffer | null, author: string) {
  return sql(
    'INSERT INTO revisions(id,path,data,time,author) VALUES(?,?,?,?,?)',
    id,
    path(p),
    data,
    Date.now(),
    author,
  ).lastInsertRowid
}
function create(name: string, files: Record<string, Buffer | string>, root?: string) {
  const id = randomUUID(),
    keys = Object.keys(files)
  keys.forEach(path)
  root =
    root ||
    keys.find((k) => k === 'main.tex') ||
    keys.find((k) => k.endsWith('/main.tex')) ||
    keys.find((k) => k.endsWith('.tex'))
  if (!root) throw Error('No .tex file in project')
  sql('INSERT INTO projects(id,name,root,updated) VALUES(?,?,?,?)', id, name, root, Date.now())
  for (const k of keys) save(id, k, Buffer.from(files[k]), 'Initial')
  return { id }
}
if (!get('select id from projects')) {
  if (process.env.STUDIO_SAMPLE) create('Software_resume', sampleFiles())
  else create('Software Engineer Resume', template())
}
const app = Fastify({ bodyLimit: 75e6 })
const port = Number(process.env.STUDIO_PORT || 4387)
function valid(host?: string, origin?: string) {
  return ['127.0.0.1', 'localhost'].some(
    (h) => host === h + ':' + port && (!origin || origin === 'http://' + host),
  )
}
app.addHook('onRequest', async (req, res) => {
  if (
    !valid(req.headers.host, req.headers.origin) ||
    (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json'))
  )
    return res.code(403).send()
})
const ws = new WebSocketServer({
  server: app.server,
  verifyClient: ({ req }: any) => valid(req.headers.host, req.headers.origin),
})
function notify(id: string, event = 'files', change: Record<string, string> = {}) {
  for (const c of ws.clients) c.send(JSON.stringify({ id, event, ...change }))
}
app.get('/pdf/:id', async (req, res) => {
  const { id } = req.params as any,
    { root } = req.query as any
  const pdf = get('select pdf from builds where id=? and root=?', id, root)?.pdf
  if (!pdf) return res.code(404).send()
  return res.header('Cache-Control', 'no-store').type('application/pdf').send(Buffer.from(pdf))
})
function output(name: string, ext: string, data: Buffer) {
  mkdirSync(downloads, { recursive: true })
  name = basename(name).replace(/[\x00-\x1f]/g, '_')
  for (let n = 0; ; n++) {
    const file = join(downloads, name + (n ? ' (' + n + ')' : '') + (ext ? '.' + ext : ''))
    try {
      writeFileSync(file, data, { flag: 'wx', mode: 0o600 })
      return { file }
    } catch (e: any) {
      if (e.code !== 'EEXIST') throw e
    }
  }
}
async function action(op: string, b: any) {
  const { id, path: p, rev } = b
  if (op === 'spelling') return spellingErrors(b.language, b.words)
  if (op === 'list_projects')
    return all(
      'SELECT p.*,length(b.pdf) preview FROM projects p LEFT JOIN builds b ON p.id=b.id AND p.root=b.root ORDER BY updated DESC',
    )
  if (op === 'create_project') {
    let files: Record<string, Buffer | string> =
      b.template === 'Software_resume' ? sampleFiles() : template(b.template)
    if (b.zip) {
      let total = 0,
        count = 0
      const unzipped = unzipSync(Buffer.from(b.zip, 'base64'), {
        filter: (f) => {
          if ((total += f.originalSize) > 100e6 || ++count > 3000) throw Error('Archive too large')
          return !f.name.endsWith('/') && !f.name.startsWith('__MACOSX/')
        },
      })
      files = Object.fromEntries(
        Object.entries(unzipped).map(([k, v]) => [k.replace(/^(\.\/)+/, ''), Buffer.from(v)]),
      )
    }
    const created = create(b.name.trim() || 'Untitled', files)
    notify(created.id, 'created')
    return created
  }
  const pr = project(id)
  if (!pr) throw Error('Unknown project')
  const metadata = () => {
    const item = project(id)
    return { ...item, settings: JSON.parse(item.settings) }
  }
  if (op === 'get_project') return metadata()
  if (b.expectedUpdated !== undefined && b.expectedUpdated !== pr.updated)
    throw Error('Project changed. Read get_project again.')
  if (op === 'delete_project') {
    if (!pr.archived || b.confirmName !== pr.name || b.expectedUpdated !== pr.updated)
      throw Error('Archive the project first and confirm the exact name and update stamp.')
    if (jobs.has(id)) throw Error('Wait for the running build to finish')
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const table of ['messages', 'builds', 'revisions', 'projects'])
        sql('DELETE FROM ' + table + ' WHERE id=?', id)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    notify(id, 'removed')
    return { id, deleted: true }
  }
  const root = b.root || pr.root,
    settings = JSON.parse(pr.settings),
    engine = b.engine || settings[root] || engines[0]
  const build = () =>
    get(
      'SELECT version,engine,year,draft,logs,ok,length(pdf) preview FROM builds WHERE id=? AND root=?',
      id,
      root,
    )
  if (op === 'list_files')
    return {
      ...pr,
      settings,
      files: all('SELECT path,rev,length(data) size FROM current WHERE id=? ORDER BY path', id),
      build: build(),
    }
  if (op === 'duplicate') {
    const other = create(b.name, contents(id), pr.root)
    sql('UPDATE projects SET settings=?,folder=? WHERE id=?', pr.settings, pr.folder, other.id)
    notify(other.id, 'created')
    return other
  }
  if (op === 'get_history')
    return all(
      'SELECT rev,time,author FROM revisions WHERE id=? AND path=? AND data IS NOT NULL ORDER BY rev DESC',
      id,
      path(p),
    )
  const file = () => get('SELECT * FROM current WHERE id=? AND path=?', id, path(p))
  if (op === 'read_file') {
    const f = rev
      ? get('SELECT * FROM revisions WHERE id=? AND path=? AND rev=?', id, path(p), rev)
      : file()
    if (!f?.data) throw Error('File missing')
    return { rev: f.rev, content: Buffer.from(f.data).toString(b.binary ? 'base64' : 'utf8') }
  }
  if (op === 'messages') return all('select * from messages where id=? order by mid', id)
  if (op === 'post') {
    if (!['chat', 'review'].includes(b.kind) || !b.body.trim()) throw Error('Enter a message')
    sql(
      'insert into messages(id,kind,path,body,time,anchor,parent) values (?,?,?,?,?,?,?)',
      id,
      b.kind,
      p || '',
      b.body.trim(),
      Date.now(),
      JSON.stringify(b.anchor || {}),
      b.parent || null,
    )
    notify(id, 'messages')
    return {}
  }
  if (op === 'resolve') {
    sql('update messages set resolved=? where id=? and mid=?', +b.resolved, id, b.mid)
    notify(id, 'messages')
    return {}
  }
  if (op === 'export_file') {
    const f = file()
    if (!f) throw Error('File missing')
    const name = basename(p),
      idx = name.lastIndexOf('.')
    return output(
      idx > 0 ? name.slice(0, idx) : name,
      idx > 0 ? name.slice(idx + 1) : '',
      Buffer.from(f.data),
    )
  }
  if (op === 'convert') {
    if (!['html', 'md', 'docx'].includes(b.format)) throw Error('Unsupported format')
    const result = await run(id, contents(id), root, engine, undefined, { convert: b.format })
    if (!result.ok || !result.pdf?.length) throw Error(result.logs.slice(-600) || 'Conversion failed')
    if (project(id).version !== pr.version) throw Error('Source changed during export')
    return output(basename(root, '.tex'), b.format, result.pdf)
  }
  if (op === 'search_project') {
    const pattern = b.regex ? b.query : b.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const matcher = new RE2(b.whole ? '\\b(?:' + pattern + ')\\b' : pattern, b.matchCase ? 'u' : 'iu')
    return Object.entries(contents(id))
      .flatMap(([path, v]) =>
        v.includes(0)
          ? []
          : v
              .toString()
              .split('\n')
              .flatMap((line, i) =>
                matcher.test(line) ? [{ path, line: i + 1, text: line.slice(0, 250) }] : [],
              ),
      )
      .slice(0, 500)
  }
  if (op === 'compile_project') {
    const result = await run(id, contents(id), root, engine, undefined, {
      year: b.year,
      draft: b.draft,
      stop: b.stop,
    })
    if (project(id).version !== pr.version)
      return { ok: false, stale: true, logs: 'Source changed during compilation' }
    if (result.logs === 'Cancelled') return { ok: false, logs: result.logs }
    const { ok, logs, pdf, map } = result
    sql(
      `INSERT INTO builds(id,root,version,engine,pdf,map,logs,ok,year,draft) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id,root) DO UPDATE SET version=excluded.version,year=excluded.year,draft=excluded.draft,engine=excluded.engine,pdf=coalesce(excluded.pdf,pdf),map=coalesce(excluded.map,map),logs=excluded.logs,ok=excluded.ok`,
      id,
      root,
      pr.version,
      engine,
      pdf || null,
      map || null,
      logs,
      +ok,
      b.year === '2025' ? '2025' : '2026',
      Number(!!b.draft),
    )
    notify(id, 'build')
    return { ok, root, engine, logs }
  }
  if (op === 'cancel') {
    jobs.get(id)?.()
    return {}
  }
  if (op === 'sync') {
    const map = get('SELECT map FROM builds WHERE id=? AND root=?', id, root)?.map
    if (!map || !build()?.ok || build()?.version !== pr.version)
      throw Error('Source mapping unavailable. Recompile first.')
    const pdf = basename(root, '.tex') + '.pdf'
    const args = b.page
      ? ['edit', '-o', b.page + ':' + b.x + ':' + b.y + ':' + pdf]
      : ['view', '-i', b.line + ':0:./' + path(p), '-o', pdf]
    const { logs } = await run(
      id,
      { ...contents(id), [pdf.replace(/pdf$/, 'synctex.gz')]: Buffer.from(map) },
      root,
      engine,
      args,
      { year: build().year },
    )
    return { logs }
  }
  if (op === 'get_compile_logs') return build() || {}
  if (op === 'export_zip') return output(pr.name, 'zip', Buffer.from(zipSync(contents(id))))
  if (op === 'export_pdf') {
    const f = get('SELECT * FROM builds WHERE id=? AND root=?', id, root)
    if (!f?.ok || f.version !== pr.version || f.engine !== engine)
      throw Error('Compile current version first')
    return output(basename(root, '.tex'), 'pdf', Buffer.from(f.pdf))
  }
  let result: any = {}
  if (op === 'settings') {
    if (
      !engines.includes(engine) ||
      !root.endsWith('.tex') ||
      !get('SELECT rev FROM current WHERE id=? AND path=?', id, root)
    )
      throw Error('Invalid root or engine')
    settings[root] = engine
    sql(
      'UPDATE projects SET root=?,settings=?,name=?,favorite=?,archived=?,folder=? WHERE id=?',
      root,
      JSON.stringify(settings),
      b.name || pr.name,
      +(b.favorite ?? pr.favorite),
      +(b.archived ?? pr.archived),
      b.folder ?? pr.folder,
      id,
    )
  } else {
    const f = file()
    if (!f && (op === 'write_file' || op === 'restore_revision')) {
      if (
        all('select path from current where id=?', id).some(
          (k) => p.startsWith(k.path + '/') || k.path.startsWith(p + '/'),
        )
      )
        throw Error('Path conflicts with an existing file or folder')
    }
    if ((f?.rev || 0) !== rev) throw Error('Revision conflict. Reload or save your draft as a new file.')
    const author = b.ai ? 'AI' : 'Editor'
    if (op === 'delete' || op === 'rename' || op === 'copy_file') {
      if (!f || (op === 'delete' && p === pr.root)) throw Error('Choose another main document first')
      if (op !== 'delete') {
        if (
          get('SELECT rev FROM current WHERE id=? AND path=?', id, path(b.to)) ||
          all('SELECT path FROM current where id=?', id).some(
            (k) => k.path.startsWith(b.to + '/') || b.to.startsWith(k.path + '/'),
          )
        )
          throw Error('File already exists')
        if (op === 'copy_file') {
          result.rev = save(id, b.to, f.data, author)
          if (settings[p] && b.to.endsWith('.tex')) {
            settings[b.to] = settings[p]
            sql('update projects set settings=? where id=?', JSON.stringify(settings), id)
          }
        } else {
          if (p === pr.root) {
            if (!b.to.endsWith('.tex')) throw Error('Main document must be .tex')
            settings[b.to] = settings[p] || engines[0]
            delete settings[p]
            sql('UPDATE projects SET root=?,settings=? WHERE id=?', b.to, JSON.stringify(settings), id)
          }
          if (settings[p]) {
            settings[b.to] = settings[p]
            delete settings[p]
            sql('UPDATE projects SET settings=? WHERE id=?', JSON.stringify(settings), id)
          }
          sql('UPDATE messages SET path=? WHERE id=? AND path=?', b.to, id, p)
          if (!get('select rev from revisions where id=? and path=?', id, b.to))
            sql('update revisions set path=? where id=? and path=?', b.to, id, p)
          result.rev = save(id, b.to, f.data, author)
        }
      }
      if (op !== 'copy_file') {
        save(id, p, null, author)
        sql('DELETE FROM builds WHERE id=? AND root=?', id, p)
        if (op === 'delete') result.deleted = true
      }
    } else {
      let data
      if (op === 'restore_revision')
        data = get(
          'SELECT data FROM revisions WHERE id=? AND path=? AND rev=?',
          id,
          p,
          b.sourceRev,
        )?.data
      else if (op === 'edit_file') {
        if (!f) throw Error('File missing')
        const old = Buffer.from(f.data).toString()
        if (!b.before || !old.includes(b.before)) throw Error('No matching text')
        const parts = old.split(b.before)
        if (!b.replaceAll && parts.length !== 2) throw Error('Match must be unique')
        result.replacements = parts.length - 1
        data = Buffer.from(parts.join(b.after))
      } else if (op === 'write_file') data = Buffer.from(b.content, b.binary ? 'base64' : 'utf8')
      if (!data) throw Error('Invalid operation or revision')
      result.rev = save(id, p, data, author)
    }
    sql('UPDATE projects SET version=version+1 WHERE id=?', id)
  }
  sql('UPDATE projects SET updated=? WHERE id=?', Math.max(pr.updated + 1, Date.now()), id)
  if (op === 'settings') result = metadata()
  notify(id, 'files', op === 'rename' ? { from: p, to: b.to } : {})
  return result
}
app.post('/api/:op', async (req, res) => {
  try {
    return await action((req.params as any).op, req.body)
  } catch (e: any) {
    return res.code(400).send({ error: e.message })
  }
})
await app.register(serve, { root: join(import.meta.dirname, 'dist') })
console.log(await app.listen({ port, host: '127.0.0.1' }))

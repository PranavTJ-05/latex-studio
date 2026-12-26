import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as Dialog from '@radix-ui/react-dialog'
import { diffLines } from 'diff'
import {
  ArrowRight,
  Archive,
  Folder,
  FileText,
  Upload,
  ChevronRight,
  LoaderCircle,
  X,
  Plus,
  Bold,
  Italic,
  Sun,
  Moon,
  Star,
  Copy,
  Pencil,
  RefreshCw,
} from 'lucide-react'
import { undo, redo } from '@codemirror/commands'
import { openSearchPanel } from '@codemirror/search'
import { EditorView } from 'codemirror'
import { Editor } from './editor'
import { Preview, Thumbnail } from './preview'
import { templates } from './templates'
import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/400.css'
import './style.css'
import { ArrowLeft, ChevronLeft } from 'lucide-react'
import { selectAll, indentLess, indentMore } from '@codemirror/commands'
import { Bus, ProjectHeader, shortcuts, styles, newItems, editing, palette } from './menus'
import { Rail, Explorer, Divider, SidePanel, tools, type Message } from './panels'
import { SettingsDialog, display, usePreferences } from './settings'
import { DocTabs, Toolbar } from './toolbar'
import { sampleTabs } from './sample'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import '@fontsource/noto-sans/latin-400.css'
import '@fontsource/noto-sans/latin-600.css'
import '@fontsource/noto-sans/latin-700.css'
import '@fontsource/source-code-pro/latin-400.css'
import './desktop.css'
import './classic.css'
import { CircleCheck, Terminal, CloudCheck } from 'lucide-react'
function Share({ id }: { id: string }) {
  const link = location.origin + '/?project=' + id
  return (
    <>
      <p>Local access only. Remote invitations require an identity and sharing service.</p>
      <input placeholder="Invite by email" type="email" />
      <select aria-label="Role">
        <option>Viewer</option>
        <option>Editor</option>
      </select>
      <button disabled>Invite</button>
      <h3>Collaborators</h3>
      <p>Local user · Owner</p>
      <input value={link} readOnly />
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(link)
          flash('Local link copied')
        }}
      >
        Copy local link
      </button>
    </>
  )
}
const $ = localStorage
let toastTimer: any
function flash(msg: string) {
  window.dispatchEvent(new CustomEvent('notice', { detail: msg }))
}
async function api(op: string, args: any = {}) {
  const r = await fetch('/api/' + op, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || 'Request failed')
  return data
}
window.onunhandledrejection = (e) => flash(e.reason.message)
function base64(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(f)
  })
}
function pick(accept: string, fn: (f: File) => void) {
  const el = document.createElement('input')
  el.type = 'file'
  el.accept = accept
  el.onchange = () => {
    if (el.files?.[0]) fn(el.files[0])
  }
  el.click()
}
function Modal({ title, close, children }: any) {
  return (
    <Dialog.Root open onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <div className="row">
            <Dialog.Title>{title}</Dialog.Title>
            <span className="grow" />
            <Dialog.Close title="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
function Brand({ click }: any) {
  return (
    <button className="brand" title="All projects" onClick={click}>
      <svg viewBox="0 0 36 36" fill="none">
        <rect width="36" height="36" rx="10" fill="#6346eb" />
        <path d="M6 10h24l-3 5h-7l-6 14H8l6-14H6z" fill="white" />
        <path d="m20 20 8 9H17z" fill="#c7bbff" />
      </svg>
      LaTeX Studio
    </button>
  )
}
function App() {
  const [list, setList] = useState<any[]>([]),
    [id, setId] = useState(''),
    [dark, setDark] = useState(
      () => $.studioAppearance === 'Dark' || ($.studioAppearance !== 'Light' && $.theme === 'dark'),
    ),
    [notice, setNotice] = useState(''),
    [query, setQuery] = useState(''),
    [folder, setFolder] = useState(''),
    [filter, setFilter] = useState('All projects'),
    [newProject, setNewProject] = useState(false),
    [kind, setKind] = useState('Modern')
  async function refresh() {
    const l = await api('list_projects')
    setList(l)
    return l
  }
  function open(id: string) {
    window.history.replaceState(null, '', location.pathname)
    setId(id)
    $.studio = id
    setNewProject(false)
    refresh()
  }
  useEffect(() => {
    refresh().then((l) =>
      setId(
        l.find((p: any) => p.id === new URLSearchParams(location.search).get('project'))?.id ||
          ($.studio === undefined
            ? l.find((p: any) => !p.archived)?.id
            : l.some((p: any) => p.id === $.studio && !p.archived)
              ? $.studio
              : ''),
      ),
    )
    window.addEventListener('notice', (e: any) => {
      setNotice(e.detail)
      clearTimeout(toastTimer)
      toastTimer = setTimeout(() => setNotice(''), 5200)
    })
  }, [])
  useLayoutEffect(() => {
    if (['Dark', 'Light'].includes($.studioAppearance)) $.studioAppearance = 'Compact'
    document.documentElement.classList.toggle('dark', dark)
    $.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    if (id) return
    const events = new WebSocket('ws://' + location.host)
    events.onmessage = () => void refresh()
    events.onopen = () => void refresh()
    return () => events.close()
  }, [id])
  useEffect(() => {
    function syncTheme(e: StorageEvent) {
      if (e.key === 'theme') setDark(e.newValue === 'dark')
    }
    window.addEventListener('storage', syncTheme)
    return () => window.removeEventListener('storage', syncTheme)
  }, [])
  const theme = (
    <button
      className="themeSwitch"
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setDark(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
  const importZip = () =>
    pick('.zip', async (f) =>
      open((await api('create_project', { name: f.name.slice(0, -4), zip: await base64(f) })).id),
    )
  return (
    <>
      {id ? (
        <Workspace
          dark={dark}
          setDark={setDark}
          themeSwitch={theme}
          key={id}
          id={id}
          home={() => open('')}
          openProject={open}
        />
      ) : (
        <div className="dashboard">
          <header>
            <Brand click={() => setFilter('All projects')} />
            <span className="grow" />
            {theme}
          </header>
          <main>
            <div className="row">
              <h1>My projects</h1>
              <span className="grow" />
              <button className="bordered" onClick={importZip}>
                <Upload />
                Import ZIP
              </button>
              <button className="primary" onClick={() => setNewProject(true)}>
                <Plus />
                New project
              </button>
            </div>
            <div className="row filters">
              {['All projects', 'Favorites', 'Archived'].map((f) => (
                <button key={f} className={f === filter ? 'active' : ''} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
              <span className="grow" />
              <select
                aria-label="Filter folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
              >
                <option value="">All folders</option>
                {[...new Set(list.map((p) => p.folder).filter(Boolean))].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <input
                placeholder="Search projects"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="cards">
              {list
                .filter(
                  (p) =>
                    (!folder || p.folder === folder) &&
                    !!p.archived === (filter === 'Archived') &&
                    (filter !== 'Favorites' || p.favorite) &&
                    p.name.toLowerCase().includes(query.toLowerCase()),
                )
                .map((p) => {
                  const update = async (b: any) => {
                    await api('settings', { id: p.id, ...b })
                    refresh()
                  }
                  return (
                    <article key={p.id}>
                      <button className="thumbnail" onClick={() => open(p.id)}>
                        <FileText />
                        {p.preview && (
                          <Thumbnail src={'/pdf/' + p.id + '?root=' + encodeURIComponent(p.root)} />
                        )}
                      </button>
                      <div className="row">
                        <button className="projectName" onClick={() => open(p.id)}>
                          {p.name}
                        </button>
                        <button title="Favorite" onClick={() => update({ favorite: !p.favorite })}>
                          <Star fill={p.favorite ? 'gold' : 'none'} />
                        </button>
                      </div>
                      <div className="row">
                        <small>{new Date(p.updated).toLocaleDateString()}</small>
                        <span className="grow" />
                        <button
                          title={p.folder ? 'Folder: ' + p.folder : 'Move to folder'}
                          onClick={() => {
                            const folder = prompt('Project folder (leave empty to remove)', p.folder)
                            if (folder !== null) update({ folder: folder.trim() })
                          }}
                        >
                          <Folder />
                        </button>
                        <button
                          title="Rename"
                          onClick={() => update({ name: prompt('Project name', p.name) })}
                        >
                          <Pencil />
                        </button>
                        <button
                          title="Duplicate"
                          onClick={async () => {
                            await api('duplicate', { id: p.id, name: p.name + ' copy' })
                            refresh()
                          }}
                        >
                          <Copy />
                        </button>
                        <button
                          title={p.archived ? 'Restore' : 'Archive'}
                          onClick={() => update({ archived: !p.archived })}
                        >
                          {p.archived ? <RefreshCw /> : <Archive />}
                        </button>
                      </div>
                    </article>
                  )
                })}
            </div>
          </main>
        </div>
      )}
      {newProject && (
        <Modal title="Create project" close={() => setNewProject(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              open(
                (
                  await api('create_project', {
                    name: new FormData(e.currentTarget).get('name'),
                    template: kind,
                  })
                ).id,
              )
            }}
          >
            <label>
              Project name
              <input name="name" required placeholder="My resume" />
            </label>
            <p>Start with a template</p>
            <div className="row wrap">
              {[...templates, 'Software_resume'].map((k) => (
                <button
                  type="button"
                  className={kind === k ? 'active' : 'bordered'}
                  onClick={() => setKind(k)}
                  key={k}
                >
                  {k}
                </button>
              ))}
            </div>
            <button className="primary">
              Create project <ArrowRight />
            </button>
          </form>
        </Modal>
      )}
      {notice && (
        <div className="notice" onClick={() => setNotice('')}>
          {notice}
        </div>
      )}
    </>
  )
}
const binary = (path: string) => /\.(png|jpe?g|pdf|gif|webp|otf|ttf|woff2?|zip|eps)$/i.test(path)
function Workspace({ id, home, openProject, dark, setDark, themeSwitch }: any) {
  const { pref, update } = usePreferences(id)
  const [pr, setPr] = useState<any>(),
    [file, setFile] = useState(''),
    [tabs, setTabs] = useState<string[]>([]),
    [doc, setDoc] = useState(''),
    [key, setKey] = useState(0),
    [pos, setPos] = useState([1, 1]),
    [status, setStatus] = useState('Saved'),
    [busy, setBusy] = useState(false),
    [mode, setMode] = useState(''),
    [hist, setHist] = useState<any[]>([]),
    [old, setOld] = useState<any>(),
    [messages, setMessages] = useState<Message[]>([]),
    [panel, setPanel] = useState(innerWidth < 900 ? '' : 'File tree'),
    [rename, setRename] = useState(''),
    [tab, setTab] = useState(0),
    [query, setQuery] = useState(''),
    [refs, setRefs] = useState<string[]>([]),
    [cancelled, setCancelled] = useState(false),
    [focusMode, setFocusMode] = useState(false),
    [dock, setDock] = useState(false),
    [zoom, setZoom] = useState<number | string>(pref.layout === 'Classic' ? 'width' : 94),
    [visual, setVisual] = useState(false),
    [editingMode, setEditing] = useState('Editing'),
    [full, setFull] = useState(innerWidth < 760 ? 'code' : ''),
    [focus, setFocus] = useState<any>(),
    [stamp, setStamp] = useState(0),
    [line, setLine] = useState(0),
    [side, setSide] = useState(Number($.explorer) || Number($.side) || 186),
    [split, setSplit] = useState(Number($.split) || 50)
  const view = useRef<EditorView>(null),
    ref = useRef<any>({ file: '', rev: 0, text: '', generation: 0 }),
    session = ref.current
  session.cache ??= new Map()
  session.pref = pref
  session.mode = mode
  const call = (op: string, b: any = {}) => api(op, { id, ...b })
  const engine = pr?.settings[pr.root] || 'pdflatex'
  async function refresh() {
    const p = await call('list_files')
    session.pr = p
    setPr(p)
    return p
  }
  function jump(line: number) {
    const v = view.current
    if (!v || !line) return
    const anchor = session.anchor
    session.anchor = null
    if (anchor?.quote) {
      const doc = v.state.doc.toString(),
        idx =
          doc.slice(anchor.from, anchor.to) === anchor.quote ? anchor.from : doc.indexOf(anchor.quote)
      if (idx >= 0) {
        v.dispatch({
          selection: { anchor: idx, head: idx + anchor.quote.length },
          effects: EditorView.scrollIntoView(idx, { y: 'center' }),
        })
        v.focus()
        return
      }
      flash('Original selection changed. Showing saved line.')
    }
    const l = v.state.doc.line(Math.min(v.state.doc.lines, Math.max(1, line)))
    v.dispatch({
      selection: { anchor: l.from },
      effects: EditorView.scrollIntoView(l.from, { y: 'center' }),
    })
    v.focus()
  }
  async function load(p: string, line = 0, force = false, anchor?: any) {
    session.anchor = anchor
    if (innerWidth < 760) setPanel('')
    if (line) setFull((x) => (x === 'pdf' ? '' : x))
    if (!force && p === session.file) {
      jump(line)
      return
    }
    if (!force) await flush()
    const token = ++session.generation
    const f = await call('read_file', { path: p, binary: binary(p) })
    if (token !== session.generation || session.dirty) return
    session.file = p
    session.rev = f.rev
    session.text = f.content
    session.conflict = false
    setFile(p)
    const previous = session.preview
    if (!force && session.pref.previewTabs) session.preview = p
    setTabs((t) =>
      t.includes(p) ? t : t.filter((k) => !session.pref.previewTabs || k !== previous).concat(p),
    )
    setDoc(f.content)
    setKey((k) => k + 1)
    setStatus('Saved')
    setPos([1, 1])
    setLine(line)
  }
  async function flush() {
    clearTimeout(session.timer)
    if (session.saving) await session.saving
    if (session.conflict) {
      setMode('Conflict')
      throw Error('Resolve your draft first')
    }
    if (!session.dirty) return
    if (session.saving) return flush()
    const text = session.text
    session.saving = call('write_file', { path: session.file, content: text, rev: session.rev })
      .then((r) => {
        session.rev = r.rev
        session.dirty = text !== session.text
        setStatus(session.dirty ? 'Saving…' : 'Saved')
      })
      .catch((e: any) => {
        setStatus('Unsaved')
        if (e.message.includes('conflict')) {
          session.conflict = true
          setMode('Conflict')
        }
        throw e
      })
      .finally(() => (session.saving = null))
    await session.saving
    if (session.dirty) return flush()
  }
  function change(text: string) {
    session.preview = ''
    session.text = text
    setDoc(text)
    session.dirty = true
    setStatus('Saving…')
    clearTimeout(session.timer)
    session.timer = setTimeout(flush, 550)
    clearTimeout(session.autoTimer)
    if (session.auto)
      session.autoTimer = setTimeout(() => {
        if (session.auto) {
          if (session.busy) session.pending = true
          else session.compile()
        }
      }, 1600)
  }
  async function compile() {
    if (session.busy) return
    session.busy = true
    setBusy(true)
    clearTimeout(session.autoTimer)
    try {
      await flush()
      setCancelled(false)
      const { year, draft, stop } = session.pref
      const result = await call('compile_project', { year, draft, stop })
      if (result.stale) {
        session.pending = true
        return false
      }
      if (result.logs === 'Cancelled') setCancelled(true)
      await refresh()
      if (!result.ok && result.logs !== 'Cancelled') setMode('Build log')
      return result.ok
    } finally {
      session.busy = false
      setBusy(false)
      if (session.pending) {
        session.pending = false
        if (session.auto) void session.compile()
      }
    }
  }
  const lastOptions = useRef(pref.year + pref.draft)
  useEffect(() => {
    const key = pref.year + pref.draft
    if (key !== lastOptions.current && pref.auto) {
      clearTimeout(session.autoTimer)
      session.autoTimer = setTimeout(() => {
        if (session.auto) {
          if (session.busy) session.pending = true
          else session.compile()
        }
      }, 700)
    }
    lastOptions.current = key
  }, [pref.year, pref.draft, pref.auto])
  session.compile = compile
  session.auto = pref.auto
  async function settings(b: any) {
    await flush()
    await call('settings', b)
    await refresh()
    if ((b.root || b.engine) && session.pref.auto) {
      if (session.busy) session.pending = true
      else session.compile()
    }
  }
  async function download(zip = false) {
    await flush()
    const p = await refresh()
    if (
      !zip &&
      (!p.build?.ok ||
        p.build.version !== p.version ||
        p.build.engine !== engine ||
        p.build.year !== pref.year ||
        !!p.build.draft !== pref.draft)
    ) {
      if (session.busy) {
        flash('Wait for compilation to finish')
        return
      }
      if (!(await compile())) return
    }
    const { file } = await call(zip ? 'export_zip' : 'export_pdf')
    flash('Saved to ' + file)
  }
  useEffect(() => {
    let live = true,
      ws: WebSocket
    function connect() {
      ws = new WebSocket('ws://' + location.host)
      ws.onopen = async () => {
        if (session.file) {
          const p = await refresh()
          const f = p.files.find((x: any) => x.path === session.file)
          if (f && session.rev !== f.rev && !session.dirty) load(session.file, 0, true)
          setStamp(Date.now())
        }
      }
      ws.onclose = () => {
        if (live) setTimeout(() => live && connect(), 1200)
      }
      ws.onmessage = async (e) => {
        const msg = JSON.parse(e.data)
        if (msg.id !== id || session.moving) return
        if (msg.event === 'removed') {
          if (session.dirty) {
            flash('Project removed. Unsaved draft remains in this editor.')
            return
          }
          home()
          flash('Project removed')
          return
        }
        if (msg.event === 'messages') {
          const rows = await call('messages')
          setMessages(rows)
          const last = rows.at(-1)
          if (
            last &&
            (session.pref.notify === 'All project activity' ||
              (session.pref.notify !== 'Off' && (last.parent || last.body.includes('@'))))
          )
            flash('Project activity · ' + last.body.slice(0, 60))
          return
        }
        if (session.saving) await session.saving.catch(() => {})
        const p = await refresh()
        if (msg.event === 'build') {
          if (p.build?.ok) setStamp(Date.now())
          return
        }
        setTabs((t) =>
          t
            .map((k) => (msg.from === k ? msg.to : k))
            .filter((k) => p.files.some((f: any) => f.path === k)),
        )
        if (msg.from && msg.from === session.file && !session.dirty) {
          if (session.cache.has(msg.from)) session.cache.set(msg.to, session.cache.get(msg.from))
          await load(msg.to, 0, true)
          return
        }
        const f = p.files.find((f: any) => f.path === session.file)
        if ((!f && session.file && session.dirty) || (f && f.rev !== session.rev)) {
          if (session.dirty) {
            session.conflict = true
            setMode('Conflict')
          } else await load(session.file, 0, true)
        }
        if (!f && session.file && !session.dirty && !session.moving) {
          setTabs((t) => t.filter((k) => k !== session.file))
          await load(p.root)
        }
      }
    }
    connect()
    call('messages').then(setMessages)
    refresh().then(async (p) => {
      session.sample = p.version === 1 && sampleTabs.every((n) => p.files.some((f: any) => f.path === n))
      if (session.sample) setTabs(sampleTabs)
      await load(p.root)
      if (!p.build && session.pref.auto) compile()
    })
    const keys = (e: KeyboardEvent) => {
      if (
        session.mode ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase(),
          cmd = Object.keys(shortcuts).find(
            (c) => shortcuts[c].toLowerCase().replace('−', '-') === (k === '=' ? '+' : k),
          )
        if (cmd || k === 's') {
          e.preventDefault()
          e.stopPropagation()
          if (k === 's') flush()
          else session.run?.(cmd)
        }
      }
      if (
        e.key === 'Escape' &&
        !document.querySelector('[role=menu]') &&
        !document.querySelector('.cm-search')
      ) {
        setFocusMode(false)
        setFull('')
      }
    }
    function leave(e: BeforeUnloadEvent) {
      if (session.dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('keydown', keys, true)
    window.addEventListener('beforeunload', leave)
    return () => {
      live = false
      ws.close()
      clearTimeout(session.autoTimer)
      window.removeEventListener('keydown', keys, true)
      window.removeEventListener('beforeunload', leave)
    }
  }, [])
  const sync = useCallback(async (b: any) => {
    if (!session.syncReady || session.dirty || session.busy)
      return flash('Compile the current document first')
    const { logs } = await call('sync', b)
    const m = logs.match(/Input:(.+)\nLine:(\d+)/),
      n = logs.match(/Page:(\d+)\nx:.*\ny:(.*)/)
    if (m) {
      setFull('')
      load(m[1].replace(/^.*\/tmp\/src\//, '').replace(/^\.\//, ''), +m[2])
    } else if (n) setFocus({ page: +n[1], y: +n[2] - 70 })
    else flash('No matching location found. Recompile and try a line with visible text.')
  }, [])
  if (!pr)
    return (
      <div className="center">
        <LoaderCircle className="spin" />
      </div>
    )
  const root = pr.root,
    build = pr.build,
    stale =
      build?.version !== pr.version ||
      engine !== build.engine ||
      build.year !== pref.year ||
      !!build.draft !== pref.draft ||
      status !== 'Saved'
  const src = build?.preview ? '/pdf/' + id + '?root=' + encodeURIComponent(root) + '&v=' + stamp : ''
  const base = (p: string) => p.split('/').pop()
  function wrap(before: string, after = '', placeholder = 'text') {
    const v = view.current
    if (!v || binary(file) || editingMode !== 'Editing') return
    const { from, to } = v.state.selection.main
    const value = placeholder === '' ? '' : v.state.sliceDoc(from, to) || placeholder
    v.dispatch({
      changes: { from, to, insert: before + value + after },
      selection: { anchor: from + before.length, head: from + before.length + value.length },
    })
    v.focus()
  }
  async function add(dir = false, prefix = '', content = '', isBinary = false, defaultName = '') {
    const input = prompt(
      dir ? 'Folder name' : 'File name',
      prefix + (display(defaultName) || (dir ? 'folder' : 'untitled')),
    )?.trim()
    if (!input) return
    const path = dir
      ? input + '/.keep'
      : defaultName.endsWith('.tex') && !input.endsWith('.tex')
        ? input + '.tex'
        : /\.[^/]+$/.test(input)
          ? input
          : input + '.tex'
    await flush()
    await call('write_file', { path, content, binary: isBinary, rev: 0 })
    await refresh()
    if (!dir) await load(path)
  }
  async function action(k: string, path: string, target: string) {
    if (k === 'New file') return add(false, target)
    if (k === 'New folder') return add(true, target)
    if (k === 'Upload file')
      return pick('', async (f) => add(false, target, await base64(f), true, f.name))
    await flush()
    if (k === 'Copy path') {
      await navigator.clipboard.writeText(path)
      return flash('Path copied')
    }
    if (k === 'Download') return flash('Saved to ' + (await call('export_file', { path })).file)
    if (k === 'Set as main') return settings({ root: path })
    if (k === 'Duplicate file')
      return add(
        false,
        '',
        (await call('read_file', { path, binary: true })).content,
        true,
        display(path) + '-copy' + (path.endsWith('.tex') ? '' : path.slice(path.lastIndexOf('.'))),
      )
    if (k === 'Delete' && !confirm('Delete ' + display(path) + '?')) return
    if (k === 'Rename' && target === path) return
    const rev = path === session.file ? session.rev : pr.files.find((f: any) => f.path === path)?.rev
    session.moving = true
    try {
      const result = await call(k.toLowerCase(), { path, to: target, rev })
      if (k === 'Rename') {
        if (path === session.file) {
          session.file = target
          session.rev = result.rev
          setFile(target)
        }
        if (session.cache.has(path)) {
          session.cache.set(target, session.cache.get(path))
          session.cache.delete(path)
        }
        setTabs((t) => t.map((f) => (f === path ? target : f)))
      } else {
        setTabs((t) => t.filter((f) => f !== path))
        if (path === session.file) await load(pr.root)
      }
      await refresh()
    } finally {
      session.moving = false
    }
  }
  async function history() {
    await flush()
    setHist(await call('get_history', { path: file }))
    setOld(null)
    setMode('Version history')
  }
  const leave = async () => {
    await flush()
    home()
  }
  const v = file && !binary(file) ? view.current : null
  const sel = v?.state.selection.main
  const quote = v && sel ? v.state.sliceDoc(sel.from, sel.to) : ''
  const sourceLine = doc.split('\n')[pos[0] - 1] || ''
  const equation = pref.equations ? sourceLine.match(/\$([^$]+)\$/)?.[1] : ''
  async function comment(body: string) {
    if (!v || !sel) return
    await flush()
    await call('post', {
      kind: 'review',
      path: file,
      body,
      anchor: { line: pos[0], from: sel.from, to: sel.to, quote, rev: session.rev },
    })
  }
  const warned = new Set<string>(
    (build?.logs || '')
      .split(/^Run number [0-9]+ of rule '/m)
      .at(-1)
      .match(/^(?:LaTeX|Package [^ ]+|Class [^ ]+|pdfTeX) Warning:.+$/gm) || [],
  ).size
  const diagnostic = busy ? '…' : !build ? '' : !build.ok ? '!' : warned || ''
  const state = busy
    ? 'Compiling'
    : cancelled
      ? 'Cancelled'
      : !build
        ? 'Idle'
        : stale
          ? 'Changes pending'
          : !build.ok
            ? 'Error'
            : warned
              ? warned + ' warning(s)'
              : 'Compiled successfully'
  const syncReady = !!(
    file &&
    !binary(file) &&
    build?.ok &&
    !busy &&
    !stale &&
    pref.viewer === 'Overleaf'
  )
  session.syncReady = syncReady
  const zoomCommands = ['Zoom in', 'Zoom out', 'Fit to width', 'Fit to height', 'Presentation mode']
  function selectPanel(s: string) {
    setPanel(s)
    if (s !== 'AI assistant') setDock(false)
  }
  const layout = full === 'code' ? 'Editor only' : full === 'pdf' ? 'PDF only' : 'Split view'
  const checks = [
    layout,
    editingMode,
    pref.auto ? 'Auto compile' : '',
    pref.stop ? 'Stop on first error' : 'Try to compile despite errors',
    pref.draft ? 'Skip images (draft mode)' : '',
    pref.tabs ? 'Show editor tabs' : '',
    pref.crumbs ? 'Show breadcrumbs' : '',
    pref.equations ? 'Show equation preview' : '',
    focusMode ? 'Focus mode' : '',
    typeof zoom === 'number' ? zoom + '%' : zoom === 'width' ? 'Fit to width' : 'Fit to height',
  ]
  const toggle: Record<string, keyof typeof pref> = {
    'Auto compile': 'auto',
    'Skip images (draft mode)': 'draft',
    'Show editor tabs': 'tabs',
    'Show breadcrumbs': 'crumbs',
    'Show equation preview': 'equations',
    Invert: 'invert',
  }
  const inserts: Record<string, string[]> = {
    Bold: ['\\textbf{', '}'],
    Italics: ['\\textit{', '}'],
    'Bullet list': ['\\begin{itemize}\n  \\item ', '\n\\end{itemize}'],
    'Numbered list': ['\\begin{enumerate}\n  \\item ', '\n\\end{enumerate}'],
    'Inline math': ['$', '$', 'x^2'],
    'Display math': ['\\[\n', '\n\\]', 'x^2'],
    Equation: ['\\begin{equation}\n', '\n\\end{equation}', 'x^2'],
    'Aligned equations': ['\\begin{align}\n', '\n\\end{align}', 'x &= y'],
    Abstract: ['\\begin{abstract}\n', '\n\\end{abstract}'],
    Keywords: ['\\textbf{Keywords:} ', '', 'keywords'],
    Title: ['\\title{', '}'],
    'Cross reference': ['\\ref{', '}', 'label'],
    'Tabular environment': ['\\begin{tabular}{ll}\n', '\n\\end{tabular}', 'a & b'],
    'Insert table': [
      '\\begin{table}\n\\centering\n\\begin{tabular}{ll}\n',
      '\n\\end{tabular}\n\\end{table}',
      'a & b',
    ],
  }
  async function run(k: string) {
    if (tools.includes(k)) {
      selectPanel(k)
      return
    }
    if (newItems.includes(k)) return action(k, '', '')
    if (k in toggle) {
      const t = toggle[k]
      update(t, !pref[t])
      return
    }
    if (k === 'Stop on first error' || k === 'Try to compile despite errors')
      return update('stop', k.startsWith('Stop'))
    if (k === 'Settings' || k === 'Compiler settings') {
      setTab(k === 'Settings' ? 0 : 2)
      session.restoreFocus = document.activeElement
      setMode('Settings')
      return
    }
    if (k === 'View logs') return setMode('Build log')
    if (k === 'Show version history') {
      if (!file || binary(file)) return flash('Open a source file first')
      return history()
    }
    if (k === 'Download as PDF') return download()
    if (k === 'Download as source (.zip)') return download(true)
    if (k.startsWith('Export as')) {
      await flush()
      flash('Converting document…')
      const out = await call('convert', { format: k.match(/\.(\w+)\)/)?.[1] })
      flash('Saved to ' + out.file)
      return
    }
    if (k === 'Recompile' || k === 'Clear cache and recompile') return busy ? call('cancel') : compile()
    if (k === 'Open PDF in separate tab') {
      if (src) window.open(src, '_blank', 'noopener')
      else flash('Compile first')
      return
    }
    if (k === 'Rename') {
      const name = prompt('Project name', pr.name)?.trim()
      if (name) return settings({ name })
      return
    }
    if (k === 'Make a copy') {
      const name = prompt('Copy name', pr.name + ' copy')
      if (name) {
        await flush()
        openProject((await call('duplicate', { name })).id)
      }
      return
    }
    if (k === 'Focus mode') {
      setFocusMode(!focusMode)
      if (!focusMode) setFull('code')
      else setFull('')
      return
    }
    if (['Split view', 'PDF only', 'Editor only'].includes(k)) {
      setFull(k === 'PDF only' ? 'pdf' : k === 'Editor only' ? 'code' : '')
      return
    }
    if (zoomCommands.includes(k) || k.endsWith('%')) return session.pdf?.(k)
    if (editing.includes(k)) {
      setEditing(k)
      if (k === 'Reviewing') selectPanel('Review panel')
      return
    }
    if (k === 'Comment') {
      selectPanel('Review panel')
      requestAnimationFrame(() =>
        document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Comment"]')?.focus(),
      )
      return
    }
    if (k === 'Upload image')
      return pick('image/*', async (f) => {
        await call('write_file', { path: f.name, rev: 0, binary: true, content: await base64(f) })
        await refresh()
        wrap('\\includegraphics{', '}', f.name)
      })
    if (k === 'Citation') {
      const refs = []
      for (const f of pr.files.filter(
        (f: any) => f.path.endsWith('.bib') && (pref.bib === 'Automatic' || pref.bib === f.path),
      )) {
        const text = (await call('read_file', { path: f.path })).content
        for (const m of text.matchAll(/@\w+\s*\{\s*([^,]+),/g)) refs.push(m[1])
      }
      setRefs(refs)
      setMode(k)
      return
    }
    if (k === 'Find') {
      if (v) {
        setFull((x) => (x === 'pdf' ? '' : x))
        openSearchPanel(v)
      }
      return
    }
    if (k === 'Select all' && v) {
      v.focus()
      return selectAll(v)
    }
    if (k === 'Command palette') setQuery('')
    if (
      [
        'Undo',
        'Redo',
        'Increase indentation',
        'Decrease indentation',
        ...styles,
        ...Object.keys(inserts),
        'Link',
        'Insert figure',
        'Symbol',
      ].includes(k)
    ) {
      if (!v || binary(file) || editingMode !== 'Editing')
        return flash('Switch to Editing mode in a source file')
      if (k === 'Undo' || k === 'Redo') {
        v.focus()
        return (k === 'Undo' ? undo : redo)(v)
      }
      if (k.endsWith('indentation')) return (k.startsWith('Increase') ? indentMore : indentLess)(v)
      if (styles.includes(k)) {
        const line = v.state.doc.lineAt(v.state.selection.main.head),
          text = line.text.replace(/^\\(?:sub)*(?:section|paragraph)\*?\{(.*)\}$/, '$1')
        const insert = k === 'Normal' ? text : '\\' + k.toLowerCase() + '{' + (text || 'Heading') + '}'
        v.dispatch({ changes: { from: line.from, to: line.to, insert } })
        v.focus()
        return
      }
      if (k === 'Link') {
        const href = prompt('Link URL', 'https://')
        if (href) wrap('\\href{' + href + '}{', '}')
        return
      }
      if (k === 'Insert figure') {
        const name = prompt('Image path', pr.files.find((f: any) => binary(f.path))?.path || 'image.png')
        if (name)
          wrap(
            '\\begin{figure}\n\\centering\n\\includegraphics[width=\\linewidth]{' +
              name +
              '}\n\\caption{',
            '}\n\\end{figure}',
            'Caption',
          )
        return
      }
      if (inserts[k]) {
        const [a, b, c] = inserts[k]
        return wrap(a, b, c)
      }
    }
    setMode(k)
  }
  session.run = run
  const visible = !!panel && !focusMode
  const explorerVisible = visible && !dock
  const cols =
    '40px ' +
    (explorerVisible ? side : 0) +
    'px ' +
    (explorerVisible ? 7 : 0) +
    'px ' +
    (full === 'pdf' ? '0px' : 'minmax(0,' + (full ? 1 : split) + 'fr)') +
    ' ' +
    (full ? 0 : 7) +
    'px ' +
    (full === 'code' ? '0px' : 'minmax(0,' + (full ? 1 : 100 - split) + 'fr)') +
    (dock && visible ? ' 310px' : '')
  const sideBody =
    panel === 'File tree' ? (
      <Explorer
        pr={pr}
        active={file}
        load={load}
        action={action}
        rename={rename}
        setRename={setRename}
        close={() => selectPanel('')}
        doc={doc}
        pos={pos}
        jump={jump}
      />
    ) : (
      <SidePanel
        key={panel}
        panel={panel}
        close={() => selectPanel('')}
        call={call}
        load={load}
        file={file}
        send={panel === 'AI assistant' ? flash : comment}
        messages={messages}
        dock={dock}
        toggleDock={() => setDock(!dock)}
        pr={pr}
        selection={quote}
        flush={flush}
      />
    )
  const mapping = 'Source mapping unavailable. Compile the current document first.'
  return (
    <Bus.Provider value={{ run, checks, disabled: src ? [] : ['Open PDF in separate tab'] }}>
      <div
        className={
          'desktop ' +
          (pref.layout === 'Classic' ? 'classic ' : !dark ? 'lightShell ' : '') +
          full +
          (focusMode ? ' focused' : '')
        }
      >
        <ProjectHeader
          themeSwitch={themeSwitch}
          classic={pref.layout === 'Classic'}
          busy={busy}
          name={pr.name}
          leave={leave}
          status={state + ' · ' + status}
        />
        <div className="workGrid" style={{ gridTemplateColumns: cols }}>
          <Rail
            panel={visible ? panel : ''}
            select={(p: string) => {
              setFocusMode(false)
              selectPanel(p)
            }}
          />
          <div className="sidebarHost" style={{ gridColumn: dock ? 7 : 2 }}>
            {visible && sideBody}
          </div>
          <div className="explorerHandle">
            {visible && !dock && (
              <Divider
                label="Explorer width"
                move={(n: number) => {
                  const w = Math.max(178, Math.min(440, side + n))
                  setSide(w)
                  $.explorer = w
                }}
              >
                <button title="Hide explorer" onClick={() => selectPanel('')}>
                  <ChevronLeft />
                </button>
              </Divider>
            )}
          </div>
          <section className="editPane">
            {pref.tabs && (
              <DocTabs
                tabs={tabs}
                file={file}
                load={load}
                rename={(p: string) => {
                  selectPanel('File tree')
                  setRename(p)
                }}
                close={async (p: string) => {
                  const rest = tabs.filter((t) => t !== p)
                  if (p === file) {
                    await flush()
                    if (rest.length) await load(rest.at(-1)!)
                    else {
                      session.file = ''
                      setFile('')
                      setDoc('')
                    }
                  }
                  setTabs(rest)
                }}
              />
            )}
            <Toolbar visual={visual} setVisual={setVisual} editingMode={editingMode} />
            {pref.crumbs && (
              <div className="crumbPath">
                {display(file)} · {status}
              </div>
            )}
            {file ? (
              binary(file) ? (
                <div className="center">{display(file)} · Binary asset</div>
              ) : (
                <Editor
                  key={key}
                  initial={doc}
                  onChange={change}
                  ready={(v: EditorView) => {
                    view.current = v
                    jump(line)
                  }}
                  position={setPos}
                  cache={session.cache}
                  path={file}
                  pref={pref}
                  editing={editingMode}
                  visual={visual}
                  sample={session.sample && file === 'main.tex'}
                />
              )
            ) : (
              <div className="center">Open a file from the file tree</div>
            )}
            {file && quote && pref.quick && (
              <div className="quick">
                <button onClick={() => run('Bold')}>
                  <Bold />
                </button>
                <button onClick={() => run('Italics')}>
                  <Italic />
                </button>
                <button onClick={() => run('Comment')}>Comment</button>
              </div>
            )}
            {pref.assistant && !sourceLine && (
              <button className="quick" onClick={() => run('AI assistant')}>
                Ask AI
              </button>
            )}
            {equation && (
              <div
                className="formula"
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(equation, { throwOnError: false, trust: false }),
                }}
              />
            )}
          </section>
          <div className="pdfHandle">
            {!full && (
              <Divider
                label="Editor and PDF widths"
                move={(n: number) => {
                  const fraction = Math.min(
                    76,
                    Math.max(24, split + (100 * n) / (innerWidth - (visible ? side : 0) - 54)),
                  )
                  setSplit(fraction)
                  $.split = fraction
                }}
              >
                <div className="syncBtns">
                  <button
                    title={syncReady ? 'Locate line in PDF' : mapping}
                    disabled={!syncReady}
                    onClick={() => sync({ path: file, line: pos[0] })}
                  >
                    <ArrowRight />
                  </button>
                  <button
                    title={syncReady ? 'Locate source' : mapping}
                    disabled={!syncReady}
                    onClick={() => session.pdf?.('Locate source')}
                  >
                    <ArrowLeft />
                  </button>
                </div>
                <button title="Hide PDF" onClick={() => setFull('code')}>
                  <ChevronRight />
                </button>
              </Divider>
            )}
          </div>
          <Preview
            src={src}
            busy={busy}
            sync={sync}
            focus={focus}
            compile={() => run('Recompile')}
            pref={pref}
            zoom={zoom}
            setZoom={setZoom}
            sample={session.sample}
            diagnostic={diagnostic}
            api={session}
          />
        </div>
        {pref.layout === 'Classic' && (
          <div className="studioStatus">
            <button onClick={() => run('View logs')}>
              {build?.ok && !stale && !busy && <CircleCheck />}
              {state}
              <i />
              <Terminal /> Logs
            </button>
            <span className="grow" />
            <CloudCheck />
            {status}
            <i />
            <span>
              Ln {pos[0]}, Col {pos[1]}
            </span>
            <i />
            <button onClick={() => run('Compiler settings')}>
              {
                (
                  { pdflatex: 'pdfLaTeX', xelatex: 'XeLaTeX', lualatex: 'LuaLaTeX' } as Record<
                    string,
                    string
                  >
                )[engine]
              }
            </button>
          </div>
        )}
        {mode === 'Settings' ? (
          <SettingsDialog
            initial={tab}
            pr={pr}
            pref={{ ...pref, theme: dark ? 'Dark' : 'Light' }}
            update={(key: string, value: any) =>
              key === 'theme' ? setDark(value === 'Dark') : update(key, value)
            }
            engine={engine}
            settings={settings}
            run={run}
            close={() => {
              setMode('')
              requestAnimationFrame(() => {
                if (session.restoreFocus?.isConnected) session.restoreFocus.focus()
                else document.querySelector<HTMLButtonElement>('.topMenus button')?.focus()
              })
            }}
          />
        ) : (
          mode && (
            <Modal title={mode} close={() => setMode('')}>
              {mode === 'Command palette' && (
                <>
                  <input
                    placeholder="Find a command"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {palette
                    .filter((k) => k.toLowerCase().includes(query.toLowerCase()))
                    .map((k) => (
                      <button
                        key={k}
                        onClick={() => {
                          setMode('')
                          run(k)
                        }}
                      >
                        {k}
                      </button>
                    ))}
                </>
              )}
              {mode === 'Keyboard shortcuts' &&
                Object.entries(shortcuts).map(([k, v]) => (
                  <p key={k}>
                    {k} · Ctrl {v}
                  </p>
                ))}
              {mode === 'Word count' && (
                <p>
                  {display(file)} ·{' '}
                  {doc
                    .replace(/%.*/g, '')
                    .replace(/\\[a-z]+/gi, '')
                    .match(/[\p{L}\p{N}]+/gu)?.length || 0}{' '}
                  words (approximate)
                </p>
              )}
              {mode === 'Symbol' && (
                <div className="row wrap">
                  {'α β γ ϵ θ λ μ π σ Ω ∞ ± × ≤ ≥ ≠ → ∑ ∫'.split(' ').map((s, i) => (
                    <button
                      key={s}
                      onClick={() => {
                        wrap(
                          '\\ensuremath{\\' +
                            'alpha beta gamma epsilon theta lambda mu pi sigma Omega infty pm times leq geq neq to sum int'.split(
                              ' ',
                            )[i] +
                            '}',
                          '',
                          '',
                        )
                        setMode('')
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {mode === 'Citation' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    wrap('\\cite{' + new FormData(e.currentTarget).get('key') + '}', '', '')
                    setMode('')
                  }}
                >
                  <input name="key" placeholder="Search or enter a citation key" required list="refs" />
                  <datalist id="refs">
                    {refs.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </datalist>
                  <button>Insert citation</button>
                </form>
              )}
              {mode === 'Share' && <Share id={id} />}
              {mode === 'Submit' && (
                <>
                  <p>Download your submission for delivery. No submission service is connected.</p>
                  <button onClick={() => download()}>Download as PDF</button>
                  <button onClick={() => download(true)}>Download source</button>
                </>
              )}
              {mode === 'Documentation' && (
                <>
                  <p>
                    Choose a file from the tree. Double-click to rename. Set the main document in
                    Compiler settings. Press Ctrl+Enter to compile and double-click PDF text to jump back
                    to its source.
                  </p>
                  <button onClick={() => run('Keyboard shortcuts')}>Keyboard shortcuts</button>
                  <button onClick={() => run('MCP setup')}>MCP setup</button>
                  <a
                    href="https://www.latex-project.org/help/documentation/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    LaTeX documentation ↗
                  </a>
                </>
              )}
              {mode === 'MCP setup' && (
                <>
                  <p>Open a fresh Codex or Claude Code session. Use the following prompt.</p>
                  <pre>
                    Use latex-studio to list files in project {pr.name} ({id}). Read {file} and suggest
                    changes before editing.
                  </pre>
                  <p>
                    MCP uses the actual source extension. AI tools can read and edit all local projects.
                  </p>
                </>
              )}
              {mode === 'Contact us' && (
                <p>
                  This local installation has no support mailbox. Use the Issues page of your deployment
                  repository.
                </p>
              )}
              {mode.startsWith('Upgrade') && (
                <p>Local edition · No subscription required. Compile speed depends on your computer.</p>
              )}
              {mode === 'Conflict' && (
                <>
                  <p>
                    This file changed in another client. Keep your draft as a separate file or reload the
                    latest version.
                  </p>
                  <button
                    onClick={async () => {
                      await call('write_file', {
                        path: 'draft-' + Date.now() + '-' + base(file),
                        content: session.text,
                        rev: 0,
                      })
                      session.dirty = false
                      await load(
                        session.pr.files.some((f: any) => f.path === session.file)
                          ? session.file
                          : session.pr.root,
                        0,
                        true,
                      )
                      setMode('')
                    }}
                  >
                    Save draft and reload
                  </button>
                  <button
                    onClick={() => {
                      session.dirty = false
                      load(pr.files.some((f: any) => f.path === file) ? file : root, 0, true)
                      setMode('')
                    }}
                  >
                    Discard draft
                  </button>
                </>
              )}
              {mode === 'Version history' && (
                <>
                  <p>{display(file)}</p>
                  <select
                    defaultValue=""
                    onChange={async (e) =>
                      setOld(await call('read_file', { path: file, rev: +e.target.value }))
                    }
                  >
                    <option value="" disabled>
                      Compare a revision
                    </option>
                    {hist.map((h) => (
                      <option key={h.rev} value={h.rev}>
                        {new Date(h.time).toLocaleString()} · {h.author} #{h.rev}
                      </option>
                    ))}
                  </select>
                  {old && (
                    <>
                      <pre>
                        {diffLines(doc, old.content).map((d, i) => (
                          <span className={d.added ? 'added' : d.removed ? 'removed' : ''} key={i}>
                            {d.value}
                          </span>
                        ))}
                      </pre>
                      <button
                        className="primary"
                        onClick={async () => {
                          if (!confirm('Restore this revision?')) return
                          await call('restore_revision', {
                            path: file,
                            rev: session.rev,
                            sourceRev: old.rev,
                          })
                          setMode('')
                        }}
                      >
                        Restore revision
                      </button>
                    </>
                  )}
                </>
              )}
              {mode === 'Build log' && (
                <>
                  {Array.from(
                    (build?.logs || '').matchAll(
                      /^(.+?\.\w+):(\d+): (.+)$/gm,
                    ) as Iterable<RegExpMatchArray>,
                  ).map(([text, p, n], i) => (
                    <button
                      className="result"
                      key={i}
                      onClick={() => {
                        setMode('')
                        setFull('')
                        load(p.replace(/^\.\//, ''), +n)
                      }}
                    >
                      {text}
                    </button>
                  ))}
                  <pre>{build?.logs || 'No logs yet.'}</pre>
                </>
              )}
            </Modal>
          )
        )}
      </div>
    </Bus.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

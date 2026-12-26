import { useState, useContext, useRef } from 'react'
import {
  FileText,
  Search,
  FileCode2,
  MessageSquareText,
  MessagesSquare,
  Sparkles,
  CircleHelp,
  Settings,
  ChevronDown,
  ChevronRight,
  Plus,
  ListFilter,
  X,
  EllipsisVertical,
  Folder,
  Star,
  Send,
  PanelRight,
  PanelLeft,
  List,
} from 'lucide-react'
import { Bus, Menu, newItems } from './menus'
import { display } from './settings'
export const tools = [
  'File tree',
  'Project search',
  'Integrations',
  'Review panel',
  'Chat',
  'AI assistant',
]
const icons = [FileText, Search, FileCode2, MessageSquareText, MessagesSquare, Sparkles]
export function Rail({ panel, select }: any) {
  const { run } = useContext(Bus)
  return (
    <div className="rail">
      <div
        role="tablist"
        aria-orientation="vertical"
        onKeyDown={(e) => {
          const n = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          if (n) {
            e.preventDefault()
            const i = (tools.indexOf(panel) + n + tools.length) % tools.length
            select(tools[i])
            ;(e.currentTarget.children[i] as HTMLElement).focus()
          }
        }}
      >
        {tools.map((t, i) => {
          const Icon = icons[i]
          return (
            <button
              role="tab"
              aria-selected={panel === t}
              aria-label={t}
              title={t}
              key={t}
              onClick={() => select(t === panel ? '' : t)}
            >
              <Icon />
            </button>
          )
        })}
      </div>
      <span className="grow" />
      <button title="Help" onClick={() => run('Documentation')}>
        <CircleHelp />
      </button>
      <button title="Settings" onClick={() => run('Settings')}>
        <Settings />
      </button>
    </div>
  )
}
export function Divider({ label, move, horizontal = false, children }: any) {
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation={horizontal ? 'horizontal' : 'vertical'}
      tabIndex={0}
      className={'divider ' + (horizontal ? 'horizontal' : '')}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        const start = horizontal ? e.clientY : e.clientX
        el.onpointermove = (ev) => move((horizontal ? ev.clientY : ev.clientX) - start)
        el.onlostpointercapture = () => (el.onpointermove = null)
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        const n = ['ArrowDown', 'ArrowRight'].includes(e.key)
          ? 10
          : ['ArrowUp', 'ArrowLeft'].includes(e.key)
            ? -10
            : 0
        if (n) {
          e.preventDefault()
          move(n)
        }
      }}
    >
      {children}
    </div>
  )
}
type FileEntry = { path: string; rev: number }
export function outlineOf(doc: string) {
  return doc.split('\n').flatMap((line, i) => {
    const m = line.match(
      /^\s*\\(chapter|(?:sub){0,2}section|(?:sub)?paragraph)\*?(?:\[[^\]]*\])?\{(.+?)\}/,
    )
    return m ? [{ name: m[2], line: i + 1, depth: m[1].split('sub').length - 1 }] : []
  })
}
function FileRows({ ctx, prefix = '', depth = 0 }: any) {
  const { pr, active, load, action, rename, setRename, sort, open, setOpen } = ctx
  const [closed, fold] = useState<string[]>([])
  const names = Array.from(
    new Set<string>(
      pr.files
        .filter((f: FileEntry) => f.path.startsWith(prefix))
        .map((f: FileEntry) => f.path.slice(prefix.length).split('/')[0]),
    ),
  ).filter((n) => n !== '.keep')
  const dir = (n: string) => pr.files.some((f: FileEntry) => f.path.startsWith(prefix + n + '/'))
  const rank = (n: string) => (sort === 'File type' ? n.split('.').pop()! + n : n)
  return names
    .sort(
      (a, b) =>
        Number(dir(b)) - Number(dir(a)) ||
        (sort.includes('Descending') ? -1 : 1) * rank(a).localeCompare(rank(b)),
    )
    .map((name) => {
      const path = prefix + name,
        d = dir(name),
        current = path === active,
        collapsed = closed.includes(path)
      function renameNow(input: HTMLInputElement) {
        if (input.dataset.done) return
        input.dataset.done = '1'
        const v = input.value.trim()
        setRename('')
        if (v && v !== display(name))
          action(
            'Rename',
            path,
            prefix + v + (name.endsWith('.tex') && !v.endsWith('.tex') ? '.tex' : ''),
          )
      }
      return (
        <div key={path}>
          <div
            className={'fileRow ' + (current ? 'chosen' : '')}
            style={{ paddingLeft: depth * 12 + 5 }}
            onContextMenu={(e) => {
              e.preventDefault()
              setOpen(path)
            }}
            onDoubleClick={() => {
              if (!d) setRename(path)
            }}
          >
            {rename === path ? (
              <input
                aria-label="Rename file"
                autoFocus
                onFocus={(e) => e.target.select()}
                defaultValue={display(name)}
                onBlur={(e) => renameNow(e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') renameNow(e.currentTarget)
                  if (e.key === 'Escape') {
                    e.currentTarget.dataset.done = '1'
                    setRename('')
                  }
                }}
              />
            ) : (
              <button
                className="fileLabel"
                title={display(path)}
                onClick={() =>
                  d ? fold(collapsed ? closed.filter((k) => k !== path) : [...closed, path]) : load(path)
                }
              >
                {d ? (
                  <>
                    {collapsed ? <ChevronRight /> : <ChevronDown />}
                    <Folder />
                  </>
                ) : (
                  <FileText />
                )}
                <span>{display(name)}</span>
              </button>
            )}
            <Menu
              label={'Actions for ' + display(name)}
              css={'rowActions ' + (current || path === open ? 'shown' : '')}
              items={
                d
                  ? newItems
                  : [
                      'Rename',
                      'Copy path',
                      'Download',
                      'Delete',
                      ...(path !== pr.root && path.endsWith('.tex') ? ['Set as main'] : []),
                      'Duplicate file',
                      '/',
                      ...newItems,
                    ]
              }
              open={path === open}
              onOpen={(b) => setOpen(b ? path : '')}
              onRun={(k) =>
                k === 'Rename' ? setRename(path) : action(k, path, d ? path + '/' : prefix)
              }
            >
              <EllipsisVertical />
            </Menu>
          </div>
          {d && !collapsed && <FileRows prefix={path + '/'} depth={depth + 1} ctx={ctx} />}
        </div>
      )
    })
}
export function Explorer(ctx: any) {
  const [tree, showTree] = useState(true),
    [outline, showOutline] = useState(true),
    [open, setOpen] = useState(''),
    [sort, setSort] = useState('Name Ascending ↓'),
    [height, setHeight] = useState(Number(localStorage.treeHeight) || 0)
  const ref = useRef<HTMLDivElement>(null)
  const sections = outlineOf(ctx.doc),
    selected = sections.filter((s) => s.line <= ctx.pos[0]).at(-1)
  return (
    <div
      className="explorer"
      ref={ref}
      style={{
        gridTemplateRows:
          (tree
            ? outline
              ? height
                ? 'minmax(36px,min(' + height + 'px, 100% - 42px))'
                : 'minmax(0,1fr)'
              : '1fr'
            : '36px') +
          ' 6px ' +
          (outline ? 'minmax(0,' + (height || !tree ? '1fr' : '1fr') + ')' : '36px'),
      }}
    >
      <div className="treeBox">
        <div className="panelTitle">
          <button onClick={() => showTree(!tree)}>
            {tree ? <ChevronDown /> : <ChevronRight />}File tree
          </button>
          <span className="grow" />
          <Menu label="Add" items={newItems}>
            <Plus />
          </Menu>
          <Menu
            label="Sort"
            items={[
              '#Sort by',
              sort === 'Name Ascending ↓' ? 'Name Ascending ↓' : 'Name Descending ↑',
              'File type',
            ]}
            onRun={(s) =>
              setSort(
                s === 'File type'
                  ? s
                  : sort === 'Name Ascending ↓'
                    ? 'Name Descending ↑'
                    : 'Name Ascending ↓',
              )
            }
          >
            <ListFilter />
          </Menu>
          <button title="Close file tree" onClick={ctx.close}>
            <X />
          </button>
        </div>
        {tree && (
          <div className="treeRows">
            <FileRows ctx={{ ...ctx, sort, open, setOpen }} />
          </div>
        )}
      </div>
      <Divider
        horizontal
        label="Tree and outline"
        move={(delta: number) => {
          const h = ref.current!.clientHeight
          const n = Math.round(Math.min(h - 42, Math.max(36, (height || (h - 6) / 2) + delta)))
          setHeight(n)
          localStorage.treeHeight = String(n)
        }}
      />
      <div className="treeBox">
        <div className="panelTitle">
          <button onClick={() => showOutline(!outline)}>
            {outline ? <ChevronDown /> : <ChevronRight />}File outline
          </button>
        </div>
        {outline && (
          <div className="outlineRows">
            {sections.map((s) => (
              <button
                key={s.line}
                style={{ paddingLeft: 4 + s.depth * 10 }}
                className={s === selected ? 'chosen' : ''}
                onClick={() => ctx.jump(s.line)}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
export type Message = {
  mid: number
  kind: 'review' | 'chat'
  body: string
  path: string
  anchor: string
  time: number
  resolved: number
  parent: number | null
}
export const integrations = [
  ['GitHub repository sync', 'Sync project files with a GitHub repository.'],
  ['Git clone', 'Work with a remote Git repository.'],
  ['Dropbox sync', 'Keep a Dropbox folder synchronized.'],
]
export function SidePanel({
  panel,
  close,
  call,
  load,
  file,
  send,
  messages,
  dock,
  toggleDock,
  pr,
  selection,
  flush,
}: any) {
  const [query, Q] = useState(''),
    [flags, F] = useState<Record<string, boolean>>({}),
    [results, R] = useState<any[]>([]),
    [overview, O] = useState(false),
    [draft, D] = useState(''),
    [reply, P] = useState(0),
    [searched, S] = useState(false)
  const { run } = useContext(Bus)
  const review = panel === 'Review panel',
    ai = panel === 'AI assistant'
  const threads: Message[] = messages.filter(
    (m: Message) =>
      m.kind === (review ? 'review' : 'chat') && (!review || overview || file === m.path) && !m.parent,
  )
  const copy = async () => {
    await navigator.clipboard.writeText(
      'Use the latex-studio MCP server. Project ' +
        pr.name +
        ' (id ' +
        pr.id +
        '), file ' +
        file +
        '. ' +
        draft +
        (selection ? '\nSelected text: ' + selection : ''),
    )
    send('Prompt copied. Paste into Claude Code or Codex.')
  }
  return (
    <div className="sideContent">
      <div className="panelTitle">
        <strong>
          {{ 'Project search': 'Search', Chat: 'Collaborator chat' }[panel as string] || panel}
        </strong>
        <span className="grow" />
        <button title="Close panel" onClick={close}>
          <X />
        </button>
      </div>
      {panel === 'Project search' ? (
        <>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await flush()
              R(await call('search_project', { query, ...flags }))
              S(true)
            }}
          >
            <input
              placeholder="Search all project files"
              aria-label="Search all project files"
              required
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            <div className="options">
              {[
                ['matchCase', 'Aa', 'Match case'],
                ['regex', '[.*]', 'Regular expression'],
                ['whole', 'W', 'Whole word'],
              ].map(([k, v, t]) => (
                <button
                  type="button"
                  key={k}
                  title={t}
                  aria-pressed={!!flags[k]}
                  onClick={() => F({ ...flags, [k]: !flags[k] })}
                >
                  {v}
                </button>
              ))}
              <button className="green">Search</button>
            </div>
          </form>
          <div className="sideScroll">
            {searched && !results.length && <p>No matches</p>}
            {results.map((r, i) => (
              <div key={i}>
                {results[i - 1]?.path !== r.path && <strong>{display(r.path)}</strong>}
                <button className="match" onClick={() => load(r.path, r.line)}>
                  {r.line} · {r.text}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : panel === 'Integrations' ? (
        <div className="sideScroll">
          <h3>Local MCP</h3>
          <p>Use latex-studio in Codex or Claude Code.</p>
          <button onClick={() => run('MCP setup')}>Connection guide</button>
          {integrations.map(([k, d]) => (
            <section key={k}>
              <h3>{k}</h3>
              <small>
                <Star /> Premium · Not connected
              </small>
              <p>{d}</p>
            </section>
          ))}
        </div>
      ) : ai ? (
        <>
          <div className="options">
            <button onClick={() => D('')}>
              <Plus />
              Start new chat
            </button>
            <button title={dock ? 'Move to the left' : 'Move to the right'} onClick={toggleDock}>
              {dock ? <PanelLeft /> : <PanelRight />}
            </button>
          </div>
          <div role="log" className="sideScroll">
            <h3>Advanced tools</h3>
            <button disabled className="match">
              Scan for unsupported statements
            </button>
            <h3>Start a chat</h3>
            <p>No chat provider connected. Send your prompt through the MCP client of your choice.</p>
            <button onClick={() => run('MCP setup')}>MCP setup</button>
          </div>
          <textarea
            placeholder="Ask about this file"
            value={draft}
            onChange={(e) => D(e.target.value)}
          />
          <button className="green" onClick={copy}>
            Copy prompt
          </button>
        </>
      ) : (
        <>
          {review && (
            <div className="options">
              <button aria-pressed={!overview} onClick={() => O(false)}>
                Current file
              </button>
              <button aria-pressed={overview} onClick={() => O(true)}>
                <List />
                Overview
              </button>
            </div>
          )}
          <div className="sideScroll" role="log" aria-label={review ? 'Threads' : 'Chat'}>
            {!threads.length && (
              <>
                <h3>{review ? 'No comments or suggestions' : 'No messages yet'}</h3>
                <p>
                  {review
                    ? 'Select text in the editor and add a comment.'
                    : 'Start a conversation in this local project.'}
                </p>
              </>
            )}
            {threads.map((m) => {
              const loc = JSON.parse(m.anchor)
              return (
                <section key={m.mid}>
                  {review && (
                    <button className="match" onClick={() => load(m.path, loc.line, false, loc)}>
                      {display(m.path)} · {loc.line} {loc.quote?.slice(0, 52)}
                    </button>
                  )}
                  <small>Local · {new Date(m.time).toLocaleTimeString()}</small>
                  <p>{m.body}</p>
                  {messages
                    .filter((n: Message) => n.parent === m.mid)
                    .map((n: Message) => (
                      <p key={n.mid}>↳ {n.body}</p>
                    ))}
                  {review && (
                    <div className="options">
                      <button onClick={() => P(m.mid)}>Reply</button>
                      <button onClick={() => call('resolve', { mid: m.mid, resolved: !m.resolved })}>
                        {m.resolved ? 'Reopen' : 'Resolve'}
                      </button>
                    </div>
                  )}
                </section>
              )
            })}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (review && !reply) await send(draft)
              else
                await call('post', {
                  body: draft,
                  kind: review ? 'review' : 'chat',
                  path: file,
                  parent: reply,
                })
              P(0)
              D('')
            }}
          >
            {reply > 0 && (
              <button type="button" onClick={() => P(0)}>
                Replying <X />
              </button>
            )}
            <textarea
              aria-label={review ? 'Comment' : 'Message'}
              placeholder={review ? 'Add comment' : 'Write a message'}
              required
              value={draft}
              onChange={(e) => D(e.target.value)}
            />
            <button className="green">
              <Send />
              {review ? 'Post' : 'Send'}
            </button>
          </form>
        </>
      )}
    </div>
  )
}

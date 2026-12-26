import React, { createContext, useContext } from 'react'
import * as Pop from '@radix-ui/react-dropdown-menu'
import {
  Check,
  ChevronRight,
  ChevronDown,
  History,
  Columns2,
  UserPlus,
  FilePlus,
  FolderPlus,
  Upload,
  Copy,
  Download,
  Settings,
  Undo2,
  Redo2,
  Search,
  Bold,
  Italic,
  List,
  ListOrdered,
  Link2,
  Image,
  Table,
  MessageSquare,
  Omega,
  BookOpen,
  Keyboard,
  Zap,
  Trash2,
  Pencil,
  FileText,
  Monitor,
  PanelLeft,
  PanelRight,
  ExternalLink,
  Maximize,
  Hash,
  Code,
  Play,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
export type Entry = string | { label: string; items: Entry[] }
export type Command = (name: string) => void
const sub = (label: string, items: Entry[]) => ({ label, items })
export const styles = ['Normal', 'Section', 'Subsection', 'Subsubsection', 'Paragraph', 'Subparagraph']
export const layouts = [
  'Split view',
  'Editor only',
  'PDF only',
  'Open PDF in separate tab',
  '/',
  'Focus mode',
]
export const editing = ['Editing', 'Reviewing', 'Viewing']
export const zoomItems = [
  'Zoom in',
  'Zoom out',
  'Fit to width',
  'Fit to height',
  '/',
  'Presentation mode',
  '/',
  '#Zoom to',
  '50%',
  '75%',
  '100%',
  '150%',
  '200%',
  '400%',
]
export const exportsList = [
  'Download as PDF',
  'Download as source (.zip)',
  'Export as Word document (.docx)',
  'Export as Markdown (.md)',
  'Export as HTML (.html)',
]
export const newItems = ['New file', 'New folder', 'Upload file']
export const compileItems: Entry[] = [
  'Upgrade for faster compiles',
  '/',
  '#On error',
  'Stop on first error',
  'Try to compile despite errors',
  '/',
  'Auto compile',
  'Skip images (draft mode)',
  '/',
  'Clear cache and recompile',
  'Compiler settings',
]
export const headerMenus: Record<string, Entry[]> = {
  File: [
    ...newItems,
    'Make a copy',
    '/',
    'Show version history',
    'Word count',
    '/',
    'Submit',
    '/',
    sub('Download', exportsList),
    '/',
    'Settings',
  ],
  Edit: ['Undo', 'Redo', '/', 'Find', 'Select all'],
  Insert: [
    sub('Math', ['Inline math', 'Display math', 'Equation', 'Aligned equations']),
    'Symbol',
    sub('Figure', ['Insert figure', 'Upload image']),
    sub('Table', ['Insert table', 'Tabular environment']),
    'Citation',
    'Link',
    'Cross reference',
    '/',
    'Comment',
    '/',
    'Abstract',
    'Keywords',
    'Title',
  ],
  View: [
    '#Layout options',
    ...layouts,
    '/',
    sub('Editing mode', editing),
    '/',
    '#Editor settings',
    'Show breadcrumbs',
    'Show editor tabs',
    'Show equation preview',
    '/',
    'Command palette',
    '/',
    '#PDF preview',
    'Presentation mode',
    sub('PDF zoom', zoomItems),
  ],
  Format: [
    'Bold',
    'Italics',
    '/',
    'Bullet list',
    'Numbered list',
    'Increase indentation',
    'Decrease indentation',
    '/',
    '#Paragraph styles',
    ...styles,
  ],
  Help: ['Keyboard shortcuts', 'Documentation', '/', 'Contact us'],
}
export const shortcuts: Record<string, string> = {
  Undo: 'Z',
  Redo: 'Y',
  Find: 'F',
  'Select all': 'A',
  'Command palette': 'P',
  Bold: 'B',
  Italics: 'I',
  'Zoom in': '+',
  'Zoom out': '−',
  'Fit to width': '0',
  'Fit to height': '9',
  Recompile: 'Enter',
}
export function flatten(items: Entry[]): string[] {
  return items.flatMap((i) =>
    typeof i === 'string' ? (i === '/' || i.startsWith('#') ? [] : [i]) : flatten(i.items),
  )
}
export const palette = [
  ...new Set([
    ...flatten(Object.values(headerMenus).flat()),
    'Rename',
    'Recompile',
    'View logs',
    'Project search',
    'AI assistant',
    'Chat',
    'Review panel',
    'Integrations',
  ]),
]
const icons: Record<string, any> = {
  'New file': FilePlus,
  'New folder': FolderPlus,
  'Upload file': Upload,
  'Make a copy': Copy,
  'Show version history': History,
  Download,
  Settings,
  Undo: Undo2,
  Redo: Redo2,
  Find: Search,
  Bold,
  Italics: Italic,
  'Bullet list': List,
  'Numbered list': ListOrdered,
  Link: Link2,
  Figure: Image,
  Table,
  Comment: MessageSquare,
  Symbol: Omega,
  Documentation: BookOpen,
  'Keyboard shortcuts': Keyboard,
  'Upgrade for faster compiles': Zap,
  Delete: Trash2,
  Rename: Pencil,
  'Download as PDF': FileText,
  'Split view': Columns2,
  'Editor only': PanelLeft,
  'PDF only': PanelRight,
  'Open PDF in separate tab': ExternalLink,
  'Focus mode': Maximize,
  'Word count': Hash,
  Editing: Pencil,
  'Presentation mode': Monitor,
  'Inline math': Code,
  Recompile: Play,
  'Name Ascending ↓': ArrowDown,
  'Name Descending ↑': ArrowUp,
}
export const Bus = createContext<{ run: Command; checks: string[]; disabled: string[] }>({
  run: () => {},
  checks: [],
  disabled: [],
})
function ShortcutHint({ name }: { name: string }) {
  return shortcuts[name] ? <small>Ctrl {shortcuts[name]}</small> : null
}
function MenuItem({ name }: { name: string }) {
  const { run, checks, disabled } = useContext(Bus)
  const Icon = checks.includes(name) ? Check : icons[name]
  return (
    <Pop.Item
      className="opt"
      disabled={disabled.includes(name) || name.startsWith('=')}
      onSelect={() => run(name)}
    >
      {Icon ? <Icon /> : <span />}
      <b>{name === 'Compiler settings' ? 'Settings' : name.replace(/^=/, '')}</b>
      <ShortcutHint name={name} />
    </Pop.Item>
  )
}
function Submenu({ item }: { item: Exclude<Entry, string> }) {
  const Icon = icons[item.label]
  return (
    <Pop.Sub>
      <Pop.SubTrigger className="opt">
        {Icon ? <Icon /> : <span />}
        <b>{item.label}</b>
        <ChevronRight />
      </Pop.SubTrigger>
      <Pop.Portal>
        <Pop.SubContent className="popup" collisionPadding={6}>
          <MenuGroup items={item.items} />
        </Pop.SubContent>
      </Pop.Portal>
    </Pop.Sub>
  )
}
function MenuGroup({ items }: { items: Entry[] }) {
  return (
    <Pop.Group>
      {items.map((i, j) =>
        typeof i !== 'string' ? (
          <Submenu key={j} item={i} />
        ) : i === '/' ? (
          <Pop.Separator key={j} />
        ) : i.startsWith('#') ? (
          <Pop.Label key={j}>{i.slice(1)}</Pop.Label>
        ) : (
          <MenuItem name={i} key={j} />
        ),
      )}
    </Pop.Group>
  )
}
export function Menu({
  items,
  label,
  children,
  css = '',
  onRun,
  open,
  onOpen,
  extra,
  align = 'start',
}: {
  items: Entry[]
  label: string
  children: React.ReactNode
  css?: string
  onRun?: Command
  open?: boolean
  onOpen?: (open: boolean) => void
  extra?: React.ReactNode
  align?: 'start' | 'center' | 'end'
}) {
  const bus = useContext(Bus)
  return (
    <Pop.Root modal={false} open={open} onOpenChange={onOpen}>
      <Pop.Trigger className={css} aria-label={label} title={label}>
        {children}
      </Pop.Trigger>
      <Pop.Portal>
        <Pop.Content className="popup" align={align} sideOffset={2} collisionPadding={5}>
          <Bus.Provider value={{ ...bus, run: onRun || bus.run }}>
            {extra}
            <MenuGroup items={items} />
          </Bus.Provider>
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}
import { Square as StopIcon } from 'lucide-react'
export function ProjectHeader({
  themeSwitch,
  classic,
  busy,
  name,
  leave,
  status,
}: {
  themeSwitch: React.ReactNode
  classic: boolean
  busy: boolean
  name: string
  leave: () => void
  status: string
}) {
  const { run } = useContext(Bus)
  return (
    <header className="projectHead">
      <button className="homeMark" title="All projects" onClick={leave}>
        {classic ? (
          <>
            <img width="32" height="32" src="/studio.svg" alt="" />
            <span>LaTeX Studio</span>
          </>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 10Q7 1 21 2Q17 9 10 9M7 11L17 4M18 16a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
          </svg>
        )}
      </button>
      <div className="topMenus">
        {Object.entries(headerMenus).map(([name, items]) => (
          <Menu key={name} label={name} items={items}>
            {name}
          </Menu>
        ))}
      </div>
      <Menu
        label="Menus"
        css="compactMenus"
        items={Object.entries(headerMenus).map(([label, items]) => sub(label, items))}
      >
        Menu
        <ChevronDown />
      </Menu>
      <button className="upgrade" onClick={() => run('Upgrade')}>
        Upgrade
      </button>
      <div className="headingSpace">
        <Menu
          label="Project options"
          css="projectNameBtn"
          align="center"
          items={['Submit', '/', ...exportsList, '/', 'Make a copy', 'Rename']}
        >
          <span>{name}</span>
          <ChevronDown />
        </Menu>
      </div>
      <div className="endBtns">
        {themeSwitch}
        <button title="History" onClick={() => run('Show version history')}>
          <History />
          <span>History</span>
        </button>
        <Menu label="Layout" items={['#Layout options', ...layouts]} align="end">
          <Columns2 />
          <span>Layout</span>
        </Menu>
        <button className="green share" title="Share" onClick={() => run('Share')}>
          <UserPlus />
          <span>Share</span>
        </button>
      </div>
      {classic && (
        <div className="studioActions">
          <div className="green recompile">
            <button title="Compile (Ctrl+Enter)" onClick={() => run('Recompile')}>
              {busy ? <StopIcon /> : <Play fill="currentColor" />}
              <span>{busy ? 'Stop' : 'Compile'}</span>
            </button>
            <Menu label="Compile options" items={compileItems} align="end">
              <ChevronDown />
            </Menu>
          </div>
          <div className="saveActions">
            <button title="Download PDF" onClick={() => run('Download as PDF')}>
              <Download />
              <span>Download</span>
            </button>
            <Menu label="Download options" items={exportsList} align="end">
              <ChevronDown />
            </Menu>
          </div>
        </div>
      )}
      <span role="status" className="sr-only">
        {status}
      </span>
    </header>
  )
}

import { useState, useRef } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  Code,
  SpellCheck,
  FileText,
  BookOpen,
  Brush,
  Bell,
  Settings,
  Landmark,
  ExternalLink,
  X,
} from 'lucide-react'
export const display = (s: string) => s.replace(/\.tex$/i, '')
export const defaults = {
  complete: true,
  brackets: true,
  steady: false,
  check: true,
  tabs: true,
  previewTabs: false,
  bindings: 'None',
  viewer: 'Overleaf',
  crumbs: false,
  equations: true,
  quick: true,
  assistant: false,
  sentence: false,
  language: 'English (American)',
  suggestions: true,
  english: 'English (American)',
  model: 'GPT model, any language',
  year: '2025',
  draft: false,
  stop: false,
  auto: true,
  bib: 'Automatic',
  layout: 'Classic',
  source: 'Follow theme',
  invert: false,
  size: '12px',
  family: 'Lucida / Source Code Pro',
  height: 'Normal',
  notify: 'All project activity',
  dictionary: '',
  blocked: '',
}
export type Pref = typeof defaults
export function usePreferences(id: string) {
  const key = 'workspace2.' + id
  const [pref, set] = useState<Pref>(() => {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    // Older preference records always included the default light editor.
    if (!saved.layout && saved.source === 'textmate') delete saved.source
    return {
      ...defaults,
      ...(['Compact', 'Dark', 'Light'].includes(localStorage.studioAppearance)
        ? {}
        : { family: 'JetBrains Mono', size: '13px' }),
      ...(localStorage.auto !== undefined ? { auto: localStorage.auto === 'true' } : {}),
      ...saved,
      layout: ['Compact', 'Dark', 'Light'].includes(localStorage.studioAppearance)
        ? 'Compact'
        : 'Classic',
    }
  })
  function update(name: string, value: any) {
    if (name === 'layout') localStorage.studioAppearance = value
    set((p) => {
      const next = { ...p, [name]: value }
      localStorage.setItem(key, JSON.stringify(next))
      return next
    })
  }
  return { pref, update }
}
type Row = [string, string, string, (string[] | string)?, boolean?]
const tabs = [
  'Editor',
  'Spelling and language',
  'Compiler',
  'References',
  'Appearance',
  'Project notifications',
  'Account settings',
  'Subscription',
]
const icons = [Code, SpellCheck, FileText, BookOpen, Brush, Bell, Settings, Landmark]
const languages = ['English (American)', 'English (British)']
export function SettingsDialog({ initial, pref, update, pr, engine, settings, close, run }: any) {
  const [tab, setTab] = useState(initial),
    [edit, setEdit] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)
  const files: string[] = pr.files.map((f: any) => f.path),
    bib = files.filter((p) => p.endsWith('.bib'))
  const rows: Row[][] = [
    [
      ['complete', 'Auto-complete', 'Suggest commands while typing.'],
      ['brackets', 'Auto-close brackets', 'Insert matching closing brackets.'],
      ['steady', 'Non-blinking cursor', 'Keep the cursor visible while editing.'],
      ['check', 'Code check', 'Check for unmatched braces while you type.'],
      ['tabs', 'Open files in tabs', 'Keep open files in a tab strip.'],
      ['previewTabs', 'Preview editor tabs', 'Reuse the last unedited preview tab.'],
      ['bindings', 'Keybindings', 'Choose keyboard controls.', ['None', 'Vim', 'Emacs']],
      ['viewer', 'PDF Viewer', 'Choose how to display compiled documents.', ['Overleaf', 'Browser']],
      ['crumbs', 'Breadcrumbs', 'Show the current file path above the editor.'],
      ['equations', 'Equation preview', 'Render the current inline equation.'],
      [
        'quick',
        'Show quick actions on text selection',
        'Offer formatting and comments for selected text.',
      ],
      ['assistant', 'AI shortcut on empty lines', 'Show the assistant shortcut on blank lines.'],
      ['sentence', 'Sentence completion', 'Requires a connected AI provider.', undefined, true],
    ],
    [
      [
        'language',
        'Spellcheck language',
        'Check spelling using a local dictionary.',
        [...languages, 'French', 'German', 'Spanish', 'Off'],
      ],
      ['dictionary', 'Dictionary', 'Manage accepted words for code checks.', 'Edit dictionary'],
      ['suggestions', 'AI language suggestions', 'Requires a connected AI provider.', undefined, true],
      [
        'english',
        'English preference for AI suggestions',
        'Preference for a connected provider.',
        languages,
      ],
      ['model', 'Model', 'AI provider is offline.', ['GPT model, any language'], true],
      ['blocked', 'Blocked language suggestions', 'Manage ignored suggestions.', 'Edit list'],
    ],
    [
      ['root', 'Main document', 'Choose the file to compile.', files.filter((f) => f.endsWith('.tex'))],
      [
        'engine',
        'Compiler',
        'Select a compiler for this document.',
        ['pdflatex', 'xelatex', 'lualatex'],
      ],
      ['year', 'TeX Live version', 'Choose the installed TeX distribution.', ['2025', '2026']],
      ['draft', 'Skip images (draft mode)', 'Replace included graphics with placeholders.'],
      ['stop', 'Stop on first error', 'Stop compilation at the first error.'],
      ['auto', 'Auto compile', 'Recompile after a short pause in typing.'],
    ],
    [
      [
        'bib',
        'Main bibliography file for this project',
        'Choose the source for reference search.',
        ['Automatic', ...bib],
        !bib.length,
      ],
      [
        'search',
        'Reference search',
        'Search citation keys across bibliography entries.',
        'Search',
        !bib.length,
      ],
    ],
    [
      ['theme', 'Overall theme', 'Apply to the dashboard and all projects.', ['Light', 'Dark']],
      [
        'layout',
        'Workspace layout',
        'Keep the same colors when switching layouts.',
        ['Classic', 'Compact'],
      ],
      [
        'source',
        'Editor theme',
        'Choose an independent source theme.',
        ['Follow theme', 'textmate', 'midnight'],
      ],
      ['invert', 'Dark mode PDF preview', 'Invert only the rendered pages.'],
      [
        'size',
        'Editor font size',
        'Set the size of the source text.',
        ['10px', '11px', '12px', '13px', '14px', '16px', '18px', '20px', '24px'],
      ],
      [
        'family',
        'Editor font family',
        'Set the font for code.',
        ['Lucida / Source Code Pro', 'JetBrains Mono', 'Monospace'],
      ],
      [
        'height',
        'Editor line height',
        'Choose spacing between lines.',
        ['Compact', 'Normal', 'Relaxed'],
      ],
    ],
  ]
  const selected: Record<string, string> = { root: pr.root, engine }
  const labels: Record<string, string> = {
    pdflatex: 'pdfLaTeX',
    xelatex: 'XeLaTeX',
    lualatex: 'LuaLaTeX',
  }
  return (
    <Dialog.Root open onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content
          aria-describedby={undefined}
          className="settingsBox"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            closeRef.current?.focus()
          }}
        >
          <div className="settingsTitle">
            <Dialog.Title>Settings</Dialog.Title>
            <Dialog.Close ref={closeRef} title="Close settings">
              <X />
            </Dialog.Close>
          </div>
          <div className="settingsBody">
            <nav>
              {tabs.map((t, i) => {
                const Icon = icons[i]
                return (
                  <button
                    key={t}
                    aria-pressed={tab === i}
                    onClick={() => {
                      setTab(i)
                      setEdit('')
                    }}
                  >
                    <Icon />
                    {t}
                    {i > 5 && <ExternalLink />}
                  </button>
                )
              })}
            </nav>
            <div key={tab} className="settingsRows">
              {rows[tab]?.map(([k, title, desc, options, disabled]) => (
                <div key={k}>
                  <div className="setting">
                    <div>
                      <strong>{title}</strong>
                      <p>{desc}</p>
                    </div>
                    {Array.isArray(options) ? (
                      <select
                        aria-label={title}
                        disabled={disabled}
                        value={selected[k] || pref[k]}
                        onChange={(e) =>
                          k in selected ? settings({ [k]: e.target.value }) : update(k, e.target.value)
                        }
                      >
                        {options.map((o) => (
                          <option value={o} key={o}>
                            {labels[o] || display(o)}
                          </option>
                        ))}
                      </select>
                    ) : options ? (
                      <button
                        className="bordered"
                        disabled={disabled}
                        onClick={() => (k === 'search' ? run('Citation') : setEdit(edit === k ? '' : k))}
                      >
                        {options}
                      </button>
                    ) : (
                      <button
                        className="switch"
                        role="switch"
                        aria-label={title}
                        disabled={disabled}
                        aria-checked={pref[k]}
                        onClick={() => update(k, !pref[k])}
                      />
                    )}
                  </div>
                  {edit === k && (
                    <textarea
                      aria-label={title}
                      placeholder="One entry per line"
                      value={pref[k]}
                      onChange={(e) => update(k, e.target.value)}
                    />
                  )}
                </div>
              ))}
              {tab === 5 &&
                ['All project activity', 'Mentions and replies only', 'Off'].map((v, i) => (
                  <div className="setting" key={v}>
                    <div>
                      <strong>{v}</strong>
                      <p>
                        {
                          [
                            'Show local alerts for new messages and comments.',
                            'Alert me about replies or @mentions in this workspace.',
                            'Do not show local message alerts.',
                          ][i]
                        }
                      </p>
                    </div>
                    <input
                      aria-label={v}
                      type="radio"
                      checked={pref.notify === v}
                      onChange={() => update('notify', v)}
                    />
                  </div>
                ))}
              {tab > 5 && (
                <div className="setting">
                  <div>
                    <strong>{tabs[tab]}</strong>
                    <p>
                      {tab === 6
                        ? 'This installation uses your local computer account.'
                        : 'The desktop edition runs locally without a subscription.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

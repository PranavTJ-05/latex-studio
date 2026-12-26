import { useEffect, useRef } from 'react'
import { EditorView } from 'codemirror'
import { StreamLanguage, HighlightStyle, syntaxHighlighting, foldService } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { tags as t } from '@lezer/highlight'
import { autocompletion, snippetCompletion, type CompletionContext } from '@codemirror/autocomplete'
import { keymap } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import { Prec } from '@codemirror/state'
const completions =
  'section subsection subsection* chapter label ref cite textbf textit emph href input include documentclass usepackage includegraphics title author date item begin end color textcolor fontsize vspace hspace'
    .split(' ')
    .map((k) => snippetCompletion(k + '{#{}}', { label: k, type: 'function' }))
for (const e of ['itemize', 'enumerate', 'equation', 'figure', 'table', 'center', 'align', 'document'])
  completions.push(
    snippetCompletion('begin{' + e + '}\n\t#{}\n\\end{' + e + '}', { label: e, type: 'class' }),
  )
function complete(c: CompletionContext) {
  const m = c.matchBefore(/\\\w*/)
  return m ? { from: m.from + 1, options: completions, validFor: /^\w*$/ } : null
}
const colors = HighlightStyle.define([
  {
    tag: [t.tagName, t.keyword, t.variableName, t.function(t.variableName), t.name],
    color: 'var(--command)',
  },
  { tag: [t.atom, t.string, t.number, t.literal], color: 'var(--value)' },
  { tag: t.comment, color: 'var(--comment)' },
  { tag: t.bracket, color: 'var(--muted)' },
])
import { Compartment, EditorState } from '@codemirror/state'
import {
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  Decoration,
  ViewPlugin,
  highlightSpecialChars,
} from '@codemirror/view'
import { foldGutter, foldKeymap, bracketMatching } from '@codemirror/language'
import { history, defaultKeymap, historyKeymap } from '@codemirror/commands'
import { searchKeymap } from '@codemirror/search'
import { closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { linter, type Diagnostic } from '@codemirror/lint'
import { vim } from '@replit/codemirror-vim'
import { emacs } from '@replit/codemirror-emacs'
import type { Pref } from './settings'
const config = new Compartment()
function visualMarks(v: EditorView) {
  const marks = []
  for (const range of v.visibleRanges) {
    for (let n = v.state.doc.lineAt(range.from).number; n <= v.state.doc.lines; n++) {
      const line = v.state.doc.line(n)
      if (line.from > range.to) break
      if (
        line.number === v.state.doc.lineAt(v.state.selection.main.head).number ||
        line.text.trimStart().startsWith('%')
      )
        continue
      for (const m of line.text.matchAll(
        /\\(section|subsection|subsubsection|paragraph|textbf|textit|emph)\{([^{}]+)\}/g,
      )) {
        const from = line.from + m.index!,
          to = from + m[0].length,
          inner = from + m[1].length + 2
        marks.push(
          Decoration.replace({}).range(from, inner),
          Decoration.mark({ class: 'visual-' + m[1] }).range(inner, to - 1),
          Decoration.replace({}).range(to - 1, to),
        )
      }
    }
  }
  return Decoration.set(marks, true)
}
const visualPlugin = ViewPlugin.fromClass(
  class {
    decorations: ReturnType<typeof visualMarks>
    constructor(v: EditorView) {
      this.decorations = visualMarks(v)
    }
    update(u: any) {
      if (u.docChanged || u.viewportChanged || u.selectionSet) this.decorations = visualMarks(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)
function options(p: Pref, visual: boolean, editing: string) {
  return [
    p.bindings === 'Vim' ? Prec.highest(vim()) : p.bindings === 'Emacs' ? Prec.highest(emacs()) : [],
    EditorState.readOnly.of(editing !== 'Editing'),
    EditorView.editable.of(editing === 'Editing'),
    EditorView.contentAttributes.of({
      spellcheck: 'false',
      lang:
        ({ French: 'fr', German: 'de', Spanish: 'es', 'English (British)': 'en-GB' } as any)[
          p.language
        ] || 'en-US',
    }),
    drawSelection({ cursorBlinkRate: p.steady ? 0 : 1200 }),
    p.complete ? autocompletion({ override: [complete] }) : [],
    p.brackets ? closeBrackets() : [],
    visual ? visualPlugin : syntaxHighlighting(colors),
    p.language === 'Off'
      ? []
      : linter(
          async (v) => {
            const allowed = new Set(p.dictionary.toLowerCase().split(/\s+/))
            const text = v.state.doc.toString()
            const matches = Array.from(text.matchAll(/(?<![\\\p{L}])\p{L}{3,}/gu)).filter(
              (m) =>
                !allowed.has(m[0].toLowerCase()) &&
                !/^(?:onecolentry|itemize|enumerate|document|tabular|textbf|https?)$/.test(m[0]),
            )
            try {
              const resp = await fetch('/api/spelling', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  language: p.language,
                  words: Array.from(new Set(matches.map((m) => m[0]))).slice(0, 5000),
                }),
              })
              if (!resp.ok) return []
              const missed = new Set(await resp.json())
              return matches
                .filter((m) => missed.has(m[0]))
                .map((m) => ({
                  from: m.index!,
                  to: m.index! + m[0].length,
                  severity: 'hint' as const,
                  message: 'Check spelling: ' + m[0],
                }))
            } catch {
              return []
            }
          },
          { delay: 700 },
        ),
    p.check
      ? linter((v) => {
          const stack: number[] = [],
            all: Diagnostic[] = []
          const warn = (from: number) =>
            all.push({ from, to: from + 1, severity: 'warning', message: 'Unmatched brace' })
          let offset = 0
          for (const line of v.state.doc.iterLines()) {
            for (let i = 0; i < line.length; i++) {
              if (line[i] === '\\') {
                i++
                continue
              }
              if (line[i] === '%') break
              if (line[i] === '{') stack.push(i + offset)
              if (line[i] === '}' && !stack.length) warn(i + offset)
              else if (line[i] === '}') stack.pop()
            }
            offset += line.length + 1
          }
          stack.forEach(warn)
          return all
        })
      : [],
  ]
}
export function Editor({
  initial,
  onChange,
  ready,
  position,
  cache,
  path,
  pref,
  editing,
  visual,
  sample,
}: any) {
  const host = useRef<HTMLDivElement>(null),
    ref = useRef<EditorView>(null)
  const callbacks = useRef({ onChange, position })
  callbacks.current = { onChange, position }
  useEffect(() => {
    const saved = cache.get(path),
      reuse = saved?.state.doc.toString() === initial
    const state = reuse
      ? saved.state
      : EditorState.create({
          doc: initial,
          extensions: [
            lineNumbers(),
            highlightActiveLine(),
            highlightActiveLineGutter(),
            highlightSpecialChars(),
            history(),
            bracketMatching(),
            foldGutter(),
            StreamLanguage.define(stex),
            EditorView.lineWrapping,
            config.of(options(pref, visual, editing)),
            keymap.of([
              ...closeBracketsKeymap,
              ...defaultKeymap,
              ...searchKeymap,
              ...historyKeymap,
              ...foldKeymap,
              ...completionKeymap,
              indentWithTab,
            ]),
            foldService.of((s, start, end) => {
              const line = s.doc.lineAt(start)
              const m = line.text.match(/^\s*\\(section|subsection|begin)\{([^}]+)\}/)
              if (!m) return null
              for (let n = line.number + 1; n <= s.doc.lines; n++) {
                const l = s.doc.line(n)
                if (
                  m[1] === 'begin'
                    ? l.text.includes('\\end{' + m[2] + '}')
                    : /^\s*\\(section|subsection|end)\b/.test(l.text)
                )
                  return l.from > end + 1 ? { from: end, to: l.from - 1 } : null
              }
              return null
            }),
            EditorView.updateListener.of((u) => {
              if (u.docChanged) callbacks.current.onChange(u.state.doc.toString())
              if (u.selectionSet || u.docChanged) report(u.view)
            }),
          ],
        })
    function report(v: EditorView) {
      const n = v.state.selection.main.head,
        l = v.state.doc.lineAt(n)
      callbacks.current.position([l.number, n - l.from + 1])
    }
    const view = new EditorView({ state, parent: host.current! })
    ref.current = view
    if (reuse) view.scrollDOM.scrollTop = saved.top
    else if (sample && state.doc.lines > 201) {
      view.dispatch({
        selection: { anchor: state.doc.line(189).to },
        effects: EditorView.scrollIntoView(state.doc.line(184).from, { y: 'start', yMargin: 0 }),
      })
    }
    report(view)
    ready(view)
    return () => {
      cache.set(path, { state: view.state, top: view.scrollDOM.scrollTop })
      view.destroy()
    }
  }, [])
  useEffect(() => {
    ref.current?.dispatch({ effects: config.reconfigure(options(pref, visual, editing)) })
  }, [pref, visual, editing])
  return (
    <div
      ref={host}
      className={
        'editor ' +
        (visual ? 'visual ' : '') +
        (pref.source === 'Follow theme' ? 'followTheme' : pref.source)
      }
      style={
        {
          '--codefont':
            pref.family === 'Monospace'
              ? 'monospace'
              : pref.family === 'JetBrains Mono'
                ? '"JetBrains Mono",monospace'
                : '"Lucida Console","Source Code Pro",monospace',
          '--codesize': pref.size,
          '--pitch': pref.height === 'Normal' ? 1.583 : pref.height === 'Compact' ? 1.3 : 1.9,
        } as React.CSSProperties
      }
    />
  )
}

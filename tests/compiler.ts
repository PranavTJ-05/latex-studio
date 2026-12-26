import test from 'node:test'
import assert from 'node:assert/strict'
import { run, jobs } from '../compiler.ts'
import { template, templates } from '../templates.ts'
for (const name of templates.slice(1)) {
  test('template ' + name, async () => {
    const files = Object.fromEntries(Object.entries(template(name)).map(([k, v]) => [k, Buffer.from(v)]))
    const r = await run('template', files, 'main.tex', 'pdflatex')
    assert.ok(r.ok, r.logs.slice(-1000))
  })
}
test('Biber bibliography and custom style', async () => {
  const files = {
    'main.tex': Buffer.from(String.raw`\documentclass{article}
\usepackage{mystyle}
\usepackage[backend=biber]{biblatex}
\addbibresource{refs.bib}
\begin{document}
\hello~\cite{book}
\printbibliography
\end{document}`),
    'refs.bib': Buffer.from('@book{book,author={Alex Morgan}, title={A book}, year={2024}}'),
    'mystyle.sty': Buffer.from(String.raw`\newcommand{\hello}{Hello}`),
  }
  const r = await run('bib', files, 'main.tex', 'pdflatex')
  assert.ok(r.ok, r.logs.slice(-1800))
  assert.match(r.logs, /Found BibTeX data source|INFO - Writing|Reading.*bbl/)
  assert.doesNotMatch(r.logs.slice(-1100), /undefined references|undefined citations/)
})
test('cancel a build', async () => {
  const pending = run(
    'cancel',
    {
      'main.tex': Buffer.from(
        '\\documentclass{article}\\begin{document}\\loop\\iftrue\\repeat\\end{document}',
      ),
    },
    'main.tex',
    'pdflatex',
  )
  setTimeout(() => jobs.get('cancel')?.(), 1000)
  const r = await pending
  assert.equal(r.logs, 'Cancelled')
  assert.ok(!jobs.has('cancel'))
})

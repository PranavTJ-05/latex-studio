import { spawn, execFile } from 'node:child_process'
import { pack, extract } from 'tar-stream'
import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
export const image = process.env.TEX_IMAGE || 'texlive/texlive:latest'
export const jobs = new Map<string, () => void>()
export const engines = ['pdflatex', 'xelatex', 'lualatex']
export async function run(
  id: string,
  files: Record<string, Buffer>,
  root: string,
  engine: string,
  sync?: string[],
  options: { year?: string; stop?: boolean; draft?: boolean; convert?: string } = {},
) {
  if (jobs.has(id)) throw Error('Already compiling this project')
  if (!engines.includes(engine) || !files[root] || !root.endsWith('.tex'))
    throw Error('Select a .tex file and valid compiler')
  const convert = options.convert
  if (convert && !['html', 'md', 'docx'].includes(convert)) throw Error('Unsupported format')
  if (options.draft && !sync && !convert)
    files[root] = Buffer.concat([Buffer.from('\\PassOptionsToPackage{draft}{graphicx}'), files[root]])
  const name = 'studio-' + randomUUID()
  const cmd = convert
    ? 'set -e; tar xf -; pandoc --from=latex "$1" --standalone --output="/tmp/result.$2" -- "./$3"; cat "/tmp/result.$2"'
    : sync
      ? 'tar xf - && synctex "$@"'
      : `set -e
tar xf -
mkdir /tmp/build
latexmk -norc "$1" -no-shell-escape -interaction=nonstopmode ${options.stop ? '-halt-on-error' : ''} -file-line-error -synctex=1 -outdir=/tmp/build "./$2" >&2
cd /tmp/build
tar cf - -- "$3.pdf" "$3.synctex.gz"`
  const proc = spawn('docker', [
    'run',
    '--rm',
    '--pull=never',
    '--name',
    name,
    '-i',
    '--network=none',
    '--user=1000:1000',
    '--read-only',
    '--cap-drop=ALL',
    '--memory=1536m',
    '--cpus=2',
    '--pids-limit=128',
    '--tmpfs',
    '/tmp:rw,nosuid,size=768m,mode=1777',
    '--tmpfs',
    '/run/biber:rw,exec,nosuid,nodev,size=180m,uid=1000,mode=700',
    '-e',
    'PAR_TMPDIR=/run/biber',
    '-e',
    'HOME=/tmp',
    '-e',
    'openout_any=a',
    '-e',
    'shell_escape=f',
    '--entrypoint',
    'sh',
    convert ? 'pandoc/core:latest' : options.year === '2025' ? 'texlive/texlive:TL2025-historic' : image,
    '-c',
    'mkdir /tmp/src && cd /tmp/src || exit 1\n' + cmd,
    'studio',
    ...(sync ||
      (convert
        ? [convert === 'html' ? '--embed-resources' : '--wrap=none', convert, root]
        : [engine === 'pdflatex' ? '-pdf' : '-' + engine, root, basename(root, '.tex')])),
  ])
  let logs = '',
    reason = '',
    size = 0
  function stop(msg: string) {
    reason = msg
    execFile('docker', ['rm', '-f', name], () => proc.kill())
  }
  jobs.set(id, () => stop('Cancelled'))
  const timer = setTimeout(() => stop('Compilation timed out'), 120000)
  const archive = pack()
  proc.stdin.on('error', () => {})
  archive.pipe(proc.stdin)
  for (const [k, v] of Object.entries(files)) archive.entry({ name: k }, v)
  archive.finalize()
  const out: Buffer[] = []
  proc.stdout.on('data', (b) => {
    if ((size += b.length) < 100e6) out.push(b)
    else if (!reason) stop('Output too large')
  })
  proc.stderr.on('data', (b) => (logs = (logs + b).slice(-250000)))
  const code = await new Promise((resolve) => {
    proc.on('error', (e) => (logs += e.message))
    proc.on('close', resolve)
  })
  clearTimeout(timer)
  jobs.delete(id)
  const data: Buffer[] = []
  if (convert && code === 0 && !reason) data.push(Buffer.concat(out))
  if (code === 0 && !reason && !sync && !convert) {
    const unpack = extract()
    unpack.on('entry', (_, stream, next) => {
      const chunks: Buffer[] = []
      stream.on('data', (b) => chunks.push(b as Buffer))
      stream.on('end', () => {
        data.push(Buffer.concat(chunks))
        next()
      })
    })
    await new Promise<void>((resolve, reject) => {
      unpack.on('finish', resolve)
      unpack.on('error', reject)
      unpack.end(Buffer.concat(out))
    })
  }
  if (sync) logs += Buffer.concat(out).toString()
  return { ok: code === 0 && !reason, logs: reason || logs, pdf: data[0], map: data[1] }
}

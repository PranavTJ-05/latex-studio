import { useEffect, useState, useRef } from 'react'
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Minus, Plus, LoaderCircle } from 'lucide-react'
GlobalWorkerOptions.workerSrc = worker
function Page({ doc, num, width, sync }: any) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let observer: IntersectionObserver | undefined
    let layer: TextLayer | undefined
    let stopped = false,
      task: any
    doc
      .getPage(num)
      .then((page: any) => {
        if (stopped) return
        const canvas = ref.current!,
          scale = width / page.getViewport({ scale: 1 }).width
        const viewport = page.getViewport({ scale: scale * Math.max(2, devicePixelRatio) })
        canvas.style.width = width + 'px'
        canvas.style.aspectRatio = viewport.width + '/' + viewport.height
        canvas.dataset.scale = String(scale)
        const sheet = canvas.parentElement!,
          container = canvas.nextElementSibling as HTMLElement
        if (container) {
          sheet.style.setProperty('--total-scale-factor', String(scale))
          sheet.style.width = width + 'px'
          sheet.ondblclick = (e) => {
            const rect = sheet.getBoundingClientRect()
            sync({ page: num, x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale })
          }
        }
        observer = new IntersectionObserver(
          ([entry]) => {
            task?.cancel()
            if (!entry.isIntersecting) {
              canvas.width = canvas.height = 1
              return
            }
            canvas.width = viewport.width
            canvas.height = viewport.height
            if (container) {
              layer?.cancel()
              container.replaceChildren()
              layer = new TextLayer({
                textContentSource: page.streamTextContent(),
                container,
                viewport: page.getViewport({ scale }),
              })
              layer.render().catch(() => {})
            }
            task = page.render({ canvas, viewport })
            task.promise.catch(() => {})
          },
          { rootMargin: '700px' },
        )
        observer.observe(canvas)
      })
      .catch(() => {})
    return () => {
      stopped = true
      observer?.disconnect()
      layer?.cancel()
      task?.cancel()
    }
  }, [doc, num, width, sync])
  return sync ? (
    <div className="sheet" data-sheet={num}>
      <canvas data-page={num} ref={ref} />
      <div className="textLayer" />
    </div>
  ) : (
    <canvas ref={ref} />
  )
}
import { useContext } from 'react'
import { TextLayer } from 'pdfjs-dist'
import { Menu, Bus, compileItems, zoomItems } from './menus'
import { FileWarning, Download, ChevronDown, ChevronUp, Ellipsis, Droplet, Square } from 'lucide-react'
export function Preview({
  src,
  busy,
  sync,
  focus,
  compile,
  pref,
  zoom,
  setZoom,
  sample,
  diagnostic,
  api,
}: any) {
  const [doc, setDoc] = useState<PDFDocumentProxy>(),
    [box, size] = useState([524, 825]),
    [dims, D] = useState([612, 792]),
    [page, P] = useState(1)
  const ref = useRef<HTMLDivElement>(null),
    first = useRef(true)
  const { run } = useContext(Bus)
  const scale =
    zoom === 'width' ? (box[0] - 16) / dims[0] : zoom === 'height' ? (box[1] - 16) / dims[1] : zoom / 75
  const percent = Math.round(scale * 75),
    total = doc?.numPages || 1
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width) size([e.contentRect.width, e.contentRect.height])
    })
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!src) {
      setDoc(undefined)
      return
    }
    let active = true
    const job = getDocument({ url: src })
    job.promise
      .then(async (d) => {
        const v = (await d.getPage(1)).getViewport({ scale: 1 })
        if (!active) return
        D([v.width, v.height])
        setDoc(d)
        P((p) => Math.min(p, d.numPages))
      })
      .catch(() => {})
    return () => {
      active = false
      void job.destroy()
    }
  }, [src])
  function go(n: number, y = 0) {
    const el = ref.current!.querySelector<HTMLElement>(
      '[data-sheet="' + Math.min(total, Math.max(1, n)) + '"]',
    )
    if (el) ref.current!.scrollTo({ top: el.offsetTop + y * scale, behavior: 'smooth' })
  }
  useEffect(() => {
    if (focus) go(focus.page, focus.y)
  }, [focus])
  useEffect(() => {
    if (doc && first.current && sample && pref.layout !== 'Classic') {
      first.current = false
      requestAnimationFrame(() => {
        if (ref.current) ref.current.scrollTop = 100
      })
    }
  }, [doc])
  api.pdf = (cmd: string) => {
    const el = ref.current!
    if (cmd === 'Presentation mode') {
      if (document.fullscreenElement) document.exitFullscreen()
      else el.requestFullscreen()
      return
    }
    if (cmd === 'Locate source') {
      const sheet = el.querySelector<HTMLElement>('[data-sheet="' + page + '"]')
      if (sheet)
        sync({
          page,
          x: (el.scrollLeft + el.clientWidth / 2 - sheet.offsetLeft) / scale,
          y: (el.scrollTop + el.clientHeight / 2 - sheet.offsetTop) / scale,
        })
      return
    }
    if (cmd.startsWith('Fit')) setZoom(cmd.endsWith('width') ? 'width' : 'height')
    else
      setZoom(
        Math.min(
          400,
          Math.max(15, cmd.endsWith('%') ? parseInt(cmd) : percent + (cmd === 'Zoom in' ? 10 : -10)),
        ),
      )
  }
  const nav = (
    <div className="navPdf">
      <button title="Previous page" disabled={page === 1} onClick={() => go(page - 1)}>
        <ChevronUp />
      </button>
      <button title="Next page" disabled={page >= total} onClick={() => go(page + 1)}>
        <ChevronDown />
      </button>
      <input
        key={page}
        aria-label="Page number"
        defaultValue={page}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const n = Math.min(total, Math.max(1, Math.round(Number(e.target.value) || page)))
          go(n)
          e.target.value = String(n)
        }}
      />{' '}
      / {total}
      <button title="Zoom out" onClick={() => run('Zoom out')}>
        <Minus />
      </button>
      <button title="Zoom in" onClick={() => run('Zoom in')}>
        <Plus />
      </button>
    </div>
  )
  return (
    <section className="pdfPane">
      <div className="pdfTools">
        {pref.layout === 'Classic' ? (
          <strong className="pdfTitle">PDF Preview</strong>
        ) : (
          <>
            <div className="green recompile">
              <button title="Compile (Ctrl+Enter)" onClick={compile}>
                {busy ? (
                  <>
                    <Square />
                    Stop
                  </>
                ) : (
                  'Recompile'
                )}
              </button>
              <Menu items={compileItems} label="Compile options">
                <ChevronDown />
              </Menu>
            </div>
            <button className="logs" title="View logs" onClick={() => run('View logs')}>
              <FileWarning />
              {diagnostic && <sup>{diagnostic}</sup>}
            </button>
            <button title="Download PDF" onClick={() => run('Download as PDF')}>
              <Download />
            </button>
          </>
        )}
        <span className="grow" />
        <button
          title="Invert PDF preview colors"
          aria-pressed={pref.invert}
          onClick={() => run('Invert')}
        >
          <Droplet fill="currentColor" style={{ clipPath: 'inset(0 50% 0 0)' }} />
          <Droplet style={{ position: 'absolute' }} />
        </button>
        {nav}
        <Menu align="end" items={['=' + percent + '%', '/', ...zoomItems]} label="PDF zoom">
          {percent}%<ChevronDown />
        </Menu>
        <Menu
          label="More PDF controls"
          css="morePdf"
          align="end"
          items={['Presentation mode', 'Open PDF in separate tab']}
          extra={nav}
        >
          <Ellipsis />
        </Menu>
      </div>
      <div
        className={'paper ' + (pref.invert ? 'inverted' : '')}
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget
          let n = 1
          for (const c of el.querySelectorAll<HTMLElement>('[data-sheet]'))
            if (c.offsetTop < el.scrollTop + el.clientHeight / 2) n = Number(c.dataset.sheet)
          P(n)
        }}
      >
        {pref.viewer === 'Browser' && src ? (
          <iframe title="PDF preview" src={src} />
        ) : doc ? (
          Array.from({ length: doc.numPages }, (_, i) => (
            <Page key={i} doc={doc} width={Math.round(dims[0] * scale)} num={i + 1} sync={sync} />
          ))
        ) : (
          <div className="center">
            {busy ? (
              <LoaderCircle className="spin" />
            ) : (
              <button onClick={compile}>Compile to preview</button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
export function Thumbnail({ src }: { src: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy>()
  useEffect(() => {
    const job = getDocument({ url: src })
    job.promise.then(setDoc).catch(() => {})
    return () => {
      void job.destroy()
    }
  }, [src])
  return doc ? <Page doc={doc} num={1} width={225} /> : null
}

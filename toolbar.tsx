import { useState, useContext } from 'react'
import {
  Bot,
  Undo2,
  Redo2,
  ChevronDown,
  Bold,
  Italic,
  Calculator,
  Omega,
  Ellipsis,
  Pencil,
  Search,
  Link2,
  MessageSquarePlus,
  Hash,
  Book,
  Image,
  Table,
  List,
  FileText,
  X,
} from 'lucide-react'
import { Bus, Menu, styles, editing } from './menus'
import { display } from './settings'
export function DocTabs({ tabs, file, load, close, rename }: any) {
  return (
    <div className="docTabs">
      {tabs.map((p: string) => (
        <div className={p === file ? 'current' : ''} key={p}>
          <button title={display(p)} onClick={() => load(p)} onDoubleClick={() => rename(p)}>
            <FileText />
            {display(p.split('/').pop()!)}
          </button>
          <button title={'Close ' + display(p)} onClick={() => close(p)}>
            <X />
          </button>
        </div>
      ))}
    </div>
  )
}
export function Toolbar({ visual, setVisual, editingMode }: any) {
  const { run } = useContext(Bus)
  const [more, M] = useState(false)
  function btn(k: string, I: any) {
    return (
      <button
        key={k}
        title={k}
        onClick={() => {
          M(false)
          run(k)
        }}
      >
        <I />
      </button>
    )
  }
  const undo = (
    <>
      {btn('Undo', Undo2)}
      {btn('Redo', Redo2)}
    </>
  )
  const fmt = (
    <>
      <Menu label="Paragraph styles" items={styles}>
        <b>
          T<span>t</span>
        </b>
        <ChevronDown />
      </Menu>
      <i />
      {btn('Bold', Bold)}
      {btn('Italics', Italic)}
    </>
  )
  const math = (
    <>
      {btn('Inline math', Calculator)}
      {btn('Symbol', Omega)}
    </>
  )
  return (
    <div className="editorTools">
      {btn('AI assistant', Bot)}
      <i />
      {undo}
      <i />
      <div className="formatGroup">
        {fmt}
        <i />
      </div>
      <div className="mathGroup">
        {math}
        <i />
      </div>
      <button title="More" onClick={() => M(!more)} aria-expanded={more}>
        <Ellipsis />
      </button>
      <i />
      <div className="visualToggle">
        <button aria-pressed={!visual} onClick={() => setVisual(false)}>
          Code
        </button>
        <button aria-pressed={visual} onClick={() => setVisual(true)}>
          Visual
        </button>
      </div>
      <Menu label="Editing mode" css="editingMode" items={editing}>
        <Pencil />
        <span>{editingMode}</span>
        <ChevronDown />
      </Menu>
      <span className="grow" />
      {btn('Find', Search)}
      {more && (
        <div
          className="moreTools"
          onKeyDown={(e) => {
            if (e.key === 'Escape') M(false)
          }}
        >
          <div className="smallFmt">{fmt}</div>
          <div className="smallMath">{math}</div>
          {btn('Link', Link2)}
          {btn('Comment', MessageSquarePlus)}
          {btn('Cross reference', Hash)}
          {btn('Citation', Book)}
          {btn('Insert figure', Image)}
          {btn('Insert table', Table)}
          <Menu items={['Bullet list', 'Numbered list']} label="Insert list">
            <List />
          </Menu>
          <button title="Close toolbar" onClick={() => M(false)}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}

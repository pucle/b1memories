import Pic from './Pic'
import type { Photo } from '@/lib/types'
import { stampOf } from '@/lib/format'
export const pad = (n: number) => String(n).padStart(2, '0')
export default function Cell({ p, idx, list, dup, open }: { p: Photo; idx: number; list: Photo[]; dup?: boolean; open: (l: Photo[], i: number) => void }) {
  const perfs = <span className="perfs"><span /><span /><span /><span /></span>
  return (
    <button type="button" className="cell" tabIndex={dup ? -1 : 0} aria-hidden={dup || undefined} onClick={() => open(list, idx)}>
      {perfs}<Pic p={p} />
      <span className="lab"><i>{pad(idx + 1)}A</i><i>ANALOG 400</i></span>{perfs}
      <span className="cap"><b>{p.title}</b> · {p.category} · {stampOf(p)}{p.place ? ' · ' + p.place : ''}</span>
    </button>
  )
}

import type { CSSProperties } from 'react'
import type { Photo, Member } from '@/lib/types'
import { stampOf } from '@/lib/format'
export const cv = (o: Record<string, string | number>) => o as CSSProperties
export default function Pic({ p, stamp = true }: { p: Partial<Photo & Member>; stamp?: boolean }) {
  const file = p.file || p.photo, t = p.tone || ['#A66E4F', '#D4B77B']
  return (
    <span className="pic">
      {p.demo || !file
        ? <span className={'demo' + (p.demo ? '' : ' ini')} style={cv({ '--a': t[0], '--b': t[1] })}>{p.demo ? 'DEMO' : (p.name || '?').trim().slice(0, 1)}</span>
        // eslint-disable-next-line @next/next/no-img-element
        : <img src={`/uploads/${(p as Photo).thumb || file}`} alt={(p.title || p.name || '') + (p.caption ? '. ' + p.caption : '')} loading="lazy" decoding="async" draggable={false} />}
      {stamp && (p.year || p.taken) ? <i className="stamp">{stampOf(p)}</i> : null}
      {(p as Photo).video ? <i className="play" /> : null}
    </span>
  )
}

'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import type { Photo } from '@/lib/types'
import Pic from './Pic'
import { pad } from './Cell'
import { useLightbox } from './Lightbox'
import { stampOf } from '@/lib/format'
type Open = (l: Photo[], i: number) => void
function Pg({ j, P, N, open }: { j: number; P: Photo[]; N: string[]; open: Open }) {
  const a = (j * 2) % P.length, b = (j * 2 + 1) % P.length, c = (j * 2 + 2) % P.length, n = N[j % N.length], v = j % 4
  const ph = (p: Photo, cls: string) => (
    <button type="button" data-k={String(p.id ?? p.title)} className={'snapc absolute text-left ' + cls} onClick={() => open(P, P.indexOf(p))}>
      <Pic p={p} stamp={false} /><span className="hand block pt-1 text-sm leading-6">{p.caption || p.title}</span>
    </button>)
  return (
    <div className={'pg pg' + v}>
      {v === 0 && <>{ph(P[a], 'left-[9%] top-[8%] w-[80%] -rotate-2')}<i className="pclip" /><span className="stk right-[7%] bottom-[8%]">{stampOf(P[a])}</span></>}
      {v === 1 && <><p className="pnote left-[8%] top-[9%] w-[78%] -rotate-1">{n}</p>{ph(P[a], 'right-[7%] bottom-[8%] w-[56%] rotate-3')}<i className="ptape left-[38%] bottom-[46%]" /></>}
      {v === 2 && <>{ph(P[a], 'left-[6%] top-[8%] w-[60%] -rotate-3')}{ph(P[b], 'right-[6%] bottom-[9%] w-[60%] rotate-2')}<span className="stk left-[9%] bottom-[12%]">{P[b].category}</span></>}
      {v === 3 && <><div className="pmini">{[a, b, c].map((k, x) => <button key={x} type="button" onClick={() => open(P, k)}><Pic p={P[k]} stamp={false} /></button>)}</div><p className="pnote bottom-[8%] left-[8%] w-[84%] rotate-1">{n}</p></>}
      <span className="pn">{pad(j + 1)}</span>
    </div>)
}
export default function Yearbook({ photos, notes }: { photos: Photo[]; notes: string[] }) {
  const { open } = useLightbox(), [wide, setWide] = useState(false), [p, setP] = useState(0), root = useRef<HTMLDivElement>(null), busy = useRef(false), sx = useRef(0)
  const total = Math.max(8, 2 * Math.ceil(photos.length * 0.7)), L = wide ? total / 2 : total
  useEffect(() => { const m = matchMedia('(min-width:900px)'), f = () => { setWide(m.matches); setP(0) }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const turn = useCallback((dir: 1 | -1) => { // lật trang: lá giấy xoay quanh gáy sách
    const leaves = root.current ? Array.from(root.current.querySelectorAll<HTMLElement>('.leaf')) : [], k = dir > 0 ? p : p - 1
    if (busy.current || k < 0 || k >= leaves.length) return
    busy.current = true; const lf = leaves[k], rm = matchMedia('(prefers-reduced-motion:reduce)').matches
    gsap.set(lf, { zIndex: 200 })
    gsap.to(lf, { rotateY: dir > 0 ? -180 : 0, duration: rm ? 0 : 1.1, ease: 'power2.inOut', onComplete: () => { gsap.set(lf, { zIndex: dir > 0 ? 100 + k : leaves.length - k }); busy.current = false; setP(p + dir) } })
  }, [p])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (document.querySelector('dialog[open]')) return; if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [turn])
  useEffect(() => { // kéo thả polaroid, nhớ vị trí trên trình duyệt này
    const r = root.current; if (!r) return
    const get = () => { try { return JSON.parse(localStorage.getItem('yb-pos') || '{}') } catch { return {} } }
    r.querySelectorAll<HTMLElement>('.snapc[data-k]').forEach(el => { const v = get()[el.dataset.k!]; if (v) { el.dataset.dx = v[0]; el.dataset.dy = v[1]; el.style.translate = `${v[0]}px ${v[1]}px` } })
    let dr: { t: HTMLElement; x: number; y: number; ox: number; oy: number; moved: boolean } | null = null, jd = 0
    const down = (e: PointerEvent) => { const t = (e.target as HTMLElement).closest<HTMLElement>('.snapc'); if (!t) return; e.stopPropagation(); dr = { t, x: e.clientX, y: e.clientY, ox: +(t.dataset.dx || 0), oy: +(t.dataset.dy || 0), moved: false }; t.setPointerCapture(e.pointerId); t.classList.add('held') }
    const move = (e: PointerEvent) => { if (!dr) return; const dx = e.clientX - dr.x, dy = e.clientY - dr.y; if (!dr.moved && Math.hypot(dx, dy) < 6) return; dr.moved = true; dr.t.dataset.dx = String(dr.ox + dx); dr.t.dataset.dy = String(dr.oy + dy); dr.t.style.translate = `${dr.ox + dx}px ${dr.oy + dy}px` }
    const up = (e: PointerEvent) => { if (!dr) return; e.stopPropagation(); dr.t.classList.remove('held'); if (dr.moved) { jd = Date.now(); try { const o = get(); o[dr.t.dataset.k!] = [+dr.t.dataset.dx!, +dr.t.dataset.dy!]; localStorage.setItem('yb-pos', JSON.stringify(o)) } catch {} } dr = null }
    const click = (e: MouseEvent) => { if (Date.now() - jd < 250) { e.stopPropagation(); e.preventDefault() } }
    r.addEventListener('pointerdown', down); r.addEventListener('pointermove', move); r.addEventListener('pointerup', up); r.addEventListener('pointercancel', up); r.addEventListener('click', click, true)
    return () => { r.removeEventListener('pointerdown', down); r.removeEventListener('pointermove', move); r.removeEventListener('pointerup', up); r.removeEventListener('pointercancel', up); r.removeEventListener('click', click, true) }
  }, [wide])
  const reset = () => { try { localStorage.removeItem('yb-pos') } catch {} root.current?.querySelectorAll<HTMLElement>('.snapc').forEach(el => { el.style.translate = ''; delete el.dataset.dx; delete el.dataset.dy }) }
  const label = p >= L ? 'END' : wide ? (p === 0 ? pad(1) : pad(2 * p) + '–' + pad(2 * p + 1)) : pad(p + 1)
  return (
    <div>
      <div className="ybwrap" onPointerDown={e => (sx.current = e.clientX)} onPointerUp={e => { const d = e.clientX - sx.current; if (Math.abs(d) > 70) turn(d < 0 ? 1 : -1) }}>
        <div ref={root} className={'yb' + (wide ? ' wide' : '')}>
          {Array.from({ length: L }, (_, k) => (
            <div className="leaf" key={(wide ? 'w' : 'n') + k} style={{ zIndex: L - k }}>
              <div className="face front"><Pg j={wide ? 2 * k : k} P={photos} N={notes} open={open} /></div>
              <div className="face back">{wide ? <Pg j={2 * k + 1} P={photos} N={notes} open={open} /> : null}</div>
            </div>))}
        </div>
      </div>
      <div className="deck">
        <button type="button" onClick={() => turn(-1)} disabled={p === 0}>PREV</button>
        <span className="mono" aria-live="polite">PAGE {label} / {pad(total)}</span>
        <button type="button" onClick={() => turn(1)} disabled={p >= L}>NEXT</button>
        <button type="button" onClick={reset}>RESET</button>
      </div>
    </div>
  )
}

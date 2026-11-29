'use client'
import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react'
import type { Photo } from '@/lib/types'
import { cv } from './Pic'
import { pad } from './Cell'
import { stampOf } from '@/lib/format'
type St = { l: Photo[]; i: number } | null
const Ctx = createContext<{ open: (l: Photo[], i: number) => void }>({ open: () => {} })
export const useLightbox = () => useContext(Ctx)
export function LightboxProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<St>(null)
  const ref = useRef<HTMLDialogElement>(null), sx = useRef(0)
  const open = useCallback((l: Photo[], i: number) => setSt({ l, i }), [])
  const go = useCallback((d: number) => setSt(s => s && { ...s, i: (s.i + d + s.l.length) % s.l.length }), [])
  useEffect(() => { if (st && ref.current && !ref.current.open) ref.current.showModal() }, [st])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (!ref.current?.open) return; if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [go])
  const p = st?.l[st.i], t = p?.tone || ['#A66E4F', '#D4B77B']
  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <dialog ref={ref} className="lb" aria-label="Xem ảnh" onClose={() => setSt(null)} onClick={e => { if (e.target === ref.current) ref.current?.close() }}>
        {p && st && <>
          <div className="stage" onPointerDown={e => (sx.current = e.clientX)} onPointerUp={e => { const d = e.clientX - sx.current; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1) }}>
            {p.demo || !p.file
              ? <span className="demo" style={cv({ '--a': t[0], '--b': t[1] })}>DEMO</span>
              // eslint-disable-next-line @next/next/no-img-element
              : p.video ? <video key={p.video} src={`/uploads/${p.video}`} poster={`/uploads/${p.file}`} controls playsInline preload="metadata" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={`/uploads/${p.file}`} alt={p.title + (p.caption ? '. ' + p.caption : '')} />}
          </div>
          <div className="bar">
            <p>{p.title}{p.caption ? '. ' + p.caption : ''} [{p.category} · {stampOf(p)}{p.place ? ' · ' + p.place : ''}]</p>
            <div className="ctl">
              <button className="nv" type="button" onClick={() => go(-1)} aria-label="Ảnh trước">PREV</button>
              <span className="n">{pad(st.i + 1)} / {pad(st.l.length)}</span>
              <button className="nv" type="button" onClick={() => go(1)} aria-label="Ảnh sau">NEXT</button>
              <button className="x" type="button" onClick={() => ref.current?.close()} aria-label="Đóng (Esc)">CLOSE</button>
            </div>
          </div>
        </>}
      </dialog>
    </Ctx.Provider>
  )
}

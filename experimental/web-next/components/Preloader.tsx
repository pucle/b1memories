'use client'
import { useEffect, useRef, useState } from 'react'
import { cv } from './Pic'
export default function Preloader({ name }: { name: string }) {
  const [gone, setGone] = useState(false), [n, setN] = useState(1), [out, setOut] = useState(false), done = useRef(false)
  const go = () => document.getElementById('cover')?.classList.add('go')
  const end = () => { if (done.current) return; done.current = true; try { sessionStorage.setItem('as', '1') } catch {} setOut(true); go(); setTimeout(() => setGone(true), 1200) }
  useEffect(() => {
    let seen = false; try { seen = !!sessionStorage.getItem('as') } catch {}
    if (seen || matchMedia('(prefers-reduced-motion:reduce)').matches) { done.current = true; setGone(true); go(); return }
    const iv = setInterval(() => setN(k => { if (k >= 36) { clearInterval(iv); setTimeout(end, 350); return k } return k + 1 }), 70)
    const t = setTimeout(end, 4200); return () => { clearInterval(iv); clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (gone) return null
  let c = 0
  return (
    <div id="intro" className={out ? 'out' : ''} role="status">
      <div className="in-box">
        <p className="mono in-count">ANALOG 400 · 36 EXP</p>
        <h1 className="in-title" aria-label={name}>{name.split(' ').map((w, wi) => <span key={wi}><span className="w" aria-hidden="true">{[...w].map((ch, i) => <span key={i} style={cv({ '--i': c++ })}>{ch}</span>)}</span>{' '}</span>)}</h1>
        <div className="in-film"><i /></div>
        <div className="in-bar"><b style={{ width: (n / 36) * 100 + '%' }} /></div>
        <p className="mono in-count">{String(n).padStart(2, '0')} / 36 · DEVELOPING OUR MEMORIES</p>
        <button id="skip" type="button" onClick={end}>Bỏ qua</button>
      </div>
    </div>
  )
}

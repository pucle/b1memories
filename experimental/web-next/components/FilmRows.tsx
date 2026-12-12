'use client'
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import type { Photo } from '@/lib/types'
import Cell from './Cell'
import { useLightbox } from './Lightbox'
type Cfg = { rows: number; fw: number; per: number; rm: boolean }
export default function FilmRows({ photos }: { photos: Photo[] }) {
  const root = useRef<HTMLDivElement>(null), { open } = useLightbox(), [cfg, setCfg] = useState<Cfg | null>(null)
  useEffect(() => {
    const f = () => { const fw = innerWidth < 720 ? 236 : 300; document.documentElement.style.setProperty('--fw', fw + 'px'); setCfg({ rows: innerWidth < 720 ? 2 : 3, fw, per: Math.max(photos.length, Math.ceil(innerWidth * 1.15 / fw)), rm: matchMedia('(prefers-reduced-motion:reduce)').matches }) }
    f(); let t: any; const r = () => { clearTimeout(t); t = setTimeout(f, 300) }
    addEventListener('resize', r); return () => removeEventListener('resize', r)
  }, [photos.length])
  useEffect(() => { // GSAP: trôi theo thời gian + theo cuộn trang, hover làm chậm, khung giữa phóng nhẹ
    if (!cfg || cfg.rm || !root.current) return
    gsap.registerPlugin(ScrollTrigger)
    const strips = gsap.utils.toArray<HTMLElement>('.strip', root.current), sec = root.current.closest('section')!
    const V = [18, 26, 14], K = [.45, .8, .3], W = cfg.per * cfg.fw, st = { sp: 1, acc: 0 }
    const set = strips.map(s => gsap.quickSetter(s, 'x', 'px')), cells = strips.map(s => Array.from(s.children) as HTMLElement[])
    const tick = (_t: number, dt: number) => {
      st.acc += dt / 1000 * st.sp; const sy = scrollY, cx = innerWidth / 2
      strips.forEach((_, i) => {
        const o = (((st.acc * V[i % 3] + sy * K[i % 3]) % W) + W) % W, x = i % 2 ? o - W : -o; set[i](x)
        cells[i].forEach((c, j) => { const m = x + j * cfg.fw + cfg.fw / 2; if (m < -cfg.fw || m > innerWidth + cfg.fw) return; c.style.setProperty('--s', (1 + .07 * Math.max(0, 1 - Math.abs(m - cx) / cx)).toFixed(3)) })
      })
    }
    const slow = (e: Event) => { if ((e.target as HTMLElement).closest('.cell')) gsap.to(st, { sp: 0, duration: .6 }) }, fast = () => gsap.to(st, { sp: 1, duration: .6 }), el = root.current!
    el.addEventListener('pointerover', slow); el.addEventListener('pointerleave', fast); el.addEventListener('focusin', slow); el.addEventListener('focusout', fast)
    const trig = ScrollTrigger.create({ trigger: sec, start: 'top bottom', end: 'bottom top', onToggle: s => (s.isActive ? gsap.ticker.add(tick) : gsap.ticker.remove(tick)) })
    return () => { trig.kill(); gsap.ticker.remove(tick); el.removeEventListener('pointerover', slow); el.removeEventListener('pointerleave', fast); el.removeEventListener('focusin', slow); el.removeEventListener('focusout', fast) }
  }, [cfg])
  return (
    <div className={cfg?.rm ? 'rm' : ''}>
      <div className="rows" ref={root}>
        {cfg && Array.from({ length: cfg.rows }, (_, r) => {
          const set = Array.from({ length: cfg.per }, (_, i) => (i + r * 3) % photos.length)
          return (
            <div className="rowwrap" key={r}><div className="strip">
              {set.map((li, i) => <Cell key={'a' + i} p={photos[li]} idx={li} list={photos} open={open} />)}
              {!cfg.rm && set.map((li, i) => <Cell key={'b' + i} dup p={photos[li]} idx={li} list={photos} open={open} />)}
            </div></div>
          )
        })}
      </div>
    </div>
  )
}

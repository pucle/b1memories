'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ReactNode, useEffect, useState } from 'react'
import { LightboxProvider } from './Lightbox'
import Fx from './Fx'
import { applyAccent, applyTextures, petals } from '@/lib/textures'
import type { Settings } from '@/lib/types'
const NAV: [string, string][] = [['/', 'The Cover'], ['/film-roll', 'Film Roll'], ['/chapters', 'Chapters'], ['/the-cast', 'Our People'], ['/stories', 'Class Stories'], ['/yearbook', 'Yearbook'], ['/letters', 'Time Capsule'], ['/playlists', 'Soundtrack'], ['/guestbook', 'Guestbook'], ['/about', 'About']]
export default function Chrome({ settings: s, children }: { settings: Settings; children: ReactNode }) {
  const path = usePathname(), router = useRouter()
  const [openM, setOpenM] = useState(false), [leaving, setLeaving] = useState(false)
  useEffect(() => { applyTextures() }, [])
  useEffect(() => { applyAccent(s.accent) }, [s.accent])
  useEffect(() => { setLeaving(false); setOpenM(false) }, [path])
  useEffect(() => { document.body.classList.toggle('leaving', leaving) }, [leaving])
  useEffect(() => { document.body.classList.toggle('menu-open', openM) }, [openM])
  useEffect(() => {
    let n = 0
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpenM(false)
    const click = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('.hbook') && ++n % 5 === 0) petals()          // bấm bìa kỷ yếu 5 lần
      const a = t.closest('a'); if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey) return
      const u = new URL(a.href); if (u.origin !== location.origin || u.pathname === location.pathname || u.pathname.startsWith('/classic')) return
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) return
      e.preventDefault(); setLeaving(true); setTimeout(() => router.push(u.pathname + u.search + u.hash), 380)
    }
    addEventListener('keydown', esc); document.addEventListener('click', click)
    return () => { removeEventListener('keydown', esc); document.removeEventListener('click', click) }
  }, [router])
  return (
    <LightboxProvider>
      <div className="grain" /><div className="leak" /><div className="veil" /><div className="pgs" /><Fx />
      <header className="top">
        <Link className="logo" href="/">{s.class_name}<small>ANALOG SUMMER</small></Link>
        <button className="menu" type="button" aria-expanded={openM} aria-controls="drawer" onClick={() => setOpenM(o => !o)}>{openM ? 'CLOSE' : 'MENU'}</button>
      </header>
      <nav id="drawer" className={'drawer' + (openM ? ' open' : '')} aria-label="Menu">
        {NAV.map(([u, t], i) => <Link key={u} href={u} aria-current={path === u || (u !== '/' && path.startsWith(u)) ? 'page' : undefined} style={{ ['--i' as any]: i }}><i>{String(i + 1).padStart(2, '0')}</i>{t}</Link>)}
        <p className="mfoot">Made of moments, held by memories.</p><p className="mwm" aria-hidden="true">We were here.</p>
      </nav>
      {children}
      <footer className="foot">
        <p className="big">Made of moments, held by memories.</p><p className="hand">— {s.class_name}</p>
        <nav>{NAV.map(([u, t]) => <Link key={u} href={u}>{t}</Link>)}
          {s.fb1 && <a href={s.fb1} target="_blank" rel="noopener noreferrer">Facebook 1</a>}{s.fb2 && <a href={s.fb2} target="_blank" rel="noopener noreferrer">Facebook 2</a>}
          <Link href="/secret">Phòng kín</Link><a href="/classic/#admin">Quản trị</a></nav>
      </footer>
    </LightboxProvider>
  )
}

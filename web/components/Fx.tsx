'use client'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
// Hiệu ứng toàn trang: tiến độ cuộn, thị sai, ánh đèn theo chuột, bụi vàng, hiện dần khi cuộn
export default function Fx() {
  const path = usePathname()
  useEffect(() => {
    const root = document.documentElement, rm = matchMedia('(prefers-reduced-motion:reduce)').matches
    let t = false
    const upd = () => { t = false; const y = scrollY, m = root.scrollHeight - innerHeight; root.style.setProperty('--sy', y.toFixed(1)); root.style.setProperty('--sp', Math.min(1, y / innerHeight).toFixed(3)); root.style.setProperty('--p', m > 0 ? (y / m).toFixed(4) : '0') }
    const onS = () => { if (!t) { t = true; requestAnimationFrame(upd) } }
    addEventListener('scroll', onS, { passive: true }); upd()
    const offs: (() => void)[] = [], cover = document.querySelector<HTMLElement>('.cover')
    const hp = document.querySelector('.phead > .mono')
    if (hp && !document.querySelector('.ghost')) { const m = (hp.textContent || '').match(/^(\d{2})/); if (m) { const g = document.createElement('span'); g.className = 'ghost'; g.textContent = m[1]; g.setAttribute('aria-hidden', 'true'); hp.parentElement!.append(g); offs.push(() => g.remove()) } }
    if (cover && !rm) {
      const box = document.createElement('div'); box.className = 'motes'; box.setAttribute('aria-hidden', 'true')
      for (let i = 0; i < 18; i++) {
        const m = document.createElement('i'), s = 6 + Math.random() * 22; m.className = 'mote'
        m.style.left = Math.random() * 100 + '%'; m.style.top = Math.random() * 100 + '%'; m.style.width = m.style.height = s + 'px'
        m.style.setProperty('--o', (.25 + Math.random() * .5).toFixed(2)); m.style.setProperty('--d', (9 + Math.random() * 10).toFixed(1) + 's')
        m.style.setProperty('--x', Math.random() * 80 - 40 + 'px'); m.style.setProperty('--y', -30 - Math.random() * 90 + 'px'); box.append(m)
      }
      cover.append(box); offs.push(() => box.remove())
      if (matchMedia('(hover:hover)').matches) {
        let q = false, px = .5, py = .4
        const mv = (e: PointerEvent) => {
          const r = cover.getBoundingClientRect(); px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height
          if (!q) { q = true; requestAnimationFrame(() => { q = false; cover.style.setProperty('--ry', ((px - .5) * 2).toFixed(3)); cover.style.setProperty('--rx', ((py - .5) * 2).toFixed(3)); cover.style.setProperty('--mx', (px * 100).toFixed(1) + '%'); cover.style.setProperty('--my', (py * 100).toFixed(1) + '%') }) }
        }
        cover.addEventListener('pointermove', mv); offs.push(() => cover.removeEventListener('pointermove', mv))
      }
    }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: .12, rootMargin: '0px 0px -6% 0px' })
    if (!rm) document.querySelectorAll<HTMLElement>('.phead > p, .pol, .clip, .gnote, .env, .roll, .chrow, .foot > *, .room .wrap > *').forEach((el, i) => { el.classList.add('rv'); el.style.transitionDelay = (i % 6) * 70 + 'ms'; io.observe(el) })
    return () => { removeEventListener('scroll', onS); offs.forEach(f => f()); io.disconnect() }
  }, [path])
  return null
}

'use client'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import type { Chapter, Photo } from '@/lib/types'
import Pic from './Pic'
import Reveal from './Reveal'
import Words from './Words'
import Crumbs from './Crumbs'
import { pad } from './Cell'
import { useLightbox } from './Lightbox'
const PAT: [string, number][] = [['full', 1], ['pair', 2], ['tall', 1], ['trio', 3], ['wide', 1]]
function chunk(ph: Photo[]) { const out: { t: string; p: Photo[] }[] = []; let i = 0, j = 0; while (i < ph.length) { const [t, k] = PAT[j++ % PAT.length]; out.push({ t, p: ph.slice(i, i + k) }); i += k } return out }
export default function ChapterView({ c, photos, prev, next }: { c: Chapter; photos: Photo[]; prev?: Chapter; next?: Chapter }) {
  const root = useRef<HTMLDivElement>(null), { open } = useLightbox()
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.to('.hero-img', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: '.chero', start: 'top top', end: 'bottom top', scrub: true } })
        gsap.to('.hero-t', { yPercent: -35, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.chero', start: 'top top', end: 'bottom 30%', scrub: true } })
        gsap.to('.prog i', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.cbody', start: 'top 60%', end: 'bottom 60%', scrub: true } })
      }, root)
      return () => ctx.revert()
    })
    return () => mm.revert()
  }, [])
  const ph = (p: Photo, cls = '', big = false) => (
    <button type="button" className={'block w-full text-left ' + cls} onClick={() => open(photos, photos.indexOf(p))}>
      <Pic p={big ? { ...p, thumb: null } : p} /><span className="hand block pt-2">{p.caption || p.title}</span><span className="mono block text-soft">{p.category} · ’{String(p.year).slice(-2)}</span>
    </button>)
  const blocks = chunk(photos), intro = (c.intro || '').split('\n').filter(Boolean)
  return (
    <div ref={root}>
      <div className="prog" aria-hidden="true"><i /></div>
      <section className="chero relative flex h-[100svh] items-end overflow-hidden bg-black text-cream">
        <div className="hero-img absolute inset-[-10%_0] [&_.pic]:h-full [&_.pic]:aspect-auto">{photos[0] ? <Pic p={{ ...photos[0], thumb: null }} stamp={false} /> : <span className="pic" />}</div>
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
        <div className="absolute left-[clamp(20px,6vw,88px)] top-24 z-10"><Crumbs light items={[['Chapters', '/chapters'], ['Chapter ' + pad(c.number)]]} /></div>
        <div className="hero-t relative px-[clamp(20px,6vw,88px)] pb-24">
          <p className="mono text-yellow">CHAPTER {pad(c.number)}{c.period ? ' · ' + c.period : ''}</p>
          <Words as="h1" text={c.title} className="font-serif text-[clamp(48px,11vw,180px)] font-bold leading-[.95] tracking-tight" />
          {c.subtitle && <p className="font-serif text-xl italic text-yellow md:text-3xl">{c.subtitle}</p>}
        </div>
      </section>
      <article className="cbody px-[clamp(20px,6vw,88px)] pb-10 pt-24">
        <div className="mx-auto max-w-2xl">
          {intro.length ? intro.map((t, i) => <p key={i} className={'mb-6 text-lg leading-8' + (i === 0 ? ' dropcap' : '')}>{t}</p>) : <p className="text-soft">Chương này chưa có phần giới thiệu.</p>}
        </div>
        {c.quote && <Reveal className="mx-auto my-24 max-w-5xl"><p className="pull text-terra">“{c.quote}”</p></Reveal>}
        <div className="space-y-24 md:space-y-40">
          {blocks.map(({ t, p }, i) => (
            <Reveal key={i} bleed={t === 'full'}>
              {t === 'full' && <div className="relative left-1/2 w-screen -translate-x-1/2 [&_.pic]:aspect-[21/9]">{ph(p[0], '', true)}</div>}
              {t === 'pair' && <div className="grid grid-cols-12 gap-6"><div className="col-span-12 md:col-span-7">{ph(p[0])}</div>{p[1] && <div className="col-span-10 col-start-3 md:col-span-5 md:mt-32 [&_.pic]:aspect-[4/5]">{ph(p[1])}</div>}</div>}
              {t === 'tall' && <div className="grid grid-cols-12 items-center gap-8"><div className="col-span-12 md:col-span-5 [&_.pic]:aspect-[4/5]">{ph(p[0])}</div><p className="col-span-12 font-serif text-3xl italic leading-tight md:col-span-6 md:col-start-7 md:text-5xl">{p[0].caption || p[0].title}</p></div>}
              {t === 'trio' && <div className="grid grid-cols-1 gap-10 md:grid-cols-3">{p.map((x, k) => <div key={k} className={'snapc ' + ['md:-rotate-2', 'md:mt-16 md:rotate-1', 'md:-rotate-1'][k]}>{ph(x)}</div>)}</div>}
              {t === 'wide' && <div className="grid grid-cols-12"><div className="col-span-12 md:col-span-10 md:col-start-3">{ph(p[0], '', true)}</div></div>}
            </Reveal>))}
          {!photos.length && <p className="text-center text-soft">Chương này chưa có ảnh.</p>}
        </div>
        <nav className="mx-auto mt-40 grid max-w-5xl grid-cols-2 gap-6 border-t border-black/30 pt-10" aria-label="Chuyển chương">
          <div>{prev && <Link href={`/chapters/${prev.slug}`}><span className="mono block text-soft">PREV · CHAPTER {pad(prev.number)}</span><span className="font-serif text-2xl md:text-4xl">{prev.title}</span></Link>}</div>
          <div className="text-right">{next ? <Link href={`/chapters/${next.slug}`}><span className="mono block text-soft">NEXT · CHAPTER {pad(next.number)}</span><span className="font-serif text-2xl md:text-4xl">{next.title}</span></Link> : <Link href="/chapters"><span className="mono block text-soft">END</span><span className="font-serif text-2xl md:text-4xl">Tất cả các chương</span></Link>}</div>
        </nav>
      </article>
    </div>
  )
}

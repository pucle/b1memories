'use client'
import { createElement, useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
export default function Words({ text, className = '', as = 'h2' }: { text: string; className?: string; as?: string }) {
  const r = useRef<HTMLElement>(null)
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger); const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => { gsap.from(r.current!.querySelectorAll('.w > span'), { yPercent: 110, duration: 1, ease: 'power4.out', stagger: .07, scrollTrigger: { trigger: r.current, start: 'top 92%', once: true } }) })
    return () => mm.revert()
  }, [])
  return createElement(as, { ref: r, className, 'aria-label': text }, text.split(' ').map((w, i) => <span key={i} className="w wordmask" aria-hidden="true"><span>{w}&nbsp;</span></span>))
}

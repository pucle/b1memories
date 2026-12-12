'use client'
import { ReactNode, useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
export default function Reveal({ children, className = '', bleed = false }: { children: ReactNode; className?: string; bleed?: boolean }) {
  const r = useRef<HTMLDivElement>(null)
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger); const mm = gsap.matchMedia(), s = bleed ? '-100vw' : '0px'
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(r.current, { clipPath: `inset(0px ${s} 100% ${s})` }, { clipPath: `inset(0px ${s} 0% ${s})`, duration: 1.2, ease: 'power3.inOut', scrollTrigger: { trigger: r.current, start: 'top 88%', once: true }, onComplete: () => { gsap.set(r.current, { clearProps: 'clipPath' }) } })
    })
    return () => mm.revert()
  }, [bleed])
  return <div ref={r} className={className}>{children}</div>
}

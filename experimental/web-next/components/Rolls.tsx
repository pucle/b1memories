'use client'
import { useState } from 'react'
import type { Photo } from '@/lib/types'
import Cell, { pad } from './Cell'
import { useLightbox } from './Lightbox'
export default function Rolls({ photos }: { photos: Photo[] }) {
  const { open } = useLightbox(), cats = ['All', ...Array.from(new Set(photos.map(p => p.category)))], [cur, setCur] = useState('All')
  const list = photos.filter(p => cur === 'All' || p.category === cur), by: Record<string, Photo[]> = {}
  list.forEach(p => (by[p.category] ??= []).push(p))
  return (
    <>
      <div className="chips">{cats.map(c => <button key={c} className="chip" type="button" aria-pressed={c === cur} onClick={() => setCur(c)}>{c}</button>)}</div>
      <p className="mono" style={{ marginTop: 18 }}>{list.length} frames</p>
      <div style={{ marginTop: 40 }}>
        {Object.entries(by).map(([c, l], i) => (
          <section className="roll" key={c}>
            <h3>ROLL {pad(i + 1)} · {c.toUpperCase()} · {l.length} FRAMES</h3>
            <div className="track">{l.map(p => <Cell key={p.id ?? p.title} p={p} idx={list.indexOf(p)} list={list} open={open} />)}</div>
          </section>
        ))}
      </div>
    </>
  )
}

'use client'
import { useEffect, useRef, useState } from 'react'
import type { Chapter, Track } from '@/lib/types'
import { cv } from './Pic'
const mmss = (s: number) => (isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00')
export default function Cassette({ tracks, chapters }: { tracks: Track[]; chapters: Chapter[] }) {
  const [i, setI] = useState(0), [playing, setPlaying] = useState(false), [t, setT] = useState(0), [dur, setDur] = useState(0), [vol, setVol] = useState(.8)
  const au = useRef<HTMLAudioElement>(null), cvs = useRef<HTMLCanvasElement>(null), an = useRef<AnalyserNode | null>(null), raf = useRef(0), tr = tracks[i], can = !!tr.audio
  useEffect(() => { // đổi bài: chỉ phát tiếp nếu người dùng đang nghe
    const a = au.current!
    if (tr.audio) { a.src = '/uploads/' + tr.audio; setT(0); if (playing) a.play().catch(() => setPlaying(false)) } else { a.pause(); a.removeAttribute('src'); a.load(); setPlaying(false); setT(0); setDur(0) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])
  useEffect(() => { if (au.current) au.current.volume = vol }, [vol])
  useEffect(() => { // visualizer bằng Web Audio, vẽ canvas, tắt khi giảm chuyển động
    const c = cvs.current
    if (!c || !playing || !an.current || matchMedia('(prefers-reduced-motion:reduce)').matches) return
    const x = c.getContext('2d')!, d = new Uint8Array(an.current.frequencyBinCount)
    const loop = () => { an.current!.getByteFrequencyData(d); x.clearRect(0, 0, c.width, c.height); const w = c.width / d.length; d.forEach((v, k) => { const h = (v / 255) * c.height; x.fillStyle = '#D4B77B'; x.fillRect(k * w + 1, c.height - h, w - 2, h) }); raf.current = requestAnimationFrame(loop) }
    loop(); return () => { cancelAnimationFrame(raf.current); x.clearRect(0, 0, c.width, c.height) }
  }, [playing])
  const setup = () => { try { const AC = window.AudioContext || (window as any).webkitAudioContext, ctx = new AC(), src = ctx.createMediaElementSource(au.current!), n = ctx.createAnalyser(); n.fftSize = 64; src.connect(n); n.connect(ctx.destination); an.current = n } catch {} }
  const toggle = async () => { const a = au.current!; if (!can) return; if (a.paused) { try { if (!an.current) setup(); await a.play(); setPlaying(true) } catch { setPlaying(false) } } else { a.pause(); setPlaying(false) } }
  const go = (d: number) => setI(k => (k + d + tracks.length) % tracks.length)
  const groups: { name: string; items: number[] }[] = []
  tracks.forEach((x, k) => { const name = chapters.find(c => c.id === x.chapter_id)?.title || 'Mixtape'; (groups.find(g => g.name === name) || (groups.push({ name, items: [] }), groups[groups.length - 1])).items.push(k) })
  return (
    <div>
      <div className="cas" aria-label="Máy cassette">
        <div className="lbl"><p className="hand">{tr.title}</p><p className="mono">{tr.artist || '—'}</p></div>
        <div className="win"><span className={'reel' + (playing ? ' on' : '')} /><canvas ref={cvs} width={120} height={36} aria-hidden="true" /><span className={'reel' + (playing ? ' on' : '')} /></div>
      </div>
      <audio ref={au} preload="none" onTimeUpdate={e => setT(e.currentTarget.currentTime)} onLoadedMetadata={e => setDur(e.currentTarget.duration)} onEnded={() => go(1)} />
      <div className="deck">
        <button type="button" onClick={() => go(-1)}>PREV</button>
        <button type="button" onClick={toggle} disabled={!can} aria-pressed={playing}>{playing ? 'PAUSE' : 'PLAY'}</button>
        <button type="button" onClick={() => go(1)}>NEXT</button>
        <input type="range" aria-label="Tua bài" min={0} max={dur || 1} step={0.1} value={t} disabled={!can} onChange={e => { au.current!.currentTime = +e.target.value; setT(+e.target.value) }} />
        <span className="mono">{mmss(t)} / {mmss(dur)}</span>
        <input type="range" aria-label="Âm lượng" min={0} max={1} step={0.05} value={vol} onChange={e => setVol(+e.target.value)} style={{ width: 90 }} />
      </div>
      {!can && <p className="mono mt-4 text-center text-soft">{tr.demo ? 'DEMO · chưa có file nhạc' : 'Bài này chưa có file nhạc'}{tr.link && <> <a className="underline" href={tr.link} target="_blank" rel="noopener noreferrer">Nghe ở nguồn gốc</a></>}</p>}
      <div className="mx-auto mt-20 max-w-3xl">
        {groups.map(g => (
          <section key={g.name} className="mb-12">
            <h3 className="mono border-b border-black/30 pb-2">SIDE · {g.name.toUpperCase()}</h3>
            {g.items.map(k => { const x = tracks[k]; return (
              <button key={k} type="button" onClick={() => setI(k)} aria-current={k === i} className="flex w-full items-center gap-4 border-b border-black/10 py-3 text-left">
                <span className="relative block h-14 w-14 shrink-0 overflow-hidden bg-brown">
                  {x.cover ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/uploads/${x.cover}`} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="demo !text-[10px]" style={cv({ '--a': '#A66E4F', '--b': '#D4B77B' })}>{String(k + 1).padStart(2, '0')}</span>}
                </span>
                <span className="grow"><span className={'block font-serif text-xl ' + (k === i ? 'italic text-terra' : '')}>{x.title}</span><span className="mono text-soft">{x.artist}</span></span>
                <span className="mono text-soft">{x.audio ? 'AUDIO' : x.link ? 'LINK' : '—'}</span>
              </button>) })}
          </section>))}
      </div>
    </div>
  )
}

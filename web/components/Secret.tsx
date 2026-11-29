'use client'
import { FormEvent, useEffect, useState } from 'react'
import type { Photo } from '@/lib/types'
import Pic from './Pic'
import { useLightbox } from './Lightbox'
type Story = { id?: number; text: string; author?: string; kind: string }
export default function Secret() {
  const { open } = useLightbox(), [d, setD] = useState<{ memories: Photo[]; stories: Story[] } | null>(null), [msg, setMsg] = useState(''), [has, setHas] = useState(true)
  const load = async () => { const r = await fetch('/api/secret', { credentials: 'same-origin' }); if (!r.ok) return false; setD(await r.json()); return true }
  useEffect(() => { (async () => { if (await load()) return; const me = await fetch('/api/me').then(r => r.json()).catch(() => ({ has_code: false })); setHas(!!me.has_code); if (!me.has_code) setMsg('Phòng kín chưa được mở.') })() }, [])
  const unlock = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget; setMsg('')
    try {
      const r = await fetch('/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify({ code: new FormData(f).get('code') }) })
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(typeof j.detail === 'string' ? j.detail : 'Mã lớp chưa đúng.') }
      await load()
    } catch (x: any) { setMsg(x.message) }
  }
  if (d) return (
    <>
      {d.memories.length > 0 && <div className="pols">{d.memories.map((p, i) => <button key={p.id ?? i} className="pol" type="button" onClick={() => open(d.memories, i)}><Pic p={p} /><b>{p.title}</b><span className="hand">{p.category}</span><p className="q">{p.caption}</p></button>)}</div>}
      {d.stories.length > 0 && <div className="clips">{d.stories.map((x, i) => <figure key={x.id ?? i} className={'clip ' + x.kind}><blockquote>{x.text}</blockquote>{x.author && <figcaption>— {x.author}</figcaption>}</figure>)}</div>}
      {!d.memories.length && !d.stories.length && <p className="mono">Chưa có nội dung bí mật.</p>}
    </>
  )
  return (
    <form className="form sform" onSubmit={unlock}>
      <div className="seal" /><input name="code" type="password" placeholder="Mã lớp" autoComplete="off" required />
      <button className="btn" type="submit" disabled={!has}>MỞ KHÓA</button><p role="status">{msg}</p>
    </form>
  )
}

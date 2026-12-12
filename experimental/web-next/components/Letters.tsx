'use client'
import { FormEvent, useEffect, useRef, useState } from 'react'
import type { Capsule } from '@/lib/types'
const vn = (d: string) => d.split('-').reverse().join('/')
export default function Letters({ items }: { items: Capsule[] }) {
  const [sel, setSel] = useState<number | null>(null), [openId, setOpenId] = useState<number | null>(null), [msg, setMsg] = useState(''), d = useRef<HTMLDialogElement>(null)
  const rm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
  const pick = (i: number) => { if (items[i].locked) return; setOpenId(i); setTimeout(() => { setSel(i) }, rm() ? 0 : 650) }
  useEffect(() => { if (sel !== null && d.current && !d.current.open) d.current.showModal() }, [sel])
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget
    try {
      const r = await fetch('/api/capsules', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) })
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(typeof j.detail === 'string' ? j.detail : 'Kiểm tra lại các ô đã nhập.') }
      setMsg('Đã niêm phong. Thư sẽ mở vào ngày bạn chọn.'); f.reset()
    } catch (x: any) { setMsg(x.message) }
  }
  return (
    <>
      <div className="envs">{items.map((l, i) => (
        <button key={i} type="button" className={'env' + (l.locked ? ' sealed' : '') + (openId === i ? ' open' : '')} onClick={() => pick(i)}>
          <span>{l.name}<br />{l.locked ? 'Mở ngày ' + vn(l.open_at) : 'Đã mở · ' + vn(l.open_at)}</span>
        </button>))}</div>
      <dialog ref={d} onClose={() => { setSel(null); setOpenId(null) }} onClick={e => { if (e.target === d.current) d.current?.close() }}>
        {sel !== null && <div className="sheet"><p className="mono">THƯ GỬI TƯƠNG LAI</p><h3>{items[sel].name}</h3><p>{items[sel].text}</p><button className="x" type="button" onClick={() => d.current?.close()}>CLOSE</button></div>}
      </dialog>
      <form className="form" onSubmit={send}>
        <h2 className="sec">Viết một lá thư</h2>
        <input name="name" placeholder="Tên của bạn" maxLength={40} required />
        <textarea name="text" rows={5} maxLength={500} placeholder="Bạn muốn nói gì với tương lai?" required />
        <label>Ngày mở <input name="open_at" type="date" required /></label>
        <button className="btn" type="submit">NIÊM PHONG THƯ</button><p role="status">{msg}</p>
      </form>
    </>
  )
}

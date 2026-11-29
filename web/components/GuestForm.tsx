'use client'
import { FormEvent, useState } from 'react'
export default function GuestForm() {
  const [msg, setMsg] = useState('')
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget
    try {
      const r = await fetch('/api/guestbook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) })
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(typeof j.detail === 'string' ? j.detail : 'Kiểm tra lại các ô đã nhập.') }
      setMsg('Đã gửi. Lời nhắn sẽ được dán lên sau khi duyệt.'); f.reset()
    } catch (x: any) { setMsg(x.message) }
  }
  return (
    <form className="form" onSubmit={send}>
      <input name="name" placeholder="Tên của bạn" maxLength={40} required />
      <textarea name="text" rows={4} maxLength={500} placeholder="Viết vài dòng cho lớp" required />
      <button className="btn" type="submit">GỬI LỜI NHẮN</button><p role="status">{msg}</p>
    </form>
  )
}

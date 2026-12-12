const BASE = process.env.BACKEND_URL || 'http://localhost:8000'
export async function get<T>(path: string, fallback: T): Promise<T> {
  try { const r = await fetch(BASE + '/api' + path, { cache: 'no-store' }); return r.ok ? await r.json() : fallback } catch { return fallback }
}
export const FALLBACK = { class_name: 'Tên lớp của bạn', grad_date: '', tagline: '', fb1: '', fb2: '' }

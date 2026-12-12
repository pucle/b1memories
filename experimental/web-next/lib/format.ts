export const stampOf = (p: { year?: number; taken?: string | null }) => (p.taken ? '’' + p.taken.slice(2, 4) + ' ' + p.taken.slice(5, 7) + ' ' + p.taken.slice(8, 10) : '’' + String(p.year || '').slice(-2))
export const slugify = (t: string) => t.replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x'
export const memberSlug = (m: { id?: number; name: string; demo?: boolean }, i: number) => (m.demo || m.id == null ? `demo-${i + 1}` : `${m.id}-${slugify(m.name)}`)

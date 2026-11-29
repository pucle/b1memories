import './globals.css'
import './analog.css'
import type { Metadata } from 'next'
import Chrome from '@/components/Chrome'
import { FALLBACK, get } from '@/lib/api'
import type { Settings } from '@/lib/types'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {   // ảnh xem trước khi chia sẻ link (đặt PUBLIC_URL = địa chỉ web thật)
  const [s, mem] = await Promise.all([get<Settings>('/settings', FALLBACK), get<{ file?: string; featured?: number }[]>('/memories', [])])
  const pick = mem.find(m => m.featured) || mem[0], title = `${s.class_name} · Analog Summer`, description = s.tagline || 'We were here. We were young. And we will always have these memories.'
  return { metadataBase: new URL(process.env.PUBLIC_URL || 'http://localhost:3000'), title, description, openGraph: { title, description, type: 'website', ...(pick?.file ? { images: [`/uploads/${pick.file}`] } : {}) } }
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const s = await get<Settings>('/settings', FALLBACK)
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Space+Mono&display=swap" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playwrite+VN:wght@400&display=swap" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap" />
        <meta name="theme-color" content="#25221F" />
      </head>
      <body><Chrome settings={s}>{children}</Chrome></body>
    </html>
  )
}

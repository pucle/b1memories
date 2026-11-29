export type Tone = [string, string]
export type Photo = { id?: number; title: string; category: string; year: number; file?: string; caption?: string; chapter_id?: number | null; video?: string | null; thumb?: string | null; secret?: number | null; taken?: string | null; place?: string | null; featured?: number | boolean | null; demo?: boolean; tone?: Tone }
export type Member = { id?: number; name: string; nick?: string; quote?: string; intro?: string; fun?: string; role?: string; photo?: string; demo?: boolean; tone?: Tone }
export type Settings = { class_name: string; grad_date: string; tagline: string; fb1: string; fb2: string; about?: string; accent?: string }
export type Capsule = { name: string; text?: string; open_at: string; locked?: boolean; demo?: boolean }
export type Chapter = { id?: number; slug: string; number: number; title: string; subtitle?: string; period?: string; intro?: string; quote?: string; cover?: string | null; count?: number; demo?: boolean }
export type Track = { id?: number; title: string; artist?: string; chapter_id?: number | null; audio?: string | null; cover?: string | null; link?: string; demo?: boolean }

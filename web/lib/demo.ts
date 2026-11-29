import type { Photo, Member, Chapter, Track, Tone } from './types'
const T: Tone[] = [['#A66E4F', '#D4B77B'], ['#78816C', '#E9DFC9'], ['#806D58', '#D4B77B'], ['#25221F', '#A66E4F'], ['#78816C', '#D4B77B'], ['#A66E4F', '#E9DFC9']]
const cats = ['Everyday', 'School Days', 'Events', 'Friends', 'Behind the Scenes']
export const demoPhotos = (n = 12): Photo[] => Array.from({ length: n }, (_, i) => ({ demo: true, title: 'DEMO ' + String(i + 1).padStart(2, '0'), category: cats[i % 5], year: new Date().getFullYear(), featured: i < 3, caption: '', tone: T[i % 6] }))
export const demoCast = (): Member[] => ['An', 'Bình', 'Chi', 'Dũng', 'Em', 'Phúc'].map((n, i) => ({ demo: true, name: 'DEMO · ' + n, nick: 'biệt danh', quote: 'Câu quote mẫu của thành viên.', tone: T[i % 6] }))
export const demoChapters = (): Chapter[] => ['The Beginning', 'Ordinary Days', 'Little Adventures', 'The Last Summer', 'Until We Meet Again'].map((t, i) => ({
  demo: true, slug: 'demo-' + (i + 1), number: i + 1, title: t, subtitle: 'Phụ đề mẫu của chương', period: 'DEMO · thay bằng dữ liệu thật', count: 6,
  intro: 'Đây là đoạn giới thiệu mẫu (DEMO) của chương. Bạn có thể viết vài dòng kể về giai đoạn này của lớp trong trang quản trị.\nĐoạn thứ hai giúp bạn thấy chữ cái đầu dòng được dựng như trang tạp chí.',
  quote: 'Câu trích dẫn mẫu (DEMO) nổi bật của chương.' }))
export const demoTracks = (): Track[] => ['Bài hát mẫu một', 'Bài hát mẫu hai', 'Bài hát mẫu ba', 'Bài hát mẫu bốn'].map((t, i) => ({ demo: true, title: 'DEMO · ' + t, artist: 'Nghệ sĩ mẫu', audio: null, cover: null, chapter_id: null }))
export const demoNotes = ['Câu nói vui mẫu của lớp (DEMO).', 'Một kỷ niệm mẫu để bạn thấy trang kỷ yếu (DEMO).', 'Thêm câu chuyện thật ở trang quản trị.', 'Ghi chú viết tay mẫu (DEMO).']

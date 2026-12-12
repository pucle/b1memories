const B = process.env.BACKEND_URL || 'http://localhost:8000'
export default {
  reactStrictMode: true,
  async rewrites() {   // trình duyệt chỉ nói chuyện với Next; Next chuyển tiếp API, ảnh và trang quản trị sang backend FastAPI
    return [
      { source: '/api/:p*', destination: B + '/api/:p*' },
      { source: '/uploads/:p*', destination: B + '/uploads/:p*' },
      { source: '/classic', destination: B + '/classic/' },
      { source: '/classic/:p*', destination: B + '/classic/:p*' },
    ]
  },
}

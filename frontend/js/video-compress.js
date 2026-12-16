// Nén video bằng WebCodecs (qua Mediabunny). Đầu ra: MP4 H.264 + AAC.
// Nguyên tắc: kết quả không chắc chắn tốt thì gửi NGUYÊN BẢN GỐC.
const LIB = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/dist/bundles/mediabunny.min.mjs';

const PRESETS = {
  high:     { side: 1080, bitrate: 4_500_000 },
  balanced: { side: 720,  bitrate: 2_200_000 },
  small:    { side: 480,  bitrate: 1_000_000 }
};

const even = n => Math.max(2, Math.round(n / 2) * 2);

export async function compressVideo(file, preset, onProgress = () => {}) {
  const keep = reason => ({ file, compressed: false, after: file.size, reason });
  const cfg = PRESETS[preset];
  if (!cfg) return keep('Giữ bản gốc');
  if (!('VideoEncoder' in window) || !('VideoDecoder' in window))
    return keep('Trình duyệt không hỗ trợ nén, giữ bản gốc');

  let input;
  try {
    const MB = await import(LIB);
    const open = blob => new MB.Input({ source: new MB.BlobSource(blob), formats: MB.ALL_FORMATS });

    input = open(file);
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.canDecode()))
      return keep('Máy không đọc được codec video này, giữ bản gốc');
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();

    // Thu nhỏ theo cạnh ngắn (đúng cho cả video dọc), không bao giờ phóng to
    const w = await video.getDisplayWidth();
    const h = await video.getDisplayHeight();
    const scale = Math.min(1, cfg.side / Math.min(w, h));
    // Không đặt bitrate cao hơn video gốc
    const bitrate = Math.round(Math.min(cfg.bitrate, (file.size * 8 / duration) * 0.8));
    const fps = (await video.computePacketStats(120)).averagePacketRate;

    const output = new MB.Output({
      format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }),
      target: new MB.BufferTarget()
    });
    const conversion = await MB.Conversion.init({
      input, output,
      tracks: 'primary',
      video: {
        codec: 'avc',
        width: even(w * scale),
        height: even(h * scale),
        fit: 'contain',
        quality: new MB.Quality({ bitrate }),
        ...(fps > 31 ? { frameRate: 30 } : {}),
        forceTranscode: true
      },
      audio: { codec: 'aac' } // AAC sẵn có thì chép nguyên, không nén lại
    });

    // Chặn trường hợp mất hình hoặc mất tiếng
    const kinds = conversion.utilizedTracks.map(t => t.type);
    if (!conversion.isValid || !kinds.includes('video') || (audio && !kinds.includes('audio')))
      return keep('Máy không nén được đủ hình và tiếng, giữ bản gốc');

    conversion.onProgress = p => onProgress(Math.round(p * 100));
    await conversion.execute();

    const name = file.name.replace(/\.[^.]+$/, '') + '.mp4';
    const result = new File([output.target.buffer], name, { type: 'video/mp4' });
    if (result.size >= file.size) return keep('Bản nén không nhỏ hơn, giữ bản gốc');

    // Mở lại file kết quả để kiểm tra
    const check = open(result);
    try {
      const v = await check.getPrimaryVideoTrack();
      const a = await check.getPrimaryAudioTrack();
      const d = await check.computeDuration();
      if (!v || (audio && !a) || Math.abs(d - duration) > 1)
        return keep('Bản nén bị lỗi, giữ bản gốc');
    } finally {
      check.dispose();
    }
    return { file: result, compressed: true, after: result.size };
  } catch (err) {
    console.error('[B1Compress]', err);
    return keep('Nén thất bại, giữ bản gốc');
  } finally {
    input?.dispose();
  }
}
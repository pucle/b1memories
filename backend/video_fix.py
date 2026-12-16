"""Chuyển video sang MP4 H.264 + AAC ở nền (từng video một) và tạo ảnh thu nhỏ."""
import logging, re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import imageio_ffmpeg

log = logging.getLogger("class.video")
FF = imageio_ffmpeg.get_ffmpeg_exe()
MAX_KBPS = 4000                       # H.264 dưới mức này thì giữ nguyên
_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="video")
_q = _save = _read = _set_secret = _drop = None


def init(q, save_file, read_file_bytes, set_file_secret, drop_file):
    global _q, _save, _read, _set_secret, _drop
    _q, _save, _read, _set_secret, _drop = q, save_file, read_file_bytes, set_file_secret, drop_file


def queue(name):
    if name:
        _pool.submit(_safe, name)


def fix_all():
    rows = _q("SELECT video FROM submissions WHERE video<>'' UNION SELECT video FROM memories WHERE video<>''")
    for r in rows:
        if re.fullmatch(r"[0-9a-f]{32}\.[a-z0-9]+", r["video"] or ""):   # bỏ qua link Drive/YouTube
            queue(r["video"])


def _safe(name):
    try:
        _fix(name)
    except Exception:
        log.exception("chuyển mã %s lỗi, giữ nguyên bản gốc", name)


def _ffmpeg(*args):
    subprocess.run([FF, "-y", "-v", "error", *map(str, args)], check=True, timeout=900)


def _playable(path):
    info = subprocess.run([FF, "-i", str(path)], capture_output=True, text=True, errors="replace").stderr
    rate = re.search(r"bitrate: (\d+) kb/s", info)
    return bool(re.search(r"Video: h264.*yuv420p", info)) and bool(rate) and int(rate[1]) <= MAX_KBPS


def _secret(name):
    row = _q("SELECT secret FROM files WHERE name=?", (name,), one=True)
    return None if not row else (1 if row.get("secret") else 0)


def _fix(name):
    secret = _secret(name)
    got = _read(name) if secret is not None else None
    if not got:
        return
    with tempfile.TemporaryDirectory() as tmp:
        src, dst, jpg = Path(tmp, name), Path(tmp, "out.mp4"), Path(tmp, "thumb.jpg")
        src.write_bytes(got[1])
        new = name
        if not _playable(src):
            _ffmpeg("-i", src, "-map", "0:v:0", "-map", "0:a:0?",
                    "-vf", "scale=w='if(gt(iw,ih),-2,trunc(min(720,iw)/2)*2)':h='if(gt(iw,ih),trunc(min(720,ih)/2)*2,-2)',format=yuv420p",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "2500k", "-bufsize", "5000k",
                    "-threads", "1", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", dst)
            new = _save(dst.read_bytes(), ".mp4", secret)
            _q("UPDATE submissions SET video=? WHERE video=?", (new, name))
            _q("UPDATE memories SET video=? WHERE video=?", (new, name))
        used = _q("SELECT 1 FROM submissions WHERE video=? UNION SELECT 1 FROM memories WHERE video=?", (new, new))
        if not used:                  # bị từ chối hoặc rút bài trong lúc đang chuyển
            _drop(new)
            if new != name:
                _drop(name)
            return
        _thumbnail(new, dst if new != name else src, jpg)
        if new != name:
            now = _secret(name)       # có thể vừa được duyệt trong lúc chuyển
            if now is not None:
                _set_secret(new, now, False)
            _drop(name)


def _thumbnail(video, path, jpg):
    """Bổ sung ảnh thu nhỏ cho những mục chưa có (video HEVC thường không có)."""
    subs = _q("SELECT id FROM submissions WHERE video=? AND (thumb IS NULL OR thumb='')", (video,))
    mems = _q("SELECT id FROM memories WHERE video=? AND (thumb IS NULL OR thumb='')", (video,))
    if not subs and not mems:
        return
    _ffmpeg("-i", path, "-frames:v", "1", "-vf", "scale=640:640:force_original_aspect_ratio=decrease", jpg)
    th = _save(jpg.read_bytes(), ".jpg", _secret(video) or 0)
    for r in subs:
        _q("UPDATE submissions SET thumb=?, file=? WHERE id=?", (th, th, r["id"]))
    for r in mems:
        _q("UPDATE memories SET thumb=?, file=? WHERE id=?", (th, th, r["id"]))
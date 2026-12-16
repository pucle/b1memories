import html as _html, json, logging, os, re, tempfile, threading, time, unicodedata, zipfile, uuid, hmac, hashlib, secrets, sqlite3
import urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from fastapi import FastAPI, Request, HTTPException, UploadFile, File, Form, Depends, Response, Body, Query
from fastapi.responses import JSONResponse, FileResponse, HTMLResponse, RedirectResponse
from starlette.background import BackgroundTask
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import b2_storage as b2
import video_fix

log = logging.getLogger("class")
BASE = Path(__file__).parent
DATA = Path(os.getenv("DATA_DIR") or BASE); DATA.mkdir(parents=True, exist_ok=True)   # trên Render: /var/data (ổ đĩa bền)
DB = DATA / "class.db"
UPLOADS = DATA / "uploads"; UPLOADS.mkdir(exist_ok=True)
FRONT = BASE.parent / "frontend"
MB = 1024 * 1024
MAX_UPLOAD = 6 * MB
MAX_AUDIO = 15 * MB
MAX_VIDEO = 15 * MB
MAX_VIDEO_OPEN = int(os.getenv("MAX_VIDEO_OPEN_MB", "50")) * MB   # hạ xuống 25-30 nếu máy chủ ít RAM
SECURE = os.getenv("COOKIE_SECURE") == "1"   # đặt 1 khi chạy qua HTTPS
CROSS = os.getenv("CROSS_SITE") == "1"       # web (Firebase...) và backend (Render) ở hai địa chỉ khác nhau
SERVE_WEB = os.getenv("SERVE_WEB") == "1"
WEB_URL = os.getenv("WEB_URL", "").rstrip("/")
ORIGINS = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
MAGIC = {b"\xff\xd8\xff": ".jpg", b"\x89PNG\r\n\x1a\n": ".png", b"RIFF": ".webp"}
CT = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
      ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav", ".flac": "audio/flac", ".aac": "audio/aac",
      ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, pw TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires REAL);
CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY, name TEXT, nick TEXT, quote TEXT, role TEXT, photo TEXT, intro TEXT, fun TEXT);
CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY, title TEXT, category TEXT, year INTEGER, file TEXT, caption TEXT, chapter_id INTEGER, taken TEXT, place TEXT, featured INTEGER DEFAULT 0, ord INTEGER DEFAULT 0, secret INTEGER DEFAULT 0, video TEXT, thumb TEXT, tags TEXT);
CREATE TABLE IF NOT EXISTS guestbook(id INTEGER PRIMARY KEY, name TEXT, text TEXT, approved INTEGER DEFAULT 0, created REAL);
CREATE TABLE IF NOT EXISTS chapters(id INTEGER PRIMARY KEY, slug TEXT UNIQUE, number INTEGER, title TEXT, subtitle TEXT, period TEXT, intro TEXT, quote TEXT);
CREATE TABLE IF NOT EXISTS tracks(id INTEGER PRIMARY KEY, title TEXT, artist TEXT, chapter_id INTEGER, audio TEXT, cover TEXT, link TEXT, ord INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY, kind TEXT, name TEXT, title TEXT, caption TEXT, year INTEGER, text TEXT, file TEXT, thumb TEXT, created REAL, status TEXT DEFAULT 'pending', proposed_placements TEXT DEFAULT '', uploader_email TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS files(name TEXT PRIMARY KEY, data BYTEA, ctype TEXT, secret INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS stories(id INTEGER PRIMARY KEY, text TEXT, author TEXT, kind TEXT, secret INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS capsules(id INTEGER PRIMARY KEY, name TEXT, text TEXT, open_at TEXT, created REAL);
CREATE TABLE IF NOT EXISTS photo_placements(id INTEGER PRIMARY KEY, memory_id INTEGER, slot_id TEXT, ord INTEGER DEFAULT 0, focal_x REAL DEFAULT 50, focal_y REAL DEFAULT 50, zoom REAL DEFAULT 1.0);
CREATE TABLE IF NOT EXISTS google_sessions(token TEXT PRIMARY KEY, sub TEXT, email TEXT, name TEXT, picture TEXT, expires REAL);
CREATE TABLE IF NOT EXISTS story_comments(id INTEGER PRIMARY KEY, story_id INTEGER, author TEXT, text TEXT, approved INTEGER DEFAULT 0, created REAL);
CREATE TABLE IF NOT EXISTS yearbook_pages(id INTEGER PRIMARY KEY, title TEXT, subtitle TEXT DEFAULT '', chapter_id INTEGER, layout_json TEXT DEFAULT '[]', author TEXT DEFAULT '', author_email TEXT DEFAULT '', status TEXT DEFAULT 'pending', reject_reason TEXT DEFAULT '', drive_links TEXT DEFAULT '', created REAL, updated_at REAL);
CREATE TABLE IF NOT EXISTS wiki_proposals(id INTEGER PRIMARY KEY, target_type TEXT, target_id INTEGER, action TEXT DEFAULT 'create', title TEXT, payload_json TEXT DEFAULT '{}', drive_links TEXT DEFAULT '', author_name TEXT DEFAULT '', author_email TEXT DEFAULT '', status TEXT DEFAULT 'pending', reject_reason TEXT DEFAULT '', reviewer TEXT DEFAULT '', created REAL, updated_at REAL, reviewed_at REAL);
CREATE TABLE IF NOT EXISTS wiki_audit_log(id INTEGER PRIMARY KEY, proposal_id INTEGER, actor TEXT, action TEXT, note TEXT DEFAULT '', created REAL);
"""

MIGRATIONS = (("members", "photo TEXT"), ("members", "intro TEXT"), ("members", "fun TEXT"), ("memories", "caption TEXT"), ("memories", "chapter_id INTEGER"),
              ("memories", "taken TEXT"), ("memories", "place TEXT"), ("memories", "featured INTEGER DEFAULT 0"), ("memories", "ord INTEGER DEFAULT 0"),
              ("memories", "secret INTEGER DEFAULT 0"), ("memories", "video TEXT"), ("memories", "duration REAL DEFAULT 0"), ("memories", "source_type TEXT DEFAULT 'upload'"), ("memories", "external_id TEXT DEFAULT ''"),
              ("stories", "secret INTEGER DEFAULT 0"), ("files", "secret INTEGER DEFAULT 0"), ("memories", "thumb TEXT"), ("memories", "tags TEXT"),
              ("tracks", "source_type TEXT DEFAULT 'upload'"), ("tracks", "external_id TEXT DEFAULT ''"), ("tracks", "thumb_url TEXT DEFAULT ''"), ("tracks", "duration REAL DEFAULT 0"),
              ("tracks", "in_playlist INTEGER DEFAULT 1"), ("tracks", "playlist_name TEXT DEFAULT 'Nhạc của lớp'"), ("tracks", "submitted_by TEXT DEFAULT ''"),
              ("submissions", "proposed_placements TEXT DEFAULT ''"), ("submissions", "uploader_email TEXT DEFAULT ''"),
              ("submissions", "video TEXT DEFAULT ''"), ("submissions", "audio TEXT DEFAULT ''"), ("submissions", "duration REAL DEFAULT 0"),
              ("submissions", "storage_url TEXT DEFAULT ''"), ("submissions", "thumb_url TEXT DEFAULT ''"), ("submissions", "media_hash TEXT DEFAULT ''"),
              ("submissions", "source_type TEXT DEFAULT 'upload'"), ("submissions", "external_id TEXT DEFAULT ''"), ("submissions", "artist TEXT DEFAULT ''"), ("submissions", "reject_reason TEXT DEFAULT ''"),
              ("submissions", "drive_links TEXT DEFAULT ''"), ("submissions", "chapter_id INTEGER"), ("submissions", "category TEXT DEFAULT ''"),
              ("memories", "drive_links TEXT DEFAULT ''"),
              ("guestbook", "is_anonymous INTEGER DEFAULT 0"), ("guestbook", "drive_links TEXT DEFAULT ''"),
              ("capsules", "recipient TEXT DEFAULT ''"), ("capsules", "subject TEXT DEFAULT ''"), ("capsules", "drive_links TEXT DEFAULT ''"),
              ("stories", "title TEXT DEFAULT ''"), ("stories", "topic TEXT DEFAULT 'Chuyện lớp'"), ("stories", "image TEXT DEFAULT ''"), ("stories", "created REAL DEFAULT 0"),
              ("stories", "drive_links TEXT DEFAULT ''"), ("stories", "status TEXT DEFAULT 'approved'"), ("stories", "author_email TEXT DEFAULT ''"), ("stories", "reject_reason TEXT DEFAULT ''"),
              ("chapters", "drive_links TEXT DEFAULT ''"), ("chapters", "cover TEXT DEFAULT ''"),
              ("members", "drive_links TEXT DEFAULT ''"),
              ("tracks", "drive_links TEXT DEFAULT ''"),
              ("files", "size INTEGER DEFAULT 0"), ("files", "storage TEXT DEFAULT 'db'"))

# Chỉ mục: trang duyệt, danh sách ảnh, kiểm tra trùng... đều lọc theo các cột này
INDEXES = (
    "CREATE INDEX IF NOT EXISTS ix_sub_status ON submissions(status, id)",
    "CREATE INDEX IF NOT EXISTS ix_sub_email ON submissions(uploader_email, media_hash)",
    "CREATE INDEX IF NOT EXISTS ix_mem_chapter ON memories(chapter_id)",
    "CREATE INDEX IF NOT EXISTS ix_pl_slot ON photo_placements(slot_id)",
    "CREATE INDEX IF NOT EXISTS ix_pl_mem ON photo_placements(memory_id)",
    "CREATE INDEX IF NOT EXISTS ix_cmt_story ON story_comments(story_id, approved)",
    "CREATE INDEX IF NOT EXISTS ix_story_status ON stories(status)",
    "CREATE INDEX IF NOT EXISTS ix_gb_approved ON guestbook(approved)",
    "CREATE INDEX IF NOT EXISTS ix_sess_exp ON sessions(expires)",
    "CREATE INDEX IF NOT EXISTS ix_gsess_exp ON google_sessions(expires)",
    "CREATE INDEX IF NOT EXISTS ix_wiki_status ON wiki_proposals(status)",
    "CREATE INDEX IF NOT EXISTS ix_files_storage ON files(storage)",
)

# --------------------------------------------------------------------------
# DATABASE
# --------------------------------------------------------------------------
DATABASE_URL = os.getenv("DATABASE_URL", "")            # Postgres (Supabase/Neon); để trống thì dùng SQLite
PG = DATABASE_URL.startswith(("postgres://", "postgresql://"))
if PG:
    from psycopg.rows import dict_row
    from psycopg_pool import ConnectionPool
    pool = ConnectionPool(DATABASE_URL, min_size=2, max_size=int(os.getenv("DB_POOL_MAX", "10")), timeout=15, max_idle=240, max_lifetime=1800,
                          open=False, check=ConnectionPool.check_connection,
                          kwargs={"row_factory": dict_row, "autocommit": True, "prepare_threshold": None})

def _sqlite():
    c = sqlite3.connect(DB, timeout=15); c.row_factory = sqlite3.Row
    return c

def q(sql, a=(), one=False):
    if PG:
        with pool.connection() as c:
            cur = c.execute(sql.replace("?", "%s"), a)
            rows = cur.fetchall() if cur.description else []
    else:
        c = _sqlite()
        try:
            with c: rows = [dict(r) for r in c.execute(sql, a).fetchall()]
        finally: c.close()
    return (rows[0] if rows else None) if one else rows

def insert(sql, a=()):
    """INSERT và trả về id mới (không còn dùng SELECT MAX(id) dễ lẫn khi có nhiều người gửi cùng lúc)."""
    if PG:
        with pool.connection() as c:
            r = c.execute(sql.replace("?", "%s") + " RETURNING id", a).fetchone()
            return r["id"] if r else None
    c = _sqlite()
    try:
        with c: return c.execute(sql, a).lastrowid
    finally: c.close()

def claim(sql, a=()):
    """UPDATE có điều kiện, True nếu thật sự có dòng bị đổi (dùng để chặn duyệt trùng)."""
    if PG:
        with pool.connection() as c: return c.execute(sql.replace("?", "%s"), a).rowcount > 0
    c = _sqlite()
    try:
        with c: return c.execute(sql, a).rowcount > 0
    finally: c.close()

def qmany(sql, rows):
    """Nhiều lệnh ghi trên một kết nối, thay vì mỗi dòng một vòng gọi mạng."""
    rows = list(rows)
    if not rows: return
    if PG:
        with pool.connection() as c:
            with c.cursor() as cur: cur.executemany(sql.replace("?", "%s"), rows)
    else:
        c = _sqlite()
        try:
            with c: c.executemany(sql, rows)
        finally: c.close()

def _cnt(sql): return (q(sql, one=True) or {}).get("n") or 0

def init_schema():
    if PG:
        for st in SCHEMA.replace("INTEGER PRIMARY KEY", "SERIAL PRIMARY KEY").replace("REAL", "DOUBLE PRECISION").split(";"):
            if st.strip(): q(st)
        have = {}
        for r in q("SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema=current_schema()"):
            have.setdefault(r["t"], set()).add(r["c"])
        for t, col in MIGRATIONS:                                  # chỉ ALTER cột còn thiếu → khởi động nhanh
            if col.split()[0] not in have.get(t, ()): q(f"ALTER TABLE {t} ADD COLUMN IF NOT EXISTS {col}")
    else:
        c = sqlite3.connect(DB); c.execute("PRAGMA journal_mode=WAL"); c.executescript(SCHEMA.replace("BYTEA", "BLOB"))
        for t, col in MIGRATIONS:
            try: c.execute(f"ALTER TABLE {t} ADD COLUMN {col}")
            except sqlite3.OperationalError: pass
        c.commit(); c.close()
    for st in INDEXES:
        try: q(st)
        except Exception as e: log.warning("index: %s", e)

# --------------------------------------------------------------------------
# JOB NỀN: mọi việc nặng với B2 (xóa, đổi khóa) chạy ở đây, không giữ request
# --------------------------------------------------------------------------
_bg = ThreadPoolExecutor(max_workers=2, thread_name_prefix="bg")
_REKEYING = set()   # tệp đang được chuyển giữa p/ và s/: tạm thời phục vụ qua máy chủ, không redirect

def bg(fn, *a):
    def run():
        try: fn(*a)
        except Exception: log.exception("bg job lỗi")
    _bg.submit(run)

# --------------------------------------------------------------------------
# TỆP
# --------------------------------------------------------------------------
def save_file(data, ext, secret=0):   # tệp: Backblaze B2 nếu đã cấu hình, không thì lưu trong database
    name = uuid.uuid4().hex + ext
    put_file(name, data, CT[ext], secret)
    return name

def put_file(name, data, ctype, secret=0):
    if b2.enabled():
        b2.upload(name, data, ctype, secret)
        blob, storage = None, "b2"
    else:
        blob, storage = data, "db"
    q("INSERT INTO files(name,data,ctype,secret,size,storage) VALUES(?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET data=excluded.data, ctype=excluded.ctype, secret=excluded.secret, size=excluded.size, storage=excluded.storage",
      (name, blob, ctype, secret, len(data), storage))

def read_file_bytes(name, row=None, range_header=None):
    row = row or q("SELECT data,ctype,secret,storage FROM files WHERE name=?", (name,), one=True)
    if not row:
        return None
    use_b2 = (row.get("storage") == "b2") or (b2.enabled() and not row.get("data"))
    if use_b2:
        status, payload, hdrs = b2.download(name, range_header, secret=row.get("secret"))
        if status == 404:
            return None
        return status, payload, hdrs, row
    blob = bytes(row["data"]) if row.get("data") is not None else b""
    if range_header and range_header.startswith("bytes="):
        a, _, bpart = range_header[6:].partition("-")
        try:
            s0 = int(a) if a else max(0, len(blob) - int(bpart)); e0 = min(int(bpart) if (a and bpart) else len(blob) - 1, len(blob) - 1)
        except ValueError:
            raise HTTPException(416, "Range không hợp lệ.")
        if s0 > e0:
            raise HTTPException(416, "Range không hợp lệ.")
        return 206, blob[s0:e0 + 1], {"content-range": f"bytes {s0}-{e0}/{len(blob)}"}, row
    return 200, blob, {}, row

def drop_file(name):
    if not name:
        return
    row = q("SELECT secret FROM files WHERE name=?", (name,), one=True)
    if b2.enabled():
        try:
            b2.delete(name, (row or {}).get("secret"))
        except Exception:
            log.warning("b2.delete %s lỗi", name)
    q("DELETE FROM files WHERE name=?", (name,)); (UPLOADS / name).unlink(missing_ok=True)

def _drop_many(names):
    for n in names: drop_file(n)

def drop_later(*names):
    """Xóa tệp ở nền: DB phản hồi ngay, B2 dọn sau (tệp sót lại có nút 'dọn tệp mồ côi')."""
    names = list(dict.fromkeys(n for n in names if n))
    if names: bg(_drop_many, names)

def _rekey_job(name, old, new, ctype):
    try:
        b2.rekey(name, old, new, ctype or "application/octet-stream")
        _REKEYING.discard(name)
    except Exception:
        log.exception("rekey %s lỗi (tệp vẫn được phục vụ qua máy chủ)", name)

def set_file_secret(name, secret, defer=True):
    """Đổi trạng thái kín/công khai: DB đổi ngay, việc chuyển khóa trên B2 chạy nền."""
    if not name:
        return
    secret = 1 if secret else 0
    row = q("SELECT secret,storage,ctype FROM files WHERE name=?", (name,), one=True)
    if not row:
        return
    old = 1 if row.get("secret") else 0
    if old == secret:
        return
    if row.get("storage") == "b2" and b2.enabled():
        _REKEYING.add(name)
        q("UPDATE files SET secret=? WHERE name=?", (secret, name))
        if defer: bg(_rekey_job, name, old, secret, row.get("ctype"))
        else: _rekey_job(name, old, secret, row.get("ctype"))
    else:
        q("UPDATE files SET secret=? WHERE name=?", (secret, name))

def _img_ext(d):
    e = next((x for mg, x in MAGIC.items() if d.startswith(mg)), None)
    return None if (e == ".webp" and d[8:12] != b"WEBP") else e

def _read(f, limit_bytes):   # endpoint đồng bộ: đọc thẳng từ tệp tạm, không chạm event loop
    return f.file.read(limit_bytes + 1)

def audio_ext(d):
    if d[:3] == b"ID3" or d[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"): return ".mp3"
    if d[:2] in (b"\xff\xf1", b"\xff\xf9"): return ".aac"
    if d[4:8] == b"ftyp": return ".m4a"
    if d[:4] == b"OggS": return ".ogg"
    if d[:4] == b"RIFF" and d[8:12] == b"WAVE": return ".wav"
    if d[:4] == b"fLaC": return ".flac"
    return None

def _video_ext(d, filename=""):
    if len(d) >= 12 and d[4:8] == b"ftyp":
        if b"qt  " in d[8:16] or (filename or "").lower().endswith(".mov"):
            return ".mov"
        return ".mp4"
    if len(d) >= 4 and d[:4] == b"\x1a\x45\xdf\xa3":
        return ".webm"
    return None

# --------------------------------------------------------------------------
# MẬT KHẨU, PHIÊN, GIỚI HẠN TỐC ĐỘ
# --------------------------------------------------------------------------
def hash_pw(p, salt=None):
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + "$" + hashlib.scrypt(p.encode(), salt=salt, n=2**14, r=8, p=1).hex()

def check_pw(p, stored):
    return hmac.compare_digest(hash_pw(p, bytes.fromhex(stored.split("$")[0])), stored)

def _ip(request):   # sau proxy của Render, request.client.host là IP của proxy → dùng X-Forwarded-For
    xf = request.headers.get("x-forwarded-for", "")
    return (xf.split(",")[0].strip() if xf else "") or (request.client.host if request.client else "?")

hits = {}
def limit(key, n, per):
    now = time.time(); a = [t for t in hits.get(key, []) if now - t < per]
    if len(a) >= n: raise HTTPException(429, "Bạn thao tác quá nhanh. Thử lại sau vài phút.")
    hits[key] = a + [now]
    if len(hits) > 5000:
        for k in [k for k, v in list(hits.items()) if not v or now - v[-1] > 3600]: hits.pop(k, None)

_TOK_CACHE = {}   # băm token -> hết hạn cache (20s): đỡ một truy vấn DB cho mỗi request quản trị
def _tok_ok(t, prefix=""):
    if not t: return False
    h = hashlib.sha256((prefix + t).encode()).hexdigest(); now = time.time()
    if _TOK_CACHE.get(h, 0) > now: return True
    ok = bool(q("SELECT 1 FROM sessions WHERE token=? AND expires>?", (h, now), one=True))
    if ok:
        if len(_TOK_CACHE) > 500: _TOK_CACHE.clear()
        _TOK_CACHE[h] = now + 20
    return ok

def _forget_tok(t, prefix=""):
    h = hashlib.sha256((prefix + t).encode()).hexdigest()
    _TOK_CACHE.pop(h, None)
    q("DELETE FROM sessions WHERE token=?", (h,))

def _admin_token(request):   # Authorization: Bearer ... (dùng được khi web và backend ở hai địa chỉ khác nhau) hoặc cookie
    a = request.headers.get("authorization", "")
    return a[7:] if a.lower().startswith("bearer ") else request.cookies.get("sid")

def is_admin(request): return _tok_ok(_admin_token(request)) or _tok_ok(request.query_params.get("t"))
def is_member(request): return is_admin(request) or _tok_ok(request.cookies.get("mem") or request.headers.get("x-member-token") or request.query_params.get("t"), "m:")

def admin(request: Request):
    if is_admin(request): return True
    raise HTTPException(401, "Cần đăng nhập quản trị.")

def _ck(days): return dict(httponly=True, samesite="none" if CROSS else "lax", secure=SECURE or CROSS, max_age=days * 86400)

# --------------------------------------------------------------------------
# APP
# --------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app):
    import anyio.to_thread
    anyio.to_thread.current_default_thread_limiter().total_tokens = int(os.getenv("THREADS", "16"))   # chặn quá nhiều upload song song ngốn RAM/kết nối
    if PG: pool.open(wait=True, timeout=45)   # Neon có thể cần vài giây để "đánh thức"
    init_schema()
    video_fix.init(q, save_file, read_file_bytes, set_file_secret, drop_file)
    if os.getenv("FIX_VIDEOS") == "1":
        video_fix.fix_all()
    q("UPDATE submissions SET status='pending' WHERE status='approving'")   # lần duyệt dở dang do máy chủ khởi động lại
    q("DELETE FROM sessions WHERE expires<?", (time.time(),)); q("DELETE FROM google_sessions WHERE expires<?", (time.time(),))
    if b2.enabled():
        bg(b2.ensure_cors)   # không chặn khởi động
    if not q("SELECT 1 FROM users"):
        env_pw = os.getenv("CLASS_ADMIN_PASSWORD")
        pw = env_pw or secrets.token_urlsafe(12)
        q("INSERT INTO users(username,pw) VALUES(?,?)", ("admin", hash_pw(pw)))
        print("\n>>> Đã khởi tạo tài khoản quản trị." + ("" if env_pw else f" Mật khẩu tạm: {pw}") + "\n")
    yield
    _bg.shutdown(wait=False)
    if PG: pool.close()

app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)

@app.middleware("http")
async def guard(request: Request, call_next):
    # CSRF: mọi thao tác ghi phải mang header tự đặt (trình duyệt không gửi chéo trang được)
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("x-requested-with") != "fetch":
        return JSONResponse({"detail": "Yêu cầu không hợp lệ."}, 403)
    r = await call_next(request)
    r.headers.update({
        "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob: https://*.googleusercontent.com https://i.ytimg.com https://img.youtube.com https://drive.google.com https://*.backblazeb2.com; style-src 'self' https://fonts.googleapis.com https://accounts.google.com/gsi/style; "
                                   "font-src 'self' https://fonts.gstatic.com; script-src 'self' https://accounts.google.com/gsi/client https://www.youtube.com https://s.ytimg.com; frame-src https://accounts.google.com/gsi/ https://www.youtube.com https://www.youtube-nocookie.com https://drive.google.com; connect-src 'self' https://accounts.google.com/gsi/ https://kyyeu-api-gtui.onrender.com https://*.backblazeb2.com; media-src 'self' blob: https:; base-uri 'none'; frame-ancestors 'none'"})
    return r

if ORIGINS:
    from starlette.middleware.cors import CORSMiddleware
    app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                       allow_headers=["Content-Type", "Authorization", "X-Requested-With", "X-Member-Token", "X-Google-Token"], expose_headers=["Content-Range", "Accept-Ranges"])

class Login(BaseModel): username: str = Field(max_length=40); password: str = Field(max_length=100)
class Msg(BaseModel):
    name: str = Field("", max_length=60)
    text: str = Field(min_length=1, max_length=1000)
    is_anonymous: bool = False
    drive_links: str = Field("", max_length=1500)
class Cap(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    recipient: str = Field("", max_length=60)
    subject: str = Field("", max_length=120)
    text: str = Field(min_length=1, max_length=3000)
    open_at: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    drive_links: str = Field("", max_length=1500)
class Member(BaseModel):
    name: str = Field(min_length=1, max_length=60); nick: str = Field("", max_length=40)
    quote: str = Field("", max_length=200); intro: str = Field("", max_length=300); fun: str = Field("", max_length=200); role: str = Field("student", pattern="^(student|teacher)$")

@app.get("/healthz")
async def healthz(): return {"ok": True}   # async + không chạm DB: vẫn trả lời khi threadpool bận, tránh bị Render coi là chết

@app.post("/api/login")
def login(b: Login, request: Request, res: Response):
    limit("login:" + _ip(request), 5, 300)
    u = q("SELECT pw FROM users WHERE username=?", (b.username,), one=True)
    if not (u and check_pw(b.password, u["pw"])): raise HTTPException(401, "Sai tên đăng nhập hoặc mật khẩu.")
    t = secrets.token_urlsafe(32)
    q("INSERT INTO sessions VALUES(?,?)", (hashlib.sha256(t.encode()).hexdigest(), time.time() + 7 * 86400))
    res.set_cookie("sid", t, **_ck(7))
    return {"ok": True, "token": t}

@app.post("/api/logout")
def logout(request: Request, res: Response):
    t = _admin_token(request)
    if t: _forget_tok(t)
    res.delete_cookie("sid"); return {"ok": True}

@app.get("/api/me")
def me(request: Request):
    code = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    return {"admin": is_admin(request), "member": is_member(request), "has_code": bool(code and code["v"])}

# --------------------------------------------------------------------------
# THÀNH VIÊN
# --------------------------------------------------------------------------
@app.get("/api/members")
def members(): return q("SELECT * FROM members ORDER BY name")

@app.post("/api/members")
def add_member(b: Member, _=Depends(admin)):
    i = insert("INSERT INTO members(name,nick,quote,role,intro,fun) VALUES(?,?,?,?,?,?)", (b.name, b.nick, b.quote, b.role, b.intro, b.fun)); return {"ok": True, "id": i}

@app.delete("/api/members/{i}")
def del_member(i: int, _=Depends(admin)):
    m = q("SELECT photo FROM members WHERE id=?", (i,), one=True)
    q("DELETE FROM members WHERE id=?", (i,))
    if m: drop_later(m.get("photo"))
    return {"ok": True}

@app.post("/api/members/{i}/photo")
def member_photo(i: int, file: UploadFile = File(...), _=Depends(admin)):
    old = q("SELECT photo FROM members WHERE id=?", (i,), one=True)
    if not old: raise HTTPException(404, "Không tìm thấy thành viên.")
    data = _read(file, MAX_UPLOAD)
    if len(data) > MAX_UPLOAD: raise HTTPException(413, "Ảnh tối đa 6 MB.")
    ext = _img_ext(data)
    if not ext: raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    name = save_file(data, ext)
    q("UPDATE members SET photo=? WHERE id=?", (name, i))
    drop_later(old["photo"]); return {"ok": True}

@app.patch("/api/members/{i}")
def edit_member(i: int, b: dict, _=Depends(admin)):
    _patch("members", i, b, {"name": 60, "nick": 40, "quote": 200, "intro": 300, "fun": 200})
    if b.get("role") in ("student", "teacher"): q("UPDATE members SET role=? WHERE id=?", (b["role"], i))
    return {"ok": True}

# --------------------------------------------------------------------------
# VỊ TRÍ ẢNH (slots)
# --------------------------------------------------------------------------
_SLOTS = {"mtime": None, "data": {"pages": [], "slots": []}}
def _slots_cfg():
    f = FRONT / "assets" / "slots.json"
    if not f.is_file(): return {"pages": [], "slots": []}
    mt = f.stat().st_mtime
    if _SLOTS["mtime"] != mt:
        _SLOTS["data"], _SLOTS["mtime"] = json.loads(f.read_text(encoding="utf-8")), mt
    return _SLOTS["data"]

def _slots_map():
    return {s["id"]: s for s in _slots_cfg().get("slots", [])}

@app.get("/api/slots")
def get_slots():
    return _slots_cfg()

class SlotItemIn(BaseModel):
    memory_id: int = Field(..., ge=1)
    focal_x: float = Field(50.0, ge=0.0, le=100.0)
    focal_y: float = Field(50.0, ge=0.0, le=100.0)
    zoom: float = Field(1.0, ge=1.0, le=3.0)

class SlotReplaceIn(BaseModel):
    items: list[SlotItemIn] = Field(default_factory=list, max_length=24)

class ReorderIdsIn(BaseModel):
    ids: list[int] = Field(default_factory=list, max_length=3000)

class Ids(BaseModel):
    ids: list[int]

@app.put("/api/admin/slots/{slot_id}")
def replace_slot_placements(slot_id: str, b: SlotReplaceIn, _=Depends(admin)):
    slot = _slots_map().get(slot_id)
    if not slot:
        raise HTTPException(404, "Không tìm thấy vị trí hiển thị.")
    cap = max(1, int(slot.get("capacity") or 1))
    q("DELETE FROM photo_placements WHERE slot_id=?", (slot_id,))
    saved = 0
    for idx, it in enumerate(b.items[:cap]):
        if not q("SELECT id FROM memories WHERE id=?", (it.memory_id,), one=True): continue
        q("INSERT INTO photo_placements(memory_id,slot_id,ord,focal_x,focal_y,zoom) VALUES(?,?,?,?,?,?)",
          (it.memory_id, slot_id, idx, float(it.focal_x), float(it.focal_y), float(it.zoom)))
        saved += 1
    return {"ok": True, "slot_id": slot_id, "count": saved}

@app.post("/api/admin/memories/reorder")
@app.post("/api/memories/reorder")
def reorder_memories(b: ReorderIdsIn, _=Depends(admin)):
    qmany("UPDATE memories SET ord=? WHERE id=?", [(n, int(i)) for n, i in enumerate(b.ids, 1)])
    return {"ok": True, "count": len(b.ids)}

# --------------------------------------------------------------------------
# KỶ NIỆM (ảnh/video)
# --------------------------------------------------------------------------
def _tags(v):   # ",3,7," = các thành viên có mặt trong ảnh
    ids = list(dict.fromkeys(x for x in re.split(r"[,\s]+", v or "") if x.isdigit()))
    return ("," + ",".join(ids) + ",") if ids else ""

@app.get("/api/memories")
def memories(request: Request):
    w = "" if is_admin(request) else "WHERE secret=0 OR secret IS NULL "
    rows = q(f"SELECT * FROM memories {w}ORDER BY CASE WHEN ord>0 THEN 0 ELSE 1 END, ord, year DESC, id DESC")
    by_mid = {}
    for p in q("SELECT memory_id, slot_id, ord, focal_x, focal_y, zoom FROM photo_placements ORDER BY ord, id"):
        by_mid.setdefault(p["memory_id"], []).append({"slot_id": p["slot_id"], "ord": p["ord"], "focal_x": p["focal_x"], "focal_y": p["focal_y"], "zoom": p["zoom"]})
    for r in rows:
        r["placements"] = by_mid.get(r["id"], [])
    return rows

@app.post("/api/memories")
def add_memory(title: str = Form(..., min_length=1, max_length=80), category: str = Form("Khác", max_length=30), caption: str = Form("", max_length=200), chapter_id: int = Form(0), taken: str = Form("", pattern=r"^(\d{4}-\d{2}-\d{2})?$"), place: str = Form("", max_length=80), featured: int = Form(0), tags: str = Form("", max_length=300), secret: int = Form(0), video: UploadFile | None = File(None), thumb: UploadFile | None = File(None),
               year: int = Form(..., ge=1990, le=2100), file: UploadFile = File(...), _=Depends(admin)):
    data = _read(file, MAX_UPLOAD)
    if len(data) > MAX_UPLOAD: raise HTTPException(413, "Ảnh tối đa 6 MB.")
    ext = _img_ext(data)   # kiểm tra nội dung thật, không tin đuôi file
    if not ext: raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    sec, vid = 1 if secret else 0, None
    if video and video.filename:
        d = _read(video, MAX_VIDEO)
        if len(d) > MAX_VIDEO: raise HTTPException(413, "Video tối đa 15 MB.")
        e = ".mp4" if d[4:8] == b"ftyp" else ".webm" if d[:4] == b"\x1a\x45\xdf\xa3" else None
        if not e: raise HTTPException(400, "Chỉ nhận video MP4 hoặc WebM.")
        vid = save_file(d, e, sec)
    th = None
    if thumb and thumb.filename:                       # ảnh thu nhỏ để trang tải nhanh
        t = _read(thumb, MB); te = _img_ext(t)
        if len(t) <= MB and te: th = save_file(t, te, sec)
    name = save_file(data, ext, sec)
    insert("INSERT INTO memories(title,category,year,file,caption,chapter_id,taken,place,featured,secret,video,thumb,tags) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
           (title, category, year, name, caption, chapter_id or None, taken, place, 1 if featured else 0, sec, vid, th, _tags(tags))); return {"ok": True}

class PlacementIn(BaseModel):
    slot_id: str = Field(min_length=1, max_length=60)
    ord: int = 0
    focal_x: float = 50.0
    focal_y: float = 50.0
    zoom: float = 1.0
    mode: str = "append"

class PlacementsBody(BaseModel):
    placements: list[PlacementIn] = []

@app.put("/api/memories/{i}/placements")
def set_placements(i: int, b: PlacementsBody, _=Depends(admin)):
    m = q("SELECT id, secret FROM memories WHERE id=?", (i,), one=True)
    if not m: raise HTTPException(404, "Không tìm thấy ảnh.")
    smap = _slots_map()
    clean = []
    for it in b.placements:
        slot = smap.get(it.slot_id)
        if not slot: raise HTTPException(400, f"slot_id không tồn tại: {it.slot_id}")
        if m.get("secret") and slot.get("allow_public", True):
            raise HTTPException(400, "Ảnh bí mật không được đặt lên trang công khai.")
        clean.append((slot, it.mode, max(0, int(it.ord)), max(0.0, min(100.0, float(it.focal_x))), max(0.0, min(100.0, float(it.focal_y))), max(1.0, min(3.0, float(it.zoom)))))
    q("DELETE FROM photo_placements WHERE memory_id=?", (i,))
    for slot, mode, ord_v, fx, fy, zm in clean:
        sid = slot["id"]; cap = int(slot.get("capacity") or 1)
        if mode == "replace" and cap == 1:
            q("DELETE FROM photo_placements WHERE slot_id=?", (sid,))
        cur = q("SELECT id FROM photo_placements WHERE slot_id=? ORDER BY ord, id", (sid,))
        if len(cur) >= cap:
            if mode == "replace" and cur:
                q("DELETE FROM photo_placements WHERE id=?", (cur[0]["id"],))
            else:
                raise HTTPException(400, f"Ô {sid} đã đủ sức chứa ({cap}).")
        q("INSERT INTO photo_placements(memory_id,slot_id,ord,focal_x,focal_y,zoom) VALUES(?,?,?,?,?,?)", (i, sid, ord_v, fx, fy, zm))
    return {"ok": True, "placements": q("SELECT slot_id,ord,focal_x,focal_y,zoom FROM photo_placements WHERE memory_id=? ORDER BY ord,id", (i,))}

@app.delete("/api/memories/{i}")
def del_memory(i: int, _=Depends(admin)):
    m = q("SELECT file,video,thumb FROM memories WHERE id=?", (i,), one=True)
    if m:
        q("DELETE FROM photo_placements WHERE memory_id=?", (i,)); q("DELETE FROM memories WHERE id=?", (i,))
        drop_later(m["file"], m.get("video"), m.get("thumb"))
    return {"ok": True}

@app.patch("/api/memories/{i}")
def edit_memory(i: int, b: dict, _=Depends(admin)):
    sets, vals = [], []
    for k, n in {"title": 80, "category": 30, "caption": 200, "place": 80}.items():
        if b.get(k) is not None: sets.append(f"{k}=?"); vals.append(str(b[k]).strip()[:n])
    if b.get("taken") is not None:
        t = str(b["taken"]).strip()
        if t and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", t): raise HTTPException(400, "Ngày không hợp lệ.")
        sets.append("taken=?"); vals.append(t)
    if "tags" in b: sets.append("tags=?"); vals.append(_tags(",".join(map(str, b["tags"])) if isinstance(b["tags"], list) else str(b["tags"])))
    if "featured" in b: sets.append("featured=?"); vals.append(1 if b["featured"] else 0)
    if "secret" in b:
        sets.append("secret=?"); vals.append(1 if b["secret"] else 0)
        m = q("SELECT file,video,thumb FROM memories WHERE id=?", (i,), one=True)
        for nm in (m or {}).values():
            if nm: set_file_secret(nm, 1 if b["secret"] else 0)
    if b.get("ord") not in (None, ""): sets.append("ord=?"); vals.append(max(0, int(b["ord"])))
    if b.get("year"): sets.append("year=?"); vals.append(int(b["year"]))
    if "chapter_id" in b: sets.append("chapter_id=?"); vals.append(int(b["chapter_id"] or 0) or None)
    if sets: q(f"UPDATE memories SET {', '.join(sets)} WHERE id=?", (*vals, i))
    return {"ok": True}

@app.post("/api/memories/{i}/chapter")
def assign_chapter(i: int, b: dict, _=Depends(admin)):
    cid = int(b.get("chapter_id") or 0); q("UPDATE memories SET chapter_id=? WHERE id=?", (cid or None, i)); return {"ok": True}

@app.post("/api/memories/{i}/thumb")
def set_thumb(i: int, file: UploadFile = File(...), _=Depends(admin)):   # bổ sung ảnh thu nhỏ cho ảnh đã tải trước đây
    m = q("SELECT thumb,secret FROM memories WHERE id=?", (i,), one=True)
    if not m: raise HTTPException(404, "Không tìm thấy ảnh.")
    t = _read(file, MB); te = _img_ext(t)
    if len(t) > MB or not te: raise HTTPException(400, "Ảnh thu nhỏ không hợp lệ.")
    name = save_file(t, te, 1 if m.get("secret") else 0)
    q("UPDATE memories SET thumb=? WHERE id=?", (name, i)); drop_later(m.get("thumb")); return {"ok": True}

class Bulk(BaseModel):
    ids: list[int]; action: str; value: str = ""

@app.post("/api/memories/bulk")
def bulk_memories(b: Bulk, _=Depends(admin)):   # thao tác hàng loạt cho nhiều ảnh cùng lúc
    ids = b.ids[:500]
    if not ids: return {"ok": True, "n": 0}
    ph, a = ",".join("?" * len(ids)), b.action
    rows = q(f"SELECT id,file,video,thumb,tags FROM memories WHERE id IN ({ph})", tuple(ids))
    if a == "delete":
        q(f"DELETE FROM photo_placements WHERE memory_id IN ({ph})", tuple(ids))
        q(f"DELETE FROM memories WHERE id IN ({ph})", tuple(ids))
        drop_later(*[m.get(k) for m in rows for k in ("file", "video", "thumb")])
    elif a in ("feature", "unfeature"): q(f"UPDATE memories SET featured=? WHERE id IN ({ph})", (1 if a == "feature" else 0, *ids))
    elif a in ("secret", "public"):
        s = 1 if a == "secret" else 0
        for m in rows:
            for k in ("file", "video", "thumb"):
                if m.get(k): set_file_secret(m[k], s)
        if s == 1:
            pub_slots = [k for k, v in _slots_map().items() if v.get("allow_public", True)]
            if pub_slots:
                sph = ",".join("?" * len(pub_slots))
                q(f"DELETE FROM photo_placements WHERE memory_id IN ({ph}) AND slot_id IN ({sph})", (*ids, *pub_slots))
        q(f"UPDATE memories SET secret=? WHERE id IN ({ph})", (s, *ids))
    elif a == "chapter": q(f"UPDATE memories SET chapter_id=? WHERE id IN ({ph})", (int(b.value or 0) or None, *ids))
    elif a == "category": q(f"UPDATE memories SET category=? WHERE id IN ({ph})", ((b.value.strip()[:30] or "Khác"), *ids))
    elif a == "tags_set": q(f"UPDATE memories SET tags=? WHERE id IN ({ph})", (_tags(b.value), *ids))
    elif a == "tags_add":
        qmany("UPDATE memories SET tags=? WHERE id=?",
              [(_tags(",".join([x for x in (m.get("tags") or "").split(",") if x] + [x for x in b.value.split(",") if x])), m["id"]) for m in rows])
    else: raise HTTPException(400, "Thao tác không hợp lệ.")
    return {"ok": True, "n": len(ids)}

# --------------------------------------------------------------------------
# SỔ LƯU BÚT, HỘP THƯ THỜI GIAN
# --------------------------------------------------------------------------
_DRIVE_URL_RE = re.compile(r"https://(?:drive|docs)\.google\.com/[^\s<>\"'\]\)]+", re.I)

def _norm_drive_links(raw="", extra_text=""):
    found, seen = [], set()
    for src in (raw or "", extra_text or ""):
        parts = [str(x) for x in src] if isinstance(src, list) else re.split(r"[\s,;\n\r]+", str(src))
        for p in parts:
            u = p.strip().rstrip(".,;)")
            if _DRIVE_URL_RE.fullmatch(u) and u not in seen:
                seen.add(u); found.append(u)
        for m in _DRIVE_URL_RE.finditer(str(src)):
            u = m.group(0).rstrip(".,;)")
            if u not in seen:
                seen.add(u); found.append(u)
    return "\n".join(found[:20])

@app.get("/api/guestbook")
def guestbook():
    rows = q("SELECT id,name,text,is_anonymous,drive_links,created FROM guestbook WHERE approved=1 ORDER BY id DESC")
    for r in rows:
        if r.get("is_anonymous"): r["name"] = "Ẩn danh"
    return rows

@app.post("/api/guestbook")
def post_guest(b: Msg, request: Request):
    limit("gb:" + _ip(request), 8, 600)
    anon = 1 if b.is_anonymous else 0
    nm = (b.name or "").strip()
    if not anon and not nm:
        raise HTTPException(400, "Vui lòng nhập tên hoặc chọn gửi ẩn danh.")
    dl = _norm_drive_links(b.drive_links, b.text)
    q("INSERT INTO guestbook(name,text,is_anonymous,drive_links,created) VALUES(?,?,?,?,?)", (nm or "Ẩn danh", b.text.strip(), anon, dl, time.time()))
    return {"ok": True, "is_anonymous": bool(anon)}

@app.get("/api/guestbook/pending")
def pending(_=Depends(admin)): return q("SELECT id,name,text,is_anonymous,drive_links,created FROM guestbook WHERE approved=0 ORDER BY id")

@app.post("/api/guestbook/{i}/approve")
def approve(i: int, _=Depends(admin)): q("UPDATE guestbook SET approved=1 WHERE id=?", (i,)); return {"ok": True}

@app.delete("/api/guestbook/{i}")
def del_guest(i: int, _=Depends(admin)): q("DELETE FROM guestbook WHERE id=?", (i,)); return {"ok": True}

@app.get("/api/admin/guestbook")
def admin_guestbook(_=Depends(admin)): return q("SELECT id,name,text,approved,created FROM guestbook ORDER BY approved, id DESC")

@app.get("/api/capsules")
def capsules():   # nội dung thư chỉ rời server khi đã đến ngày mở
    today, out = date.today().isoformat(), []
    for c in q("SELECT id,name,recipient,subject,text,open_at,created,drive_links FROM capsules ORDER BY open_at"):
        base = {"id": c["id"], "name": c["name"], "recipient": c.get("recipient") or "", "subject": c.get("subject") or "", "open_at": c["open_at"], "created": c.get("created") or 0}
        if c["open_at"] <= today:
            base["text"] = c["text"]; base["drive_links"] = c.get("drive_links") or ""; base["locked"] = False
        else:
            base["locked"] = True
        out.append(base)
    return out

@app.post("/api/capsules")
def add_capsule(b: Cap, request: Request):
    limit("cap:" + _ip(request), 8, 600)
    if not date.today().isoformat() < b.open_at <= f"{date.today().year + 30}-12-31":
        raise HTTPException(400, "Ngày mở phải ở tương lai, trong vòng 30 năm.")
    dl = _norm_drive_links(b.drive_links, b.text)
    q("INSERT INTO capsules(name,recipient,subject,text,open_at,drive_links,created) VALUES(?,?,?,?,?,?,?)",
      (b.name.strip(), b.recipient.strip(), b.subject.strip(), b.text.strip(), b.open_at, dl, time.time()))
    return {"ok": True}

@app.get("/api/admin/capsules")
def admin_capsules(_=Depends(admin)): return q("SELECT id,name,text,open_at,created FROM capsules ORDER BY open_at")

@app.delete("/api/capsules/{i}")
def del_capsule(i: int, _=Depends(admin)): q("DELETE FROM capsules WHERE id=?", (i,)); return {"ok": True}

# --------------------------------------------------------------------------
# CÀI ĐẶT
# --------------------------------------------------------------------------
KEYS = ("class_name", "tagline", "grad_date", "fb1", "fb2", "about", "accent", "chapters_intro", "stories_intro", "secret_note")
DEFAULTS = {"class_name": "Lớp của chúng mình", "tagline": "Ảnh, bạn bè, thầy cô và những lời nhắn của lớp, giữ lại ở một nơi.", "grad_date": "", "fb1": "", "fb2": "", "about": "", "accent": "", "chapters_intro": "", "stories_intro": "", "secret_note": ""}

@app.get("/api/settings")
def get_settings():
    s = dict(DEFAULTS); s.update({r["k"]: r["v"] for r in q("SELECT k,v FROM settings") if r["k"] in KEYS}); return s

@app.post("/api/settings")
def set_settings(b: dict, _=Depends(admin)):
    for k in KEYS:
        v = str(b.get(k, "")).strip()[:1200 if k == "about" else 140]
        if k.startswith("fb") and v and not v.startswith("https://"): raise HTTPException(400, "Link Facebook phải bắt đầu bằng https://")
        if k == "accent" and v and not re.fullmatch(r"#[0-9a-fA-F]{6}", v): raise HTTPException(400, "Màu phải có dạng #RRGGBB.")
        if k == "grad_date" and v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v): raise HTTPException(400, "Ngày không hợp lệ.")
        q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (k, v))
    return {"ok": True}

# --------------------------------------------------------------------------
# CHUYỆN LỚP
# --------------------------------------------------------------------------
class Story(BaseModel):
    title: str = Field("", max_length=140)
    text: str = Field(min_length=1, max_length=6000)
    author: str = Field("", max_length=60)
    kind: str = Field("story", pattern="^(quote|story|b1k40)$")
    topic: str = Field("Chuyện lớp", max_length=50)
    drive_links: str = Field("", max_length=1500)
    secret: int = 0

def _google_client_id():
    env_cid = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    if env_cid: return env_cid
    r = q("SELECT v FROM settings WHERE k='google_client_id'", one=True)
    return (r["v"] or "").strip() if r else ""

def _google_token(request: Request):
    return (request.headers.get("x-google-token") or request.cookies.get("gsid") or "").strip()

def _google_user(request: Request):
    t = _google_token(request)
    if not t: return None
    h = hashlib.sha256(("g:" + t).encode()).hexdigest()
    r = q("SELECT sub,email,name,picture,expires FROM google_sessions WHERE token=?", (h,), one=True)
    if not r or r["expires"] <= time.time(): return None
    return {"sub": r["sub"], "email": r["email"], "name": r["name"], "picture": r["picture"]}

@app.get("/api/stories")
def stories(request: Request, topic: str = "", q_text: str = "", mine: int = 0):
    adm = is_admin(request)
    u = _google_user(request)
    if mine and u:
        rows = q("SELECT * FROM stories WHERE author_email=? ORDER BY id DESC", (u["email"],))
    elif adm:
        rows = q("SELECT * FROM stories ORDER BY id DESC")
    else:
        rows = q("SELECT * FROM stories WHERE (secret=0 OR secret IS NULL) AND (status='approved' OR status IS NULL OR status='') ORDER BY id DESC")
    if topic:
        tlow = topic.strip().lower()
        rows = [r for r in rows if (r.get("topic") or "Chuyện lớp").strip().lower() == tlow or (tlow == "b1k40" and r.get("kind") == "b1k40")]
    if q_text:
        ql = q_text.strip().lower()
        rows = [r for r in rows if ql in f"{r.get('title') or ''} {r.get('text') or ''} {r.get('author') or ''} {r.get('topic') or ''}".lower()]
    cc = {r["story_id"]: r["c"] for r in q("SELECT story_id, COUNT(*) AS c FROM story_comments WHERE approved=1 GROUP BY story_id")}
    for r in rows:
        r["comment_count"] = cc.get(r["id"], 0)
        if not adm and not (mine and u): r.pop("author_email", None)
    return rows

@app.post("/api/stories")
def add_story(b: Story, _=Depends(admin)):
    dl = _norm_drive_links(b.drive_links, b.text)
    i = insert("INSERT INTO stories(title,text,author,kind,topic,drive_links,secret,status,created) VALUES(?,?,?,?,?,?,?,'approved',?)",
               (b.title.strip(), b.text.strip(), b.author.strip(), b.kind, b.topic.strip() or "Chuyện lớp", dl, 1 if b.secret else 0, time.time()))
    return {"ok": True, "id": i}

@app.delete("/api/stories/{i}")
def del_story(i: int, _=Depends(admin)):
    s = q("SELECT image FROM stories WHERE id=?", (i,), one=True)
    q("DELETE FROM story_comments WHERE story_id=?", (i,))
    q("DELETE FROM stories WHERE id=?", (i,))
    if s: drop_later(s.get("image"))
    return {"ok": True}

@app.patch("/api/stories/{i}")
def edit_story(i: int, b: dict, _=Depends(admin)):
    _patch("stories", i, b, {"text": 400, "author": 40})
    if b.get("kind") in ("quote", "story"): q("UPDATE stories SET kind=? WHERE id=?", (b["kind"], i))
    if "secret" in b: q("UPDATE stories SET secret=? WHERE id=?", (1 if b["secret"] else 0, i))
    return {"ok": True}

# --------------------------------------------------------------------------
# CHƯƠNG
# --------------------------------------------------------------------------
class ChapterIn(BaseModel):
    number: int = Field(ge=1, le=99); title: str = Field(min_length=1, max_length=80); subtitle: str = Field("", max_length=120)
    period: str = Field("", max_length=60); intro: str = Field("", max_length=1200); quote: str = Field("", max_length=200)

def slugify(t):
    t = unicodedata.normalize("NFKD", t.replace("đ", "d").replace("Đ", "D"))
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-") or "chapter"

def _patch(table, i, b, spec):
    sets, vals = [], []
    for k, n in spec.items():
        if b.get(k) is not None: sets.append(f"{k}=?"); vals.append(str(b[k]).strip()[:n])
    if sets: q(f"UPDATE {table} SET {', '.join(sets)} WHERE id=?", (*vals, i))

@app.get("/api/chapters")
def chapters():
    return q("""SELECT c.*, (SELECT file FROM memories m WHERE m.chapter_id=c.id AND (m.secret=0 OR m.secret IS NULL) ORDER BY year, id LIMIT 1) AS cover,
                (SELECT COUNT(*) FROM memories m WHERE m.chapter_id=c.id AND (m.secret=0 OR m.secret IS NULL)) AS count FROM chapters c ORDER BY number""")

@app.get("/api/chapters/{slug}")
def chapter(slug: str, request: Request):
    c = q("SELECT * FROM chapters WHERE slug=?", (slug,), one=True)
    if not c: raise HTTPException(404, "Không có chương này.")
    c["photos"] = q("SELECT * FROM memories WHERE chapter_id=? " + ("" if is_admin(request) else "AND (secret=0 OR secret IS NULL) ") + "ORDER BY year, id", (c["id"],)); return c

@app.post("/api/chapters")
def add_chapter(b: ChapterIn, _=Depends(admin)):
    base = f"{b.number:02d}-{slugify(b.title)}"; slug, n = base, 1
    while q("SELECT 1 FROM chapters WHERE slug=?", (slug,), one=True): n += 1; slug = f"{base}-{n}"
    q("INSERT INTO chapters(slug,number,title,subtitle,period,intro,quote) VALUES(?,?,?,?,?,?,?)",
      (slug, b.number, b.title, b.subtitle, b.period, b.intro, b.quote)); return {"ok": True, "slug": slug}

@app.delete("/api/chapters/{i}")
def del_chapter(i: int, _=Depends(admin)):
    q("UPDATE memories SET chapter_id=NULL WHERE chapter_id=?", (i,)); q("DELETE FROM chapters WHERE id=?", (i,)); return {"ok": True}

@app.patch("/api/chapters/{i}")
def edit_chapter(i: int, b: dict, _=Depends(admin)):
    _patch("chapters", i, b, {"title": 80, "subtitle": 120, "period": 60, "intro": 1200, "quote": 200})
    if b.get("number") not in (None, ""): q("UPDATE chapters SET number=? WHERE id=?", (max(1, min(99, int(b["number"]))), i))
    return {"ok": True}

# --------------------------------------------------------------------------
# NHẠC
# --------------------------------------------------------------------------
def _yt_id(url: str) -> str:
    m = re.search(r"(?:youtube\.com/(?:watch\?.*?v=|embed/|shorts/)|youtu\.be/|music\.youtube\.com/watch\?.*?v=)([A-Za-z0-9_-]{11})", url or "")
    return m.group(1) if m else ""

def _drive_id(url: str) -> str:
    m = re.search(r"drive\.google\.com/(?:file/d/|open\?id=|uc\?.*?id=)([A-Za-z0-9_-]{10,64})", url or "")
    return m.group(1) if m else ""

_YT_SEARCH_CACHE = {}  # query_lower -> (ts, items)

def _yt_api_key() -> str:
    for env_name in ("YOUTUBE_DATA_API_KEY", "YOUTUBE_API_KEY"):
        k = (os.getenv(env_name) or "").strip()
        if k: return k
    r = q("SELECT v FROM settings WHERE k='youtube_api_key'", one=True)
    return (r["v"] or "").strip() if r else ""

@app.get("/api/tracks")
def tracks(request: Request, all: int = 0):
    if all and is_admin(request):
        return q("SELECT * FROM tracks ORDER BY ord, id")
    return q("SELECT * FROM tracks WHERE in_playlist IS NULL OR in_playlist=1 ORDER BY ord, id")

@app.post("/api/tracks")
def add_track(title: str = Form(..., min_length=1, max_length=100), artist: str = Form("", max_length=100), chapter_id: int = Form(0),
              link: str = Form("", max_length=300), source_type: str = Form("", max_length=20), external_id: str = Form("", max_length=100),
              thumb_url: str = Form("", max_length=500), playlist_name: str = Form("Nhạc của lớp", max_length=60),
              in_playlist: int = Form(1), audio: UploadFile | None = File(None), cover: UploadFile | None = File(None), _=Depends(admin)):
    if link and not link.startswith("https://"): raise HTTPException(400, "Link phải bắt đầu bằng https://")
    a = c = None
    if audio and audio.filename:
        d = _read(audio, MAX_AUDIO)
        if len(d) > MAX_AUDIO: raise HTTPException(413, "File nhạc tối đa 15 MB.")
        e = audio_ext(d)
        if not e: raise HTTPException(400, "Chỉ nhận MP3, WAV, M4A, AAC, OGG hoặc FLAC.")
        a = save_file(d, e)
    if cover and cover.filename:
        d = _read(cover, MAX_UPLOAD)
        if len(d) > MAX_UPLOAD: raise HTTPException(413, "Ảnh bìa tối đa 6 MB.")
        e = _img_ext(d)
        if not e: raise HTTPException(400, "Ảnh bìa chỉ nhận JPG, PNG hoặc WebP.")
        c = save_file(d, e)
    st, eid, tu = (source_type or "").strip(), (external_id or "").strip(), (thumb_url or "").strip()
    if not st:
        yt, dr = _yt_id(link), _drive_id(link)
        if yt:
            st, eid = "youtube", yt
            if not tu: tu = f"https://i.ytimg.com/vi/{yt}/hqdefault.jpg"
        elif dr: st, eid = "drive", dr
        elif a: st = "upload"
        elif link: st = "external"
        else: st = "upload"
    q("INSERT INTO tracks(title,artist,chapter_id,audio,cover,link,source_type,external_id,thumb_url,in_playlist,playlist_name) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      (title, artist, chapter_id or None, a, c, link, st, eid, tu, 1 if in_playlist else 0, playlist_name.strip() or "Nhạc của lớp"))
    return {"ok": True}

@app.delete("/api/tracks/{i}")
def del_track(i: int, _=Depends(admin)):
    t = q("SELECT audio,cover FROM tracks WHERE id=?", (i,), one=True)
    q("DELETE FROM tracks WHERE id=?", (i,))
    if t: drop_later(t["audio"], t["cover"])
    return {"ok": True}

@app.patch("/api/tracks/{i}")
def edit_track(i: int, b: dict, _=Depends(admin)):
    if b.get("link") and not str(b["link"]).startswith("https://"): raise HTTPException(400, "Link phải bắt đầu bằng https://")
    _patch("tracks", i, b, {"title": 100, "artist": 100, "link": 300, "playlist_name": 60})
    if b.get("ord") not in (None, ""): q("UPDATE tracks SET ord=? WHERE id=?", (max(0, int(b["ord"])), i))
    if "in_playlist" in b: q("UPDATE tracks SET in_playlist=? WHERE id=?", (1 if b["in_playlist"] else 0, i))
    return {"ok": True}

@app.post("/api/admin/tracks/reorder")
def reorder_tracks(b: ReorderIdsIn, _=Depends(admin)):
    qmany("UPDATE tracks SET ord=? WHERE id=?", [(n, int(i)) for n, i in enumerate(b.ids, 1)])
    return {"ok": True, "count": len(b.ids)}

@app.post("/api/admin/youtube-api-key")
def set_yt_api_key(b: dict, _=Depends(admin)):
    k = str(b.get("api_key") or "").strip()[:120]
    q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", ("youtube_api_key", k))
    return {"ok": True, "has_youtube_key": bool(k)}

# --------------------------------------------------------------------------
# PHÒNG BÍ MẬT / MÃ LỚP
# --------------------------------------------------------------------------
class Unlock(BaseModel): code: str = Field("", max_length=100)

@app.post("/api/unlock")
def unlock(b: Unlock, request: Request, res: Response):
    limit("unlock:" + _ip(request), 6, 300)
    row = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    if not (row and row["v"] and check_pw(b.code.strip(), row["v"])): raise HTTPException(401, "Mã lớp chưa đúng.")
    t = secrets.token_urlsafe(32)
    q("INSERT INTO sessions VALUES(?,?)", (hashlib.sha256(("m:" + t).encode()).hexdigest(), time.time() + 30 * 86400))
    res.set_cookie("mem", t, **_ck(30)); return {"ok": True, "token": t}

@app.post("/api/lock")
def lock_room(request: Request, res: Response):
    t = request.headers.get("x-member-token") or request.cookies.get("mem")
    if t: _forget_tok(t, "m:")
    res.delete_cookie("mem"); return {"ok": True}

@app.post("/api/member-code")
def set_code(b: Unlock, _=Depends(admin)):
    c = b.code.strip()
    if c and len(c) < 4: raise HTTPException(400, "Mã lớp cần ít nhất 4 ký tự.")
    q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", ("member_code", hash_pw(c) if c else "")); return {"ok": True}

@app.get("/api/secret")
def secret_room(request: Request):
    if not is_member(request): raise HTTPException(401, "Cần nhập mã lớp.")
    mems = q("SELECT * FROM memories WHERE secret=1 ORDER BY id DESC")
    by_mem = {}
    for p in q("SELECT memory_id, slot_id, ord, focal_x, focal_y, zoom FROM photo_placements ORDER BY ord ASC, id DESC"):
        by_mem.setdefault(p["memory_id"], []).append({k: p[k] for k in ("slot_id", "ord", "focal_x", "focal_y", "zoom")})
    for m in mems:
        m["placements"] = by_mem.get(m["id"], [])
    return {"memories": mems, "stories": q("SELECT * FROM stories WHERE secret=1 ORDER BY id DESC")}

# --------------------------------------------------------------------------
# QUẢN TRỊ: mật khẩu, thống kê, tệp, sao lưu
# --------------------------------------------------------------------------
class PwChange(BaseModel): old: str = Field("", max_length=100); new: str = Field("", max_length=100)

@app.post("/api/admin/password")
def change_pw(b: PwChange, request: Request, _=Depends(admin)):
    limit("pw:" + _ip(request), 6, 300)
    u = q("SELECT id,pw FROM users WHERE username='admin'", one=True)
    if not (u and check_pw(b.old, u["pw"])): raise HTTPException(401, "Mật khẩu hiện tại chưa đúng.")
    if len(b.new) < 8: raise HTTPException(400, "Mật khẩu mới cần ít nhất 8 ký tự.")
    q("UPDATE users SET pw=? WHERE id=?", (hash_pw(b.new), u["id"])); return {"ok": True}

@app.get("/api/admin/stats")
def admin_stats(_=Depends(admin)):
    code = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    s = q("""SELECT (SELECT COUNT(*) FROM memories) AS memories, (SELECT COUNT(*) FROM memories WHERE secret=1) AS secret,
             (SELECT COUNT(*) FROM memories WHERE thumb IS NULL OR thumb='') AS no_thumb, (SELECT COUNT(*) FROM memories WHERE video IS NOT NULL AND video<>'') AS videos,
             (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM chapters) AS chapters, (SELECT COUNT(*) FROM stories) AS stories,
             (SELECT COUNT(*) FROM tracks) AS tracks, (SELECT COUNT(*) FROM capsules) AS capsules,
             (SELECT COUNT(*) FROM guestbook WHERE approved=1) AS guest, (SELECT COUNT(*) FROM guestbook WHERE approved=0) AS guest_pending,
             (SELECT COUNT(*) FROM submissions WHERE status='pending') AS subs, (SELECT COUNT(*) FROM files) AS files,
             (SELECT COALESCE(SUM(COALESCE(NULLIF(size,0), length(data), 0)),0) FROM files) AS bytes,
             (SELECT COUNT(*) FROM files WHERE COALESCE(storage,'db')<>'b2' OR data IS NOT NULL) AS neon_files""", one=True) or {}
    s["bytes"] = int(s.get("bytes") or 0)
    s.update({"has_code": bool(code and code["v"]), "google_client_id": _google_client_id(), "has_youtube_key": bool(_yt_api_key()),
              "db": "postgres" if PG else "sqlite", "file_store": "b2" if b2.enabled() else "db"})
    return s

def _refs():
    r = {}
    for t, cols in (("memories", ("file", "video", "thumb")), ("members", ("photo",)), ("tracks", ("audio", "cover")), ("submissions", ("file", "thumb", "video", "audio")), ("stories", ("image",))):
        for row in q(f"SELECT {','.join(cols)} FROM {t}"):
            for c in cols:
                if row.get(c): r.setdefault(row[c], []).append(t)
    return r

@app.get("/api/admin/files")
def admin_files(_=Depends(admin)):   # quản trị tệp: mọi ảnh/video/nhạc đang lưu, dung lượng, nơi dùng, tệp mồ côi
    refs = _refs(); rows = q("SELECT name,ctype,secret,storage, COALESCE(NULLIF(size,0), length(data), 0) AS size FROM files ORDER BY size DESC")
    for r in rows: r["size"] = int(r["size"] or 0); r["used"] = refs.get(r["name"], []); r["orphan"] = not r["used"]
    return {"files": rows, "total": sum(r["size"] for r in rows), "neon_files": _cnt("SELECT COUNT(*) AS n FROM files WHERE COALESCE(storage,'db')<>'b2' OR data IS NOT NULL"), "b2": b2.enabled()}

@app.post("/api/admin/files/clean")
def clean_files(_=Depends(admin)):
    refs = _refs(); orphans = [r["name"] for r in q("SELECT name FROM files") if r["name"] not in refs]
    drop_later(*orphans)
    return {"ok": True, "deleted": len(orphans)}

@app.delete("/api/admin/files/{name}")
def delete_file(name: str, _=Depends(admin)):
    if not re.fullmatch(r"[0-9a-f]{32}\.[a-z0-9]{2,5}", name): raise HTTPException(400, "Tên tệp không hợp lệ.")
    if name in _refs(): raise HTTPException(400, "Tệp đang được dùng, hãy xóa nội dung dùng nó trước.")
    drop_file(name); return {"ok": True}

@app.post("/api/admin/files/to-b2")
def migrate_files_to_b2(n: int = Query(20, alias="limit"), _=Depends(admin)):
    """Chuyển blob còn trong Neon sang B2; trình duyệt sau đó tải thẳng từ Backblaze."""
    if not b2.enabled():
        raise HTTPException(400, "Chưa đặt B2_KEY_ID / B2_APPLICATION_KEY trên máy chủ.")
    n = max(1, min(int(n or 20), 40))
    pending = q("SELECT name,ctype,secret FROM files WHERE COALESCE(storage,'db')<>'b2' OR data IS NOT NULL LIMIT ?", (n,))
    moved, errors = [], []
    for row in pending:
        blob_row = q("SELECT data FROM files WHERE name=?", (row["name"],), one=True)
        blob = bytes(blob_row["data"]) if blob_row and blob_row.get("data") is not None else b""
        if not blob:
            q("UPDATE files SET storage='b2', data=NULL WHERE name=?", (row["name"],)); continue
        try:
            b2.upload(row["name"], blob, row.get("ctype") or "application/octet-stream", row.get("secret") or 0)
            q("UPDATE files SET data=NULL, size=?, storage='b2' WHERE name=?", (len(blob), row["name"]))
            moved.append(row["name"])
        except Exception as e:
            errors.append({"name": row["name"], "error": str(e)[:200]})
    return {"ok": True, "moved": len(moved), "left": _cnt("SELECT COUNT(*) AS n FROM files WHERE COALESCE(storage,'db')<>'b2' OR data IS NOT NULL"), "errors": errors}

BACKUP_TABLES = ("members", "memories", "guestbook", "capsules", "settings", "stories", "story_comments", "chapters", "tracks", "photo_placements", "yearbook_pages", "wiki_proposals", "wiki_audit_log")

@app.get("/api/export")
def export_backup(_=Depends(admin)):   # bản sao lưu đầy đủ: dữ liệu + mọi ảnh/video/nhạc (file .zip, chỉ quản trị tải được)
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".zip"); tmp.close()
    with zipfile.ZipFile(tmp.name, "w", zipfile.ZIP_DEFLATED) as z:
        data = {t: q(f"SELECT * FROM {t}") for t in BACKUP_TABLES}
        data["files"] = q("SELECT name,ctype,secret,storage FROM files")
        z.writestr("data.json", json.dumps(data, ensure_ascii=False, indent=1, default=str))
        for f in data["files"]:
            got = read_file_bytes(f["name"])
            if got: z.writestr("files/" + f["name"], got[1])
    return FileResponse(tmp.name, filename=f"class-backup-{date.today().isoformat()}.zip", media_type="application/zip", background=BackgroundTask(os.unlink, tmp.name))

# --------------------------------------------------------------------------
# TRANG (Open Graph khi SERVE_WEB=1)
# --------------------------------------------------------------------------
PAGES_OK = ("film-roll", "chapters", "chapter", "the-cast", "stories", "yearbook", "letters", "playlists", "guestbook", "about", "secret")

def _page(request: Request, rel: str):   # chèn thẻ Open Graph (tiêu đề, ảnh) để link chia sẻ lên Facebook/Zalo có ảnh xem trước
    f = FRONT / rel / "index.html"
    if not f.is_file(): raise HTTPException(404, "Không tìm thấy trang.")
    s = f.read_text(encoding="utf-8")
    st = dict(DEFAULTS); st.update({r["k"]: r["v"] for r in q("SELECT k,v FROM settings") if r["k"] in KEYS})
    base = str(request.base_url).rstrip("/")
    if SECURE: base = base.replace("http://", "https://", 1)
    title, desc, img = f'{st["class_name"]} · Analog Summer', st["tagline"] or "We were here. We were young. And we will always have these memories.", None
    slug = request.query_params.get("s") if rel == "chapter" else None
    c = q("SELECT id,title,subtitle FROM chapters WHERE slug=?", (slug,), one=True) if slug else None
    if c:
        title, desc = f'{c["title"]} · {st["class_name"]}', c.get("subtitle") or desc
        m = q("SELECT file FROM memories WHERE chapter_id=? AND (secret=0 OR secret IS NULL) ORDER BY year, id LIMIT 1", (c["id"],), one=True)
        img = m and m["file"]
    if not img:
        m = q("SELECT file FROM memories WHERE (secret=0 OR secret IS NULL) ORDER BY featured DESC, CASE WHEN ord>0 THEN 0 ELSE 1 END, ord, year DESC, id DESC LIMIT 1", one=True)
        img = m and m["file"]
    e = _html.escape; url = base + request.url.path + ("?" + request.url.query if request.url.query else "")
    tags = (f'<meta property="og:type" content="website"><meta property="og:site_name" content="{e(st["class_name"])}"><meta property="og:title" content="{e(title)}">'
            f'<meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{e(url)}">'
            + (f'<meta property="og:image" content="{e(base)}/uploads/{e(img)}"><meta name="twitter:card" content="summary_large_image">' if img else ""))
    s = re.sub(r'<meta property="og:[^>]*>', "", s)
    s = re.sub(r"<title>.*?</title>", lambda _: f"<title>{e(title)}</title>", s, count=1, flags=re.S)
    return HTMLResponse(s.replace("</head>", tags + "</head>", 1))

def _mk(rel):
    def page(request: Request): return _page(request, rel)
    return page

# Hai chế độ chạy, chọn bằng biến môi trường SERVE_WEB:
#   (mặc định) chỉ là API: dữ liệu, ảnh, quản trị. Trang web nằm ở nơi khác (Firebase) nên trang "/" của backend KHÔNG phải trang chủ.
#   SERVE_WEB=1: "tất cả trong một", backend phục vụ luôn thư mục frontend (dùng khi chạy thử trên máy hoặc chỉ có một máy chủ).
if SERVE_WEB:
    app.get("/", include_in_schema=False)(_mk(""))
    for _p in PAGES_OK: app.get(f"/{_p}/", include_in_schema=False)(_mk(_p))
else:
    @app.get("/", include_in_schema=False)
    def api_home():
        link = f'<p><a href="{_html.escape(WEB_URL)}">Mở trang web của lớp</a></p>' if WEB_URL else "<p>Chưa đặt biến WEB_URL, nên chưa có link tới trang web.</p>"
        return HTMLResponse('<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Máy chủ API · Kỷ yếu điện tử</title></head><body>'
                            "<h1>Máy chủ API của Kỷ yếu điện tử</h1><p>Đây là máy chủ dữ liệu (ảnh, nội dung, quản trị), không phải trang web của lớp. Máy chủ đang chạy bình thường.</p>"
                            + link + "<p>Muốn xem cả giao diện web ngay trên máy chủ này (khi chạy thử), hãy chạy với SERVE_WEB=1.</p></body></html>")

# --------------------------------------------------------------------------
# GOOGLE AUTH
# --------------------------------------------------------------------------
class GoogleCred(BaseModel):
    credential: str = Field(..., min_length=20, max_length=4096)

class GoogleCid(BaseModel):
    client_id: str = Field("", max_length=200)

def _verify_google_id_token(id_token: str, expected_aud: str):
    url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(id_token, safe="")
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            info = json.loads(resp.read().decode("utf-8"))
    except Exception:
        raise HTTPException(401, "Không xác thực được phiên đăng nhập Google. Vui lòng thử lại.")
    if not expected_aud or info.get("aud") != expected_aud:
        raise HTTPException(401, "Mã xác thực Google không khớp ứng dụng.")
    if str(info.get("email_verified", "")).lower() != "true":
        raise HTTPException(401, "Tài khoản Google chưa xác minh email.")
    try:
        if int(info.get("exp") or 0) <= time.time():
            raise HTTPException(401, "Phiên đăng nhập Google đã hết hạn.")
    except ValueError:
        raise HTTPException(401, "Mã xác thực Google không hợp lệ.")
    email = (info.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(401, "Không đọc được email từ tài khoản Google.")
    return {"sub": str(info.get("sub") or ""), "email": email,
            "name": (info.get("name") or email.split("@")[0]).strip()[:60], "picture": (info.get("picture") or "").strip()[:300]}

@app.get("/api/auth/google/me")
def google_me(request: Request):
    u = _google_user(request)
    return {"client_id": _google_client_id(), "signed_in": bool(u), "user": u}

@app.post("/api/auth/google")
def google_login(b: GoogleCred, request: Request, res: Response):
    limit("gauth:" + _ip(request), 20, 300)
    cid = _google_client_id()
    if not cid:
        raise HTTPException(503, "Quản trị viên chưa cấu hình Google Client ID.")
    u = _verify_google_id_token(b.credential, cid)
    t = secrets.token_urlsafe(32)
    h = hashlib.sha256(("g:" + t).encode()).hexdigest()
    q("DELETE FROM google_sessions WHERE expires<=?", (time.time(),))
    q("INSERT INTO google_sessions(token,sub,email,name,picture,expires) VALUES(?,?,?,?,?,?)", (h, u["sub"], u["email"], u["name"], u["picture"], time.time() + 30 * 86400))
    res.set_cookie("gsid", t, **_ck(30))
    return {"ok": True, "token": t, "user": u}

@app.post("/api/auth/google/logout")
def google_logout(request: Request, res: Response):
    t = _google_token(request)
    if t: q("DELETE FROM google_sessions WHERE token=?", (hashlib.sha256(("g:" + t).encode()).hexdigest(),))
    res.delete_cookie("gsid")
    return {"ok": True}

@app.post("/api/admin/google-client-id")
def set_google_client_id(b: GoogleCid, _=Depends(admin)):
    cid = b.client_id.strip()
    q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", ("google_client_id", cid))
    return {"ok": True, "client_id": cid}

# --------------------------------------------------------------------------
# ĐÓNG GÓP / GỬI ẢNH
# --------------------------------------------------------------------------
def _clean_proposed_placements(raw: str):
    if not raw or not raw.strip():
        return []
    try:
        items = json.loads(raw)
    except Exception:
        raise HTTPException(400, "Đề xuất vị trí ảnh không hợp lệ.")
    if not isinstance(items, list):
        raise HTTPException(400, "Đề xuất vị trí ảnh không hợp lệ.")
    smap = _slots_map(); out, seen = [], set()
    for idx, p in enumerate(items[:10]):
        if not isinstance(p, dict): continue
        sid = str(p.get("slot_id") or ""); slot = smap.get(sid)
        if not slot or not slot.get("allow_public", True) or sid in seen: continue
        seen.add(sid)
        out.append({"slot_id": sid, "ord": max(0, min(99, int(p.get("ord") or idx))),
                    "focal_x": max(0.0, min(100.0, float(p.get("focal_x") if p.get("focal_x") is not None else 50.0))),
                    "focal_y": max(0.0, min(100.0, float(p.get("focal_y") if p.get("focal_y") is not None else 50.0))),
                    "zoom": max(1.0, min(3.0, float(p.get("zoom") if p.get("zoom") is not None else 1.0)))})
    return out

@app.post("/api/submit")
def submit(request: Request, name: str = Form(..., min_length=1, max_length=40), kind: str = Form("photo", pattern="^(photo|story)$"),
           title: str = Form("", max_length=80), caption: str = Form("", max_length=200), text: str = Form("", max_length=400), year: int = Form(0),
           proposed_placements: str = Form("", max_length=4000),
           file: UploadFile | None = File(None), thumb: UploadFile | None = File(None)):
    if not is_member(request): raise HTTPException(401, "Cần nhập mã lớp để đóng góp.")
    limit("sub:" + _ip(request), 12, 3600)
    f = th = None
    prop = _clean_proposed_placements(proposed_placements) if kind == "photo" else []
    if kind == "photo":
        if not (file and file.filename): raise HTTPException(400, "Hãy chọn một ảnh.")
        d = _read(file, MAX_UPLOAD)
        if len(d) > MAX_UPLOAD: raise HTTPException(413, "Ảnh tối đa 6 MB.")
        e = _img_ext(d)
        if not e: raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
        if thumb and thumb.filename:
            t = _read(thumb, MB); te = _img_ext(t)
            if te and len(t) <= MB: th = save_file(t, te, 1)
        f = save_file(d, e, 1)
    elif not text.strip(): raise HTTPException(400, "Hãy viết nội dung câu chuyện.")
    q("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,created,status,proposed_placements) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)",
      (kind, name.strip(), title.strip(), caption.strip(), year or None, text.strip(), f, th, time.time(), json.dumps(prop, ensure_ascii=False)))
    return {"ok": True}

@app.post("/api/open-upload")
def open_upload(request: Request, caption: str = Form("", max_length=300),
                file: UploadFile | None = File(None), thumb: UploadFile | None = File(None)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi ảnh.")
    limit("openup:" + u["email"], 30, 3600)
    if not (file and file.filename):
        raise HTTPException(400, "Hãy chọn một ảnh.")
    d = _read(file, MAX_UPLOAD)
    if len(d) > MAX_UPLOAD:
        raise HTTPException(413, "Ảnh tối đa 6 MB.")
    e = _img_ext(d)
    if not e:
        raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    th = None
    if thumb and thumb.filename:
        tb = _read(thumb, MB); te = _img_ext(tb)
        if te and len(tb) <= MB: th = save_file(tb, te, 1)
    f = save_file(d, e, 1)
    now = time.time()
    sid = insert("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,created,status,proposed_placements,uploader_email) VALUES('photo',?,'',?,NULL,'',?,?,?,'pending','[]',?)",
                 (u["name"], caption.strip(), f, th, now, u["email"]))
    return {"ok": True, "id": sid, "file": f, "thumb": th, "caption": caption.strip(), "created": now}

# Bộ đệm phiên upload phân mảnh (resumable) lưu metadata ra đĩa để chạy ổn định trên multi-worker
_CHUNK_DIR = Path(tempfile.gettempdir()) / "b1k40_chunks"
_CHUNK_DIR.mkdir(parents=True, exist_ok=True)

class ChunkInit(BaseModel):
    kind: str = Field("photo", pattern="^(photo|video)$")
    filename: str = Field("", max_length=160)
    total_size: int = Field(..., ge=1, le=MAX_VIDEO_OPEN)
    media_hash: str = Field("", max_length=128)

class FirebaseMediaReg(BaseModel):
    kind: str = Field("photo", pattern="^(photo|video)$")
    storage_url: str = Field(..., min_length=10, max_length=1000)
    thumb_url: str = Field("", max_length=1000)
    caption: str = Field("", max_length=300)
    duration: float = Field(0.0, ge=0.0, le=7200.0)
    media_hash: str = Field("", max_length=128)

def _chunk_meta_path(uid: str) -> Path:
    return _CHUNK_DIR / (re.sub(r"[^a-f0-9]", "", uid or "") + ".json")

def _read_chunk_meta(uid: str):
    mp = _chunk_meta_path(uid)
    if not mp.is_file(): return None
    try: return json.loads(mp.read_text(encoding="utf-8"))
    except Exception: return None

def _write_chunk_meta(uid: str, meta: dict):
    _chunk_meta_path(uid).write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

def _gc_chunks():
    now = time.time()
    for mp in _CHUNK_DIR.glob("*.json"):
        try:
            meta = json.loads(mp.read_text(encoding="utf-8"))
            if now - float(meta.get("created") or 0) > 3600:
                Path(meta.get("path") or "").unlink(missing_ok=True)
                mp.unlink(missing_ok=True)
        except Exception:
            pass

@app.post("/api/open-upload/init")
def open_upload_init(b: ChunkInit, request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi tệp.")
    limit("openup_init:" + u["email"], 40, 3600)
    _gc_chunks()
    if b.kind == "photo" and b.total_size > MAX_UPLOAD:
        raise HTTPException(413, "Ảnh tối đa 6 MB.")
    if b.kind == "video" and b.total_size > MAX_VIDEO_OPEN:
        raise HTTPException(413, f"Video gửi trực tiếp tối đa {MAX_VIDEO_OPEN // MB} MB (hãy bật nén video hoặc dùng Firebase Storage).")
    if b.media_hash:
        dup = q("SELECT id FROM submissions WHERE uploader_email=? AND media_hash=? AND status='pending'", (u["email"], b.media_hash), one=True)
        if dup:
            return {"duplicate": True, "id": dup["id"], "detail": "Tệp này đã được bạn gửi trước đó."}
    uid = uuid.uuid4().hex
    p = _CHUNK_DIR / (uid + ".part")
    p.write_bytes(b"")
    _write_chunk_meta(uid, {"email": u["email"], "kind": b.kind, "filename": b.filename, "total_size": b.total_size,
                            "media_hash": b.media_hash, "path": str(p), "created": time.time()})
    return {"ok": True, "upload_id": uid, "chunk_size": 2 * MB}

@app.post("/api/open-upload/chunk")
def open_upload_chunk(request: Request, upload_id: str = Form(..., max_length=64), offset: int = Form(0, ge=0),
                      chunk: UploadFile = File(...)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google.")
    meta = _read_chunk_meta(upload_id)
    if not meta or meta["email"] != u["email"] or not Path(meta["path"]).is_file():
        raise HTTPException(404, "Phiên tải lên không tồn tại hoặc đã hết hạn.")
    data = chunk.file.read(3 * MB)
    if offset + len(data) > meta["total_size"] + 1024:
        raise HTTPException(413, "Dữ liệu vượt quá kích thước đã khai báo.")
    with open(meta["path"], "r+b") as fh:
        fh.seek(offset)
        fh.write(data)
    meta["created"] = time.time()
    _write_chunk_meta(upload_id, meta)
    return {"ok": True, "received": offset + len(data)}

@app.post("/api/open-upload/complete")
def open_upload_complete(request: Request, upload_id: str = Form(..., max_length=64),
                         caption: str = Form("", max_length=300), duration: float = Form(0.0),
                         thumb: UploadFile | None = File(None)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google.")
    meta = _read_chunk_meta(upload_id)
    if not meta or meta["email"] != u["email"] or not Path(meta["path"]).is_file():
        raise HTTPException(404, "Phiên tải lên không tồn tại hoặc đã hết hạn.")
    p = Path(meta["path"])
    try:
        raw = p.read_bytes()
    finally:
        p.unlink(missing_ok=True)
        _chunk_meta_path(upload_id).unlink(missing_ok=True)
    kind = meta["kind"]
    th = None
    if thumb and thumb.filename:
        tb = _read(thumb, MB); te = _img_ext(tb)
        if te and len(tb) <= MB:
            th = save_file(tb, te, 1)
    f = v = ""
    if kind == "video":
        if len(raw) > MAX_VIDEO_OPEN:
            raise HTTPException(413, f"Video tối đa {MAX_VIDEO_OPEN // MB} MB.")
        ve = _video_ext(raw, meta["filename"])
        if not ve:
            raise HTTPException(400, "Chỉ nhận video MP4, MOV hoặc WebM.")
        v = save_file(raw, ve, 1)
        f = th or ""
    else:
        if len(raw) > MAX_UPLOAD:
            raise HTTPException(413, "Ảnh tối đa 6 MB.")
        ie = _img_ext(raw)
        if not ie:
            raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
        f = save_file(raw, ie, 1)
    del raw
    now = time.time()
    dur = max(0.0, min(7200.0, float(duration or 0.0)))
    sid = insert("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,video,duration,created,status,proposed_placements,uploader_email,media_hash) VALUES(?,?,'',?,NULL,'',?,?,?,?,?,'pending','[]',?,?)",
                 (kind, u["name"], caption.strip(), f, th, v, dur, now, u["email"], meta["media_hash"]))
    if kind == "video":
        video_fix.queue(v)
    return {"ok": True, "id": sid, "kind": kind, "file": f, "thumb": th, "video": v, "duration": dur, "caption": caption.strip(), "created": now}

@app.post("/api/open-upload/register")
def open_upload_register(b: FirebaseMediaReg, request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để lưu tệp.")
    limit("openup_reg:" + u["email"], 40, 3600)
    if not b.storage_url.startswith("https://"):
        raise HTTPException(400, "Đường dẫn lưu trữ không hợp lệ.")
    if b.media_hash:
        dup = q("SELECT id FROM submissions WHERE uploader_email=? AND media_hash=? AND status='pending'", (u["email"], b.media_hash), one=True)
        if dup:
            return {"duplicate": True, "id": dup["id"]}
    now = time.time()
    sid = insert("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,video,duration,storage_url,thumb_url,created,status,proposed_placements,uploader_email,media_hash) VALUES(?,?,'',?,NULL,'','','','',?,?,?,?,'pending','[]',?,?)",
                 (b.kind, u["name"], b.caption.strip(), b.duration, b.storage_url, b.thumb_url, now, u["email"], b.media_hash))
    return {"ok": True, "id": sid, "kind": b.kind, "storage_url": b.storage_url, "thumb_url": b.thumb_url, "duration": b.duration, "caption": b.caption.strip(), "created": now}

# --------------------------------------------------------------------------
# YOUTUBE / DRIVE
# --------------------------------------------------------------------------
class LinkSubmitIn(BaseModel):
    kind: str = Field("music", pattern="^(photo|video|music)$")
    source_type: str = Field("youtube", pattern="^(youtube|drive|external)$")
    source_url: str = Field(..., min_length=8, max_length=500)
    external_id: str = Field("", max_length=100)
    title: str = Field("", max_length=120)
    artist: str = Field("", max_length=100)
    caption: str = Field("", max_length=300)
    thumb_url: str = Field("", max_length=500)
    duration: float = Field(0.0, ge=0.0, le=7200.0)

@app.get("/api/youtube/search")
def youtube_search(request: Request, q_str: str = ""):
    q_clean = (q_str or request.query_params.get("q") or "").strip()
    if not q_clean or len(q_clean) > 120:
        return {"configured": bool(_yt_api_key()), "items": []}
    key = _yt_api_key()
    if not key:
        return {"configured": False, "items": [], "message": "Quản trị viên chưa cấu hình YOUTUBE_DATA_API_KEY — bạn có thể dán trực tiếp link YouTube bên dưới."}
    ck = q_clean.lower()
    cached = _YT_SEARCH_CACHE.get(ck)
    if cached and (time.time() - cached[0]) < 600:
        return {"configured": True, "cached": True, "items": cached[1]}
    limit("ytsearch:" + _ip(request), 20, 300)
    params = urllib.parse.urlencode({"part": "snippet", "type": "video", "videoEmbeddable": "true", "maxResults": "8", "q": q_clean, "key": key})
    try:
        req = urllib.request.Request("https://www.googleapis.com/youtube/v3/search?" + params, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        raise HTTPException(502, "Không tìm kiếm được trên YouTube lúc này. Bạn có thể dán trực tiếp link YouTube.")
    items = []
    for it in data.get("items") or []:
        vid = ((it.get("id") or {}).get("videoId") or "").strip()
        sn = it.get("snippet") or {}
        if not vid: continue
        thumbs = sn.get("thumbnails") or {}
        th = (thumbs.get("medium") or thumbs.get("high") or thumbs.get("default") or {}).get("url") or f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
        items.append({"video_id": vid, "url": f"https://www.youtube.com/watch?v={vid}", "title": _html.unescape(sn.get("title") or "")[:120],
                      "channel": _html.unescape(sn.get("channelTitle") or "")[:100], "thumbnail": th})
    if len(_YT_SEARCH_CACHE) > 80: _YT_SEARCH_CACHE.clear()
    _YT_SEARCH_CACHE[ck] = (time.time(), items)
    return {"configured": True, "items": items}

@app.post("/api/youtube/resolve")
def youtube_resolve(b: dict, request: Request):
    limit("ytres:" + _ip(request), 30, 300)
    vid = _yt_id(str(b.get("url") or "").strip())
    if not vid:
        raise HTTPException(400, "Link YouTube không hợp lệ.")
    canonical = f"https://www.youtube.com/watch?v={vid}"
    title, channel = "", ""
    thumb = f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
    try:
        oe = "https://www.youtube.com/oembed?url=" + urllib.parse.quote(canonical, safe="") + "&format=json"
        req = urllib.request.Request(oe, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=6) as resp:
            info = json.loads(resp.read().decode("utf-8"))
            title = str(info.get("title") or "")[:120]
            channel = str(info.get("author_name") or "")[:100]
            if info.get("thumbnail_url"): thumb = str(info["thumbnail_url"])[:500]
    except Exception:
        pass
    return {"ok": True, "video_id": vid, "url": canonical, "title": title, "channel": channel, "thumbnail": thumb}

@app.post("/api/drive/resolve")
def drive_resolve(b: dict):
    fid = _drive_id(str(b.get("url") or "").strip())
    if not fid:
        raise HTTPException(400, "Link Google Drive không hợp lệ (cần dạng drive.google.com/file/d/...).")
    return {"ok": True, "file_id": fid, "url": f"https://drive.google.com/file/d/{fid}/view", "preview_url": f"https://drive.google.com/file/d/{fid}/preview",
            "thumbnail": f"https://drive.google.com/thumbnail?id={fid}&sz=w800",
            "note": "Hãy đảm bảo tệp trên Drive đã bật quyền: Bất kỳ ai có đường liên kết đều có thể xem."}

@app.post("/api/drive/check")
def check_drive_access(b: dict, request: Request):
    limit("drvchk:" + _ip(request), 30, 300)
    url = str(b.get("url") or "").strip()
    fid = _drive_id(url)
    if not url or not _DRIVE_URL_RE.fullmatch(url):
        raise HTTPException(400, "Link Google Drive không hợp lệ.")
    accessible, msg = False, "Không thể kiểm tra quyền truy cập — hãy chắc chắn tệp đã bật chế độ 'Bất kỳ ai có đường liên kết đều có thể xem'."
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            final_url = resp.geturl() or ""
            if "accounts.google.com" in final_url or resp.status in (401, 403):
                msg = "Tệp Google Drive đang đặt riêng tư hoặc yêu cầu đăng nhập. Vui lòng bật quyền 'Bất kỳ ai có đường liên kết đều có thể xem'."
            elif resp.status < 400:
                accessible, msg = True, "Link Google Drive có thể truy cập công khai."
    except urllib.error.HTTPError as e:
        if e.code in (401, 403, 404):
            msg = f"Không truy cập được tệp Google Drive (HTTP {e.code}). Kiểm tra lại quyền chia sẻ hoặc đường link."
        else:
            msg = f"Google Drive phản hồi HTTP {e.code} — người xem vẫn có thể bấm mở trực tiếp trên Drive."
    except Exception:
        msg = "Chưa xác minh được quyền truy cập từ máy chủ — vẫn lưu link gốc và hiển thị nút mở trên Google Drive."
    return {"ok": True, "url": url, "file_id": fid or "", "accessible": accessible, "message": msg}

@app.post("/api/open-upload/submit-link")
def open_upload_submit_link(b: LinkSubmitIn, request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi nội dung.")
    limit("openup_link:" + u["email"], 30, 3600)
    url = b.source_url.strip()
    if not url.startswith("https://"):
        raise HTTPException(400, "Liên kết phải bắt đầu bằng https://")
    eid, tu = b.external_id.strip(), b.thumb_url.strip()
    if b.source_type == "youtube":
        eid = _yt_id(url) or eid
        if not eid: raise HTTPException(400, "Link YouTube không hợp lệ.")
        url = f"https://www.youtube.com/watch?v={eid}"
        if not tu: tu = f"https://i.ytimg.com/vi/{eid}/hqdefault.jpg"
    elif b.source_type == "drive":
        eid = _drive_id(url) or eid
        if not eid: raise HTTPException(400, "Link Google Drive không hợp lệ.")
        url = f"https://drive.google.com/file/d/{eid}/view"
        if not tu: tu = f"https://drive.google.com/thumbnail?id={eid}&sz=w800"
    now = time.time()
    sid = insert("INSERT INTO submissions(kind,name,title,artist,caption,year,text,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,status,proposed_placements,uploader_email) VALUES(?,?,?,?,?,NULL,'','','','','',?,?,?,?,?,?,'pending','[]',?)",
                 (b.kind, u["name"], b.title.strip(), b.artist.strip(), b.caption.strip(), b.duration, url, tu, b.source_type, eid, now, u["email"]))
    return {"ok": True, "id": sid, "kind": b.kind, "source_type": b.source_type, "created": now}

@app.post("/api/open-upload/submit-audio")
def open_upload_submit_audio(request: Request, title: str = Form(..., min_length=1, max_length=120),
                             artist: str = Form("", max_length=100), caption: str = Form("", max_length=300),
                             duration: float = Form(0.0), audio: UploadFile = File(...)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi file nhạc.")
    limit("openup_audio:" + u["email"], 15, 3600)
    d = _read(audio, MAX_AUDIO)
    if len(d) > MAX_AUDIO:
        raise HTTPException(413, "File nhạc tối đa 15 MB.")
    e = audio_ext(d)
    if not e:
        raise HTTPException(400, "Chỉ nhận file âm thanh MP3, WAV, M4A, AAC, OGG hoặc FLAC.")
    af = save_file(d, e, 1)
    now = time.time()
    sid = insert("INSERT INTO submissions(kind,name,title,artist,caption,year,text,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,status,proposed_placements,uploader_email) VALUES('music',?,?,?,?,NULL,'','','','',?,?,'','','upload','',?,'pending','[]',?)",
                 (u["name"], title.strip(), artist.strip(), caption.strip(), af, max(0.0, float(duration or 0.0)), now, u["email"]))
    return {"ok": True, "id": sid, "kind": "music", "audio": af, "created": now}

@app.get("/api/open-upload/mine")
def open_upload_mine(request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Cần đăng nhập Google.")
    return q("SELECT id,kind,title,artist,caption,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,status,reject_reason FROM submissions WHERE uploader_email=? ORDER BY id DESC LIMIT 50", (u["email"],))

@app.delete("/api/open-upload/mine/{i}")
def open_upload_withdraw(i: int, request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Cần đăng nhập Google.")
    s = q("SELECT id,file,thumb,video,audio,status FROM submissions WHERE id=? AND uploader_email=?", (i, u["email"]), one=True)
    if not s or s["status"] != "pending":
        raise HTTPException(404, "Chỉ có thể rút bài đang chờ duyệt.")
    q("DELETE FROM submissions WHERE id=?", (i,))
    drop_later(*[s.get(k) for k in ("file", "thumb", "video", "audio")])
    return {"ok": True}

@app.post("/api/roll/submit")
def roll_submit_photo(
    request: Request,
    file: UploadFile = File(...),
    name: str = Form("Thành viên B1K40", max_length=60),
    title: str = Form("", max_length=120),
    caption: str = Form("", max_length=300),
    year: int = Form(0),
    chapter_id: int = Form(0),
    category: str = Form("Ảnh lớp", max_length=40),
    drive_links: str = Form("", max_length=1500),
):
    u = _google_user(request)
    if not (u or is_member(request)):
        limit("roll_sub:" + _ip(request), 15, 3600)
    else:
        limit("roll_sub:" + (u["email"] if u else _ip(request)), 40, 3600)
    data = _read(file, MAX_UPLOAD)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Ảnh tối đa 6 MB.")
    ext = _img_ext(data)
    if not ext:
        raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    fname = save_file(data, ext, 1)
    dl = _norm_drive_links(drive_links, caption)
    sender = (u["name"] if u else name.strip()) or "Thành viên B1K40"
    email = u["email"] if u else ""
    now = time.time()
    sid = insert("""INSERT INTO submissions(kind,name,title,caption,year,chapter_id,category,text,file,thumb,drive_links,created,status,proposed_placements,uploader_email)
                    VALUES('photo',?,?,?,?,?,?,'',?,?,?,?,'pending','[]',?)""",
                 (sender, title.strip(), caption.strip(), year or date.today().year, chapter_id or None, category.strip() or "Ảnh lớp", fname, fname, dl, now, email))
    return {"ok": True, "id": sid, "status": "pending", "created": now}

# --------------------------------------------------------------------------
# DUYỆT ĐÓNG GÓP (một logic dùng chung cho duyệt đơn lẻ và duyệt hàng loạt)
# --------------------------------------------------------------------------
@app.get("/api/admin/submissions")
def admin_subs(_=Depends(admin)):
    rows = q("SELECT id,kind,name,title,artist,caption,year,text,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,proposed_placements,uploader_email FROM submissions WHERE status='pending' ORDER BY id")
    for r in rows:
        try: r["proposed_placements"] = json.loads(r.get("proposed_placements") or "[]")
        except Exception: r["proposed_placements"] = []
    return rows

def _apply_placements(mid, pls):
    smap = _slots_map()
    for p in pls:
        sid = p.get("slot_id"); slot = smap.get(sid)
        if not slot: continue
        cap = max(1, int(slot.get("capacity") or 1))
        existing = q("SELECT id FROM photo_placements WHERE slot_id=? ORDER BY ord ASC, id DESC", (sid,))
        for old in existing[cap - 1:] if len(existing) >= cap else []:
            q("DELETE FROM photo_placements WHERE id=?", (old["id"],))
        q("INSERT INTO photo_placements(memory_id,slot_id,ord,focal_x,focal_y,zoom) VALUES(?,?,?,?,?,?)",
          (mid, sid, int(p.get("ord") or 0), float(p.get("focal_x") or 50), float(p.get("focal_y") or 50), float(p.get("zoom") or 1.0)))

def _publish_submission(s, o):
    """Biến một đóng góp thành nội dung công khai. o = các giá trị quản trị viên chỉnh sửa."""
    ed_title = (str(o.get("title") or "").strip() or s.get("title") or "").strip()
    ed_artist = (str(o.get("artist") or "").strip() or s.get("artist") or "").strip()
    ed_cap = (str(o["caption"]).strip() if o.get("caption") is not None else (s.get("caption") or "")).strip()
    dl = _norm_drive_links("\n".join(filter(None, [str(o.get("drive_links") or ""), s.get("drive_links") or "", s.get("storage_url") or ""])),
                           f"{ed_cap} {s.get('text') or ''}")
    kind = s["kind"]
    if kind == "music":
        for k in ("audio", "thumb"):
            if s.get(k): set_file_secret(s[k], 0)
        pl_name = str(o.get("playlist_name") or "Nhạc của lớp").strip()[:60] or "Nhạc của lớp"
        q("INSERT INTO tracks(title,artist,audio,cover,link,source_type,external_id,thumb_url,duration,in_playlist,playlist_name,submitted_by,drive_links) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
          (ed_title or ("Bài hát từ " + s["name"]), ed_artist or s["name"], s.get("audio") or None, s.get("thumb") or None,
           s.get("storage_url") or "", s.get("source_type") or ("upload" if s.get("audio") else "external"),
           s.get("external_id") or "", s.get("thumb_url") or "", float(s.get("duration") or 0.0), 1 if o.get("in_playlist", True) else 0, pl_name, s["name"], dl))
    elif kind in ("photo", "video"):
        for k in ("file", "thumb", "video"):
            if s.get(k): set_file_secret(s[k], 0)
        st_type = s.get("source_type") or "upload"
        file_ref = s.get("file") or s.get("thumb_url") or s.get("storage_url") or ""
        if kind == "photo" and st_type == "drive" and s.get("thumb_url"):
            file_ref = s["thumb_url"]
        elif kind == "photo" and s.get("storage_url") and not s.get("file"):
            file_ref = s["storage_url"]
        thumb_ref = s.get("thumb") or s.get("thumb_url") or None
        vid_ref = (s.get("video") or s.get("storage_url") or None) if kind == "video" else None
        if kind == "video" and not file_ref:
            file_ref = thumb_ref or ""
        ch_id = o["chapter_id"] if "chapter_id" in o else s.get("chapter_id")
        ch_id = int(ch_id) if ch_id not in (None, "", 0, "0") else None
        cat_val = str(o.get("category") or s.get("category") or "Đóng góp").strip()[:40] or "Đóng góp"
        lbl = "Video của " if kind == "video" else "Ảnh của "
        mid = insert("INSERT INTO memories(title,category,year,file,caption,chapter_id,thumb,video,duration,source_type,external_id,drive_links,secret) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0)",
                     (ed_title or lbl + s["name"], cat_val, s["year"] or date.today().year, file_ref,
                      (ed_cap + " · " if ed_cap else "") + "gửi bởi " + s["name"], ch_id, thumb_ref, vid_ref, float(s.get("duration") or 0.0), st_type, s.get("external_id") or "", dl))
        if mid and kind == "photo":
            if "placements" in o:
                pls = _clean_proposed_placements(json.dumps(o.get("placements") or []))
            else:
                try: pls = json.loads(s.get("proposed_placements") or "[]")
                except Exception: pls = []
            _apply_placements(mid, pls)
    else:
        insert("INSERT INTO stories(title,text,author,kind,topic,drive_links,secret,status,created) VALUES(?,?,?,?,?,?,0,'approved',?)",
               (ed_title or "", s["text"], s["name"], "story", s.get("category") or "Chuyện lớp", dl, time.time()))

def _approve_submission(i, o):
    """Duyệt có khóa: bấm đúp/thử lại khi mạng chậm không tạo bản sao."""
    if not claim("UPDATE submissions SET status='approving' WHERE id=? AND status='pending'", (i,)):
        return False
    try:
        s = q("SELECT * FROM submissions WHERE id=?", (i,), one=True)
        _publish_submission(s, o)
        q("UPDATE submissions SET status='approved' WHERE id=?", (i,))
        return True
    except Exception:
        q("UPDATE submissions SET status='pending' WHERE id=?", (i,))
        raise

def _discard_files(s):
    return [s.get(k) for k in ("file", "thumb", "video", "audio")]

@app.post("/api/admin/submissions/{i}/approve")
def approve_sub(i: int, b: dict | None = Body(None), _=Depends(admin)):
    if not _approve_submission(i, b if isinstance(b, dict) else {}):
        raise HTTPException(404, "Không tìm thấy đóng góp đang chờ.")
    return {"ok": True}

@app.post("/api/admin/submissions/{i}/reject")
def reject_sub(i: int, b: dict | None = Body(None), _=Depends(admin)):
    reason = str((b or {}).get("reason") or "").strip()[:200] if isinstance(b, dict) else ""
    s = q("SELECT file,thumb,video,audio FROM submissions WHERE id=?", (i,), one=True)
    q("UPDATE submissions SET status='rejected', reject_reason=?, file='', thumb='', video='', audio='' WHERE id=?", (reason, i))
    if s: drop_later(*_discard_files(s))
    return {"ok": True}

class SubBulkIn(BaseModel):
    action: str = Field(..., pattern="^(approve_selected|reject_selected|delete_selected)$")
    # Giao diện gửi mỗi yêu cầu một mục để việc nặng với B2 không giữ máy chủ quá lâu.
    ids: list[int] = Field(..., min_length=1, max_length=1)
    reason: str = Field("", max_length=200)
    chapter_id: int = 0
    category: str = Field("", max_length=40)
    in_playlist: bool = True

@app.post("/api/admin/submissions/bulk")
def bulk_submissions(b: SubBulkIn, _=Depends(admin)):
    targets = [int(x) for x in b.ids if int(x) > 0]
    if len(targets) != 1:
        raise HTTPException(400, "Mỗi yêu cầu chỉ xử lý một đóng góp.")
    done = 0
    for sid in targets:
        if b.action == "approve_selected":
            o = {"in_playlist": b.in_playlist}
            if b.chapter_id: o["chapter_id"] = b.chapter_id
            if b.category.strip(): o["category"] = b.category.strip()
            if _approve_submission(sid, o): done += 1
            continue
        s = q("SELECT file,thumb,video,audio FROM submissions WHERE id=?", (sid,), one=True)
        if not s: continue
        if b.action == "reject_selected":
            q("UPDATE submissions SET status='rejected', reject_reason=?, file='', thumb='', video='', audio='' WHERE id=?", (b.reason.strip(), sid))
        else:
            q("DELETE FROM submissions WHERE id=?", (sid,))
        drop_later(*_discard_files(s)); done += 1
    return {"ok": True, "count": done}

# --------------------------------------------------------------------------
# CHUYỆN LỚP: diễn đàn + bình luận
# --------------------------------------------------------------------------
@app.get("/api/stories/{i}")
def get_story_detail(i: int, request: Request):
    s = q("SELECT * FROM stories WHERE id=?", (i,), one=True)
    if not s:
        raise HTTPException(404, "Không tìm thấy bài viết.")
    adm = is_admin(request)
    u = _google_user(request)
    is_owner = bool(u and s.get("author_email") and u["email"] == s["author_email"])
    if not adm and not is_owner:
        if s.get("secret") or (s.get("status") not in (None, "", "approved")):
            raise HTTPException(404, "Bài viết chưa được xuất bản.")
        s.pop("author_email", None)
    s["comments"] = q("SELECT id,author,text,created FROM story_comments WHERE story_id=? AND approved=1 ORDER BY id ASC", (i,))
    return s

@app.post("/api/stories/submit")
def submit_story_forum(
    request: Request,
    title: str = Form("", max_length=140),
    text: str = Form(..., min_length=1, max_length=6000),
    author: str = Form("", max_length=60),
    topic: str = Form("Chuyện lớp", max_length=50),
    kind: str = Form("story"),
    drive_links: str = Form("", max_length=1500),
    image: UploadFile | None = File(None),
):
    u = _google_user(request)
    limit("st_sub:" + (u["email"] if u else _ip(request)), 12, 3600)
    k = kind if kind in ("story", "quote", "b1k40") else "story"
    img_name = ""
    if image and image.filename:
        data = _read(image, MAX_UPLOAD)
        if len(data) > MAX_UPLOAD: raise HTTPException(413, "Ảnh minh họa tối đa 6 MB.")
        ext = _img_ext(data)
        if not ext: raise HTTPException(400, "Ảnh minh họa chỉ nhận JPG, PNG hoặc WebP.")
        img_name = save_file(data, ext, 0)
    dl = _norm_drive_links(drive_links, text)
    auth_name = author.strip() or (u["name"] if u else "Thành viên B1K40")
    email = u["email"] if u else ""
    now = time.time()
    sid = insert("""INSERT INTO stories(title,text,author,kind,topic,image,drive_links,secret,status,author_email,created)
                    VALUES(?,?,?,?,?,?,?,0,'pending',?,?)""",
                 (title.strip(), text.strip(), auth_name, k, topic.strip() or ("B1K40" if k == "b1k40" else "Chuyện lớp"), img_name, dl, email, now))
    return {"ok": True, "id": sid, "status": "pending", "created": now}

@app.patch("/api/stories/{i}/mine")
def edit_my_story(i: int, b: dict, request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Cần đăng nhập Google để chỉnh sửa bài viết của bạn.")
    s = q("SELECT * FROM stories WHERE id=? AND author_email=?", (i, u["email"]), one=True)
    if not s:
        raise HTTPException(404, "Không tìm thấy bài viết của bạn.")
    if s.get("status") == "approved":
        raise HTTPException(403, "Bài viết đã xuất bản không thể tự chỉnh sửa trực tiếp.")
    t = str(b.get("title") if b.get("title") is not None else s.get("title") or "").strip()[:140]
    tx = str(b.get("text") if b.get("text") is not None else s.get("text") or "").strip()[:6000]
    tp = str(b.get("topic") if b.get("topic") is not None else s.get("topic") or "Chuyện lớp").strip()[:50]
    dl = _norm_drive_links(str(b.get("drive_links") if b.get("drive_links") is not None else s.get("drive_links") or ""), tx)
    if not tx:
        raise HTTPException(400, "Nội dung bài viết không được để trống.")
    q("UPDATE stories SET title=?, text=?, topic=?, drive_links=?, status='pending', reject_reason='' WHERE id=?", (t, tx, tp, dl, i))
    return {"ok": True, "status": "pending"}

class CommentIn(BaseModel):
    author: str = Field(min_length=1, max_length=60)
    text: str = Field(min_length=1, max_length=1000)

@app.post("/api/stories/{i}/comments")
def add_story_comment(i: int, b: CommentIn, request: Request):
    limit("st_cmt:" + _ip(request), 10, 600)
    if not q("SELECT id FROM stories WHERE id=? AND (status='approved' OR status IS NULL OR status='')", (i,), one=True):
        raise HTTPException(404, "Không tìm thấy bài viết.")
    q("INSERT INTO story_comments(story_id,author,text,approved,created) VALUES(?,?,?,0,?)", (i, b.author.strip(), b.text.strip(), time.time()))
    return {"ok": True, "status": "pending"}

@app.get("/api/admin/stories/pending")
def admin_pending_stories(_=Depends(admin)):
    return q("SELECT * FROM stories WHERE status='pending' ORDER BY id DESC")

@app.post("/api/admin/stories/{i}/approve")
def admin_approve_story(i: int, _=Depends(admin)):
    q("UPDATE stories SET status='approved', reject_reason='' WHERE id=?", (i,))
    return {"ok": True}

@app.post("/api/admin/stories/{i}/reject")
def admin_reject_story(i: int, b: dict, _=Depends(admin)):
    q("UPDATE stories SET status='rejected', reject_reason=? WHERE id=?", (str(b.get("reason") or "").strip()[:200], i))
    return {"ok": True}

@app.get("/api/admin/comments")
def admin_comments(_=Depends(admin)):
    return q("""SELECT c.*, s.title AS story_title, s.text AS story_excerpt
                FROM story_comments c LEFT JOIN stories s ON s.id=c.story_id
                ORDER BY c.approved ASC, c.id DESC""")

@app.post("/api/admin/comments/{i}/approve")
def admin_approve_comment(i: int, _=Depends(admin)):
    q("UPDATE story_comments SET approved=1 WHERE id=?", (i,))
    return {"ok": True}

@app.delete("/api/admin/comments/{i}")
def admin_del_comment(i: int, _=Depends(admin)):
    q("DELETE FROM story_comments WHERE id=?", (i,))
    return {"ok": True}

# --------------------------------------------------------------------------
# KỈ YẾU CỘNG ĐỒNG KÉO THẢ
# --------------------------------------------------------------------------
class YearbookPageIn(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    subtitle: str = Field("", max_length=240)
    chapter_id: int | None = None
    layout: list[dict] = Field(default_factory=list, max_length=40)
    author: str = Field("", max_length=60)
    drive_links: str = Field("", max_length=1500)
    status: str = Field("pending", pattern="^(draft|pending)$")

@app.get("/api/yearbook/pages")
def get_yearbook_pages(request: Request, mine: int = 0):
    adm = is_admin(request)
    u = _google_user(request)
    if adm:
        rows = q("SELECT * FROM yearbook_pages ORDER BY id DESC")
    elif mine and u:
        rows = q("SELECT * FROM yearbook_pages WHERE author_email=? ORDER BY id DESC", (u["email"],))
    else:
        rows = q("SELECT * FROM yearbook_pages WHERE status='approved' ORDER BY id ASC")
    for r in rows:
        try: r["layout"] = json.loads(r.get("layout_json") or "[]")
        except Exception: r["layout"] = []
        if not adm and not (mine and u): r.pop("author_email", None)
    return rows

@app.post("/api/yearbook/pages")
def create_yearbook_page(b: YearbookPageIn, request: Request):
    u = _google_user(request)
    limit("yb_page:" + (u["email"] if u else _ip(request)), 15, 3600)
    now = time.time()
    dl = _norm_drive_links(b.drive_links, json.dumps(b.layout, ensure_ascii=False))
    author = b.author.strip() or (u["name"] if u else "Thành viên B1K40")
    pid = insert("""INSERT INTO yearbook_pages(title,subtitle,chapter_id,layout_json,author,author_email,status,drive_links,created,updated_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?)""",
                 (b.title.strip(), b.subtitle.strip(), b.chapter_id or None, json.dumps(b.layout, ensure_ascii=False), author, u["email"] if u else "", b.status, dl, now, now))
    return {"ok": True, "id": pid, "status": b.status, "created": now}

@app.patch("/api/yearbook/pages/{i}")
def update_yearbook_page(i: int, b: dict, request: Request):
    adm = is_admin(request)
    u = _google_user(request)
    pg = q("SELECT * FROM yearbook_pages WHERE id=?", (i,), one=True)
    if not pg:
        raise HTTPException(404, "Không tìm thấy trang kỉ yếu.")
    if not adm:
        if not (u and pg.get("author_email") == u["email"]):
            raise HTTPException(403, "Không có quyền chỉnh sửa trang này.")
        if pg.get("status") == "approved":
            raise HTTPException(403, "Trang đã xuất bản không thể tự chỉnh sửa trực tiếp.")
    t = str(b.get("title") if b.get("title") is not None else pg["title"]).strip()[:140]
    sub = str(b.get("subtitle") if b.get("subtitle") is not None else pg.get("subtitle") or "").strip()[:240]
    lay = b.get("layout")
    lay_json = json.dumps(lay, ensure_ascii=False) if isinstance(lay, list) else (pg.get("layout_json") or "[]")
    dl = _norm_drive_links(str(b.get("drive_links") if b.get("drive_links") is not None else pg.get("drive_links") or ""), lay_json)
    st = b.get("status") if b.get("status") in ("draft", "pending") else pg["status"]
    if adm and b.get("status") in ("draft", "pending", "approved", "rejected"):
        st = b["status"]
    q("UPDATE yearbook_pages SET title=?, subtitle=?, layout_json=?, drive_links=?, status=?, updated_at=? WHERE id=?", (t, sub, lay_json, dl, st, time.time(), i))
    return {"ok": True, "status": st}

@app.post("/api/admin/yearbook/pages/{i}/approve")
def approve_yearbook_page(i: int, _=Depends(admin)):
    q("UPDATE yearbook_pages SET status='approved', reject_reason='', updated_at=? WHERE id=?", (time.time(), i))
    return {"ok": True}

@app.post("/api/admin/yearbook/pages/{i}/reject")
def reject_yearbook_page(i: int, b: dict, _=Depends(admin)):
    q("UPDATE yearbook_pages SET status='rejected', reject_reason=?, updated_at=? WHERE id=?", (str(b.get("reason") or "").strip()[:200], time.time(), i))
    return {"ok": True}

@app.delete("/api/admin/yearbook/pages/{i}")
def del_yearbook_page(i: int, _=Depends(admin)):
    q("DELETE FROM yearbook_pages WHERE id=?", (i,))
    return {"ok": True}

# --------------------------------------------------------------------------
# ĐÓNG GÓP KIỂU WIKI
# --------------------------------------------------------------------------
WIKI_TYPES = ("member", "chapter", "story", "b1k40", "yearbook", "timeline")

class WikiProposalIn(BaseModel):
    target_type: str = Field(..., pattern="^(member|chapter|story|b1k40|yearbook|timeline)$")
    target_id: int | None = None
    action: str = Field("create", pattern="^(create|edit)$")
    title: str = Field(min_length=1, max_length=140)
    payload: dict = Field(default_factory=dict)
    drive_links: str = Field("", max_length=1500)
    author_name: str = Field("", max_length=60)
    status: str = Field("pending", pattern="^(draft|pending)$")

def _wiki_log(pid, actor, action, note=""):
    q("INSERT INTO wiki_audit_log(proposal_id,actor,action,note,created) VALUES(?,?,?,?,?)", (pid, actor, action, note[:300], time.time()))

def _wiki_publish(prop, override_payload=None, actor="admin"):
    payload = override_payload if isinstance(override_payload, dict) else json.loads(prop.get("payload_json") or "{}")
    tt = prop["target_type"]; act = prop.get("action") or "create"; tid = prop.get("target_id")
    dl = _norm_drive_links("\n".join(filter(None, [prop.get("drive_links") or "", str(payload.get("drive_links") or "")])), json.dumps(payload, ensure_ascii=False))
    if tt == "member":
        nm = str(payload.get("name") or prop["title"]).strip()[:60]
        nick = str(payload.get("nick") or "").strip()[:40]
        quote = str(payload.get("quote") or "").strip()[:200]
        intro = str(payload.get("intro") or "").strip()[:300]
        fun = str(payload.get("fun") or "").strip()[:200]
        role = payload.get("role") if payload.get("role") in ("student", "teacher") else "student"
        photo = str(payload.get("photo") or "").strip()[:120]
        if photo: set_file_secret(photo, 0)
        if act == "edit" and tid and q("SELECT 1 FROM members WHERE id=?", (tid,), one=True):
            if photo:
                q("UPDATE members SET name=?, nick=?, quote=?, intro=?, fun=?, role=?, drive_links=?, photo=? WHERE id=?", (nm, nick, quote, intro, fun, role, dl, photo, tid))
            else:
                q("UPDATE members SET name=?, nick=?, quote=?, intro=?, fun=?, role=?, drive_links=? WHERE id=?", (nm, nick, quote, intro, fun, role, dl, tid))
        else:
            q("INSERT INTO members(name,nick,quote,intro,fun,role,drive_links,photo) VALUES(?,?,?,?,?,?,?,?)", (nm, nick, quote, intro, fun, role, dl, photo or None))
    elif tt == "chapter":
        title = str(payload.get("title") or prop["title"]).strip()[:80]
        sub = str(payload.get("subtitle") or "").strip()[:120]
        period = str(payload.get("period") or "").strip()[:60]
        intro = str(payload.get("intro") or "").strip()[:1200]
        quote = str(payload.get("quote") or "").strip()[:200]
        num = max(1, min(99, int(payload.get("number") or (_cnt("SELECT COUNT(*) AS n FROM chapters") + 1))))
        if act == "edit" and tid and q("SELECT 1 FROM chapters WHERE id=?", (tid,), one=True):
            q("UPDATE chapters SET number=?, title=?, subtitle=?, period=?, intro=?, quote=?, drive_links=? WHERE id=?", (num, title, sub, period, intro, quote, dl, tid))
        else:
            base = f"{num:02d}-{slugify(title)}"; slug, n = base, 1
            while q("SELECT 1 FROM chapters WHERE slug=?", (slug,), one=True): n += 1; slug = f"{base}-{n}"
            q("INSERT INTO chapters(slug,number,title,subtitle,period,intro,quote,drive_links) VALUES(?,?,?,?,?,?,?,?)", (slug, num, title, sub, period, intro, quote, dl))
    elif tt in ("story", "b1k40", "timeline"):
        title = str(payload.get("title") or prop["title"]).strip()[:140]
        text = str(payload.get("text") or payload.get("content") or "").strip()[:6000]
        author = str(payload.get("author") or prop.get("author_name") or "Thành viên B1K40").strip()[:60]
        topic = str(payload.get("topic") or ("B1K40" if tt == "b1k40" else ("Mốc thời gian" if tt == "timeline" else "Chuyện lớp"))).strip()[:50]
        kind = "b1k40" if tt == "b1k40" else "story"
        if tt == "b1k40" and payload.get("update_about"):
            q("INSERT INTO settings(k,v) VALUES('about',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (text[:1200],))
        q("INSERT INTO stories(title,text,author,kind,topic,drive_links,secret,status,created) VALUES(?,?,?,?,?,?,0,'approved',?)", (title, text, author, kind, topic, dl, time.time()))
    elif tt == "yearbook":
        title = str(payload.get("title") or prop["title"]).strip()[:140]
        sub = str(payload.get("subtitle") or "").strip()[:240]
        lay = payload.get("layout") if isinstance(payload.get("layout"), list) else []
        now = time.time()
        q("""INSERT INTO yearbook_pages(title,subtitle,layout_json,author,status,drive_links,created,updated_at)
             VALUES(?,?,?,?,'approved',?,?,?)""", (title, sub, json.dumps(lay, ensure_ascii=False), prop.get("author_name") or "Thành viên B1K40", dl, now, now))
    now = time.time()
    q("UPDATE wiki_proposals SET payload_json=?, drive_links=?, status='published', reject_reason='', reviewer=?, reviewed_at=?, updated_at=? WHERE id=?",
      (json.dumps(payload, ensure_ascii=False), dl, actor, now, now, prop["id"]))
    _wiki_log(prop["id"], actor, "publish", f"Xuất bản {tt}")

@app.post("/api/members/propose")
def propose_or_create_member(
    request: Request,
    name: str = Form(..., min_length=1, max_length=60),
    nick: str = Form("", max_length=40),
    role: str = Form("student"),
    intro: str = Form("", max_length=300),
    quote: str = Form("", max_length=200),
    photo: UploadFile | None = File(None),
):
    adm = is_admin(request)
    u = _google_user(request)
    if not adm:
        limit("mem_propose:" + (u["email"] if u else _ip(request)), 10, 3600)
    nm = name.strip()[:60]
    if not nm:
        raise HTTPException(400, "Vui lòng nhập họ tên thành viên.")
    nk, rl = nick.strip()[:40], (role if role in ("student", "teacher") else "student")
    intr, qt = intro.strip()[:300], quote.strip()[:200]
    photo_name = ""
    if photo and photo.filename:
        data = _read(photo, MAX_UPLOAD)
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Ảnh chân dung tối đa 6 MB.")
        ext = _img_ext(data)
        if not ext:
            raise HTTPException(400, "Ảnh chân dung chỉ nhận JPG, PNG hoặc WebP.")
        photo_name = save_file(data, ext, 0 if adm else 1)
    if adm:
        mid = insert("INSERT INTO members(name,nick,quote,intro,role,photo) VALUES(?,?,?,?,?,?)", (nm, nk, qt, intr, rl, photo_name or None))
        return {"ok": True, "published": True, "status": "published", "member": q("SELECT * FROM members WHERE id=?", (mid,), one=True)}
    now = time.time()
    payload = {"name": nm, "nick": nk, "role": rl, "intro": intr, "quote": qt, "photo": photo_name}
    aname = (u["name"] if u else "Thành viên B1K40")
    pid = insert("""INSERT INTO wiki_proposals(target_type,target_id,action,title,payload_json,drive_links,author_name,author_email,status,created,updated_at)
                    VALUES('member',NULL,'create',?,?,'',?,?,'pending',?,?)""",
                 (nm, json.dumps(payload, ensure_ascii=False), aname, u["email"] if u else "", now, now))
    _wiki_log(pid, aname, "pending", f"Đề xuất thành viên: {nm}")
    return {"ok": True, "published": False, "status": "pending", "proposal_id": pid}

@app.get("/api/wiki/proposals/mine")
def my_wiki_proposals(request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Cần đăng nhập Google để xem danh sách đề xuất của bạn.")
    rows = q("SELECT * FROM wiki_proposals WHERE author_email=? ORDER BY id DESC LIMIT 100", (u["email"],))
    for r in rows:
        try: r["payload"] = json.loads(r.get("payload_json") or "{}")
        except Exception: r["payload"] = {}
    return rows

@app.post("/api/wiki/proposals")
def create_wiki_proposal(b: WikiProposalIn, request: Request):
    u = _google_user(request)
    limit("wiki:" + (u["email"] if u else _ip(request)), 20, 3600)
    now = time.time()
    dl = _norm_drive_links(b.drive_links, json.dumps(b.payload, ensure_ascii=False))
    aname = b.author_name.strip() or (u["name"] if u else "Thành viên B1K40")
    pid = insert("""INSERT INTO wiki_proposals(target_type,target_id,action,title,payload_json,drive_links,author_name,author_email,status,created,updated_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                 (b.target_type, b.target_id, b.action, b.title.strip(), json.dumps(b.payload, ensure_ascii=False), dl, aname, u["email"] if u else "", b.status, now, now))
    _wiki_log(pid, aname, b.status, b.title.strip())
    return {"ok": True, "id": pid, "status": b.status, "created": now}

@app.patch("/api/wiki/proposals/{i}")
def update_wiki_proposal(i: int, b: dict, request: Request):
    adm = is_admin(request)
    u = _google_user(request)
    p = q("SELECT * FROM wiki_proposals WHERE id=?", (i,), one=True)
    if not p:
        raise HTTPException(404, "Không tìm thấy đề xuất.")
    if not adm:
        if not (u and p.get("author_email") == u["email"]):
            raise HTTPException(403, "Bạn chỉ có thể chỉnh sửa đề xuất của chính mình.")
        if p.get("status") not in ("draft", "rejected"):
            raise HTTPException(403, "Chỉ được chỉnh sửa bản nháp hoặc đề xuất bị từ chối.")
    title = str(b.get("title") if b.get("title") is not None else p["title"]).strip()[:140]
    payload = b.get("payload") if isinstance(b.get("payload"), dict) else json.loads(p.get("payload_json") or "{}")
    dl = _norm_drive_links(str(b.get("drive_links") if b.get("drive_links") is not None else p.get("drive_links") or ""), json.dumps(payload, ensure_ascii=False))
    st = b.get("status") if b.get("status") in ("draft", "pending") else p["status"]
    q("UPDATE wiki_proposals SET title=?, payload_json=?, drive_links=?, status=?, reject_reason='', updated_at=? WHERE id=?",
      (title, json.dumps(payload, ensure_ascii=False), dl, st, time.time(), i))
    _wiki_log(i, "admin" if adm else (u["name"] if u else "user"), "edit", f"Cập nhật -> {st}")
    return {"ok": True, "status": st}

@app.get("/api/admin/wiki/proposals")
def admin_wiki_proposals(target_type: str = "", status: str = "", author: str = "", _=Depends(admin)):
    rows = q("SELECT * FROM wiki_proposals ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, id DESC LIMIT 200")
    out = []
    for r in rows:
        if target_type and r.get("target_type") != target_type: continue
        if status and r.get("status") != status: continue
        if author and author.strip().lower() not in f"{r.get('author_name') or ''} {r.get('author_email') or ''}".lower(): continue
        try: r["payload"] = json.loads(r.get("payload_json") or "{}")
        except Exception: r["payload"] = {}
        cur = None
        if r.get("target_id"):
            if r["target_type"] == "member": cur = q("SELECT * FROM members WHERE id=?", (r["target_id"],), one=True)
            elif r["target_type"] == "chapter": cur = q("SELECT * FROM chapters WHERE id=?", (r["target_id"],), one=True)
        r["current_target"] = cur
        out.append(r)
    return out

@app.post("/api/admin/wiki/proposals/{i}/approve")
def admin_approve_wiki(i: int, b: dict | None = Body(None), _=Depends(admin)):
    p = q("SELECT * FROM wiki_proposals WHERE id=?", (i,), one=True)
    if not p:
        raise HTTPException(404, "Không tìm thấy đề xuất.")
    if not claim("UPDATE wiki_proposals SET status='publishing' WHERE id=? AND status<>'published' AND status<>'publishing'", (i,)):
        raise HTTPException(409, "Đề xuất này đã được xuất bản.")
    try:
        _wiki_publish(p, b.get("payload") if isinstance(b, dict) and isinstance(b.get("payload"), dict) else None, "admin")
    except Exception:
        q("UPDATE wiki_proposals SET status=? WHERE id=?", (p["status"], i)); raise
    return {"ok": True, "status": "published"}

@app.post("/api/admin/wiki/proposals/{i}/reject")
def admin_reject_wiki(i: int, b: dict, _=Depends(admin)):
    if not q("SELECT id FROM wiki_proposals WHERE id=?", (i,), one=True): raise HTTPException(404, "Không tìm thấy đề xuất.")
    reason = str(b.get("reason") or "").strip()[:240]
    now = time.time()
    q("UPDATE wiki_proposals SET status='rejected', reject_reason=?, reviewer='admin', reviewed_at=?, updated_at=? WHERE id=?", (reason, now, now, i))
    _wiki_log(i, "admin", "reject", reason)
    return {"ok": True, "status": "rejected"}

@app.post("/api/admin/wiki/proposals/bulk")
def admin_bulk_wiki(b: dict, _=Depends(admin)):
    act = str(b.get("action") or "")
    ids = [int(x) for x in (b.get("ids") or []) if int(x) > 0][:50]
    reason = str(b.get("reason") or "").strip()[:240]
    done = 0
    for pid in ids:
        p = q("SELECT * FROM wiki_proposals WHERE id=?", (pid,), one=True)
        if not p: continue
        if act == "approve" and claim("UPDATE wiki_proposals SET status='publishing' WHERE id=? AND status='pending'", (pid,)):
            try: _wiki_publish(p, None, "admin"); done += 1
            except Exception:
                q("UPDATE wiki_proposals SET status='pending' WHERE id=?", (pid,)); raise
        elif act == "reject" and p.get("status") == "pending":
            now = time.time()
            q("UPDATE wiki_proposals SET status='rejected', reject_reason=?, reviewer='admin', reviewed_at=?, updated_at=? WHERE id=?", (reason, now, now, pid))
            _wiki_log(pid, "admin", "reject", reason); done += 1
    return {"ok": True, "count": done}

@app.get("/api/admin/wiki/audit")
def admin_wiki_audit(_=Depends(admin)):
    return q("SELECT * FROM wiki_audit_log ORDER BY id DESC LIMIT 100")

# --------------------------------------------------------------------------
# CUỘN PHIM TRANG CHỦ (công khai, validate chặt, chống xung đột version)
# --------------------------------------------------------------------------
DEFAULT_HOME_FILMSTRIP = ["local:04", "local:14", "local:16", "local:12"]

def _valid_local_frame_nos():
    nos = {"01", "02", "03", "04", "05", "06", "07", "08", "11", "12", "13", "14", "16", "17"}
    mf = FRONT / "assets" / "photos" / "manifest.json"
    if mf.is_file():
        try:
            arr = json.loads(mf.read_text(encoding="utf-8"))
            if isinstance(arr, list):
                for it in arr:
                    if isinstance(it, dict) and it.get("no"): nos.add(str(it["no"]).strip())
        except Exception:
            pass
    return nos

def _read_home_filmstrip():
    row = q("SELECT v FROM settings WHERE k='home_filmstrip_config'", one=True)
    if row and row.get("v"):
        try:
            d = json.loads(row["v"]); fids = d.get("frameIds")
            if isinstance(fids, list) and fids:
                return {"frameIds": [str(x) for x in fids[:12]], "version": int(d.get("version") or 1), "updatedAt": float(d.get("updatedAt") or 0), "isDefault": False}
        except Exception:
            pass
    return {"frameIds": list(DEFAULT_HOME_FILMSTRIP), "version": 0, "updatedAt": 0, "isDefault": True}

class HomeFilmstripIn(BaseModel):
    frameIds: list[str] = Field(..., min_length=1, max_length=12)
    expectedVersion: int | None = None

@app.get("/api/home-filmstrip")
def get_home_filmstrip(res: Response):
    res.headers["Cache-Control"] = "no-store, max-age=0"
    return _read_home_filmstrip()

@app.put("/api/home-filmstrip")
def save_home_filmstrip(b: HomeFilmstripIn, request: Request, res: Response):
    res.headers["Cache-Control"] = "no-store, max-age=0"
    limit("filmstrip:" + _ip(request), 12, 300)
    local_nos = _valid_local_frame_nos()
    pub_mems = {str(r["id"]) for r in q("SELECT id FROM memories WHERE secret=0 OR secret IS NULL")}
    clean, seen = [], set()
    for raw in b.frameIds:
        fid = str(raw or "").strip()
        if not fid or fid in seen: continue
        if fid.startswith("local:"):
            no = fid[6:].strip()
            if no not in local_nos: raise HTTPException(400, f"Khung ảnh cục bộ không hợp lệ: {fid}")
            fid = f"local:{no}"
        elif fid.startswith("mem:"):
            mid = fid[4:].strip()
            if not mid.isdigit() or mid not in pub_mems: raise HTTPException(400, f"Ảnh thư viện không tồn tại hoặc không công khai: {fid}")
            fid = f"mem:{mid}"
        else:
            raise HTTPException(400, f"Định dạng mã khung không hợp lệ: {fid}")
        seen.add(fid); clean.append(fid)
        if len(clean) >= 12: break
    if not clean:
        raise HTTPException(400, "Cần chọn ít nhất 1 khung hình cho Cuộn phim.")
    cur = _read_home_filmstrip()
    if b.expectedVersion is not None and int(b.expectedVersion) != int(cur["version"]):
        return JSONResponse({"detail": "Cấu hình Cuộn phim vừa được người khác cập nhật. Vui lòng tải lại cấu hình mới trước khi lưu.", "conflict": True, "current": cur}, status_code=409)
    nxt = {"frameIds": clean, "version": int(cur["version"]) + 1, "updatedAt": time.time(), "isDefault": False}
    q("INSERT INTO settings(k,v) VALUES('home_filmstrip_config',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",
      (json.dumps({"frameIds": nxt["frameIds"], "version": nxt["version"], "updatedAt": nxt["updatedAt"]}, ensure_ascii=False),))
    return {"ok": True, **nxt}

# --------------------------------------------------------------------------
# PHỤC VỤ TỆP
# --------------------------------------------------------------------------
@app.get("/uploads/{name}")
def get_upload(name: str, request: Request):
    r = q("SELECT ctype,secret,storage FROM files WHERE name=?", (name,), one=True)
    if not r:
        f = UPLOADS / Path(name).name            # ảnh cũ từ bản chạy bằng ổ đĩa
        if f.is_file(): return FileResponse(f)
        raise HTTPException(404, "Không tìm thấy ảnh.")
    secret = bool(r.get("secret"))
    if secret and not is_member(request):
        u = _google_user(request)
        own = u and q("SELECT 1 FROM submissions WHERE uploader_email=? AND (file=? OR thumb=? OR video=? OR audio=?)", (u["email"], name, name, name, name), one=True)
        if not own:
            raise HTTPException(404, "Không tìm thấy tệp.")
    on_b2 = r.get("storage") == "b2" and b2.enabled()
    if on_b2 and name not in _REKEYING:
        # Trình duyệt tải thẳng từ B2: tệp công khai qua URL dài hạn, tệp kín qua URL ký 10 phút. Máy chủ không phải chuyển dữ liệu.
        try:
            url = b2.signed_url(name, 1) if secret else b2.public_url(name)
            return RedirectResponse(url, status_code=302, headers={"Cache-Control": "private, max-age=240" if secret else "public, max-age=900"})
        except Exception:
            log.exception("tạo URL B2 cho %s lỗi, chuyển sang phục vụ qua máy chủ", name)
    hd = {"Cache-Control": "private, max-age=3600" if secret else "public, max-age=31536000, immutable", "Accept-Ranges": "bytes"}
    rg = request.headers.get("range", "")
    rg = rg if rg.startswith("bytes=") else None
    row = dict(r)
    if r.get("storage") == "b2":
        row["data"] = None
    else:
        row = q("SELECT data,ctype,secret,storage FROM files WHERE name=?", (name,), one=True) or row
    got = read_file_bytes(name, row, rg)
    if not got:
        raise HTTPException(404, "Không tìm thấy ảnh.")
    status, data, hdrs, meta = got
    if status == 206:
        if hdrs.get("content-range"): hd["Content-Range"] = hdrs["content-range"]
        return Response(data, 206, headers=hd, media_type=meta["ctype"])
    return Response(data, media_type=meta["ctype"], headers=hd)

if SERVE_WEB: app.mount("/", StaticFiles(directory=FRONT, html=True), name="front")
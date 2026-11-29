import html as _html, json, os, re, tempfile, time, unicodedata, zipfile, uuid, hmac, hashlib, secrets, sqlite3
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from fastapi import FastAPI, Request, HTTPException, UploadFile, File, Form, Depends, Response
from fastapi.responses import JSONResponse, FileResponse, HTMLResponse
from starlette.background import BackgroundTask
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE = Path(__file__).parent
DATA = Path(os.getenv("DATA_DIR") or BASE); DATA.mkdir(parents=True, exist_ok=True)   # trên Render: /var/data (ổ đĩa bền)
DB = DATA / "class.db"
UPLOADS = DATA / "uploads"; UPLOADS.mkdir(exist_ok=True)
FRONT = BASE.parent / "frontend"
MAX_UPLOAD = 6 * 1024 * 1024
SECURE = os.getenv("COOKIE_SECURE") == "1"   # đặt 1 khi chạy qua HTTPS
MAGIC = {b"\xff\xd8\xff": ".jpg", b"\x89PNG\r\n\x1a\n": ".png", b"RIFF": ".webp"}
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, pw TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires REAL);
CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY, name TEXT, nick TEXT, quote TEXT, role TEXT, photo TEXT, intro TEXT, fun TEXT);
CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY, title TEXT, category TEXT, year INTEGER, file TEXT, caption TEXT, chapter_id INTEGER, taken TEXT, place TEXT, featured INTEGER DEFAULT 0, ord INTEGER DEFAULT 0, secret INTEGER DEFAULT 0, video TEXT, thumb TEXT, tags TEXT);
CREATE TABLE IF NOT EXISTS guestbook(id INTEGER PRIMARY KEY, name TEXT, text TEXT, approved INTEGER DEFAULT 0, created REAL);
CREATE TABLE IF NOT EXISTS chapters(id INTEGER PRIMARY KEY, slug TEXT UNIQUE, number INTEGER, title TEXT, subtitle TEXT, period TEXT, intro TEXT, quote TEXT);
CREATE TABLE IF NOT EXISTS tracks(id INTEGER PRIMARY KEY, title TEXT, artist TEXT, chapter_id INTEGER, audio TEXT, cover TEXT, link TEXT, ord INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS files(name TEXT PRIMARY KEY, data BYTEA, ctype TEXT, secret INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS stories(id INTEGER PRIMARY KEY, text TEXT, author TEXT, kind TEXT, secret INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS capsules(id INTEGER PRIMARY KEY, name TEXT, text TEXT, open_at TEXT, created REAL);
"""

DATABASE_URL = os.getenv("DATABASE_URL", "")            # chuỗi kết nối Neon; để trống thì dùng SQLite
PG = DATABASE_URL.startswith(("postgres://", "postgresql://"))
if PG:
    from psycopg.rows import dict_row
    from psycopg_pool import ConnectionPool
    pool = ConnectionPool(DATABASE_URL, min_size=1, max_size=5, max_idle=240, open=False, check=ConnectionPool.check_connection,
                          kwargs={"row_factory": dict_row, "autocommit": True, "prepare_threshold": None})

def q(sql, a=(), one=False):
    if PG:
        with pool.connection() as c:
            cur = c.execute(sql.replace("?", "%s"), a)
            rows = cur.fetchall() if cur.description else []
    else:
        c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
        try:
            with c: rows = [dict(r) for r in c.execute(sql, a).fetchall()]
        finally: c.close()
    return (rows[0] if rows else None) if one else rows

CT = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
def save_file(data, ext, secret=0):   # ảnh lưu trong database nên không phụ thuộc ổ đĩa của máy chủ
    name = uuid.uuid4().hex + ext
    q("INSERT INTO files(name,data,ctype,secret) VALUES(?,?,?,?)", (name, data, CT[ext], secret)); return name

def drop_file(name):
    if name: q("DELETE FROM files WHERE name=?", (name,)); (UPLOADS / name).unlink(missing_ok=True)

def hash_pw(p, salt=None):
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + "$" + hashlib.scrypt(p.encode(), salt=salt, n=2**14, r=8, p=1).hex()

def check_pw(p, stored):
    return hmac.compare_digest(hash_pw(p, bytes.fromhex(stored.split("$")[0])), stored)

MIGRATIONS = (("members", "photo TEXT"), ("members", "intro TEXT"), ("members", "fun TEXT"), ("memories", "caption TEXT"), ("memories", "chapter_id INTEGER"),
              ("memories", "taken TEXT"), ("memories", "place TEXT"), ("memories", "featured INTEGER DEFAULT 0"), ("memories", "ord INTEGER DEFAULT 0"),
              ("memories", "secret INTEGER DEFAULT 0"), ("memories", "video TEXT"), ("stories", "secret INTEGER DEFAULT 0"), ("files", "secret INTEGER DEFAULT 0"), ("memories", "thumb TEXT"), ("memories", "tags TEXT"))

def init_schema():
    if PG:
        for st in SCHEMA.replace("INTEGER PRIMARY KEY", "SERIAL PRIMARY KEY").replace("REAL", "DOUBLE PRECISION").split(";"):
            if st.strip(): q(st)
        for t, col in MIGRATIONS: q(f"ALTER TABLE {t} ADD COLUMN IF NOT EXISTS {col}")   # nâng cấp Neon cũ
    else:
        c = sqlite3.connect(DB); c.executescript(SCHEMA.replace("BYTEA", "BLOB"))
        for t, col in MIGRATIONS:                                                          # nâng cấp SQLite cũ
            try: c.execute(f"ALTER TABLE {t} ADD COLUMN {col}")
            except sqlite3.OperationalError: pass
        c.commit(); c.close()

@asynccontextmanager
async def lifespan(app):
    if PG: pool.open(wait=True, timeout=45)   # Neon có thể cần vài giây để "đánh thức"
    init_schema()
    if not q("SELECT 1 FROM users"):
        pw = os.getenv("CLASS_ADMIN_PASSWORD") or secrets.token_urlsafe(12)
        q("INSERT INTO users(username,pw) VALUES(?,?)", ("admin", hash_pw(pw)))
        print(f"\n>>> Tài khoản quản trị: admin / {pw}  (chỉ hiện một lần)\n")
    yield
    if PG: pool.close()

app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
hits = {}

def limit(key, n, per):
    now = time.time(); a = [t for t in hits.get(key, []) if now - t < per]
    if len(a) >= n: raise HTTPException(429, "Bạn thao tác quá nhanh. Thử lại sau vài phút.")
    hits[key] = a + [now]

@app.middleware("http")
async def guard(request: Request, call_next):
    # CSRF: mọi thao tác ghi phải mang header tự đặt (trình duyệt không gửi chéo trang được)
    if request.method not in ("GET", "HEAD") and request.headers.get("x-requested-with") != "fetch":
        return JSONResponse({"detail": "Yêu cầu không hợp lệ."}, 403)
    r = await call_next(request)
    r.headers.update({
        "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; "
                                   "font-src https://fonts.gstatic.com; script-src 'self'; base-uri 'none'; frame-ancestors 'none'"})
    return r

def admin(request: Request):
    t = request.cookies.get("sid")
    if t and q("SELECT 1 FROM sessions WHERE token=? AND expires>?", (hashlib.sha256(t.encode()).hexdigest(), time.time()), one=True):
        return True
    raise HTTPException(401, "Cần đăng nhập quản trị.")

class Login(BaseModel): username: str = Field(max_length=40); password: str = Field(max_length=100)
class Msg(BaseModel): name: str = Field(min_length=1, max_length=40); text: str = Field(min_length=1, max_length=500)
class Cap(Msg): open_at: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
class Member(BaseModel):
    name: str = Field(min_length=1, max_length=60); nick: str = Field("", max_length=40)
    quote: str = Field("", max_length=200); intro: str = Field("", max_length=300); fun: str = Field("", max_length=200); role: str = Field("student", pattern="^(student|teacher)$")

@app.post("/api/login")
def login(b: Login, request: Request, res: Response):
    limit("login:" + request.client.host, 5, 300)
    u = q("SELECT pw FROM users WHERE username=?", (b.username,), one=True)
    if not (u and check_pw(b.password, u["pw"])): raise HTTPException(401, "Sai tên đăng nhập hoặc mật khẩu.")
    t = secrets.token_urlsafe(32)
    q("INSERT INTO sessions VALUES(?,?)", (hashlib.sha256(t.encode()).hexdigest(), time.time() + 7 * 86400))
    res.set_cookie("sid", t, httponly=True, samesite="lax", secure=SECURE, max_age=7 * 86400)
    return {"ok": True}

@app.post("/api/logout")
def logout(request: Request, res: Response):
    t = request.cookies.get("sid")
    if t: q("DELETE FROM sessions WHERE token=?", (hashlib.sha256(t.encode()).hexdigest(),))
    res.delete_cookie("sid"); return {"ok": True}

@app.get("/api/me")
def me(request: Request):
    code = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    return {"admin": is_admin(request), "member": is_member(request), "has_code": bool(code and code["v"])}

@app.get("/api/members")
def members(): return q("SELECT * FROM members ORDER BY name")

@app.post("/api/members")
def add_member(b: Member, _=Depends(admin)):
    q("INSERT INTO members(name,nick,quote,role,intro,fun) VALUES(?,?,?,?,?,?)", (b.name, b.nick, b.quote, b.role, b.intro, b.fun)); return {"ok": True}

@app.delete("/api/members/{i}")
def del_member(i: int, _=Depends(admin)):
    m = q("SELECT photo FROM members WHERE id=?", (i,), one=True)
    if m: drop_file(m.get("photo"))
    q("DELETE FROM members WHERE id=?", (i,)); return {"ok": True}

@app.get("/api/memories")
def memories(request: Request):
    w = "" if is_admin(request) else "WHERE secret=0 OR secret IS NULL "
    return q(f"SELECT * FROM memories {w}ORDER BY CASE WHEN ord>0 THEN 0 ELSE 1 END, ord, year DESC, id DESC")

@app.post("/api/memories")
async def add_memory(title: str = Form(..., min_length=1, max_length=80), category: str = Form("Khác", max_length=30), caption: str = Form("", max_length=200), chapter_id: int = Form(0), taken: str = Form("", pattern=r"^(\d{4}-\d{2}-\d{2})?$"), place: str = Form("", max_length=80), featured: int = Form(0), tags: str = Form("", max_length=300), secret: int = Form(0), video: UploadFile | None = File(None), thumb: UploadFile | None = File(None),
                     year: int = Form(..., ge=1990, le=2100), file: UploadFile = File(...), _=Depends(admin)):
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD: raise HTTPException(413, "Ảnh tối đa 6 MB.")
    ext = next((e for m, e in MAGIC.items() if data.startswith(m)), None)   # kiểm tra nội dung thật, không tin đuôi file
    if ext == ".webp" and data[8:12] != b"WEBP": ext = None
    if not ext: raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    sec, vid = 1 if secret else 0, None
    if video and video.filename:
        d = await video.read(MAX_VIDEO + 1)
        if len(d) > MAX_VIDEO: raise HTTPException(413, "Video tối đa 15 MB.")
        e = ".mp4" if d[4:8] == b"ftyp" else ".webm" if d[:4] == b"\x1a\x45\xdf\xa3" else None
        if not e: raise HTTPException(400, "Chỉ nhận video MP4 hoặc WebM.")
        vid = save_file(d, e, sec)
    th = None
    if thumb and thumb.filename:                       # ảnh thu nhỏ để trang tải nhanh
        t = await thumb.read(1024 * 1024 + 1)
        te = next((x for mg, x in MAGIC.items() if t.startswith(mg)), None)
        if len(t) <= 1024 * 1024 and te and not (te == ".webp" and t[8:12] != b"WEBP"): th = save_file(t, te, sec)
    name = save_file(data, ext, sec)
    q("INSERT INTO memories(title,category,year,file,caption,chapter_id,taken,place,featured,secret,video,thumb,tags) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", (title, category, year, name, caption, chapter_id or None, taken, place, 1 if featured else 0, sec, vid, th, _tags(tags))); return {"ok": True}

@app.delete("/api/memories/{i}")
def del_memory(i: int, _=Depends(admin)):
    m = q("SELECT file,video,thumb FROM memories WHERE id=?", (i,), one=True)
    if m: drop_file(m["file"]); drop_file(m.get("video")); drop_file(m.get("thumb")); q("DELETE FROM memories WHERE id=?", (i,))
    return {"ok": True}

@app.get("/api/guestbook")
def guestbook(): return q("SELECT id,name,text FROM guestbook WHERE approved=1 ORDER BY id DESC")

@app.post("/api/guestbook")
def post_guest(b: Msg, request: Request):
    limit("gb:" + request.client.host, 5, 600)
    q("INSERT INTO guestbook(name,text,created) VALUES(?,?,?)", (b.name, b.text, time.time())); return {"ok": True}

@app.get("/api/guestbook/pending")
def pending(_=Depends(admin)): return q("SELECT id,name,text FROM guestbook WHERE approved=0 ORDER BY id")

@app.post("/api/guestbook/{i}/approve")
def approve(i: int, _=Depends(admin)): q("UPDATE guestbook SET approved=1 WHERE id=?", (i,)); return {"ok": True}

@app.delete("/api/guestbook/{i}")
def del_guest(i: int, _=Depends(admin)): q("DELETE FROM guestbook WHERE id=?", (i,)); return {"ok": True}

@app.get("/api/capsules")
def capsules():   # nội dung thư chỉ rời server khi đã đến ngày mở
    today, out = date.today().isoformat(), []
    for c in q("SELECT name,text,open_at FROM capsules ORDER BY open_at"):
        out.append(c if c["open_at"] <= today else {"name": c["name"], "open_at": c["open_at"], "locked": True})
    return out

@app.post("/api/capsules")
def add_capsule(b: Cap, request: Request):
    limit("cap:" + request.client.host, 5, 600)
    if not date.today().isoformat() < b.open_at <= f"{date.today().year + 30}-12-31":
        raise HTTPException(400, "Ngày mở phải ở tương lai, trong vòng 30 năm.")
    q("INSERT INTO capsules(name,text,open_at,created) VALUES(?,?,?,?)", (b.name, b.text, b.open_at, time.time())); return {"ok": True}

KEYS = ("class_name", "tagline", "grad_date", "fb1", "fb2", "about", "accent")
DEFAULTS = {"class_name": "Lớp của chúng mình", "tagline": "Ảnh, bạn bè, thầy cô và những lời nhắn của lớp, giữ lại ở một nơi.", "grad_date": "", "fb1": "", "fb2": "", "about": "", "accent": ""}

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

class Story(BaseModel):
    text: str = Field(min_length=1, max_length=400); author: str = Field("", max_length=40); kind: str = Field("quote", pattern="^(quote|story)$"); secret: int = 0

@app.get("/api/stories")
def stories(request: Request):
    w = "" if is_admin(request) else "WHERE secret=0 OR secret IS NULL "
    return q(f"SELECT * FROM stories {w}ORDER BY id DESC")

@app.post("/api/stories")
def add_story(b: Story, _=Depends(admin)):
    q("INSERT INTO stories(text,author,kind,secret) VALUES(?,?,?,?)", (b.text, b.author, b.kind, 1 if b.secret else 0)); return {"ok": True}

@app.delete("/api/stories/{i}")
def del_story(i: int, _=Depends(admin)): q("DELETE FROM stories WHERE id=?", (i,)); return {"ok": True}

@app.post("/api/members/{i}/photo")
async def member_photo(i: int, file: UploadFile = File(...), _=Depends(admin)):
    old = q("SELECT photo FROM members WHERE id=?", (i,), one=True)
    if not old: raise HTTPException(404, "Không tìm thấy thành viên.")
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD: raise HTTPException(413, "Ảnh tối đa 6 MB.")
    ext = next((e for m, e in MAGIC.items() if data.startswith(m)), None)
    if ext == ".webp" and data[8:12] != b"WEBP": ext = None
    if not ext: raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    name = save_file(data, ext)
    drop_file(old["photo"])
    q("UPDATE members SET photo=? WHERE id=?", (name, i)); return {"ok": True}

class ChapterIn(BaseModel):
    number: int = Field(ge=1, le=99); title: str = Field(min_length=1, max_length=80); subtitle: str = Field("", max_length=120)
    period: str = Field("", max_length=60); intro: str = Field("", max_length=1200); quote: str = Field("", max_length=200)

def slugify(t):
    t = unicodedata.normalize("NFKD", t.replace("đ", "d").replace("Đ", "D"))
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-") or "chapter"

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

@app.post("/api/memories/{i}/chapter")
def assign_chapter(i: int, b: dict, _=Depends(admin)):
    cid = int(b.get("chapter_id") or 0); q("UPDATE memories SET chapter_id=? WHERE id=?", (cid or None, i)); return {"ok": True}

CT.update({".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm"})
MAX_AUDIO = 12 * 1024 * 1024
MAX_VIDEO = 15 * 1024 * 1024

def audio_ext(d):
    if d[:3] == b"ID3" or d[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"): return ".mp3"
    if d[4:8] == b"ftyp": return ".m4a"
    if d[:4] == b"OggS": return ".ogg"

@app.get("/api/tracks")
def tracks(): return q("SELECT * FROM tracks ORDER BY ord, id")

@app.post("/api/tracks")
async def add_track(title: str = Form(..., min_length=1, max_length=100), artist: str = Form("", max_length=100), chapter_id: int = Form(0),
                    link: str = Form("", max_length=300), audio: UploadFile | None = File(None), cover: UploadFile | None = File(None), _=Depends(admin)):
    if link and not link.startswith("https://"): raise HTTPException(400, "Link phải bắt đầu bằng https://")
    a = c = None
    if audio and audio.filename:
        d = await audio.read(MAX_AUDIO + 1)
        if len(d) > MAX_AUDIO: raise HTTPException(413, "File nhạc tối đa 12 MB.")
        e = audio_ext(d)
        if not e: raise HTTPException(400, "Chỉ nhận MP3, M4A hoặc OGG.")
        a = save_file(d, e)
    if cover and cover.filename:
        d = await cover.read(MAX_UPLOAD + 1)
        if len(d) > MAX_UPLOAD: raise HTTPException(413, "Ảnh bìa tối đa 6 MB.")
        e = next((x for m, x in MAGIC.items() if d.startswith(m)), None)
        if e == ".webp" and d[8:12] != b"WEBP": e = None
        if not e: raise HTTPException(400, "Ảnh bìa chỉ nhận JPG, PNG hoặc WebP.")
        c = save_file(d, e)
    q("INSERT INTO tracks(title,artist,chapter_id,audio,cover,link) VALUES(?,?,?,?,?,?)", (title, artist, chapter_id or None, a, c, link)); return {"ok": True}

@app.delete("/api/tracks/{i}")
def del_track(i: int, _=Depends(admin)):
    t = q("SELECT audio,cover FROM tracks WHERE id=?", (i,), one=True)
    if t: drop_file(t["audio"]); drop_file(t["cover"])
    q("DELETE FROM tracks WHERE id=?", (i,)); return {"ok": True}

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
            if nm: q("UPDATE files SET secret=? WHERE name=?", (1 if b["secret"] else 0, nm))
    if b.get("ord") not in (None, ""): sets.append("ord=?"); vals.append(max(0, int(b["ord"])))
    if b.get("year"): sets.append("year=?"); vals.append(int(b["year"]))
    if sets: q(f"UPDATE memories SET {', '.join(sets)} WHERE id=?", (*vals, i))
    return {"ok": True}

def _tok_ok(t, prefix=""):
    return bool(t) and bool(q("SELECT 1 FROM sessions WHERE token=? AND expires>?", (hashlib.sha256((prefix + t).encode()).hexdigest(), time.time()), one=True))

def is_admin(request): return _tok_ok(request.cookies.get("sid"))
def is_member(request): return is_admin(request) or _tok_ok(request.cookies.get("mem"), "m:")

class Unlock(BaseModel): code: str = Field("", max_length=100)

@app.post("/api/unlock")
def unlock(b: Unlock, request: Request, res: Response):
    limit("unlock:" + request.client.host, 6, 300)
    row = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    if not (row and row["v"] and check_pw(b.code.strip(), row["v"])): raise HTTPException(401, "Mã lớp chưa đúng.")
    t = secrets.token_urlsafe(32)
    q("INSERT INTO sessions VALUES(?,?)", (hashlib.sha256(("m:" + t).encode()).hexdigest(), time.time() + 30 * 86400))
    res.set_cookie("mem", t, httponly=True, samesite="lax", secure=SECURE, max_age=30 * 86400); return {"ok": True}

@app.post("/api/member-code")
def set_code(b: Unlock, _=Depends(admin)):
    c = b.code.strip()
    if c and len(c) < 4: raise HTTPException(400, "Mã lớp cần ít nhất 4 ký tự.")
    q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", ("member_code", hash_pw(c) if c else "")); return {"ok": True}

@app.get("/api/secret")
def secret_room(request: Request):
    if not is_member(request): raise HTTPException(401, "Cần nhập mã lớp.")
    return {"memories": q("SELECT * FROM memories WHERE secret=1 ORDER BY id DESC"), "stories": q("SELECT * FROM stories WHERE secret=1 ORDER BY id DESC")}

def _patch(table, i, b, spec):
    sets, vals = [], []
    for k, n in spec.items():
        if b.get(k) is not None: sets.append(f"{k}=?"); vals.append(str(b[k]).strip()[:n])
    if sets: q(f"UPDATE {table} SET {', '.join(sets)} WHERE id=?", (*vals, i))

@app.patch("/api/chapters/{i}")
def edit_chapter(i: int, b: dict, _=Depends(admin)):
    _patch("chapters", i, b, {"title": 80, "subtitle": 120, "period": 60, "intro": 1200, "quote": 200})
    if b.get("number") not in (None, ""): q("UPDATE chapters SET number=? WHERE id=?", (max(1, min(99, int(b["number"]))), i))
    return {"ok": True}

@app.patch("/api/members/{i}")
def edit_member(i: int, b: dict, _=Depends(admin)):
    _patch("members", i, b, {"name": 60, "nick": 40, "quote": 200, "intro": 300, "fun": 200})
    if b.get("role") in ("student", "teacher"): q("UPDATE members SET role=? WHERE id=?", (b["role"], i))
    return {"ok": True}

@app.patch("/api/tracks/{i}")
def edit_track(i: int, b: dict, _=Depends(admin)):
    if b.get("link") and not str(b["link"]).startswith("https://"): raise HTTPException(400, "Link phải bắt đầu bằng https://")
    _patch("tracks", i, b, {"title": 100, "artist": 100, "link": 300})
    if b.get("ord") not in (None, ""): q("UPDATE tracks SET ord=? WHERE id=?", (max(0, int(b["ord"])), i))
    return {"ok": True}

BACKUP_TABLES = ("members", "memories", "guestbook", "capsules", "settings", "stories", "chapters", "tracks")

@app.get("/api/export")
def export_backup(_=Depends(admin)):   # bản sao lưu đầy đủ: dữ liệu + mọi ảnh/video/nhạc (file .zip, chỉ quản trị tải được)
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".zip"); tmp.close()
    with zipfile.ZipFile(tmp.name, "w", zipfile.ZIP_DEFLATED) as z:
        data = {t: q(f"SELECT * FROM {t}") for t in BACKUP_TABLES}
        data["files"] = q("SELECT name,ctype,secret FROM files")
        z.writestr("data.json", json.dumps(data, ensure_ascii=False, indent=1, default=str))
        for f in data["files"]:
            r = q("SELECT data FROM files WHERE name=?", (f["name"],), one=True)
            if r: z.writestr("files/" + f["name"], bytes(r["data"]))
    return FileResponse(tmp.name, filename=f"class-backup-{date.today().isoformat()}.zip", media_type="application/zip", background=BackgroundTask(os.unlink, tmp.name))

@app.post("/api/memories/{i}/thumb")
async def set_thumb(i: int, file: UploadFile = File(...), _=Depends(admin)):   # bổ sung ảnh thu nhỏ cho ảnh đã tải trước đây
    m = q("SELECT thumb,secret FROM memories WHERE id=?", (i,), one=True)
    if not m: raise HTTPException(404, "Không tìm thấy ảnh.")
    t = await file.read(1024 * 1024 + 1); te = next((x for mg, x in MAGIC.items() if t.startswith(mg)), None)
    if len(t) > 1024 * 1024 or not te or (te == ".webp" and t[8:12] != b"WEBP"): raise HTTPException(400, "Ảnh thu nhỏ không hợp lệ.")
    name = save_file(t, te, 1 if m.get("secret") else 0); drop_file(m.get("thumb"))
    q("UPDATE memories SET thumb=? WHERE id=?", (name, i)); return {"ok": True}

def _tags(v):   # ",3,7," = các thành viên có mặt trong ảnh
    ids = [x for x in re.split(r"[,\s]+", v or "") if x.isdigit()]
    return ("," + ",".join(ids) + ",") if ids else ""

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

app.get("/", include_in_schema=False)(_mk(""))
for _p in PAGES_OK: app.get(f"/{_p}/", include_in_schema=False)(_mk(_p))

@app.get("/healthz")
def healthz(): return {"ok": True}

@app.get("/uploads/{name}")
def get_upload(name: str, request: Request):
    r = q("SELECT data,ctype,secret FROM files WHERE name=?", (name,), one=True)
    if r and r.get("secret") and not is_member(request): raise HTTPException(404, "Không tìm thấy ảnh.")
    if r:
        data, hd = bytes(r["data"]), {"Cache-Control": "private, max-age=3600" if r.get("secret") else "public, max-age=31536000, immutable", "Accept-Ranges": "bytes"}
        rg = request.headers.get("range", "")
        if rg.startswith("bytes="):                      # Safari cần Range để phát nhạc
            a, _, b = rg[6:].partition("-")
            try: s0 = int(a) if a else max(0, len(data) - int(b)); e0 = min(int(b) if (a and b) else len(data) - 1, len(data) - 1)
            except ValueError: raise HTTPException(416, "Range không hợp lệ.")
            if s0 > e0: raise HTTPException(416, "Range không hợp lệ.")
            hd["Content-Range"] = f"bytes {s0}-{e0}/{len(data)}"
            return Response(data[s0:e0 + 1], 206, headers=hd, media_type=r["ctype"])
        return Response(data, media_type=r["ctype"], headers=hd)
    f = UPLOADS / Path(name).name            # ảnh cũ từ bản chạy bằng ổ đĩa
    if f.is_file(): return FileResponse(f)
    raise HTTPException(404, "Không tìm thấy ảnh.")

app.mount("/", StaticFiles(directory=FRONT, html=True), name="front")

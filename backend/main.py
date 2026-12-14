import html as _html, json, os, re, tempfile, time, unicodedata, zipfile, uuid, hmac, hashlib, secrets, sqlite3
import urllib.request, urllib.parse, urllib.error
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
CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY, kind TEXT, name TEXT, title TEXT, caption TEXT, year INTEGER, text TEXT, file TEXT, thumb TEXT, created REAL, status TEXT DEFAULT 'pending', proposed_placements TEXT DEFAULT '', uploader_email TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS files(name TEXT PRIMARY KEY, data BYTEA, ctype TEXT, secret INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS stories(id INTEGER PRIMARY KEY, text TEXT, author TEXT, kind TEXT, secret INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS capsules(id INTEGER PRIMARY KEY, name TEXT, text TEXT, open_at TEXT, created REAL);
CREATE TABLE IF NOT EXISTS photo_placements(id INTEGER PRIMARY KEY, memory_id INTEGER, slot_id TEXT, ord INTEGER DEFAULT 0, focal_x REAL DEFAULT 50, focal_y REAL DEFAULT 50, zoom REAL DEFAULT 1.0);
CREATE TABLE IF NOT EXISTS google_sessions(token TEXT PRIMARY KEY, sub TEXT, email TEXT, name TEXT, picture TEXT, expires REAL);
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
              ("memories", "secret INTEGER DEFAULT 0"), ("memories", "video TEXT"), ("memories", "duration REAL DEFAULT 0"), ("memories", "source_type TEXT DEFAULT 'upload'"), ("memories", "external_id TEXT DEFAULT ''"),
              ("stories", "secret INTEGER DEFAULT 0"), ("files", "secret INTEGER DEFAULT 0"), ("memories", "thumb TEXT"), ("memories", "tags TEXT"),
              ("tracks", "source_type TEXT DEFAULT 'upload'"), ("tracks", "external_id TEXT DEFAULT ''"), ("tracks", "thumb_url TEXT DEFAULT ''"), ("tracks", "duration REAL DEFAULT 0"),
              ("tracks", "in_playlist INTEGER DEFAULT 1"), ("tracks", "playlist_name TEXT DEFAULT 'Nhạc của lớp'"), ("tracks", "submitted_by TEXT DEFAULT ''"),
              ("submissions", "proposed_placements TEXT DEFAULT ''"), ("submissions", "uploader_email TEXT DEFAULT ''"),
              ("submissions", "video TEXT DEFAULT ''"), ("submissions", "audio TEXT DEFAULT ''"), ("submissions", "duration REAL DEFAULT 0"),
              ("submissions", "storage_url TEXT DEFAULT ''"), ("submissions", "thumb_url TEXT DEFAULT ''"), ("submissions", "media_hash TEXT DEFAULT ''"),
              ("submissions", "source_type TEXT DEFAULT 'upload'"), ("submissions", "external_id TEXT DEFAULT ''"), ("submissions", "artist TEXT DEFAULT ''"), ("submissions", "reject_reason TEXT DEFAULT ''"))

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
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("x-requested-with") != "fetch":
        return JSONResponse({"detail": "Yêu cầu không hợp lệ."}, 403)
    r = await call_next(request)
    r.headers.update({
        "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob: https://*.googleusercontent.com https://i.ytimg.com https://img.youtube.com https://drive.google.com; style-src 'self' https://fonts.googleapis.com https://accounts.google.com/gsi/style; "
                                   "font-src 'self' https://fonts.gstatic.com; script-src 'self' https://accounts.google.com/gsi/client https://www.youtube.com https://s.ytimg.com; frame-src https://accounts.google.com/gsi/ https://www.youtube.com https://www.youtube-nocookie.com https://drive.google.com; connect-src 'self' https://accounts.google.com/gsi/ https://kyyeu-api-gtui.onrender.com; media-src 'self' blob: https:; base-uri 'none'; frame-ancestors 'none'"})
    return r

def _admin_token(request):   # Authorization: Bearer ... (dùng được khi web và backend ở hai địa chỉ khác nhau) hoặc cookie
    a = request.headers.get("authorization", "")
    return a[7:] if a.lower().startswith("bearer ") else request.cookies.get("sid")

def admin(request: Request):
    if _tok_ok(_admin_token(request)): return True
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
    res.set_cookie("sid", t, **_ck(7))
    return {"ok": True, "token": t}

@app.post("/api/logout")
def logout(request: Request, res: Response):
    t = _admin_token(request)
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
    q("INSERT INTO members(name,nick,quote,role,intro,fun) VALUES(?,?,?,?,?,?)", (b.name, b.nick, b.quote, b.role, b.intro, b.fun)); return {"ok": True, "id": q("SELECT MAX(id) AS id FROM members", one=True)["id"]}

@app.delete("/api/members/{i}")
def del_member(i: int, _=Depends(admin)):
    m = q("SELECT photo FROM members WHERE id=?", (i,), one=True)
    if m: drop_file(m.get("photo"))
    q("DELETE FROM members WHERE id=?", (i,)); return {"ok": True}

def _slots_cfg():
    f = FRONT / "assets" / "slots.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else {"pages": [], "slots": []}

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
    ids: list[int] = Field(default_factory=list, max_length=1000)

@app.put("/api/admin/slots/{slot_id}")
def replace_slot_placements(slot_id: str, b: SlotReplaceIn, _=Depends(admin)):
    smap = _slots_map()
    slot = smap.get(slot_id)
    if not slot:
        raise HTTPException(404, "Không tìm thấy vị trí hiển thị.")
    cap = max(1, int(slot.get("capacity") or 1))
    q("DELETE FROM photo_placements WHERE slot_id=?", (slot_id,))
    saved = 0
    for idx, it in enumerate(b.items[:cap]):
        m = q("SELECT id FROM memories WHERE id=?", (it.memory_id,), one=True)
        if not m: continue
        q("INSERT INTO photo_placements(memory_id,slot_id,ord,focal_x,focal_y,zoom) VALUES(?,?,?,?,?,?)",
          (it.memory_id, slot_id, idx, float(it.focal_x), float(it.focal_y), float(it.zoom)))
        saved += 1
    return {"ok": True, "slot_id": slot_id, "count": saved}

@app.post("/api/admin/memories/reorder")
def reorder_memories(b: ReorderIdsIn, _=Depends(admin)):
    for idx, mid in enumerate(b.ids, start=1):
        q("UPDATE memories SET ord=? WHERE id=?", (idx, int(mid)))
    return {"ok": True, "count": len(b.ids)}

@app.get("/api/memories")
def memories(request: Request):
    w = "" if is_admin(request) else "WHERE secret=0 OR secret IS NULL "
    rows = q(f"SELECT * FROM memories {w}ORDER BY CASE WHEN ord>0 THEN 0 ELSE 1 END, ord, year DESC, id DESC")
    pls = q("SELECT memory_id, slot_id, ord, focal_x, focal_y, zoom FROM photo_placements ORDER BY ord, id")
    by_mid = {}
    for p in pls:
        by_mid.setdefault(p["memory_id"], []).append({
            "slot_id": p["slot_id"], "ord": p["ord"],
            "focal_x": p["focal_x"], "focal_y": p["focal_y"], "zoom": p["zoom"]
        })
    for r in rows:
        r["placements"] = by_mid.get(r["id"], [])
    return rows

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
        fx = max(0.0, min(100.0, float(it.focal_x)))
        fy = max(0.0, min(100.0, float(it.focal_y)))
        zm = max(1.0, min(3.0, float(it.zoom)))
        clean.append((slot, it.mode, max(0, int(it.ord)), fx, fy, zm))
    q("DELETE FROM photo_placements WHERE memory_id=?", (i,))
    for slot, mode, ord_v, fx, fy, zm in clean:
        sid = slot["id"]
        cap = int(slot.get("capacity") or 1)
        if mode == "replace" and cap == 1:
            q("DELETE FROM photo_placements WHERE slot_id=?", (sid,))
        cur = q("SELECT id FROM photo_placements WHERE slot_id=? ORDER BY ord, id", (sid,))
        if len(cur) >= cap:
            if mode == "replace" and cur:
                q("DELETE FROM photo_placements WHERE id=?", (cur[0]["id"],))
            else:
                raise HTTPException(400, f"Ô {sid} đã đủ sức chứa ({cap}).")
        q("INSERT INTO photo_placements(memory_id,slot_id,ord,focal_x,focal_y,zoom) VALUES(?,?,?,?,?,?)",
          (i, sid, ord_v, fx, fy, zm))
    return {"ok": True, "placements": q("SELECT slot_id,ord,focal_x,focal_y,zoom FROM photo_placements WHERE memory_id=? ORDER BY ord,id", (i,))}

@app.delete("/api/memories/{i}")
def del_memory(i: int, _=Depends(admin)):
    m = q("SELECT file,video,thumb FROM memories WHERE id=?", (i,), one=True)
    if m: drop_file(m["file"]); drop_file(m.get("video")); drop_file(m.get("thumb")); q("DELETE FROM photo_placements WHERE memory_id=?", (i,)); q("DELETE FROM memories WHERE id=?", (i,))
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

CT.update({".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav", ".flac": "audio/flac", ".aac": "audio/aac", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm"})
MAX_AUDIO = 15 * 1024 * 1024
MAX_VIDEO = 15 * 1024 * 1024
MAX_VIDEO_OPEN = 50 * 1024 * 1024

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
async def add_track(title: str = Form(..., min_length=1, max_length=100), artist: str = Form("", max_length=100), chapter_id: int = Form(0),
                    link: str = Form("", max_length=300), source_type: str = Form("", max_length=20), external_id: str = Form("", max_length=100),
                    thumb_url: str = Form("", max_length=500), playlist_name: str = Form("Nhạc của lớp", max_length=60),
                    in_playlist: int = Form(1), audio: UploadFile | None = File(None), cover: UploadFile | None = File(None), _=Depends(admin)):
    if link and not link.startswith("https://"): raise HTTPException(400, "Link phải bắt đầu bằng https://")
    a = c = None
    if audio and audio.filename:
        d = await audio.read(MAX_AUDIO + 1)
        if len(d) > MAX_AUDIO: raise HTTPException(413, "File nhạc tối đa 15 MB.")
        e = audio_ext(d)
        if not e: raise HTTPException(400, "Chỉ nhận MP3, WAV, M4A, AAC, OGG hoặc FLAC.")
        a = save_file(d, e)
    if cover and cover.filename:
        d = await cover.read(MAX_UPLOAD + 1)
        if len(d) > MAX_UPLOAD: raise HTTPException(413, "Ảnh bìa tối đa 6 MB.")
        e = next((x for m, x in MAGIC.items() if d.startswith(m)), None)
        if e == ".webp" and d[8:12] != b"WEBP": e = None
        if not e: raise HTTPException(400, "Ảnh bìa chỉ nhận JPG, PNG hoặc WebP.")
        c = save_file(d, e)
    st = (source_type or "").strip()
    eid = (external_id or "").strip()
    tu = (thumb_url or "").strip()
    if not st:
        yt = _yt_id(link)
        dr = _drive_id(link)
        if yt:
            st, eid = "youtube", yt
            if not tu: tu = f"https://i.ytimg.com/vi/{yt}/hqdefault.jpg"
        elif dr:
            st, eid = "drive", dr
        elif a:
            st = "upload"
        elif link:
            st = "external"
        else:
            st = "upload"
    q("INSERT INTO tracks(title,artist,chapter_id,audio,cover,link,source_type,external_id,thumb_url,in_playlist,playlist_name) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      (title, artist, chapter_id or None, a, c, link, st, eid, tu, 1 if in_playlist else 0, playlist_name.strip() or "Nhạc của lớp"))
    return {"ok": True}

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
    if "chapter_id" in b: sets.append("chapter_id=?"); vals.append(int(b["chapter_id"] or 0) or None)
    if sets: q(f"UPDATE memories SET {', '.join(sets)} WHERE id=?", (*vals, i))
    return {"ok": True}

def _tok_ok(t, prefix=""):
    return bool(t) and bool(q("SELECT 1 FROM sessions WHERE token=? AND expires>?", (hashlib.sha256((prefix + t).encode()).hexdigest(), time.time()), one=True))

def is_admin(request): return _tok_ok(_admin_token(request)) or _tok_ok(request.query_params.get("t"))
def is_member(request): return is_admin(request) or _tok_ok(request.cookies.get("mem") or request.headers.get("x-member-token") or request.query_params.get("t"), "m:")

class Unlock(BaseModel): code: str = Field("", max_length=100)

@app.post("/api/unlock")
def unlock(b: Unlock, request: Request, res: Response):
    limit("unlock:" + request.client.host, 6, 300)
    row = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    if not (row and row["v"] and check_pw(b.code.strip(), row["v"])): raise HTTPException(401, "Mã lớp chưa đúng.")
    t = secrets.token_urlsafe(32)
    q("INSERT INTO sessions VALUES(?,?)", (hashlib.sha256(("m:" + t).encode()).hexdigest(), time.time() + 30 * 86400))
    res.set_cookie("mem", t, **_ck(30)); return {"ok": True, "token": t}

@app.post("/api/lock")
def lock_room(request: Request, res: Response):
    t = request.headers.get("x-member-token") or request.cookies.get("mem")
    if t: q("DELETE FROM sessions WHERE token=?", (hashlib.sha256(("m:" + t).encode()).hexdigest(),))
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
    pls = q("SELECT memory_id, slot_id, ord, focal_x, focal_y, zoom FROM photo_placements ORDER BY ord ASC, id DESC")
    by_mem = {}
    for p in pls:
        by_mem.setdefault(p["memory_id"], []).append({k: p[k] for k in ("slot_id", "ord", "focal_x", "focal_y", "zoom")})
    for m in mems:
        m["placements"] = by_mem.get(m["id"], [])
    return {"memories": mems, "stories": q("SELECT * FROM stories WHERE secret=1 ORDER BY id DESC")}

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
    _patch("tracks", i, b, {"title": 100, "artist": 100, "link": 300, "playlist_name": 60})
    if b.get("ord") not in (None, ""): q("UPDATE tracks SET ord=? WHERE id=?", (max(0, int(b["ord"])), i))
    if "in_playlist" in b: q("UPDATE tracks SET in_playlist=? WHERE id=?", (1 if b["in_playlist"] else 0, i))
    return {"ok": True}

@app.post("/api/admin/tracks/reorder")
def reorder_tracks(b: ReorderIdsIn, _=Depends(admin)):
    for idx, tid in enumerate(b.ids, start=1):
        q("UPDATE tracks SET ord=? WHERE id=?", (idx, int(tid)))
    return {"ok": True, "count": len(b.ids)}

@app.post("/api/admin/youtube-api-key")
def set_yt_api_key(b: dict, _=Depends(admin)):
    k = str(b.get("api_key") or "").strip()[:120]
    q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", ("youtube_api_key", k))
    return {"ok": True, "has_youtube_key": bool(k)}

BACKUP_TABLES = ("members", "memories", "guestbook", "capsules", "settings", "stories", "chapters", "tracks", "photo_placements")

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
    ids = list(dict.fromkeys(x for x in re.split(r"[,\s]+", v or "") if x.isdigit()))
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

# Hai chế độ chạy, chọn bằng biến môi trường SERVE_WEB:
#   (mặc định) chỉ là API: dữ liệu, ảnh, quản trị. Trang web nằm ở nơi khác (Firebase) nên trang "/" của backend KHÔNG phải trang chủ.
#   SERVE_WEB=1: "tất cả trong một", backend phục vụ luôn thư mục frontend (dùng khi chạy thử trên máy hoặc chỉ có một máy chủ).
SERVE_WEB = os.getenv("SERVE_WEB") == "1"
WEB_URL = os.getenv("WEB_URL", "").rstrip("/")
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

CROSS = os.getenv("CROSS_SITE") == "1"   # web (Firebase...) và backend (Render) ở hai địa chỉ khác nhau
def _ck(days): return dict(httponly=True, samesite="none" if CROSS else "lax", secure=SECURE or CROSS, max_age=days * 86400)
ORIGINS = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
if ORIGINS:
    from starlette.middleware.cors import CORSMiddleware
    app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                       allow_headers=["Content-Type", "Authorization", "X-Requested-With", "X-Member-Token", "X-Google-Token"], expose_headers=["Content-Range", "Accept-Ranges"])

class PwChange(BaseModel): old: str = Field("", max_length=100); new: str = Field("", max_length=100)

@app.post("/api/admin/password")
def change_pw(b: PwChange, request: Request, _=Depends(admin)):
    limit("pw:" + request.client.host, 6, 300)
    u = q("SELECT id,pw FROM users WHERE username='admin'", one=True)
    if not (u and check_pw(b.old, u["pw"])): raise HTTPException(401, "Mật khẩu hiện tại chưa đúng.")
    if len(b.new) < 8: raise HTTPException(400, "Mật khẩu mới cần ít nhất 8 ký tự.")
    q("UPDATE users SET pw=? WHERE id=?", (hash_pw(b.new), u["id"])); return {"ok": True}

def _cnt(sql): return (q(sql, one=True) or {}).get("n") or 0

@app.get("/api/admin/stats")
def admin_stats(_=Depends(admin)):
    code = q("SELECT v FROM settings WHERE k='member_code'", one=True)
    return {"memories": _cnt("SELECT COUNT(*) AS n FROM memories"), "secret": _cnt("SELECT COUNT(*) AS n FROM memories WHERE secret=1"),
            "no_thumb": _cnt("SELECT COUNT(*) AS n FROM memories WHERE thumb IS NULL OR thumb=''"), "videos": _cnt("SELECT COUNT(*) AS n FROM memories WHERE video IS NOT NULL AND video<>''"),
            "members": _cnt("SELECT COUNT(*) AS n FROM members"), "chapters": _cnt("SELECT COUNT(*) AS n FROM chapters"), "stories": _cnt("SELECT COUNT(*) AS n FROM stories"),
            "tracks": _cnt("SELECT COUNT(*) AS n FROM tracks"), "capsules": _cnt("SELECT COUNT(*) AS n FROM capsules"),
            "guest": _cnt("SELECT COUNT(*) AS n FROM guestbook WHERE approved=1"), "guest_pending": _cnt("SELECT COUNT(*) AS n FROM guestbook WHERE approved=0"),
            "subs": _cnt("SELECT COUNT(*) AS n FROM submissions WHERE status='pending'"), "files": _cnt("SELECT COUNT(*) AS n FROM files"),
            "bytes": int(_cnt("SELECT COALESCE(SUM(length(data)),0) AS n FROM files")), "has_code": bool(code and code["v"]), "google_client_id": _google_client_id(), "has_youtube_key": bool(_yt_api_key()), "db": "postgres" if PG else "sqlite"}

def _refs():
    r = {}
    for t, cols in (("memories", ("file", "video", "thumb")), ("members", ("photo",)), ("tracks", ("audio", "cover")), ("submissions", ("file", "thumb", "video"))):
        for row in q(f"SELECT {','.join(cols)} FROM {t}"):
            for c in cols:
                if row.get(c): r.setdefault(row[c], []).append(t)
    return r

@app.get("/api/admin/files")
def admin_files(_=Depends(admin)):   # quản trị tệp: mọi ảnh/video/nhạc đang lưu, dung lượng, nơi dùng, tệp mồ côi
    refs = _refs(); rows = q("SELECT name,ctype,secret,length(data) AS size FROM files ORDER BY size DESC")
    for r in rows: r["size"] = int(r["size"] or 0); r["used"] = refs.get(r["name"], []); r["orphan"] = not r["used"]
    return {"files": rows, "total": sum(r["size"] for r in rows)}

@app.post("/api/admin/files/clean")
def clean_files(_=Depends(admin)):
    refs, n = _refs(), 0
    for r in q("SELECT name FROM files"):
        if r["name"] not in refs: q("DELETE FROM files WHERE name=?", (r["name"],)); n += 1
    return {"ok": True, "deleted": n}

@app.delete("/api/admin/files/{name}")
def delete_file(name: str, _=Depends(admin)):
    if not re.fullmatch(r"[0-9a-f]{32}\.[a-z0-9]{2,5}", name): raise HTTPException(400, "Tên tệp không hợp lệ.")
    if name in _refs(): raise HTTPException(400, "Tệp đang được dùng, hãy xóa nội dung dùng nó trước.")
    q("DELETE FROM files WHERE name=?", (name,)); return {"ok": True}

class Bulk(BaseModel):
    ids: list[int]; action: str; value: str = ""

class Ids(BaseModel):
    ids: list[int]

@app.post("/api/memories/bulk")
def bulk_memories(b: Bulk, _=Depends(admin)):   # thao tác hàng loạt cho nhiều ảnh cùng lúc
    ids = b.ids[:500]
    if not ids: return {"ok": True, "n": 0}
    ph, a = ",".join("?" * len(ids)), b.action
    rows = q(f"SELECT id,file,video,thumb,tags FROM memories WHERE id IN ({ph})", tuple(ids))
    if a == "delete":
        for m in rows:
            for k in ("file", "video", "thumb"): drop_file(m.get(k))
        q(f"DELETE FROM photo_placements WHERE memory_id IN ({ph})", tuple(ids))
        q(f"DELETE FROM memories WHERE id IN ({ph})", tuple(ids))
    elif a in ("feature", "unfeature"): q(f"UPDATE memories SET featured=? WHERE id IN ({ph})", (1 if a == "feature" else 0, *ids))
    elif a in ("secret", "public"):
        s = 1 if a == "secret" else 0
        for m in rows:
            for k in ("file", "video", "thumb"):
                if m.get(k): q("UPDATE files SET secret=? WHERE name=?", (s, m[k]))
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
        for m in rows:
            have = [x for x in (m.get("tags") or "").split(",") if x]
            q("UPDATE memories SET tags=? WHERE id=?", (_tags(",".join(have + [x for x in b.value.split(",") if x])), m["id"]))
    else: raise HTTPException(400, "Thao tác không hợp lệ.")
    return {"ok": True, "n": len(ids)}

@app.post("/api/memories/reorder")
def reorder_memories(b: Ids, _=Depends(admin)):
    for n, i in enumerate(b.ids[:3000], 1): q("UPDATE memories SET ord=? WHERE id=?", (n, i))
    return {"ok": True}

@app.get("/api/admin/capsules")
def admin_capsules(_=Depends(admin)): return q("SELECT id,name,text,open_at,created FROM capsules ORDER BY open_at")

@app.delete("/api/capsules/{i}")
def del_capsule(i: int, _=Depends(admin)): q("DELETE FROM capsules WHERE id=?", (i,)); return {"ok": True}

@app.get("/api/admin/guestbook")
def admin_guestbook(_=Depends(admin)): return q("SELECT id,name,text,approved,created FROM guestbook ORDER BY approved, id DESC")

@app.patch("/api/stories/{i}")
def edit_story(i: int, b: dict, _=Depends(admin)):
    _patch("stories", i, b, {"text": 400, "author": 40})
    if b.get("kind") in ("quote", "story"): q("UPDATE stories SET kind=? WHERE id=?", (b["kind"], i))
    if "secret" in b: q("UPDATE stories SET secret=? WHERE id=?", (1 if b["secret"] else 0, i))
    return {"ok": True}

def _img_ext(d):
    e = next((x for mg, x in MAGIC.items() if d.startswith(mg)), None)
    return None if (e == ".webp" and d[8:12] != b"WEBP") else e

def _clean_proposed_placements(raw: str):
    if not raw or not raw.strip():
        return []
    try:
        items = json.loads(raw)
    except Exception:
        raise HTTPException(400, "Đề xuất vị trí ảnh không hợp lệ.")
    if not isinstance(items, list):
        raise HTTPException(400, "Đề xuất vị trí ảnh không hợp lệ.")
    smap = _slots_map()
    out = []
    seen = set()
    for idx, p in enumerate(items[:10]):
        if not isinstance(p, dict): continue
        sid = str(p.get("slot_id") or "")
        slot = smap.get(sid)
        if not slot or not slot.get("allow_public", True) or sid in seen:
            continue
        seen.add(sid)
        out.append({
            "slot_id": sid,
            "ord": max(0, min(99, int(p.get("ord") or idx))),
            "focal_x": max(0.0, min(100.0, float(p.get("focal_x") if p.get("focal_x") is not None else 50.0))),
            "focal_y": max(0.0, min(100.0, float(p.get("focal_y") if p.get("focal_y") is not None else 50.0))),
            "zoom": max(1.0, min(3.0, float(p.get("zoom") if p.get("zoom") is not None else 1.0))),
        })
    return out

@app.post("/api/submit")
async def submit(request: Request, name: str = Form(..., min_length=1, max_length=40), kind: str = Form("photo", pattern="^(photo|story)$"),
                 title: str = Form("", max_length=80), caption: str = Form("", max_length=200), text: str = Form("", max_length=400), year: int = Form(0),
                 proposed_placements: str = Form("", max_length=4000),
                 file: UploadFile | None = File(None), thumb: UploadFile | None = File(None)):
    if not is_member(request): raise HTTPException(401, "Cần nhập mã lớp để đóng góp.")
    limit("sub:" + request.client.host, 12, 3600)
    f = th = None
    prop = _clean_proposed_placements(proposed_placements) if kind == "photo" else []
    if kind == "photo":
        if not (file and file.filename): raise HTTPException(400, "Hãy chọn một ảnh.")
        d = await file.read(MAX_UPLOAD + 1)
        if len(d) > MAX_UPLOAD: raise HTTPException(413, "Ảnh tối đa 6 MB.")
        e = _img_ext(d)
        if not e: raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
        if thumb and thumb.filename:
            t = await thumb.read(1024 * 1024 + 1); te = _img_ext(t)
            if te and len(t) <= 1024 * 1024: th = save_file(t, te, 1)
        f = save_file(d, e, 1)
    elif not text.strip(): raise HTTPException(400, "Hãy viết nội dung câu chuyện.")
    q("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,created,status,proposed_placements) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)",
      (kind, name.strip(), title.strip(), caption.strip(), year or None, text.strip(), f, th, time.time(), json.dumps(prop, ensure_ascii=False)))
    return {"ok": True}

# ==========================================================================
# GOOGLE AUTH & GỬI ẢNH TỰ DO (lưu vào submissions cho admin duyệt/sử dụng)
# ==========================================================================
class GoogleCred(BaseModel):
    credential: str = Field(..., min_length=20, max_length=4096)

class GoogleCid(BaseModel):
    client_id: str = Field("", max_length=200)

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
    return {
        "sub": str(info.get("sub") or ""),
        "email": email,
        "name": (info.get("name") or email.split("@")[0]).strip()[:60],
        "picture": (info.get("picture") or "").strip()[:300],
    }

@app.get("/api/auth/google/me")
def google_me(request: Request):
    u = _google_user(request)
    return {"client_id": _google_client_id(), "signed_in": bool(u), "user": u}

@app.post("/api/auth/google")
def google_login(b: GoogleCred, request: Request, res: Response):
    limit("gauth:" + request.client.host, 20, 300)
    cid = _google_client_id()
    if not cid:
        raise HTTPException(503, "Quản trị viên chưa cấu hình Google Client ID.")
    u = _verify_google_id_token(b.credential, cid)
    t = secrets.token_urlsafe(32)
    h = hashlib.sha256(("g:" + t).encode()).hexdigest()
    q("DELETE FROM google_sessions WHERE expires<=?", (time.time(),))
    q("INSERT INTO google_sessions(token,sub,email,name,picture,expires) VALUES(?,?,?,?,?,?)",
      (h, u["sub"], u["email"], u["name"], u["picture"], time.time() + 30 * 86400))
    res.set_cookie("gsid", t, **_ck(30))
    return {"ok": True, "token": t, "user": u}

@app.post("/api/auth/google/logout")
def google_logout(request: Request, res: Response):
    t = _google_token(request)
    if t:
        q("DELETE FROM google_sessions WHERE token=?", (hashlib.sha256(("g:" + t).encode()).hexdigest(),))
    res.delete_cookie("gsid")
    return {"ok": True}

@app.post("/api/admin/google-client-id")
def set_google_client_id(b: GoogleCid, _=Depends(admin)):
    cid = b.client_id.strip()
    q("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", ("google_client_id", cid))
    return {"ok": True, "client_id": cid}

@app.post("/api/open-upload")
async def open_upload(request: Request, caption: str = Form("", max_length=300),
                      file: UploadFile | None = File(None), thumb: UploadFile | None = File(None)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi ảnh.")
    limit("openup:" + u["email"], 30, 3600)
    if not (file and file.filename):
        raise HTTPException(400, "Hãy chọn một ảnh.")
    d = await file.read(MAX_UPLOAD + 1)
    if len(d) > MAX_UPLOAD:
        raise HTTPException(413, "Ảnh tối đa 6 MB.")
    e = _img_ext(d)
    if not e:
        raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.")
    th = None
    if thumb and thumb.filename:
        t_bytes = await thumb.read(1024 * 1024 + 1); te = _img_ext(t_bytes)
        if te and len(t_bytes) <= 1024 * 1024:
            th = save_file(t_bytes, te, 1)
    f = save_file(d, e, 1)
    now = time.time()
    q("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,created,status,proposed_placements,uploader_email) VALUES('photo',?,'',?,NULL,'',?,?,?,'pending','[]',?)",
      (u["name"], caption.strip(), f, th, now, u["email"]))
    row = q("SELECT MAX(id) AS id FROM submissions WHERE uploader_email=?", (u["email"],), one=True)
    return {"ok": True, "id": row["id"] if row else None, "file": f, "thumb": th, "caption": caption.strip(), "created": now}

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
    safe = re.sub(r"[^a-f0-9]", "", uid or "")
    return _CHUNK_DIR / (safe + ".json")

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
        raise HTTPException(413, "Video gửi trực tiếp tối đa 50 MB (hãy bật nén video hoặc dùng Firebase Storage).")
    if b.media_hash:
        dup = q("SELECT id FROM submissions WHERE uploader_email=? AND media_hash=? AND status='pending'", (u["email"], b.media_hash), one=True)
        if dup:
            return {"duplicate": True, "id": dup["id"], "detail": "Tệp này đã được bạn gửi trước đó."}
    uid = uuid.uuid4().hex
    p = _CHUNK_DIR / (uid + ".part")
    p.write_bytes(b"")
    _write_chunk_meta(uid, {
        "email": u["email"], "kind": b.kind, "filename": b.filename,
        "total_size": b.total_size, "media_hash": b.media_hash, "path": str(p), "created": time.time(),
    })
    return {"ok": True, "upload_id": uid, "chunk_size": 2 * 1024 * 1024}

@app.post("/api/open-upload/chunk")
async def open_upload_chunk(request: Request, upload_id: str = Form(..., max_length=64), offset: int = Form(0, ge=0),
                            chunk: UploadFile = File(...)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google.")
    meta = _read_chunk_meta(upload_id)
    if not meta or meta["email"] != u["email"] or not Path(meta["path"]).is_file():
        raise HTTPException(404, "Phiên tải lên không tồn tại hoặc đã hết hạn.")
    data = await chunk.read(3 * 1024 * 1024)
    if offset + len(data) > meta["total_size"] + 1024:
        raise HTTPException(413, "Dữ liệu vượt quá kích thước đã khai báo.")
    with open(meta["path"], "r+b") as fh:
        fh.seek(offset)
        fh.write(data)
    meta["created"] = time.time()
    _write_chunk_meta(upload_id, meta)
    return {"ok": True, "received": offset + len(data)}

@app.post("/api/open-upload/complete")
async def open_upload_complete(request: Request, upload_id: str = Form(..., max_length=64),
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
        tb = await thumb.read(1024 * 1024 + 1); te = _img_ext(tb)
        if te and len(tb) <= 1024 * 1024:
            th = save_file(tb, te, 1)
    f = v = ""
    if kind == "video":
        if len(raw) > MAX_VIDEO_OPEN:
            raise HTTPException(413, "Video tối đa 50 MB.")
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
    now = time.time()
    dur = max(0.0, min(7200.0, float(duration or 0.0)))
    q("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,video,duration,created,status,proposed_placements,uploader_email,media_hash) VALUES(?,?,'',?,NULL,'',?,?,?,?,?,'pending','[]',?,?)",
      (kind, u["name"], caption.strip(), f, th, v, dur, now, u["email"], meta["media_hash"]))
    row = q("SELECT MAX(id) AS id FROM submissions WHERE uploader_email=?", (u["email"],), one=True)
    return {"ok": True, "id": row["id"] if row else None, "kind": kind, "file": f, "thumb": th, "video": v, "duration": dur, "caption": caption.strip(), "created": now}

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
    q("INSERT INTO submissions(kind,name,title,caption,year,text,file,thumb,video,duration,storage_url,thumb_url,created,status,proposed_placements,uploader_email,media_hash) VALUES(?,?,'',?,NULL,'','','','',?,?,?,?,?,'pending','[]',?,?)",
      (b.kind, u["name"], b.caption.strip(), b.duration, b.storage_url, b.thumb_url, now, u["email"], b.media_hash))
    row = q("SELECT MAX(id) AS id FROM submissions WHERE uploader_email=?", (u["email"],), one=True)
    return {"ok": True, "id": row["id"] if row else None, "kind": b.kind, "storage_url": b.storage_url, "thumb_url": b.thumb_url, "duration": b.duration, "caption": b.caption.strip(), "created": now}

# ==========================================================================
# YOUTUBE SEARCH / RESOLVE, GOOGLE DRIVE RESOLVE & COMMUNITY SUBMISSIONS
# ==========================================================================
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
def youtube_search(q_str: str = "", request: Request = None):
    q_clean = (q_str or (request.query_params.get("q") if request else "") or "").strip()
    if not q_clean or len(q_clean) > 120:
        return {"configured": bool(_yt_api_key()), "items": []}
    key = _yt_api_key()
    if not key:
        return {"configured": False, "items": [], "message": "Quản trị viên chưa cấu hình YOUTUBE_DATA_API_KEY — bạn có thể dán trực tiếp link YouTube bên dưới."}
    ck = q_clean.lower()
    cached = _YT_SEARCH_CACHE.get(ck)
    if cached and (time.time() - cached[0]) < 600:
        return {"configured": True, "cached": True, "items": cached[1]}
    if request: limit("ytsearch:" + request.client.host, 20, 300)
    params = urllib.parse.urlencode({
        "part": "snippet", "type": "video", "videoEmbeddable": "true",
        "maxResults": "8", "q": q_clean, "key": key,
    })
    url = "https://www.googleapis.com/youtube/v3/search?" + params
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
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
        items.append({
            "video_id": vid,
            "url": f"https://www.youtube.com/watch?v={vid}",
            "title": _html.unescape(sn.get("title") or "")[:120],
            "channel": _html.unescape(sn.get("channelTitle") or "")[:100],
            "thumbnail": th,
        })
    if len(_YT_SEARCH_CACHE) > 80: _YT_SEARCH_CACHE.clear()
    _YT_SEARCH_CACHE[ck] = (time.time(), items)
    return {"configured": True, "items": items}

@app.post("/api/youtube/resolve")
def youtube_resolve(b: dict, request: Request):
    limit("ytres:" + request.client.host, 30, 300)
    url = str(b.get("url") or "").strip()
    vid = _yt_id(url)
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
    url = str(b.get("url") or "").strip()
    fid = _drive_id(url)
    if not fid:
        raise HTTPException(400, "Link Google Drive không hợp lệ (cần dạng drive.google.com/file/d/...).")
    return {
        "ok": True,
        "file_id": fid,
        "url": f"https://drive.google.com/file/d/{fid}/view",
        "preview_url": f"https://drive.google.com/file/d/{fid}/preview",
        "thumbnail": f"https://drive.google.com/thumbnail?id={fid}&sz=w800",
        "note": "Hãy đảm bảo tệp trên Drive đã bật quyền: Bất kỳ ai có đường liên kết đều có thể xem.",
    }

@app.post("/api/open-upload/submit-link")
def open_upload_submit_link(b: LinkSubmitIn, request: Request):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi nội dung.")
    limit("openup_link:" + u["email"], 30, 3600)
    url = b.source_url.strip()
    if not url.startswith("https://"):
        raise HTTPException(400, "Liên kết phải bắt đầu bằng https://")
    eid = b.external_id.strip()
    tu = b.thumb_url.strip()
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
    q("INSERT INTO submissions(kind,name,title,artist,caption,year,text,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,status,proposed_placements,uploader_email) VALUES(?,?,?,?,?,NULL,'','','','','',?,?,?,?,?,?,'pending','[]',?)",
      (b.kind, u["name"], b.title.strip(), b.artist.strip(), b.caption.strip(), b.duration, url, tu, b.source_type, eid, now, u["email"]))
    row = q("SELECT MAX(id) AS id FROM submissions WHERE uploader_email=?", (u["email"],), one=True)
    return {"ok": True, "id": row["id"] if row else None, "kind": b.kind, "source_type": b.source_type, "created": now}

@app.post("/api/open-upload/submit-audio")
async def open_upload_submit_audio(request: Request, title: str = Form(..., min_length=1, max_length=120),
                                   artist: str = Form("", max_length=100), caption: str = Form("", max_length=300),
                                   duration: float = Form(0.0), audio: UploadFile = File(...)):
    u = _google_user(request)
    if not u:
        raise HTTPException(401, "Vui lòng đăng nhập bằng Google để gửi file nhạc.")
    limit("openup_audio:" + u["email"], 15, 3600)
    d = await audio.read(MAX_AUDIO + 1)
    if len(d) > MAX_AUDIO:
        raise HTTPException(413, "File nhạc tối đa 15 MB.")
    e = audio_ext(d)
    if not e:
        raise HTTPException(400, "Chỉ nhận file âm thanh MP3, WAV, M4A, AAC, OGG hoặc FLAC.")
    af = save_file(d, e, 1)
    now = time.time()
    q("INSERT INTO submissions(kind,name,title,artist,caption,year,text,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,status,proposed_placements,uploader_email) VALUES('music',?,?,?,?,NULL,'','','','',?,?,'','','upload','',?,'pending','[]',?)",
      (u["name"], title.strip(), artist.strip(), caption.strip(), af, max(0.0, float(duration or 0.0)), now, u["email"]))
    row = q("SELECT MAX(id) AS id FROM submissions WHERE uploader_email=?", (u["email"],), one=True)
    return {"ok": True, "id": row["id"] if row else None, "kind": "music", "audio": af, "created": now}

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
    for k in ("file", "thumb", "video", "audio"):
        drop_file(s.get(k))
    q("DELETE FROM submissions WHERE id=?", (i,))
    return {"ok": True}

@app.get("/api/admin/submissions")
def admin_subs(_=Depends(admin)):
    rows = q("SELECT id,kind,name,title,artist,caption,year,text,file,thumb,video,audio,duration,storage_url,thumb_url,source_type,external_id,created,proposed_placements,uploader_email FROM submissions WHERE status='pending' ORDER BY id")
    for r in rows:
        try: r["proposed_placements"] = json.loads(r.get("proposed_placements") or "[]")
        except Exception: r["proposed_placements"] = []
    return rows

@app.post("/api/admin/submissions/{i}/approve")
async def approve_sub(i: int, request: Request, _=Depends(admin)):
    s = q("SELECT * FROM submissions WHERE id=?", (i,), one=True)
    if not s or s["status"] != "pending": raise HTTPException(404, "Không tìm thấy đóng góp đang chờ.")
    body = None
    try:
        raw = await request.body()
        if raw: body = json.loads(raw)
    except Exception:
        body = None
    b = body if isinstance(body, dict) else {}
    ed_title = (str(b.get("title") or "").strip() or s.get("title") or "").strip()
    ed_artist = (str(b.get("artist") or "").strip() or s.get("artist") or "").strip()
    ed_cap = (str(b.get("caption")).strip() if "caption" in b and b.get("caption") is not None else (s.get("caption") or "")).strip()

    if s["kind"] == "music":
        if s.get("audio"): q("UPDATE files SET secret=0 WHERE name=?", (s["audio"],))
        if s.get("thumb"): q("UPDATE files SET secret=0 WHERE name=?", (s["thumb"],))
        in_pl = 1 if b.get("in_playlist", True) else 0
        pl_name = str(b.get("playlist_name") or "Nhạc của lớp").strip()[:60] or "Nhạc của lớp"
        q("INSERT INTO tracks(title,artist,audio,cover,link,source_type,external_id,thumb_url,duration,in_playlist,playlist_name,submitted_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
          (ed_title or ("Bài hát từ " + s["name"]), ed_artist or s["name"], s.get("audio") or None, s.get("thumb") or None,
           s.get("storage_url") or "", s.get("source_type") or ("upload" if s.get("audio") else "external"),
           s.get("external_id") or "", s.get("thumb_url") or "", float(s.get("duration") or 0.0), in_pl, pl_name, s["name"]))
    elif s["kind"] in ("photo", "video"):
        for nm in (s.get("file"), s.get("thumb"), s.get("video")):
            if nm: q("UPDATE files SET secret=0 WHERE name=?", (nm,))
        st_type = s.get("source_type") or "upload"
        file_ref = s.get("file") or s.get("thumb_url") or s.get("storage_url") or ""
        if s["kind"] == "photo" and st_type == "drive" and s.get("thumb_url"):
            file_ref = s["thumb_url"]
        elif s["kind"] == "photo" and s.get("storage_url") and not s.get("file"):
            file_ref = s["storage_url"]
        thumb_ref = s.get("thumb") or s.get("thumb_url") or None
        vid_ref = (s.get("video") or s.get("storage_url") or None) if s["kind"] == "video" else None
        if s["kind"] == "video" and not file_ref:
            file_ref = thumb_ref or ""
        lbl = "Video của " if s["kind"] == "video" else "Ảnh của "
        q("INSERT INTO memories(title,category,year,file,caption,thumb,video,duration,source_type,external_id,secret) VALUES(?,?,?,?,?,?,?,?,?,?,0)",
          (ed_title or lbl + s["name"], "Đóng góp", s["year"] or date.today().year, file_ref,
           (ed_cap + " · " if ed_cap else "") + "gửi bởi " + s["name"], thumb_ref, vid_ref, float(s.get("duration") or 0.0), st_type, s.get("external_id") or ""))
        mid_row = q("SELECT MAX(id) AS id FROM memories", one=True)
        mid = mid_row["id"] if mid_row else None
        if mid and s["kind"] == "photo":
            if "placements" in b:
                pls = _clean_proposed_placements(json.dumps(b.get("placements") or []))
            else:
                try: pls = json.loads(s.get("proposed_placements") or "[]")
                except Exception: pls = []
            smap = _slots_map()
            for p in pls:
                sid = p.get("slot_id")
                slot = smap.get(sid)
                if not slot: continue
                cap = max(1, int(slot.get("capacity") or 1))
                existing = q("SELECT id FROM photo_placements WHERE slot_id=? ORDER BY ord ASC, id DESC", (sid,))
                if len(existing) >= cap:
                    for old in existing[cap - 1:]:
                        q("DELETE FROM photo_placements WHERE id=?", (old["id"],))
                q("INSERT INTO photo_placements(memory_id,slot_id,ord,focal_x,focal_y,zoom) VALUES(?,?,?,?,?,?)",
                  (mid, sid, int(p.get("ord") or 0), float(p.get("focal_x") or 50), float(p.get("focal_y") or 50), float(p.get("zoom") or 1.0)))
    else:
        q("INSERT INTO stories(text,author,kind,secret) VALUES(?,?,?,0)", (s["text"], s["name"], "story"))
    q("UPDATE submissions SET status='approved' WHERE id=?", (i,))
    return {"ok": True}

@app.post("/api/admin/submissions/{i}/reject")
async def reject_sub(i: int, request: Request, _=Depends(admin)):
    reason = ""
    try:
        raw = await request.body()
        if raw: reason = str(json.loads(raw).get("reason") or "").strip()[:200]
    except Exception:
        pass
    s = q("SELECT file,thumb,video,audio FROM submissions WHERE id=?", (i,), one=True)
    if s:
        for k in ("file", "thumb", "video", "audio"): drop_file(s.get(k))
    q("UPDATE submissions SET status='rejected', reject_reason=?, file='', thumb='', video='', audio='' WHERE id=?", (reason, i))
    return {"ok": True}

@app.get("/healthz")
def healthz(): return {"ok": True}

@app.get("/uploads/{name}")
def get_upload(name: str, request: Request):
    r = q("SELECT data,ctype,secret FROM files WHERE name=?", (name,), one=True)
    if r and r.get("secret") and not is_member(request):
        u = _google_user(request)
        own = u and q("SELECT 1 FROM submissions WHERE uploader_email=? AND (file=? OR thumb=? OR video=? OR audio=?)", (u["email"], name, name, name, name), one=True)
        if not own:
            raise HTTPException(404, "Không tìm thấy tệp.")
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

if SERVE_WEB: app.mount("/", StaticFiles(directory=FRONT, html=True), name="front")

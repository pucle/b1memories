"""Copy toàn bộ bảng từ Postgres nguồn (Neon) sang Postgres đích (Supabase), giữ nguyên ID.

Cần:
  SOURCE_DATABASE_URL   Neon (pooled hoặc direct, có sslmode=require)
  DATABASE_URL          Supabase, ví dụ
    postgresql://postgres:MAT_KHAU@db.xxxx.supabase.co:5432/postgres?sslmode=require

Nếu đã đặt B2_KEY_ID / B2_APPLICATION_KEY: blob ảnh được đưa sang Backblaze, đích chỉ lưu metadata.
Không có B2: copy cả BYTEA sang Supabase (nặng mạng).
"""
import os, sys
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

TABLES = (
    "users", "sessions", "google_sessions", "settings", "members", "chapters", "memories",
    "photo_placements", "guestbook", "capsules", "stories", "story_comments", "tracks",
    "submissions", "yearbook_pages", "wiki_proposals", "wiki_audit_log", "files",
)


def ssl(url):
    url = (url or "").strip()
    if not url:
        return url
    if "sslmode=" not in url:
        url += ("&" if "?" in url else "?") + "sslmode=require"
    return url


src_url = ssl(os.getenv("SOURCE_DATABASE_URL", ""))
dst_url = ssl(os.getenv("DATABASE_URL", ""))
if not src_url:
    sys.exit("Đặt SOURCE_DATABASE_URL = chuỗi Neon hiện tại.")
if not dst_url:
    sys.exit("Đặt DATABASE_URL = chuỗi Supabase.")
if "[YOUR-DATABASE-PASSWORD]" in dst_url or "YOUR-DATABASE-PASSWORD" in dst_url:
    sys.exit("DATABASE_URL còn placeholder mật khẩu. Dán mật khẩu database từ Supabase (Project Settings > Database).")
if src_url.split("@")[-1] == dst_url.split("@")[-1]:
    sys.exit("Nguồn và đích giống nhau. Kiểm tra lại hai chuỗi kết nối.")

os.environ["DATABASE_URL"] = dst_url
import main
import b2_storage as b2

src_pool = ConnectionPool(
    src_url, min_size=1, max_size=2, open=False, check=ConnectionPool.check_connection,
    kwargs={"row_factory": dict_row, "autocommit": True, "prepare_threshold": None},
)


def src_q(sql, a=(), one=False):
    with src_pool.connection() as c:
        cur = c.execute(sql.replace("?", "%s"), a)
        rows = cur.fetchall() if cur.description else []
    return (rows[0] if rows else None) if one else rows


src_pool.open(wait=True, timeout=45)
main.pool.open(wait=True, timeout=45)
main.init_schema()
print("Đã tạo schema trên đích. B2:", "bật" if b2.enabled() else "tắt")

for t in TABLES:
    try:
        cols_rows = src_q(
            "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=? ORDER BY ordinal_position",
            (t,),
        )
    except Exception as e:
        print(f"{t}: bỏ (nguồn không có) {e}")
        continue
    if not cols_rows:
        print(f"{t}: không có trên nguồn")
        continue
    src_cols = [r["column_name"] for r in cols_rows]
    dest_cols = {r["column_name"] for r in main.q(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=?", (t,)
    )}
    cols = [c for c in src_cols if c in dest_cols]
    if not cols:
        print(f"{t}: không cột chung")
        continue
    n = 0
    if t == "files":
        meta_cols = [c for c in cols if c != "data"]
        names = src_q(f"SELECT {', '.join(meta_cols)} FROM files")
        for r in names:
            blob = None
            storage = r.get("storage") or "db"
            if storage != "b2":
                raw = src_q("SELECT data FROM files WHERE name=?", (r["name"],), one=True)
                blob = bytes(raw["data"]) if raw and raw.get("data") is not None else None
            if blob is not None and b2.enabled():
                b2.upload(r["name"], blob, r.get("ctype") or "application/octet-stream", r.get("secret") or 0)
                r = dict(r)
                r["data"] = None
                r["storage"] = "b2"
                r["size"] = r.get("size") or len(blob)
            else:
                r = dict(r)
                r["data"] = blob
                if "storage" in dest_cols and not r.get("storage"):
                    r["storage"] = "db"
                if "size" in dest_cols and not r.get("size") and blob is not None:
                    r["size"] = len(blob)
            use = [c for c in ("name", "data", "ctype", "secret", "size", "storage") if c in dest_cols]
            vals = tuple(r.get(c) for c in use)
            main.q(
                f"INSERT INTO files({','.join(use)}) VALUES({','.join('?' * len(use))}) ON CONFLICT DO NOTHING",
                vals,
            )
            n += 1
            if n % 20 == 0:
                print(f"  files {n}/{len(names)}")
        print(f"files: {n} tệp")
        continue

    rows = src_q(f"SELECT {', '.join(cols)} FROM {t}")
    for r in rows:
        vals = tuple(r.get(c) for c in cols)
        main.q(
            f"INSERT INTO {t}({','.join(cols)}) VALUES({','.join('?' * len(cols))}) ON CONFLICT DO NOTHING",
            vals,
        )
        n += 1
    if "id" in dest_cols:
        main.q(f"SELECT setval(pg_get_serial_sequence('{t}','id'), COALESCE((SELECT MAX(id) FROM {t}),1))")
    print(f"{t}: {len(rows)} dòng")

print("Xong. Đổi DATABASE_URL trên Render sang chuỗi Supabase (sslmode=require), giữ B2 nếu đã bật.")
src_pool.close()
main.pool.close()

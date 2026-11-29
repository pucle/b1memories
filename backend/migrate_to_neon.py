"""Chuyển dữ liệu từ SQLite cũ (class.db + uploads/) sang Neon.
Cách dùng (trong thư mục backend, đã đặt DATABASE_URL):  python migrate_to_neon.py [đường_dẫn/class.db]
"""
import os, sys, sqlite3
from pathlib import Path
if not os.getenv("DATABASE_URL"): sys.exit("Hãy đặt biến DATABASE_URL (chuỗi kết nối Neon) trước.")
import main

db = Path(sys.argv[1]) if len(sys.argv) > 1 else main.BASE / "class.db"
if not db.exists(): sys.exit(f"Không thấy file {db}")
src = sqlite3.connect(db); src.row_factory = sqlite3.Row
main.pool.open(wait=True, timeout=45); main.init_schema()
TABLES = ("users", "members", "memories", "guestbook", "capsules", "settings", "stories")
for t in TABLES:
    try: rows = [dict(r) for r in src.execute(f"SELECT * FROM {t}")]
    except sqlite3.OperationalError: continue
    for r in rows:
        cols = list(r)
        main.q(f"INSERT INTO {t}({','.join(cols)}) VALUES({','.join('?' * len(cols))}) ON CONFLICT DO NOTHING", tuple(r.values()))
    if t != "settings":
        main.q(f"SELECT setval(pg_get_serial_sequence('{t}','id'), COALESCE((SELECT MAX(id) FROM {t}),1))")
    print(f"{t}: {len(rows)} dòng")
n = 0
for f in (db.parent / "uploads").glob("*"):
    ext = f.suffix.lower()
    if ext in main.CT:
        main.q("INSERT INTO files(name,data,ctype) VALUES(?,?,?) ON CONFLICT DO NOTHING", (f.name, f.read_bytes(), main.CT[ext])); n += 1
print(f"ảnh: {n} file. Xong.")

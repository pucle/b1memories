"""Đưa blob ảnh/video/nhạc từ Neon/SQLite sang Backblaze B2, giữ nguyên name (ID tệp) và mọi bảng khác.

Cần biến môi trường:
  DATABASE_URL          chuỗi Neon (bỏ trống = SQLite class.db)
  B2_KEY_ID
  B2_APPLICATION_KEY
  B2_BUCKET             mặc định b1memories
"""
import os, sys
import main
import b2_storage as b2

if not b2.enabled():
    sys.exit("Hãy đặt B2_KEY_ID và B2_APPLICATION_KEY trước.")
if main.PG:
    main.pool.open(wait=True, timeout=45)
main.init_schema()

rows = main.q("SELECT name,ctype,secret,storage FROM files")
print(f"Tổng {len(rows)} tệp. Bucket {b2.BUCKET}, prefix {b2.PREFIX!r}")
ok = skip = fail = 0
for r in rows:
    name = r["name"]
    if r.get("storage") == "b2":
        main.q("UPDATE files SET data=NULL WHERE name=? AND data IS NOT NULL", (name,))
        skip += 1
        continue
    blob_row = main.q("SELECT data FROM files WHERE name=?", (name,), one=True)
    blob = bytes(blob_row["data"]) if blob_row and blob_row.get("data") is not None else b""
    if not blob:
        print(f"bỏ trống: {name}")
        skip += 1
        continue
    try:
        b2.upload(name, blob, r.get("ctype") or "application/octet-stream", r.get("secret") or 0)
        main.q("UPDATE files SET data=NULL, size=?, storage='b2' WHERE name=?", (len(blob), name))
        ok += 1
        print(f"ok {ok}: {name} ({len(blob)} bytes)")
    except Exception as e:
        fail += 1
        print(f"lỗi {name}: {e}")
print(f"Xong. tải lên {ok}, bỏ qua {skip}, lỗi {fail}. ID tệp và các bảng Neon giữ nguyên.")

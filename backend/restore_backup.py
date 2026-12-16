"""Khôi phục từ file sao lưu (.zip tải ở Quản trị > Sao lưu).
Cách dùng (trong thư mục backend):  python restore_backup.py class-backup-2026-11-30.zip
Đặt DATABASE_URL nếu muốn khôi phục vào Neon; không đặt thì khôi phục vào SQLite."""
import json, re, sys, zipfile
import main

OK = set(main.BACKUP_TABLES)
z = zipfile.ZipFile(sys.argv[1]); data = json.loads(z.read("data.json"))
if main.PG: main.pool.open(wait=True, timeout=45)
main.init_schema()
for t, rows in data.items():
    if t == "files" or t not in OK: continue
    for r in rows:
        cols = list(r)
        if not all(re.fullmatch(r"[a-z_]+", c) for c in cols): sys.exit("File sao lưu không hợp lệ.")
        main.q(f"INSERT INTO {t}({','.join(cols)}) VALUES({','.join('?' * len(cols))}) ON CONFLICT DO NOTHING", tuple(r.values()))
    if main.PG and t != "settings" and rows:
        main.q(f"SELECT setval(pg_get_serial_sequence('{t}','id'), COALESCE((SELECT MAX(id) FROM {t}),1))")
    print(f"{t}: {len(rows)} dòng")
for f in data.get("files", []):
    try:
        raw = z.read("files/" + f["name"])
    except KeyError:
        print(f"thiếu files/{f['name']}"); continue
    main.put_file(f["name"], raw, f["ctype"], f.get("secret") or 0)
print(f"ảnh/video/nhạc: {len(data.get('files', []))} file. Xong.")

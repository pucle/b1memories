"""Lưu tệp trên Backblaze B2. Neon chỉ giữ metadata.

Ảnh công khai: trình duyệt tải thẳng từ B2 (prefix p/). Ảnh kín: prefix s/, máy chủ API đọc hộ.
Biến: B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET, B2_PREFIX.
"""
import base64, hashlib, json, os, threading, time, urllib.error, urllib.parse, urllib.request

KEY_ID = os.getenv("B2_KEY_ID", "").strip()
APP_KEY = os.getenv("B2_APPLICATION_KEY", "").strip()
BUCKET = os.getenv("B2_BUCKET", "b1memories").strip() or "b1memories"
PREFIX = os.getenv("B2_PREFIX", "class-web/").strip()
if PREFIX and not PREFIX.endswith("/"):
    PREFIX += "/"

_lock = threading.Lock()
_auth = None
_auth_at = 0.0
_bucket_id = None
_dl_token = None
_dl_token_at = 0.0


def enabled():
    return bool(KEY_ID and APP_KEY)


def key_for(name, secret=0):
    return PREFIX + ("s/" if secret else "p/") + str(name).lstrip("/")


def key_candidates(name, secret=None):
    n = str(name).lstrip("/")
    ordered = []
    if secret is None:
        ordered = [PREFIX + "p/" + n, PREFIX + "s/" + n, PREFIX + n]
    else:
        ordered = [key_for(n, secret), key_for(n, 0 if secret else 1), PREFIX + n]
    out, seen = [], set()
    for k in ordered:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def _json_req(url, token, body=None, timeout=60):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers={"Authorization": token, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        return json.loads(raw.decode()) if raw else {}


def authorize(force=False):
    global _auth, _auth_at, _bucket_id
    with _lock:
        if not force and _auth and (time.time() - _auth_at) < 20 * 3600 and _bucket_id:
            return _auth
        tok = base64.b64encode(f"{KEY_ID}:{APP_KEY}".encode()).decode()
        req = urllib.request.Request(
            "https://api.backblazeb2.com/b2api/v2/b2_authorize_account",
            headers={"Authorization": "Basic " + tok},
        )
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.loads(r.read().decode())
        buckets = _json_req(d["apiUrl"] + "/b2api/v2/b2_list_buckets", d["authorizationToken"], {"accountId": d["accountId"]})
        match = next((b for b in buckets.get("buckets", []) if b.get("bucketName") == BUCKET), None)
        if not match:
            raise RuntimeError(f"Không thấy bucket B2 tên {BUCKET}.")
        _bucket_id = match["bucketId"]
        _auth, _auth_at = d, time.time()
        return d


def _retry_auth(fn):
    try:
        return fn()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            authorize(True)
            return fn()
        raise


def ensure_cors():
    """Cho phép <img>/<audio> và fetch() từ web Firebase tải thẳng B2."""
    def _do():
        auth = authorize()
        _json_req(auth["apiUrl"] + "/b2api/v2/b2_update_bucket", auth["authorizationToken"], {
            "accountId": auth["accountId"],
            "bucketId": _bucket_id,
            "corsRules": [{
                "corsRuleName": "classWebDownload",
                "allowedOrigins": ["*"],
                "allowedOperations": ["s3_get", "s3_head"],
                "allowedHeaders": ["range", "authorization"],
                "exposeHeaders": ["content-range", "accept-ranges", "content-length", "content-type"],
                "maxAgeSeconds": 3600,
            }],
        })
    try:
        _retry_auth(_do)
    except Exception as e:
        print("B2 CORS:", e)


def download_auth_token():
    global _dl_token, _dl_token_at
    with _lock:
        if _dl_token and (time.time() - _dl_token_at) < 5 * 86400:
            return _dl_token
    def _do():
        auth = authorize()
        return _json_req(auth["apiUrl"] + "/b2api/v2/b2_get_download_authorization", auth["authorizationToken"], {
            "bucketId": _bucket_id,
            "fileNamePrefix": PREFIX + "p/",
            "validDurationInSeconds": 604800,
        })["authorizationToken"]
    tok = _retry_auth(_do)
    with _lock:
        _dl_token, _dl_token_at = tok, time.time()
    return tok


def public_url(name):
    auth = authorize()
    path = urllib.parse.quote(key_for(name, 0), safe="/")
    token = urllib.parse.quote(download_auth_token(), safe="")
    return f"{auth['downloadUrl']}/file/{urllib.parse.quote(BUCKET, safe='')}/{path}?Authorization={token}"


def upload(name, data, ctype="application/octet-stream", secret=0):
    key = key_for(name, secret)
    def _do():
        auth = authorize()
        up = _json_req(auth["apiUrl"] + "/b2api/v2/b2_get_upload_url", auth["authorizationToken"], {"bucketId": _bucket_id})
        sha = hashlib.sha1(data).hexdigest()
        headers = {
            "Authorization": up["authorizationToken"],
            "X-Bz-File-Name": urllib.parse.quote(key, safe=""),
            "Content-Type": ctype or "application/octet-stream",
            "X-Bz-Content-Sha1": sha,
            "Content-Length": str(len(data)),
        }
        req = urllib.request.Request(up["uploadUrl"], data=data, headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read().decode())
    out = _retry_auth(_do)
    for other in key_candidates(name, secret)[1:]:
        _delete_key(other)
    return out


def download(name, range_header=None, secret=None):
    last = (404, b"", {})
    for key in key_candidates(name, secret):
        def _do(k=key):
            auth = authorize()
            path = urllib.parse.quote(k, safe="/")
            url = f"{auth['downloadUrl']}/file/{urllib.parse.quote(BUCKET, safe='')}/{path}"
            headers = {"Authorization": auth["authorizationToken"]}
            if range_header:
                headers["Range"] = range_header
            req = urllib.request.Request(url, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=180) as r:
                    return r.status, r.read(), {h.lower(): v for h, v in r.headers.items()}
            except urllib.error.HTTPError as e:
                body = e.read() if e.fp else b""
                if e.code == 404:
                    return 404, b"", {}
                if e.code in (401, 403):
                    raise
                raise RuntimeError(f"B2 tải tệp lỗi {e.code}: {body[:200]!r}") from e
        status, payload, hdrs = _retry_auth(_do)
        if status != 404:
            return status, payload, hdrs
        last = (status, payload, hdrs)
    return last


def _delete_key(key):
    def _do():
        auth = authorize()
        start, start_id = key, None
        while True:
            body = {"bucketId": _bucket_id, "startFileName": start, "maxFileCount": 20, "prefix": key}
            if start_id:
                body["startFileId"] = start_id
            page = _json_req(auth["apiUrl"] + "/b2api/v2/b2_list_file_versions", auth["authorizationToken"], body)
            n = 0
            for f in page.get("files", []):
                if f.get("fileName") != key:
                    continue
                n += 1
                if f.get("fileId"):
                    _json_req(auth["apiUrl"] + "/b2api/v2/b2_delete_file_version", auth["authorizationToken"],
                              {"fileName": key, "fileId": f["fileId"]})
            nxt, nid = page.get("nextFileName"), page.get("nextFileId")
            if not n or not nxt:
                break
            start, start_id = nxt, nid
    try:
        _retry_auth(_do)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return
        raise


def delete(name, secret=None):
    for key in key_candidates(name, secret):
        _delete_key(key)


def rekey(name, old_secret, new_secret, ctype="application/octet-stream"):
    if int(bool(old_secret)) == int(bool(new_secret)):
        return
    status, data, _ = download(name, secret=old_secret)
    if status == 404 or not data:
        return
    upload(name, data, ctype, new_secret)

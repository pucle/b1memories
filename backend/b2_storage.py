"""Lưu tệp trên Backblaze B2. Neon chỉ giữ metadata.

Ảnh công khai: trình duyệt tải thẳng từ B2 (prefix p/).
Ảnh kín: prefix s/, trình duyệt tải thẳng từ B2 bằng URL ký có hạn ngắn (signed_url), máy chủ không phải đọc hộ.
Biến: B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET, B2_PREFIX.

Thay đổi so với bản cũ:
- upload() không còn liệt kê/xóa các khóa khác sau mỗi lần tải lên (trước đây tốn thêm 2 vòng gọi mạng mỗi tệp).
- Cache upload URL, tự thử lại khi B2 trả 408/5xx.
- rekey() dùng b2_copy_file phía B2 (không tải về rồi tải lên lại).
- delete() dừng ngay khi đã xóa đúng khóa.
- signed_url() cho tệp kín.
"""
import base64, hashlib, json, os, threading, time, urllib.error, urllib.parse, urllib.request

KEY_ID = os.getenv("B2_KEY_ID", "").strip()
APP_KEY = os.getenv("B2_APPLICATION_KEY", "").strip()
BUCKET = os.getenv("B2_BUCKET", "b1memories").strip() or "b1memories"
PREFIX = os.getenv("B2_PREFIX", "class-web/").strip()
if PREFIX and not PREFIX.endswith("/"):
    PREFIX += "/"

API_TIMEOUT = 30
XFER_TIMEOUT = 120

_lock = threading.Lock()
_auth = None
_auth_at = 0.0
_bucket_id = None
_dl_token = None
_dl_token_at = 0.0
_upload_urls = []          # [(uploadUrl, authToken)] dùng lại được nếu lần trước thành công
_signed = {}               # key -> (token, hết_hạn_cache)


def enabled():
    return bool(KEY_ID and APP_KEY)


def key_for(name, secret=0):
    return PREFIX + ("s/" if secret else "p/") + str(name).lstrip("/")


def key_candidates(name, secret=None):
    n = str(name).lstrip("/")
    if secret is None:
        ordered = [PREFIX + "p/" + n, PREFIX + "s/" + n, PREFIX + n]
    else:
        ordered = [key_for(n, secret), key_for(n, 0 if secret else 1), PREFIX + n]
    out, seen = [], set()
    for k in ordered:
        if k not in seen:
            seen.add(k)
            out.append(k)
    return out


def _json_req(url, token, body=None, timeout=API_TIMEOUT):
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
    with urllib.request.urlopen(req, timeout=API_TIMEOUT) as r:
        d = json.loads(r.read().decode())
    buckets = _json_req(d["apiUrl"] + "/b2api/v2/b2_list_buckets", d["authorizationToken"], {"accountId": d["accountId"]})
    match = next((b for b in buckets.get("buckets", []) if b.get("bucketName") == BUCKET), None)
    if not match:
        raise RuntimeError(f"Không thấy bucket B2 tên {BUCKET}.")
    with _lock:
        _bucket_id = match["bucketId"]
        _auth, _auth_at = d, time.time()
        _upload_urls.clear()
        _signed.clear()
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
    """Cho phép <img>/<audio>/<video> và fetch() từ web Firebase tải thẳng B2."""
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


# ---------- tải xuống / URL ----------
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


def signed_url(name, secret=1, ttl=600):
    """URL có hạn cho đúng một tệp (kể cả tệp kín). Chỉ gọi sau khi đã kiểm tra quyền."""
    key = key_for(name, secret)
    now = time.time()
    with _lock:
        hit = _signed.get(key)
        if hit and hit[1] > now:
            tok = hit[0]
        else:
            tok = None
    if tok is None:
        def _do():
            auth = authorize()
            return _json_req(auth["apiUrl"] + "/b2api/v2/b2_get_download_authorization", auth["authorizationToken"], {
                "bucketId": _bucket_id,
                "fileNamePrefix": key,
                "validDurationInSeconds": int(ttl),
            })["authorizationToken"]
        tok = _retry_auth(_do)
        with _lock:
            if len(_signed) > 2000:
                _signed.clear()
            _signed[key] = (tok, now + ttl * 0.6)
    auth = authorize()
    path = urllib.parse.quote(key, safe="/")
    return f"{auth['downloadUrl']}/file/{urllib.parse.quote(BUCKET, safe='')}/{path}?Authorization={urllib.parse.quote(tok, safe='')}"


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
                with urllib.request.urlopen(req, timeout=XFER_TIMEOUT) as r:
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


# ---------- tải lên ----------
def _upload_target():
    with _lock:
        if _upload_urls:
            return _upload_urls.pop()

    def _do():
        auth = authorize()
        return _json_req(auth["apiUrl"] + "/b2api/v2/b2_get_upload_url", auth["authorizationToken"], {"bucketId": _bucket_id})
    up = _retry_auth(_do)
    return up["uploadUrl"], up["authorizationToken"]


def upload(name, data, ctype="application/octet-stream", secret=0):
    key = key_for(name, secret)
    sha = hashlib.sha1(data).hexdigest()
    last = None
    for _ in range(4):
        url, tok = _upload_target()
        headers = {
            "Authorization": tok,
            "X-Bz-File-Name": urllib.parse.quote(key, safe=""),
            "Content-Type": ctype or "application/octet-stream",
            "X-Bz-Content-Sha1": sha,
            "Content-Length": str(len(data)),
        }
        req = urllib.request.Request(url, data=data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=XFER_TIMEOUT) as r:
                out = json.loads(r.read().decode())
            with _lock:
                if len(_upload_urls) < 8:
                    _upload_urls.append((url, tok))
            return out
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (401, 408, 429, 500, 502, 503, 504):   # URL hỏng/hết hạn: bỏ, xin URL mới rồi thử lại
                time.sleep(0.4)
                continue
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
            time.sleep(0.4)
            continue
    raise last if last else RuntimeError("B2 upload thất bại.")


# ---------- xóa / đổi khóa ----------
def _delete_key(key):
    """Xóa mọi phiên bản của đúng khóa này. Trả về số phiên bản đã xóa."""
    def _do():
        auth = authorize()
        deleted = 0
        start, start_id = key, None
        while True:
            body = {"bucketId": _bucket_id, "startFileName": start, "maxFileCount": 100, "prefix": key}
            if start_id:
                body["startFileId"] = start_id
            page = _json_req(auth["apiUrl"] + "/b2api/v2/b2_list_file_versions", auth["authorizationToken"], body)
            for f in page.get("files", []):
                if f.get("fileName") != key:
                    continue
                if f.get("fileId"):
                    _json_req(auth["apiUrl"] + "/b2api/v2/b2_delete_file_version", auth["authorizationToken"],
                              {"fileName": key, "fileId": f["fileId"]})
                    deleted += 1
            nxt, nid = page.get("nextFileName"), page.get("nextFileId")
            if not nxt or nxt != key:
                break
            start, start_id = nxt, nid
        return deleted
    try:
        return _retry_auth(_do)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 0
        raise


def delete(name, secret=None):
    """Xóa tệp: dừng ngay khi đã xóa được ở một khóa (tệp chỉ nằm ở một nơi)."""
    for key in key_candidates(name, secret):
        if _delete_key(key):
            return


def _file_id(key):
    def _do():
        auth = authorize()
        page = _json_req(auth["apiUrl"] + "/b2api/v2/b2_list_file_names", auth["authorizationToken"],
                         {"bucketId": _bucket_id, "startFileName": key, "prefix": key, "maxFileCount": 1})
        for f in page.get("files", []):
            if f.get("fileName") == key:
                return f.get("fileId")
        return None
    return _retry_auth(_do)


def rekey(name, old_secret, new_secret, ctype="application/octet-stream"):
    """Chuyển tệp giữa p/ và s/. Dùng b2_copy_file nên dữ liệu không đi qua máy chủ API."""
    if int(bool(old_secret)) == int(bool(new_secret)):
        return
    old_key, new_key = key_for(name, old_secret), key_for(name, new_secret)
    if _file_id(new_key):                       # đã chuyển từ lần trước, chỉ dọn bản cũ
        _delete_key(old_key)
        return
    src_key = fid = None
    for k in (old_key, PREFIX + str(name).lstrip("/")):
        fid = _file_id(k)
        if fid:
            src_key = k
            break
    if not fid:
        return
    try:
        def _do():
            auth = authorize()
            return _json_req(auth["apiUrl"] + "/b2api/v2/b2_copy_file", auth["authorizationToken"], {
                "sourceFileId": fid, "fileName": new_key,
                "destinationBucketId": _bucket_id, "metadataDirective": "COPY",
            }, timeout=XFER_TIMEOUT)
        _retry_auth(_do)
    except Exception:                           # dự phòng: tải về rồi tải lên
        status, data, _ = download(name, secret=old_secret)
        if status == 404 or not data:
            return
        upload(name, data, ctype, new_secret)
    _delete_key(src_key)
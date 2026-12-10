import os
import json
import time
import threading
from pathlib import Path

import urllib.request
from flask import Flask, jsonify, request, render_template

BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = BASE_DIR / "cache"
CACHE_DIR.mkdir(exist_ok=True)
INDEX_URL = "https://scp-data.tedivm.com/data/scp/items/index.json"
CONTENT_BASE = "https://scp-data.tedivm.com/data/scp/items/"
INDEX_CACHE = CACHE_DIR / "items_index.json"
INDEX_TTL = 24 * 3600

app = Flask(__name__, template_folder="templates", static_folder="static")

_lock = threading.Lock()
_index = None
_index_loaded_at = 0
_content_cache = {}
_content_lock = threading.Lock()


def _download(url):
    req = urllib.request.Request(url, headers={"User-Agent": "scp-site/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return resp.read()


def load_index(force=False):
    global _index, _index_loaded_at
    with _lock:
        now = time.time()
        if _index is not None and not force and (now - _index_loaded_at) < INDEX_TTL:
            return _index
        if not force and INDEX_CACHE.exists() and (now - INDEX_CACHE.stat().st_mtime) < INDEX_TTL:
            try:
                _index = json.loads(INDEX_CACHE.read_text(encoding="utf-8"))
                _index_loaded_at = INDEX_CACHE.stat().st_mtime
                return _index
            except Exception:
                pass
        data = _download(INDEX_URL)
        INDEX_CACHE.write_bytes(data)
        _index = json.loads(data)
        _index_loaded_at = time.time()
        return _index


def load_content(filename):
    with _content_lock:
        if filename in _content_cache:
            return _content_cache[filename]
    path = CACHE_DIR / filename
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            with _content_lock:
                _content_cache[filename] = data
            return data
        except Exception:
            pass
    data = json.loads(_download(CONTENT_BASE + filename))
    (CACHE_DIR / filename).write_text(json.dumps(data), encoding="utf-8")
    with _content_lock:
        _content_cache[filename] = data
    return data


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/items")
def api_items():
    idx = load_index()
    q = (request.args.get("q") or "").strip().lower()
    sort = request.args.get("sort", "number")
    order = request.args.get("order", "asc")
    try:
        page = max(1, int(request.args.get("page", 1)))
    except ValueError:
        page = 1
    try:
        per_page = min(100, max(1, int(request.args.get("per_page", 24))))
    except ValueError:
        per_page = 24
    series_filter = request.args.get("series")

    items = []
    for link, meta in idx.items():
        if q:
            hay = (meta.get("title", "") + " " + meta.get("scp", "") + " " + " ".join(meta.get("tags", []))).lower()
            if q not in hay:
                continue
        if series_filter and meta.get("series") != series_filter:
            continue
        items.append(meta)

    def key_fn(m):
        if sort == "date":
            return m.get("created_at") or ""
        if sort == "name":
            return (m.get("title") or m.get("scp") or "").lower()
        return m.get("scp_number", 0)

    reverse = order == "desc"
    items.sort(key=key_fn, reverse=reverse)

    total = len(items)
    start = (page - 1) * per_page
    end = start + per_page
    page_items = items[start:end]

    out = []
    for m in page_items:
        out.append({
            "link": m.get("link"),
            "scp": m.get("scp"),
            "title": m.get("title"),
            "scp_number": m.get("scp_number"),
            "series": m.get("series"),
            "rating": m.get("rating"),
            "created_at": m.get("created_at"),
            "created_by": m.get("created_by"),
            "tags": m.get("tags", []),
            "images": m.get("images", []),
            "content_file": m.get("content_file"),
        })

    return jsonify({
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": (total + per_page - 1) // per_page,
        "items": out,
    })


@app.route("/api/item/<path:link>")
def api_item(link):
    idx = load_index()
    meta = idx.get(link)
    if not meta:
        for k, v in idx.items():
            if k.lower() == link.lower():
                meta = v
                link = k
                break
    if not meta:
        return jsonify({"error": "not found"}), 404

    content = {}
    cf = meta.get("content_file")
    if cf:
        try:
            cdata = load_content(cf)
            content = cdata.get(link, {}) or {}
            if not content:
                for k, v in cdata.items():
                    if k.lower() == link.lower():
                        content = v
                        break
        except Exception as e:
            content = {"error": str(e)}

    merged = dict(meta)
    if content and "error" not in content:
        for k in ("raw_content", "raw_source", "rating"):
            if k in content:
                merged[k] = content[k]
        if "created_at" not in merged and "created_at" in content:
            merged["created_at"] = content["created_at"]
        if "creator" not in merged and "creator" in content:
            merged["creator"] = content["creator"]
        merged["images"] = content.get("images", merged.get("images", []))
        merged["tags"] = content.get("tags", merged.get("tags", []))
        merged["url"] = content.get("url", merged.get("url"))
    elif content.get("error"):
        merged["content_error"] = content["error"]
    return jsonify(merged)


@app.route("/api/series")
def api_series():
    idx = load_index()
    series = sorted(set(m.get("series") for m in idx.values() if m.get("series")))
    return jsonify(series)


@app.route("/api/stats")
def api_stats():
    idx = load_index()
    return jsonify({"total": len(idx)})


if __name__ == "__main__":
    threading.Thread(target=load_index, daemon=True).start()
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)

import json
import time
import threading
import re
import io
from pathlib import Path

import urllib.request
from flask import Flask, jsonify, request, render_template, send_file, Response

BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = BASE_DIR / "cache"
CACHE_DIR.mkdir(exist_ok=True)
INDEX_URL = "https://scp-data.tedivm.com/data/scp/items/index.json"
CONTENT_BASE = "https://scp-data.tedivm.com/data/scp/items/"
INDEX_CACHE = CACHE_DIR / "items_index.json"
INDEX_TTL = 24 * 3600
YT_CACHE = {}
YT_LOCK = threading.Lock()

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


def class_from_tags(tags):
    classes = {"safe", "euclid", "keter", "thaumiel", "neutralized", "explained", "archon", "apollyon"}
    for t in tags or []:
        if t.lower() in classes:
            return t.lower()
    return ""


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
    class_filter = (request.args.get("class") or "").strip().lower()

    items = []
    for link, meta in idx.items():
        if q:
            hay = (meta.get("title", "") + " " + meta.get("scp", "") + " " + " ".join(meta.get("tags", []))).lower()
            if q not in hay:
                continue
        if series_filter and meta.get("series") != series_filter:
            continue
        if class_filter and class_filter not in [t.lower() for t in meta.get("tags", [])]:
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
    page_items = items[start:start + per_page]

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
            "object_class": class_from_tags(m.get("tags", [])),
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
        merged["object_class"] = class_from_tags(merged.get("tags", []))
    elif content.get("error"):
        merged["content_error"] = content["error"]
    return jsonify(merged)


@app.route("/api/item/<path:link>/docx")
def api_item_docx(link):
    import docx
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

    # load content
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
        except Exception:
            pass

    merged = dict(meta)
    if content:
        for k in ("raw_content", "rating"):
            if k in content:
                merged[k] = content[k]
        merged["tags"] = content.get("tags", merged.get("tags", []))
        merged["url"] = content.get("url", merged.get("url"))
        merged["created_at"] = content.get("created_at", merged.get("created_at"))

    doc = docx.Document()
    doc.add_heading(f"{merged.get('scp', link)}", 0)
    doc.add_paragraph(merged.get("title", ""))
    table = doc.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    fields = [
        ("Номер", merged.get("scp")),
        ("Клас об'єкта", class_from_tags(merged.get("tags", [])).upper()),
        ("Рейтинг", merged.get("rating")),
        ("Серія", merged.get("series")),
        ("Створено", merged.get("created_at")),
        ("Автор", merged.get("creator") or merged.get("created_by")),
        ("Теги", ", ".join(merged.get("tags", []))),
        ("Джерело", merged.get("url")),
    ]
    for k, v in fields:
        row = table.add_row().cells
        row[0].text = str(k)
        row[1].text = str(v if v is not None else "")

    doc.add_heading("Вміст досьє", level=1)
    raw = merged.get("raw_content", "") or ""
    text = html_to_text(raw)
    for para in text.split("\n"):
        if para.strip():
            doc.add_paragraph(para.strip())

    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    filename = f"{merged.get('scp', 'scp').replace(' ', '_')}.docx"
    return send_file(buf, as_attachment=True, download_name=filename,
                     mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document")


def html_to_text(html):
    # remove scripts/styles
    html = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", html, flags=re.S | re.I)
    # convert br/p to newlines
    html = re.sub(r"<br\s*/?>", "\n", html, flags=re.I)
    html = re.sub(r"</p>", "\n", html, flags=re.I)
    html = re.sub(r"</div>", "\n", html, flags=re.I)
    html = re.sub(r"<[^>]+>", "", html)
    # unescape
    import html as _html
    text = _html.unescape(html)
    lines = [ln.strip() for ln in text.splitlines()]
    # collapse multiple blanks
    out = []
    blank = False
    for ln in lines:
        if not ln:
            if not blank:
                out.append("")
            blank = True
        else:
            out.append(ln)
            blank = False
    return "\n".join(out)


@app.route("/api/series")
def api_series():
    idx = load_index()
    series = sorted(set(m.get("series") for m in idx.values() if m.get("series")))
    return jsonify(series)


@app.route("/api/stats")
def api_stats():
    idx = load_index()
    return jsonify({"total": len(idx)})


@app.route("/api/youtube/search")
def api_yt_search():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify({"error": "empty query"}), 400
    limit = min(15, max(1, int(request.args.get("limit", 8))))
    cache_key = (q, limit)
    with YT_LOCK:
        if cache_key in YT_CACHE:
            return jsonify(YT_CACHE[cache_key])
    try:
        import yt_dlp
        ydl_opts = {"quiet": True, "skip_download": True, "extract_flat": True}
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(f"ytsearch{limit}:{q}", download=False)
        entries = []
        for e in (info.get("entries") or []):
            entries.append({
                "id": e.get("id"),
                "title": e.get("title"),
                "url": e.get("url") or (f"https://www.youtube.com/watch?v={e.get('id')}" if e.get("id") else None),
                "thumbnail": e.get("thumbnail") or (f"https://i.ytimg.com/vi/{e.get('id')}/hqdefault.jpg" if e.get("id") else None),
                "duration": e.get("duration"),
                "channel": e.get("channel") or e.get("uploader"),
            })
        payload = {"query": q, "results": entries}
        with YT_LOCK:
            YT_CACHE[cache_key] = payload
        return jsonify(payload)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/youtube/info/<video_id>")
def api_yt_info(video_id):
    try:
        import yt_dlp
        url = f"https://www.youtube.com/watch?v={video_id}"
        ydl_opts = {"quiet": True, "skip_download": True}
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
        formats = []
        for f in (info.get("formats") or []):
            if f.get("url") and f.get("vcodec") != "none":
                formats.append({
                    "format_id": f.get("format_id"),
                    "ext": f.get("ext"),
                    "quality": f.get("format_note") or f.get("resolution"),
                    "url": f.get("url"),
                })
        # best single file with audio+video
        best = None
        for f in formats:
            if f.get("acodec") if False else True:
                pass
        # prefer mp4
        mp4s = [f for f in formats if f.get("ext") == "mp4"]
        pick = (mp4s or formats)[-1] if (mp4s or formats) else None
        return jsonify({
            "id": info.get("id"),
            "title": info.get("title"),
            "thumbnail": info.get("thumbnail"),
            "duration": info.get("duration"),
            "download_url": pick.get("url") if pick else None,
            "webpage_url": info.get("webpage_url"),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    threading.Thread(target=load_index, daemon=True).start()
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)

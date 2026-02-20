# Reverse Image Search Aggregator

A web application that performs reverse image search across **7 major search engines simultaneously**:

| Engine | Supports URL | Supports File Upload |
|--------|-------------|---------------------|
| Google Lens | Yes | Yes |
| TinEye | Yes | Yes |
| Yandex Images | Yes | Yes |
| Bing Visual Search | Yes | Yes |
| Baidu Image Search | Yes | Yes |
| Sogou Image Search | Yes | Yes |
| DuckDuckGo | Yes | No (URL-based only) |

## Features

- **Drag & drop** file upload
- **Clipboard paste** support (Ctrl+V / ⌘V — image files or URLs)
- **URL-based search** — paste any public image URL
- **Selective engines** — enable/disable individual engines per search
- **Open all results** at once in new tabs
- Modern, responsive UI

## Setup

```bash
pip install -r requirements.txt
python app.py
```

Then open `http://localhost:5000` in your browser.

## How It Works

**URL-based search:** Generates direct deep-links to each engine's reverse image search page using the provided URL. Results open directly in the target engine.

**File upload:**
1. Your image is uploaded to the local server and stored temporarily in `static/uploads/`.
2. For each engine, the app attempts a direct POST upload to obtain the result page URL.
3. If direct upload fails (e.g., bot detection), it falls back to URL-based links using the locally served image URL (requires the server to be publicly accessible for best results).

## Notes

- Max upload size: 16 MB
- Supported formats: PNG, JPG, GIF, WebP, BMP, TIFF
- Direct engine uploads may occasionally fail due to bot-detection measures; in those cases URL-based fallback links are provided
- Uploaded files are stored in `static/uploads/` and can be cleaned up periodically

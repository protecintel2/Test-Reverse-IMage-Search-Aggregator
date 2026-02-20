"""
Reverse Image Search Aggregator
Combines Google Lens, TinEye, Yandex, Bing, Baidu, Sogou, and DuckDuckGo
"""

import os
import uuid
import json
import mimetypes
import requests
from flask import Flask, render_template, request, jsonify, url_for
from urllib.parse import quote_plus
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max upload

UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), 'static', 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'tiff'}

SEARCH_ENGINES = {
    'google': {
        'name': 'Google Lens',
        'color': '#4285F4',
        'bg': '#E8F0FE',
        'description': "Google's AI-powered visual search",
        'supports_url': True,
        'supports_upload': True,
    },
    'tineye': {
        'name': 'TinEye',
        'color': '#008060',
        'bg': '#E6F4F1',
        'description': 'Find where images appear online',
        'supports_url': True,
        'supports_upload': True,
    },
    'yandex': {
        'name': 'Yandex Images',
        'color': '#FF0000',
        'bg': '#FFEBEE',
        'description': 'Yandex reverse image search',
        'supports_url': True,
        'supports_upload': True,
    },
    'bing': {
        'name': 'Bing Visual Search',
        'color': '#00809D',
        'bg': '#E0F7FA',
        'description': 'Microsoft Bing visual search',
        'supports_url': True,
        'supports_upload': True,
    },
    'baidu': {
        'name': 'Baidu Image Search',
        'color': '#2932E1',
        'bg': '#E8EAF6',
        'description': 'Baidu reverse image search',
        'supports_url': True,
        'supports_upload': True,
    },
    'sogou': {
        'name': 'Sogou Image Search',
        'color': '#F60',
        'bg': '#FFF3E0',
        'description': 'Sogou reverse image search',
        'supports_url': True,
        'supports_upload': True,
    },
    'duckduckgo': {
        'name': 'DuckDuckGo',
        'color': '#DE5833',
        'bg': '#FBE9E7',
        'description': 'Privacy-focused image search',
        'supports_url': True,
        'supports_upload': False,
    },
}

COMMON_HEADERS = {
    'User-Agent': (
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
        'AppleWebKit/537.36 (KHTML, like Gecko) '
        'Chrome/122.0.0.0 Safari/537.36'
    ),
    'Accept-Language': 'en-US,en;q=0.9',
}


def allowed_file(filename: str) -> bool:
    return (
        '.' in filename
        and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS
    )


def ext_to_mime(ext: str) -> str:
    mapping = {
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'png': 'image/png',
        'gif': 'image/gif',
        'bmp': 'image/bmp',
        'webp': 'image/webp',
        'tiff': 'image/tiff',
    }
    return mapping.get(ext.lower(), 'image/jpeg')


# ---------------------------------------------------------------------------
# URL-based search link generators
# ---------------------------------------------------------------------------

def get_url_based_links(image_url: str) -> dict:
    """Return direct search URLs for all engines given a public image URL."""
    enc = quote_plus(image_url)
    return {
        'google': f'https://lens.google.com/uploadbyurl?url={enc}',
        'tineye': f'https://tineye.com/search?url={enc}',
        'yandex': f'https://yandex.com/images/search?rpt=imageview&url={enc}',
        'bing': (
            f'https://www.bing.com/images/search?view=detailv2&iss=sbi'
            f'&q=imgurl:{enc}'
        ),
        'baidu': (
            f'https://graph.baidu.com/search?uptype=url&from=pc&image={enc}'
        ),
        'sogou': (
            f'https://pic.sogou.com/ris?flag=1&drag=0&query={enc}&flag=1'
        ),
        'duckduckgo': (
            f'https://duckduckgo.com/?iax=images&ia=images'
            f'&q={quote_plus(image_url)}'
        ),
    }


# ---------------------------------------------------------------------------
# Direct-upload helpers (return result page URL or None on failure)
# ---------------------------------------------------------------------------

def upload_google(image_data: bytes, mime_type: str) -> str | None:
    try:
        headers = {
            **COMMON_HEADERS,
            'Referer': 'https://lens.google.com/',
            'Origin': 'https://lens.google.com',
        }
        files = {'encoded_image': ('image.jpg', image_data, mime_type)}
        resp = requests.post(
            'https://lens.google.com/v3/upload?hl=en&re=df&ep=gisbubb',
            headers=headers,
            files=files,
            allow_redirects=False,
            timeout=15,
        )
        if resp.status_code in (301, 302, 303):
            return resp.headers.get('Location') or 'https://lens.google.com/'
        return 'https://lens.google.com/'
    except Exception:
        return None


def upload_tineye(image_data: bytes, mime_type: str) -> str | None:
    try:
        headers = {
            **COMMON_HEADERS,
            'Referer': 'https://tineye.com/',
            'Accept': 'text/html,application/xhtml+xml',
        }
        files = {'image': ('image.jpg', image_data, mime_type)}
        resp = requests.post(
            'https://tineye.com/search',
            headers=headers,
            files=files,
            allow_redirects=False,
            timeout=15,
        )
        if resp.status_code in (301, 302, 303):
            loc = resp.headers.get('Location', '')
            return loc if loc.startswith('http') else f'https://tineye.com{loc}'
        return 'https://tineye.com/'
    except Exception:
        return None


def upload_yandex(image_data: bytes, mime_type: str) -> str | None:
    try:
        headers = {
            **COMMON_HEADERS,
            'Referer': 'https://yandex.com/images/',
            'Accept': 'application/json, text/javascript, */*; q=0.01',
        }
        files = {'upfile': ('image.jpg', image_data, mime_type)}
        params = {
            'rpt': 'imageview',
            'format': 'json',
            'request': json.dumps(
                {'blocks': [{'block': 'b-page_type_search-by-image__link'}]}
            ),
        }
        resp = requests.post(
            'https://yandex.com/images/search',
            headers=headers,
            files=files,
            params=params,
            timeout=15,
        )
        data = resp.json()
        for block in data.get('blocks', []):
            if block.get('block') == 'b-page_type_search-by-image__link':
                path = block.get('params', {}).get('url', '')
                if path:
                    base = 'https://yandex.com'
                    return path if path.startswith('http') else base + path
        return 'https://yandex.com/images/'
    except Exception:
        return None


def upload_bing(image_data: bytes, mime_type: str) -> str | None:
    try:
        headers = {
            **COMMON_HEADERS,
            'Referer': 'https://www.bing.com/',
            'Accept': 'text/html,application/xhtml+xml',
        }
        files = {'imgurl': ('image.jpg', image_data, mime_type)}
        resp = requests.post(
            'https://www.bing.com/images/search?view=detailv2&iss=sbi&FORM=SBIHMP',
            headers=headers,
            files=files,
            allow_redirects=False,
            timeout=15,
        )
        if resp.status_code in (301, 302, 303):
            loc = resp.headers.get('Location', '')
            return loc if loc else 'https://www.bing.com/visualsearch'
        return 'https://www.bing.com/visualsearch'
    except Exception:
        return None


def upload_baidu(image_data: bytes, mime_type: str) -> str | None:
    try:
        headers = {
            **COMMON_HEADERS,
            'Referer': 'https://image.baidu.com/',
            'Accept': 'application/json',
        }
        files = {'image': ('image.jpg', image_data, mime_type)}
        resp = requests.post(
            'https://graph.baidu.com/upload?uptype=file&from=pc&tn=pc',
            headers=headers,
            files=files,
            timeout=15,
        )
        data = resp.json()
        if data.get('status') == 0:
            result_url = data.get('data', {}).get('url', '')
            if result_url:
                return result_url
        return 'https://image.baidu.com/'
    except Exception:
        return None


def upload_sogou(image_data: bytes, mime_type: str) -> str | None:
    try:
        headers = {
            **COMMON_HEADERS,
            'Referer': 'https://pic.sogou.com/',
        }
        files = {'pic': ('image.jpg', image_data, mime_type)}
        resp = requests.post(
            'https://pic.sogou.com/ris_upload',
            headers=headers,
            files=files,
            allow_redirects=False,
            timeout=15,
        )
        if resp.status_code in (301, 302, 303):
            loc = resp.headers.get('Location', '')
            if loc.startswith('http'):
                return loc
            return 'https://pic.sogou.com' + loc
        return 'https://pic.sogou.com/'
    except Exception:
        return None


UPLOAD_FUNCS = {
    'google': upload_google,
    'tineye': upload_tineye,
    'yandex': upload_yandex,
    'bing': upload_bing,
    'baidu': upload_baidu,
    'sogou': upload_sogou,
}


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route('/')
def index():
    return render_template('index.html', engines=SEARCH_ENGINES)


@app.route('/search', methods=['POST'])
def search():
    image_url = request.form.get('image_url', '').strip()
    image_file = request.files.get('image_file')

    if not image_url and (not image_file or not image_file.filename):
        return jsonify({'error': 'Please provide an image URL or upload a file.'}), 400

    results = {}
    preview_url = None
    search_mode = None

    if image_url:
        # ------------------------------------------------------------------
        # URL-based search — generate direct links for every engine
        # ------------------------------------------------------------------
        search_mode = 'url'
        preview_url = image_url
        results = get_url_based_links(image_url)

    else:
        # ------------------------------------------------------------------
        # File upload search
        # ------------------------------------------------------------------
        if not allowed_file(image_file.filename):
            return jsonify({'error': 'Unsupported file type.'}), 400

        filename = secure_filename(image_file.filename)
        ext = filename.rsplit('.', 1)[1].lower()
        unique_name = f'{uuid.uuid4().hex}.{ext}'
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_name)
        image_file.save(filepath)

        # Build a local URL for preview (only works if server is reachable)
        preview_url = url_for(
            'static', filename=f'uploads/{unique_name}', _external=True
        )

        with open(filepath, 'rb') as fh:
            image_data = fh.read()

        mime_type = ext_to_mime(ext)
        search_mode = 'upload'

        # URL-based fallbacks (using the local server URL; limited usefulness
        # unless the server is publicly accessible, but still generated)
        url_fallbacks = get_url_based_links(preview_url)

        # Attempt direct uploads; fall back to URL-based links
        for engine in SEARCH_ENGINES:
            if engine in UPLOAD_FUNCS:
                direct = UPLOAD_FUNCS[engine](image_data, mime_type)
                results[engine] = direct or url_fallbacks[engine]
            else:
                # DuckDuckGo: no upload support
                results[engine] = url_fallbacks[engine]

    return jsonify({
        'results': results,
        'preview_url': preview_url,
        'search_mode': search_mode,
        'engines': SEARCH_ENGINES,
    })


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)

/* ============================================================
   Reverse Image Search Aggregator — Frontend Logic
   ============================================================ */

'use strict';

// ---------------------------------------------------------------------------
// Engine meta (mirrors Python dict; used for card rendering)
// ---------------------------------------------------------------------------
const ENGINE_META = {
  google:     { name: 'Google Lens',          color: '#4285F4', bg: '#E8F0FE', letter: 'G' },
  tineye:     { name: 'TinEye',               color: '#008060', bg: '#E6F4F1', letter: 'T' },
  yandex:     { name: 'Yandex Images',        color: '#FF0000', bg: '#FFEBEE', letter: 'Y' },
  bing:       { name: 'Bing Visual Search',   color: '#00809D', bg: '#E0F7FA', letter: 'B' },
  baidu:      { name: 'Baidu Image Search',   color: '#2932E1', bg: '#E8EAF6', letter: 'B' },
  sogou:      { name: 'Sogou Image Search',   color: '#FF6600', bg: '#FFF3E0', letter: 'S' },
  duckduckgo: { name: 'DuckDuckGo',           color: '#DE5833', bg: '#FBE9E7', letter: 'D' },
};

// ---------------------------------------------------------------------------
// DOM refs
// ---------------------------------------------------------------------------
const tabUpload   = document.getElementById('tabUpload');
const tabUrl      = document.getElementById('tabUrl');
const panelUpload = document.getElementById('panelUpload');
const panelUrl    = document.getElementById('panelUrl');

const dropZone    = document.getElementById('dropZone');
const fileInput   = document.getElementById('fileInput');
const filePreview = document.getElementById('filePreview');
const previewImg  = document.getElementById('previewImg');
const fileNameEl  = document.getElementById('fileName');
const clearFile   = document.getElementById('clearFile');

const imageUrlInput   = document.getElementById('imageUrlInput');
const pasteUrlBtn     = document.getElementById('pasteUrlBtn');
const urlPreview      = document.getElementById('urlPreview');
const urlPreviewImg   = document.getElementById('urlPreviewImg');

const engineChips         = document.getElementById('engineChips');
const selectAllBtn        = document.getElementById('selectAllEngines');
const deselectAllBtn      = document.getElementById('deselectAllEngines');

const searchForm    = document.getElementById('searchForm');
const searchBtn     = document.getElementById('searchBtn');
const searchBtnText = document.getElementById('searchBtnText');
const searchBtnLoader = document.getElementById('searchBtnLoader');

const errorAlert  = document.getElementById('errorAlert');
const errorMsg    = document.getElementById('errorMsg');
const dismissError = document.getElementById('dismissError');

const resultsSection = document.getElementById('resultsSection');
const resultsPreviewThumb = document.getElementById('resultsPreviewThumb');
const resultsSummary = document.getElementById('resultsSummary');
const openAllBtn  = document.getElementById('openAllBtn');
const enginesGrid = document.getElementById('enginesGrid');

// ---------------------------------------------------------------------------
// Tab switching
// ---------------------------------------------------------------------------
tabUpload.addEventListener('click', () => switchTab('upload'));
tabUrl.addEventListener('click',    () => switchTab('url'));

function switchTab(tab) {
  if (tab === 'upload') {
    tabUpload.classList.add('active');
    tabUrl.classList.remove('active');
    panelUpload.classList.add('active');
    panelUrl.classList.remove('active');
  } else {
    tabUrl.classList.add('active');
    tabUpload.classList.remove('active');
    panelUrl.classList.add('active');
    panelUpload.classList.remove('active');
  }
}

// ---------------------------------------------------------------------------
// File selection & drag-drop
// ---------------------------------------------------------------------------
dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const files = e.dataTransfer.files;
  if (files.length) handleFileSelect(files[0]);
});

fileInput.addEventListener('change', () => {
  if (fileInput.files.length) handleFileSelect(fileInput.files[0]);
});

clearFile.addEventListener('click', () => {
  fileInput.value = '';
  filePreview.hidden = true;
  dropZone.hidden = false;
  previewImg.src = '';
});

function handleFileSelect(file) {
  if (!file.type.startsWith('image/')) {
    showError('Please select an image file.');
    return;
  }
  fileNameEl.textContent = file.name;
  const reader = new FileReader();
  reader.onload = e => {
    previewImg.src = e.target.result;
    filePreview.hidden = false;
    dropZone.hidden = true;
  };
  reader.readAsDataURL(file);
}

// ---------------------------------------------------------------------------
// Paste from clipboard (images + URLs)
// ---------------------------------------------------------------------------
document.addEventListener('paste', async e => {
  const items = e.clipboardData?.items || [];
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) {
        switchTab('upload');
        handleFileSelect(file);
        // Inject into the hidden file input via DataTransfer
        try {
          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
        } catch (_) {}
        return;
      }
    }
  }
  // Text paste: treat as URL
  const text = e.clipboardData.getData('text').trim();
  if (text && (text.startsWith('http://') || text.startsWith('https://'))) {
    switchTab('url');
    imageUrlInput.value = text;
    loadUrlPreview(text);
  }
});

// Paste-URL button
pasteUrlBtn.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      imageUrlInput.value = text.trim();
      loadUrlPreview(text.trim());
    }
  } catch (_) {
    showError('Clipboard access denied. Please paste manually.');
  }
});

// Auto-preview when URL is typed/pasted
imageUrlInput.addEventListener('input', debounce(() => {
  const url = imageUrlInput.value.trim();
  if (url.startsWith('http')) loadUrlPreview(url);
  else {
    urlPreview.hidden = true;
    urlPreviewImg.src = '';
  }
}, 600));

function loadUrlPreview(url) {
  urlPreviewImg.src = '';
  urlPreview.hidden = true;
  const img = new Image();
  img.onload = () => {
    urlPreviewImg.src = url;
    urlPreview.hidden = false;
  };
  img.onerror = () => { urlPreview.hidden = true; };
  img.src = url;
}

// ---------------------------------------------------------------------------
// Engine chip toggle
// ---------------------------------------------------------------------------
selectAllBtn.addEventListener('click', () => {
  engineChips.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = true);
});

deselectAllBtn.addEventListener('click', () => {
  engineChips.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = false);
});

// ---------------------------------------------------------------------------
// Form submit
// ---------------------------------------------------------------------------
searchForm.addEventListener('submit', async e => {
  e.preventDefault();
  hideError();

  const activeTab = panelUpload.classList.contains('active') ? 'upload' : 'url';
  const imageUrl  = imageUrlInput.value.trim();
  const hasFile   = fileInput.files.length > 0;

  if (activeTab === 'url' && !imageUrl) {
    showError('Please enter an image URL.');
    return;
  }

  if (activeTab === 'upload' && !hasFile) {
    showError('Please select an image file.');
    return;
  }

  // Check at least one engine is selected
  const selectedEngines = getSelectedEngines();
  if (selectedEngines.length === 0) {
    showError('Please select at least one search engine.');
    return;
  }

  setLoading(true);
  resultsSection.hidden = true;

  try {
    const formData = new FormData();
    if (activeTab === 'url') {
      formData.append('image_url', imageUrl);
    } else {
      formData.append('image_file', fileInput.files[0]);
    }
    // Append selected engines
    selectedEngines.forEach(eng => formData.append('engines[]', eng));

    const resp = await fetch('/search', { method: 'POST', body: formData });
    const data = await resp.json();

    if (!resp.ok) {
      showError(data.error || 'Search failed. Please try again.');
      return;
    }

    renderResults(data, selectedEngines);

  } catch (err) {
    showError('Network error. Please check your connection and try again.');
  } finally {
    setLoading(false);
  }
});

// ---------------------------------------------------------------------------
// Render results
// ---------------------------------------------------------------------------
function renderResults(data, selectedEngines) {
  const { results, preview_url, search_mode } = data;

  // Thumbnail
  if (preview_url) {
    resultsPreviewThumb.src = preview_url;
    resultsPreviewThumb.hidden = false;
  } else {
    resultsPreviewThumb.hidden = true;
  }

  // Summary text
  const mode = search_mode === 'upload' ? 'file upload' : 'image URL';
  resultsSummary.textContent =
    `Searched via ${mode} · ${selectedEngines.length} engine${selectedEngines.length > 1 ? 's' : ''}`;

  // Collect valid result URLs (only selected engines)
  const validLinks = selectedEngines
    .filter(eng => results[eng])
    .map(eng => results[eng]);

  // "Open all" button
  openAllBtn.onclick = () => {
    validLinks.forEach(url => window.open(url, '_blank'));
  };

  // Build cards
  enginesGrid.innerHTML = '';
  selectedEngines.forEach(engKey => {
    const meta = ENGINE_META[engKey] || { name: engKey, color: '#777', bg: '#f0f0f0', letter: '?' };
    const url  = results[engKey];
    const card = buildEngineCard(meta, url);
    enginesGrid.appendChild(card);
  });

  resultsSection.hidden = false;
  resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildEngineCard(meta, url) {
  const card = document.createElement('div');
  card.className = 'engine-card';

  const hasUrl = Boolean(url);
  const statusHtml = hasUrl
    ? `<span class="engine-status ok">&#10003; Ready</span>`
    : `<span class="engine-status error">&#9888; Not available</span>`;

  const btnHtml = hasUrl
    ? `<a class="btn-open" href="${escHtml(url)}" target="_blank" rel="noopener noreferrer"
          style="background: ${meta.color};"
        >&#128269; Open Results &#8594;</a>`
    : `<button class="btn-open" disabled style="background: #9ca3af; cursor: not-allowed;">
          Not available
       </button>`;

  card.innerHTML = `
    <div class="engine-card-header">
      <div class="engine-badge" style="background: ${meta.bg}; color: ${meta.color};">
        ${meta.letter}
      </div>
      <div>
        <div class="engine-card-title">${escHtml(meta.name)}</div>
      </div>
    </div>
    <div class="engine-card-body">
      ${statusHtml}
      ${btnHtml}
    </div>
  `;

  return card;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getSelectedEngines() {
  return Array.from(
    engineChips.querySelectorAll('input[type=checkbox]:checked')
  ).map(cb => cb.value);
}

function setLoading(on) {
  searchBtn.disabled = on;
  searchBtnText.hidden = on;
  searchBtnLoader.hidden = !on;
}

function showError(msg) {
  errorMsg.textContent = msg;
  errorAlert.hidden = false;
  errorAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideError() {
  errorAlert.hidden = true;
  errorMsg.textContent = '';
}

dismissError.addEventListener('click', hideError);

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

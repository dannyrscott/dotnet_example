const api = '/api/files';
let debounceTimer;
let currentView = 'list';
let currentSearch = '';
let currentFilePath = '';
let currentFolderPath = '';

const searchInput = document.getElementById('search-input');
const refreshBtn  = document.getElementById('refresh-btn');
const uploadBtn   = document.getElementById('upload-btn');
const newFolderBtn = document.getElementById('new-folder-btn');
const uploadInput = document.getElementById('upload-input');
const content     = document.getElementById('content');
const statusBar   = document.getElementById('status-bar');
const envPath     = document.getElementById('env-path');
let isUploading = false;
let isCreatingFolder = false;

// ── Icon helpers ──────────────────────────────────────────
function iconFolder() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
}
function iconFile(ext) {
  const img = ['png','jpg','jpeg','gif','svg','webp','ico'].includes(ext);
  const doc = ['pdf','docx','doc','txt','md'].includes(ext);
  const sheet = ['csv','xlsx','xls'].includes(ext);
  if (img)   return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
  if (sheet) return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="8" y1="9" x2="10" y2="9"/></svg>`;
  if (doc)   return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`;
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>`;
}
function iconDownload() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
}

// ── Formatting ────────────────────────────────────────────
function formatSize(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024)         return `${bytes} B`;
  if (bytes < 1024 ** 2)   return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3)   return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}
function ext(name) {
  return (name.split('.').pop() || '').toLowerCase();
}
function highlight(text, term) {
  if (!term) return escHtml(text);
  const re = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return escHtml(text).replace(re, '<mark>$1</mark>');
}
function escHtml(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}
function parseRoute() {
  const pathname = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const search = (params.get('search') || '').trim();
  const detailsPrefix = '/details/';
  const folderPrefix = '/folder/';
  const folderFromQuery = (params.get('folder') || '').trim();

  if (pathname === '/details') {
    return {
      search,
      file: '',
      folder: folderFromQuery
    };
  }

  if (pathname === '/folder') {
    return {
      search,
      file: '',
      folder: ''
    };
  }

  if (pathname.startsWith(folderPrefix)) {
    const encodedFolderPath = pathname.slice(folderPrefix.length);
    let folder = '';
    if (encodedFolderPath) {
      try {
        folder = decodeURIComponent(encodedFolderPath);
      } catch {
        folder = '';
      }
    }
    return {
      search,
      file: '',
      folder
    };
  }

  if (pathname.startsWith(detailsPrefix)) {
    const encodedPath = pathname.slice(detailsPrefix.length);
    let file = '';
    if (encodedPath) {
      try {
        file = decodeURIComponent(encodedPath);
      } catch {
        file = '';
      }
    }
    return {
      search,
      file,
      folder: folderFromQuery
    };
  }
  return {
    search,
    file: '',
    folder: ''
  };
}
function updateUrl(nextUrl, replace = false) {
  if (window.location.pathname + window.location.search === nextUrl) {
    return;
  }
  if (replace) {
    window.history.replaceState({}, '', nextUrl);
    return;
  }
  window.history.pushState({}, '', nextUrl);
}
function getListUrl(search, folderPath) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  const query = params.toString();
  const basePath = folderPath ? `/folder/${encodeURIComponent(folderPath)}` : '/';
  return `${basePath}${query ? `?${query}` : ''}`;
}
function getDetailsUrl(filePath, search, folderPath) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (folderPath) params.set('folder', folderPath);
  const query = params.toString();
  return `/details/${encodeURIComponent(filePath)}${query ? `?${query}` : ''}`;
}
function navigateToList(search, folderPath = '', replace = false) {
  currentView = 'list';
  currentSearch = search;
  currentFilePath = '';
  currentFolderPath = folderPath;
  searchInput.value = search;
  updateUrl(getListUrl(search, folderPath), replace);
  loadList(search, folderPath);
}
function navigateToDetails(filePath, search, folderPath = '', replace = false) {
  currentView = 'details';
  currentSearch = search;
  currentFilePath = filePath;
  currentFolderPath = folderPath;
  searchInput.value = search;
  updateUrl(getDetailsUrl(filePath, search, folderPath), replace);
  loadDetails(filePath);
}

// ── Render helpers ────────────────────────────────────────
function showLoading() {
  content.innerHTML = `<div class="state-box"><div class="spinner"></div><p>Loading…</p></div>`;
  statusBar.textContent = '';
}
function showError(msg) {
  content.innerHTML = `
    <div class="error-box">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <span>${escHtml(msg)}</span>
    </div>`;
  statusBar.textContent = '';
}
function showEmpty(term) {
  const msg = term ? `No files match "${escHtml(term)}"` : 'This folder is empty.';
  content.innerHTML = `
    <div class="state-box">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <span class="label">${msg}</span>
      ${term ? '<p>Try a different search term.</p>' : ''}
    </div>`;
}
function renderItems(items, path, term, parentPath, rootPath, folderCount, fileCount) {
  envPath.textContent = path;
  const countLabel = `<span class="count">${items.length}</span> ${items.length === 1 ? 'item' : 'items'} (<span class="count">${folderCount}</span> folders, <span class="count">${fileCount}</span> files)`;
  statusBar.innerHTML = term
    ? `${countLabel} matching <em>"${escHtml(term)}"</em> in <span class="path">${escHtml(path)}</span>`
    : `${countLabel} in <span class="path">${escHtml(path)}</span>`;
  const navBar = `
    <div class="list-nav">
      <button class="btn btn-ghost" id="to-root-btn" type="button">Root</button>
      ${parentPath ? '<button class="btn btn-ghost" id="to-parent-btn" type="button">Up one level</button>' : ''}
    </div>`;

  if (!items.length) {
    content.innerHTML = `${navBar}<div id="list-empty"></div>`;
    const emptyContainer = document.getElementById('list-empty');
    if (emptyContainer) {
      const msg = term ? `No files match "${escHtml(term)}"` : 'This folder is empty.';
      emptyContainer.innerHTML = `
        <div class="state-box">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <span class="label">${msg}</span>
          ${term ? '<p>Try a different search term.</p>' : ''}
        </div>`;
    }
    const toRootButton = document.getElementById('to-root-btn');
    if (toRootButton) {
      toRootButton.addEventListener('click', () => navigateToList(currentSearch, ''));
    }
    const toParentButton = document.getElementById('to-parent-btn');
    if (toParentButton) {
      toParentButton.addEventListener('click', () => navigateToList(currentSearch, parentPath || ''));
    }
    return;
  }

  const html = items.map(item => {
    const isFolder = item.type === 'folder';
    const icon = isFolder ? iconFolder() : iconFile(ext(item.name));
    const iconCls = isFolder ? 'file-icon folder' : 'file-icon';
    const badge = `<span class="badge${isFolder ? ' folder' : ''}">${isFolder ? 'folder' : ext(item.name) || 'file'}</span>`;
    const size = item.size != null ? formatSize(item.size) : '';
    const meta = [size].filter(Boolean).join(' · ');
    const nameHtml = isFolder
      ? `<button class="folder-open-btn" data-folder-path="${escHtml(item.fullPath)}" title="Open folder ${escHtml(item.name)}">${highlight(item.name, term)}</button>`
      : `<button class="file-open-btn" data-path="${escHtml(item.fullPath)}" title="View details for ${escHtml(item.name)}">${highlight(item.name, term)}</button>`;
    const downloadBtn = !isFolder
      ? `<button class="btn-download" data-path="${escHtml(item.fullPath)}" title="Download ${escHtml(item.name)}">${iconDownload()} Download</button>`
      : '';
    return `
      <div class="file-item">
        <span class="${iconCls}">${icon}</span>
        <div class="file-info">
          <div class="file-name">${nameHtml}</div>
          ${meta ? `<div class="file-meta">${escHtml(meta)}</div>` : ''}
        </div>
        ${badge}
        <div class="file-actions">${downloadBtn}</div>
      </div>`;
  }).join('');

  content.innerHTML = `${navBar}<div class="file-list">${html}</div>`;

  // Download handlers
  content.querySelectorAll('.btn-download').forEach(btn => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      const fp = btn.dataset.path;
      window.location.href = `/api/files/download?fullPath=${encodeURIComponent(fp)}`;
    });
  });

  content.querySelectorAll('.file-open-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const fp = btn.dataset.path;
      navigateToDetails(fp, term, path);
    });
  });

  content.querySelectorAll('.folder-open-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const fp = btn.dataset.folderPath;
      navigateToList(term, fp);
    });
  });

  const toRootButton = document.getElementById('to-root-btn');
  if (toRootButton) {
    toRootButton.addEventListener('click', () => navigateToList(currentSearch, ''));
  }
  const toParentButton = document.getElementById('to-parent-btn');
  if (toParentButton) {
    toParentButton.addEventListener('click', () => navigateToList(currentSearch, parentPath || rootPath || ''));
  }
}
async function createFolderInCurrentFolder(folderName) {
  if (!folderName || isCreatingFolder) {
    return;
  }

  isCreatingFolder = true;
  const previousLabel = newFolderBtn.textContent;
  newFolderBtn.disabled = true;
  newFolderBtn.textContent = 'Creating...';

  try {
    const query = new URLSearchParams();
    query.set('folderName', folderName);
    if (currentFolderPath) {
      query.set('folderPath', currentFolderPath);
    }

    const response = await fetch(`${api}/create-folder?${query.toString()}`, {
      method: 'POST'
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || `Create folder failed (${response.status})`);
    }

    navigateToList(currentSearch, currentFolderPath, true);
  } catch (error) {
    showError(error.message || 'Create folder failed.');
  } finally {
    isCreatingFolder = false;
    newFolderBtn.disabled = false;
    newFolderBtn.textContent = previousLabel;
  }
}
function renderDetails(file) {
  currentView = 'details';
  currentFilePath = file.fullPath;
  envPath.textContent = file.configuredPath || '';
  statusBar.innerHTML = `Viewing details in <span class="path">${escHtml(file.configuredPath || '')}</span>`;

  content.innerHTML = `
    <div class="details-view">
      <div class="details-header">
        <button class="btn btn-ghost" id="back-to-list" type="button">← Back to files</button>
        <button class="btn-download" id="download-from-details" data-path="${escHtml(file.fullPath)}" type="button">${iconDownload()} Download</button>
      </div>
      <div class="details-card">
        <h2>${escHtml(file.name)}</h2>
        <div class="details-grid">
          <div class="details-label">Name</div><div class="details-value">${escHtml(file.name)}</div>
          <div class="details-label">Full Path</div><div class="details-value details-value-path">${escHtml(file.fullPath)}</div>
          <div class="details-label">Extension</div><div class="details-value">${escHtml(file.extension || '(none)')}</div>
          <div class="details-label">Size</div><div class="details-value">${escHtml(formatSize(file.size))} (${escHtml(file.size)} bytes)</div>
          <div class="details-label">Created</div><div class="details-value">${escHtml(formatDate(file.createdUtc))}</div>
          <div class="details-label">Last Modified</div><div class="details-value">${escHtml(formatDate(file.lastModifiedUtc))}</div>
        </div>
      </div>
    </div>`;

  const backButton = document.getElementById('back-to-list');
  if (backButton) {
    backButton.addEventListener('click', () => {
      navigateToList(currentSearch, currentFolderPath);
    });
  }

  const detailsDownloadButton = document.getElementById('download-from-details');
  if (detailsDownloadButton) {
    detailsDownloadButton.addEventListener('click', () => {
      const fp = detailsDownloadButton.dataset.path;
      window.location.href = `/api/files/download?fullPath=${encodeURIComponent(fp)}`;
    });
  }
}
function routeFromUrl() {
  const route = parseRoute();
  currentSearch = route.search;
  currentFolderPath = route.folder || '';
  searchInput.value = route.search;

  if (route.file) {
    currentFilePath = route.file;
    currentView = 'details';
    loadDetails(route.file);
    return;
  }

  currentFilePath = '';
  currentView = 'list';
  loadList(route.search, route.folder || '');
}

// ── Fetch ─────────────────────────────────────────────────
async function loadList(term, folderPath = '') {
  showLoading();
  try {
    const query = new URLSearchParams();
    if (term) query.set('search', term);
    if (folderPath) query.set('folderPath', folderPath);
    const serialized = query.toString();
    const url = serialized ? `${api}?${serialized}` : api;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    currentView = 'list';
    currentSearch = data.search || '';
    currentFolderPath = data.path || '';
    renderItems(
      data.items,
      data.path,
      data.search || '',
      data.parentPath || null,
      data.rootPath || null,
      data.folderCount ?? 0,
      data.fileCount ?? 0
    );
  } catch (err) {
    showError(err.message);
  }
}
async function loadDetails(filePath) {
  showLoading();
  try {
    const url = `${api}/details?fullPath=${encodeURIComponent(filePath)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    renderDetails(data);
  } catch (err) {
    showError(err.message);
  }
}
async function uploadFileToCurrentFolder(file) {
  if (!file || isUploading) {
    return;
  }

  isUploading = true;
  const previousLabel = uploadBtn.textContent;
  uploadBtn.disabled = true;
  uploadBtn.textContent = 'Uploading...';

  try {
    const formData = new FormData();
    formData.append('file', file);

    const query = new URLSearchParams();
    if (currentFolderPath) {
      query.set('folderPath', currentFolderPath);
    }
    const queryString = query.toString();
    const url = `${api}/upload${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'POST',
      body: formData
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || `Upload failed (${response.status})`);
    }

    navigateToList(currentSearch, currentFolderPath, true);
  } catch (error) {
    showError(error.message || 'Upload failed.');
  } finally {
    isUploading = false;
    uploadBtn.disabled = false;
    uploadBtn.textContent = previousLabel;
  }
}

// ── Events ────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    navigateToList(searchInput.value.trim(), currentFolderPath, true);
  }, 300);
});
window.addEventListener('popstate', routeFromUrl);
refreshBtn.addEventListener('click', () => {
  if (currentView === 'details' && currentFilePath) {
    loadDetails(currentFilePath);
    return;
  }
  loadList(searchInput.value.trim(), currentFolderPath);
});
uploadBtn.addEventListener('click', () => {
  if (isUploading) {
    return;
  }
  uploadInput.click();
});
uploadInput.addEventListener('change', async () => {
  const selectedFile = uploadInput.files && uploadInput.files[0];
  await uploadFileToCurrentFolder(selectedFile);
  uploadInput.value = '';
});
newFolderBtn.addEventListener('click', async () => {
  if (isCreatingFolder) {
    return;
  }

  const rawFolderName = window.prompt('Enter a folder name:');
  if (rawFolderName === null) {
    return;
  }

  const folderName = rawFolderName.trim();
  if (!folderName) {
    showError('Folder name is required.');
    return;
  }

  await createFolderInCurrentFolder(folderName);
});

// ── Boot ──────────────────────────────────────────────────
routeFromUrl();

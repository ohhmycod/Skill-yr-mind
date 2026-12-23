/**
 * Skill Your Mind - personal book chapter tracker
 * Data model:
 * chapter = { id, title, page, category, book, note, drawing, createdAt }
 * Stored in localStorage under STORAGE_KEY.
 */
(() => {
  'use strict';

  // ---------- Constants ----------
  const STORAGE_KEY = 'capitoli_app_v2';
  const OLD_STORAGE_KEY = 'capitoli_app_v1';

  const CATEGORIES = {
    narrativa:   { label: 'Narrativa',          color: '#6cff9a', bg: '#183326' },
    saggistica:  { label: 'Saggistica',         color: '#58d7ff', bg: '#112c38' },
    crescita:    { label: 'Crescita personale', color: '#ffe36e', bg: '#3a3112' },
    filosofia:   { label: 'Filosofia',          color: '#c79bff', bg: '#2a1f3a' },
    scienza:     { label: 'Scienza',            color: '#6ae2ff', bg: '#122c36' },
    storia:      { label: 'Storia',             color: '#ffbf6b', bg: '#3a2814' },
    fantasia:    { label: 'Fantasy',            color: '#ff7ae6', bg: '#3a1834' },
    motivazione: { label: 'Motivazione',        color: '#ff8b7a', bg: '#3a1d1a' },
    riflessione: { label: 'Riflessione',        color: '#8fffb6', bg: '#163528' },
    calma:       { label: 'Calma',              color: '#7cf7e6', bg: '#123432' },
    avventura:   { label: 'Avventura',          color: '#b6ff5f', bg: '#2a3514' },
    pratico:     { label: 'Pratico',            color: '#9be7ff', bg: '#17313a' },
    altro:       { label: 'Altro',              color: '#d7ff8f', bg: '#303814' }
  };

  const CATEGORY_MIGRATION = {
    ispirazione: 'motivazione',
    energia: 'avventura',
    spirituale: 'riflessione'
  };

  const PAGE_TITLES = {
    add:     { title: 'Aggiungi capitoli', subtitle: "Salva i capitoli manualmente o importali da una foto dell'indice." },
    explore: { title: 'ENJOY',              subtitle: 'Lasciati guidare dal destino o esplora la tua libreria con i filtri.' },
    notes:   { title: 'Le tue note',        subtitle: 'Scrivi, disegna e crea piccole mappe per ogni capitolo.' }
  };

  // ---------- State ----------
  let chapters = loadChapters();
  let currentView = 'add';
  let activeCategoryFilters = new Set(); // empty = all
  let excludedBooks = new Set();
  let excludeSubchaptersBrowse = false;
  let excludeSubchaptersImport = false;
  let readFilter = 'all'; // 'unread' | 'all' | 'read'
  let suggestionIds = [];
  let favoritePickIds = [];
  let pendingImport = []; // { title, page, selected, isSubchapter, editing }
  let modalChapterId = null;
  let noteSaveTimers = {};
  let drawingSaveTimers = {};
  let collapsedNotes = new Set();
  let linkMode = { chapterId: null, fromNodeId: null };
  let collapsedBookKeys = new Set(); // book keys collapsed in Add view
  let collapsedNoteBookKeys = new Set(); // book keys collapsed in Notes view
  let editingNodeId = null;

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  const pageTitle = $('pageTitle');
  const pageSubtitle = $('pageSubtitle');
  const navButtons = $$('.nav-btn[data-target]');
  const views = $$('.view[data-view]');

  // Add view
  const manualForm = $('manualForm');
  const chapterBookInput = $('chapterBook');
  const chapterTitleInput = $('chapterTitle');
  const chapterPageInput = $('chapterPage');
  const chapterCategoryInput = $('chapterCategory');
  const chapterList = $('chapterList');
  const libraryCount = $('libraryCount');
  const clearAllBtn = $('clearAllBtn');
  const bookSuggestions = $('bookSuggestions');

  // OCR / import
  const indexPhotoInput = $('indexPhotoInput');
  const indexPhotoMultiInput = $('indexPhotoMultiInput');
  const scanBookInput = $('scanBook');
  const ocrStatus = $('ocrStatus');
  const importPreview = $('importPreview');
  const previewList = $('previewList');
  const previewCount = $('previewCount');
  const clearPreviewBtn = $('clearPreviewBtn');
  const confirmImportBtn = $('confirmImportBtn');
  const importCategoryInput = $('importCategory');
  const excludeSubchaptersImportInput = $('excludeSubchaptersImport');
  const ocrLangInput = $('ocrLang');
  const exportBackupBtn = $('exportBackupBtn');
  const importBackupInput = $('importBackupInput');
  const tryRecoverLocalBtn = $('tryRecoverLocalBtn');
  const backupStatus = $('backupStatus');

  // Explore view
  const moodFilters = $('moodFilters');
  const moodPills = $$('.mood-pill[data-mood]');
  const suggestionCardWrap = $('suggestionCard');
  const shuffleBtn = $('shuffleBtn');
  const bubblesGrid = $('bubblesGrid');
  const exploreCount = $('exploreCount');
  const exploreHeading = $('exploreHeading');
  const favoritesRow = $('favoritesRow');
  const shuffleFavoritesBtn = $('shuffleFavoritesBtn');
  const filtersToggle = $('filtersToggle');
  const filtersPanel = $('filtersPanel');
  const clearCategoryFilters = $('clearCategoryFilters');
  const clearBookFilters = $('clearBookFilters');
  const bookFilters = $('bookFilters');
  const excludeSubchaptersBrowseInput = $('excludeSubchaptersBrowse');
  const readFilterGroup = $('readFilterGroup');

  // Notes view
  const notesList = $('notesList');
  const notesSearch = $('notesSearch');

  // Modal
  const modalOverlay = $('modalOverlay');
  const modalClose = $('modalClose');
  const modalMood = $('modalMood');
  const modalTitle = $('modalTitle');
  const modalPage = $('modalPage');
  const modalTitleInput = $('modalTitleInput');
  const modalDescription = $('modalDescription');
  const modalNote = $('modalNote');
  const modalNoteSaved = $('modalNoteSaved');
  const modalGoNotes = $('modalGoNotes');
  const modalDelete = $('modalDelete');
  const modalReadToggle = $('modalReadToggle');
  const modalReadToggleText = $('modalReadToggleText');
  const modalFavToggle = $('modalFavToggle');
  const modalFavToggleText = $('modalFavToggleText');

  // ---------- Utilities ----------
  function uid() {
    return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeParse(str, fallback) {
    try { return JSON.parse(str); } catch (_) { return fallback; }
  }

  function normalizeTitle(str) {
    return String(str).replace(/\s+/g, ' ').trim();
  }

  function normalizeBook(str) {
    return String(str || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  function clampPage(value) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1) return null;
    return Math.min(n, 99999);
  }

  function categoryInfo(cat) {
    return CATEGORIES[cat] || CATEGORIES.altro;
  }

  function getChapter(id) {
    return chapters.find((c) => c.id === id) || null;
  }

  function setChapterRead(id, value) {
    const ch = getChapter(id);
    if (!ch) return;
    ch.read = !!value;
    saveChapters();
    renderLibrary();
    renderExplore();
    renderNotes();
    if (modalChapterId === id) syncModalReadUi(ch);
  }

  function setChapterFavorite(id, value) {
    const ch = getChapter(id);
    if (!ch) return;
    ch.favorite = !!value;
    saveChapters();
    renderLibrary();
    renderExplore();
    renderNotes();
    if (modalChapterId === id) syncModalFavoriteUi(ch);
  }

  function toggleChapterFavorite(id) {
    const ch = getChapter(id);
    if (!ch) return;
    setChapterFavorite(id, !ch.favorite);
  }

  function saveChapters() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chapters));
    } catch (err) {
      console.warn('Impossibile salvare i dati:', err);
    }
  }

  function normalizeCategory(value) {
    if (CATEGORIES[value]) return value;
    if (CATEGORY_MIGRATION[value]) return CATEGORY_MIGRATION[value];
    return 'altro';
  }

  function migrateChapter(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.title !== 'string') return null;
    const category = normalizeCategory(raw.category || raw.mood || 'altro');
    const mapNodes = Array.isArray(raw.mapNodes) ? raw.mapNodes
      .filter(n => n && typeof n === 'object')
      .map(n => ({
        id: typeof n.id === 'string' ? n.id : uid(),
        x: Number.isFinite(n.x) ? n.x : 20,
        y: Number.isFinite(n.y) ? n.y : 20,
        text: typeof n.text === 'string' ? n.text.slice(0, 80) : 'Idea'
      })).slice(0, 40) : [];
    const nodeIds = new Set(mapNodes.map(n => n.id));
    const mapLinks = Array.isArray(raw.mapLinks) ? raw.mapLinks
      .filter(l => l && typeof l === 'object' && nodeIds.has(l.from) && nodeIds.has(l.to) && l.from !== l.to)
      .map(l => ({ id: typeof l.id === 'string' ? l.id : uid(), from: l.from, to: l.to }))
      .slice(0, 80) : [];
    return {
      id: typeof raw.id === 'string' ? raw.id : uid(),
      title: normalizeTitle(raw.title).slice(0, 140) || 'Senza titolo',
      page: clampPage(raw.page) || 1,
      category,
      book: normalizeBook(raw.book || ''),
      note: typeof raw.note === 'string' ? raw.note : '',
      description: typeof raw.description === 'string' ? raw.description.slice(0, 240) : '',
      drawing: typeof raw.drawing === 'string' ? raw.drawing : '',
      mapNodes,
      mapLinks,
      read: !!raw.read,
      favorite: !!raw.favorite,
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now()
    };
  }

  function loadChapters() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) raw = localStorage.getItem(OLD_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(migrateChapter).filter(Boolean);
    } catch (err) {
      console.warn('Impossibile leggere i dati:', err);
      return [];
    }
  }

  function sortedChapters() {
    return chapters.slice().sort((a, b) => {
      const ba = (a.book || '').toLowerCase();
      const bb = (b.book || '').toLowerCase();
      if (ba !== bb) return ba.localeCompare(bb);
      if (a.page !== b.page) return a.page - b.page;
      return a.createdAt - b.createdAt;
    });
  }

  function formatPage(page) {
    return 'p. ' + page;
  }

  function getBookNames() {
    const seen = new Set();
    const names = [];
    for (const c of chapters) {
      const b = normalizeBook(c.book);
      if (!b) continue;
      const key = b.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      names.push(b);
    }
    names.sort((a, b) => a.localeCompare(b, 'it'));
    return names;
  }

  const SCAN_BOOK_KEY = 'capitoli_scan_book_v1';

  function loadScanBook() {
    try { return localStorage.getItem(SCAN_BOOK_KEY) || ''; } catch (_) { return ''; }
  }
  function saveScanBook(val) {
    try { localStorage.setItem(SCAN_BOOK_KEY, String(val || '')); } catch (_) {}
  }

  function renderBookSuggestions() {
    const names = getBookNames();
    if (bookSuggestions) {
      bookSuggestions.innerHTML = names.map((n) => `<option value="${escapeHtml(n)}"></option>`).join('');
    }
    const chipsWrap = document.getElementById('bookChips');
    if (chipsWrap) {
      if (names.length === 0) {
        chipsWrap.innerHTML = '<span class="book-chips-empty">Nessun libro ancora.</span>';
      } else {
        chipsWrap.innerHTML = names.map((n) => `<button type="button" class="book-chip" data-pick-book="${escapeHtml(n)}">${escapeHtml(n)}</button>`).join('');
      }
    }
  }

  // ---------- Navigation ----------
  function showView(name) {
    currentView = name;
    views.forEach((v) => v.classList.toggle('active', v.dataset.view === name));
    navButtons.forEach((btn) => {
      const active = btn.dataset.target === name;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });

    const meta = PAGE_TITLES[name] || PAGE_TITLES.add;
    if (pageTitle) pageTitle.textContent = meta.title;
    if (pageSubtitle) pageSubtitle.textContent = meta.subtitle;

    // Scroll to top of content area on switch (but keep it gentle)
    const topbar = document.querySelector('.topbar');
    if (topbar) {
      const y = window.scrollY;
      if (y > 10) window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (name === 'explore') renderExplore();
    if (name === 'notes') renderNotes();
    if (name === 'add') renderLibrary();
  }

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => showView(btn.dataset.target));
  });

  // ---------- Manual add ----------
  manualForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = normalizeTitle(chapterTitleInput.value);
    const page = clampPage(chapterPageInput.value);
    const category = CATEGORIES[chapterCategoryInput.value] ? chapterCategoryInput.value : 'altro';
    const book = normalizeBook(chapterBookInput.value);

    if (!title) {
      chapterTitleInput.focus();
      return;
    }
    if (page === null) {
      chapterPageInput.focus();
      return;
    }

    chapters.push({
      id: uid(),
      title: title.slice(0, 140),
      page,
      category,
      book,
      note: '',
      description: '',
      drawing: '',
      mapNodes: [],
      mapLinks: [],
      read: false,
      createdAt: Date.now()
    });
    saveChapters();

    const keepBook = book;
    manualForm.reset();
    chapterCategoryInput.value = category; // keep category for convenience
    chapterBookInput.value = keepBook; // keep book for quick multiple inserts
    chapterTitleInput.focus();
    renderLibrary();
    renderBookSuggestions();
    // Keep suggestion fresh
    suggestionIds = [];
  });

  // ---------- Library list (add view) ----------
  function renderLibrary() {
    const list = sortedChapters();
    const count = list.length;
    libraryCount.textContent = count === 0
      ? 'Nessun capitolo ancora.'
      : count === 1
        ? '1 capitolo salvato.'
        : count + ' capitoli salvati.';

    clearAllBtn.style.visibility = count === 0 ? 'hidden' : 'visible';
    renderBookSuggestions();

    if (count === 0) {
      chapterList.innerHTML = '';
      return;
    }

    // Group by book
    const groups = [];
    const map = new Map();
    for (const c of list) {
      const name = normalizeBook(c.book);
      const key = name ? name.toLowerCase() : '__senza_libro__';
      if (!map.has(key)) {
        const g = { key, name: name || 'Senza libro', items: [] };
        map.set(key, g);
        groups.push(g);
      }
      map.get(key).items.push(c);
    }

    chapterList.innerHTML = groups.map((g) => {
      const collapsed = collapsedBookKeys.has(g.key);
      const chaptersHtml = g.items.map((c) => {
        const m = categoryInfo(c.category);
        return `
          <div class="chapter-row" data-id="${escapeHtml(c.id)}">
            <span class="chapter-row-mood" style="background:${m.color}" title="${escapeHtml(m.label)}"></span>
            <div class="chapter-row-body">
              <div class="chapter-row-title">${escapeHtml(c.title)}</div>
              <div class="chapter-row-meta">${escapeHtml(m.label)}</div>
            </div>
            <span class="chapter-row-page">${formatPage(c.page)}</span>
            <button type="button" class="chapter-row-delete" data-delete-id="${escapeHtml(c.id)}" aria-label="Elimina capitolo" title="Elimina">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 7H18L17 20H7L6 7Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 7V5H15V7" stroke="currentColor" stroke-width="1.5"/><path d="M4 7H20" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
            </button>
          </div>
        `;
      }).join('');

      return `
        <div class="book-group ${collapsed ? 'collapsed' : ''}" data-book-group="${escapeHtml(g.key)}">
          <button type="button" class="book-group-header" data-toggle-book="${escapeHtml(g.key)}" aria-expanded="${collapsed ? 'false' : 'true'}">
            <span class="book-group-arrow" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M8 10L12 14L16 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </span>
            <span class="book-group-title">${escapeHtml(g.name)}</span>
            <span class="book-group-count">${g.items.length}</span>
          </button>
          <div class="book-group-items" ${collapsed ? 'hidden' : ''}>
            ${chaptersHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  chapterList.addEventListener('click', (e) => {
    const toggleBook = e.target.closest('[data-toggle-book]');
    if (toggleBook) {
      const key = toggleBook.getAttribute('data-toggle-book');
      if (!key) return;
      if (collapsedBookKeys.has(key)) collapsedBookKeys.delete(key);
      else collapsedBookKeys.add(key);
      renderLibrary();
      return;
    }
    const btn = e.target.closest('[data-delete-id]');
    if (!btn) return;
    const id = btn.getAttribute('data-delete-id');
    deleteChapter(id);
  });

  document.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-pick-book]');
    if (!pick) return;
    const name = pick.getAttribute('data-pick-book') || '';
    if (chapterBookInput) {
      chapterBookInput.value = name;
      chapterBookInput.focus();
    }
    if (scanBookInput) {
      scanBookInput.value = name;
      saveScanBook(name);
    }
  });

  if (scanBookInput) {
    scanBookInput.addEventListener('input', () => saveScanBook(scanBookInput.value));
  }

  if (ocrLangInput) {
    ocrLangInput.addEventListener('change', () => {
      localStorage.setItem(OCR_LANG_KEY, getOcrLang());
    });
  }

  if (exportBackupBtn) {
    exportBackupBtn.addEventListener('click', () => {
      try {
        const ts = new Date();
        const stamp = ts.toISOString().slice(0,19).replace(/[:T]/g,'-');
        downloadJson(`skill-your-mind-backup-${stamp}.json`, buildBackupPayload());
        setBackupStatus('Backup esportato. Salvalo su Files/iCloud per sicurezza.', 'success');
      } catch (err) {
        console.error(err);
        setBackupStatus('Errore durante esportazione backup.', 'error');
      }
    });
  }

  if (importBackupInput) {
    importBackupInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        setBackupStatus('Importazione backup in corso...', 'busy');
        const { added, total } = await importBackupFromFile(file);
        const skipped = Math.max(0, total - added);
        setBackupStatus(`Backup importato: ${added} capitoli aggiunti${skipped ? `, ${skipped} già presenti (saltati)` : ''}.`, 'success');
      } catch (err) {
        console.error(err);
        setBackupStatus('Impossibile importare il backup. Controlla il file.', 'error');
      }
    });
  }

  if (tryRecoverLocalBtn) {
    tryRecoverLocalBtn.addEventListener('click', () => {
      const res = tryRecoverLocalData();
      if (res.recovered > 0) {
        setBackupStatus(`Recuperati ${res.recovered} capitoli dalla memoria locale di questo stesso sito/browser${res.foundKey ? ` (${res.foundKey})` : ''}.`, 'success');
      } else if (res.hadCurrent) {
        setBackupStatus('Su questo link/browser risultano già presenti dati (o non c\'è nulla da migrare). Se la vecchia versione era su un altro link/origine, apri la vecchia versione e usa "Esporta backup", poi qui "Importa backup".', '');
      } else if (res.hadOld) {
        setBackupStatus('Trovata memoria vecchia ma non leggibile. Prova a importare un file di backup se lo hai.', 'error');
      } else {
        setBackupStatus('Nessun dato locale trovato su questo link/browser. Su iPhone i dati sono salvati per sito/origine (Safari/PWA): se hai usato un altro indirizzo (es. IP locale diverso o hosting diverso), i dati stanno lì. Apri la vecchia versione, fai "Esporta backup" e importalo qui.', '');
      }
    });
  }

  if (excludeSubchaptersImportInput) {
    excludeSubchaptersImportInput.addEventListener('change', () => {
      excludeSubchaptersImport = !!excludeSubchaptersImportInput.checked;
      if (pendingImport.length) {
        pendingImport.forEach(it => {
          it.isSubchapter = isSubchapterTitle(it.title);
          if (excludeSubchaptersImport && it.isSubchapter) it.selected = false;
          if (!excludeSubchaptersImport && it.isSubchapter) it.selected = true; // ripristina selezione quando disattivi
        });
        renderPreview();
        const subCount = pendingImport.filter(x => x.isSubchapter).length;
        if (subCount) {
          const sel = pendingImport.filter(x => x.selected).length;
          setOcrStatus(`${sel} di ${pendingImport.length} selezionati (${subCount} sottocapitoli rilevati).`, 'success');
        }
      }
    });
  }

  if (excludeSubchaptersBrowseInput) {
    excludeSubchaptersBrowseInput.addEventListener('change', () => {
      excludeSubchaptersBrowse = !!excludeSubchaptersBrowseInput.checked;
      suggestionIds = [];
      renderExplore();
    });
  }

  if (readFilterGroup) {
    readFilterGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-read-filter]');
      if (!btn) return;
      const val = btn.getAttribute('data-read-filter');
      if (!val) return;
      readFilter = val;
      suggestionIds = [];
      renderExplore();
    });
  }

  function deleteChapter(id) {
    const ch = getChapter(id);
    if (!ch) return;
    const ok = window.confirm('Eliminare "' + ch.title + '"?');
    if (!ok) return;
    chapters = chapters.filter((c) => c.id !== id);
    suggestionIds = suggestionIds.filter(x => x !== id);
    saveChapters();
    renderLibrary();
    renderExplore();
    renderNotes();
    if (modalChapterId === id) closeModal();
  }

  clearAllBtn.addEventListener('click', () => {
    if (chapters.length === 0) return;
    const ok = window.confirm('Eliminare tutti i capitoli salvati? Questa azione non si può annullare.');
    if (!ok) return;
    chapters = [];
    suggestionIds = [];
    saveChapters();
    renderLibrary();
    renderExplore();
    renderNotes();
  });

  function setBackupStatus(message, type) {
    if (!backupStatus) return;
    backupStatus.className = 'ocr-status' + (type ? ' ' + type : '');
    backupStatus.textContent = message || '';
  }

  function buildBackupPayload() {
    return {
      app: 'Skill Your Mind',
      version: 2,
      exportedAt: new Date().toISOString(),
      storageKey: STORAGE_KEY,
      chapters,
      scanBook: localStorage.getItem(SCAN_BOOK_KEY) || '',
      ocrLang: localStorage.getItem(OCR_LANG_KEY) || 'ita+eng'
    };
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function normalizeImportedChapters(arr) {
    if (!Array.isArray(arr)) return [];
    const cleaned = [];
    const seen = new Set();
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object') continue;
      const title = normalizeTitle(raw.title).slice(0, 140);
      const page = clampPage(raw.page);
      const book = normalizeBook(raw.book);
      if (!title || page === null) continue;
      const key = (book.toLowerCase() + '|' + title.toLowerCase() + '|' + page);
      if (seen.has(key)) continue;
      seen.add(key);
      const cat = (raw.category && CATEGORIES[raw.category]) ? raw.category : 'altro';
      cleaned.push({
        id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
        title,
        page,
        category: cat,
        book,
        note: typeof raw.note === 'string' ? raw.note : '',
        description: typeof raw.description === 'string' ? raw.description.slice(0, 240) : '',
        drawing: typeof raw.drawing === 'string' ? raw.drawing : '',
        mapNodes: Array.isArray(raw.mapNodes) ? raw.mapNodes : [],
        mapLinks: Array.isArray(raw.mapLinks) ? raw.mapLinks : [],
        read: !!raw.read,
        favorite: !!raw.favorite,
        createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now()
      });
    }
    return cleaned;
  }

  function mergeChapters(existing, incoming) {
    const merged = [...existing];
    const seen = new Set(existing.map(c => ((c.book || '').toLowerCase().trim() + '|' + c.title.toLowerCase().trim() + '|' + c.page)));
    let added = 0;
    for (const c of incoming) {
      const key = ((c.book || '').toLowerCase().trim() + '|' + c.title.toLowerCase().trim() + '|' + c.page);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...c, id: uid() });
      added++;
    }
    return { merged, added };
  }

  async function importBackupFromFile(file) {
    const text = await file.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch (_) { throw new Error('JSON non valido'); }
    const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.chapters) ? parsed.chapters : null);
    if (!arr) throw new Error('Formato backup non riconosciuto');
    const incoming = normalizeImportedChapters(arr);
    if (!incoming.length) throw new Error('Nessun capitolo valido trovato nel backup');
    const { merged, added } = mergeChapters(chapters, incoming);
    chapters = merged;
    saveChapters();
    renderBookSuggestions();
    renderLibrary();
    renderExplore();
    renderNotes();
    if (parsed && typeof parsed.scanBook === 'string' && parsed.scanBook.trim() && scanBookInput) {
      scanBookInput.value = parsed.scanBook.trim();
      saveScanBook(parsed.scanBook.trim());
    }
    if (parsed && typeof parsed.ocrLang === 'string') {
      localStorage.setItem(OCR_LANG_KEY, parsed.ocrLang);
      loadOcrLangSetting();
    }
    return { added, total: incoming.length };
  }

  function tryRecoverLocalData() {
    // Best-effort: only works if this is the same origin/browser storage container.
    const hadCurrent = !!localStorage.getItem(STORAGE_KEY);
    const hadOld = !!localStorage.getItem(OLD_STORAGE_KEY);
    let recovered = 0;
    let foundKey = '';

    // If current key is empty/missing, try known legacy key first, then any capitoli_app_* key.
    const currentRaw = localStorage.getItem(STORAGE_KEY);
    const currentParsed = currentRaw ? safeParse(currentRaw, []) : [];
    const currentHasData = Array.isArray(currentParsed) && currentParsed.length > 0;

    if (!currentHasData) {
      const candidateKeys = [OLD_STORAGE_KEY];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^capitoli_app_/i.test(k) && k !== STORAGE_KEY && !candidateKeys.includes(k)) candidateKeys.push(k);
      }
      for (const k of candidateKeys) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const cleaned = normalizeImportedChapters(safeParse(raw, []));
        if (cleaned.length) {
          chapters = cleaned;
          saveChapters();
          recovered = cleaned.length;
          foundKey = k;
          break;
        }
      }
    }

    renderBookSuggestions();
    renderLibrary();
    renderExplore();
    renderNotes();
    return { recovered, hadCurrent: hadCurrent || currentHasData, hadOld, foundKey };
  }

  // ---------- OCR / Index photo import ----------
  indexPhotoInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      await runOcrFromFiles([file]);
    } catch (err) {
      console.error('OCR import error:', err);
      setOcrStatus('Errore durante l\'importazione della foto. Riprova.', 'error');
    }
  });

  if (indexPhotoMultiInput) {
    indexPhotoMultiInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      try {
        await runOcrFromFiles(files);
      } catch (err) {
        console.error('OCR import error:', err);
        setOcrStatus('Errore durante l\'importazione delle foto. Riprova.', 'error');
      }
    });
  }

  async function runOcrFromFiles(files) {
    pendingImport = [];
    renderPreview();
    let totalFound = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setOcrStatus(`<span>Preparazione immagine ${i + 1} di ${files.length}...</span><div class="progress-bar"><div class="progress-bar-fill" id="ocrBar" style="width:4%"></div></div>`, 'busy');
      const items = await runOcrSingle(file, i + 1, files.length);
      for (const it of items) {
        // dedupe across multiple photos
        const key = it.title.toLowerCase() + '|' + (it.page == null ? 'nopage' : it.page);
        if (!pendingImport.some(p => (p.title.toLowerCase() + '|' + (p.page == null ? 'nopage' : p.page)) === key)) {
          pendingImport.push({ ...it, selected: true, editing: false, isSubchapter: isSubchapterTitle(it.title) });
          totalFound++;
        }
      }
    }

    if (!pendingImport.length) {
      setOcrStatus('Nessun capitolo riconosciuto. Prova con foto più nitide e dritte (pagina piatta, luce uniforme). Se i titoli vengono riconosciuti senza pagina, potrai inserirla manualmente.', 'error');
      renderPreview();
      return;
    }

    if (excludeSubchaptersImport) {
      pendingImport.forEach(it => { if (it.isSubchapter) it.selected = false; });
    }
    // auto-open edit for missing pages
    pendingImport.forEach(it => { if (it.page == null) { it.editing = true; it.selected = true; } });
    const book = normalizeBook(scanBookInput ? scanBookInput.value : '');
    const bookMsg = book ? ' per "' + escapeHtml(book) + '"' : '';
    const subCount = pendingImport.filter(x => x.isSubchapter).length;
    const missingCount = pendingImport.filter(x => x.page == null).length;
    const parts = [];
    if (subCount) parts.push(`${subCount} sottocapitoli rilevati`);
    if (missingCount) parts.push(`${missingCount} senza pagina da inserire`);
    const extraMsg = parts.length ? ` (${parts.join(', ')})` : '';
    setOcrStatus(`Trovati ${pendingImport.length} possibili capitoli${bookMsg}${extraMsg}. Controlla e conferma l'importazione.`, 'success');
    renderPreview();
  }

  function setOcrStatus(message, type) {
    ocrStatus.className = 'ocr-status' + (type ? ' ' + type : '');
    ocrStatus.innerHTML = message;
  }

  async function preprocessImageForOcr(file) {
    // Improve OCR by upscaling small images and boosting contrast/grayscale.
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('read error'));
        reader.readAsDataURL(file);
      });
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('img error'));
        i.src = dataUrl;
      });
      const maxW = 1800;
      const scale = Math.min(2, maxW / Math.max(1, img.width), 2800 / Math.max(1, img.height));
      const w = Math.max(1, Math.round(img.width * (scale < 1 ? scale : Math.max(1, scale))));
      const h = Math.max(1, Math.round(img.height * (scale < 1 ? scale : Math.max(1, scale))));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      // contrast + grayscale
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const contrast = 1.25;
      const intercept = 128 * (1 - contrast);
      for (let i = 0; i < d.length; i += 4) {
        const gray = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        const v = Math.max(0, Math.min(255, gray * contrast + intercept));
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      ctx.putImageData(imgData, 0, 0);
      return canvas.toDataURL('image/png');
    } catch (_) {
      return file; // fallback to original
    }
  }

  function getOcrLang() {
    const allowed = new Set(['ita+eng','ita','eng','spa','fra','deu','por','ita+eng+fra']);
    const v = (ocrLangInput && ocrLangInput.value) ? ocrLangInput.value : (localStorage.getItem(OCR_LANG_KEY) || 'ita+eng');
    return allowed.has(v) ? v : 'ita+eng';
  }

  function loadOcrLangSetting() {
    const v = localStorage.getItem(OCR_LANG_KEY) || 'ita+eng';
    if (ocrLangInput) ocrLangInput.value = getOcrLang();
    return v;
  }

  async function runOcrSingle(file, index, total) {
    if (!window.Tesseract) {
      setOcrStatus('Errore: libreria OCR non disponibile. Controlla la connessione e ricarica la pagina.', 'error');
      return [];
    }
    try {
      const source = await preprocessImageForOcr(file);
      const lang = getOcrLang();
      const result = await Tesseract.recognize(source, lang, {
        logger: (m) => {
          if (m && m.status) {
            const pct = Math.round((m.progress || 0) * 100);
            const label = statusLabel(m.status);
            const prefix = total > 1 ? `Foto ${index}/${total} · ` : '';
            const bar = document.getElementById('ocrBar');
            if (bar) bar.style.width = Math.max(6, pct) + '%';
            const langMsg = ` [${lang}]`;
            setOcrStatus('<span>' + escapeHtml(prefix + label + langMsg) + ' ' + pct + '%</span><div class="progress-bar"><div class="progress-bar-fill" id="ocrBar" style="width:' + Math.max(6, pct) + '%"></div></div>', 'busy');
          }
        }
      });
      const text = (result && result.data && result.data.text) ? result.data.text : '';
      return parseIndexText(text);
    } catch (err) {
      console.error('OCR error:', err);
      const lang = getOcrLang();
      setOcrStatus(`Errore nella lettura della foto ${index}${total > 1 ? ' di ' + total : ''} (lingua: ${escapeHtml(lang)}). Prova a cambiare lingua OCR, fare una foto più nitida, oppure inserire i capitoli manualmente.`, 'error');
      return [];
    }
  }

  function statusLabel(status) {
    const map = {
      'loading tesseract core': 'Caricamento motore OCR',
      'initializing tesseract': 'Inizializzazione',
      'loading language traineddata': 'Caricamento lingua',
      'initializing api': 'Preparazione',
      'recognizing text': 'Lettura testo'
    };
    return map[status] || 'Elaborazione';
  }

  /**
   * Parse raw OCR text into chapter entries.
   * Only keeps lines that look like a real chapter AND end with a page number.
   * Lines like "Prima parte", "Sezione 1", etc. without a page are ignored.
   */
  function parseIndexText(text) {
    const rawLines = String(text)
      .replace(/\r/g, '\n')
      .split('\n')
      .map((l) => l.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim())
      .filter((l) => l.length > 0);

    const items = [];
    const seen = new Set();

    for (let line of rawLines) {
      // normalize common OCR noise
      line = line
        .replace(/[·•∙⋅_…]+/g, ' ')
        .replace(/[“”]/g, '"')
        .replace(/[’‘]/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

      if (line.length < 3) continue;
      if (/^(indice|sommario|contents|index|pagina|pagine|page|pages)$/i.test(line)) continue;
      // Ignore section/part headings without page numbers (e.g. "Prima parte", "Parte II")
      if (isSectionHeading(line)) continue;

      const parsed = parseIndexLine(line);
      if (parsed) {
        const title = cleanTitle(parsed.title);
        const page = parsed.page;
        if (!isLikelyChapterTitle(title)) continue;
        if (page === null) continue;
        const key = title.toLowerCase() + '|' + page;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ title, page, pageMissing: false });
        continue;
      }

      // Title-only fallback (no page detected): keep only chapter-like lines
      const titleOnly = parseTitleOnlyLine(line);
      if (titleOnly) {
        const key = titleOnly.toLowerCase() + '|nopage';
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ title: titleOnly, page: null, pageMissing: true });
      }
    }

    // Merge simple orphan cases: a chapter title line followed by a line that is just a page number
    if (items.length === 0 || items.every(it => it.page === null)) {
      for (let i = 0; i < rawLines.length - 1; i++) {
        const a = cleanTitle(rawLines[i]);
        const b = rawLines[i + 1].match(/^(\d{1,4})$/);
        if (!b) continue;
        if (!isLikelyChapterTitle(a)) continue;
        if (isSectionHeading(a)) continue;
        const page = clampPage(b[1]);
        if (page === null) continue;
        const key = a.toLowerCase() + '|' + page;
        if (seen.has(key)) continue;
        // if we already added title-only version, replace/enrich it
        const titleOnlyKey = a.toLowerCase() + '|nopage';
        const existingIdx = items.findIndex(it => (it.title.toLowerCase() + '|nopage') === titleOnlyKey);
        if (existingIdx >= 0) {
          items[existingIdx] = { title: a, page, pageMissing: false };
          seen.add(key);
          continue;
        }
        seen.add(key);
        items.push({ title: a, page, pageMissing: false });
      }
    }

    return items;
  }

  function parseTitleOnlyLine(line) {
    const cleaned = cleanTitle(line)
      .replace(/\s*[:.\-–—]\s*$/g, '')
      .trim();
    if (!cleaned) return null;
    if (isSectionHeading(cleaned)) return null;
    if (!isLikelyChapterTitle(cleaned)) return null;
    // Accept only explicit chapter-like patterns to avoid importing random lines.
    if (/^(capitolo|chapter|chap\.?|cap\.?)\s*[0-9ivxlcdm]+\b/i.test(cleaned)) return cleaned;
    if (/^\d{1,3}(?:\.\d{1,3}){0,3}\s*[:.\-–—)\]]?\s+[A-Za-zÀ-ÖØ-öø-ÿ]/.test(cleaned)) return cleaned;
    // also accept "Titolo" style when it contains letters and looks like a short heading but no trailing page
    // be conservative: require at least 2 words or a leading number
    if (/^[A-Za-zÀ-ÖØ-öø-ÿ][^0-9]{3,}$/.test(cleaned) && cleaned.split(/\s+/).length >= 2 && cleaned.split(/\s+/).length <= 10) {
      // avoid common non-title lines
      if (/^(isbn|copyright|www\.|http)/i.test(cleaned)) return null;
      return cleaned;
    }
    return null;
  }

  function parseIndexLine(line) {
    // "Capitolo 1 - Titolo .... 12" / "Chapter 2: Title 45"
    let m = line.match(/^(capitolo|chapter|chap\.?|cap\.?)\s*([0-9ivxlcdm]+)\s*[:.\-–—)\s]+(.+?)\s+(\d{1,4})\s*$/i);
    if (m) return { title: cleanTitle((m[1] + ' ' + m[2] + ' ' + m[3]).trim()), page: clampPage(m[4]) };

    // "1. Titolo .... 12" (numbered chapter at start, page at end)
    m = line.match(/^(\d{1,3})\s*[:.\-–—)\]]\s+(.+?)\s+(\d{1,4})\s*$/);
    if (m) {
      const title = cleanTitle(m[2]);
      // guard: avoid "2024 Something 12" being misread; keep only plausible chapter/page
      if (title.length >= 2) return { title: cleanTitle(m[1] + '. ' + title), page: clampPage(m[3]) };
    }

    // "Titolo .... 12" (most common)
    m = line.match(/^(.+?)\s*[.\-–—·_ ]{2,}\s*(\d{1,4})\s*$/);
    if (m) return { title: cleanTitle(m[1]), page: clampPage(m[2]) };

    // "Titolo   12" (space separated, page at end)
    m = line.match(/^(.+?)\s{2,}(\d{1,4})\s*$/);
    if (m) return { title: cleanTitle(m[1]), page: clampPage(m[2]) };

    // "Titolo 12" (single space, conservative)
    m = line.match(/^(.{4,}?)\s+(\d{1,4})\s*$/);
    if (m) {
      const t = cleanTitle(m[1]);
      if (/[a-zA-ZÀ-ÖØ-öø-ÿ]/.test(t) && !/\b(parte|part|sezione|section|libro|book|volume|vol\.?)$/i.test(t)) {
        return { title: t, page: clampPage(m[2]) };
      }
    }

    // "12 Titolo" (page first) - accept only if clearly a chapter-like title
    m = line.match(/^(\d{1,4})\s+(.{4,})$/);
    if (m) {
      const t = cleanTitle(m[2]);
      if (/^(capitolo|chapter|chap\.?|cap\.?)/i.test(t)) {
        return { title: t, page: clampPage(m[1]) };
      }
    }

    return null;
  }

  function cleanTitle(title) {
    return String(title)
      .replace(/[.\-–—_·•∙⋅…\s]+$/g, '')
      .replace(/^[.\-–—_·•∙⋅…\s]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isSubchapterTitle(title) {
    const t = normalizeTitle(title);
    // matches 2.3.4, 2.3.4.1, 1.2.3 etc (3+ numeric levels) at start
    return /^\d+(?:\.\d+){2,}\b/.test(t);
  }

  function isSectionHeading(line) {
    const t = cleanTitle(line).toLowerCase();
    // no page number and looks like a part/section divider
    if (/\b\d{1,4}\s*$/.test(line)) return false;
    return /^(prima|seconda|terza|quarta|quinta|sesta|settima|ottava|nona|decima)\s+parte\b/.test(t)
      || /^(parte|part|sezione|section|libro|book|volume|vol\.?)(\s+[0-9ivxlcdm]+|\s+(prima|seconda|terza|quarta|quinta|uno|due|tre|quattro|cinque))?\b/.test(t)
      || /^(introduzione|premessa|prefazione|prologo|epilogo|conclusione|ringraziamenti|bibliografia|indice|appendice)\b/.test(t) && !/\d/.test(t);
  }

  function isLikelyChapterTitle(title) {
    if (!title) return false;
    if (title.length < 2 || title.length > 140) return false;
    const letters = (title.match(/[a-zA-ZÀ-ÖØ-öø-ÿ]/g) || []).length;
    if (letters < 2) return false;
    // reject pure section labels that slipped through
    if (isSectionHeading(title)) return false;
    // reject lines that are mostly numbers/punctuation
    const digits = (title.match(/\d/g) || []).length;
    if (digits > letters * 2 && !/^capitolo|^chapter|^cap\.?/i.test(title)) return false;
    return true;
  }

  function renderPreview() {
    if (!pendingImport.length) {
      importPreview.classList.add('hidden');
      previewList.innerHTML = '';
      previewCount.textContent = '0 capitoli';
      return;
    }

    importPreview.classList.remove('hidden');
    const selectedCount = pendingImport.filter((x) => x.selected).length;
    previewCount.textContent = selectedCount + ' di ' + pendingImport.length + ' selezionati';

    previewList.innerHTML = pendingImport.map((item, index) => {
      const missingPage = item.page == null;
      return `
      <div class="preview-item ${item.editing ? 'editing' : ''} ${missingPage ? 'missing-page' : ''}" data-preview-index="${index}">
        <input type="checkbox" data-import-index="${index}" ${item.selected ? 'checked' : ''} />
        <div class="preview-item-main">
          <span class="preview-title">${escapeHtml(item.title)}</span>
          <div class="preview-edit-row">
            <input type="text" class="preview-edit-title" data-edit-title="${index}" value="${escapeHtml(item.title)}" maxlength="140" placeholder="Titolo capitolo" />
          </div>
          ${missingPage ? '<div class="preview-missing-hint">Pagina non rilevata: inseriscila manualmente</div>' : ''}
        </div>
        <div class="preview-page-field">
          <label class="preview-page-label" for="page-${index}">Pag.</label>
          <input id="page-${index}" type="number" class="preview-page-input ${missingPage ? 'needs-page' : ''}" data-edit-page="${index}" value="${item.page ?? ''}" min="1" max="99999" inputmode="numeric" placeholder="?" />
        </div>
        <button type="button" class="icon-btn ${item.editing ? 'active' : ''}" data-edit-import="${index}" aria-label="Modifica capitolo" title="Modifica">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M15.5 4.5L19.5 8.5L8.5 19.5H4.5V15.5L15.5 4.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
        </button>
      </div>`;
    }).join('');
  }

  previewList.addEventListener('change', (e) => {
    const cb = e.target.closest('[data-import-index]');
    if (cb) {
      const idx = parseInt(cb.getAttribute('data-import-index'), 10);
      if (!Number.isFinite(idx) || !pendingImport[idx]) return;
      pendingImport[idx].selected = cb.checked;
      const selectedCount = pendingImport.filter((x) => x.selected).length;
      previewCount.textContent = selectedCount + ' di ' + pendingImport.length + ' selezionati';
      return;
    }
  });

  previewList.addEventListener('input', (e) => {
    const titleInput = e.target.closest('[data-edit-title]');
    if (titleInput) {
      const idx = parseInt(titleInput.getAttribute('data-edit-title'), 10);
      if (pendingImport[idx]) {
        pendingImport[idx].title = titleInput.value;
        pendingImport[idx].isSubchapter = isSubchapterTitle(titleInput.value);
      }
      return;
    }
    const pageInput = e.target.closest('[data-edit-page]');
    if (pageInput) {
      const idx = parseInt(pageInput.getAttribute('data-edit-page'), 10);
      const p = clampPage(pageInput.value);
      if (pendingImport[idx]) {
        pendingImport[idx].page = p; // can be null while typing
        pendingImport[idx].pageMissing = (p === null);
      }
      // page is edited via the visible page input; no separate badge to sync now
      const row = pageInput.closest('.preview-item');
      if (row) row.classList.toggle('missing-page', p === null);
      if (p !== null) pageInput.classList.remove('needs-page');
    }
  });

  previewList.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-import]');
    if (!editBtn) return;
    e.preventDefault();
    const idx = parseInt(editBtn.getAttribute('data-edit-import'), 10);
    if (!pendingImport[idx]) return;
    pendingImport[idx].editing = !pendingImport[idx].editing;
    // normalize title on close, but keep missing page visible for manual input
    if (!pendingImport[idx].editing) {
      pendingImport[idx].title = normalizeTitle(pendingImport[idx].title) || pendingImport[idx].title || 'Capitolo';
      // do not force page=1 if missing; user may fill it later
    }
    renderPreview();
    if (pendingImport[idx] && pendingImport[idx].editing) {
      const input = previewList.querySelector('[data-edit-page="' + idx + '"]');
      if (input && pendingImport[idx].page == null) input.focus();
      else {
        const t = previewList.querySelector('[data-edit-title="' + idx + '"]');
        if (t) t.focus();
      }
    }
  });

  clearPreviewBtn.addEventListener('click', () => {
    pendingImport = [];
    renderPreview();
    setOcrStatus('', '');
  });

  confirmImportBtn.addEventListener('click', () => {
    const selected = pendingImport.filter((x) => x.selected);
    if (selected.length === 0) {
      setOcrStatus('Seleziona almeno un capitolo da importare.', 'error');
      return;
    }

    // require page for selected items
    const missing = selected.filter(x => clampPage(x.page) === null);
    if (missing.length > 0) {
      pendingImport.forEach(it => { if (it.selected && clampPage(it.page) === null) it.editing = true; });
      renderPreview();
      setOcrStatus(`Inserisci la pagina per ${missing.length} capitolo/i selezionato/i (campo pagina).`, 'error');
      // focus first missing page input
      requestAnimationFrame(() => {
        const first = pendingImport.findIndex(it => it.selected && clampPage(it.page) === null);
        if (first >= 0) {
          const inp = previewList.querySelector('[data-edit-page="' + first + '"]');
          if (inp) inp.focus();
        }
      });
      return;
    }

    const category = CATEGORIES[importCategoryInput.value] ? importCategoryInput.value : 'altro';
    const book = normalizeBook(scanBookInput ? scanBookInput.value : '');
    let added = 0;

    for (const item of selected) {
      const title = normalizeTitle(item.title).slice(0, 140);
      const page = clampPage(item.page);
      if (!title || page === null) continue;
      // avoid exact duplicates (same title + page + book)
      const exists = chapters.some((c) => c.title.toLowerCase() === title.toLowerCase() && c.page === page && (c.book || '').toLowerCase() === book.toLowerCase());
      if (exists) continue;
      chapters.push({
        id: uid(),
        title,
        page,
        category,
        book,
        note: '',
        description: '',
        drawing: '',
        mapNodes: [],
        mapLinks: [],
        read: false,
        favorite: false,
        createdAt: Date.now()
      });
      added++;
    }

    saveChapters();
    renderLibrary();
    renderExplore();
    renderBookSuggestions();
    suggestionIds = [];

    const skipped = selected.length - added;
    let msg = added === 1 ? '1 capitolo importato.' : added + ' capitoli importati.';
    if (skipped > 0) msg += ' ' + skipped + ' già presenti (saltati).';
    if (book) msg += ' Libro: "' + book + '".';
    setOcrStatus(msg, 'success');

    pendingImport = [];
    renderPreview();
  });

  // ---------- Explore view ----------
  if (moodFilters) {
    moodFilters.addEventListener('click', (e) => {
      const pill = e.target.closest('.mood-pill[data-mood]');
      if (!pill) return;
      const val = pill.getAttribute('data-mood');
      if (!val) return;
      if (activeCategoryFilters.has(val)) activeCategoryFilters.delete(val);
      else activeCategoryFilters.add(val);
      suggestionIds = [];
      renderExplore();
    });
  }

  if (filtersToggle && filtersPanel) {
    filtersToggle.addEventListener('click', () => {
      const open = filtersPanel.classList.toggle('hidden') === false;
      filtersToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      filtersToggle.classList.toggle('active', open);
    });
  }
  if (clearCategoryFilters) {
    clearCategoryFilters.addEventListener('click', () => { activeCategoryFilters.clear(); suggestionIds = []; renderExplore(); });
  }
  if (clearBookFilters) {
    clearBookFilters.addEventListener('click', () => { excludedBooks.clear(); renderExplore(); });
  }
  if (bookFilters) {
    bookFilters.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-filter-book]');
      if (!chip) return;
      const name = chip.getAttribute('data-filter-book') || '';
      const key = name.toLowerCase();
      if (excludedBooks.has(key)) excludedBooks.delete(key);
      else excludedBooks.add(key);
      renderExplore();
    });
  }

  shuffleBtn.addEventListener('click', () => {
    pickSuggestions(true);
    renderSuggestion();
  });

  if (shuffleFavoritesBtn) {
    shuffleFavoritesBtn.addEventListener('click', () => {
      pickFavorites(true);
      renderFavorites();
    });
  }

  // Swipe on destiny cards: left = read, right = favorite
  let swipeState = null;
  suggestionCardWrap.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('[data-swipe-card]');
    if (!card) return;
    if (e.target.closest('button')) return;
    swipeState = { id: card.getAttribute('data-swipe-card'), card, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, active: false, pointerId: e.pointerId };
  });
  suggestionCardWrap.addEventListener('pointermove', (e) => {
    if (!swipeState || e.pointerId !== swipeState.pointerId) return;
    swipeState.dx = e.clientX - swipeState.startX;
    swipeState.dy = e.clientY - swipeState.startY;
    if (!swipeState.active) {
      if (Math.abs(swipeState.dx) < 8 && Math.abs(swipeState.dy) < 8) return;
      if (Math.abs(swipeState.dx) > Math.abs(swipeState.dy)) {
        swipeState.active = true;
        try { swipeState.card.setPointerCapture(e.pointerId); } catch (_) {}
      } else {
        swipeState = null;
        return;
      }
    }
    const dx = Math.max(-140, Math.min(140, swipeState.dx));
    swipeState.card.style.transition = 'none';
    swipeState.card.style.transform = `translateX(${dx}px)`;
    const readBadge = swipeState.card.parentElement.querySelector('.destiny-read-badge');
    const favBadge = swipeState.card.parentElement.querySelector('.destiny-swipe-badge.left');
    if (readBadge) readBadge.style.opacity = dx < 0 ? String(Math.min(1, Math.abs(dx) / 90)) : '0';
    if (favBadge) favBadge.style.opacity = dx > 0 ? String(Math.min(1, Math.abs(dx) / 90)) : '0';
    e.preventDefault();
  });
  function endSwipe(e) {
    if (!swipeState || (e && e.pointerId !== undefined && e.pointerId !== swipeState.pointerId)) return;
    const { card, id, dx, active } = swipeState;
    if (active) {
      card.style.transition = 'transform 180ms ease, opacity 180ms ease';
      const readBadge = card.parentElement.querySelector('.destiny-read-badge');
      const favBadge = card.parentElement.querySelector('.destiny-swipe-badge.left');
      if (dx < -90) {
        card.style.transform = 'translateX(-120%)';
        card.style.opacity = '0.4';
        if (readBadge) readBadge.style.opacity = '1';
        if (favBadge) favBadge.style.opacity = '0';
        card._suppressOpen = true;
        setTimeout(() => { setChapterRead(id, true); }, 150);
      } else if (dx > 90) {
        card.style.transform = 'translateX(0px)';
        card.style.opacity = '';
        if (favBadge) favBadge.style.opacity = '1';
        if (readBadge) readBadge.style.opacity = '0';
        card._suppressOpen = true;
        setChapterFavorite(id, true);
        setTimeout(() => {
          card.style.transform = '';
          if (favBadge) favBadge.style.opacity = '';
          card._suppressOpen = false;
        }, 180);
      } else {
        card.style.transform = '';
        card.style.opacity = '';
        if (readBadge) readBadge.style.opacity = '';
        if (favBadge) favBadge.style.opacity = '';
        card._suppressOpen = true; // prevent accidental open after swipe gesture
        setTimeout(() => { card._suppressOpen = false; }, 0);
      }
    }
    swipeState = null;
  }
  suggestionCardWrap.addEventListener('pointerup', endSwipe);
  suggestionCardWrap.addEventListener('pointercancel', endSwipe);

  function matchesReadFilter(ch) {
    if (readFilter === 'read') return !!ch.read;
    if (readFilter === 'all') return true;
    return !ch.read; // unread default
  }

  function getBasePool() {
    return sortedChapters().filter(c => {
      if (excludedBooks.has((c.book || '').toLowerCase().trim())) return false;
      if (excludeSubchaptersBrowse && isSubchapterTitle(c.title)) return false;
      if (!matchesReadFilter(c)) return false;
      return true;
    });
  }

  function getFilteredChapters() {
    const list = getBasePool();
    if (activeCategoryFilters.size === 0) return list;
    return list.filter((c) => activeCategoryFilters.has(c.category));
  }

  function getDestinyPool() {
    // destiny always excludes read chapters
    return sortedChapters().filter(c => {
      if (c.read) return false;
      if (excludedBooks.has((c.book || '').toLowerCase().trim())) return false;
      if (excludeSubchaptersBrowse && isSubchapterTitle(c.title)) return false;
      if (activeCategoryFilters.size > 0 && !activeCategoryFilters.has(c.category)) return false;
      return true;
    });
  }

  function getFavoritesPool() {
    return sortedChapters().filter(c => c.favorite);
  }

  function pickFavorites(forceNew) {
    const pool = getFavoritesPool();
    if (!pool.length) { favoritePickIds = []; return; }
    const desired = Math.min(3, pool.length);
    let result = [];
    if (!forceNew && Array.isArray(favoritePickIds)) {
      result = favoritePickIds.filter(id => pool.some(c => c.id === id)).slice(0, desired);
    }
    let candidates = pool.filter(c => !result.includes(c.id));
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    while (result.length < desired && candidates.length) result.push(candidates.shift().id);
    const same = forceNew && favoritePickIds.length === result.length && result.every(id => favoritePickIds.includes(id));
    if (same && pool.length > desired) { favoritePickIds = []; return pickFavorites(true); }
    favoritePickIds = result;
  }

  function renderFavorites() {
    if (!favoritesRow) return;
    const pool = getFavoritesPool();
    if (!pool.length) {
      favoritesRow.innerHTML = `
        <div class="favorites-empty">Nessun preferito ancora. Scorri a destra una card nel destino (o usa la stella) per aggiungerla.</div>
      `;
      return;
    }
    pickFavorites(false);
    const picks = favoritePickIds.map(id => getChapter(id)).filter(Boolean).filter(c => c.favorite);
    if (picks.length !== favoritePickIds.length) favoritePickIds = picks.map(p => p.id);
    if (!picks.length) { favoritePickIds = []; return renderFavorites(); }

    favoritesRow.innerHTML = picks.map((ch) => {
      const m = categoryInfo(ch.category);
      return `
        <button type="button" class="fav-card" data-open-chapter="${escapeHtml(ch.id)}" style="--glow:${m.color}">
          <div class="fav-card-top">
            <span class="destiny-tag"><span class="dot" style="background:${m.color}"></span>${escapeHtml(m.label)}</span>
            <span class="destiny-page">p. ${ch.page}</span>
          </div>
          ${ch.book ? `<div class="destiny-book">${escapeHtml(ch.book)}</div>` : ''}
          <div class="fav-title">${escapeHtml(ch.title)}</div>
        </button>
      `;
    }).join('');
  }

  function pickSuggestions(forceNew) {
    const pool = getDestinyPool();
    if (pool.length === 0) { suggestionIds = []; return; }
    const desired = Math.min(10, pool.length);

    // Preserve some picks if not forcing, but refresh a few for variety
    let result = [];
    if (!forceNew && Array.isArray(suggestionIds)) {
      result = suggestionIds.filter(id => pool.some(c => c.id === id)).slice(0, desired);
    }

    // Shuffle helper
    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };

    // Build weighted candidates to vary genres a bit
    const counts = {};
    result.forEach(id => { const c = getChapter(id); if (c) counts[c.category] = (counts[c.category] || 0) + 1; });
    let candidates = pool.filter(c => !result.includes(c.id));
    shuffle(candidates);
    // soft preference: prefer categories used less so far
    candidates.sort((a,b) => (counts[a.category]||0) - (counts[b.category]||0) + (Math.random() - 0.5) * 0.8);

    while (result.length < desired && candidates.length) {
      // pick from the front window for slight randomness while keeping variety
      const windowSize = Math.min(4, candidates.length);
      const idx = Math.floor(Math.random() * windowSize);
      const picked = candidates.splice(idx, 1)[0];
      result.push(picked.id);
      counts[picked.category] = (counts[picked.category] || 0) + 1;
      candidates.sort((a,b) => (counts[a.category]||0) - (counts[b.category]||0) + (Math.random() - 0.5) * 0.8);
    }

    // avoid identical set when forcing
    const same = forceNew && suggestionIds.length === result.length && result.every(id => suggestionIds.includes(id));
    if (same && pool.length > desired) {
      suggestionIds = [];
      return pickSuggestions(true);
    }
    suggestionIds = result;
  }

  function renderSuggestion() {
    const pool = getDestinyPool();
    if (pool.length === 0) {
      suggestionCardWrap.innerHTML = `
        <div class="suggestion-empty destiny-empty">
          ${chapters.length === 0
            ? 'Aggiungi qualche capitolo e la Sezione del destino te ne proporrà 10 a caso.'
            : 'Nessun capitolo da leggere con questi filtri. (I capitoli segnati come letti sono esclusi dal destino)'}
        </div>
      `;
      return;
    }

    pickSuggestions(false);
    const picks = suggestionIds.map(id => getChapter(id)).filter(Boolean).filter(c => !c.read);
    if (picks.length !== suggestionIds.length) { suggestionIds = picks.map(p => p.id); }
    if (!picks.length) { suggestionIds = []; return renderSuggestion(); }

    suggestionCardWrap.innerHTML = `<div class="destiny-grid">${picks.map((ch, i) => {
      const m = categoryInfo(ch.category);
      const desc = (ch.description || '').trim();
      return `
        <div class="destiny-card-wrap-item" data-swipe-wrap="${escapeHtml(ch.id)}" style="--delay:${i * 0.02}s; --glow:${m.color}">
          <div class="destiny-swipe-badge left" aria-hidden="true">Preferito ★</div>
          <div class="destiny-read-badge" aria-hidden="true">Letto ✓</div>
          <div class="destiny-card ${ch.favorite ? 'is-favorite' : ''}" data-open-chapter="${escapeHtml(ch.id)}" data-swipe-card="${escapeHtml(ch.id)}" role="button" tabindex="0" aria-label="Apri capitolo ${escapeHtml(ch.title)}">
            <div class="destiny-swipe-hint">← Preferito · Letto →</div>
            <div class="destiny-card-top">
              <span class="destiny-tag"><span class="dot" style="background:${m.color}"></span>${escapeHtml(m.label)}</span>
              <div class="destiny-top-right">
                <span class="destiny-page">p. ${ch.page}</span>
                <button type="button" class="mark-fav-btn ${ch.favorite ? 'active' : ''}" data-toggle-fav="${escapeHtml(ch.id)}" aria-label="${ch.favorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}" title="${ch.favorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}">★</button>
                <button type="button" class="mark-read-btn" data-mark-read="${escapeHtml(ch.id)}" aria-label="Segna come letto" title="Segna come letto">✓</button>
              </div>
            </div>
            ${ch.book ? `<div class="destiny-book">${escapeHtml(ch.book)}</div>` : ''}
            <div class="destiny-title">${escapeHtml(ch.title)}</div>
            ${desc ? `<div class="destiny-desc">${escapeHtml(desc)}</div>` : `<div class="destiny-desc muted">Apri per aggiungere una descrizione…</div>`}
            <div class="destiny-open">Apri capitolo</div>
          </div>
        </div>`;
    }).join('')}</div>`;
  }

  function renderFiltersUI() {
    if (moodPills && moodPills.length) {
      moodPills.forEach((p) => {
        const v = p.getAttribute('data-mood');
        p.classList.toggle('active', activeCategoryFilters.has(v));
      });
    }
    if (readFilterGroup) {
      readFilterGroup.querySelectorAll('[data-read-filter]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-read-filter') === readFilter);
      });
    }
    if (bookFilters) {
      const books = getBookNames();
      if (books.length === 0) {
        bookFilters.innerHTML = '<span class="book-chips-empty">Nessun libro inserito.</span>';
      } else {
        bookFilters.innerHTML = books.map((name) => {
          const key = name.toLowerCase();
          const excluded = excludedBooks.has(key);
          return `<button type="button" class="book-chip ${excluded ? 'excluded' : ''}" data-filter-book="${escapeHtml(name)}">${excluded ? 'Escluso: ' : ''}${escapeHtml(name)}</button>`;
        }).join('');
      }
    }
  }

  function renderBubbles() {
    const list = getFilteredChapters();
    exploreCount.textContent = String(list.length);
    if (activeCategoryFilters.size === 0) {
      exploreHeading.textContent = 'Tutti i capitoli';
    } else if (activeCategoryFilters.size === 1) {
      const only = Array.from(activeCategoryFilters)[0];
      exploreHeading.textContent = 'Capitoli: ' + categoryInfo(only).label;
    } else {
      exploreHeading.textContent = 'Capitoli filtrati';
    }

    if (list.length === 0) {
      bubblesGrid.innerHTML = `
        <div class="bubbles-empty">
          ${chapters.length === 0
            ? 'Nessun capitolo ancora.<br>Vai su <strong>Aggiungi</strong> per iniziare.'
            : 'Nessun capitolo con questi filtri.'}
        </div>
      `;
      return;
    }

    bubblesGrid.innerHTML = list.map((c) => {
      const m = categoryInfo(c.category);
      const hasNote = (c.note && c.note.trim().length > 0) || (c.drawing && c.drawing.length > 50) || (Array.isArray(c.mapNodes) && c.mapNodes.length);
      const desc = (c.description || '').trim();
      return `
        <button type="button" class="bubble ${c.read ? 'is-read' : ''}" data-mood="${escapeHtml(c.category)}" data-open-chapter="${escapeHtml(c.id)}" aria-label="Apri capitolo ${escapeHtml(c.title)}">
          <div class="bubble-top">
            <span class="bubble-mood-dot" style="background:${m.color}"></span>
            <span class="bubble-page-badge">p. ${c.page}${c.read ? ' · ✓' : ''}</span>
          </div>
          <div class="bubble-content">
            ${c.book ? `<div class="bubble-book">${escapeHtml(c.book)}</div>` : ''}
            <div class="bubble-title">${escapeHtml(c.title)}</div>
            ${desc ? `<div class="bubble-desc">${escapeHtml(desc)}</div>` : ''}
          </div>
          ${hasNote ? '<span class="bubble-note-mark" aria-label="Ha contenuti"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M6 6H18V18H8L6 20V6Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg></span>' : ''}
        </button>
      `;
    }).join('');
  }

  function renderExplore() {
    renderFiltersUI();
    renderSuggestion();
    renderFavorites();
    renderBubbles();
  }

  // Event delegation for opening chapter (suggestion + bubbles) and quick actions
  document.addEventListener('click', (e) => {
    const markRead = e.target.closest('[data-mark-read]');
    if (markRead) {
      e.preventDefault();
      e.stopPropagation();
      const id = markRead.getAttribute('data-mark-read');
      if (id) setChapterRead(id, true);
      return;
    }
    const toggleFav = e.target.closest('[data-toggle-fav]');
    if (toggleFav) {
      e.preventDefault();
      e.stopPropagation();
      const id = toggleFav.getAttribute('data-toggle-fav');
      if (id) toggleChapterFavorite(id);
      return;
    }
    const openEl = e.target.closest('[data-open-chapter]');
    if (!openEl) return;
    if (openEl._suppressOpen) { openEl._suppressOpen = false; return; }
    const id = openEl.getAttribute('data-open-chapter');
    if (id) openChapterModal(id);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.destiny-card[role="button"]');
    if (!card || e.target.closest('button')) return;
    e.preventDefault();
    const id = card.getAttribute('data-open-chapter');
    if (id) openChapterModal(id);
  });

  // ---------- Modal ----------
  function syncModalReadUi(ch) {
    if (!modalReadToggle) return;
    const isRead = !!(ch && ch.read);
    modalReadToggle.classList.toggle('active', isRead);
    modalReadToggle.setAttribute('aria-pressed', isRead ? 'true' : 'false');
    if (modalReadToggleText) modalReadToggleText.textContent = isRead ? 'Letto' : 'Da leggere';
    modalReadToggle.title = isRead ? 'Segnato come letto' : 'Segna come letto';
  }

  function syncModalFavoriteUi(ch) {
    if (!modalFavToggle) return;
    const isFav = !!(ch && ch.favorite);
    modalFavToggle.classList.toggle('active', isFav);
    modalFavToggle.setAttribute('aria-pressed', isFav ? 'true' : 'false');
    if (modalFavToggleText) modalFavToggleText.textContent = isFav ? 'Preferito' : 'Preferito';
    modalFavToggle.title = isFav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti';
  }

  function openChapterModal(id) {
    const ch = getChapter(id);
    if (!ch) return;
    modalChapterId = id;
    const m = categoryInfo(ch.category);

    const bookPart = ch.book ? '<span class="modal-book">' + escapeHtml(ch.book) + '</span><span class="modal-sep">·</span>' : '';
    modalMood.innerHTML = bookPart + '<span class="dot" style="background:' + m.color + '"></span><span>' + escapeHtml(m.label) + '</span>';
    modalTitle.textContent = ch.title;
    modalPage.textContent = String(ch.page);
    if (modalTitleInput) modalTitleInput.value = ch.title || '';
    if (modalDescription) modalDescription.value = ch.description || '';
    modalNote.value = ch.note || '';
    modalNoteSaved.textContent = 'Salvato automaticamente';
    modalNoteSaved.classList.remove('visible');
    syncModalReadUi(ch);
    syncModalFavoriteUi(ch);

    modalOverlay.classList.add('open');
    modalOverlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    // flush any pending note save for the modal
    if (modalChapterId) flushNoteSave(modalChapterId);
    modalOverlay.classList.remove('open');
    modalOverlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    modalChapterId = null;
  }

  modalClose.addEventListener('click', closeModal);

  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalOverlay.classList.contains('open')) {
      closeModal();
    }
  });

  // Save note from modal
  modalNote.addEventListener('input', () => {
    if (!modalChapterId) return;
    scheduleNoteSave(modalChapterId, modalNote.value, (saved) => {
      if (saved && modalChapterId) {
        showModalSaved();
      }
    });
  });

  if (modalTitleInput) {
    modalTitleInput.addEventListener('input', () => {
      if (!modalChapterId) return;
      const ch = getChapter(modalChapterId);
      if (!ch) return;
      ch.title = modalTitleInput.value.slice(0, 140);
      modalTitle.textContent = ch.title || 'Senza titolo';
      saveChapters();
      // light updates; avoid full notes re-render while typing
      renderLibrary();
      renderExplore();
      showModalSaved();
    });
    modalTitleInput.addEventListener('blur', () => {
      if (!modalChapterId) return;
      const ch = getChapter(modalChapterId);
      if (!ch) return;
      ch.title = normalizeTitle(ch.title).slice(0, 140) || 'Senza titolo';
      modalTitleInput.value = ch.title;
      modalTitle.textContent = ch.title;
      saveChapters();
      renderLibrary();
      renderExplore();
      renderNotes();
    });
  }

  if (modalDescription) {
    modalDescription.addEventListener('input', () => {
      if (!modalChapterId) return;
      const ch = getChapter(modalChapterId);
      if (!ch) return;
      ch.description = modalDescription.value.slice(0, 240);
      saveChapters();
      renderExplore();
      showModalSaved();
    });
  }

  function showModalSaved() {
    modalNoteSaved.textContent = 'Salvato';
    modalNoteSaved.classList.add('visible');
    window.clearTimeout(showModalSaved._t);
    showModalSaved._t = window.setTimeout(() => {
      modalNoteSaved.classList.remove('visible');
    }, 1400);
  }

  modalGoNotes.addEventListener('click', () => {
    const id = modalChapterId;
    const ch = id ? getChapter(id) : null;
    closeModal();
    if (id) {
      // ensure the note is visible (expand book group + note card)
      if (ch) {
        const bookName = normalizeBook(ch.book);
        const key = bookName ? bookName.toLowerCase() : '__senza_libro__';
        collapsedNoteBookKeys.delete(key);
      }
      collapsedNotes.delete(id);
      collapsedNotes.add('expanded:' + id);
    }
    showView('notes');
    // scroll to the note card after render
    if (id) {
      requestAnimationFrame(() => {
        renderNotes(); // ensure expanded state is reflected
        requestAnimationFrame(() => {
          const card = notesList.querySelector('[data-note-id="' + CSS.escape(id) + '"]');
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const ta = card.querySelector('textarea');
            if (ta) {
              card.style.boxShadow = '0 0 0 2px rgba(125,255,176,0.28)';
              setTimeout(() => { card.style.boxShadow = ''; }, 1200);
              setTimeout(() => { try { ta.focus({ preventScroll: true }); } catch (_) { ta.focus(); } }, 350);
            }
          }
        });
      });
    }
  });

  modalDelete.addEventListener('click', () => {
    if (!modalChapterId) return;
    const id = modalChapterId;
    closeModal();
    deleteChapter(id);
  });

  if (modalReadToggle) {
    modalReadToggle.addEventListener('click', () => {
      if (!modalChapterId) return;
      const ch = getChapter(modalChapterId);
      if (!ch) return;
      setChapterRead(modalChapterId, !ch.read);
    });
  }

  if (modalFavToggle) {
    modalFavToggle.addEventListener('click', () => {
      if (!modalChapterId) return;
      toggleChapterFavorite(modalChapterId);
    });
  }

  // ---------- Notes view ----------
  function renderNotes() {
    const query = normalizeTitle(notesSearch.value || '').toLowerCase();
    const list = sortedChapters().filter((c) => {
      if (!query) return true;
      const hay = ((c.title || '') + ' ' + (c.book || '') + ' ' + (c.note || '') + ' ' + (c.description || '') + ' ' + String(c.page)).toLowerCase();
      return hay.includes(query);
    });

    if (chapters.length === 0) {
      notesList.innerHTML = `
        <div class="notes-empty">
          Nessun capitolo ancora.<br>Quando aggiungi un capitolo, qui potrai scrivere note, fare schizzi e mappe.
        </div>
      `;
      return;
    }

    if (list.length === 0) {
      notesList.innerHTML = `
        <div class="notes-empty">
          Nessun capitolo corrisponde alla ricerca.
        </div>
      `;
      return;
    }

    // default collapsed to keep page tidy
    list.forEach(c => { if (!collapsedNotes.has(c.id) && !collapsedNotes.has('expanded:'+c.id)) collapsedNotes.add(c.id); });

    // Group by book (preserve order)
    const groups = [];
    const map = new Map();
    for (const c of list) {
      const name = normalizeBook(c.book);
      const key = name ? name.toLowerCase() : '__senza_libro__';
      if (!map.has(key)) {
        const g = { key, name: name || 'Senza libro', items: [] };
        map.set(key, g);
        groups.push(g);
      }
      map.get(key).items.push(c);
    }

    notesList.innerHTML = groups.map((g) => {
      const collapsedBook = collapsedNoteBookKeys.has(g.key);
      const cardsHtml = g.items.map((c) => {
        const m = categoryInfo(c.category);
        const isCollapsed = collapsedNotes.has(c.id) && !collapsedNotes.has('expanded:'+c.id);
        const summary = (c.note || '').trim();
        const linkHint = (linkMode.chapterId === c.id && linkMode.fromNodeId)
          ? 'Modalità collegamento: tocca un altro nodo per collegarlo con un filo rosso (o tocca di nuovo "Collega" per annullare).'
          : '';
        const readBadge = c.read ? `<span class="note-read-badge">Letto</span>` : '';
        return `
          <article class="note-card ${isCollapsed ? 'note-card-collapsed' : ''}" data-note-id="${escapeHtml(c.id)}">
            <div class="note-card-header" data-toggle-note="${escapeHtml(c.id)}" role="button" tabindex="0" aria-expanded="${isCollapsed ? 'false' : 'true'}">
              <div>
                <div class="note-card-title-wrap">
                  <span class="note-card-dot" style="background:${m.color}"></span>
                  <div class="note-card-title">${escapeHtml(c.title)}</div>
                </div>
                <div class="note-card-meta">${escapeHtml(m.label)} ${readBadge}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="note-card-page">${formatPage(c.page)}</span>
                <button type="button" class="note-toggle" data-toggle-note-btn="${escapeHtml(c.id)}" aria-label="${isCollapsed ? 'Espandi' : 'Comprimi'}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="${isCollapsed ? 'M6 9L12 15L18 9' : 'M6 15L12 9L18 15'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                </button>
              </div>
            </div>

            ${summary ? `<div class="note-summary">${escapeHtml(summary)}</div>` : ''}

            <div class="note-body">
              <textarea class="note-textarea" data-note-input="${escapeHtml(c.id)}" rows="4" placeholder="Scrivi una nota per questo capitolo...">${escapeHtml(c.note || '')}</textarea>
              <div class="note-card-footer">
                <span class="note-hint">Si salva automaticamente</span>
                <span class="note-status" id="note-status-${escapeHtml(c.id)}">Salvato</span>
              </div>

              <div class="sketch-block">
                <div class="sketch-header">
                  <div>
                    <p class="sketch-title">Schizzo / mappa</p>
                    <p class="sketch-sub">Disegna a mano una mappa concettuale o uno schema.</p>
                  </div>
                  <div class="sketch-tools">
                    <button type="button" class="tool-btn active" data-tool="pen" data-tool-target="${escapeHtml(c.id)}" aria-label="Penna">Penna</button>
                    <button type="button" class="tool-btn" data-tool="eraser" data-tool-target="${escapeHtml(c.id)}" aria-label="Gomma">Gomma</button>
                    <button type="button" class="tool-btn" data-clear-sketch="${escapeHtml(c.id)}" aria-label="Pulisci disegno">Pulisci</button>
                  </div>
                </div>
                <div class="sketch-canvas-wrap">
                  <canvas class="sketch-canvas" data-sketch-id="${escapeHtml(c.id)}" width="900" height="520"></canvas>
                </div>
              </div>

              <div class="map-block">
                <div class="sketch-header">
                  <div>
                    <p class="sketch-title">Mappa concettuale rapida</p>
                    <p class="sketch-sub">Aggiungi nodi, trascinali e collegali con un filo rosso.</p>
                  </div>
                  <div class="map-tools">
                    <button type="button" class="tool-btn" data-add-node="${escapeHtml(c.id)}">+ Nodo</button>
                    <button type="button" class="tool-btn ${linkMode.chapterId === c.id ? 'active' : ''}" data-link-mode="${escapeHtml(c.id)}">Collega</button>
                    <button type="button" class="tool-btn danger" data-clear-links="${escapeHtml(c.id)}">Rimuovi fili</button>
                  </div>
                </div>
                <div class="map-canvas" id="map-${escapeHtml(c.id)}" data-map-id="${escapeHtml(c.id)}">
                  ${renderMapLinksSvg(c)}
                  ${renderMapNodes(c)}
                </div>
                <div class="link-mode-hint" id="link-hint-${escapeHtml(c.id)}">${escapeHtml(linkHint)}</div>
              </div>
            </div>
          </article>
        `;
      }).join('');

      return `
        <div class="book-group notes-book-group ${collapsedBook ? 'collapsed' : ''}" data-note-book-group="${escapeHtml(g.key)}">
          <button type="button" class="book-group-header" data-toggle-note-book="${escapeHtml(g.key)}" aria-expanded="${collapsedBook ? 'false' : 'true'}">
            <span class="book-group-arrow" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M8 10L12 14L16 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </span>
            <span class="book-group-title">${escapeHtml(g.name)}</span>
            <span class="book-group-count">${g.items.length}</span>
          </button>
          <div class="book-group-items" ${collapsedBook ? 'hidden' : ''}>
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');

    // initialize canvases after DOM insertion (only expanded and in expanded book groups)
    list.forEach((c) => {
      const bookName = normalizeBook(c.book);
      const key = bookName ? bookName.toLowerCase() : '__senza_libro__';
      if (collapsedNoteBookKeys.has(key)) return;
      if (!(collapsedNotes.has(c.id) && !collapsedNotes.has('expanded:'+c.id))) initSketchCanvas(c);
    });
  }

  function renderMapLinksSvg(chapter) {
    const nodes = Array.isArray(chapter.mapNodes) ? chapter.mapNodes : [];
    const links = Array.isArray(chapter.mapLinks) ? chapter.mapLinks : [];
    const byId = new Map(nodes.map(n => [n.id, n]));
    const lines = links.map(l => {
      const a = byId.get(l.from), b = byId.get(l.to);
      if (!a || !b) return '';
      const x1 = (Number(a.x)||20) + 60;
      const y1 = (Number(a.y)||20) + 20;
      const x2 = (Number(b.x)||20) + 60;
      const y2 = (Number(b.y)||20) + 20;
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`;
    }).join('');
    return `<svg class="map-links-svg" aria-hidden="true">${lines}</svg>`;
  }

  function renderMapNodes(chapter) {
    const nodes = Array.isArray(chapter.mapNodes) ? chapter.mapNodes : [];
    if (nodes.length === 0) {
      return `<div class="map-empty">Nessun nodo. Tocca "+ Nodo" per iniziare.</div>`;
    }
    return nodes.map((n) => {
      const selected = linkMode.chapterId === chapter.id && linkMode.fromNodeId === n.id;
      const isEditing = editingNodeId === n.id;
      return `
      <div class="map-node ${selected ? 'selected' : ''} ${isEditing ? 'editing' : ''}" data-node-id="${escapeHtml(n.id)}" data-map-owner="${escapeHtml(chapter.id)}" style="left:${Number(n.x)||20}px; top:${Number(n.y)||20}px;">
        <input class="map-node-input" data-node-input="${escapeHtml(chapter.id)}" data-node-id="${escapeHtml(n.id)}" value="${escapeHtml(n.text || '')}" placeholder="Idea..." maxlength="60" ${isEditing ? '' : 'readonly'} />
        <button type="button" class="map-node-edit" data-edit-node="${escapeHtml(chapter.id)}" data-node-id="${escapeHtml(n.id)}" aria-label="Modifica testo nodo" title="Modifica testo">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M15.5 4.5L19.5 8.5L8.5 19.5H4.5V15.5L15.5 4.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
        </button>
        <button type="button" class="map-node-del" data-del-node="${escapeHtml(chapter.id)}" data-node-id="${escapeHtml(n.id)}" aria-label="Rimuovi nodo">×</button>
      </div>`;
    }).join('');
  }

  function renderMapNodes(chapter) {
    const nodes = Array.isArray(chapter.mapNodes) ? chapter.mapNodes : [];
    if (nodes.length === 0) {
      return `<div class="map-empty">Nessun nodo. Tocca "+ Nodo" per iniziare.</div>`;
    }
    return nodes.map((n) => `
      <div class="map-node" data-node-id="${escapeHtml(n.id)}" data-map-owner="${escapeHtml(chapter.id)}" style="left:${Number(n.x)||20}px; top:${Number(n.y)||20}px;">
        <input class="map-node-input" data-node-input="${escapeHtml(chapter.id)}" data-node-id="${escapeHtml(n.id)}" value="${escapeHtml(n.text || '')}" placeholder="Idea..." maxlength="60" />
        <button type="button" class="map-node-del" data-del-node="${escapeHtml(chapter.id)}" data-node-id="${escapeHtml(n.id)}" aria-label="Rimuovi nodo">×</button>
      </div>
    `).join('');
  }

  notesSearch.addEventListener('input', () => {
    renderNotes();
  });

  notesList.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const header = e.target.closest('[data-toggle-note]');
    if (!header || e.target.closest('input') || e.target.closest('textarea') || e.target.closest('button')) return;
    e.preventDefault();
    header.click();
  });

  // Delegated input handler for note textareas
  notesList.addEventListener('input', (e) => {
    const nodeInput = e.target.closest('[data-node-input]');
    if (nodeInput) {
      const chapterId = nodeInput.getAttribute('data-node-input');
      const nodeId = nodeInput.getAttribute('data-node-id');
      const ch = getChapter(chapterId);
      if (!ch || !Array.isArray(ch.mapNodes)) return;
      const node = ch.mapNodes.find(n => n.id === nodeId);
      if (!node) return;
      node.text = nodeInput.value.slice(0, 60);
      saveChapters();
      return;
    }

    const ta = e.target.closest('[data-note-input]');
    if (!ta) return;
    const id = ta.getAttribute('data-note-input');
    if (!id) return;
    scheduleNoteSave(id, ta.value, (saved) => {
      if (saved) showNoteSaved(id);
      // keep modal in sync if it's the same chapter
      if (modalChapterId === id && modalNote.value !== ta.value) {
        modalNote.value = ta.value;
      }
    });
  });

  // Toggle collapse / expand
  notesList.addEventListener('click', (e) => {
    const toggleBook = e.target.closest('[data-toggle-note-book]');
    if (toggleBook) {
      const key = toggleBook.getAttribute('data-toggle-note-book');
      if (!key) return;
      if (collapsedNoteBookKeys.has(key)) collapsedNoteBookKeys.delete(key);
      else collapsedNoteBookKeys.add(key);
      renderNotes();
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-note-btn]');
    const header = e.target.closest('[data-toggle-note]');
    if (toggleBtn || (header && !e.target.closest('textarea') && !e.target.closest('input') && !e.target.closest('button[data-tool]') && !e.target.closest('[data-add-node]') && !e.target.closest('[data-link-mode]') && !e.target.closest('[data-clear-links]') && !e.target.closest('[data-clear-sketch]'))) {
      const id = (toggleBtn ? toggleBtn.getAttribute('data-toggle-note-btn') : header.getAttribute('data-toggle-note'));
      if (!id) return;
      if (collapsedNotes.has('expanded:'+id)) {
        collapsedNotes.delete('expanded:'+id);
        collapsedNotes.add(id);
      } else {
        collapsedNotes.delete(id);
        collapsedNotes.add('expanded:'+id);
      }
      renderNotes();
      return;
    }

    const addBtn = e.target.closest('[data-add-node]');
    if (addBtn) {
      const id = addBtn.getAttribute('data-add-node');
      const ch = getChapter(id);
      if (!ch) return;
      if (!Array.isArray(ch.mapNodes)) ch.mapNodes = [];
      const offset = ch.mapNodes.length * 18;
      const newNode = { id: uid(), x: 20 + (offset % 140), y: 20 + (offset % 100), text: 'Nuova idea' };
      ch.mapNodes.push(newNode);
      editingNodeId = newNode.id;
      saveChapters();
      collapsedNotes.delete(id); collapsedNotes.add('expanded:'+id);
      renderNotes();
      requestAnimationFrame(() => {
        const inp = notesList.querySelector('[data-node-id="' + CSS.escape(newNode.id) + '"][data-node-input="' + CSS.escape(id) + '"]');
        if (inp) { inp.focus(); inp.select && inp.select(); }
      });
      return;
    }

    const delBtn = e.target.closest('[data-del-node]');
    if (delBtn) {
      const chapterId = delBtn.getAttribute('data-del-node');
      const nodeId = delBtn.getAttribute('data-node-id');
      const ch = getChapter(chapterId);
      if (!ch || !Array.isArray(ch.mapNodes)) return;
      ch.mapNodes = ch.mapNodes.filter(n => n.id !== nodeId);
      if (Array.isArray(ch.mapLinks)) ch.mapLinks = ch.mapLinks.filter(l => l.from !== nodeId && l.to !== nodeId);
      if (linkMode.chapterId === chapterId && linkMode.fromNodeId === nodeId) linkMode = { chapterId: null, fromNodeId: null };
      saveChapters();
      renderNotes();
      return;
    }

    const linkBtn = e.target.closest('[data-link-mode]');
    if (linkBtn) {
      const id = linkBtn.getAttribute('data-link-mode');
      if (linkMode.chapterId === id) {
        linkMode = { chapterId: null, fromNodeId: null };
      } else {
        linkMode = { chapterId: id, fromNodeId: null };
      }
      renderNotes();
      return;
    }

    const clearLinksBtn = e.target.closest('[data-clear-links]');
    if (clearLinksBtn) {
      const id = clearLinksBtn.getAttribute('data-clear-links');
      const ch = getChapter(id);
      if (!ch) return;
      ch.mapLinks = [];
      if (linkMode.chapterId === id) linkMode = { chapterId: null, fromNodeId: null };
      saveChapters();
      renderNotes();
      return;
    }

    const clearBtn = e.target.closest('[data-clear-sketch]');
    if (clearBtn) {
      const id = clearBtn.getAttribute('data-clear-sketch');
      const ch = getChapter(id);
      if (!ch) return;
      if (!window.confirm('Cancellare lo schizzo di questo capitolo?')) return;
      ch.drawing = '';
      saveChapters();
      renderNotes();
      return;
    }

    const toolBtn = e.target.closest('[data-tool][data-tool-target]');
    if (toolBtn) {
      const id = toolBtn.getAttribute('data-tool-target');
      const tool = toolBtn.getAttribute('data-tool');
      const card = toolBtn.closest('.note-card');
      if (!card) return;
      card.querySelectorAll('[data-tool-target="' + CSS.escape(id) + '"]').forEach(b => b.classList.toggle('active', b.getAttribute('data-tool') === tool));
      const canvas = card.querySelector('[data-sketch-id="' + CSS.escape(id) + '"]');
      if (canvas) canvas.dataset.tool = tool;
      return;
    }

    // edit node text
    const editNodeBtn = e.target.closest('[data-edit-node]');
    if (editNodeBtn) {
      const nodeId = editNodeBtn.getAttribute('data-node-id');
      if (!nodeId) return;
      editingNodeId = (editingNodeId === nodeId) ? null : nodeId;
      const chapterId = editNodeBtn.getAttribute('data-edit-node');
      renderNotes();
      if (editingNodeId) {
        requestAnimationFrame(() => {
          const inp = notesList.querySelector('[data-node-id="' + CSS.escape(editingNodeId) + '"][data-node-input="' + CSS.escape(chapterId) + '"]');
          if (inp) { inp.focus(); inp.select && inp.select(); }
        });
      }
      return;
    }

    // link mode node click
    const nodeEl = e.target.closest('.map-node');
    if (nodeEl && linkMode.chapterId && !e.target.closest('[data-del-node]') && !e.target.closest('[data-edit-node]')) {
      // if editing this node's text, don't hijack click
      if (e.target.closest('.map-node-input') && editingNodeId === nodeEl.getAttribute('data-node-id')) {
        return;
      }
      const chapterId = nodeEl.getAttribute('data-map-owner');
      const nodeId = nodeEl.getAttribute('data-node-id');
      if (chapterId !== linkMode.chapterId) return;
      const ch = getChapter(chapterId);
      if (!ch) return;
      if (!Array.isArray(ch.mapLinks)) ch.mapLinks = [];
      if (!linkMode.fromNodeId) {
        linkMode.fromNodeId = nodeId;
        renderNotes();
        return;
      }
      if (linkMode.fromNodeId === nodeId) {
        linkMode.fromNodeId = null;
        renderNotes();
        return;
      }
      const exists = ch.mapLinks.some(l => (l.from === linkMode.fromNodeId && l.to === nodeId) || (l.from === nodeId && l.to === linkMode.fromNodeId));
      if (!exists) ch.mapLinks.push({ id: uid(), from: linkMode.fromNodeId, to: nodeId });
      linkMode.fromNodeId = null; // keep mode on for multiple links
      saveChapters();
      renderNotes();
      return;
    }
  });

  function showNoteSaved(id) {
    const el = document.getElementById('note-status-' + id);
    if (!el) return;
    el.textContent = 'Salvato';
    el.classList.add('visible');
    window.clearTimeout(el._t);
    el._t = window.setTimeout(() => {
      el.classList.remove('visible');
    }, 1400);
  }

  // ---------- Note saving (debounced) ----------
  function scheduleNoteSave(id, value, onSaved) {
    if (noteSaveTimers[id]) {
      window.clearTimeout(noteSaveTimers[id]);
    }
    noteSaveTimers[id] = window.setTimeout(() => {
      const ch = getChapter(id);
      if (!ch) return;
      ch.note = String(value);
      saveChapters();
      delete noteSaveTimers[id];
      if (typeof onSaved === 'function') onSaved(true);
      syncBubbleNoteMarker(id);
    }, 500);
  }

  function scheduleDrawingSave(id, dataUrl, onSaved) {
    if (drawingSaveTimers[id]) window.clearTimeout(drawingSaveTimers[id]);
    drawingSaveTimers[id] = window.setTimeout(() => {
      const ch = getChapter(id);
      if (!ch) return;
      ch.drawing = String(dataUrl || '');
      saveChapters();
      delete drawingSaveTimers[id];
      if (typeof onSaved === 'function') onSaved(true);
      syncBubbleNoteMarker(id);
    }, 400);
  }

  function flushNoteSave(id) {
    if (!noteSaveTimers[id]) return;
    window.clearTimeout(noteSaveTimers[id]);
    delete noteSaveTimers[id];
    // The value should already be in the textarea; find it.
    const ta = notesList.querySelector('[data-note-input="' + CSS.escape(id) + '"]');
    const modalOpenForId = modalChapterId === id;
    const value = modalOpenForId ? modalNote.value : (ta ? ta.value : null);
    if (value === null) return;
    const ch = getChapter(id);
    if (!ch) return;
    ch.note = String(value);
    saveChapters();
    syncBubbleNoteMarker(id);
  }

  function syncBubbleNoteMarker(id) {
    const ch = getChapter(id);
    const bubble = bubblesGrid.querySelector('.bubble[data-open-chapter="' + CSS.escape(id) + '"]');
    if (!bubble) return;
    const existing = bubble.querySelector('.bubble-note-mark');
    const hasNote = !!(ch && ((ch.note && ch.note.trim().length > 0) || (ch.drawing && ch.drawing.length > 50) || (Array.isArray(ch.mapNodes) && ch.mapNodes.length > 0)));
    if (hasNote && !existing) {
      const mark = document.createElement('span');
      mark.className = 'bubble-note-mark';
      mark.setAttribute('aria-label', 'Ha contenuti');
      mark.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M6 6H18V18H8L6 20V6Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      bubble.appendChild(mark);
    } else if (!hasNote && existing) {
      existing.remove();
    }
  }

  // When modal note changes, also sync any visible notes textarea
  modalNote.addEventListener('input', () => {
    if (!modalChapterId) return;
    const ta = notesList.querySelector('[data-note-input="' + CSS.escape(modalChapterId) + '"]');
    if (ta && ta.value !== modalNote.value) {
      ta.value = modalNote.value;
      showNoteSaved(modalChapterId);
    }
  });

  // ---------- Sketch canvas ----------
  function initSketchCanvas(chapter) {
    const canvas = notesList.querySelector('[data-sketch-id="' + CSS.escape(chapter.id) + '"]');
    if (!canvas) return;
    // Avoid double-binding if already initialized
    if (canvas.dataset.bound === '1') return;
    canvas.dataset.bound = '1';
    canvas.dataset.tool = 'pen';

    const ctx = canvas.getContext('2d');
    const ratio = window.devicePixelRatio || 1;
    const cssW = Math.max(280, Math.floor(canvas.clientWidth || canvas.parentElement?.clientWidth || 600));
    const cssH = 260;
    canvas.style.height = cssH + 'px';
    canvas.width = Math.floor(cssW * ratio);
    canvas.height = Math.floor(cssH * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // background
    ctx.fillStyle = '#fbfcf9';
    ctx.fillRect(0, 0, cssW, cssH);

    // load existing drawing
    if (chapter.drawing) {
      const img = new Image();
      img.onload = () => {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0,0,cssW,cssH);
        ctx.fillStyle = '#fbfcf9';
        ctx.fillRect(0,0,cssW,cssH);
        ctx.drawImage(img, 0, 0, cssW, cssH);
      };
      img.src = chapter.drawing;
    }

    let drawing = false;
    let last = null;

    function getPos(e) {
      const r = canvas.getBoundingClientRect();
      const p = (e.touches && e.touches[0]) ? e.touches[0] : (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0] : e;
      return { x: p.clientX - r.left, y: p.clientY - r.top };
    }

    function start(e) {
      drawing = true;
      last = getPos(e);
      if (e.cancelable) e.preventDefault();
    }
    function move(e) {
      if (!drawing) return;
      const pos = getPos(e);
      const tool = canvas.dataset.tool || 'pen';
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.globalCompositeOperation = 'source-over';
      if (tool === 'eraser') {
        ctx.strokeStyle = '#fbfcf9';
        ctx.lineWidth = 18;
      } else {
        ctx.strokeStyle = '#3f5a32';
        ctx.lineWidth = 2.2;
      }
      ctx.stroke();
      last = pos;
      if (e.cancelable) e.preventDefault();
    }
    function end() {
      if (!drawing) return;
      drawing = false;
      last = null;
      const dataUrl = canvas.toDataURL('image/png');
      scheduleDrawingSave(chapter.id, dataUrl, (saved) => { if (saved) showNoteSaved(chapter.id); });
    }

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', () => { if (drawing) end(); });
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end);
  }

  // ---------- Map drag ----------
  let dragState = null;
  notesList.addEventListener('pointerdown', (e) => {
    const node = e.target.closest('.map-node');
    if (!node) return;
    if (e.target.closest('button')) return; // allow buttons
    const input = e.target.closest('input.map-node-input');
    if (input) {
      // allow edit only when node is in edit mode
      if (editingNodeId === node.getAttribute('data-node-id')) return;
      // otherwise block focus and let node be used for linking/drag
      e.preventDefault();
      return;
    }
    const map = node.closest('.map-canvas');
    if (!map) return;
    const chapterId = node.getAttribute('data-map-owner');
    const nodeId = node.getAttribute('data-node-id');
    // In link mode, don't drag - let click handle linking
    if (linkMode.chapterId === chapterId) {
      return;
    }
    const rect = map.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    dragState = {
      chapterId, nodeId, map,
      startX: e.clientX, startY: e.clientY,
      offsetX: e.clientX - nodeRect.left,
      offsetY: e.clientY - nodeRect.top,
      moved: false
    };
    node.setPointerCapture && node.setPointerCapture(e.pointerId);
    node.classList.add('dragging');
    e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const node = dragState.map.querySelector('.map-node[data-node-id="' + CSS.escape(dragState.nodeId) + '"]');
    if (!node) return;
    if (Math.abs(e.clientX - dragState.startX) > 3 || Math.abs(e.clientY - dragState.startY) > 3) dragState.moved = true;
    const rect = dragState.map.getBoundingClientRect();
    let x = e.clientX - rect.left - dragState.offsetX;
    let y = e.clientY - rect.top - dragState.offsetY;
    x = Math.max(6, Math.min(x, rect.width - 140));
    y = Math.max(6, Math.min(y, rect.height - 46));
    node.style.left = x + 'px';
    node.style.top = y + 'px';
    const ch = getChapter(dragState.chapterId);
    if (ch && Array.isArray(ch.mapNodes)) {
      const n = ch.mapNodes.find(nn => nn.id === dragState.nodeId);
      if (n) { n.x = Math.round(x); n.y = Math.round(y); }
    }
  });
  window.addEventListener('pointerup', () => {
    if (!dragState) return;
    const node = dragState.map.querySelector('.map-node[data-node-id="' + CSS.escape(dragState.nodeId) + '"]');
    if (node) node.classList.remove('dragging');
    saveChapters();
    dragState = null;
  });

  // ---------- Init ----------
  function init() {
    if (scanBookInput) scanBookInput.value = loadScanBook();
    loadOcrLangSetting();
    renderBookSuggestions();
    renderLibrary();
    renderExplore();
    renderNotes();
    showView('add');

    // Prevent double-tap zoom quirks on some controls are handled by CSS/viewport.
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

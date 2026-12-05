/* Popote & Mijote — application */
(function () {
  'use strict';
  const PM = window.PM;
  const BETA = !!(window.PM_CONFIG || {}).beta; // version de test : données à part
  const KEY = BETA ? 'popote-beta-v1' : 'popote-mijote-v1';
  const COLORS = { peche: '#FFDCCB', menthe: '#CFF0E2', lavande: '#E5DEFF', beurre: '#FFEFB3', ciel: '#D5E9FF', rose: '#FFD8E3' };
  const COLOR_KEYS = Object.keys(COLORS);
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const MEALS = [['midi', 'Midi'], ['soir', 'Soir']];
  const DEFAULT_TAGS = ['Rapide', 'Végé', 'Viande', 'Poisson', 'Soupe', 'Salade', 'Plat complet', 'Léger', 'Gourmand', 'Batch cooking', 'Hiver', 'Été', 'Dessert', 'Apéro', 'Enfants', 'Minceur', 'Noël', 'Cuisine du monde', 'Économique', 'Familial', 'Régressif'];
  const DEFAULT_PANTRY = ['Sel', 'Poivre', "Huile d'olive", 'Huile', 'Vinaigre', 'Sucre', 'Farine', 'Moutarde', 'Herbes de Provence', 'Thym', 'Laurier'];
  const EMOJIS = ['🍽️', '🍲', '🥗', '🍝', '🍕', '🍛', '🍜', '🍚', '🥘', '🌮', '🥙', '🍔', '🥪', '🥧', '🍳', '🥞', '🧀', '🐟', '🦐', '🍗', '🥩', '🥕', '🥦', '🍆', '🍄', '🥔', '🌽', '🍅', '🥑', '🫘', '🍰', '🍫', '🍮', '🍎', '🍓', '🍋', '🥐', '🍪', '🧁', '🍹'];
  const AI_LINKS = [['ChatGPT', 'https://chatgpt.com'], ['Gemini', 'https://gemini.google.com'], ['Le Chat', 'https://chat.mistral.ai'], ['Claude', 'https://claude.ai']];

  // ---------- utilitaires ----------
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clone = o => JSON.parse(JSON.stringify(o));
  function hashIdx(s, n) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % n; }
  const colOf = r => COLORS[r && r.color] || COLORS[COLOR_KEYS[hashIdx(r ? r.id || r.title : 'x', COLOR_KEYS.length)]];
  const plural = (n, s, p) => n + ' ' + (n > 1 ? (p || s + 's') : s);
  function editNum(n) { if (n == null || isNaN(n)) return ''; return String(Math.round(n * 100) / 100).replace('.', ','); }

  // ---------- dates ----------
  function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function dateOf(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  const fmtShort = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  // anciennes semaines (lundi → dimanche, cases « 0-midi ») → menus datés
  function migrateWeek(w, k) {
    if (!w || w.len) return w;
    const slots = {};
    for (const [sk, items] of Object.entries(w.slots || {})) {
      if (sk.includes('|')) { slots[sk] = items; continue; }
      const [d, m] = sk.split('-'); slots[keyOf(addDays(dateOf(k), +d)) + '|' + m] = items;
    }
    w.slots = slots; w.len = 7; w.checked = w.checked || {}; w.extras = w.extras || []; return w;
  }

  // ---------- données ----------
  // Les mises à jour de l'appli ne touchent jamais ces données : elles vivent dans le navigateur du téléphone.
  // Règle d'or : on ne réinitialise jamais des données existantes. On complète, on migre, on garde une copie.
  const DB_VERSION = 3, SNAP = KEY + '-copie', BAD = KEY + '-illisible';
  function defaultDb() { return { v: DB_VERSION, recipes: {}, weeks: {}, pantry: DEFAULT_PANTRY.slice(), tags: DEFAULT_TAGS.slice(), settings: { people: 2, tagsV: 7, profile: { likes: [], kitchen: ['plaques', 'four', 'microondes', 'mixeur'], kitchenFilter: true } }, activity: { views: {}, made: {}, tags: {}, searches: [] } }; }
  function parseDb(raw) { const d = JSON.parse(raw); if (d && d.recipes && typeof d.recipes === 'object') return d; throw new Error('format'); }
  function migrate(d) {
    const base = defaultDb();
    const out = Object.assign(base, d, { settings: Object.assign(base.settings, d.settings || {}) });
    out.weeks = out.weeks || {}; out.pantry = out.pantry || []; out.tags = out.tags || [];
    if ((out.settings.tagsV || 0) < 4) { for (const t of ['Enfants', 'Minceur', 'Noël']) if (!out.tags.includes(t)) out.tags.push(t); out.settings.tagsV = 4; }
    if (out.settings.tagsV < 7) { for (const t of ['Cuisine du monde', 'Économique', 'Familial', 'Régressif']) if (!out.tags.includes(t)) out.tags.push(t); out.settings.tagsV = 7; }
    out.settings.profile = Object.assign({ likes: [], kitchen: ['plaques', 'four', 'microondes', 'mixeur'], kitchenFilter: true }, out.settings.profile || {});
    out.activity = Object.assign({ views: {}, made: {}, tags: {}, searches: [] }, out.activity || {});
    for (const [k, w] of Object.entries(out.weeks)) migrateWeek(w, k);
    out.v = DB_VERSION; return out;
  }
  let restoredFromCopy = false;
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); if (!raw && BETA) raw = localStorage.getItem('popote-mijote-v1'); } catch (e) { return defaultDb(); }
    if (raw) {
      try { return migrate(parseDb(raw)); }
      catch (e) { try { localStorage.setItem(BAD, raw); } catch (_) { } }
    }
    try { const c = JSON.parse(localStorage.getItem(SNAP) || 'null'); if (c && c.data) { restoredFromCopy = true; return migrate(parseDb(c.data)); } } catch (e) { }
    return defaultDb();
  }
  let db = load();
  const hadData = Object.keys(db.recipes).length > 0;
  let persistAsked = false;
  function save() {
    try {
      const str = JSON.stringify(db);
      const n = Object.keys(db.recipes).length;
      // garde-fou : ne jamais écraser une base pleine par une base vide
      if (!n) { const prev = localStorage.getItem(KEY); if (prev && prev.length > 2000) { try { if (Object.keys(parseDb(prev).recipes).length > 5) return; } catch (e) { } } }
      localStorage.setItem(KEY, str);
      let c = null; try { c = JSON.parse(localStorage.getItem(SNAP) || 'null'); } catch (e) { }
      if (n && (!c || Date.now() - c.at > 3600e3)) localStorage.setItem(SNAP, JSON.stringify({ at: Date.now(), data: str }));
    }
    catch (e) { toast("Impossible d'enregistrer sur ce téléphone"); }
    if (!persistAsked) { persistAsked = true; try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { } }
    if (typeof cloudSoon === 'function') { cloudSoon(); usageSoon(); profileSoon(); }
  }
  const recipeList = () => Object.values(db.recipes).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  function getWeek(k, create) {
    if (!db.weeks[k] && create) db.weeks[k] = { len: plen(k), slots: {}, checked: {}, extras: [] };
    const w = db.weeks[k];
    if (w) { w.slots = w.slots || {}; w.checked = w.checked || {}; w.extras = w.extras || []; if (!w.len) w.len = 7; }
    return w;
  }
  function weekEntries(k) {
    const w = db.weeks[k]; const out = [];
    if (!w) return out;
    for (const items of Object.values(w.slots)) for (const it of items) if (db.recipes[it.rid]) out.push({ recipe: db.recipes[it.rid], people: it.people });
    return out;
  }

  // ---------- périodes de menu ----------
  // Un menu = une période qui commence un jour choisi et dure le nombre de jours choisi.
  // db.weeks[date de début] = { len, slots: { 'AAAA-MM-JJ|midi': [...] }, checked, extras }
  const wIdx = d => (d.getDay() + 6) % 7; // 0 = lundi
  const defStart = () => (db.settings.menuStart != null ? db.settings.menuStart : 0);
  const defLen = () => db.settings.menuLen || 7;
  const vlen = {}; // longueur des menus pas encore enregistrés
  const plen = k => (db.weeks[k] && db.weeks[k].len) || vlen[k] || defLen();
  const pend = k => keyOf(addDays(dateOf(k), plen(k)));
  function pdates(k) { const a = dateOf(k), out = []; for (let i = 0; i < plen(k); i++) out.push(keyOf(addDays(a, i))); return out; }
  const slotKey = (dk, m) => dk + '|' + m;
  const slotDate = sk => sk.split('|')[0];
  const slotMeal = sk => sk.split('|')[1];
  const dayName = dk => DAYS[wIdx(dateOf(dk))];
  const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5);
  const storedKeys = () => Object.keys(db.weeks).sort();
  function storedAt(dk) { for (const k of storedKeys()) if (k <= dk && dk < pend(k)) return k; return null; }
  function alignBefore(dk, wd) { const d = dateOf(dk); return keyOf(addDays(d, -((wIdx(d) - wd + 7) % 7))); }
  function alignAfter(dk, wd) { const d = dateOf(dk); return keyOf(addDays(d, (wd - wIdx(d) + 7) % 7)); }
  function mkVirtual(start, len) { // menu pas encore enregistré : ne chevauche jamais un menu enregistré
    const nxt = storedKeys().find(x => x > start);
    vlen[start] = Math.max(1, Math.min(14, nxt ? Math.min(len, daysBetween(start, nxt)) : len)); return start;
  }
  function nextPeriod(k) {
    const e = pend(k); const st = storedAt(e); if (st) return st;
    const gap = defLen() > 7 ? 0 : daysBetween(e, alignAfter(e, defStart()));
    if (gap && defLen() < 7) { const n = alignAfter(e, defStart()); return storedKeys().find(x => x >= e && x <= n) || mkVirtual(n, defLen()); } // jours hors menu sautés
    return mkVirtual(e, gap === 0 ? defLen() : gap <= 2 ? gap + defLen() : gap);
  }
  function prevPeriod(k) {
    const before = storedKeys().filter(x => x < k).pop();
    if (before && pend(before) >= k) return before;
    let start = defLen() > 7 ? keyOf(addDays(dateOf(k), -defLen())) : alignBefore(keyOf(addDays(dateOf(k), -1)), defStart());
    if (before && pend(before) > start) start = pend(before);
    return mkVirtual(start, defLen() < 7 ? Math.min(defLen(), daysBetween(start, k)) : daysBetween(start, k));
  }
  function currentPeriod() {
    const today = keyOf(new Date());
    let k = storedAt(today);
    if (!k) {
      const before = storedKeys().filter(x => x <= today).pop();
      k = before || mkVirtual(alignBefore(today, defStart()), defLen());
      for (let i = 0; i < 500 && pend(k) <= today; i++) k = nextPeriod(k);
    }
    const left = daysBetween(today, pend(k));
    if ((plen(k) >= 5 && left <= 3) || (plen(k) < 5 && left <= 1)) k = nextPeriod(k);
    return k;
  }
  const defaultWeek = currentPeriod;
  function weekLabel(k) {
    const a = dateOf(k), b = addDays(a, plen(k) - 1), wd = d => d.toLocaleDateString('fr-FR', { weekday: 'short' });
    if (plen(k) === 1) return wd(a) + ' ' + fmtShort(a);
    return wd(a) + ' ' + (a.getMonth() === b.getMonth() ? a.getDate() : fmtShort(a)) + ' → ' + wd(b) + ' ' + fmtShort(b);
  }
  function weekRel(k) {
    const today = keyOf(new Date()), e = pend(k);
    if (k <= today && today < e) return 'Menu en cours';
    if (k > today) { const n = daysBetween(today, k); return n === 1 ? 'Prochain menu · demain' : n <= 7 ? 'Prochain menu · dans ' + n + ' j' : 'Dans ' + n + ' jours'; }
    const n = Math.round(daysBetween(e, today) / 7); return n < 1 ? 'Menu terminé' : 'Il y a ' + plural(n, 'semaine');
  }

  // ---------- état d'interface ----------
  const I = {}; // saisies
  const A = {}; // actions (boutons)
  const ui = { week: defaultWeek(), q: '', tags: [], people: {}, draft: null, picker: null, cook: null, imp: null, nav: 0, route: '', installEvt: null };

  // ---------- toast ----------
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400);
  }

  // ---------- feuilles (bottom sheets) ----------
  let sheetOpen = false, sheetFn = null, afterClose = null;
  function openSheet(fn) {
    sheetFn = fn;
    if (!sheetOpen) { sheetOpen = true; history.pushState({ sheet: 1 }, ''); }
    drawSheet(true);
  }
  function drawSheet(anim) {
    const root = $('#sheet-root');
    root.innerHTML = '<div class="backdrop" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + sheetFn() + '</div>';
    if (anim) { root.classList.remove('open'); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open'))); }
    else root.classList.add('open');
  }
  function closeSheet(then) { if (!sheetOpen) { if (then) then(); return; } afterClose = then || null; history.back(); }
  window.addEventListener('popstate', () => {
    if (sheetOpen) {
      sheetOpen = false;
      const root = $('#sheet-root'); root.classList.remove('open');
      setTimeout(() => { if (!sheetOpen) root.innerHTML = ''; }, 250);
      const f = afterClose; afterClose = null; if (f) setTimeout(f, 10);
    }
  });
  function confirmSheet(title, text, okLabel, onOk, danger) {
    openSheet(() => '<h3 class="sheet-title">' + esc(title) + '</h3>' + (text ? '<p class="muted">' + esc(text) + '</p>' : '') +
      '<div class="btn-row"><button class="btn ghost" data-act="closeSheet">Annuler</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="confirmOk">' + esc(okLabel) + '</button></div>');
    A.confirmOk = () => closeSheet(onOk);
  }

  // ---------- composants ----------
  function stepper(v, act, attrs) {
    attrs = attrs || '';
    return '<div class="stepper"><button data-act="' + act + '" data-d="-1" ' + attrs + ' aria-label="Moins">−</button><b>' + v + '</b><button data-act="' + act + '" data-d="1" ' + attrs + ' aria-label="Plus">+</button></div>';
  }
  const FAV = '⭐ Favoris';
  const filterTags = () => (Object.values(db.recipes).some(r => r.fav) ? [FAV] : []).concat(db.tags);
  function chips(selected, act, all) {
    return '<div class="chips">' + (all || db.tags).map(t => '<button class="chip' + (selected.includes(t) ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>';
  }
  let lastHidden = 0;
  function filterRecipes(q, tags, list) {
    const f = PM.fold(q).trim();
    const base = (list || recipeList()).filter(r => (!tags.length || tags.every(t => t === FAV ? r.fav : (r.tags || []).includes(t))) &&
      (!f || PM.fold(r.title).includes(f) || (r.ingredients || []).some(i => PM.fold(i.name).includes(f))));
    let out = base;
    if (!hasFilters()) lastHidden = 0;
    else { const kept = base.filter(r => !isExcluded(r)); lastHidden = base.length - kept.length; if (!ui.showExcluded) out = kept; }
    if (prof().likes.length) out = out.map(r => [r, likeScore(r)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    return out;
  }
  function metaLine(r) {
    const bits = [];
    if (r.time) bits.push('⏱ ' + fmtTime(r.time));
    if (r.tags && r.tags.length) bits.push(r.tags.slice(0, 2).join(' · '));
    return bits.join('  ·  ');
  }
  function fmtTime(m) { if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + pad(r) : ''); }
  function weekNav(compact, noEdit) {
    return '<div class="weeknav' + (compact ? ' compact' : '') + '"><button class="round" data-act="weekMove" data-d="-1" aria-label="Menu précédent">‹</button>' +
      (noEdit ? '<div class="wk">' : '<button class="wk" data-act="periodEdit" aria-label="Choisir les jours de ce menu">') + '<small>' + weekRel(ui.week) + '</small><b>' + weekLabel(ui.week) + '</b>' +
      (noEdit ? '</div>' : '<em>✎ ' + plural(plen(ui.week), 'jour') + '</em></button>') +
      '<button class="round" data-act="weekMove" data-d="1" aria-label="Menu suivant">›</button></div>';
  }
  function emptyState(emoji, title, text, btn) {
    return '<div class="empty"><div class="empty-emo">' + emoji + '</div><h2>' + title + '</h2><p>' + text + '</p>' + (btn || '') + '</div>';
  }
  const LOGO = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><path d="M24 14c0-4 4-4 4-8M33 14c0-4 4-4 4-8" fill="none" stroke="#F2785C" stroke-width="3" stroke-linecap="round"/><rect x="8" y="24" width="48" height="8" rx="4" fill="#2F2A35"/><path d="M12 32h40v12a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12z" fill="#FFB89C"/><path d="M4 36h8M52 36h8" stroke="#2F2A35" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="20" r="3.5" fill="#2F2A35"/></svg>';


  // ================= ALLERGIES & EXCLUSIONS =================
  // [id, libellé, emoji, mots-clés, exceptions]
  const ALLERGENS = [
    ['gluten', 'Gluten', '🌾', 'farine|pates?|spaghetti|tagliatelle|penne|fusilli|farfalle|macaroni|coquillette|lasagne|tortellini|ravioli|cannelloni|gnocchi|linguine|rigatoni|orecchiette|crozet|casarecce|nouille|vermicelle|pain|baguette|brioche|croissant|bagel|bun|pita|tortilla|wrap|chapelure|crouton|semoule|couscous|boulgour|ble|orge|seigle|epeautre|avoine|biscuit|cereale|pane|biere|sauce soja|crepe|gaufre|feuille de brick|flocons d\'avoine', 'farine de riz|farine de mais|nouilles de riz|vermicelles de riz|galette de riz'],
    ['crustaces', 'Crustacés', '🦐', 'crevette|gambas|langoustine|crabe|homard|ecrevisse', ''],
    ['oeufs', 'Œufs', '🥚', 'oeuf|mayonnaise|brioche|crepe|gaufre', ''],
    ['poisson', 'Poisson', '🐟', 'poisson|saumon|cabillaud|thon|sardine|anchois|colin|lieu|merlu|truite|dorade|bar|maquereau|haddock|morue|surimi|nuoc-mam|nuoc', ''],
    ['arachides', 'Arachides', '🥜', 'cacahuete|arachide', ''],
    ['soja', 'Soja', '🫘', 'soja|tofu|edamame|miso|tempeh', 'germes de soja|germe de soja'],
    ['lait', 'Lait', '🥛', 'lait|beurre|creme|fromage|yaourt|yogourt|mozzarella|parmesan|emmental|gruyere|comte|feta|chevre|ricotta|mascarpone|reblochon|raclette|cheddar|st moret|saint moret|bechamel|brioche|croissant|pecorino|beaufort|burrata|skyr|faisselle|petit suisse|portions? de fromage', 'lait de coco|creme de coco|beurre de cacahuete|creme de marron'],
    ['coque', 'Fruits à coque', '🌰', 'noix|noisette|amande|pistache|cajou|pecan|macadamia|praline', 'noix de muscade|noix de coco|noix de saint'],
    ['celeri', 'Céleri', '🥬', 'celeri', ''],
    ['moutarde', 'Moutarde', '🟡', 'moutarde', ''],
    ['sesame', 'Sésame', '⚪', 'sesame|tahini|houmous', ''],
    ['sulfites', 'Sulfites', '🍷', 'vin|vinaigre|raisins? secs?|cidre|porto|biere|abricots? secs?|champagne', ''],
    ['lupin', 'Lupin', '🌼', 'lupin', ''],
    ['mollusques', 'Mollusques', '🦪', 'moule|huitre|calamar|encornet|poulpe|seiche|saint-jacques|st jacques|escargot', ''],
  ];
  const DIETS = [
    ['vege', 'Végétarien', '🥕', 'viande|boeuf|veau|porc|poulet|dinde|canard|agneau|lardon|jambon|saucisse|saucisson|chorizo|steak|hache|escalope|bacon|magret|cuisse|rumsteck|bavette|roti|filet mignon|pintade|lapin|merguez|chipolata|pancetta|coppa|speck|rillette|chair a saucisse|echine|paupiette|quenelle|charcuterie|poisson|saumon|cabillaud|thon|sardine|anchois|colin|lieu|merlu|truite|crevette|moule|calamar|surimi|nuoc|nuoc-mam|bouillon de boeuf|bouillon de volaille|sauce d\'huitre|gelatine|gelee', 'jambon de|saucisse vegetale'],
    ['porc', 'Sans porc', '🐷', 'porc|lardon|jambon|saucisse|saucisson|chorizo|bacon|chipolata|pancetta|coppa|speck|rillette|chair a saucisse|echine|filet mignon|rosette|charcuterie|gelatine|gelee', 'jambon de dinde|jambon de poulet|saucisses? de volaille|saucisse vegetale'],
    ['alcool', 'Sans alcool', '🚫', 'vin|biere|cidre|rhum|cognac|porto|whisky|vodka|calvados|champagne|liqueur|martini', 'vinaigre'],
  ];
  const mkRe = (kw, ex) => ({ re: new RegExp("(^|[^a-z])(?:" + kw + ")[sx]?(?![a-z])"), ex: ex ? new RegExp(ex) : null });
  const RULES_A = ALLERGENS.map(([id, label, emoji, kw, ex]) => Object.assign({ id, label, emoji }, mkRe(kw, ex)));
  const DIET_WHAT = { vege: 'Viande ou poisson', porc: 'Porc', alcool: 'Alcool' };
  const RULES_D = DIETS.map(([id, label, emoji, kw, ex]) => Object.assign({ id, label, emoji, what: DIET_WHAT[id] }, mkRe(kw, ex)));
  const matchRule = (rule, f) => rule.re.test(rule.ex ? f.replace(rule.ex, ' ') : f);
  let exclVer = 0; const flagCache = new Map();
  const exclSettings = () => ({ a: db.settings.allergens || [], d: db.settings.diets || [], v: (db.settings.avoid || []).map(PM.ingKey).filter(Boolean) });
  const hasExclusions = () => { const s = exclSettings(); return !!(s.a.length || s.d.length || s.v.length); };
  const hasFilters = () => hasExclusions() || kitchenOn();
  // motifs d'exclusion déclenchés par un ingrédient (nom seul)
  function ingIssues(name, s) {
    const f = PM.fold(name), k = PM.ingKey(name), out = [];
    for (const r of RULES_A) if (s.a.includes(r.id) && matchRule(r, f)) out.push(r.label);
    for (const r of RULES_D) if (s.d.includes(r.id) && matchRule(r, f)) out.push(r.what);
    for (const w of s.v) if (k === w || k.includes(w) || (' ' + k + ' ').includes(' ' + w + ' ')) out.push(w);
    return out;
  }
  function recipeIssues(r) {
    if (!r) return [];
    const key = (r.id || r.title) + '|' + (r.updated || 0) + '|' + exclVer;
    if (flagCache.has(key)) return flagCache.get(key);
    const s = exclSettings(); const set = new Set();
    if (s.a.length || s.d.length || s.v.length) {
      for (const i of r.ingredients || []) for (const x of ingIssues(i.name, s)) set.add(x);
      const t = PM.ingKey(r.title); for (const w of s.v) if (t.includes(w)) set.add(w);
    }
    const out = [...set]; flagCache.set(key, out); return out;
  }
  // ---------- Dans ma cuisine ----------
  const EQUIP = [['plaques', 'Plaques de cuisson', '🔥'], ['four', 'Four', '♨️'], ['microondes', 'Micro-ondes', '📡'], ['airfryer', 'Air fryer', '🍟'], ['plancha', 'Plancha', '🥓'], ['barbecue', 'Barbecue', '🍖'],
    ['robot', 'Robot cuiseur', '🤖'], ['mixeur', 'Mixeur', '🌀'], ['blender', 'Blender', '🥤'], ['cocotte', 'Cocotte-minute', '⏲️'], ['raclette', 'Appareil à raclette', '🧀'], ['fondue', 'Appareil à fondue', '🫕'], ['gaufrier', 'Gaufrier', '🧇'], ['friteuse', 'Friteuse', '🫗']];
  const EQ = {}; for (const [id, label, emoji] of EQUIP) EQ[id] = { label, emoji };
  const prof = () => db.settings.profile;
  const equipText = g => g.map(x => EQ[x] ? EQ[x].label : x).join(' ou ');
  function kitchenMissing(r) { const kit = prof().kitchen; return (r.equip || []).filter(g => !g.some(x => kit.includes(x))).map(equipText); }
  const kitchenOn = () => !!prof().kitchenFilter;
  const isExcluded = r => recipeIssues(r).length > 0 || (kitchenOn() && kitchenMissing(r).length > 0);
  const likeScore = r => { const l = prof().likes; if (!l.length) return 0; let n = 0; for (const t of r.tags || []) if (l.includes(t)) n++; return n; };
  function exclusionNote(total, hidden, act) {
    if (!hidden) return '';
    return '<p class="excl-note">🚫 ' + plural(hidden, 'recette masquée', 'recettes masquées') + ' (allergies, exclusions ou matériel) · <button class="link" data-act="' + act + '">' + (ui.showExcluded ? 'Les masquer' : 'Les afficher') + '</button></p>';
  }
  function equipBanner(r) {
    const miss = kitchenMissing(r); if (!miss.length) return '';
    return '<div class="banner warn">🍳 Il te faut : <b>' + esc(miss.join(' · ')) + '</b></div>';
  }
  function issuesBanner(r) {
    const is = recipeIssues(r); if (!is.length) return '';
    return '<div class="banner warn">⚠️ Contient d\'après les ingrédients : <b>' + esc(is.join(', ')) + '</b><br><small>Vérifie toujours les étiquettes des produits.</small></div>';
  }
  function viewExclusions() {
    const s = exclSettings();
    const total = Object.keys(db.recipes).length, hidden = Object.values(db.recipes).filter(isExcluded).length;
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="profil" aria-label="Retour">‹</button><h1>Allergies & exclusions</h1></header>';
    h += '<p class="muted small pad-x">Les recettes concernées sont masquées par défaut : liste, choix des repas, menu aléatoire, communauté. ' + (hasExclusions() ? '<b>' + hidden + ' sur ' + total + '</b> sont masquées.' : '') + '</p>';
    h += '<div class="card"><h2>Allergies</h2><div class="chips grid">' + RULES_A.map(r => '<button class="chip' + (s.a.includes(r.id) ? ' on' : '') + '" data-act="exclToggle" data-k="allergens" data-v="' + r.id + '">' + r.emoji + ' ' + r.label + '</button>').join('') + '</div></div>';
    h += '<div class="card"><h2>Régimes</h2><div class="chips grid">' + RULES_D.map(r => '<button class="chip' + (s.d.includes(r.id) ? ' on' : '') + '" data-act="exclToggle" data-k="diets" data-v="' + r.id + '">' + r.emoji + ' ' + r.label + '</button>').join('') + '</div></div>';
    h += '<div class="card"><h2>Aliments que je ne mange pas</h2><p class="muted small">Ex. : coriandre, champignons, poivron…</p><div class="chips edit">' + (db.settings.avoid || []).map((t, k) => '<span class="chip on">' + esc(t) + '<button data-act="avoidDel" data-i="' + k + '" aria-label="Retirer">×</button></span>').join('') + '</div>' +
      '<form class="add-extra" data-act-submit="avoidAdd"><input name="t" placeholder="Ajouter un aliment" autocomplete="off"><button class="btn soft" type="submit">Ajouter</button></form></div>';
    h += '<div class="card note"><p>⚠️ <b>Une aide, pas une garantie.</b> La détection se fait à partir du <b>nom des ingrédients</b>. Elle ne connaît pas la composition des produits industriels (bouillon cube, sauces, charcuterie, plats préparés…). Vérifie toujours les étiquettes.</p><p class="muted small">Ces informations restent sur ton téléphone : elles ne sont jamais envoyées au serveur.</p></div>';
    return h;
  }
  A.exclToggle = el => { const k = el.dataset.k, v = el.dataset.v; const a = db.settings[k] || []; db.settings[k] = a.includes(v) ? a.filter(x => x !== v) : a.concat(v); exclVer++; save(); rerender(); };
  A.avoidDel = el => { db.settings.avoid.splice(+el.dataset.i, 1); exclVer++; save(); rerender(); };
  A.toggleExcluded = () => { ui.showExcluded = !ui.showExcluded; rerender(); };
  A.toggleExcludedPick = () => { ui.showExcluded = !ui.showExcluded; $('#pick-list').innerHTML = pickerList(); };

  // ================= VUES =================
  // ---------- Semaine ----------
  function viewWeek() {
    const w = db.weeks[ui.week];
    const today = keyOf(new Date());
    const entries = weekEntries(ui.week);
    const nRec = Object.keys(db.recipes).length;
    let h = '<header class="top brandbar">' + LOGO + '<div class="brand">Popote <i>&amp;</i> Mijote</div><button class="round ghost" data-act="weekMenu" aria-label="Options">⋯</button></header>';
    if (ui.installEvt && !isStandalone() && !db.settings.hideInstall) h += '<div class="banner"><span>📲 Installe l\'app sur ton téléphone</span><button class="btn small primary" data-act="install">Installer</button><button class="x small" data-act="hideInstall" aria-label="Fermer">×</button></div>';
    h += catalogBanner() + frigoEntry();
    if (nRec && !(db.settings.pseudo || '').trim() && !db.settings.hideProfileHint) h += '<div class="banner soft prof-hint"><a href="#profil"><span>👋 Crée ton profil : tes goûts et ton matériel, pour des idées qui te ressemblent</span><b>Créer ›</b></a><button class="round ghost" data-act="hideProfileHint" aria-label="Plus tard">×</button></div>';
    h += weekNav();
    if (!nRec) {
      h += emptyState('🥄', 'Ta popote est vide', 'Ajoute tes premières recettes, puis reviens ici composer ton menu de la semaine.', '<button class="btn primary" data-act="addRecipe">+ Ajouter une recette</button>');
      return h;
    }
    const portions = entries.reduce((s, e) => s + e.people, 0);
    h += '<div class="summary"><span>' + (entries.length ? plural(entries.length, 'repas', 'repas') + ' · ' + plural(portions, 'portion') : 'Aucun repas prévu') + '</span>' +
      '<span class="sum-btns"><button class="btn small dice" data-act="randomMenu">🎲 ' + (entries.length ? 'Aléatoire' : 'Menu aléatoire') + '</button>' +
      (entries.length ? '<a class="btn small soft" href="#courses">🛒 Courses</a><button class="btn small soft" data-act="shareMenuOpen" aria-label="Partager le menu">📤</button>' : '') + '</span></div>';
    for (const dk of pdates(ui.week)) {
      const day = dateOf(dk);
      h += '<section class="day' + (dk === today ? ' today' : '') + (dk < today ? ' past' : '') + '"><h2>' + dayName(dk) + ' <span>' + fmtShort(day) + '</span>' + (dk === today ? '<em>aujourd\'hui</em>' : '') + '</h2>';
      for (const [m, label] of MEALS) {
        const sk = slotKey(dk, m);
        const items = (w && w.slots[sk]) || [];
        h += '<div class="slot"><span class="slot-label">' + label + '</span><div class="slot-items">';
        items.forEach((it, i) => {
          const r = db.recipes[it.rid]; if (!r) return;
          h += '<button class="pill" style="--c:' + colOf(r) + '" data-act="mealMenu" data-slot="' + sk + '" data-i="' + i + '"><span class="e">' + r.emoji + '</span><b>' + (isExcluded(r) ? '⚠️ ' : '') + esc(r.title) + '</b><em>' + it.people + ' 👤</em></button>';
        });
        h += '<button class="add' + (items.length ? ' mini' : '') + '" data-act="addMeal" data-slot="' + sk + '" aria-label="Ajouter un plat">' + (items.length ? '+' : '+ Choisir') + '</button></div></div>';
      }
      h += '</section>';
    }
    return h;
  }

  // ---------- Recettes ----------
  function viewRecipes() {
    const all = recipeList();
    let h = '<header class="top"><h1>Mes recettes</h1>' + (all.length ? '<span class="count">' + all.length + '</span>' : '') + '</header>' + frigoEntry();
    if (!all.length) {
      h += emptyState('📖', 'Aucune recette pour l\'instant', 'Saisis-en une, colle un texte, ou laisse une IA la mettre en forme pour toi.', '<button class="btn primary" data-act="addRecipe">+ Ajouter une recette</button>');
      return h;
    }
    h += catalogBanner() + '<div class="search"><input type="search" data-in="q" placeholder="Chercher (titre, ingrédient…)" value="' + esc(ui.q) + '"></div>';
    h += chips(ui.tags, 'filterTag', filterTags());
    h += '<div id="rec-list" class="rlist">' + recipeCards() + '</div>';
    h += '<button class="fab" data-act="addRecipe">+ Ajouter</button>';
    return h;
  }
  function recipeCards() {
    const list = filterRecipes(ui.q, ui.tags); const note = exclusionNote(list.length, lastHidden, 'toggleExcluded');
    if (!list.length) return note + '<p class="muted center pad">Aucune recette ne correspond.</p>';
    const card = r => '<a class="rcard" href="#recette-' + r.id + '" style="--c:' + colOf(r) + '"><span class="emo">' + r.emoji + '</span><span class="rt"><b>' + (r.fav ? '⭐ ' : '') + (isExcluded(r) ? '⚠️ ' : '') + esc(r.title) + '</b><small>' + esc(metaLine(r) || plural((r.ingredients || []).length, 'ingrédient')) + '</small></span><span class="chev">›</span></a>';
    if (!prof().likes.length || ui.q) return note + list.map(card).join('');
    const top = list.filter(r => likeScore(r) > 0), rest = list.filter(r => !likeScore(r));
    if (!top.length || !rest.length) return note + list.map(card).join('');
    return note + '<h3 class="list-sep">💛 Pour toi</h3>' + top.map(card).join('') + '<h3 class="list-sep">Toutes les autres</h3>' + rest.map(card).join('');
  }

  // ---------- Détail recette ----------
  function ingList(r, n, mode) {
    return '<ul class="ings">' + (r.ingredients || []).map((i, k) => {
      const a = i.qty != null ? PM.fmtAmount(i.qty * n, i.unit, 'recipe') : '';
      const done = mode === 'cook' && ui.cook && ui.cook.ing[k];
      const fl = hasExclusions() && ingIssues(i.name, exclSettings()).length ? ' flag' : '';
      return '<li' + (mode === 'cook' ? ' data-act="cookIng" data-i="' + k + '" class="tick' + (done ? ' done' : '') + fl + '"' : (fl ? ' class="' + fl.trim() + '"' : '')) + '>' + (mode === 'cook' ? '<span class="box"></span>' : '') +
        '<span class="amt">' + esc(a) + '</span><span class="iname">' + esc(i.name) + (i.note ? ' <small>' + esc(i.note) + '</small>' : '') + '</span></li>';
    }).join('') + '</ul>';
  }
  function hero(r, back) {
    return '<div class="hero" style="--c:' + colOf(r) + '"><button class="round back" data-act="back" data-to="' + back + '" aria-label="Retour">‹</button>' +
      (r.id && db.recipes[r.id] ? '<button class="round fav' + (r.fav ? ' on' : '') + '" data-act="toggleFav" data-id="' + r.id + '" aria-label="Favori">' + (r.fav ? '★' : '☆') + '</button>' : '') +
      '<div class="hero-emo">' + r.emoji + '</div><h1>' + esc(r.title) + '</h1>' +
      '<div class="meta">' + (r.time ? '<span>⏱ ' + fmtTime(r.time) + '</span>' : '') + (r.tags || []).map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '</div></div>';
  }
  function adminRecipeRow(r) {
    if (typeof isAdmin !== 'function' || !isAdmin()) return '';
    const pub = r.catalogUpdated, dirty = !pub || (r.updated || 0) > pub;
    return '<div class="act-row two"><button class="btn soft" data-act="publishOne" data-id="' + r.id + '"' + (dirty ? '' : ' disabled') + '>📚 ' + (!pub ? 'Publier au catalogue' : dirty ? 'Mettre à jour le catalogue' : 'Au catalogue ✓') + '</button>' +
      (pub ? '<button class="btn ghost" data-act="unpublishOne" data-id="' + r.id + '">Retirer du catalogue</button>' : '') + '</div>';
  }
  function viewDetail(id) {
    const r = db.recipes[id];
    if (!r) return emptyState('🤔', 'Recette introuvable', 'Elle a peut-être été supprimée.', '<a class="btn primary" href="#recettes">Mes recettes</a>');
    const n = ui.people[id] || db.settings.people;
    trackView(id);
    let h = hero(r, 'recettes') + issuesBanner(r) + equipBanner(r);
    h += '<div class="card"><div class="row-between"><h2>Ingrédients</h2><div class="pp">' + stepper(n, 'detPeople', 'data-id="' + id + '"') + '<small>pers.</small></div></div>' + ingList(r, n) + ((r.equip || []).length ? '<p class="equip-line">🍳 ' + esc(r.equip.map(equipText).join(' · ')) + '</p>' : '') + '</div>';
    if (r.steps && r.steps.length) h += '<div class="card"><h2>Préparation</h2><ol class="steps">' + r.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></div>';
    if (r.notes) h += '<div class="card note"><h2>Notes</h2><p>' + esc(r.notes).replace(/\n/g, '<br>') + '</p></div>';
    const mk = (db.activity.made[id] || []);
    h += '<div class="actions"><button class="btn primary big" data-act="cook" data-id="' + id + '">👩‍🍳 Mode cuisine</button>' +
      '<button class="btn made wide" data-act="madeIt" data-id="' + id + '">✅ Je l\'ai cuisinée' + (mk.length ? ' <small>· ' + plural(mk.length, 'fois', 'fois') + ', dernière le ' + new Date(mk[mk.length - 1]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + '</small>' : '') + '</button>' +
      '<div class="act-row"><button class="btn soft" data-act="toMenu" data-id="' + id + '">📅 Au menu</button><button class="btn soft" data-act="share" data-id="' + id + '">↗ Partager</button><a class="btn soft" href="#edition-' + id + '">✏️ Modifier</a></div>' + adminRecipeRow(r) + '</div>';
    return h;
  }

  // ---------- Éditeur ----------
  function newDraft() { return { id: null, title: '', emoji: '🍽️', emojiManual: false, color: COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)], servings: db.settings.people, time: '', tags: [], equip: [], ings: [blankIng(), blankIng(), blankIng()], steps: '', notes: '' }; }
  function blankIng() { return { qty: '', unit: '', name: '', note: '', cat: '', catManual: false }; }
  function draftFromRecipe(r) {
    const n = r.servings || db.settings.people;
    return { id: r.id, title: r.title, emoji: r.emoji, emojiManual: true, color: r.color, servings: n, time: r.time || '', tags: (r.tags || []).slice(), equip: clone(r.equip || []),
      ings: (r.ingredients || []).map(i => ({ qty: i.qty != null ? editNum(i.qty * n) : '', unit: i.unit || '', name: i.name, note: i.note || '', cat: i.cat, catManual: true })).concat([blankIng()]),
      steps: (r.steps || []).join('\n'), notes: r.notes || '' };
  }
  function draftFromParsed(p) {
    const d = newDraft();
    d.title = p.title || ''; d.emoji = PM.guessEmoji(d.title); d.servings = p.servings || db.settings.people; d.servingsUnknown = !p.servings;
    d.time = p.time || ''; d.tags = (p.tags || []).map(t => db.tags.find(x => PM.fold(x) === PM.fold(t))).filter(Boolean);
    d.ings = p.ingredients.map(i => ({ qty: i.qty != null ? editNum(i.qty) : '', unit: i.unit, name: i.name, note: i.note || '', cat: i.cat, catManual: false })).concat([blankIng()]);
    d.steps = p.steps.join('\n'); d.notes = p.notes || ''; d.imported = true;
    return d;
  }
  function unitOptions(sel) {
    return PM.UNITS.map(u => '<option value="' + esc(u) + '"' + (u === sel ? ' selected' : '') + '>' + (u || 'pièce') + '</option>').join('');
  }
  function catOptions(sel) { return PM.CATEGORIES.map(c => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + c.emoji + ' ' + c.name + '</option>').join(''); }
  function ingRow(i, k) {
    return '<div class="ing-row" data-i="' + k + '"><input class="q" inputmode="decimal" placeholder="Qté" data-in="ingQty" data-i="' + k + '" value="' + esc(i.qty) + '">' +
      '<select class="u" data-in="ingUnit" data-i="' + k + '">' + unitOptions(i.unit) + '</select>' +
      '<input class="n" placeholder="Ingrédient" data-in="ingName" data-i="' + k + '" value="' + esc(i.name) + '">' +
      '<button class="x" data-act="ingDel" data-i="' + k + '" aria-label="Retirer">×</button>' +
      '<select class="c" data-in="ingCat" data-i="' + k + '" aria-label="Rayon">' + catOptions(i.cat || (i.name ? PM.categorize(i.name) : 'au')) + '</select></div>';
  }
  function viewEditor() {
    const d = ui.draft;
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="' + (d.id ? 'recette-' + d.id : 'recettes') + '" aria-label="Retour">‹</button><h1>' + (d.id ? 'Modifier' : 'Nouvelle recette') + '</h1></header>';
    if (d.imported) h += '<div class="banner soft">✨ Recette importée : vérifie les quantités et le nombre de personnes, puis enregistre.</div>';
    h += '<div class="card form">' +
      '<div class="title-row"><button class="emo-btn" data-act="pickEmoji" style="--c:' + COLORS[d.color] + '" aria-label="Changer l\'emoji">' + d.emoji + '</button>' +
      '<input class="title-in" data-in="dTitle" placeholder="Nom de la recette" value="' + esc(d.title) + '"></div>' +
      '<div class="colors">' + COLOR_KEYS.map(c => '<button class="dot' + (c === d.color ? ' on' : '') + '" style="--c:' + COLORS[c] + '" data-act="dColor" data-v="' + c + '" aria-label="' + c + '"></button>').join('') + '</div>' +
      '<div class="row-between' + (d.servingsUnknown ? ' warn' : '') + '"><label>Recette pour</label><div class="pp">' + stepper(d.servings, 'dServ') + '<small>pers.</small></div></div>' +
      '<div class="row-between"><label for="dtime">Temps total</label><div class="pp"><input id="dtime" class="time-in" inputmode="numeric" data-in="dTime" value="' + esc(d.time) + '" placeholder="—"><small>min</small></div></div>' +
      '</div>';
    h += '<div class="card form"><h2>Ingrédients</h2><p class="hint">Saisis les quantités pour ' + plural(d.servings, 'personne') + ', comme dans la recette.</p><div id="ings">' + d.ings.map(ingRow).join('') + '</div>' +
      '<button class="btn soft wide" data-act="ingAdd">+ Ingrédient</button></div>';
    h += '<div class="card form"><h2>Étapes</h2><p class="hint">Une étape par ligne.</p><textarea rows="7" data-in="dSteps" placeholder="Émincer les oignons…">' + esc(d.steps) + '</textarea></div>';
    h += '<div class="card form"><h2>Tags</h2>' + chips(d.tags, 'dTag') + '</div>';
    const deq = d.equip || [];
    h += '<div class="card form"><h2>Matériel nécessaire</h2><p class="hint">Ce qu\'il faut pour réaliser la recette.</p><div class="chips grid">' + EQUIP.map(([id, label, emo]) => { const g = deq.find(x => x.includes(id)); return '<button class="chip' + (g ? ' on' : '') + '" data-act="dEquip" data-v="' + id + '">' + emo + ' ' + (g && g.length > 1 ? esc(equipText(g)) : label) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="card form"><h2>Notes</h2><textarea rows="3" data-in="dNotes" placeholder="Astuce, variante, accompagnement…">' + esc(d.notes) + '</textarea></div>';
    if (d.id) h += '<button class="btn danger-ghost wide" data-act="delRecipe">Supprimer cette recette</button>';
    h += '<div class="savebar"><button class="btn primary big" data-act="saveDraft">Enregistrer</button></div>';
    return h;
  }

  // ---------- Mode cuisine ----------
  function viewCook(id) {
    const r = db.recipes[id];
    if (!r) return emptyState('🤔', 'Recette introuvable', '', '<a class="btn primary" href="#recettes">Mes recettes</a>');
    if (!ui.cook || ui.cook.id !== id) ui.cook = { id, people: ui.people[id] || db.settings.people, ing: {}, step: {} };
    const c = ui.cook;
    const current = (r.steps || []).findIndex((s, k) => !c.step[k]);
    let h = '<div class="cook" style="--c:' + colOf(r) + '"><header class="cook-top"><button class="round" data-act="cookExit" aria-label="Quitter">×</button><div><small>Mode cuisine</small><h1>' + r.emoji + ' ' + esc(r.title) + '</h1></div></header>';
    h += '<p class="wake">' + ('wakeLock' in navigator ? '💡 L\'écran reste allumé' : '💡 Pense à garder l\'écran allumé') + '</p>';
    h += '<details class="card" open><summary><span>Ingrédients</span><span class="pp" onclick="event.preventDefault()">' + stepper(c.people, 'cookPeople') + '<small>pers.</small></span></summary>' + ingList(r, c.people, 'cook') + '</details>';
    h += '<ol class="cook-steps">' + (r.steps || []).map((s, k) => '<li data-act="cookStep" data-i="' + k + '" class="' + (c.step[k] ? 'done' : k === current ? 'current' : '') + '"><span class="num">' + (c.step[k] ? '✓' : k + 1) + '</span><div class="st"><p>' + esc(s) + '</p>' + timerBtn(s, k) + '</div></li>').join('') + '</ol>';
    if (current === -1 && r.steps && r.steps.length) h += '<div class="bravo">Bon appétit ! 🍽️</div><button class="btn made wide" data-act="madeIt" data-id="' + id + '">✅ Je l\'ai cuisinée</button>';
    h += '<button class="btn primary big wide" data-act="cookExit">Terminer</button></div>';
    return h;
  }

  // ---------- Courses ----------
  function viewShopping() {
    const w = getWeek(ui.week);
    const entries = weekEntries(ui.week);
    let h = '<header class="top"><h1>Courses</h1></header>' + weekNav(true);
    const extras = (w && w.extras) || [];
    if (!entries.length && !extras.length) {
      return h + emptyState('🧺', 'Rien à acheter pour l\'instant', 'Choisis les repas de ton menu : la liste se remplit toute seule.', '<a class="btn primary" href="#semaine">Planifier mon menu</a>');
    }
    const list = PM.buildShoppingList(entries, db.pantry);
    const checked = (w && w.checked) || {};
    const all = list.groups.reduce((s, g) => s + g.items.length, 0) + extras.length;
    const done = list.groups.reduce((s, g) => s + g.items.filter(i => checked[i.key]).length, 0) + extras.filter(e => e.done).length;
    h += '<div class="progress"><div style="width:' + (all ? Math.round(done / all * 100) : 0) + '%"></div></div><p class="muted small center">' + done + ' / ' + all + ' dans le panier</p>';
    for (const g of list.groups) {
      h += '<section class="group"><h3>' + g.cat.emoji + ' ' + g.cat.name + '</h3>';
      for (const it of g.items) h += '<div class="item' + (checked[it.key] ? ' done' : '') + '" data-act="check" data-key="' + esc(it.key) + '"><span class="box"></span><span class="iname"><b>' + esc(it.name) + '</b><small>' + esc(it.recipes.join(', ')) + '</small></span><span class="iamt">' + esc(it.amount) + '</span></div>';
      h += '</section>';
    }
    h += '<section class="group"><h3>✏️ En plus</h3>';
    extras.forEach((e, k) => { h += '<div class="item' + (e.done ? ' done' : '') + '" data-act="checkExtra" data-i="' + k + '"><span class="box"></span><span class="iname"><b>' + esc(e.text) + '</b></span><button class="x small" data-act="delExtra" data-i="' + k + '" aria-label="Retirer">×</button></div>'; });
    h += '<form class="add-extra" data-act-submit="addExtra"><input name="t" placeholder="Ajouter un article (papier toilette…)" autocomplete="off"><button class="btn soft" type="submit">Ajouter</button></form></section>';
    if (list.pantryItems.length) {
      h += '<section class="group pantry"><h3>🏠 Dans ton placard</h3><p class="muted small">Exclus de la liste. Vérifie qu\'il t\'en reste — touche pour l\'ajouter aux courses.</p><div class="chips">' +
        list.pantryItems.map(p => '<button class="chip" data-act="pantryToList" data-v="' + esc(p.name) + '">' + esc(p.name) + (p.amount ? ' · ' + esc(p.amount) : '') + '</button>').join('') + '</div></section>';
    }
    h += '<p class="muted small center">Astuce : appui long sur un article pour le ranger dans ton placard.</p>';
    h += '<div class="share-bar"><button class="btn primary" data-act="shareList">↗ Partager</button><a class="btn wa" href="https://wa.me/?text=' + encodeURIComponent(listText(list, w)) + '" target="_blank" rel="noopener">WhatsApp</a>' + (done ? '<button class="btn ghost" data-act="uncheckAll">Tout décocher</button>' : '') + '</div>';
    return h;
  }
  function listText(list, w) {
    const checked = (w && w.checked) || {};
    const L = ['🛒 Courses — menu du ' + weekLabel(ui.week), ''];
    for (const g of list.groups) {
      const items = g.items.filter(i => !checked[i.key]); if (!items.length) continue;
      L.push(g.cat.emoji + ' ' + g.cat.name);
      for (const i of items) L.push('• ' + i.name + (i.amount ? ' — ' + i.amount : ''));
      L.push('');
    }
    const ex = ((w && w.extras) || []).filter(e => !e.done);
    if (ex.length) { L.push('✏️ En plus'); for (const e of ex) L.push('• ' + e.text); }
    return L.join('\n').trim();
  }

  // ---------- Plus ----------
  function viewMore() {
    let h = '<header class="top"><h1>Plus</h1></header>';
    const pn = (db.settings.pseudo || '').trim(), pl = prof().likes.length, nEx0 = (db.settings.allergens || []).length + (db.settings.diets || []).length + (db.settings.avoid || []).length;
    h += '<a class="profile-row" href="#profil"><span class="avatar">' + (pn ? esc(pn[0].toUpperCase()) : '👤') + '</span><span class="mt"><b>' + (pn ? esc(pn) : 'Mon profil') + '</b><small>' + (pn ? [plural(pl, 'goût', 'goûts'), plural(prof().kitchen.length, 'appareil'), nEx0 ? plural(nEx0, 'exclusion') : ''].filter(Boolean).join(' · ') : 'Ton prénom, tes goûts, ton matériel') + '</small></span><span class="chev">›</span></a>';
    h += '<div class="menu">';
    h += '<a href="#historique"><span class="mi">🗓</span><span class="mt"><b>Historique des menus</b><small>Revoir et réutiliser une semaine</small></span><span class="chev">›</span></a>';
    h += '<a href="#placard"><span class="mi">🏠</span><span class="mt"><b>Mon placard</b><small>' + plural(db.pantry.length, 'ingrédient') + ' toujours à la maison</small></span><span class="chev">›</span></a>';
    h += '<a href="#tags"><span class="mi">🏷</span><span class="mt"><b>Mes tags</b><small>' + db.tags.length + ' tags</small></span><span class="chev">›</span></a>';
    const nEx = (db.settings.allergens || []).length + (db.settings.diets || []).length + (db.settings.avoid || []).length;
    h += '<button class="mrow" data-act="menuDefaults"><span class="mi">📅</span><span class="mt"><b>Mon menu type</b><small>' + menuTypeLabel(defStart(), defLen()) + '</small></span><span class="chev">›</span></button>';
    h += '<a href="#stats"><span class="mi">📊</span><span class="mt"><b>Mes statistiques</b><small>Tes habitudes, tes recettes préférées</small></span><span class="chev">›</span></a>';
    h += '<div class="mrow"><span class="mi">👥</span><span class="mt"><b>Personnes par défaut</b><small>Pour les nouveaux repas</small></span>' + stepper(db.settings.people, 'defPeople') + '</div>';
    const old = !db.settings.lastExport || (Date.now() - db.settings.lastExport > 30 * 864e5);
    h += '<a href="#sauvegarde"><span class="mi">💾</span><span class="mt"><b>Sauvegarde</b><small>' + (db.settings.lastExport ? 'Dernière : ' + new Date(db.settings.lastExport).toLocaleDateString('fr-FR') : 'Jamais faite') + '</small></span>' + (old && Object.keys(db.recipes).length ? '<span class="badge">!</span>' : '<span class="chev">›</span>') + '</a>';
    h += '<button class="mrow" data-act="loadStarter"><span class="mi">📚</span><span class="mt"><b>Recettes de départ</b><small>Ajouter les idées du livre de départ</small></span><span class="chev">›</span></button>';
    h += '<button class="mrow" data-act="shareApp"><span class="mi">💌</span><span class="mt"><b>Partager l\'app</b><small>Envoyer le lien à des amis</small></span><span class="chev">›</span></button>';
    if (ui.installEvt && !isStandalone()) h += '<button class="mrow" data-act="install"><span class="mi">📲</span><span class="mt"><b>Installer l\'app</b><small>Sur l\'écran d\'accueil</small></span><span class="chev">›</span></button>';
    if (ONLINE) {
      const n = catalogNews(); const k = n.add.length + n.upd.length;
      h += '<a href="#catalogue"><span class="mi">🆕</span><span class="mt"><b>Nouveautés du catalogue</b><small>' + (k ? plural(k, 'nouveauté', 'nouveautés') + ' à découvrir' : 'Tu es à jour') + '</small></span>' + (k ? '<span class="badge">' + k + '</span>' : '<span class="chev">›</span>') + '</a>';
    }
    h += '</div>';
    if (isAdmin()) {
      const tp = toPublish().length; const nm = ui.mod ? ui.mod.length : null; if (ui.mod === null) loadModeration();
      h += '<h3 class="menu-title">🛡️ Admin · ' + esc(sess.admin.email) + '</h3><div class="menu">' +
        '<a href="#moderation"><span class="mi">🛡️</span><span class="mt"><b>Modération</b><small>Recettes proposées par la communauté</small></span>' + (nm ? '<span class="badge">' + nm + '</span>' : '<span class="chev">›</span>') + '</a>' +
        '<button class="mrow" data-act="publishAll"><span class="mi">📚</span><span class="mt"><b>Publier dans le catalogue</b><small>' + (tp ? plural(tp, 'recette', 'recettes') + ' nouvelles ou modifiées' : 'Tout est publié ✓') + '</small></span><span class="chev">›</span></button>' +
        '<a href="#stats-admin"><span class="mi">📈</span><span class="mt"><b>Profils & usage</b><small>Qui cuisine quoi, goûts, recettes les plus utilisées</small></span><span class="chev">›</span></a>' +
        '<button class="mrow" data-act="adminLogout"><span class="mi">🚪</span><span class="mt"><b>Se déconnecter</b></span></button></div>';
    }
    h += '<div><p class="foot">' + LOGO + '<br>Popote &amp; Mijote<br><small>Tes recettes restent sur ce téléphone.</small>' + (ONLINE && !isAdmin() ? '<br><button class="link small" data-act="adminOpen">Espace admin</button>' : '') + '</p></div>';
    return h;
  }
  function viewHistory() {
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="plus" aria-label="Retour">‹</button><h1>Historique</h1></header>';
    const keys = Object.keys(db.weeks).filter(k => weekEntries(k).length).sort().reverse();
    if (!keys.length) return h + emptyState('🗓', 'Pas encore d\'historique', 'Tes menus de la semaine apparaîtront ici.', '');
    for (const k of keys) {
      const counts = {};
      for (const e of weekEntries(k)) counts[e.recipe.id] = (counts[e.recipe.id] || 0) + 1;
      h += '<div class="card hist"><div class="row-between"><div><small class="muted">' + weekRel(k) + '</small><h2>' + weekLabel(k) + '</h2></div></div><ul class="hist-list">' +
        Object.entries(counts).map(([id, c]) => '<li>' + db.recipes[id].emoji + ' ' + esc(db.recipes[id].title) + (c > 1 ? ' <small>×' + c + '</small>' : '') + '</li>').join('') + '</ul>' +
        '<div class="btn-row"><button class="btn soft" data-act="histView" data-k="' + k + '">Voir</button><button class="btn soft" data-act="histReuse" data-k="' + k + '">Réutiliser</button></div></div>';
    }
    return h;
  }
  function listEditor(title, back, items, delAct, addAct, intro, placeholder) {
    return '<header class="top"><button class="round ghost" data-act="back" data-to="' + back + '" aria-label="Retour">‹</button><h1>' + title + '</h1></header>' +
      '<div class="card"><p class="muted">' + intro + '</p><div class="chips edit">' + items.map((t, k) => '<span class="chip on">' + esc(t) + '<button data-act="' + delAct + '" data-i="' + k + '" aria-label="Retirer">×</button></span>').join('') + '</div>' +
      '<form class="add-extra" data-act-submit="' + addAct + '"><input name="t" placeholder="' + placeholder + '" autocomplete="off"><button class="btn soft" type="submit">Ajouter</button></form></div>';
  }
  function viewBackup() {
    return '<header class="top"><button class="round ghost" data-act="back" data-to="plus" aria-label="Retour">‹</button><h1>Sauvegarde</h1></header>' +
      '<div class="card"><h2>Pourquoi ?</h2><p class="muted">Tes recettes sont stockées uniquement sur ce téléphone. Un fichier de sauvegarde te permet de les retrouver si tu changes de téléphone ou si les données du navigateur sont effacées. Garde-le dans ton Drive ou envoie-le-toi par mail.</p>' +
      '<button class="btn primary wide" data-act="exportData">💾 Exporter mes données</button></div>' + cloudCard() +
      '<div class="card"><h2>Restaurer</h2><p class="muted">Importe un fichier de sauvegarde. Les recettes sont ajoutées à celles déjà présentes, rien n\'est effacé.</p>' +
      '<label class="btn soft wide file">📂 Importer une sauvegarde<input type="file" accept=".json,application/json" data-in="importFile" hidden></label></div>';
  }
  function viewImport(code) {
    if (!ui.imp || ui.imp.code !== code) {
      ui.imp = { code, recipe: null, error: false };
      decodeRecipe(code).then(r => { ui.imp.recipe = r; render(true); }).catch(() => { ui.imp.error = true; render(true); });
      return '<p class="muted center pad">Ouverture de la recette…</p>';
    }
    if (ui.imp.error) return emptyState('😕', 'Lien illisible', 'Ce lien de recette semble incomplet. Demande à ton ami de le renvoyer.', '<a class="btn primary" href="#recettes">Mes recettes</a>');
    if (!ui.imp.recipe) return '<p class="muted center pad">Ouverture de la recette…</p>';
    const r = ui.imp.recipe;
    const exists = recipeList().some(x => PM.fold(x.title) === PM.fold(r.title));
    let h = hero(r, 'recettes');
    h += '<div class="banner soft">🎁 On t\'a partagé cette recette.' + (exists ? ' Tu as déjà une recette avec ce nom.' : '') + '</div>';
    h += '<div class="actions"><button class="btn primary big" data-act="importAdd">+ Ajouter à mes recettes</button></div>';
    h += '<div class="card"><h2>Ingrédients <small class="muted">pour ' + plural(r.servings, 'personne') + '</small></h2>' + ingList(r, r.servings) + '</div>';
    if (r.steps.length) h += '<div class="card"><h2>Préparation</h2><ol class="steps">' + r.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></div>';
    return h;
  }

  // ---------- partage de recette ----------
  function b64u(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(str) { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  async function encodeRecipe(r) {
    const o = { t: r.title, e: r.emoji, c: r.color, s: r.servings, m: r.time, g: r.tags, i: r.ingredients.map(i => [i.qty == null ? null : +i.qty.toFixed(4), i.unit, i.name, i.cat, i.note || '']), p: r.steps, n: r.notes };
    const bytes = new TextEncoder().encode(JSON.stringify(o));
    if (window.CompressionStream) {
      try { const st = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(new Uint8Array(await new Response(st).arrayBuffer())); } catch (e) { }
    }
    return 'j' + b64u(bytes);
  }
  async function decodeRecipe(code) {
    let bytes = unb64u(code.slice(1));
    if (code[0] === 'z') { const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); bytes = new Uint8Array(await new Response(st).arrayBuffer()); }
    const o = JSON.parse(new TextDecoder().decode(bytes));
    return { id: null, title: String(o.t || 'Recette'), emoji: o.e || '🍽️', color: COLORS[o.c] ? o.c : COLOR_KEYS[0], servings: +o.s || 2, time: +o.m || null, tags: (o.g || []).map(String),
      ingredients: (o.i || []).map(a => ({ qty: a[0] == null ? null : +a[0], unit: PM.UNITS.includes(a[1]) ? a[1] : '', name: String(a[2] || ''), cat: a[3] || PM.categorize(String(a[2] || '')), note: String(a[4] || '') })).filter(i => i.name),
      steps: (o.p || []).map(String), notes: String(o.n || '') };
  }
  const appUrl = () => location.origin + location.pathname;
  async function shareOrCopy(data, okMsg) {
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const txt = [data.text, data.url].filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(txt); toast(okMsg || 'Copié ✓'); } catch (e) { toast('Partage indisponible'); }
  }

  // ---------- prompt IA ----------
  function aiPrompt() {
    return 'Tu vas m\'aider à ajouter une recette dans mon appli de cuisine « Popote & Mijote ».\n\n' +
      'Je te donne ci-dessous une recette (texte copié, capture d\'écran ou lien), ou je te décris un plat : dans ce cas, propose une bonne recette.\n\n' +
      'Réponds UNIQUEMENT avec le bloc suivant, sans phrase avant ni après :\n\n' +
      'TITRE: nom de la recette\nPERSONNES: nombre de personnes prévu par la recette\nTEMPS: temps total en minutes (nombre seul)\n' +
      'TAGS: 1 à 4 tags choisis parmi : ' + db.tags.join(', ') + '\n' +
      'INGREDIENTS:\n- quantité unité | ingrédient | rayon\nETAPES:\n1. première étape\n2. deuxième étape\nNOTES: astuce éventuelle (facultatif)\n\n' +
      'Règles pour les ingrédients :\n- une ligne par ingrédient : « quantité unité | ingrédient | rayon »\n' +
      '- unités possibles : g, kg, ml, cl, l, c. à s., c. à c., pincée, gousse, tranche, botte, sachet, boîte, pot. Pour un ingrédient à l\'unité, mets seulement le nombre (ex. « - 3 | œufs | Crèmerie & frais »)\n' +
      '- sans quantité précise (sel, poivre…), laisse vide avant le premier | (ex. « - | sel | Épices & condiments »)\n' +
      '- rayon parmi : ' + PM.CATEGORIES.map(c => c.name).join(', ') + '\n' +
      '- convertis les mesures américaines (cups, oz…) en unités françaises\n\nMa recette ou ma demande :\n';
  }

  // ---------- installation ----------
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.installEvt = e; if (['semaine', 'plus'].includes(ui.route)) render(true); });
  window.addEventListener('appinstalled', () => { ui.installEvt = null; toast('App installée 🎉'); render(true); });

  // ---------- écran allumé ----------
  let wake = null;
  async function wakeOn() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { } }
  function wakeOff() { try { if (wake) wake.release(); } catch (e) { } wake = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ui.route.startsWith('cuisine-')) wakeOn(); });

  // ================= ROUTEUR =================
  function render(keepScroll) {
    const h = decodeURIComponent(location.hash.slice(1)) || 'semaine';
    const y = window.scrollY;
    const changed = h !== ui.route; ui.route = h;
    let html, tab = '', full = false;
    if (h.startsWith('r=')) { html = viewImport(h.slice(2)); tab = 'recettes'; }
    else if (h === 'semaine') { html = viewWeek(); tab = 'semaine'; }
    else if (h === 'recettes') { html = viewRecipes(); tab = 'recettes'; }
    else if (h.startsWith('recette-')) { html = viewDetail(h.slice(8)); tab = 'recettes'; }
    else if (h === 'nouvelle' || h.startsWith('edition-')) {
      const id = h === 'nouvelle' ? null : h.slice(8);
      if (id && (!ui.draft || ui.draft.id !== id)) { if (db.recipes[id]) ui.draft = draftFromRecipe(db.recipes[id]); else { location.hash = '#recettes'; return; } }
      if (!id && (!ui.draft || ui.draft.id)) ui.draft = newDraft();
      html = viewEditor(); full = true;
    }
    else if (h.startsWith('cuisine-')) { html = viewCook(h.slice(8)); full = true; }
    else if (h === 'courses') { html = viewShopping(); tab = 'courses'; }
    else if (h === 'plus') { html = viewMore(); tab = 'plus'; }
    else if (h === 'historique') { html = viewHistory(); tab = 'plus'; }
    else if (h === 'placard') { html = listEditor('Mon placard', 'plus', db.pantry, 'pantryDel', 'pantryAdd', 'Ces ingrédients sont toujours chez toi : ils n\'apparaissent pas dans la liste de courses (mais restent visibles en bas, pour vérifier).', 'Ex. : sauce soja'); tab = 'plus'; }
    else if (h === 'tags') { html = listEditor('Mes tags', 'plus', db.tags, 'tagDel', 'tagAdd', 'Les tags servent à filtrer tes recettes et à guider le « Surprends-moi ».', 'Nouveau tag'); tab = 'plus'; }
    else if (h === 'sauvegarde') { html = viewBackup(); tab = 'plus'; }
    else if (h === 'exclusions') { html = viewExclusions(); tab = 'plus'; }
    else if (h === 'profil') { html = viewProfile(); tab = 'plus'; }
    else if (h === 'frigo') { html = viewFrigo(); tab = 'semaine'; }
    else if (h.startsWith('frigo-idee-')) { html = viewFrigoIdea(h.slice(11)); tab = 'semaine'; }
    else if (h.startsWith('profil-admin-')) { html = viewAdminProfile(h.slice(13)); tab = 'plus'; }
    else if (h === 'catalogue') { html = viewCatalog(); tab = 'recettes'; }
    else if (h.startsWith('communaute-')) { html = viewCommunityRecipe(h.slice(11)); tab = 'communaute'; }
    else if (h === 'communaute') { html = viewCommunity(); tab = 'communaute'; }
    else if (h === 'moderation') { html = viewModeration(); tab = 'plus'; }
    else if (h === 'stats') { html = viewStats(); tab = 'plus'; }
    else if (h === 'stats-admin') { html = viewAdminStats(); tab = 'plus'; }
    else { location.hash = '#semaine'; return; }
    const app = $('#app');
    app.innerHTML = html;
    app.className = 'view-' + (h.split(/[-=]/)[0]);
    document.body.classList.toggle('full', full);
    document.querySelectorAll('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
    if (changed && !keepScroll) window.scrollTo(0, 0); else window.scrollTo(0, y);
    if (h.startsWith('cuisine-')) wakeOn(); else wakeOff();
  }
  window.addEventListener('hashchange', () => { ui.nav++; if (sheetOpen) { sheetOpen = false; $('#sheet-root').innerHTML = ''; $('#sheet-root').classList.remove('open'); } render(); });
  const go = hash => { location.hash = hash; };
  const rerender = () => render(true);

  // ================= ACTIONS =================
  A.closeSheet = () => closeSheet();
  A.back = el => { if (ui.nav > 0) history.back(); else go('#' + (el.dataset.to || 'semaine')); };
  A.weekMove = el => { ui.week = +el.dataset.d > 0 ? nextPeriod(ui.week) : prevPeriod(ui.week); rerender(); };
  A.weekMenu = () => openSheet(() => '<h3 class="sheet-title">Menu ' + weekLabel(ui.week) + '</h3><div class="sheet-menu">' +
    '<button data-act="weekPeriod">📅 Choisir les jours de ce menu</button>' +
    '<button data-act="weekShare">📤 Partager le menu</button>' +
    '<button data-act="weekRandom">🎲 Menu aléatoire</button>' +
    '<button data-act="weekToday">📍 Revenir au menu à planifier</button>' +
    '<button data-act="weekHistory">🗓 Reprendre un menu passé</button>' +
    '<button data-act="weekClear" class="danger-text">🧹 Vider ce menu</button></div>');
  A.weekPeriod = () => closeSheet(() => setTimeout(A.periodEdit, 30));
  A.weekToday = () => closeSheet(() => { ui.week = currentPeriod(); rerender(); });
  A.weekHistory = () => closeSheet(() => go('#historique'));
  A.weekClear = () => closeSheet(() => setTimeout(() => confirmSheet('Vider ce menu ?', 'Tous les repas prévus ' + weekLabel(ui.week) + ' seront retirés.', 'Vider', () => { const w = db.weeks[ui.week]; if (w) { w.slots = {}; w.checked = {}; w.extras = []; } save(); rerender(); toast('Menu vidé'); }, true), 50));
  A.install = async () => { if (!ui.installEvt) return; ui.installEvt.prompt(); try { await ui.installEvt.userChoice; } catch (e) { } ui.installEvt = null; rerender(); };
  A.hideInstall = () => { db.settings.hideInstall = true; save(); rerender(); };

  // --- choisir un repas ---
  function usedRecently(rid, wk) {
    const from = keyOf(addDays(dateOf(wk), -21)), to = pend(wk);
    for (const w of Object.values(db.weeks)) for (const [sk, items] of Object.entries(w.slots || {})) { const dk = slotDate(sk); if (dk >= from && dk < to && items.some(it => it.rid === rid)) return true; }
    return false;
  }
  function lastUse(rid) {
    let best = null; const to = pend(ui.week);
    for (const w of Object.values(db.weeks)) for (const [sk, items] of Object.entries(w.slots || {})) { const dk = slotDate(sk); if (dk < to && (!best || dk > best) && items.some(it => it.rid === rid)) best = dk; }
    if (!best) return 'Jamais au menu';
    if (best >= ui.week) return 'Déjà dans ce menu';
    return 'Au menu il y a ' + plural(Math.max(1, Math.round(daysBetween(best, ui.week) / 7)), 'sem.', 'sem.');
  }
  function pickerSheet() {
    const p = ui.picker; const dk = slotDate(p.sk), m = slotMeal(p.sk);
    let h = '<div class="sheet-head"><div><small>' + dayName(dk) + ' ' + fmtShort(dateOf(dk)) + '</small><h3>' + (m === 'midi' ? 'Midi' : 'Soir') + '</h3></div><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>';
    if (!Object.keys(db.recipes).length) return h + '<p class="muted">Tu n\'as pas encore de recette.</p><button class="btn primary wide" data-act="pickerNewRecipe">+ Ajouter une recette</button>';
    h += '<div class="row-between"><span>Personnes</span>' + stepper(p.people, 'pickPeople') + '</div>';
    h += '<div class="search"><input type="search" data-in="pickQ" placeholder="Chercher une recette" value="' + esc(p.q) + '"></div>';
    h += '<div id="pick-tags">' + chips(p.tags, 'pickTag', filterTags()) + '</div>';
    h += '<button class="btn surprise wide" data-act="surprise">🎲 Surprends-moi</button>';
    h += '<div id="pick-list">' + pickerList() + '</div>';
    return h;
  }
  function pickerList() {
    const p = ui.picker;
    const list = filterRecipes(p.q, p.tags);
    let h = exclusionNote(list.length, lastHidden, 'toggleExcludedPick');
    if (p.suggest && db.recipes[p.suggest]) {
      const r = db.recipes[p.suggest];
      h += '<div class="suggest" style="--c:' + colOf(r) + '"><small>Et pourquoi pas…</small><div class="sg-emo">' + r.emoji + '</div><b>' + esc(r.title) + '</b><small>' + esc(metaLine(r)) + '</small>' +
        '<div class="btn-row"><button class="btn ghost" data-act="surprise">Une autre</button><button class="btn primary" data-act="pickRecipe" data-id="' + r.id + '">Ajouter</button></div></div>';
    }
    if (!list.length) return h + '<p class="muted center pad">Aucune recette ne correspond.</p>';
    return h + '<div class="rlist">' + list.map(r => '<button class="rcard" style="--c:' + colOf(r) + '" data-act="pickRecipe" data-id="' + r.id + '"><span class="emo">' + r.emoji + '</span><span class="rt"><b>' + (r.fav ? '⭐ ' : '') + (isExcluded(r) ? '⚠️ ' : '') + esc(r.title) + '</b><small>' + esc([metaLine(r), lastUse(r.id)].filter(Boolean).join('  ·  ')) + '</small></span><span class="plus">+</span></button>').join('') + '</div>';
  }
  A.addMeal = el => { ui.picker = { sk: el.dataset.slot, people: db.settings.people, q: '', tags: [], suggest: null, replace: null }; openSheet(pickerSheet); };
  A.pickPeople = el => { ui.picker.people = Math.max(1, Math.min(30, ui.picker.people + +el.dataset.d)); el.parentNode.querySelector('b').textContent = ui.picker.people; };
  A.pickTag = el => { const t = el.dataset.v, a = ui.picker.tags; ui.picker.tags = a.includes(t) ? a.filter(x => x !== t) : a.concat(t); if (ui.picker.tags.includes(t)) trackTag(t); el.classList.toggle('on', ui.picker.tags.includes(t)); ui.picker.suggest = null; $('#pick-list').innerHTML = pickerList(); };
  A.surprise = () => {
    const p = ui.picker;
    const list = filterRecipes(p.q, p.tags);
    if (!list.length) { toast('Aucune recette avec ces filtres'); return; }
    let pool = list.filter(r => !usedRecently(r.id, ui.week) && r.id !== p.suggest);
    if (!pool.length) pool = list.filter(r => r.id !== p.suggest);
    if (!pool.length) pool = list;
    p.suggest = pool[Math.floor(Math.random() * pool.length)].id;
    $('#pick-list').innerHTML = pickerList();
    const s = $('.sheet'); if (s) s.scrollTo({ top: $('#pick-list').offsetTop - 80, behavior: 'smooth' });
  };
  A.pickRecipe = el => {
    const p = ui.picker; const w = getWeek(ui.week, true);
    const arr = w.slots[p.sk] = w.slots[p.sk] || [];
    const item = { rid: el.dataset.id, people: p.people };
    if (p.replace != null) arr[p.replace] = item; else arr.push(item);
    save(); closeSheet(() => { rerender(); toast(db.recipes[item.rid].emoji + ' Ajouté au menu'); });
  };
  A.pickerNewRecipe = () => closeSheet(() => { go('#recettes'); setTimeout(A.addRecipe, 60); });
  function mealSheet() {
    const { sk, i } = ui.meal; const w = getWeek(ui.week); const it = w && w.slots[sk] && w.slots[sk][i];
    if (!it) return '<p>…</p>';
    const r = db.recipes[it.rid]; const m = slotMeal(sk);
    return '<div class="sheet-head"><div><small>' + dayName(slotDate(sk)) + ' · ' + (m === 'midi' ? 'Midi' : 'Soir') + '</small><h3>' + r.emoji + ' ' + esc(r.title) + '</h3></div><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>' +
      '<div class="row-between"><span>Personnes</span>' + stepper(it.people, 'mealPeople') + '</div>' +
      '<div class="sheet-menu"><button data-act="mealOpen">📖 Voir la recette</button><button data-act="mealCook">👩‍🍳 Mode cuisine</button>' + (slotDate(sk) <= keyOf(new Date()) ? '<button data-act="mealMade">✅ Je l\'ai cuisinée</button>' : '') + '<button data-act="mealReroll">🎲 Une autre idée</button><button data-act="mealReplace">🔄 Choisir une autre recette</button><button data-act="mealRemove" class="danger-text">Retirer du menu</button></div>';
  }
  const mealItem = () => getWeek(ui.week).slots[ui.meal.sk][ui.meal.i];
  A.mealMenu = el => { ui.meal = { sk: el.dataset.slot, i: +el.dataset.i }; openSheet(mealSheet); };
  A.mealMade = () => { const it = mealItem(); closeSheet(() => markMade(it.rid)); };
  A.mealPeople = el => { const it = mealItem(); it.people = Math.max(1, Math.min(30, it.people + +el.dataset.d)); save(); drawSheet(); rerender(); };
  A.mealOpen = () => { const it = mealItem(); ui.people[it.rid] = it.people; closeSheet(() => go('#recette-' + it.rid)); };
  A.mealCook = () => { const it = mealItem(); ui.people[it.rid] = it.people; ui.cook = null; closeSheet(() => go('#cuisine-' + it.rid)); };
  A.mealReplace = () => { const it = mealItem(); ui.picker = { sk: ui.meal.sk, people: it.people, q: '', tags: [], suggest: null, replace: ui.meal.i }; sheetFn = pickerSheet; drawSheet(); };
  A.mealRemove = () => { const w = getWeek(ui.week); w.slots[ui.meal.sk].splice(ui.meal.i, 1); if (!w.slots[ui.meal.sk].length) delete w.slots[ui.meal.sk]; save(); closeSheet(() => { rerender(); toast('Retiré du menu'); }); };

  // --- recettes ---
  A.filterTag = el => { const t = el.dataset.v; ui.tags = ui.tags.includes(t) ? ui.tags.filter(x => x !== t) : ui.tags.concat(t); if (ui.tags.includes(t)) trackTag(t); el.classList.toggle('on', ui.tags.includes(t)); const l = $('#rec-list'); if (l) l.innerHTML = recipeCards(); else rerender(); };
  A.addRecipe = () => openSheet(() => '<h3 class="sheet-title">Ajouter une recette</h3><div class="options">' +
    '<button data-act="addManual"><span>✍️</span><b>Saisir à la main</b><small>Une fiche simple à compléter</small></button>' +
    '<button data-act="addPaste"><span>📋</span><b>Coller une recette</b><small>Depuis un site, un message, une capture…</small></button>' +
    '<button data-act="addAI"><span>✨</span><b>Avec une IA</b><small>Une capture, un lien, ou « trouve-moi une blanquette »</small></button></div>');
  A.addManual = () => closeSheet(() => { ui.draft = newDraft(); go('#nouvelle'); });
  A.addPaste = () => { sheetFn = () => '<div class="sheet-head"><h3>Coller une recette</h3><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>' +
    '<p class="muted small">Copie le texte d\'une recette (site, message, notes…) et colle-le ici. Pour une capture d\'écran : appui long sur l\'image (ou Google Lens) → sélectionne le texte → Copier.</p>' +
    '<textarea id="paste-text" rows="10" placeholder="Colle ta recette ici…"></textarea><button class="btn primary wide" data-act="analyze">Analyser</button>'; drawSheet(); };
  A.addAI = () => { sheetFn = () => '<div class="sheet-head"><h3>Importer avec une IA</h3><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>' +
    '<ol class="howto"><li><b>Copie la consigne</b><button class="btn soft small" data-act="copyPrompt">📋 Copier la consigne</button></li>' +
    '<li><b>Colle-la dans ton IA</b> et ajoute à la suite ta recette : une capture, un lien, un texte, ou juste « une bonne blanquette pour 4 ».<div class="ai-links">' + AI_LINKS.map(([n, u]) => '<a href="' + u + '" target="_blank" rel="noopener">' + n + '</a>').join('') + '</div></li>' +
    '<li><b>Copie sa réponse</b> et colle-la ici :</li></ol>' +
    '<textarea id="paste-text" rows="7" placeholder="TITRE: …"></textarea><button class="btn primary wide" data-act="analyze">Importer</button>'; drawSheet(); };
  A.copyPrompt = async () => { try { await navigator.clipboard.writeText(aiPrompt()); toast('Consigne copiée ✓'); } catch (e) { toast('Copie impossible'); } };
  A.analyze = () => {
    const t = $('#paste-text').value;
    if (!t.trim()) { toast('Colle d\'abord une recette'); return; }
    const p = PM.parseRecipe(t);
    if (!p.title && !p.ingredients.length) { toast('Je n\'ai pas reconnu de recette'); return; }
    closeSheet(() => { ui.draft = draftFromParsed(p); go('#nouvelle'); });
  };
  A.detPeople = el => { const id = el.dataset.id; ui.people[id] = Math.max(1, Math.min(30, (ui.people[id] || db.settings.people) + +el.dataset.d)); rerender(); };
  A.cook = el => { ui.cook = null; go('#cuisine-' + el.dataset.id); };
  A.toMenu = el => {
    const id = el.dataset.id;
    const ds = pdates(ui.week), today = keyOf(new Date());
    ui.toMenu = { id, dk: ds.includes(today) ? today : ds[0], meal: 'soir', people: ui.people[id] || db.settings.people };
    openSheet(toMenuSheet);
  };
  function toMenuSheet() {
    const t = ui.toMenu;
    return '<h3 class="sheet-title">Ajouter au menu</h3>' + weekNav(true, true).replace(/weekMove/g, 'tmWeek') +
      '<div class="days" style="--n:' + Math.min(7, plen(ui.week)) + '">' + pdates(ui.week).map(dk => '<button class="day-chip' + (dk === t.dk ? ' on' : '') + '" data-act="tmDay" data-v="' + dk + '"><small>' + dayName(dk).slice(0, 3) + '</small><b>' + dateOf(dk).getDate() + '</b></button>').join('') + '</div>' +
      '<div class="seg">' + MEALS.map(([m, l]) => '<button class="' + (t.meal === m ? 'on' : '') + '" data-act="tmMeal" data-v="' + m + '">' + l + '</button>').join('') + '</div>' +
      '<div class="row-between"><span>Personnes</span>' + stepper(t.people, 'tmPeople') + '</div>' +
      '<button class="btn primary wide" data-act="tmAdd">Ajouter</button>';
  }
  A.tmWeek = el => { ui.week = +el.dataset.d > 0 ? nextPeriod(ui.week) : prevPeriod(ui.week); if (!pdates(ui.week).includes(ui.toMenu.dk)) ui.toMenu.dk = pdates(ui.week)[0]; drawSheet(); };
  A.tmDay = el => { ui.toMenu.dk = el.dataset.v; drawSheet(); };
  A.tmMeal = el => { ui.toMenu.meal = el.dataset.v; drawSheet(); };
  A.tmPeople = el => { ui.toMenu.people = Math.max(1, Math.min(30, ui.toMenu.people + +el.dataset.d)); drawSheet(); };
  A.tmAdd = () => {
    const t = ui.toMenu; const w = getWeek(ui.week, true); const sk = slotKey(t.dk, t.meal);
    (w.slots[sk] = w.slots[sk] || []).push({ rid: t.id, people: t.people }); save();
    closeSheet(() => toast('📅 Ajouté : ' + dayName(t.dk).toLowerCase() + ' ' + (t.meal === 'midi' ? 'midi' : 'soir')));
  };
  A.share = el => {
    const id = el.dataset.id;
    openSheet(() => '<h3 class="sheet-title">Partager la recette</h3><div class="options">' +
      '<button data-act="shareLink" data-id="' + id + '"><span>🔗</span><b>Lien Popote &amp; Mijote</b><small>Ton ami l\'ajoute à son appli en un geste</small></button>' +
      '<button data-act="shareText" data-id="' + id + '"><span>📝</span><b>Texte de la recette</b><small>Lisible par tout le monde</small></button>' +
      (ONLINE && !String(id).startsWith('c') ? '<button data-act="shareCommunity" data-id="' + id + '"><span>🌍</span><b>Proposer à la communauté</b><small>Visible par tous après validation</small></button>' : '') + '</div>');
  };
  A.shareLink = async el => {
    const r = db.recipes[el.dataset.id];
    const url = appUrl() + '#r=' + await encodeRecipe(r);
    closeSheet(() => shareOrCopy({ title: r.title, text: r.emoji + ' ' + r.title + ' — une recette à ajouter dans Popote & Mijote :', url }, 'Lien copié ✓'));
  };
  A.shareText = el => {
    const r = db.recipes[el.dataset.id]; const n = ui.people[r.id] || r.servings;
    closeSheet(() => shareOrCopy({ title: r.title, text: PM.recipeToText(r, n) }, 'Recette copiée ✓'));
  };
  A.importAdd = () => {
    const r = clone(ui.imp.recipe); r.id = uid(); r.created = Date.now();
    db.recipes[r.id] = r; save(); ui.imp = null; toast('Recette ajoutée 🎉'); go('#recette-' + r.id);
  };

  // --- éditeur ---
  A.pickEmoji = () => openSheet(() => '<h3 class="sheet-title">Choisis un emoji</h3><div class="emoji-grid">' + EMOJIS.map(e => '<button data-act="setEmoji" data-v="' + e + '">' + e + '</button>').join('') + '</div>');
  A.setEmoji = el => { ui.draft.emoji = el.dataset.v; ui.draft.emojiManual = true; closeSheet(rerender); };
  A.dColor = el => { ui.draft.color = el.dataset.v; rerender(); };
  A.dServ = el => { ui.draft.servings = Math.max(1, Math.min(30, ui.draft.servings + +el.dataset.d)); ui.draft.servingsUnknown = false; rerender(); };
  A.dEquip = el => { const d = ui.draft, x = el.dataset.v; d.equip = d.equip || []; const i = d.equip.findIndex(g => g.includes(x)); if (i > -1) d.equip.splice(i, 1); else d.equip.push([x]); rerender(); };
  A.dTag = el => { const t = el.dataset.v, d = ui.draft; d.tags = d.tags.includes(t) ? d.tags.filter(x => x !== t) : d.tags.concat(t); el.classList.toggle('on'); };
  A.ingAdd = () => { ui.draft.ings.push(blankIng()); rerender(); const ins = document.querySelectorAll('#ings .ing-row .q'); if (ins.length) ins[ins.length - 1].focus(); };
  A.ingDel = el => { ui.draft.ings.splice(+el.dataset.i, 1); if (!ui.draft.ings.length) ui.draft.ings.push(blankIng()); rerender(); };
  A.saveDraft = () => {
    const d = ui.draft;
    if (!d.title.trim()) { toast('Donne un nom à ta recette'); const t = $('.title-in'); if (t) t.focus(); return; }
    const n = d.servings || 1;
    const id = d.id || uid();
    const old = db.recipes[id] || {};
    db.recipes[id] = {
      id, title: d.title.trim(), emoji: d.emoji, color: d.color, servings: n,
      time: parseInt(d.time, 10) || null, tags: d.tags.filter(t => db.tags.includes(t)),
      ingredients: d.ings.filter(i => i.name.trim()).map(i => { const q = PM.parseNumber(i.qty); return { qty: q != null && !isNaN(q) ? q / n : null, unit: i.unit, name: i.name.trim(), note: i.note || '', cat: i.cat || PM.categorize(i.name) }; }),
      steps: d.steps.split('\n').map(s => s.replace(/^\s*(\d+\s*[.)\-:]|[-•*])\s*/, '').trim()).filter(Boolean),
      notes: d.notes.trim(), created: old.created || Date.now(), updated: Date.now(),
    };
    if ((d.equip || []).length) db.recipes[id].equip = d.equip;
    if (old.fav) db.recipes[id].fav = true;
    if (old.catalogUpdated) db.recipes[id].catalogUpdated = old.catalogUpdated;
    save(); ui.draft = null; toast(d.id ? 'Recette mise à jour ✓' : 'Recette enregistrée 🎉');
    location.replace('#recette-' + id);
  };
  A.delRecipe = () => {
    const d = ui.draft;
    confirmSheet('Supprimer « ' + d.title + ' » ?', 'Elle sera aussi retirée de tes menus.', 'Supprimer', () => {
      const old = db.recipes[d.id]; db.settings.catalogDismissed = db.settings.catalogDismissed || {}; db.settings.catalogDismissed[d.id] = Math.max(old.updated || 0, old.catalogUpdated || 0, Date.now());
      delete db.recipes[d.id];
      for (const w of Object.values(db.weeks)) for (const k of Object.keys(w.slots || {})) { w.slots[k] = w.slots[k].filter(it => it.rid !== d.id); if (!w.slots[k].length) delete w.slots[k]; }
      save(); ui.draft = null; toast('Recette supprimée'); location.replace('#recettes');
    }, true);
  };

  // --- cuisine ---
  A.cookPeople = el => { ui.cook.people = Math.max(1, Math.min(30, ui.cook.people + +el.dataset.d)); rerender(); };
  A.cookIng = el => { const k = el.dataset.i; ui.cook.ing[k] = !ui.cook.ing[k]; el.classList.toggle('done'); };
  A.cookStep = el => { const k = el.dataset.i; ui.cook.step[k] = !ui.cook.step[k]; rerender(); const cur = $('.cook-steps .current'); if (cur && ui.cook.step[k]) cur.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  A.cookExit = () => { const id = ui.cook && ui.cook.id; ui.cook = null; if (ui.nav > 0) history.back(); else go(id ? '#recette-' + id : '#semaine'); };

  // --- courses ---
  A.check = el => { const w = getWeek(ui.week, true); const k = el.dataset.key; if (w.checked[k]) delete w.checked[k]; else w.checked[k] = 1; save(); rerender(); };
  A.checkExtra = (el, e) => { if (e.target.closest('[data-act="delExtra"]')) return; const w = getWeek(ui.week, true); const x = w.extras[+el.dataset.i]; x.done = !x.done; save(); rerender(); };
  A.delExtra = el => { const w = getWeek(ui.week, true); w.extras.splice(+el.dataset.i, 1); save(); rerender(); };
  A.uncheckAll = () => { const w = getWeek(ui.week, true); w.checked = {}; w.extras.forEach(e => { e.done = false; }); save(); rerender(); };
  A.pantryToList = el => { const w = getWeek(ui.week, true); w.extras.push({ text: el.dataset.v, done: false }); save(); rerender(); toast('Ajouté aux courses'); };
  A.shareList = () => { const list = PM.buildShoppingList(weekEntries(ui.week), db.pantry); shareOrCopy({ title: 'Liste de courses', text: listText(list, getWeek(ui.week)) }, 'Liste copiée ✓'); };
  A.itemMenu = el => {
    const key = el.dataset.key;
    const list = PM.buildShoppingList(weekEntries(ui.week), db.pantry);
    let item; for (const g of list.groups) for (const i of g.items) if (i.key === key) item = i;
    if (!item) return;
    openSheet(() => '<h3 class="sheet-title">' + esc(item.name) + '</h3><p class="muted small">Utilisé dans : ' + esc(item.recipes.join(', ')) + '</p><div class="sheet-menu"><button data-act="toPantry" data-v="' + esc(item.name) + '">🏠 J\'en ai toujours (ranger au placard)</button></div>');
  };
  A.toPantry = el => { db.pantry.push(el.dataset.v); save(); closeSheet(() => { rerender(); toast('Rangé dans ton placard'); }); };

  // --- plus ---
  A.defPeople = el => { db.settings.people = Math.max(1, Math.min(30, db.settings.people + +el.dataset.d)); save(); rerender(); };
  A.pantryDel = el => { db.pantry.splice(+el.dataset.i, 1); save(); rerender(); };
  A.tagDel = el => { const t = db.tags[+el.dataset.i]; confirmSheet('Supprimer le tag « ' + t + ' » ?', 'Il sera retiré des recettes qui l\'utilisent.', 'Supprimer', () => { db.tags = db.tags.filter(x => x !== t); for (const r of Object.values(db.recipes)) r.tags = (r.tags || []).filter(x => x !== t); save(); rerender(); }, true); };
  A.histView = el => { ui.week = el.dataset.k; go('#semaine'); };
  A.histReuse = el => {
    const src = el.dataset.k; let target = currentPeriod(); if (target === src) target = nextPeriod(src);
    const has = weekEntries(target).length;
    confirmSheet('Réutiliser ce menu ?', 'Il sera copié dans le menu ' + weekLabel(target) + ', jour après jour.' + (has ? ' Les repas déjà prévus dans ce menu seront remplacés.' : ''), 'Copier', () => {
      const w = getWeek(target, true); const sd = pdates(src), td = pdates(target), slots = {};
      for (const [sk, items] of Object.entries(db.weeks[src].slots)) { const i = sd.indexOf(slotDate(sk)); if (i > -1 && i < td.length) slots[slotKey(td[i], slotMeal(sk))] = clone(items); }
      w.slots = slots; w.checked = {}; save(); ui.week = target; go('#semaine'); toast('Menu copié ✓');
    });
  };
  A.exportData = async () => {
    const data = JSON.stringify(db, null, 1);
    const name = 'popote-mijote-' + keyOf(new Date()) + '.json';
    const file = new File([data], name, { type: 'application/json' });
    db.settings.lastExport = Date.now(); save();
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Sauvegarde Popote & Mijote' }); rerender(); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('Sauvegarde téléchargée ✓'); rerender();
  };


  // ================= MENU ALÉATOIRE =================
  const PASTA_RE = /(^|[^a-z])(pates?|spaghetti|tagliatelle|penne|fusilli|farfalle|macaroni|coquillette|lasagne|tortellini|ravioli|cannelloni|gnocchi|linguine|rigatoni|orecchiette|crozet|casarecce)/;
  function isPasta(r) {
    const t = s => { const f = PM.fold(s); return PASTA_RE.test(f) && !/pates? (brisee|feuilletee|a pizza|a brioche|sablee|a tarte)|pate de curry|pate a tartiner/.test(f); };
    return t(r.title) || (r.ingredients || []).some(i => t(i.name));
  }
  const isQuick = r => (r.time && r.time <= 30) || (r.tags || []).includes('Rapide');
  const FISH_RE = /(^|[^a-z])(poisson|saumon|cabillaud|thon|sardine|anchois|colin|lieu|merlu|truite|dorade|maquereau|haddock|morue|crevette|moule|calamar|saint-jacques|surimi|gambas)/;
  const rType = r => {
    const t = r.tags || []; if (t.includes('Poisson')) return 'poisson'; if (t.includes('Viande')) return 'viande'; if (t.includes('Végé')) return 'vege';
    const ings = r.ingredients || []; if (!ings.length) return 'autre';
    if (ings.some(i => FISH_RE.test(PM.fold(i.name)))) return 'poisson';
    if (ings.some(i => i.cat === 'vp')) return 'viande';
    return (t.includes('Dessert') || t.includes('Apéro')) ? 'autre' : 'vege';
  };
  function rndOpts() { const s = db.settings; return { quick: s.rndQuick !== false, kids: !!s.rndKids }; }
  function weekIds(wk, skipSk, skipI) {
    const w = db.weeks[wk]; const ids = [];
    if (w) for (const [sk, items] of Object.entries(w.slots)) items.forEach((it, i) => { if (!(sk === skipSk && i === skipI)) ids.push(it.rid); });
    return ids;
  }
  function pickRandom(sk, opts, exclude, skipI) {
    const weekday = wIdx(dateOf(slotDate(sk))) < 5;
    const ids = weekIds(ui.week, sk, skipI);
    const inWeek = new Set(ids);
    const recs = ids.map(id => db.recipes[id]).filter(Boolean);
    const pastaCount = recs.filter(isPasta).length;
    const types = {}; for (const r of recs) types[rType(r)] = (types[rType(r)] || 0) + 1;
    const festive = [10, 11].includes(dateOf(ui.week).getMonth()) || [10, 11].includes(addDays(dateOf(ui.week), plen(ui.week) - 1).getMonth());
    let pool = recipeList().filter(r => !isExcluded(r) && !(r.tags || []).some(t => t === 'Dessert' || t === 'Apéro') && (festive || !(r.tags || []).includes('Noël')) && !(exclude && exclude.has(r.id)) && (r.ingredients || []).length);
    if (opts.kids) { const k = pool.filter(r => (r.tags || []).includes('Enfants')); if (k.length) pool = k; }
    const quickOk = r => !weekday || !opts.quick || isQuick(r);
    const rules = [
      r => !inWeek.has(r.id) && !usedRecently(r.id, ui.week) && quickOk(r) && !(isPasta(r) && pastaCount >= 1),
      r => !inWeek.has(r.id) && quickOk(r) && !(isPasta(r) && pastaCount >= 1),
      r => !inWeek.has(r.id) && quickOk(r),
      r => !inWeek.has(r.id),
      () => true,
    ];
    for (const rule of rules) {
      const cand = pool.filter(rule);
      if (!cand.length) continue;
      const month = dateOf(ui.week).getMonth(); const winter = month >= 9 || month <= 2;
      const season = r => { const t = r.tags || []; return (winter && t.includes('Été') && !t.includes('Hiver')) || (!winter && t.includes('Hiver') && !t.includes('Été')) ? .3 : 1; };
      const wts = cand.map(r => (r.fav ? 3 : 1) * (1 + .8 * likeScore(r)) * season(r) * ((r.tags || []).includes('Soupe') ? .6 : 1) / (1 + (types[rType(r)] || 0)));
      let x = Math.random() * wts.reduce((a, b) => a + b, 0);
      for (let i = 0; i < cand.length; i++) { x -= wts[i]; if (x <= 0) return cand[i]; }
      return cand[cand.length - 1];
    }
    return null;
  }
  function slotState(sk) { const w = db.weeks[ui.week]; const items = (w && w.slots[sk]) || []; if (!items.length) return 'vide'; return items.every(it => it.rnd) ? 'rnd' : 'prevu'; }
  A.randomMenu = () => {
    const saved = db.settings.rndSlots || ['0-soir', '1-soir', '2-soir', '3-soir', '4-soir', '5-midi', '5-soir', '6-midi', '6-soir'];
    const all = []; for (const dk of pdates(ui.week)) for (const [m] of MEALS) all.push(slotKey(dk, m));
    ui.rnd = { slots: all.filter(sk => saved.includes(wIdx(dateOf(slotDate(sk))) + '-' + slotMeal(sk)) && slotState(sk) !== 'prevu'), people: db.settings.people };
    openSheet(randomSheet);
  };
  A.weekRandom = () => closeSheet(() => setTimeout(A.randomMenu, 30));
  function randomSheet() {
    const r = ui.rnd; const o = rndOpts();
    let h = '<div class="sheet-head"><div><small>Menu ' + weekLabel(ui.week) + '</small><h3>🎲 Menu aléatoire</h3></div><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>';
    h += '<p class="muted small">Choisis les repas à proposer. Ce que tu as déjà prévu est gardé.</p><div class="rnd-grid">';
    for (const dk of pdates(ui.week)) {
      h += '<div class="rnd-row"><span><b>' + dayName(dk).slice(0, 3) + '</b> ' + dateOf(dk).getDate() + '</span>';
      for (const [m, l] of MEALS) {
        const sk = slotKey(dk, m); const st = slotState(sk);
        h += st === 'prevu' ? '<span class="rnd-chip done">✓ prévu</span>' : '<button class="rnd-chip' + (r.slots.includes(sk) ? ' on' : '') + '" data-act="rndSlot" data-v="' + sk + '">' + l + (st === 'rnd' ? ' 🎲' : '') + '</button>';
      }
      h += '</div>';
    }
    h += '</div><div class="rnd-quick"><button class="link" data-act="rndPreset" data-v="soirs">Tous les soirs</button><button class="link" data-act="rndPreset" data-v="tout">Tout</button><button class="link" data-act="rndPreset" data-v="rien">Rien</button></div>';
    h += '<div class="toggles"><button class="toggle' + (o.quick ? ' on' : '') + '" data-act="rndToggle" data-v="rndQuick"><span>⚡ Plats rapides en semaine</span><i></i></button>' +
      '<button class="toggle' + (o.kids ? ' on' : '') + '" data-act="rndToggle" data-v="rndKids"><span>🧒 Spécial enfants</span><i></i></button></div>';
    h += '<div class="row-between"><span>Personnes par repas</span>' + stepper(r.people, 'rndPeople') + '</div>';
    h += '<button class="btn primary wide big" data-act="rndGo">' + (r.slots.length ? 'Proposer ' + plural(r.slots.length, 'repas', 'repas') : 'Choisis au moins un repas') + '</button>';
    return h;
  }
  A.rndSlot = el => { const sk = el.dataset.v, a = ui.rnd.slots; ui.rnd.slots = a.includes(sk) ? a.filter(x => x !== sk) : a.concat(sk); drawSheet(); };
  A.rndPreset = el => {
    const all = []; for (const dk of pdates(ui.week)) for (const [m] of MEALS) all.push(slotKey(dk, m));
    const v = el.dataset.v; ui.rnd.slots = (v === 'rien' ? [] : all.filter(sk => v === 'tout' || slotMeal(sk) === 'soir')).filter(sk => slotState(sk) !== 'prevu'); drawSheet();
  };
  A.rndToggle = el => { const k = el.dataset.v; db.settings[k] = k === 'rndQuick' ? !(db.settings[k] !== false) : !db.settings[k]; save(); drawSheet(); };
  A.rndPeople = el => { ui.rnd.people = Math.max(1, Math.min(30, ui.rnd.people + +el.dataset.d)); drawSheet(); };
  A.rndGo = () => {
    const r = ui.rnd; if (!r.slots.length) return;
    const order = []; for (const dk of pdates(ui.week)) for (const [m] of MEALS) if (r.slots.includes(slotKey(dk, m))) order.push(slotKey(dk, m));
    const w = getWeek(ui.week, true); const opts = rndOpts();
    for (const sk of order) { if (w.slots[sk] && w.slots[sk].every(it => it.rnd)) delete w.slots[sk]; }
    let n = 0;
    for (const sk of order) { const rec = pickRandom(sk, opts); if (rec) { (w.slots[sk] = w.slots[sk] || []).push({ rid: rec.id, people: r.people, rnd: true }); n++; } }
    db.settings.rndSlots = [...new Set(order.map(sk => wIdx(dateOf(slotDate(sk))) + '-' + slotMeal(sk)))];
    save(); closeSheet(() => { rerender(); toast(n ? '🎲 ' + plural(n, 'repas proposé', 'repas proposés') + ' · touche un plat pour le changer' : 'Pas assez de recettes'); });
  };
  A.mealReroll = () => {
    const it = mealItem(); const rec = pickRandom(ui.meal.sk, rndOpts(), new Set([it.rid]), ui.meal.i);
    if (!rec) { toast('Pas d\'autre idée avec ces critères'); return; }
    it.rid = rec.id; it.rnd = true; save(); drawSheet(); rerender(); toast(rec.emoji + ' ' + rec.title);
  };

  // ================= JOURS DU MENU =================
  const WD_LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  function menuTypeLabel(st, len) { return len === 7 ? 'Du ' + WD_LONG[st] + ' au ' + WD_LONG[(st + 6) % 7] : len === 1 ? 'Le ' + WD_LONG[st] + ' (1 jour)' : 'À partir du ' + WD_LONG[st] + ', sur ' + len + ' jours' + (len > 7 ? ' (les menus s\'enchaînent)' : ''); }
  function rangeText(start, len) {
    const a = dateOf(start), b = addDays(a, len - 1), f = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return len === 1 ? 'Le ' + f(a) : 'Du ' + f(a) + ' au ' + f(b);
  }
  function clearVirtual() { for (const k of Object.keys(vlen)) delete vlen[k]; }
  function perLost() { // repas du menu actuel qui sortiraient des nouvelles dates
    const w = db.weeks[ui.week], p = ui.per; if (!w) return 0;
    const e = keyOf(addDays(dateOf(p.start), p.len)); let n = 0;
    for (const [sk, items] of Object.entries(w.slots)) { const dk = slotDate(sk); if (dk < p.start || dk >= e) n += items.length; }
    return n;
  }
  A.periodEdit = () => {
    ui.per = { start: ui.week, len: plen(ui.week), def: false };
    openSheet(periodSheet);
    setTimeout(() => { const c = $('.per-days .on'); if (c) c.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 60);
  };
  function periodSheet() {
    const p = ui.per, base = dateOf(ui.week), e = keyOf(addDays(dateOf(p.start), p.len)), today = keyOf(new Date());
    let h = '<div class="sheet-head"><div><small>Ce menu</small><h3>📅 Les jours du menu</h3></div><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>';
    h += '<p class="label">Premier jour</p><div class="per-days">';
    for (let i = -7; i <= 13; i++) {
      const dk = keyOf(addDays(base, i));
      h += '<button class="day-chip' + (dk === p.start ? ' on' : dk > p.start && dk < e ? ' in' : '') + (dk === today ? ' today' : '') + '" data-act="perStart" data-v="' + dk + '"><small>' + dayName(dk).slice(0, 3) + '</small><b>' + dateOf(dk).getDate() + '</b></button>';
    }
    h += '</div><div class="row-between"><span>Nombre de jours</span>' + stepper(p.len, 'perLen') + '</div>';
    h += '<p class="per-sum">' + rangeText(p.start, p.len) + '</p>';
    const lost = perLost();
    if (lost) h += '<p class="per-warn">⚠️ ' + plural(lost, 'repas déjà prévu', 'repas déjà prévus') + ' en dehors de ces dates ' + (lost > 1 ? 'seront retirés' : 'sera retiré') + '.</p>';
    h += '<div class="toggles"><button class="toggle' + (p.def ? ' on' : '') + '" data-act="perDef"><span>En faire mon menu type<br><small class="muted">' + menuTypeLabel(wIdx(dateOf(p.start)), p.len) + ' pour les prochains menus</small></span><i></i></button></div>';
    h += '<button class="btn primary wide big" data-act="perSave">Valider</button>';
    return h;
  }
  A.perStart = el => { ui.per.start = el.dataset.v; const sc = $('.per-days') ? $('.per-days').scrollLeft : 0; drawSheet(); const d = $('.per-days'); if (d) d.scrollLeft = sc; };
  A.perLen = el => { ui.per.len = Math.max(1, Math.min(14, ui.per.len + +el.dataset.d)); const sc = $('.per-days') ? $('.per-days').scrollLeft : 0; drawSheet(); const d = $('.per-days'); if (d) d.scrollLeft = sc; };
  A.perDef = () => { ui.per.def = !ui.per.def; const sc = $('.per-days') ? $('.per-days').scrollLeft : 0; drawSheet(); const d = $('.per-days'); if (d) d.scrollLeft = sc; };
  A.perSave = () => {
    const p = ui.per, old = ui.week, start = p.start, end = keyOf(addDays(dateOf(start), p.len));
    const src = db.weeks[old];
    const nw = { len: p.len, slots: {}, checked: src ? src.checked || {} : {}, extras: src ? (src.extras || []).slice() : [] };
    const take = (w, keep) => { // déplace dans le nouveau menu les repas compris dans ses dates
      for (const [sk, items] of Object.entries(w.slots || {})) {
        const dk = slotDate(sk);
        if (dk >= start && dk < end) { nw.slots[sk] = (nw.slots[sk] || []).concat(items); delete w.slots[sk]; }
        else if (!keep) delete w.slots[sk];
      }
    };
    if (src) { take(src, false); delete db.weeks[old]; }
    for (const k of storedKeys()) { // les menus voisins qui chevauchent sont raccourcis, jamais vidés de leurs repas
      const w = db.weeks[k], ke = pend(k);
      if (ke <= start || k >= end) continue;
      take(w, true);
      for (const x of w.extras || []) if (!nw.extras.includes(x)) nw.extras.push(x);
      delete db.weeks[k];
      if (k < start) db.weeks[k] = Object.assign(w, { len: daysBetween(k, start) });
      if (ke > end) { const rest = Object.assign({}, w, { len: daysBetween(end, ke), slots: {} }); for (const [sk, items] of Object.entries(w.slots)) if (slotDate(sk) >= end) { rest.slots[sk] = items; if (k < start) delete w.slots[sk]; } db.weeks[end] = rest; }
    }
    db.weeks[start] = nw;
    if (p.def) { db.settings.menuStart = wIdx(dateOf(start)); db.settings.menuLen = p.len; }
    clearVirtual(); ui.week = start; save();
    closeSheet(() => { rerender(); toast('📅 ' + rangeText(start, p.len)); });
  };
  A.menuDefaults = () => { ui.mdef = { st: defStart(), len: defLen() }; openSheet(menuDefaultsSheet); };
  function menuDefaultsSheet() {
    const m = ui.mdef;
    return '<div class="sheet-head"><div><small>Pour tes prochains menus</small><h3>📅 Mon menu type</h3></div><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>' +
      '<p class="label">Mon menu commence le</p><div class="days">' + DAYS.map((d, i) => '<button class="day-chip' + (i === m.st ? ' on' : '') + '" data-act="mdefStart" data-v="' + i + '"><b>' + d.slice(0, 2) + '</b></button>').join('') + '</div>' +
      '<div class="row-between"><span>Nombre de jours</span>' + stepper(m.len, 'mdefLen') + '</div>' +
      '<p class="per-sum">' + menuTypeLabel(m.st, m.len) + '</p>' +
      '<p class="muted small">Les menus déjà commencés ne changent pas. Tu peux toujours ajuster les jours d\'un menu en touchant ses dates dans l\'onglet Semaine.</p>' +
      '<button class="btn primary wide big" data-act="mdefSave">Enregistrer</button>';
  }
  A.mdefStart = el => { ui.mdef.st = +el.dataset.v; drawSheet(); };
  A.mdefLen = el => { ui.mdef.len = Math.max(1, Math.min(14, ui.mdef.len + +el.dataset.d)); drawSheet(); };
  A.mdefSave = () => { db.settings.menuStart = ui.mdef.st; db.settings.menuLen = ui.mdef.len; clearVirtual(); if (!db.weeks[ui.week] || !weekEntries(ui.week).length) ui.week = currentPeriod(); save(); closeSheet(() => { rerender(); toast('Menu type enregistré ✓'); }); };

  // ================= PARTAGE DU MENU =================
  function menuText() {
    const w = db.weeks[ui.week];
    const L = ['🍽️ Menu ' + weekLabel(ui.week)];
    for (const dk of pdates(ui.week)) {
      const lines = [];
      for (const [m, l] of MEALS) {
        const items = ((w && w.slots[slotKey(dk, m)]) || []).map(it => db.recipes[it.rid]).filter(Boolean);
        if (items.length) lines.push('   ' + l + ' : ' + items.map(r => r.emoji + ' ' + r.title).join(' + '));
      }
      if (lines.length) { L.push('', dayName(dk) + ' ' + fmtShort(dateOf(dk))); L.push(...lines); }
    }
    return L.join('\n');
  }
  A.weekShare = () => closeSheet(() => setTimeout(A.shareMenuOpen, 30));

  // ================= FAVORIS =================
  A.toggleFav = el => { const r = db.recipes[el.dataset.id]; r.fav = !r.fav; r.updated = Date.now(); save(); rerender(); toast(r.fav ? '⭐ Ajoutée aux favoris' : 'Retirée des favoris'); };

  // ================= MINUTEURS =================
  function stepMinutes(s) {
    const f = PM.fold(s); let m;
    if ((m = f.match(/(\d+)\s*h(?:eures?)?(?:\s*(\d{1,2}))?(?![a-z])/))) return +m[1] * 60 + (m[2] ? +m[2] : 0);
    if ((m = f.match(/(\d+)\s*(?:a|-|ou)\s*(\d+)\s*(?:min|mn)/))) return +m[2];
    if ((m = f.match(/(\d+)\s*(?:min|mn)/))) return +m[1];
    return null;
  }
  function timerBtn(s, k) { const n = stepMinutes(s); return n && n <= 600 ? '<button class="timer-btn" data-act="startTimer" data-min="' + n + '" data-label="Étape ' + (k + 1) + '">⏱ Lancer ' + fmtTime(n) + '</button>' : ''; }
  const timers = []; let actx = null, ringT = null;
  const tbar = document.createElement('div'); tbar.id = 'timerbar'; document.body.appendChild(tbar);
  const mmss = t => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(s); };
  function beep() {
    try {
      const t0 = actx.currentTime;
      [0, .3, .6].forEach(dt => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.25, t0 + dt); g.gain.exponentialRampToValueAtTime(.001, t0 + dt + .25); o.connect(g).connect(actx.destination); o.start(t0 + dt); o.stop(t0 + dt + .26); });
    } catch (e) { }
  }
  function ring(t) {
    toast('⏰ ' + t.label + ' : c\'est prêt !');
    try { if (navigator.vibrate) navigator.vibrate([500, 250, 500, 250, 500]); } catch (e) { }
    if (!ringT) { let n = 0; beep(); ringT = setInterval(() => { if (++n > 40 || !timers.some(x => x.done)) { clearInterval(ringT); ringT = null; return; } beep(); }, 1500); }
  }
  function drawTimers() {
    if (!timers.length) { tbar.className = ''; tbar.innerHTML = ''; document.body.classList.remove('has-timers'); return; }
    document.body.classList.add('has-timers'); tbar.className = 'on';
    tbar.innerHTML = timers.map(t => { const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000)); return '<div class="tm' + (t.done ? ' ring' : '') + '"><span class="tl">⏱ ' + esc(t.label) + '</span><b>' + (t.done ? 'Prêt !' : mmss(left)) + '</b><button data-act="stopTimer" data-id="' + t.id + '">' + (t.done ? 'OK' : 'Annuler') + '</button></div>'; }).join('');
  }
  setInterval(() => { if (!timers.length) return; for (const t of timers) if (!t.done && Date.now() >= t.end) { t.done = true; ring(t); } drawTimers(); }, 1000);
  A.startTimer = el => {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) { }
    const r = ui.cook && db.recipes[ui.cook.id];
    timers.push({ id: uid(), label: el.dataset.label + (r ? ' · ' + r.title : ''), end: Date.now() + +el.dataset.min * 60000, done: false });
    drawTimers(); toast('⏱ Minuteur lancé : ' + fmtTime(+el.dataset.min));
  };
  A.stopTimer = el => { const i = timers.findIndex(t => t.id === el.dataset.id); if (i > -1) timers.splice(i, 1); drawTimers(); };


  // ================= SERVEUR (Firebase, appelé en direct, sans bibliothèque) =================
  const CFG = window.PM_CONFIG || {};
  const ONLINE = !!(CFG.apiKey && CFG.projectId);
  const FS = 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents';
  const SKEY = 'popote-mijote-session';
  let sess = (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch (e) { return {}; } })();
  const saveSess = () => { try { localStorage.setItem(SKEY, JSON.stringify(sess)); } catch (e) { } };
  const isAdmin = () => !!(ONLINE && sess.admin && sess.admin.refreshToken);
  async function authPost(url, body, form) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? body : JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || 'connexion');
    return j;
  }
  async function idToken(kind) {
    const s = sess[kind];
    if (s && s.idToken && s.exp > Date.now() + 60000) return s.idToken;
    if (s && s.refreshToken) {
      const j = await authPost('https://securetoken.googleapis.com/v1/token?key=' + CFG.apiKey, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken), true);
      s.idToken = j.id_token; s.refreshToken = j.refresh_token; s.exp = Date.now() + (+j.expires_in) * 1000; saveSess(); return s.idToken;
    }
    if (kind === 'anon') {
      const j = await authPost('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CFG.apiKey, { returnSecureToken: true });
      sess.anon = { idToken: j.idToken, refreshToken: j.refreshToken, uid: j.localId, exp: Date.now() + (+j.expiresIn) * 1000 }; saveSess(); return j.idToken;
    }
    throw new Error('connexion admin requise');
  }
  async function adminLogin(email, password) {
    const j = await authPost('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CFG.apiKey, { email, password, returnSecureToken: true });
    sess.admin = { email, idToken: j.idToken, refreshToken: j.refreshToken, uid: j.localId, exp: Date.now() + (+j.expiresIn) * 1000 }; saveSess();
  }
  const fv = v => typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : (v && typeof v === 'object') ? { mapValue: { fields: toFields(v) } } : { stringValue: String(v == null ? '' : v) };
  const toFields = o => { const f = {}; for (const k in o) f[k] = fv(o[k]); return f; };
  const fromVal = v => 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? fromFields(v.mapValue.fields) : null;
  const fromFields = f => { const o = {}; for (const [k, v] of Object.entries(f || {})) o[k] = fromVal(v); return o; };
  const fromDoc = d => Object.assign(fromFields(d.fields), { _id: d.name.split('/').pop() });
  async function fsReq(method, path, body, auth) {
    const h = { 'Content-Type': 'application/json' };
    if (auth) h.Authorization = 'Bearer ' + await idToken(auth);
    const r = await fetch(FS + path + (path.includes('?') ? '&' : '?') + 'key=' + CFG.apiKey, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 403 ? 'accès refusé' : (j.error && j.error.message) || ('erreur ' + r.status));
    return j;
  }
  async function listAll(coll, auth) {
    let out = [], tok = '';
    do { const j = await fsReq('GET', '/' + coll + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), null, auth); if (!j) break; out = out.concat((j.documents || []).map(fromDoc)); tok = j.nextPageToken; } while (tok);
    return out;
  }
  async function queryStatus(coll, status, auth) {
    const j = await fsReq('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: status } } } } }, auth);
    return (j || []).filter(x => x.document).map(x => fromDoc(x.document));
  }
  const packRecipe = r => { const o = clone(r); delete o.fav; delete o.catalogUpdated; return JSON.stringify(o); };
  function unpackRecipe(str) {
    const r = typeof str === 'string' ? JSON.parse(str) : str;
    return {
      id: String(r.id || uid()), title: String(r.title || 'Recette').slice(0, 120), emoji: String(r.emoji || '🍽️').slice(0, 8), color: COLORS[r.color] ? r.color : COLOR_KEYS[hashIdx(r.title || '', COLOR_KEYS.length)],
      servings: Math.max(1, +r.servings || 4), time: +r.time || null, tags: (r.tags || []).map(String).filter(t => db.tags.includes(t)).slice(0, 8),
      ingredients: (r.ingredients || []).slice(0, 80).map(i => ({ qty: i.qty == null || isNaN(+i.qty) ? null : +i.qty, unit: PM.UNITS.includes(i.unit) ? i.unit : '', name: String(i.name || '').slice(0, 80), note: String(i.note || '').slice(0, 80), cat: PM.CATEGORIES.some(c => c.id === i.cat) ? i.cat : PM.categorize(String(i.name || '')) })).filter(i => i.name),
      steps: (r.steps || []).map(s => String(s).slice(0, 1500)).slice(0, 40), notes: String(r.notes || '').slice(0, 2000), created: +r.created || Date.now(), updated: +r.updated || Date.now(),
      ...(Array.isArray(r.equip) && r.equip.length ? { equip: r.equip.map(g => (Array.isArray(g) ? g : [g]).filter(x => EQ[x])).filter(g => g.length).slice(0, 6) } : {}),
    };
  }
  window.addEventListener('online', () => { checkCatalog(); cloudSoon(); });

  // ---------- catalogue officiel ----------
  const CKEY = 'popote-mijote-catalogue';
  let catalog = (() => { try { return JSON.parse(localStorage.getItem(CKEY)) || null; } catch (e) { return null; } })();
  async function checkCatalog(force) {
    if (!ONLINE || (!navigator.onLine && !force)) return;
    if (!force && Date.now() - (db.settings.catalogChecked || 0) < 3 * 3600e3) return;
    try {
      const meta = await fsReq('GET', '/meta/catalog');
      db.settings.catalogChecked = Date.now();
      if (meta) {
        const v = fromDoc(meta).version || 0;
        if (!catalog || catalog.version !== v || force) {
          const docs = await listAll('catalog');
          catalog = { version: v, items: docs.map(d => ({ id: d._id, updated: d.updated || 0, title: d.title || '', data: d.data })) };
          try { localStorage.setItem(CKEY, JSON.stringify(catalog)); } catch (e) { }
        }
      }
      save(); if (['semaine', 'recettes', 'catalogue', 'plus'].includes(ui.route)) render(true);
      if (force) toast('Catalogue vérifié ✓');
    } catch (e) { if (force) toast('Catalogue injoignable (' + e.message + ')'); }
  }
  function catalogNews() {
    const res = { add: [], upd: [] }; if (!catalog) return res;
    const dis = db.settings.catalogDismissed || {};
    for (const it of catalog.items) {
      if (dis[it.id] && dis[it.id] >= it.updated) continue;
      const loc = db.recipes[it.id];
      if (!loc) res.add.push(it);
      else { const base = loc.catalogUpdated || loc.created || loc.updated || 0; if (it.updated > base) res.upd.push(Object.assign({ modified: (loc.updated || 0) > base }, it)); }
    }
    return res;
  }
  function catalogBanner() {
    if (!ONLINE || ui.hideNews) return '';
    const n = catalogNews(); if (!n.add.length && !n.upd.length) return '';
    const bits = []; if (n.add.length) bits.push(plural(n.add.length, 'nouvelle recette', 'nouvelles recettes')); if (n.upd.length) bits.push(plural(n.upd.length, 'mise à jour', 'mises à jour'));
    return '<a class="banner news" href="#catalogue"><span>📚 Catalogue : ' + bits.join(' · ') + '</span><b>Voir ›</b></a>';
  }
  function viewCatalog() {
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="recettes" aria-label="Retour">‹</button><h1>Nouveautés</h1><button class="round ghost" data-act="catRefresh" aria-label="Vérifier">↻</button></header>';
    if (!ONLINE) return h + serverOff();
    const n = catalogNews(); ui.catSel = ui.catSel || {};
    if (!n.add.length && !n.upd.length) return h + emptyState('✅', 'Tu es à jour', 'Aucune nouvelle recette dans le catalogue pour le moment.', '<button class="btn soft" data-act="catRefresh">Vérifier maintenant</button>');
    const row = (it, upd) => {
      if (!(it.id in ui.catSel)) ui.catSel[it.id] = !(upd && it.modified);
      let r; try { r = unpackRecipe(it.data); } catch (e) { return ''; }
      const is = recipeIssues(Object.assign({}, r, { id: 'cat-' + r.id }));
      return '<div class="item' + (ui.catSel[it.id] ? '' : ' off') + '" data-act="catSel" data-id="' + esc(it.id) + '"><span class="box sel"></span><span class="iname"><b>' + r.emoji + ' ' + esc(r.title) + '</b><small>' +
        esc([metaLine(r), upd && it.modified ? '✏️ remplacera ta version modifiée' : '', is.length ? '⚠️ ' + is.join(', ') : ''].filter(Boolean).join('  ·  ')) + '</small></span></div>';
    };
    h += '<p class="muted small pad-x">Coche ce que tu veux ajouter. Tes recettes et tes favoris sont conservés.</p>';
    if (n.add.length) h += '<section class="group"><h3>✨ Nouvelles recettes (' + n.add.length + ')</h3>' + n.add.map(it => row(it, false)).join('') + '</section>';
    if (n.upd.length) h += '<section class="group"><h3>🔄 Mises à jour (' + n.upd.length + ')</h3>' + n.upd.map(it => row(it, true)).join('') + '</section>';
    const k = [...n.add, ...n.upd].filter(it => ui.catSel[it.id]).length;
    h += '<div class="share-bar"><button class="btn primary" data-act="catApply"' + (k ? '' : ' disabled') + '>Ajouter la sélection (' + k + ')</button><button class="btn ghost" data-act="catIgnore">Ignorer le reste</button></div>';
    return h;
  }
  A.catRefresh = () => { toast('Vérification…'); checkCatalog(true); };
  A.catSel = el => { const id = el.dataset.id; ui.catSel[id] = !ui.catSel[id]; rerender(); };
  A.catApply = () => {
    const n = catalogNews(); let k = 0;
    for (const it of [...n.add, ...n.upd]) {
      if (!ui.catSel[it.id]) continue;
      try { const loc = db.recipes[it.id]; const r = unpackRecipe(it.data); r.id = it.id; r.updated = it.updated; r.catalogUpdated = it.updated; r.created = loc ? loc.created || it.updated : it.updated; if (loc && loc.fav) r.fav = true; if (loc && loc.equip && !r.equip) r.equip = loc.equip; db.recipes[it.id] = r; k++; } catch (e) { }
    }
    ui.catSel = {}; exclVer++; save(); toast('📚 ' + plural(k, 'recette importée', 'recettes importées') + ' ✓'); go('#recettes');
  };
  A.catIgnore = () => {
    const n = catalogNews(); db.settings.catalogDismissed = db.settings.catalogDismissed || {};
    for (const it of [...n.add, ...n.upd]) if (!ui.catSel[it.id]) db.settings.catalogDismissed[it.id] = it.updated;
    save(); rerender(); toast('C\'est noté');
  };

  // ---------- admin : publier dans le catalogue ----------
  const toPublish = () => Object.values(db.recipes).filter(r => !r.catalogUpdated || (r.updated || 0) > r.catalogUpdated);
  async function publishRecipes(list) {
    const queue = list.slice(); let done = 0;
    const worker = async () => {
      while (queue.length) {
        const r = queue.shift(); r.updated = r.updated || r.created || Date.now();
        await fsReq('PATCH', '/catalog/' + encodeURIComponent(r.id), { fields: toFields({ data: packRecipe(r), updated: r.updated, title: r.title }) }, 'admin');
        r.catalogUpdated = r.updated; done++;
        if (done % 10 === 0) { const t = $('#toast'); if (t) { t.textContent = '📤 ' + done + ' / ' + list.length; t.classList.add('show'); } }
      }
    };
    try { await Promise.all([1, 2, 3, 4, 5].map(worker)); }
    finally { if (done) await fsReq('PATCH', '/meta/catalog', { fields: toFields({ version: Date.now(), count: Object.values(db.recipes).filter(r => r.catalogUpdated).length }) }, 'admin'); save(); }
    return done;
  }
  A.publishOne = async el => {
    const r = db.recipes[el.dataset.id];
    try { await publishRecipes([r]); toast('📚 Publiée dans le catalogue'); rerender(); } catch (e) { toast('Publication impossible (' + e.message + ')'); }
  };
  A.unpublishOne = el => {
    const r = db.recipes[el.dataset.id];
    confirmSheet('Retirer « ' + r.title + ' » du catalogue ?', 'Les personnes qui l\'ont déjà gardent leur copie.', 'Retirer', async () => {
      try { await fsReq('DELETE', '/catalog/' + encodeURIComponent(r.id), null, 'admin'); await fsReq('PATCH', '/meta/catalog', { fields: toFields({ version: Date.now() }) }, 'admin'); delete r.catalogUpdated; save(); rerender(); toast('Retirée du catalogue'); }
      catch (e) { toast('Impossible (' + e.message + ')'); }
    }, true);
  };
  A.publishAll = () => {
    const list = toPublish(); if (!list.length) { toast('Tout est déjà publié ✓'); return; }
    confirmSheet('Publier ' + plural(list.length, 'recette', 'recettes') + ' ?', 'Les nouvelles recettes et tes modifications seront proposées à tous les utilisateurs.', 'Publier', async () => {
      toast('📤 Publication en cours…');
      try { const n = await publishRecipes(list); toast('📚 ' + plural(n, 'recette publiée', 'recettes publiées') + ' ✓'); rerender(); } catch (e) { toast('Publication interrompue (' + e.message + ')'); rerender(); }
    });
  };
  A.adminOpen = () => openSheet(() => '<h3 class="sheet-title">🔐 Espace admin</h3><p class="muted small">Réservé au créateur de l\'appli, pour publier le catalogue et valider les recettes de la communauté.</p>' +
    '<form class="stack" data-act-submit="adminLogin"><input name="email" type="email" placeholder="E-mail" autocomplete="username" required><input name="t" type="password" placeholder="Mot de passe" autocomplete="current-password" required><button class="btn primary wide" type="submit">Se connecter</button></form>');
  A.adminLogout = () => { delete sess.admin; saveSess(); rerender(); toast('Déconnecté'); };

  // ---------- communauté ----------
  ui.comm = { list: null, at: 0, q: '', tags: [] };
  async function loadCommunity(force) {
    if (!ONLINE || ui.comm.loading) return;
    if (!force && ui.comm.list && Date.now() - ui.comm.at < 600e3) return;
    ui.comm.loading = true; ui.comm.err = null; if (ui.route.startsWith('communaute')) render(true);
    try {
      const docs = await queryStatus('community', 'approved');
      ui.comm.list = docs.map(d => { try { const r = unpackRecipe(d.data); r.id = 'c' + d._id; return { docId: d._id, author: (d.author || '').slice(0, 30), created: d.created || 0, recipe: r }; } catch (e) { return null; } }).filter(Boolean).sort((a, b) => b.created - a.created);
      ui.comm.at = Date.now();
    } catch (e) { ui.comm.err = e.message; }
    ui.comm.loading = false; if (ui.route.startsWith('communaute')) render(true);
  }
  function serverOff() { return emptyState('🌍', 'Bientôt disponible', 'Cette partie s\'active dès que le serveur de l\'appli est branché.', ''); }
  function viewCommunity() {
    let h = '<header class="top"><h1>Communauté</h1><button class="round ghost" data-act="commRefresh" aria-label="Actualiser">↻</button></header>';
    if (!ONLINE) return h + serverOff();
    loadCommunity();
    h += '<button class="btn soft wide" data-act="commPropose">＋ Proposer une de mes recettes</button><div style="height:12px"></div>';
    const c = ui.comm;
    if (!c.list) return h + (c.err ? emptyState('📡', 'Pas de connexion', 'Impossible de joindre la communauté (' + esc(c.err) + ').', '<button class="btn primary" data-act="commRefresh">Réessayer</button>') : '<p class="muted center pad">Chargement des recettes…</p>');
    if (!c.list.length) return h + emptyState('🌱', 'Pas encore de recette partagée', 'Sois le premier à proposer une recette !', '');
    h += '<div class="search"><input type="search" data-in="commQ" placeholder="Chercher dans la communauté" value="' + esc(c.q) + '"></div>' + '<div id="comm-tags">' + chips(c.tags, 'commTag') + '</div><div id="comm-list" class="rlist">' + commCards() + '</div>';
    return h;
  }
  function commCards() {
    const c = ui.comm; const byId = {}; for (const x of c.list) byId[x.recipe.id] = x;
    const list = filterRecipes(c.q, c.tags, c.list.map(x => x.recipe)); const note = exclusionNote(list.length, lastHidden, 'toggleExcluded');
    if (!list.length) return note + '<p class="muted center pad">Aucune recette ne correspond.</p>';
    return note + list.map(r => { const x = byId[r.id]; const mine = !!db.recipes[r.id];
      return '<a class="rcard" href="#communaute-' + x.docId + '" style="--c:' + colOf(r) + '"><span class="emo">' + r.emoji + '</span><span class="rt"><b>' + (isExcluded(r) ? '⚠️ ' : '') + esc(r.title) + '</b><small>' + esc([x.author ? 'par ' + x.author : '', metaLine(r)].filter(Boolean).join('  ·  ')) + '</small></span>' + (mine ? '<span class="have">✓</span>' : '<span class="chev">›</span>') + '</a>'; }).join('');
  }
  function viewCommunityRecipe(docId) {
    if (!ui.comm.list) { loadCommunity(); return '<p class="muted center pad">Chargement…</p>'; }
    const x = ui.comm.list.find(y => y.docId === docId);
    if (!x) return emptyState('🤔', 'Recette introuvable', 'Elle a peut-être été retirée.', '<a class="btn primary" href="#communaute">Communauté</a>');
    const r = x.recipe; const mine = !!db.recipes[r.id];
    let h = hero(r, 'communaute') + issuesBanner(r);
    h += '<div class="actions">' + (mine ? '<a class="btn soft big" href="#recette-' + r.id + '">✓ Dans tes recettes · ouvrir</a>' : '<button class="btn primary big" data-act="commAdd" data-id="' + x.docId + '">+ Ajouter à mes recettes</button>') + '</div>';
    if (x.author) h += '<p class="muted small center">Proposée par <b>' + esc(x.author) + '</b></p>';
    h += '<div class="card"><h2>Ingrédients <small class="muted">pour ' + plural(r.servings, 'personne') + '</small></h2>' + ingList(r, r.servings) + '</div>';
    if (r.steps.length) h += '<div class="card"><h2>Préparation</h2><ol class="steps">' + r.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></div>';
    if (r.notes) h += '<div class="card note"><h2>Notes</h2><p>' + esc(r.notes) + '</p></div>';
    if (isAdmin()) h += '<button class="btn danger-ghost wide" data-act="commRemove" data-id="' + x.docId + '">🛡️ Retirer de la communauté</button>';
    return h;
  }
  A.commRefresh = () => loadCommunity(true);
  A.commTag = el => { const t = el.dataset.v, a = ui.comm.tags; ui.comm.tags = a.includes(t) ? a.filter(x => x !== t) : a.concat(t); el.classList.toggle('on', ui.comm.tags.includes(t)); const l = $('#comm-list'); if (l) l.innerHTML = commCards(); else rerender(); };
  A.commAdd = el => {
    const x = ui.comm.list.find(y => y.docId === el.dataset.id); if (!x) return;
    const r = clone(x.recipe); r.created = Date.now(); r.updated = r.created; db.recipes[r.id] = r; save(); toast('Recette ajoutée 🎉'); go('#recette-' + r.id);
  };
  A.commRemove = el => confirmSheet('Retirer cette recette de la communauté ?', 'Elle ne sera plus visible. Ceux qui l\'ont ajoutée la gardent.', 'Retirer', async () => {
    try { await fsReq('DELETE', '/community/' + el.dataset.id, null, 'admin'); ui.comm.list = ui.comm.list.filter(y => y.docId !== el.dataset.id); toast('Retirée'); go('#communaute'); } catch (e) { toast('Impossible (' + e.message + ')'); }
  }, true);
  A.commPropose = () => { ui.prop = { q: '' }; openSheet(proposeSheet); };
  function proposeSheet() {
    const list = filterRecipes(ui.prop.q, [], recipeList().filter(r => !String(r.id).startsWith('c'))).slice(0, 80);
    return '<div class="sheet-head"><h3>Quelle recette partager ?</h3><button class="round ghost" data-act="closeSheet" aria-label="Fermer">×</button></div>' +
      '<div class="search"><input type="search" data-in="propQ" placeholder="Chercher une de mes recettes" value="' + esc(ui.prop.q) + '"></div><div id="prop-list" class="rlist">' + propList(list) + '</div>';
  }
  const propList = list => list.map(r => '<button class="rcard" style="--c:' + colOf(r) + '" data-act="commPick" data-id="' + r.id + '"><span class="emo">' + r.emoji + '</span><span class="rt"><b>' + esc(r.title) + '</b><small>' + ((db.settings.proposed || {})[r.id] ? 'Déjà proposée' : esc(metaLine(r))) + '</small></span><span class="plus">›</span></button>').join('') || '<p class="muted center pad">Aucune recette.</p>';
  A.commPick = el => { ui.prop.id = el.dataset.id; sheetFn = proposeConfirm; drawSheet(); };
  A.shareCommunity = el => { ui.prop = { id: el.dataset.id, q: '' }; sheetFn = proposeConfirm; drawSheet(); };
  function proposeConfirm() {
    const r = db.recipes[ui.prop.id];
    return '<h3 class="sheet-title">' + r.emoji + ' Partager « ' + esc(r.title) + ' »</h3><p class="muted small">Elle sera visible par tous après validation. Tu peux signer avec un pseudo (facultatif).</p>' +
      '<form class="stack" data-act-submit="commSend"><input name="t" placeholder="Ton pseudo (facultatif)" maxlength="30" value="' + esc(db.settings.pseudo || '') + '"><button class="btn primary wide" type="submit">🌍 Envoyer à la communauté</button></form>';
  }
  async function commSend(pseudo) {
    const r = db.recipes[ui.prop.id];
    db.settings.pseudo = pseudo; save();
    try {
      await fsReq('POST', '/community', { fields: toFields({ status: 'pending', data: packRecipe(r), title: r.title.slice(0, 120), author: pseudo.slice(0, 30), created: Date.now() }) }, 'anon');
      db.settings.proposed = db.settings.proposed || {}; db.settings.proposed[r.id] = Date.now(); save();
      closeSheet(() => toast('Merci ! Elle sera visible après validation 🙌'));
    } catch (e) { toast('Envoi impossible (' + e.message + ')'); }
  }

  // ---------- admin : modération ----------
  ui.mod = null;
  async function loadModeration() {
    if (ui.modLoading) return; ui.modLoading = true; ui.modAt = Date.now();
    try { ui.mod = (await queryStatus('community', 'pending', 'admin')).map(d => { try { const r = unpackRecipe(d.data); return { docId: d._id, author: d.author || '', created: d.created || 0, recipe: r }; } catch (e) { return null; } }).filter(Boolean).sort((a, b) => a.created - b.created); ui.modErr = null; }
    catch (e) { ui.modErr = e.message; ui.mod = ui.mod || []; }
    ui.modLoading = false; ui.modAt = Date.now();
    if (['moderation', 'plus'].includes(ui.route)) render(true);
  }
  function viewModeration() {
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="plus" aria-label="Retour">‹</button><h1>Modération</h1><button class="round ghost" data-act="modRefresh" aria-label="Actualiser">↻</button></header>';
    if (!isAdmin()) return h + emptyState('🔐', 'Réservé à l\'admin', '', '');
    if (!ui.mod || Date.now() - (ui.modAt || 0) > 5000) loadModeration();
    if (!ui.mod) return h + '<p class="muted center pad">Chargement…</p>';
    if (ui.modErr) h += '<div class="banner warn">' + esc(ui.modErr) + '</div>';
    if (!ui.mod.length) return h + emptyState('✅', 'Rien à valider', 'Aucune recette en attente.', '');
    for (const x of ui.mod) {
      const r = x.recipe;
      h += '<div class="card mod"><div class="mod-head"><span class="emo" style="--c:' + colOf(r) + '">' + r.emoji + '</span><div><b>' + esc(r.title) + '</b><small>' + esc([x.author ? 'par ' + x.author : 'anonyme', new Date(x.created).toLocaleDateString('fr-FR'), metaLine(r)].filter(Boolean).join(' · ')) + '</small></div></div>' +
        '<details><summary>Voir la recette</summary><p class="muted small">Pour ' + plural(r.servings, 'personne') + '</p>' + ingList(r, r.servings) + '<ol class="steps">' + r.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></details>' +
        '<div class="btn-row"><button class="btn ghost" data-act="modReject" data-id="' + x.docId + '">Refuser</button><button class="btn primary" data-act="modApprove" data-id="' + x.docId + '">Publier</button></div></div>';
    }
    return h;
  }
  A.modRefresh = () => { ui.mod = null; rerender(); };
  A.modApprove = async el => {
    try { await fsReq('PATCH', '/community/' + el.dataset.id + '?updateMask.fieldPaths=status', { fields: toFields({ status: 'approved' }) }, 'admin'); ui.mod = ui.mod.filter(x => x.docId !== el.dataset.id); ui.comm.at = 0; rerender(); toast('✅ Publiée dans la communauté'); }
    catch (e) { toast('Impossible (' + e.message + ')'); }
  };
  A.modReject = el => confirmSheet('Refuser cette recette ?', 'Elle sera supprimée définitivement.', 'Refuser', async () => {
    try { await fsReq('DELETE', '/community/' + el.dataset.id, null, 'admin'); ui.mod = ui.mod.filter(x => x.docId !== el.dataset.id); rerender(); toast('Refusée'); } catch (e) { toast('Impossible (' + e.message + ')'); }
  }, true);

  // ---------- sauvegarde en ligne par code ----------
  const CODE_ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function newCode() { const a = new Uint8Array(16); crypto.getRandomValues(a); let s = ''; for (const x of a) s += CODE_ALPH[x % CODE_ALPH.length]; return s.match(/.{4}/g).join('-'); }
  const codeId = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  async function packText(str) {
    const bytes = new TextEncoder().encode(str);
    if (window.CompressionStream) { try { const st = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(new Uint8Array(await new Response(st).arrayBuffer())); } catch (e) { } }
    return 'j' + b64u(bytes);
  }
  async function unpackText(s) {
    let bytes = unb64u(s.slice(1));
    if (s[0] === 'z') { const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); bytes = new Uint8Array(await new Response(st).arrayBuffer()); }
    return new TextDecoder().decode(bytes);
  }
  let cloudT = null, skipCloud = false;
  function cloudSoon() { if (BETA || skipCloud || !ONLINE || !db.settings.cloudCode) return; clearTimeout(cloudT); cloudT = setTimeout(() => { cloudT = null; cloudBackup(true); }, 20000); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && cloudT) { clearTimeout(cloudT); cloudT = null; cloudBackup(true); } });
  async function cloudBackup(silent) {
    if (!ONLINE || !db.settings.cloudCode) return;
    try {
      const copy = clone(db); delete copy.settings.allergens; delete copy.settings.diets; delete copy.settings.avoid; // la santé reste sur le téléphone
      const data = await packText(JSON.stringify(copy));
      await fsReq('PATCH', '/backups/' + codeId(db.settings.cloudCode), { fields: toFields({ data, at: Date.now() }) }, 'anon');
      db.settings.cloudAt = Date.now(); skipCloud = true; save(); skipCloud = false;
      if (!silent) { toast('☁️ Sauvegardé en ligne'); rerender(); }
    } catch (e) { if (!silent) toast('Sauvegarde en ligne impossible (' + e.message + ')'); }
  }
  function cloudCard() {
    if (!ONLINE) return '';
    if (BETA) return '<div class="card"><h2>☁️ Sauvegarde en ligne</h2><p class="muted">Désactivée dans la version de test : tes vraies recettes restent dans l\'appli habituelle.</p></div>';
    const c = db.settings.cloudCode;
    if (!c) return '<div class="card"><h2>☁️ Sauvegarde en ligne</h2><p class="muted">Tes recettes sont copiées automatiquement en ligne. Avec ton <b>code personnel</b>, tu les retrouves sur un autre téléphone, même si celui-ci est perdu ou réinitialisé.</p>' +
      '<button class="btn primary wide" data-act="cloudOn">Activer la sauvegarde en ligne</button><div style="height:8px"></div><button class="btn soft wide" data-act="cloudRestoreOpen">J\'ai déjà un code : récupérer mes recettes</button></div>';
    return '<div class="card"><h2>☁️ Sauvegarde en ligne</h2><p class="muted small">Activée · ' + (db.settings.cloudAt ? 'dernière : ' + new Date(db.settings.cloudAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'pas encore faite') + '</p>' +
      '<p class="muted small">Ton code de récupération (garde-le précieusement, envoie-le-toi par mail par exemple) :</p><div class="code-box">' + esc(c) + '</div>' +
      '<div class="btn-row"><button class="btn soft" data-act="cloudCopy">Copier le code</button><button class="btn primary" data-act="cloudNow">Sauvegarder</button></div><div style="height:8px"></div><button class="btn ghost wide" data-act="cloudRestoreOpen">Récupérer depuis un autre code</button></div>';
  }
  A.cloudOn = async () => { db.settings.cloudCode = newCode(); save(); rerender(); await cloudBackup(false); };
  A.cloudNow = () => cloudBackup(false);
  A.cloudCopy = () => shareOrCopy({ title: 'Mon code Popote & Mijote', text: 'Mon code de sauvegarde Popote & Mijote : ' + db.settings.cloudCode }, 'Code copié ✓');
  A.cloudRestoreOpen = () => openSheet(() => '<h3 class="sheet-title">Récupérer mes recettes</h3><p class="muted small">Entre ton code de sauvegarde. Les recettes récupérées s\'ajoutent à celles du téléphone, rien n\'est effacé.</p>' +
    '<form class="stack" data-act-submit="cloudRestore"><input name="t" placeholder="XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" required><button class="btn primary wide" type="submit">Récupérer</button></form>');
  async function cloudRestore(code) {
    try {
      const doc = await fsReq('GET', '/backups/' + codeId(code), null, 'anon');
      if (!doc) { toast('Code introuvable'); return; }
      const d = JSON.parse(await unpackText(fromDoc(doc).data));
      const n = mergeData(d);
      for (const k of ['pseudo', 'people']) if (d.settings && d.settings[k] != null && db.settings[k] == null) db.settings[k] = d.settings[k];
      if (d.settings && d.settings.profileId) db.settings.profileId = d.settings.profileId;
      if (d.settings && d.settings.profile && !prof().likes.length) db.settings.profile = Object.assign({}, prof(), d.settings.profile);
      if (d.activity) for (const k of ['views', 'tags']) for (const [x, n] of Object.entries(d.activity[k] || {})) db.activity[k][x] = Math.max(db.activity[k][x] || 0, n);
      if (d.activity) for (const [x, a] of Object.entries(d.activity.made || {})) if ((db.activity.made[x] || []).length < a.length) db.activity.made[x] = a;
      db.settings.cloudCode = codeId(code).match(/.{1,4}/g).join('-'); save();
      closeSheet(() => { toast('☁️ ' + plural(n, 'recette récupérée', 'recettes récupérées') + ' ✓'); rerender(); });
    } catch (e) { toast('Récupération impossible (' + e.message + ')'); }
  }


  // ================= MENU EN IMAGE =================
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fitText(ctx, t, max) { if (ctx.measureText(t).width <= max) return t; while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trim() + '…'; }
  async function menuImage() {
    try { await Promise.all(['600 64px Fraunces', '600 40px Fraunces', '500 30px Figtree', '600 30px Figtree', '700 24px Figtree'].map(f => document.fonts.load(f))); } catch (e) { }
    const w = db.weeks[ui.week];
    const days = [];
    for (const dk of pdates(ui.week)) {
      const rows = [];
      for (const [m, l] of MEALS) { const items = ((w && w.slots[slotKey(dk, m)]) || []).map(it => ({ r: db.recipes[it.rid], n: it.people })).filter(x => x.r); if (items.length) rows.push({ l, items }); }
      if (rows.length) days.push({ dk, rows });
    }
    const W = 1080, P = 60, EMO = "'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif";
    let H = 300; for (const day of days) H += 92 + day.rows.reduce((s, r) => s + r.items.length * 70 + 8, 0) + 28 + 24; H += 90;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#FFF1E6'); g.addColorStop(1, '#FFF9F3'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(207,240,226,.8)'; ctx.beginPath(); ctx.arc(W - 70, 60, 170, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(229,222,255,.75)'; ctx.beginPath(); ctx.arc(30, H - 60, 140, 0, 7); ctx.fill();
    try { const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(LOGO.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="110" height="110" ')); await img.decode(); ctx.drawImage(img, P - 6, 62, 110, 110); } catch (e) { }
    ctx.fillStyle = '#2F2A35'; ctx.font = '600 66px Fraunces, Georgia, serif'; ctx.textBaseline = 'alphabetic'; ctx.fillText(plen(ui.week) === 7 ? 'Menu de la semaine' : 'Mon menu', P + 124, 128);
    const a = dateOf(ui.week), b = addDays(a, plen(ui.week) - 1);
    ctx.fillStyle = '#E4643F'; ctx.font = '600 32px Figtree, sans-serif';
    const same = a.getMonth() === b.getMonth();
    const wdl = d => d.toLocaleDateString('fr-FR', { weekday: 'long' });
    ctx.fillText('du ' + wdl(a) + ' ' + (same ? a.getDate() : a.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })) + ' au ' + wdl(b) + ' ' + b.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }), P + 126, 176);
    let y = 240;
    for (const day of days) {
      const ch = 92 + day.rows.reduce((s, r) => s + r.items.length * 70 + 8, 0) + 28;
      ctx.save(); ctx.shadowColor = 'rgba(47,42,53,.08)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6; ctx.fillStyle = '#FFFFFF'; rrect(ctx, P, y, W - 2 * P, ch, 30); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#2F2A35'; ctx.font = '600 40px Fraunces, Georgia, serif'; ctx.fillText(dayName(day.dk), P + 32, y + 62);
      const dw = ctx.measureText(dayName(day.dk)).width; ctx.fillStyle = '#A59DAC'; ctx.font = '500 28px Figtree, sans-serif'; ctx.fillText(dateOf(day.dk).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), P + 44 + dw, y + 62);
      let yy = y + 92;
      for (const row of day.rows) {
        ctx.fillStyle = '#A59DAC'; ctx.font = '700 22px Figtree, sans-serif'; ctx.fillText(row.l.toUpperCase(), P + 32, yy + 42);
        for (const it of row.items) {
          const x0 = P + 130, wPill = W - 2 * P - 162;
          ctx.fillStyle = colOf(it.r); rrect(ctx, x0, yy, wPill, 60, 18); ctx.fill();
          ctx.font = '34px ' + EMO; ctx.fillStyle = '#2F2A35'; ctx.fillText(it.r.emoji, x0 + 16, yy + 43);
          ctx.font = '600 29px Figtree, sans-serif'; ctx.fillText(fitText(ctx, it.r.title, wPill - 170), x0 + 70, yy + 40);
          ctx.font = '600 22px Figtree, sans-serif'; ctx.fillStyle = 'rgba(47,42,53,.55)'; const pp = it.n + ' pers.'; ctx.fillText(pp, x0 + wPill - 18 - ctx.measureText(pp).width, yy + 39);
          yy += 70;
        }
        yy += 8;
      }
      y += ch + 24;
    }
    ctx.fillStyle = '#6F6777'; ctx.font = '500 26px Figtree, sans-serif'; const ft = 'Préparé avec Popote & Mijote'; ctx.fillText(ft, (W - ctx.measureText(ft).width) / 2, H - 40);
    return c;
  }
  function shareMenuSheet() {
    return '<h3 class="sheet-title">Partager le menu</h3><div class="options">' +
      '<button data-act="menuImg"><span>🖼️</span><b>En image</b><small>Parfait pour WhatsApp, ou à afficher sur le frigo</small></button>' +
      '<button data-act="menuTxt"><span>📝</span><b>En texte</b><small>La liste jour par jour</small></button></div>';
  }
  A.shareMenuOpen = () => { if (!weekEntries(ui.week).length) { toast('Aucun repas prévu dans ce menu'); return; } openSheet(shareMenuSheet); };
  A.menuTxt = () => closeSheet(() => shareOrCopy({ title: 'Menu de la semaine', text: menuText() }, 'Menu copié ✓'));
  A.menuImg = async () => {
    sheetFn = () => '<h3 class="sheet-title">🖼️ Ton menu en image</h3><p class="muted center pad">Préparation de l\'image…</p>'; drawSheet();
    try {
      const c = await menuImage();
      ui.menuBlob = await new Promise(r => c.toBlob(r, 'image/png'));
      if (ui.menuUrl) URL.revokeObjectURL(ui.menuUrl); ui.menuUrl = URL.createObjectURL(ui.menuBlob);
      sheetFn = () => '<h3 class="sheet-title">🖼️ Ton menu en image</h3><img class="menu-img" src="' + ui.menuUrl + '" alt="Menu de la semaine">' +
        '<div class="btn-row"><button class="btn soft" data-act="menuImgSave">⬇️ Enregistrer</button><button class="btn primary" data-act="menuImgShare">↗ Partager</button></div>';
      drawSheet();
    } catch (e) { toast('Image impossible à créer'); }
  };
  A.menuImgShare = async () => {
    const f = new File([ui.menuBlob], 'menu-semaine.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Menu de la semaine' }); } catch (e) { } }
    else A.menuImgSave();
  };
  A.menuImgSave = () => { const a = document.createElement('a'); a.href = ui.menuUrl; a.download = 'menu-' + ui.week + '.png'; document.body.appendChild(a); a.click(); a.remove(); toast('Image enregistrée ✓'); };

  // ================= QUOI DE NEUF (une seule fois après une mise à jour) =================
  const APP_VERSION = 7;
  const CHANGELOG = [
    { v: 3, title: '🌍 Communauté & sécurité', items: ['Nouvel onglet <b>Communauté</b> : découvre les recettes des autres et propose les tiennes', 'Bandeau <b>📚 Catalogue</b> quand de nouvelles recettes sont disponibles : tu choisis ce que tu ajoutes', '<b>Allergies & exclusions</b> (Plus) : les recettes concernées sont masquées partout', '<b>Sauvegarde en ligne</b> avec un code personnel (Plus → Sauvegarde)'] },
    { v: 4, title: '🎄 Minceur, Noël & menu en image', items: ['<b>51 recettes Minceur</b> (tag « Minceur »), avec une estimation des calories', '<b>31 recettes de Noël</b> (tag « Noël ») : apéro, plats de fête, bûche, sablés…', '<b>Partage du menu en image</b> : bouton 📤 sur l\'onglet Semaine, idéal pour WhatsApp', 'Ce petit récapitulatif, à chaque mise à jour'], starter: true },
    { v: 5, title: '📊 Tes statistiques', items: ['<b>Mes statistiques</b> (Plus) : repas planifiés par semaine, tes recettes les plus cuisinées, l\'équilibre viande / poisson / végé', 'Une rubrique <b>À redécouvrir</b> avec les recettes que tu aimais et qui ne sont pas revenues depuis un moment'] },
    { v: 6, title: '📅 Choisis les jours de ton menu', items: ['Touche les <b>dates en haut de l\'onglet Semaine</b> pour choisir le premier jour et le nombre de jours de ton menu (ex. samedi → vendredi, ou 4 jours)', 'Règle ton <b>menu type</b> dans Plus : chaque nouveau menu commencera ce jour-là', 'Tu peux maintenant sélectionner <b>plusieurs tags</b> à la suite sans que la liste revienne au début'] },
    { v: 7, title: '👤 Mon profil', items: ['Un espace <b>Mon profil</b> (onglet Plus) : ton prénom, tes allergies et exclusions, ce que tu aimes et ton matériel', '<b>Ce que tu aimes</b> remonte en premier dans tes recettes et revient plus souvent dans le menu aléatoire', '<b>Dans ma cuisine</b> : coche ton matériel (air fryer, appareil à raclette…), les recettes qui demandent un appareil que tu n\'as pas sont mises de côté', 'Un bouton <b>Je l\'ai cuisinée</b> sur chaque recette', 'Nouveaux tags : <b>Économique, Cuisine du monde, Familial, Régressif</b>'] },
  ];
  function whatsNew() {
    if (BETA) { db.settings.seenVersion = APP_VERSION; return; }
    const seen = db.settings.seenVersion;
    if (seen === APP_VERSION) return;
    db.settings.seenVersion = APP_VERSION; save();
    if (seen == null && !hadData) return; // première installation : pas de récap
    const list = CHANGELOG.filter(c => c.v > (seen || 2));
    if (!list.length) return;
    const starter = list.some(c => c.starter);
    setTimeout(() => openSheet(() => '<div class="news-head"><div class="news-emo">🎉</div><h3>Quoi de neuf ?</h3><p class="muted small">Popote & Mijote vient d\'être mise à jour. Tes recettes sont intactes.</p></div>' +
      list.map(c => '<div class="card news-card"><h2>' + c.title + '</h2><ul>' + c.items.map(i => '<li>' + i + '</li>').join('') + '</ul></div>').join('') +
      (starter ? '<button class="btn soft wide" data-act="newsStarter">📥 Ajouter les nouvelles recettes à mon livre</button><div style="height:10px"></div>' : '') +
      '<button class="btn primary wide big" data-act="closeSheet">C\'est parti !</button>'), 700);
  }
  A.newsStarter = async el => {
    el.disabled = true; el.textContent = 'Ajout en cours…';
    try { const n = await loadStarter(true); exclVer++; toast(n ? '📥 ' + plural(n, 'recette ajoutée', 'recettes ajoutées') + ' ✓' : 'Tu as déjà toutes ces recettes ✓'); el.textContent = '✓ ' + plural(n, 'recette ajoutée', 'recettes ajoutées'); rerender(); }
    catch (e) { toast('Pas de connexion : réessaie via Plus → Recettes de départ'); el.disabled = false; el.textContent = '📥 Ajouter les nouvelles recettes à mon livre'; }
  };


  // ================= STATISTIQUES =================
  const TYPE_LABEL = { viande: '🍗 Viande', poisson: '🐟 Poisson', vege: '🥕 Végé', autre: '🍽️ Autre' };
  function bars(rows, opts) { // rows : [{label, value, sub}] — barres horizontales, une seule teinte
    opts = opts || {}; const max = Math.max(1, opts.max || 0, ...rows.map(r => r.value));
    return '<div class="hbars">' + rows.map(r => '<div class="hb"><span class="hb-l">' + r.label + '</span><span class="hb-t"><i style="width:' + Math.max(2, Math.round(r.value / max * 100)) + '%"></i></span><b>' + (opts.fmt ? opts.fmt(r.value) : r.value) + '</b></div>').join('') + '</div>';
  }
  function colChart(cols) { // cols : [{label, value}] — colonnes verticales, valeur au-dessus
    const max = Math.max(1, ...cols.map(c => c.value));
    return '<div class="vbars">' + cols.map(c => '<div class="vb" title="' + esc(c.label) + ' : ' + c.value + '"><b>' + (c.value || '') + '</b><i style="height:' + (c.value ? Math.max(4, Math.round(c.value / max * 100)) : 0) + '%"></i><span>' + esc(c.label) + '</span></div>').join('') + '</div>';
  }
  const tile = (v, l) => '<div class="tile"><b>' + v + '</b><span>' + l + '</span></div>';
  const lastWeeks = n => { const out = []; let k = keyOf(mondayOf(new Date())); for (let i = 0; i < n; i++) { out.unshift(k); k = keyOf(addDays(dateOf(k), -7)); } return out; };
  const shortWeek = k => { const d = dateOf(k); return d.getDate() + '/' + (d.getMonth() + 1); };
  function myStats() {
    const counts = {}, types = { viande: 0, poisson: 0, vege: 0, autre: 0 }, perWeek = {}, last = {};
    let meals = 0, people = 0, timeSum = 0, timeN = 0;
    for (const w of Object.values(db.weeks)) for (const [sk, items] of Object.entries(w.slots || {})) for (const it of items) {
      const k = keyOf(mondayOf(dateOf(slotDate(sk))));
      const r = db.recipes[it.rid]; if (!r) continue;
      meals++; people += it.people; counts[r.id] = (counts[r.id] || 0) + 1; types[rType(r)]++; perWeek[k] = (perWeek[k] || 0) + 1;
      if (!last[r.id] || k > last[r.id]) last[r.id] = k;
      if (r.time) { timeSum += r.time; timeN++; }
    }
    return { counts, types, perWeek, last, meals, people, avgTime: timeN ? Math.round(timeSum / timeN) : 0, weeks: Object.keys(perWeek).length };
  }
  function viewStats() {
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="plus" aria-label="Retour">‹</button><h1>Mes statistiques</h1></header>';
    const s = myStats();
    if (!s.meals) return h + emptyState('📊', 'Pas encore de statistiques', 'Planifie quelques semaines de menus : tes habitudes apparaîtront ici.', '<a class="btn primary" href="#semaine">Planifier la semaine</a>');
    const distinct = Object.keys(s.counts).length, total = Object.keys(db.recipes).length;
    h += '<div class="tiles">' + tile(s.meals, 'repas planifiés') + tile(s.weeks, plural(s.weeks, 'semaine', 'semaines').replace(/^\d+ /, '')) + tile(distinct, 'recettes différentes') + tile(Math.round(distinct / Math.max(1, total) * 100) + ' %', 'de ton livre cuisiné') + '</div>';
    h += '<div class="card"><h2>Repas par semaine</h2><p class="muted small">12 dernières semaines</p>' + colChart(lastWeeks(12).map(k => ({ label: shortWeek(k), value: s.perWeek[k] || 0 }))) + '</div>';
    const top = Object.entries(s.counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
    h += '<div class="card"><h2>Tes recettes les plus cuisinées</h2>' + bars(top.map(([id, n]) => ({ label: db.recipes[id].emoji + ' ' + esc(db.recipes[id].title), value: n })), { fmt: n => n + '×' }) + '</div>';
    const tsum = Object.values(s.types).reduce((a, b) => a + b, 0) || 1;
    h += '<div class="card"><h2>Équilibre des repas</h2>' + bars(Object.entries(s.types).filter(([, n]) => n).map(([t, n]) => ({ label: TYPE_LABEL[t], value: Math.round(n / tsum * 100) })), { fmt: n => n + ' %' }) +
      (s.avgTime ? '<p class="muted small">⏱ Temps moyen de préparation : <b>' + fmtTime(s.avgTime) + '</b></p>' : '') + '</div>';
    const cur = keyOf(mondayOf(new Date()));
    const forgotten = Object.entries(s.last).filter(([id, k]) => (dateOf(cur) - dateOf(k)) / 864e5 >= 42).sort((a, b) => (s.counts[b[0]] - s.counts[a[0]])).slice(0, 5);
    const never = total - distinct;
    h += '<div class="card"><h2>À redécouvrir</h2>' + (forgotten.length ? '<p class="muted small">Tu les aimais, mais elles ne sont pas revenues depuis plus de 6 semaines :</p><div class="rlist">' + forgotten.map(([id]) => { const r = db.recipes[id]; return '<a class="rcard" href="#recette-' + id + '" style="--c:' + colOf(r) + '"><span class="emo">' + r.emoji + '</span><span class="rt"><b>' + esc(r.title) + '</b><small>' + plural(s.counts[id], 'fois', 'fois') + ' · dernière : semaine du ' + shortWeek(s.last[id]) + '</small></span><span class="chev">›</span></a>'; }).join('') + '</div>' : '<p class="muted small">Rien d\'oublié pour l\'instant 👌</p>') +
      '<p class="muted small">📖 ' + plural(never, 'recette', 'recettes') + ' de ton livre n\'ont encore jamais été au menu.</p></div>';
    return h;
  }
  function statsOptOut() {
    if (!ONLINE) return '';
    return '<div class="toggles"><button class="toggle' + (db.settings.noStats ? '' : ' on') + '" data-act="toggleStats"><span>Partager des statistiques d\'usage anonymes<br><small class="muted">Nombre de repas et recettes utilisées, sans nom ni allergies. Sert à améliorer l\'appli.</small></span><i></i></button></div>';
  }
  A.toggleStats = () => { db.settings.noStats = !db.settings.noStats; save(); rerender(); };

  // ---------- envoi des statistiques d'usage (agrégées par semaine) ----------
  const DKEY = 'popote-mijote-appareil', UKEY = 'popote-mijote-stats-envoyees';
  const deviceId = (() => { try { let d = localStorage.getItem(DKEY); if (!d) { d = 'd' + Math.random().toString(36).slice(2, 12); localStorage.setItem(DKEY, d); } return d; } catch (e) { return 'dtemp'; } })();
  function weekSummary(k) {
    const end = keyOf(addDays(dateOf(k), 7));
    const recipes = {}, types = { viande: 0, poisson: 0, vege: 0, autre: 0 }; let meals = 0, people = 0;
    for (const w of Object.values(db.weeks)) for (const [sk, items] of Object.entries(w.slots || {})) { const dk = slotDate(sk); if (dk < k || dk >= end) continue; for (const it of items) { const r = db.recipes[it.rid]; if (!r) continue; meals++; people += it.people; recipes[r.id] = (recipes[r.id] || 0) + 1; types[rType(r)]++; } }
    if (!meals) return null;
    return { device: deviceId, week: k, meals, people, recipes, types, v: APP_VERSION };
  }
  let usageT = null;
  function usageSoon(delay) { if (BETA || !ONLINE || db.settings.noStats) return; clearTimeout(usageT); usageT = setTimeout(sendUsage, delay || 30000); }
  async function sendUsage() {
    if (!ONLINE || db.settings.noStats || !navigator.onLine) return;
    let sent = {}; try { sent = JSON.parse(localStorage.getItem(UKEY)) || {}; } catch (e) { }
    const weeks = lastWeeks(12).concat([keyOf(addDays(mondayOf(new Date()), 7)), keyOf(addDays(mondayOf(new Date()), 14))]);
    for (const k of weeks) {
      const s = weekSummary(k); if (!s) continue;
      const sig = JSON.stringify([s.meals, s.people, s.recipes, s.v]); if (sent[k] === sig) continue;
      try { await fsReq('PATCH', '/usage/' + deviceId + '_' + k, { fields: toFields(Object.assign(s, { at: Date.now() })) }, 'anon'); sent[k] = sig; } catch (e) { break; }
    }
    try { localStorage.setItem(UKEY, JSON.stringify(sent)); } catch (e) { }
  }

  // ---------- tableau de bord admin ----------
  ui.ustats = null;
  async function loadUsage() {
    ui.ustatsLoading = true;
    try { ui.ustats = await listAll('usage', 'admin'); ui.ustatsErr = null; } catch (e) { ui.ustatsErr = e.message; }
    ui.ustatsLoading = false; ui.ustatsAt = Date.now(); if (ui.route === 'stats-admin') render(true);
  }
  function viewAdminStats() {
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="plus" aria-label="Retour">‹</button><h1>Profils & usage</h1><button class="round ghost" data-act="ustatsRefresh" aria-label="Actualiser">↻</button></header>';
    if (!isAdmin()) return h + emptyState('🔐', 'Réservé à l\'admin', '', '');
    h += profilesCard() + profilesGlobal();
    if (!ui.ustats && !ui.ustatsLoading) loadUsage();
    if (!ui.ustats) return h + (ui.ustatsErr ? '<div class="banner warn">' + esc(ui.ustatsErr) + '<br><small>As-tu bien ajouté le bloc « usage » dans les règles Firestore ?</small></div>' : '<p class="muted center pad">Chargement…</p>');
    const docs = ui.ustats; if (!docs.length) return h + emptyState('📈', 'Pas encore de données', 'Les statistiques arrivent dès que des utilisateurs planifient des repas.', '');
    const weeks12 = lastWeeks(12), w4 = new Set(lastWeeks(4)), cur = keyOf(mondayOf(new Date()));
    const devices = new Set(), active = new Set(), perWeekDev = {}, perWeekMeals = {}, recipes = {}, types = { viande: 0, poisson: 0, vege: 0, autre: 0 }, ver = {};
    const lastSeen = {};
    let meals = 0;
    for (const d of docs) {
      devices.add(d.device); if (w4.has(d.week) || d.week > cur) active.add(d.device);
      (perWeekDev[d.week] = perWeekDev[d.week] || new Set()).add(d.device); perWeekMeals[d.week] = (perWeekMeals[d.week] || 0) + (d.meals || 0); meals += d.meals || 0;
      for (const [id, n] of Object.entries(d.recipes || {})) recipes[id] = (recipes[id] || 0) + n;
      for (const [t, n] of Object.entries(d.types || {})) types[t] = (types[t] || 0) + n;
      if (!lastSeen[d.device] || d.at > lastSeen[d.device].at) lastSeen[d.device] = d;
    }
    for (const d of Object.values(lastSeen)) ver['v' + (d.v || '?')] = (ver['v' + (d.v || '?')] || 0) + 1;
    const titles = {}; for (const r of Object.values(db.recipes)) titles[r.id] = r.emoji + ' ' + r.title;
    if (catalog) for (const it of catalog.items) if (!titles[it.id]) titles[it.id] = it.title;
    if (ui.comm && ui.comm.list) for (const x of ui.comm.list) if (!titles[x.recipe.id]) titles[x.recipe.id] = x.recipe.emoji + ' ' + x.recipe.title;
    h += '<div class="tiles">' + tile(active.size, 'actifs (4 sem.)') + tile(devices.size, 'téléphones au total') + tile(meals, 'repas planifiés') + tile(Object.keys(recipes).length, 'recettes utilisées') + '</div>';
    h += '<div class="card"><h2>Utilisateurs actifs par semaine</h2>' + colChart(weeks12.map(k => ({ label: shortWeek(k), value: perWeekDev[k] ? perWeekDev[k].size : 0 }))) + '</div>';
    h += '<div class="card"><h2>Repas planifiés par semaine</h2><p class="muted small">Tous utilisateurs confondus</p>' + colChart(weeks12.map(k => ({ label: shortWeek(k), value: perWeekMeals[k] || 0 }))) + '</div>';
    const top = Object.entries(recipes).sort((a, b) => b[1] - a[1]).slice(0, 15);
    h += '<div class="card"><h2>Recettes les plus utilisées</h2>' + bars(top.map(([id, n]) => ({ label: esc(titles[id] || '🔒 Recette perso'), value: n })), { fmt: n => n + '×' }) + '</div>';
    const tsum = Object.values(types).reduce((a, b) => a + b, 0) || 1;
    h += '<div class="card"><h2>Équilibre des repas</h2>' + bars(Object.entries(types).filter(([, n]) => n).map(([t, n]) => ({ label: TYPE_LABEL[t], value: Math.round(n / tsum * 100) })), { fmt: n => n + ' %' }) + '</div>';
    h += '<div class="card"><h2>Versions installées</h2><p class="muted small">Pour voir qui a bien reçu la dernière mise à jour.</p>' + bars(Object.entries(ver).sort().reverse().map(([v, n]) => ({ label: v === 'v' + APP_VERSION ? v + ' (actuelle)' : v, value: n })), { fmt: n => plural(n, 'tél.', 'tél.') }) + '</div>';
    return h;
  }
  A.ustatsRefresh = () => { ui.ustats = null; ui.profs = null; ui.profsErr = null; rerender(); };

  // ================= MON PROFIL =================
  const act = () => db.activity;
  const nExcl = () => (db.settings.allergens || []).length + (db.settings.diets || []).length + (db.settings.avoid || []).length;
  function viewProfile() {
    const p = prof(), name = db.settings.pseudo || '';
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="plus" aria-label="Retour">‹</button><h1>Mon profil</h1></header>';
    h += '<div class="card prof-head"><span class="avatar big" id="prof-av">' + (name.trim() ? esc(name.trim()[0].toUpperCase()) : '👤') + '</span><div class="grow"><label class="muted small" for="pname">Prénom ou pseudo</label>' +
      '<input id="pname" class="name-in" data-in="pName" maxlength="30" placeholder="Ex. : Julie" value="' + esc(name) + '" autocomplete="nickname"></div></div>';
    const n = nExcl();
    h += '<div class="menu"><a href="#exclusions"><span class="mi">🚫</span><span class="mt"><b>Allergies & exclusions</b><small>' + (n ? plural(n, 'critère actif', 'critères actifs') : 'Aucune pour l\'instant') + '</small></span><span class="chev">›</span></a></div>';
    h += '<div class="card"><h2>💛 Ce que j\'aime</h2><p class="muted small">Ces recettes remontent en premier et reviennent plus souvent dans le menu aléatoire. Les autres restent toutes visibles.</p><div class="chips grid">' +
      db.tags.map(t => '<button class="chip' + (p.likes.includes(t) ? ' on' : '') + '" data-act="likeTag" data-v="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div></div>';
    const hidden = Object.values(db.recipes).filter(r => kitchenMissing(r).length).length;
    h += '<div class="card"><h2>🍳 Dans ma cuisine</h2><p class="muted small">Coche le matériel que tu as.</p><div class="chips grid">' +
      EQUIP.map(([id, label, emo]) => '<button class="chip' + (p.kitchen.includes(id) ? ' on' : '') + '" data-act="kitToggle" data-v="' + id + '">' + emo + ' ' + label + '</button>').join('') + '</div>' +
      '<div class="toggles"><button class="toggle' + (p.kitchenFilter ? ' on' : '') + '" data-act="kitchenFilter"><span>Mettre de côté les recettes impossibles<br><small class="muted">' +
      (hidden ? plural(hidden, 'recette demande', 'recettes demandent') + ' un appareil que tu n\'as pas' : 'Tu as tout ce qu\'il faut 👌') + '</small></span><i></i></button></div></div>';
    const cc = cloudCard();
    if (cc) h += '<h3 class="menu-title">💾 Retrouver mon profil sur un autre téléphone</h3>' + cc;
    return h;
  }
  I.pName = el => { db.settings.pseudo = el.value.slice(0, 30); const a = $('#prof-av'); if (a) a.textContent = el.value.trim() ? el.value.trim()[0].toUpperCase() : '👤'; save(); };
  A.likeTag = el => { const t = el.dataset.v, l = prof().likes; prof().likes = l.includes(t) ? l.filter(x => x !== t) : l.concat(t); el.classList.toggle('on', prof().likes.includes(t)); save(); };
  A.kitToggle = el => { const x = el.dataset.v, k = prof().kitchen; prof().kitchen = k.includes(x) ? k.filter(y => y !== x) : k.concat(x); exclVer++; save(); rerender(); };
  A.kitchenFilter = () => { prof().kitchenFilter = !prof().kitchenFilter; exclVer++; save(); rerender(); };
  A.hideProfileHint = () => { db.settings.hideProfileHint = true; save(); rerender(); };

  // ---------- ce qui est consulté, cherché, cuisiné ----------
  function trackView(id) { if (ui.lastView === id) return; ui.lastView = id; act().views[id] = (act().views[id] || 0) + 1; save(); }
  function trackTag(t) { if (t === FAV) return; act().tags[t] = (act().tags[t] || 0) + 1; save(); }
  let searchT = null;
  function trackSearch(q) {
    clearTimeout(searchT);
    searchT = setTimeout(() => { const f = q.trim().toLowerCase(); if (f.length < 3) return; const s = act().searches; if (s[s.length - 1] === f) return; s.push(f); if (s.length > 40) s.splice(0, s.length - 40); save(); }, 2500);
  }
  function markMade(id) {
    const a = act().made[id] = act().made[id] || [];
    if (a.length && Date.now() - a[a.length - 1] < 6 * 3600e3) { toast('C\'est déjà noté pour aujourd\'hui 👍'); return false; }
    a.push(Date.now()); if (a.length > 30) a.splice(0, a.length - 30); save(); toast('✅ Bien noté, bravo le chef ! 👩‍🍳'); return true;
  }
  A.madeIt = el => { if (markMade(el.dataset.id) && ui.route.startsWith('recette-')) rerender(); };

  // ---------- envoi du profil (pour le tableau de bord admin) ----------
  const PKEY = 'popote-mijote-profil-envoye';
  const hashStr = x => { let h = 5381; for (let i = 0; i < x.length; i++) h = (h * 33 + x.charCodeAt(i)) | 0; return String(h); };
  function profileId() { if (!db.settings.profileId) db.settings.profileId = deviceId; return db.settings.profileId; }
  let profT = null;
  function profileSoon(delay) { if (BETA || !ONLINE || db.settings.noStats) return; clearTimeout(profT); profT = setTimeout(() => { profT = null; sendProfile(); }, delay || 20000); }
  function profileData() {
    const a = act(), p = prof(), made = {}, madeLast = {}, favs = [], titles = {}, views = {};
    for (const [id, l] of Object.entries(a.made)) if (l.length) { made[id] = l.length; madeLast[id] = l[l.length - 1]; }
    for (const r of Object.values(db.recipes)) if (r.fav) favs.push(r.id);
    for (const [id, n] of Object.entries(a.views).sort((x, y) => y[1] - x[1]).slice(0, 60)) views[id] = n;
    for (const id of new Set([...favs, ...Object.keys(made), ...Object.keys(views)])) { const r = db.recipes[id]; if (r) titles[id] = r.emoji + ' ' + r.title; }
    return { likes: p.likes, kitchen: p.kitchen, kitchenFilter: !!p.kitchenFilter, favs, made, madeLast, views, tags: a.tags, searches: a.searches.slice(-30), titles, recipes: Object.keys(db.recipes).length, people: db.settings.people, menuStart: defStart(), menuLen: defLen() };
  }
  async function sendProfile() {
    if (!ONLINE || db.settings.noStats || !navigator.onLine) return;
    const data = JSON.stringify(profileData()), name = (db.settings.pseudo || '').trim().slice(0, 30), sig = hashStr(name + '|' + data);
    let last = ''; try { last = localStorage.getItem(PKEY) || ''; } catch (e) { }
    if (last === sig) return;
    try { await fsReq('PATCH', '/profiles/' + profileId(), { fields: toFields({ name, at: Date.now(), v: APP_VERSION, data }) }, 'anon'); localStorage.setItem(PKEY, sig); } catch (e) { }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && profT) { clearTimeout(profT); profT = null; sendProfile(); } });

  // ---------- admin : les profils ----------
  async function loadProfiles() {
    ui.profsLoading = true;
    try {
      ui.profs = (await listAll('profiles', 'admin')).map(d => { let x = {}; try { x = JSON.parse(d.data || '{}'); } catch (e) { } return Object.assign(x, { id: d._id, name: d.name || '', at: d.at || 0, v: d.v }); });
      ui.profsErr = null;
    } catch (e) { ui.profsErr = e.message; }
    ui.profsLoading = false; if (ui.route === 'stats-admin' || ui.route.startsWith('profil-admin-')) render(true);
  }
  const ago = t => { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'aujourd\'hui' : d === 1 ? 'hier' : 'il y a ' + d + ' j'; };
  const sumOf = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
  function catalogTags() { const per = {}; for (const r of Object.values(db.recipes)) for (const t of r.tags || []) per[t] = (per[t] || 0) + 1; return per; }
  const recTitle = (p, rid) => esc((p.titles || {})[rid] || (db.recipes[rid] ? db.recipes[rid].emoji + ' ' + db.recipes[rid].title : '🔒 Recette perso'));
  function profilesCard() {
    if (!ui.profs && !ui.profsLoading && !ui.profsErr) loadProfiles();
    let h = '<div class="card"><h2>👥 Profils' + (ui.profs ? ' (' + ui.profs.length + ')' : '') + '</h2>';
    if (ui.profsErr) return h + '<div class="banner warn">' + esc(ui.profsErr) + '<br><small>As-tu bien ajouté le bloc « profiles » dans les règles Firestore ?</small></div></div>';
    if (!ui.profs) return h + '<p class="muted small">Chargement…</p></div>';
    if (!ui.profs.length) return h + '<p class="muted small">Aucun profil pour l\'instant : ils arrivent quand chacun ouvre la nouvelle version.</p></div>';
    const list = ui.profs.slice().sort((a, b) => b.at - a.at);
    return h + '<div class="rlist">' + list.map(p => '<a class="rcard" href="#profil-admin-' + esc(p.id) + '"><span class="avatar">' + (p.name ? esc(p.name[0].toUpperCase()) : '?') + '</span><span class="rt"><b>' + (p.name ? esc(p.name) : 'Sans prénom') + '</b><small>' +
      [ago(p.at), '⭐ ' + (p.favs || []).length, '✅ ' + sumOf(p.made), '👀 ' + sumOf(p.views)].join(' · ') + '</small></span><span class="chev">›</span></a>').join('') + '</div></div>';
  }
  function profilesGlobal() {
    const P = ui.profs; if (!P || !P.length) return '';
    const likes = {}, kit = {}, made = {}, titles = {}, per = catalogTags();
    for (const p of P) {
      for (const t of p.likes || []) likes[t] = (likes[t] || 0) + 1;
      for (const x of p.kitchen || []) kit[x] = (kit[x] || 0) + 1;
      for (const [id, n] of Object.entries(p.made || {})) made[id] = (made[id] || 0) + n;
      Object.assign(titles, p.titles || {});
    }
    let h = '';
    const topMade = Object.entries(made).sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (topMade.length) h += '<div class="card"><h2>✅ Les plus cuisinées</h2><p class="muted small">Déclarées « Je l\'ai cuisinée », tous profils confondus</p>' + bars(topMade.map(([id, n]) => ({ label: recTitle({ titles }, id), value: n })), { fmt: n => n + '×' }) + '</div>';
    const rows = Object.keys(likes).map(t => ({ t, l: likes[t], n: per[t] || 0 })).sort((a, b) => (b.l / Math.max(1, b.n)) - (a.l / Math.max(1, a.n)));
    if (rows.length) h += '<div class="card"><h2>💛 Goûts des profils</h2><p class="muted small">Combien de profils aiment chaque catégorie, et combien de recettes elle compte. En haut : les plus demandées par rapport à l\'offre.</p>' +
      bars(rows.map(r => ({ label: esc(r.t) + ' <small class="muted">· ' + r.n + ' rec.</small>', value: r.l })), { fmt: n => plural(n, 'profil') }) + '</div>';
    const ke = EQUIP.filter(([id]) => kit[id]).map(([id, l, e]) => ({ label: e + ' ' + l, value: kit[id] })).sort((a, b) => b.value - a.value);
    if (ke.length) h += '<div class="card"><h2>🍳 Équipement des cuisines</h2>' + bars(ke, { fmt: n => n + ' / ' + P.length, max: P.length }) + '</div>';
    return h;
  }
  function viewAdminProfile(id) {
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="stats-admin" aria-label="Retour">‹</button><h1>Profil</h1></header>';
    if (!isAdmin()) return h + emptyState('🔐', 'Réservé à l\'admin', '', '');
    if (!ui.profs) { if (!ui.profsLoading) loadProfiles(); return h + '<p class="muted center pad">Chargement…</p>'; }
    const p = ui.profs.find(x => x.id === id); if (!p) return h + emptyState('🤷', 'Profil introuvable', '', '');
    const T = rid => recTitle(p, rid);
    h += '<div class="card prof-head"><span class="avatar big">' + (p.name ? esc(p.name[0].toUpperCase()) : '?') + '</span><div class="grow"><b class="pname">' + (p.name ? esc(p.name) : 'Sans prénom') + '</b><small class="muted">Vu ' + ago(p.at) + ' · v' + (p.v || '?') + ' · ' + plural(p.recipes || 0, 'recette') + ' dans son livre</small></div></div>';
    h += '<div class="tiles">' + tile((p.favs || []).length, 'favoris') + tile(sumOf(p.made), 'plats cuisinés') + tile(Object.keys(p.made || {}).length, 'recettes différentes') + tile(sumOf(p.views), 'consultations') + '</div>';
    h += '<div class="card"><h2>💛 Aime</h2>' + ((p.likes || []).length ? '<div class="chips grid">' + p.likes.map(t => '<span class="chip on">' + esc(t) + '</span>').join('') + '</div>' : '<p class="muted small">Rien de coché</p>') + '</div>';
    h += '<div class="card"><h2>🍳 Sa cuisine</h2><div class="chips grid">' + (p.kitchen || []).map(x => '<span class="chip">' + (EQ[x] ? EQ[x].emoji + ' ' + EQ[x].label : esc(x)) + '</span>').join('') + '</div></div>';
    const per = catalogTags(), madeBy = {};
    for (const rid of Object.keys(p.made || {})) { const r = db.recipes[rid]; if (r) for (const t of r.tags || []) madeBy[t] = (madeBy[t] || 0) + 1; }
    const cov = Object.keys(madeBy).filter(t => per[t]).map(t => ({ label: esc(t) + ' <small class="muted">' + madeBy[t] + '/' + per[t] + '</small>', value: Math.round(madeBy[t] / per[t] * 100) })).sort((a, b) => b.value - a.value);
    if (cov.length) h += '<div class="card"><h2>📚 Catalogue déjà cuisiné</h2><p class="muted small">Part des recettes de chaque catégorie déjà réalisées. Proche de 100 % : il est temps d\'en ajouter.</p>' + bars(cov, { fmt: n => n + ' %', max: 100 }) + '</div>';
    const madeL = Object.entries(p.made || {}).sort((a, b) => b[1] - a[1]).slice(0, 12);
    h += '<div class="card"><h2>✅ Cuisinées</h2>' + (madeL.length ? bars(madeL.map(([rid, n]) => ({ label: T(rid), value: n })), { fmt: n => n + '×' }) : '<p class="muted small">Aucune déclarée pour l\'instant</p>') + '</div>';
    const viewL = Object.entries(p.views || {}).sort((a, b) => b[1] - a[1]).slice(0, 12);
    if (viewL.length) h += '<div class="card"><h2>👀 Les plus consultées</h2>' + bars(viewL.map(([rid, n]) => ({ label: T(rid), value: n })), { fmt: n => n + '×' }) + '</div>';
    if ((p.favs || []).length) h += '<div class="card"><h2>⭐ Favoris</h2><p class="small">' + p.favs.map(T).join('<br>') + '</p></div>';
    const tagL = Object.entries(p.tags || {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (tagL.length) h += '<div class="card"><h2>🏷 Tags les plus filtrés</h2>' + bars(tagL.map(([t, n]) => ({ label: esc(t), value: n })), { fmt: n => n + '×' }) + '</div>';
    if ((p.searches || []).length) h += '<div class="card"><h2>🔎 Dernières recherches</h2><div class="chips grid">' + p.searches.slice().reverse().slice(0, 20).map(q => '<span class="chip">' + esc(q) + '</span>').join('') + '</div></div>';
    h += '<button class="btn danger-ghost wide" data-act="profDelete" data-id="' + esc(p.id) + '">Supprimer ce profil du serveur</button>';
    return h;
  }
  A.profDelete = el => { const id = el.dataset.id; confirmSheet('Supprimer ce profil ?', 'Ses données de suivi sont effacées du serveur. Rien n\'est touché sur son téléphone.', 'Supprimer', async () => {
    try { await fsReq('DELETE', '/profiles/' + encodeURIComponent(id), null, 'admin'); ui.profs = ui.profs.filter(x => x.id !== id); toast('Profil supprimé'); go('#stats-admin'); }
    catch (e) { toast('Suppression impossible (' + e.message + ')'); }
  }, true); };

  // ================= QU'EST-CE QU'ON MIJOTE ? (assistant frigo) =================
  const IA_ON = !!(CFG.recaptchaKey && CFG.appId);
  const IA_DAY = 10; // idées IA par personne et par jour
  const fr = () => (ui.fr = ui.fr || { items: [], found: null, searched: false, ideas: null, busy: '', err: '' });
  function iaLeft() { const d = keyOf(new Date()), q = db.settings.iaQuota || {}; return Math.max(0, IA_DAY - (q.d === d ? q.n : 0)); }
  function iaUse() { const d = keyOf(new Date()), q = db.settings.iaQuota || {}; db.settings.iaQuota = { d, n: (q.d === d ? q.n : 0) + 1 }; save(); }
  let iaReady = null;
  function loadIA() {
    if (!iaReady) iaReady = new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = 'ia.js?v=' + APP_VERSION;
      s.onload = () => { try { window.PMIA.init(CFG); ok(window.PMIA); } catch (e) { iaReady = null; ko(e); } };
      s.onerror = () => { iaReady = null; ko(new Error('network')); };
      document.head.appendChild(s);
    });
    return iaReady;
  }
  async function askIA(parts, json) {
    if (iaLeft() <= 0) throw new Error('quota-perso');
    const ia = await loadIA(); const t = await ia.ask(parts, json); iaUse();
    (act().ai = act().ai || []).push({ t: Date.now(), items: fr().items.slice(0, 30) }); if (act().ai.length > 30) act().ai.splice(0, act().ai.length - 30);
    return t;
  }
  function iaErr(e) {
    const m = String((e && e.message) || e);
    if (m === 'quota-perso') return 'Tu as utilisé tes ' + IA_DAY + ' idées de l\'assistant pour aujourd\'hui. Reviens demain !';
    if (!navigator.onLine || /network|failed to fetch/i.test(m)) return 'Pas de connexion internet pour l\'instant.';
    if (/429|quota|exhaust|rate/i.test(m)) return 'L\'assistant a beaucoup travaillé aujourd\'hui. Réessaie un peu plus tard.';
    if (/app.?check|recaptcha|403|permission|unauthori/i.test(m)) return 'La protection de l\'appli a bloqué la demande (App Check). Réessaie dans un instant.';
    return 'L\'assistant n\'a pas pu répondre (' + esc(m.slice(0, 90)) + ').';
  }
  // ---------- ingrédients saisis ----------
  function cleanItem(s) {
    let n = String(s || '').trim().replace(/^(il (me|nous) reste|il reste|j'?ai|on a|reste|restes|aussi|encore)\s+/i, ''); if (!n) return '';
    let p = PM.parseIngredientLine(n); if (Array.isArray(p)) p = p[0]; if (p && p.name) n = p.name;
    n = n.replace(/^(quelques|un peu de|un peu d'|des|du|de la|de l'|d'|de|les|la|le|l'|un|une)\s+/i, '').replace(/[.!?]+$/, '').trim();
    return n.length > 1 ? n[0].toUpperCase() + n.slice(1) : '';
  }
  const splitItems = t => String(t).split(/,|;|\n|\s\+\s|\s+et\s+|\s+avec\s+/i).map(cleanItem).filter(Boolean);
  function addItems(list) { const f = fr(), have = new Set(f.items.map(PM.fold)); let n = 0; for (const x of list) { const k = PM.fold(x); if (!have.has(k)) { f.items.push(x); have.add(k); n++; } } f.searched = false; f.ideas = null; return n; }
  // ---------- correspondance avec les recettes ----------
  const words = s => PM.fold(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(des|les|une|aux|pour|avec|sans|frais|fraiche|fraiches|surgele|surgeles|bio)$/.test(w)).map(w => w.replace(/(s|x)$/, ''));
  function haveIt(name, have) {
    const iw = words(name); if (!iw.length) return true;
    return have.some(h => { const hw = words(h); return hw.length && (hw.every(w => iw.includes(w)) || iw.every(w => hw.includes(w))); });
  }
  const isSeasoning = i => i.qty == null || i.qty === '' || /^(sel|poivre|eau|huile|herbes?|epices?)\b/.test(PM.fold(i.name));
  function frigoMatches() {
    const f = fr(), all = f.items.concat(db.pantry || []), out = [];
    for (const r of recipeList()) {
      if (isExcluded(r)) continue;
      const ings = (r.ingredients || []).filter(i => i.name && !isSeasoning(i)); if (ings.length < 2) continue;
      const used = ings.filter(i => haveIt(i.name, f.items)).length; if (!used) continue;
      const missing = ings.filter(i => !haveIt(i.name, all)).map(i => i.name);
      if (missing.length > 4 || used / ings.length < .3) continue;
      out.push({ r, missing, used });
    }
    return out.sort((a, b) => (a.missing.length - b.missing.length) || (b.used - a.used) || (likeScore(b.r) - likeScore(a.r))).slice(0, 4);
  }
  // ---------- vue ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function frigoEntry() {
    if (!IA_ON) return '';
    return '<a class="frigo-entry" href="#frigo"><span class="fe-ico">🧊</span><span class="fe-t"><b>Qu\'est-ce qu\'on mijote ?</b><small>Dis-moi ce qu\'il te reste, je te trouve des idées</small></span><span class="chev">›</span></a>';
  }
  function viewFrigo() {
    const f = fr();
    let h = '<header class="top fr-top"><button class="round ghost" data-act="back" data-to="semaine" aria-label="Retour">‹</button><h1>Qu\'est-ce qu\'on mijote&nbsp;?</h1></header>';
    if (!IA_ON) return h + emptyState('🧊', 'Bientôt disponible', 'L\'assistant arrive dans une prochaine version.', '');
    h += '<div class="card"><h2>🧺 Ce que j\'ai</h2>';
    h += f.items.length ? '<div class="chips grid fr-items">' + f.items.map((x, i) => '<button class="chip on" data-act="frDel" data-i="' + i + '">' + esc(x) + ' <span class="x">×</span></button>').join('') + '</div>'
      : '<p class="muted small">Écris ce qu\'il te reste, dicte-le, ou prends ton frigo en photo.</p>';
    h += '<form class="add-extra fr-add" data-act-submit="frAdd"><input name="t" id="fr-in" placeholder="Ex. : 3 œufs, une courgette, du riz" autocomplete="off">' +
      (SR ? '<button class="btn soft fr-mic' + (f.busy === 'mic' ? ' on' : '') + '" type="button" data-act="frMic" aria-label="Dicter">🎤</button>' : '') +
      '<button class="btn soft" type="submit">Ajouter</button></form>';
    h += '<div class="fr-tools"><button class="btn soft" data-act="frPhoto"' + (f.busy ? ' disabled' : '') + '>📷 Photo du frigo</button>' + (f.items.length ? '<button class="btn ghost small" data-act="frClear">Tout effacer</button>' : '') + '</div>';
    h += '<input type="file" id="fr-file" accept="image/*" capture="environment" hidden>';
    if ((db.pantry || []).length) h += '<p class="muted small fr-pantry">+ toujours à la maison : ' + esc(db.pantry.slice(0, 8).join(', ')) + (db.pantry.length > 8 ? '…' : '') + '</p>';
    h += '</div>';
    if (f.busy === 'photo') h += '<div class="card fr-busy"><span class="spin"></span> Je regarde ta photo…</div>';
    if (f.found) {
      h += '<div class="card fr-found"><h2>📷 Voilà ce que je vois</h2><p class="muted small">Touche un ingrédient pour le retirer s\'il est faux.</p><div class="chips grid">' +
        f.found.map((x, i) => '<button class="chip' + (x.on ? ' on' : '') + '" data-act="frFound" data-i="' + i + '">' + esc(x.n) + '</button>').join('') + '</div>' +
        '<div class="row-gap"><button class="btn primary" data-act="frFoundAdd">Ajouter ' + plural(f.found.filter(x => x.on).length, 'ingrédient') + '</button><button class="btn ghost" data-act="frFoundCancel">Annuler</button></div></div>';
    }
    if (f.err) h += '<div class="banner warn">' + f.err + '</div>';
    if (f.items.length && !f.found) h += '<button class="btn primary wide big" data-act="frSearch">🔎 Trouver des idées</button>';
    if (f.searched) {
      const m = frigoMatches();
      h += '<h3 class="list-sep">📖 Dans tes recettes</h3>';
      h += m.length ? m.map(x => '<a class="rcard" href="#recette-' + x.r.id + '"><span class="emo" style="background:' + COLORS[x.r.color || 'peche'] + '">' + x.r.emoji + '</span><span class="rt"><b>' + esc(x.r.title) + '</b><small>' +
        (x.missing.length ? '🛒 Il manque : ' + esc(x.missing.join(', ')) : '✅ Tu as tout !') + '</small></span><span class="chev">›</span></a>').join('')
        : '<p class="muted small pad-x">Aucune de tes recettes ne colle vraiment avec ces ingrédients.</p>';
      h += '<h3 class="list-sep">✨ Idées de l\'assistant</h3>';
      if (f.busy === 'ideas') h += '<div class="card fr-busy"><span class="spin"></span> Je cherche des idées avec ce que tu as…</div>';
      else if (f.ideas) h += f.ideas.length ? f.ideas.map((x, i) => '<a class="rcard" href="#frigo-idee-' + i + '"><span class="emo" style="background:' + COLORS.lavande + '">' + x.emoji + '</span><span class="rt"><b>' + esc(x.title) + '</b><small>' +
        (x.time ? '⏱ ' + fmtTime(x.time) + ' · ' : '') + (x.missing.length ? '🛒 À acheter : ' + esc(x.missing.join(', ')) : '✅ Rien à acheter') + '</small></span><span class="chev">›</span></a>').join('') +
        (f.ideasDropped ? '<p class="muted small pad-x">' + plural(f.ideasDropped, 'idée écartée', 'idées écartées') + ' : elle' + (f.ideasDropped > 1 ? 's ne respectaient' : ' ne respectait') + ' pas tes allergies ou exclusions.</p>' : '') +
        '<button class="btn soft wide" data-act="frIdeas">🔄 D\'autres idées</button>'
        : '<p class="muted small pad-x">L\'assistant n\'a rien trouvé qui respecte tes exclusions. Essaie avec d\'autres ingrédients.</p>';
      else h += '<button class="btn soft wide fr-ia" data-act="frIdeas">✨ Inventer 2 recettes avec ce que j\'ai</button>';
      h += '<p class="muted small center">Il te reste ' + plural(iaLeft(), 'demande', 'demandes') + ' à l\'assistant aujourd\'hui.</p>';
    }
    return h;
  }
  function viewFrigoIdea(i) {
    const f = fr(), x = f.ideas && f.ideas[+i];
    let h = '<header class="top"><button class="round ghost" data-act="back" data-to="frigo" aria-label="Retour">‹</button><h1>Idée de l\'assistant</h1></header>';
    if (!x) return h + emptyState('🤷', 'Idée introuvable', 'Relance une recherche depuis l\'assistant.', '<a class="btn primary" href="#frigo">Retour</a>');
    h += '<div class="card"><div class="ia-head"><span class="emo big" style="background:' + COLORS.lavande + '">' + x.emoji + '</span><div><h2>' + esc(x.title) + '</h2><small class="muted">' +
      [x.servings ? 'Pour ' + plural(x.servings, 'personne') : '', x.time ? '⏱ ' + fmtTime(x.time) : ''].filter(Boolean).join(' · ') + '</small></div></div>';
    if (x.missing.length) h += '<div class="banner soft">🛒 À acheter : <b>' + esc(x.missing.join(', ')) + '</b></div>';
    h += '<h3 class="list-sep">Ingrédients</h3><ul class="ia-ings">' + x.p.ingredients.map(g => '<li class="' + (haveIt(g.name, f.items.concat(db.pantry || [])) || isSeasoning(g) ? 'have' : 'buy') + '">' +
      esc([PM.fmtAmount(g.qty, g.unit), g.name].filter(Boolean).join(' ')) + '</li>').join('') + '</ul>';
    if (x.p.steps.length) h += '<h3 class="list-sep">Préparation</h3><ol class="ia-steps">' + x.p.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>';
    if (x.p.notes) h += '<p class="muted small">💡 ' + esc(x.p.notes) + '</p>';
    h += '</div><button class="btn primary wide big" data-act="frSave" data-i="' + i + '">💾 Ajouter à mes recettes</button><p class="muted small center">Tu pourras la relire et la modifier avant de l\'enregistrer.</p>';
    return h;
  }
  // ---------- actions ----------
  A.frDel = el => { fr().items.splice(+el.dataset.i, 1); fr().searched = false; fr().ideas = null; rerender(); };
  A.frClear = () => { Object.assign(fr(), { items: [], found: null, searched: false, ideas: null, err: '' }); rerender(); };
  A.frSearch = () => { const f = fr(); f.searched = true; f.ideas = null; f.err = ''; rerender(); setTimeout(() => { const s = $('.list-sep'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); };
  A.frMic = () => {
    const f = fr(); if (!SR) return;
    if (ui.frRec) { ui.frRec.stop(); return; }
    const r = new SR(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 1; ui.frRec = r;
    r.onresult = e => { const t = e.results[0][0].transcript; const n = addItems(splitItems(t)); toast(n ? '🎤 ' + plural(n, 'ingrédient ajouté', 'ingrédients ajoutés') : 'Je n\'ai rien compris, réessaie'); };
    r.onerror = e => { if (e.error === 'not-allowed') toast('Autorise le micro pour dicter'); };
    r.onend = () => { ui.frRec = null; f.busy = ''; rerender(); };
    f.busy = 'mic'; rerender(); try { r.start(); toast('🎤 Je t\'écoute…'); } catch (e) { ui.frRec = null; f.busy = ''; rerender(); }
  };
  A.frPhoto = () => { const i = $('#fr-file'); if (!i) return; i.value = ''; i.onchange = () => { if (i.files && i.files[0]) frPhotoGo(i.files[0]); }; i.click(); };
  async function shrinkPhoto(file) {
    const img = await createImageBitmap(file); const k = Math.min(1, 1024 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .75).split(',')[1];
  }
  const PROMPT_PHOTO = 'Voici une photo de mon frigo ou de mon placard. Liste les aliments et ingrédients que tu vois clairement (pas les objets ni les contenants vides). ' +
    'Écris des noms courts en français, comme sur une liste de courses (ex. « œufs », « courgette », « crème fraîche », « jambon »). ' +
    'Réponds uniquement avec un tableau JSON de chaînes, sans doublons, 25 éléments maximum. Si tu ne vois aucun aliment, réponds [].';
  async function frPhotoGo(file) {
    const f = fr(); f.err = ''; f.busy = 'photo'; rerender();
    try {
      const b64 = await shrinkPhoto(file);
      const t = await askIA([PROMPT_PHOTO, { inlineData: { data: b64, mimeType: 'image/jpeg' } }], true);
      let arr = []; try { arr = JSON.parse(t.replace(/^```(json)?|```$/g, '').trim()); } catch (e) { arr = splitItems(t); }
      const have = new Set(f.items.map(PM.fold));
      const found = [...new Set((Array.isArray(arr) ? arr : []).map(x => cleanItem(String(x))).filter(Boolean))].filter(x => !have.has(PM.fold(x))).slice(0, 25);
      f.found = found.length ? found.map(n => ({ n, on: true })) : null;
      if (!found.length) f.err = 'Je n\'ai pas reconnu d\'aliment sur cette photo. Essaie de plus près, avec plus de lumière.';
    } catch (e) { f.err = iaErr(e); }
    f.busy = ''; rerender();
  }
  A.frFound = el => { const x = fr().found[+el.dataset.i]; x.on = !x.on; rerender(); };
  A.frFoundAdd = () => { const f = fr(); const n = addItems(f.found.filter(x => x.on).map(x => x.n)); f.found = null; rerender(); toast(plural(n, 'ingrédient ajouté', 'ingrédients ajoutés')); };
  A.frFoundCancel = () => { fr().found = null; rerender(); };
  function ideasPrompt() {
    const f = fr(), s = exclSettings(), p = prof();
    const al = ALLERGENS.filter(a => s.a.includes(a[0])).map(a => a[1]), di = DIETS.filter(d => s.d.includes(d[0])).map(d => d[1]), av = db.settings.avoid || [];
    const kit = p.kitchen.map(x => EQ[x] ? EQ[x].label : x);
    let t = 'Tu es le chef de l\'appli de cuisine « Popote & Mijote ». Propose 2 recettes simples, savoureuses et faciles, à cuisiner avec ce que j\'ai.\n\n';
    t += 'Ce que j\'ai : ' + f.items.join(', ') + '.\n';
    if ((db.pantry || []).length) t += 'Toujours à la maison : ' + db.pantry.join(', ') + '.\n';
    t += 'Pour ' + (db.settings.people || 2) + ' personnes.\n';
    if (al.length || di.length || av.length) t += 'CONTRAINTES OBLIGATOIRES (ne jamais les enfreindre) :' + (al.length ? ' allergies : ' + al.join(', ') + ' ;' : '') + (di.length ? ' régime : ' + di.join(', ') + ' ;' : '') + (av.length ? ' ne jamais utiliser : ' + av.join(', ') + ' ;' : '') + '\n';
    t += 'Matériel disponible : ' + (kit.join(', ') || 'plaques de cuisson') + '. N\'utilise aucun autre appareil.\n';
    if (p.likes.length) t += 'Goûts : ' + p.likes.join(', ') + '.\n';
    t += '\nUtilise au maximum ce que j\'ai et limite les achats : 2 ingrédients à acheter au maximum par recette, idéalement aucun. Les 2 recettes doivent être différentes.\n\n';
    t += 'Réponds UNIQUEMENT avec les 2 recettes, séparées par une ligne contenant seulement =====, sans phrase avant ni après. Chaque recette au format :\n\n' +
      'TITRE: nom de la recette\nPERSONNES: nombre de personnes\nTEMPS: temps total en minutes (nombre seul)\nTAGS: 1 à 4 tags choisis parmi : ' + db.tags.join(', ') + '\n' +
      'INGREDIENTS:\n- quantité unité | ingrédient | rayon\nETAPES:\n1. première étape\n2. deuxième étape\nNOTES: astuce éventuelle (facultatif)\n\n' +
      'Règles pour les ingrédients :\n- une ligne par ingrédient : « quantité unité | ingrédient | rayon »\n' +
      '- unités possibles : g, kg, ml, cl, l, c. à s., c. à c., pincée, gousse, tranche, botte, sachet, boîte, pot. Pour un ingrédient à l\'unité, mets seulement le nombre (ex. « - 3 | œufs | Crèmerie & frais »)\n' +
      '- sans quantité précise (sel, poivre…), laisse vide avant le premier | (ex. « - | sel | Épices & condiments »)\n' +
      '- rayon parmi : ' + PM.CATEGORIES.map(c => c.name).join(', ') + '\n';
    return t;
  }
  A.frIdeas = async () => {
    const f = fr(); if (f.busy) return; f.err = ''; f.busy = 'ideas'; rerender();
    try {
      const t = await askIA([ideasPrompt()], false);
      const all = f.items.concat(db.pantry || []); let dropped = 0; const out = [];
      t.split(/\n\s*={3,}\s*\n/).forEach((block, i) => {
        const p = PM.parseRecipe(block); if (!p.title || !p.ingredients.length) return;
        const tmp = { id: 'ia' + Date.now() + i, title: p.title, ingredients: p.ingredients, tags: p.tags || [] };
        if (recipeIssues(tmp).length) { dropped++; return; } // sécurité : on revérifie les allergies et exclusions nous-mêmes
        out.push({ p, title: p.title, emoji: PM.guessEmoji(p.title), time: p.time, servings: p.servings, missing: p.ingredients.filter(g => !isSeasoning(g) && !haveIt(g.name, all)).map(g => g.name) });
      });
      f.ideas = out; f.ideasDropped = dropped;
    } catch (e) { f.err = iaErr(e); }
    f.busy = ''; rerender();
  };
  A.frSave = el => { const x = fr().ideas[+el.dataset.i]; if (!x) return; ui.draft = draftFromParsed(x.p); go('#nouvelle'); };

  // ================= SAISIES =================
  I.q = el => { ui.q = el.value; $('#rec-list').innerHTML = recipeCards(); trackSearch(el.value); };
  I.commQ = el => { ui.comm.q = el.value; $('#comm-list').innerHTML = commCards(); };
  I.propQ = el => { ui.prop.q = el.value; $('#prop-list').innerHTML = propList(filterRecipes(ui.prop.q, [], recipeList().filter(r => !String(r.id).startsWith('c'))).slice(0, 80)); };
  I.pickQ = el => { ui.picker.q = el.value; ui.picker.suggest = null; trackSearch(el.value); $('#pick-list').innerHTML = pickerList(); };
  I.dTitle = el => { ui.draft.title = el.value; if (!ui.draft.emojiManual) { ui.draft.emoji = PM.guessEmoji(el.value); const b = $('.emo-btn'); if (b) b.textContent = ui.draft.emoji; } };
  I.dTime = el => { ui.draft.time = el.value.replace(/\D/g, ''); };
  I.dSteps = el => { ui.draft.steps = el.value; };
  I.dNotes = el => { ui.draft.notes = el.value; };
  I.ingQty = el => { ui.draft.ings[+el.dataset.i].qty = el.value; };
  I.ingUnit = el => { ui.draft.ings[+el.dataset.i].unit = el.value; };
  I.ingCat = el => { const i = ui.draft.ings[+el.dataset.i]; i.cat = el.value; i.catManual = true; };
  I.ingName = el => {
    const i = ui.draft.ings[+el.dataset.i]; i.name = el.value;
    if (!i.catManual) { i.cat = PM.categorize(el.value); const s = el.parentNode.querySelector('.c'); if (s) s.value = i.cat; }
  };
  function mergeData(d) {
    if (!d || !d.recipes) throw new Error('format');
    let n = 0;
    for (const [id, r] of Object.entries(d.recipes)) { if (!db.recipes[id]) n++; db.recipes[id] = Object.assign({}, r, db.recipes[id] && db.recipes[id].updated > r.updated ? db.recipes[id] : {}); }
    for (const [k, w] of Object.entries(d.weeks || {})) { migrateWeek(w, k); if (!db.weeks[k] && !storedAt(k)) db.weeks[k] = w; }
    for (const p of d.pantry || []) if (!db.pantry.some(x => PM.fold(x) === PM.fold(p))) db.pantry.push(p);
    for (const t of d.tags || []) if (!db.tags.includes(t)) db.tags.push(t);
    save(); return n;
  }
  I.importFile = async el => {
    const f = el.files && el.files[0]; if (!f) return;
    try { const n = mergeData(JSON.parse(await f.text())); toast(plural(n, 'recette ajoutée', 'recettes ajoutées') + ' ✓'); rerender(); }
    catch (e) { toast('Fichier de sauvegarde illisible'); }
    el.value = '';
  };
  // recettes de départ (fichier recettes.json à côté de l'app)
  async function loadStarter(skipDeleted) {
    const r = await fetch('recettes.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('absent');
    const d = await r.json();
    if (skipDeleted) { const dis = db.settings.catalogDismissed || {}; for (const id of Object.keys(d.recipes || {})) if (dis[id]) delete d.recipes[id]; }
    return mergeData(d);
  }
  // Livre de départ : quand une mise à jour apporte de nouvelles recettes, elles sont ajoutées automatiquement (une seule fois)
  const STARTER_VERSION = 5;
  async function autoStarter() {
    if (!hadData || (db.settings.starterV || 0) >= STARTER_VERSION) return;
    try {
      const r = await fetch('recettes.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const d = await r.json(); if ((d.version || 0) < STARTER_VERSION) return; // fichier pas encore à jour : on réessaiera
      const dis = db.settings.catalogDismissed || {}; for (const id of Object.keys(d.recipes || {})) if (dis[id]) delete d.recipes[id];
      for (const [id, r] of Object.entries(d.recipes || {})) { // enrichit les recettes déjà présentes (matériel, nouveaux tags) sans toucher au reste
        const loc = db.recipes[id]; if (!loc) continue;
        if (!loc.equip && r.equip) loc.equip = r.equip;
        for (const t of ['Cuisine du monde', 'Économique', 'Familial', 'Régressif']) if ((r.tags || []).includes(t) && !(loc.tags || []).includes(t)) (loc.tags = loc.tags || []).push(t);
        delete d.recipes[id];
      }
      const n = mergeData(d); db.settings.starterV = STARTER_VERSION; exclVer++; save();
      if (n) { toast('📚 ' + plural(n, 'nouvelle recette ajoutée', 'nouvelles recettes ajoutées') + ' à ton livre'); render(true); }
    } catch (e) { }
  }
  async function seedIfNeeded() {
    if (db.settings.seeded || Object.keys(db.recipes).length) return;
    try { const n = await loadStarter(); db.settings.seeded = true; db.settings.starterV = STARTER_VERSION; save(); render(true); if (n) toast('📚 ' + n + ' recettes de départ chargées'); } catch (e) { }
  }
  A.loadStarter = () => confirmSheet('Ajouter les recettes de départ ?', 'Les recettes du livre de départ qui ne sont pas déjà dans ton appli seront ajoutées. Tes recettes et tes modifications sont conservées.', 'Ajouter', async () => {
    try { const n = await loadStarter(); db.settings.seeded = true; save(); toast(n ? plural(n, 'recette ajoutée', 'recettes ajoutées') + ' ✓' : 'Tu as déjà toutes les recettes de départ'); rerender(); }
    catch (e) { toast('Pas de connexion : réessaie plus tard'); }
  });
  A.shareApp = () => shareOrCopy({ title: 'Popote & Mijote', text: 'Popote & Mijote : mes recettes, le menu de la semaine et la liste de courses qui se fait toute seule. Ouvre le lien dans Chrome (ou Safari sur iPhone) et installe-la sur ton écran d\'accueil :', url: appUrl() }, 'Lien de l\'appli copié ✓');

  // ================= ÉVÉNEMENTS =================
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const fn = A[a.dataset.act]; if (!fn) return;
    e.preventDefault(); fn(a, e);
  });
  document.addEventListener('input', e => { const t = e.target.closest('[data-in]'); if (t && t.type !== 'file' && I[t.dataset.in]) I[t.dataset.in](t, e); });
  document.addEventListener('change', e => { const t = e.target.closest('input[type=file][data-in]'); if (t && I[t.dataset.in]) I[t.dataset.in](t, e); });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-act-submit]'); if (!f) return;
    e.preventDefault();
    const act = f.dataset.actSubmit;
    const v = (f.elements.t.value || '').trim();
    if (act === 'commSend') { commSend(v); return; }
    if (!v) return;
    if (act === 'cloudRestore') { cloudRestore(v); return; }
    if (act === 'frAdd') { const n = addItems(splitItems(v)); f.elements.t.value = ''; rerender(); setTimeout(() => { const i = $('#fr-in'); if (i) i.focus(); }, 30); if (!n) toast('Déjà dans la liste'); return; }
    if (act === 'adminLogin') {
      adminLogin(f.elements.email.value.trim(), v).then(() => closeSheet(() => { toast('🔐 Connecté en admin'); rerender(); loadModeration(); }))
        .catch(err => toast(/PASSWORD|EMAIL|CREDENTIAL/.test(err.message) ? 'E-mail ou mot de passe incorrect' : 'Connexion impossible (' + err.message + ')'));
      return;
    }
    if (act === 'addExtra') { getWeek(ui.week, true).extras.push({ text: v, done: false }); }
    else if (act === 'pantryAdd') { if (!db.pantry.some(x => PM.fold(x) === PM.fold(v))) db.pantry.push(v.charAt(0).toUpperCase() + v.slice(1)); }
    else if (act === 'avoidAdd') { db.settings.avoid = db.settings.avoid || []; if (!db.settings.avoid.some(x => PM.fold(x) === PM.fold(v))) db.settings.avoid.push(v.toLowerCase()); exclVer++; }
    else if (act === 'tagAdd') { if (!db.tags.includes(v)) db.tags.push(v.charAt(0).toUpperCase() + v.slice(1)); }
    save(); rerender();
    const inp = document.querySelector('form[data-act-submit="' + act + '"] input'); if (inp) inp.focus();
  });
  document.addEventListener('contextmenu', e => { const it = e.target.closest('.item[data-key]'); if (it) { e.preventDefault(); A.itemMenu(it); } });

  // ---------- démarrage ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  if (BETA) { document.body.classList.add('beta'); document.title = 'Popote (test)'; }
  render();
  seedIfNeeded();
  checkCatalog();
  whatsNew();
  setTimeout(autoStarter, 1500);
  usageSoon(8000);
  if (restoredFromCopy) setTimeout(() => toast('🛟 Tes recettes ont été restaurées depuis la copie de secours'), 800);
  window.__pm = { db: () => db, ui };
})();

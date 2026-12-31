"use strict";
/* =====================================================================
 * Ponte entre cadernos — Caderno Digital ligado à casa comum.
 * Mesmo padrão dos irmãos que funcionam (Aponta, Caderno Verde,
 * Meu Caderno, Anotaí):
 * - Casa comum = projeto Firebase dedicado "ponte-cadernos", segunda
 *   conexão NOMEADA ("ponte") ao lado da conexão principal — uma não
 *   derruba a outra (causa do Aponta em 2026-12-27 foi procurar a
 *   conexão errada).
 * - A chave nasce DESLIGADA neste aparelho. Ordem segura para ligar:
 *   1) conectar com o Google, 2) fazer backup, 3) ensaiar sem gravar,
 *   4) só então ligar a ponte neste aparelho. Precisa estar ligada
 *   nos dois lados para as notas circularem.
 * - Conectar entra DIRETO na casa comum, janelinha do Google chamada
 *   de forma síncrona no clique, com módulos e resolvedor aquecidos
 *   ao abrir o painel. Sem reserva por redirect (a volta entre
 *   domínios se perde) e sem capturar credencial de outro projeto
 *   (a casa recusa: auth/invalid-credential). Trava anti-loop: um
 *   toque = no máximo uma ida ao Google; nada relança login sozinho.
 * - Erro exato (código + mensagem) fica visível no painel.
 * - Conta dona guardada só como impressão digital SHA-256, sem
 *   e-mail escrito no código.
 * - Editar a mesma nota em dois cadernos: a edição mais recente fica
 *   e a outra vira cópia "#conflito" — nenhum texto se perde.
 * - Exclusão definitiva só propaga com lápide (tombstone); nota que
 *   simplesmente não está na casa nunca apaga nada aqui. Lixeira
 *   viaja como estado da nota (trashed).
 * - O corpo aqui é Markdown; na casa viaja como contentHtml (mesmo
 *   formato dos irmãos) e volta convertido para texto/Markdown.
 * - O mapa origem<->casa fica FORA das notas (localStorage próprio).
 * ===================================================================== */
(() => {
  const PONTE_APP = "digital";
  const PONTE_CONFIG = {
    apiKey: "AIzaSyD3CptpYPpqsGfme8Uyf5oCChdi2oL8L_A",
    authDomain: "ponte-cadernos.firebaseapp.com",
    projectId: "ponte-cadernos",
    storageBucket: "ponte-cadernos.firebasestorage.app",
    messagingSenderId: "789954540262",
    appId: "1:789954540262:web:febdd1797cd8fd44694127"
  };
  const PONTE_KEY = "caderno-digital-ponte-v1";
  const OWNER_HASH = "9d2d3d5a3a5b9ad7aabaf3b2d273c81418dc28e3da4ee28fd26d75729b10903e";
  const CDN = "https://www.gstatic.com/firebasejs/11.10.0/";

  /* ---------- utilidades ---------- */
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nowIso = () => new Date().toISOString();
  const slug = nome => String(nome || "geral").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral";
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const cleanDoc = doc => { const o = {}; for (const k in doc) if (doc[k] !== undefined) o[k] = doc[k]; return o; };

  async function sha256Hex(texto) {
    const data = new TextEncoder().encode(String(texto));
    if (window.crypto && crypto.subtle) {
      const d = await crypto.subtle.digest("SHA-256", data);
      return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
    }
    // Reserva igual à dos irmãos (sem crypto.subtle)
    let out = "", h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let r = 0; r < 8; r++) {
      for (let i = 0; i < data.length; i++) {
        h1 = Math.imul(h1 ^ data[i], 0x01000193) >>> 0;
        h2 = Math.imul(h2 ^ (data[i] + r), 0x85ebca6b) >>> 0;
      }
      out += (h1 ^ h2).toString(16).padStart(8, "0");
    }
    return out.slice(0, 64);
  }
  const isOwner = async email => (await sha256Hex(String(email || "").toLowerCase())) === OWNER_HASH;

  /* Hash do conteúdo: idêntico ao dos outros cadernos, para a mesma
     nota ter a mesma impressão em todos (adoção sem duplicar). */
  async function contentHash(draft) {
    const base = {
      title: draft.title || "",
      contentHtml: draft.contentHtml || "",
      bookId: draft.bookId || null,
      tags: (draft.tags || []).slice().sort(),
      favorite: !!draft.favorite,
      pinned: !!draft.pinned,
      archived: !!draft.archived,
      trashed: !!draft.trashed,
      priority: draft.priority || null,
      status: draft.status || null,
      dueDate: draft.dueDate || null,
      reminderAt: draft.reminderAt || null,
      order: draft.order == null ? null : draft.order,
      attachments: (draft.attachments || []).map(a => a.ponteDriveId || a.nome || "")
    };
    return sha256Hex(JSON.stringify(base));
  }

  /* ---------- Markdown <-> HTML da casa ---------- */
  function mdParaHtml(txt) {
    const linhas = esc(txt || "").split("\n");
    let html = "", emLista = false;
    const inline = s => s
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`(.+?)`/g, "<code>$1</code>");
    for (const l of linhas) {
      const tarefa = l.match(/^\s*- \[( |x)\] (.*)/i);
      if (tarefa) {
        if (!emLista) { html += "<ul>"; emLista = true; }
        html += `<li>${tarefa[1].toLowerCase() === "x" ? "☑" : "☐"} ${inline(tarefa[2])}</li>`;
        continue;
      }
      const item = l.match(/^\s*[-*] (.*)/) || l.match(/^\s*\d+\. (.*)/);
      if (item) {
        if (!emLista) { html += "<ul>"; emLista = true; }
        html += `<li>${inline(item[1])}</li>`;
        continue;
      }
      if (emLista) { html += "</ul>"; emLista = false; }
      if (/^### /.test(l)) html += `<h3>${inline(l.slice(4))}</h3>`;
      else if (/^## /.test(l)) html += `<h2>${inline(l.slice(3))}</h2>`;
      else if (/^# /.test(l)) html += `<h1>${inline(l.slice(2))}</h1>`;
      else if (/^&gt; /.test(l)) html += `<blockquote>${inline(l.slice(5))}</blockquote>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    if (emLista) html += "</ul>";
    return html;
  }
  function htmlParaMd(html) {
    const div = document.createElement("div");
    div.innerHTML = html || "";
    div.querySelectorAll("br").forEach(br => br.replaceWith("\n"));
    div.querySelectorAll("h1,h2,h3").forEach(h => {
      const nivel = "#".repeat(Number(h.tagName[1]));
      h.replaceWith(`\n${nivel} ${h.textContent.trim()}\n`);
    });
    div.querySelectorAll("li").forEach(li => li.replaceWith(`\n- ${li.textContent.trim()}`));
    div.querySelectorAll("p,div,blockquote,tr").forEach(p => p.append("\n"));
    return (div.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  }
  const textoPuro = html => {
    const d = document.createElement("div");
    d.innerHTML = html || "";
    return (d.textContent || "").replace(/\s+/g, " ").trim();
  };

  /* ---------- estado da ponte neste aparelho ---------- */
  const storePadrao = () => ({
    enabled: false, backupAt: null, dryRunAt: null, dryRun: null,
    lastSyncAt: null, lastError: "", connectError: null,
    map: {},          // sharedId -> {localId, baseRev, baseHash, preserved}
    books: {},        // nome do caderno -> {sharedBookId, baseRev}
    pendingDeletes: []
  });
  let store = storePadrao();
  try {
    const raw = JSON.parse(localStorage.getItem(PONTE_KEY) || "null");
    if (raw && typeof raw === "object") store = Object.assign(storePadrao(), raw);
  } catch { /* segue com o padrão */ }
  const saveStore = () => {
    try { localStorage.setItem(PONTE_KEY, JSON.stringify(store)); }
    catch (e) { console.error("Ponte: não consegui guardar o mapa:", e); }
  };

  const state = {
    fb: null, loading: null, user: null, configEnabled: true,
    unsubs: [], listening: false, syncing: false, syncQueued: false,
    applying: false, connecting: false, remoteNotes: null, remoteBooks: null,
    remoteTombstones: null
  };

  /* ---------- acesso ao app ---------- */
  const app = () => window.CadernoApp;
  const estadoLocal = () => app().obterEstado();
  const todosCadernos = est => est.cadernos.flatMap(c => [c, ...(c.filhos || [])]);
  const nomeCaderno = (est, id) => (todosCadernos(est).find(c => c.id === id) || {}).nome || id;
  function aplicarLocal(est) {
    state.applying = true;
    try { app().aplicarEstado(est); } finally { state.applying = false; }
  }
  const notaVazia = n => !String(n.titulo || "").trim() && !String(n.corpo || "").trim();
  const tagsArray = n => [...new Set(String(n.tags || "").split(/\s+/)
    .filter(t => t.startsWith("#")).map(t => t.slice(1)))].slice(0, 50);

  /* ---------- backend: casa comum (conexão nomeada "ponte") ---------- */
  function load() {
    if (state.fb) return Promise.resolve(state.fb);
    if (!state.loading) {
      state.loading = Promise.all([
        import(CDN + "firebase-app.js"),
        import(CDN + "firebase-auth.js"),
        import(CDN + "firebase-firestore.js")
      ]).then(([appM, authM, fsM]) => {
        const existente = appM.getApps().find(a => a.name === "ponte");
        const fbApp = existente || appM.initializeApp(PONTE_CONFIG, "ponte");
        state.fb = { authM, fsM, auth: authM.getAuth(fbApp), db: fsM.getFirestore(fbApp) };
        return state.fb;
      }).catch(e => { state.loading = null; throw e; });
    }
    return state.loading;
  }
  function refs(f) {
    const base = ["users", state.user.uid];
    return {
      notes: f.fsM.collection(f.db, ...base, "sharedNotes"),
      books: f.fsM.collection(f.db, ...base, "sharedBooks"),
      tombstones: f.fsM.collection(f.db, ...base, "tombstones"),
      config: f.fsM.doc(f.db, ...base, "ponteConfig", "main")
    };
  }
  function preload() {
    // Aquece módulos + resolvedor da janelinha ao abrir o painel:
    // é o gesto do clique que mantém a janela do Google aberta.
    load().then(f => {
      try { f.authM.getRedirectResult(f.auth).catch(() => {}); } catch { /* ok */ }
      if (f.auth.currentUser && !state.user) aoEntrar(f.auth.currentUser);
    }).catch(() => {});
  }
  function transact(fn) {
    return load().then(f => {
      const r = refs(f);
      return f.fsM.runTransaction(f.db, tx => fn({
        getNote: id => tx.get(f.fsM.doc(r.notes, id)).then(s => s.exists() ? { sharedId: s.id, ...s.data() } : null),
        getTombstone: id => tx.get(f.fsM.doc(r.tombstones, id)).then(s => s.exists() ? { sharedId: s.id, ...s.data() } : null),
        getBook: id => tx.get(f.fsM.doc(r.books, id)).then(s => s.exists() ? { sharedBookId: s.id, ...s.data() } : null),
        setNote: doc => tx.set(f.fsM.doc(r.notes, doc.sharedId), cleanDoc(doc)),
        deleteNote: id => tx.delete(f.fsM.doc(r.notes, id)),
        setTombstone: doc => tx.set(f.fsM.doc(r.tombstones, doc.sharedId), cleanDoc(doc)),
        setBook: doc => tx.set(f.fsM.doc(r.books, doc.sharedBookId), cleanDoc(doc))
      }));
    });
  }
  async function getAll(col) {
    const f = await load();
    const snap = await f.fsM.getDocs(refs(f)[col]);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  /* ---------- lógica de decisão na casa (igual aos irmãos) ---------- */
  async function txConflictCopy(tx, loser, reason) {
    const copyId = String(loser.sharedId).slice(0, 170) + "--conflito-" + String(loser.contentHash || "").slice(0, 8);
    const existing = await tx.getNote(copyId);
    if (existing) return existing;
    const tags = [...new Set([...(loser.tags || []), "conflito"])].slice(0, 50);
    if (!tags.includes("conflito")) tags[tags.length - 1] = "conflito";
    const copy = { ...loser, sharedId: copyId, tags, rev: 1,
      title: (String(loser.title || "Sem título").slice(0, 470) + " (cópia de conflito)").slice(0, 500),
      conflictOf: loser.sharedId, conflictReason: reason, origins: {} };
    copy.contentHash = await contentHash(copy);
    tx.setNote(copy);
    return copy;
  }
  async function txPutNote(tx, draft, baseRev) {
    const tomb = await tx.getTombstone(draft.sharedId);
    const existing = await tx.getNote(draft.sharedId);
    if (tomb) {
      if (draft.contentHash === tomb.lastHash) return { status: "bloqueada-por-lapide", main: null };
      const copy = await txConflictCopy(tx, draft, "exclusao");
      return { status: "bloqueada-por-lapide-com-copia", main: null, copy };
    }
    if (!existing) {
      const doc = { ...draft, rev: 1 };
      tx.setNote(doc);
      return { status: "criada", main: doc };
    }
    if (existing.contentHash === draft.contentHash) {
      const origins = { ...(existing.origins || {}), ...(draft.origins || {}) };
      if (JSON.stringify(origins) !== JSON.stringify(existing.origins || {}))
        tx.setNote({ ...existing, origins });
      return { status: "sem-mudanca", main: { ...existing, origins } };
    }
    if (baseRev === existing.rev) {
      const doc = { ...draft, rev: existing.rev + 1,
        origins: { ...(existing.origins || {}), ...(draft.origins || {}) } };
      tx.setNote(doc);
      return { status: "atualizada", main: doc };
    }
    const incomingWins = draft.editedAt > existing.editedAt ||
      (draft.editedAt === existing.editedAt && draft.contentHash > existing.contentHash);
    if (incomingWins) {
      const copy = await txConflictCopy(tx, existing, "edicao");
      const doc = { ...draft, rev: existing.rev + 1,
        origins: { ...(existing.origins || {}), ...(draft.origins || {}) } };
      tx.setNote(doc);
      return { status: "conflito", main: doc, copy };
    }
    const copy = await txConflictCopy(tx, draft, "edicao");
    return { status: "conflito", main: existing, copy };
  }
  async function txDeleteNote(tx, sharedId, opts = {}) {
    if (await tx.getTombstone(sharedId)) return { status: "ja-excluida" };
    const existing = await tx.getNote(sharedId);
    let copy = null;
    if (existing && opts.baseRev !== existing.rev && existing.contentHash !== opts.lastHash)
      copy = await txConflictCopy(tx, existing, "exclusao");
    tx.setTombstone({
      sharedId, rev: (existing ? existing.rev : (opts.baseRev || 0)) + 1,
      deletedAt: nowIso(), deletedByApp: PONTE_APP,
      lastHash: existing ? existing.contentHash : (opts.lastHash || null), reason: null
    });
    if (existing) tx.deleteNote(sharedId);
    return { status: "excluida", copy };
  }
  async function txPutBook(tx, book, baseRev) {
    const existing = await tx.getBook(book.sharedBookId);
    if (!existing) {
      const doc = { ...book, rev: 1 };
      tx.setBook(doc);
      return { status: "criado", main: doc };
    }
    const same = existing.name === book.name && (existing.color || null) === (book.color || null) &&
      !!existing.deleted === !!book.deleted;
    if (same) return { status: "sem-mudanca", main: existing };
    if (baseRev === existing.rev || String(book.editedAt || "") >= String(existing.editedAt || "")) {
      const doc = { ...book, rev: existing.rev + 1 };
      tx.setBook(doc);
      return { status: "atualizado", main: doc };
    }
    return { status: "conflito", main: existing };
  }

  /* ---------- tradução local -> formato comum ---------- */
  async function sharedBookIdForName(name) {
    const entry = store.books[name];
    if (entry && entry.sharedBookId) return entry.sharedBookId;
    return "livro-" + (await sha256Hex(slug(name))).slice(0, 16);
  }
  const entryForLocal = localId => {
    for (const [sharedId, e] of Object.entries(store.map))
      if (String(e.localId) === String(localId)) return { sharedId, ...e };
    return null;
  };
  async function buildDraft(est, note) {
    const entry = entryForLocal(note.id);
    const preserved = (entry && entry.preserved) || {};
    const bookName = String(nomeCaderno(est, note.caderno) || "Caderno Digital").slice(0, 120);
    const html = mdParaHtml(note.corpo || "");
    const draft = {
      sharedId: entry ? entry.sharedId : PONTE_APP + ":" + note.id,
      schemaVersion: 1,
      title: String(note.titulo || "").slice(0, 500),
      contentHtml: html,
      contentText: textoPuro(html).slice(0, 300000),
      bookId: await sharedBookIdForName(bookName),
      bookName,
      tags: tagsArray(note),
      favorite: !!note.favorita,
      pinned: !!note.fixada,
      archived: false,
      trashed: !!note.lixeira,
      trashedAt: note.lixeira ? new Date(note.atualizadaEm || Date.now()).toISOString() : null,
      // Campos que este caderno não edita: preserva o que veio da casa
      priority: preserved.priority || null,
      status: preserved.status || null,
      dueDate: preserved.dueDate || null,
      reminderAt: preserved.reminderAt || null,
      reminderOriginApp: preserved.reminderOriginApp || null,
      order: (typeof note.ordem === "number" && isFinite(note.ordem)) ? note.ordem : (preserved.order == null ? null : preserved.order),
      createdAt: new Date(note.criadaEm || note.atualizadaEm || Date.now()).toISOString(),
      editedAt: new Date(note.atualizadaEm || Date.now()).toISOString(),
      rev: 1,
      updatedByApp: PONTE_APP,
      contentHash: "",
      attachments: (note.anexos && note.anexos.length)
        ? note.anexos.slice(0, 20).map(a => ({
            nome: String(a.nome || "arquivo").slice(0, 200),
            tipo: a.tipo || "application/octet-stream",
            tamanho: a.tamanho == null ? null : a.tamanho,
            ponteDriveId: a.driveId || null,
            origem: PONTE_APP,
            fonte: a.driveId ? "gdrive" : (a.dados && a.dados.length <= 200000 ? "inline" : "local"),
            kind: a.tipo === "application/pdf" ? "pdf"
              : (a.tipo || "").startsWith("image/") ? "img"
              : (a.tipo || "").startsWith("audio/") ? "audio"
              : (a.tipo || "").startsWith("video/") ? "video" : "arquivo",
            ...(a.dados && a.dados.length <= 200000 ? { dados: a.dados } : {})
          }))
        : (preserved.attachments || []),
      origins: { digital: String(note.id) },
      conflictOf: null,
      conflictReason: null
    };
    draft.contentHash = await contentHash(draft);
    return { draft, entry };
  }
  const preservedOf = doc => ({
    priority: doc.priority || null, status: doc.status || null,
    dueDate: doc.dueDate || null, reminderAt: doc.reminderAt || null,
    reminderOriginApp: doc.reminderOriginApp || null,
    order: doc.order == null ? null : doc.order,
    attachments: doc.attachments || []
  });


  /* anexos da casa -> formato local, preservando dados/drive daqui */
  function anexosDaCasa(doc, local) {
    const atuais = (local && local.anexos) || [];
    return (doc.attachments || []).slice(0, 20).map((a, i) => {
      const meu = atuais.find(x => (a.ponteDriveId && x.driveId === a.ponteDriveId) || x.nome === a.nome) || {};
      return {
        id: meu.id || ("ponte-" + i + "-" + Math.random().toString(36).slice(2, 8)),
        nome: a.nome || meu.nome || "arquivo",
        tipo: a.tipo || meu.tipo || "application/octet-stream",
        tamanho: a.tamanho == null ? (meu.tamanho ?? null) : a.tamanho,
        criadoEm: meu.criadoEm || new Date().toISOString(),
        fonte: a.ponteDriveId ? "drive" : (a.dados || meu.dados ? "local" : (meu.fonte || "local")),
        ...(a.ponteDriveId || meu.driveId ? { driveId: a.ponteDriveId || meu.driveId } : {}),
        ...(a.dados || meu.dados ? { dados: a.dados || meu.dados } : {})
      };
    });
  }
  /* ---------- aplicar o que veio da casa ---------- */
  function garantirCaderno(est, nome) {
    const existente = todosCadernos(est).find(c => norm(c.nome) === norm(nome));
    if (existente) return existente.id;
    const c = { id: "nb-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nome: String(nome || "Ponte").slice(0, 120), icone: "🌉" };
    est.cadernos.push(c);
    return c.id;
  }
  async function aplicarRemoto() {
    if (!state.remoteNotes) return;
    const est = estadoLocal();
    let mudou = false;

    // Cadernos da casa
    for (const b of state.remoteBooks || []) {
      if (b.deleted || !b.name) continue;
      if (!todosCadernos(est).some(c => norm(c.nome) === norm(b.name))) {
        garantirCaderno(est, b.name); mudou = true;
      }
      if (!store.books[b.name])
        store.books[b.name] = { sharedBookId: b.id || b.sharedBookId, baseRev: b.rev || 0 };
    }

    // Lápides: exclusão definitiva feita em outro caderno
    for (const t of state.remoteTombstones || []) {
      const sharedId = t.id || t.sharedId;
      const entry = store.map[sharedId];
      if (!entry) continue;
      const antes = est.notas.length;
      est.notas = est.notas.filter(n => String(n.id) !== String(entry.localId));
      if (est.notas.length !== antes) mudou = true;
      delete store.map[sharedId];
    }

    // Notas da casa
    for (const doc of state.remoteNotes) {
      const sharedId = doc.id || doc.sharedId;
      let entry = store.map[sharedId];
      let local = entry ? est.notas.find(n => String(n.id) === String(entry.localId)) : null;
      if (!local && doc.origins && doc.origins.digital)
        local = est.notas.find(n => String(n.id) === String(doc.origins.digital));
      if (!local) {
        // Adoção sem duplicar: mesma impressão digital já existe aqui
        for (const n of est.notas) {
          if (entryForLocal(n.id)) continue;
          const { draft } = await buildDraft(est, n);
          if (draft.contentHash === doc.contentHash) { local = n; break; }
        }
      }
      if (!local) {
        local = {
          id: "ponte-" + Math.random().toString(36).slice(2, 10),
          titulo: doc.title || "Sem título",
          corpo: htmlParaMd(doc.contentHtml || ""),
          caderno: garantirCaderno(est, doc.bookName || "Ponte"),
          tags: (doc.tags || []).map(t => "#" + t).join(" "),
          favorita: !!doc.favorite, fixada: !!doc.pinned, lixeira: !!doc.trashed,
          ordem: (typeof doc.order === "number" && isFinite(doc.order)) ? doc.order : undefined,
          criadaEm: Date.parse(doc.createdAt) || Date.now(),
          atualizadaEm: Date.parse(doc.editedAt) || Date.now(),
          anexos: anexosDaCasa(doc, null)
        };
        est.notas.unshift(local);
        mudou = true;
      } else if (!entry || (doc.rev || 0) > (entry.baseRev || 0)) {
        // Versão mais nova da casa entra aqui (conflito de edição
        // simultânea já foi resolvido na casa com cópia #conflito)
        const { draft } = await buildDraft(est, local);
        if (draft.contentHash !== doc.contentHash) {
          local.titulo = doc.title || local.titulo;
          local.corpo = htmlParaMd(doc.contentHtml || "");
          local.caderno = garantirCaderno(est, doc.bookName || nomeCaderno(est, local.caderno));
          local.tags = (doc.tags || []).map(t => "#" + t).join(" ");
          local.favorita = !!doc.favorite;
          local.fixada = !!doc.pinned;
          if (typeof doc.order === "number" && isFinite(doc.order)) local.ordem = doc.order;
          if ((doc.attachments || []).length) local.anexos = anexosDaCasa(doc, local);
          local.lixeira = !!doc.trashed;
          local.atualizadaEm = Date.parse(doc.editedAt) || Date.now();
          mudou = true;
        }
      }
      store.map[sharedId] = {
        localId: String(local.id), baseRev: doc.rev || 0,
        baseHash: doc.contentHash, preserved: preservedOf(doc)
      };
    }
    saveStore();
    if (mudou) aplicarLocal(est);
  }

  /* ---------- enviar o daqui para a casa ---------- */
  async function enviarLocal() {
    const est = estadoLocal();
    // Cadernos
    for (const c of todosCadernos(est)) {
      const sharedBookId = await sharedBookIdForName(c.nome);
      const entry = store.books[c.nome];
      const book = { sharedBookId, name: c.nome, color: null, order: null,
        deleted: false, editedAt: nowIso(), updatedByApp: PONTE_APP, rev: 1 };
      const r = await transact(tx => txPutBook(tx, book, entry ? entry.baseRev : 0));
      store.books[c.nome] = { sharedBookId, baseRev: r.main.rev };
    }
    // Notas
    for (const note of est.notas) {
      if (notaVazia(note) && !entryForLocal(note.id)) continue;
      if ((note.corpo || "").length > 900000) continue;
      const { draft, entry } = await buildDraft(est, note);
      if (entry && entry.baseHash === draft.contentHash) continue;
      const r = await transact(tx => txPutNote(tx, draft, entry ? entry.baseRev : 0));
      if (r.main) {
        store.map[draft.sharedId] = {
          localId: String(note.id), baseRev: r.main.rev,
          baseHash: r.main.contentHash, preserved: preservedOf(r.main)
        };
      }
    }
    // Exclusões definitivas daqui (nota mapeada que sumiu)
    const idsLocais = new Set(est.notas.map(n => String(n.id)));
    const sumidas = Object.entries(store.map)
      .filter(([, e]) => !idsLocais.has(String(e.localId)))
      .map(([sharedId]) => sharedId);
    if (sumidas.length > 20 && !store.pendingDeletes.length) {
      // Guarda de sumiço em massa: pede confirmação no painel
      store.pendingDeletes = sumidas;
      store.lastError = `${sumidas.length} notas mapeadas sumiram daqui. Confirme no painel para excluir na casa também.`;
    } else if (!store.pendingDeletes.length) {
      for (const sharedId of sumidas) {
        const entry = store.map[sharedId];
        await transact(tx => txDeleteNote(tx, sharedId,
          { baseRev: entry.baseRev, lastHash: entry.baseHash }));
        delete store.map[sharedId];
      }
    }
    saveStore();
  }

  async function sincronizarAgora() {
    if (!store.enabled || !state.user || !state.configEnabled) return;
    if (state.syncing) { state.syncQueued = true; return; }
    state.syncing = true;
    try {
      state.remoteBooks = await getAll("books");
      state.remoteNotes = await getAll("notes");
      state.remoteTombstones = await getAll("tombstones");
      await aplicarRemoto();
      await enviarLocal();
      store.lastSyncAt = nowIso();
      if (!store.pendingDeletes.length) store.lastError = "";
      saveStore();
    } catch (e) {
      store.lastError = `${e.code || "erro"}: ${e.message || e}`;
      saveStore();
      console.error("Ponte:", e);
    } finally {
      state.syncing = false;
      desenharPainel();
      if (state.syncQueued) { state.syncQueued = false; sincronizarAgora(); }
    }
  }

  function ouvirCasa() {
    pararDeOuvir();
    if (!store.enabled || !state.user) return;
    load().then(f => {
      if (!store.enabled || !state.user) return;
      const r = refs(f);
      const onErr = e => {
        store.lastError = `${e.code || "erro"}: ${e.message || e}`;
        saveStore(); desenharPainel();
      };
      state.unsubs = [
        f.fsM.onSnapshot(r.config, s => {
          state.configEnabled = !s.exists() || s.data().enabled !== false;
          desenharPainel();
        }, onErr),
        f.fsM.onSnapshot(r.notes, s => {
          state.remoteNotes = s.docs.map(d => ({ id: d.id, ...d.data() }));
          aplicarRemoto().then(desenharPainel).catch(onErr);
        }, onErr),
        f.fsM.onSnapshot(r.books, s => {
          state.remoteBooks = s.docs.map(d => ({ id: d.id, ...d.data() }));
        }, onErr),
        f.fsM.onSnapshot(r.tombstones, s => {
          state.remoteTombstones = s.docs.map(d => ({ id: d.id, ...d.data() }));
          aplicarRemoto().catch(onErr);
        }, onErr)
      ];
      state.listening = true;
    }).catch(e => {
      store.lastError = `${e.code || "erro"}: ${e.message || e}`;
      saveStore(); desenharPainel();
    });
  }
  function pararDeOuvir() {
    state.unsubs.forEach(u => { try { u(); } catch { /* ok */ } });
    state.unsubs = [];
    state.listening = false;
  }

  /* ---------- conectar / desconectar ---------- */
  async function aoEntrar(user) {
    if (!(await isOwner(user.email))) {
      const f = await load();
      await f.authM.signOut(f.auth).catch(() => {});
      state.user = null;
      store.connectError = { code: "ponte/conta-diferente",
        message: "Esta conta Google não é a dona dos cadernos. Entre com a mesma conta dos outros cadernos.",
        at: nowIso() };
      saveStore(); desenharPainel();
      return;
    }
    state.user = { uid: user.uid, email: user.email, name: user.displayName || "" };
    store.connectError = null;
    saveStore(); desenharPainel();
    if (store.enabled) { ouvirCasa(); sincronizarAgora(); }
  }
  function conectar() {
    // Trava anti-loop: um toque, uma ida ao Google, nada relança sozinho
    if (state.connecting || state.user) return;
    state.connecting = true;
    // Segura o bloqueio por PIN enquanto a janelinha do Google está aberta
    try { sessionStorage.setItem("caderno-digital-login", String(Date.now())); } catch { /* ok */ }
    if (window.CadernoSeguranca) window.CadernoSeguranca.pausar(180);
    const terminar = () => {
      state.connecting = false;
      try { sessionStorage.removeItem("caderno-digital-login"); } catch { /* ok */ }
    };
    const abrirJanela = f => {
      const provider = new f.authM.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      // Síncrono no clique (módulos aquecidos ao abrir o painel)
      return f.authM.signInWithPopup(f.auth, provider);
    };
    const promessa = state.fb ? abrirJanela(state.fb) : load().then(abrirJanela);
    Promise.resolve(promessa)
      .then(cred => aoEntrar(cred.user))
      .catch(async e => {
        // A conta pode ter entrado por trás mesmo com a janela perdida
        const f = state.fb;
        if (f && f.auth.currentUser) { await aoEntrar(f.auth.currentUser); return; }
        store.connectError = { code: e.code || "erro", message: e.message || String(e), at: nowIso() };
        saveStore();
      })
      .finally(() => { terminar(); desenharPainel(); });
  }
  async function desconectar() {
    pararDeOuvir();
    const f = await load().catch(() => null);
    if (f) await f.authM.signOut(f.auth).catch(() => {});
    state.user = null;
    desenharPainel();
  }

  /* ---------- backup e ensaio (ordem segura) ---------- */
  function fazerBackup() {
    const blob = new Blob([JSON.stringify(estadoLocal(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `caderno-digital-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    store.backupAt = nowIso();
    saveStore(); desenharPainel();
  }
  async function ensaiar() {
    if (!state.user) return;
    try {
      const [remotas, lapides] = await Promise.all([getAll("notes"), getAll("tombstones")]);
      const est = estadoLocal();
      const hashesCasa = new Set(remotas.map(d => d.contentHash));
      let enviar = 0, jaIguais = 0;
      for (const n of est.notas) {
        if (notaVazia(n)) continue;
        const { draft } = await buildDraft(est, n);
        if (hashesCasa.has(draft.contentHash)) jaIguais++; else enviar++;
      }
      const idsCasa = new Set(remotas.map(d => d.id));
      const receber = remotas.filter(d => !store.map[d.id] &&
        !(d.origins && est.notas.some(n => String(n.id) === String(d.origins.digital)))).length;
      store.dryRun = { enviar, receber, jaIguais, naCasa: remotas.length, lapides: lapides.length };
      store.dryRunAt = nowIso();
      store.lastError = "";
    } catch (e) {
      store.lastError = `${e.code || "erro"}: ${e.message || e}`;
    }
    saveStore(); desenharPainel();
  }

  /* ---------- painel ---------- */
  let painel = null;
  function montarPainel() {
    if (painel) return painel;
    painel = document.createElement("div");
    painel.className = "modal";
    painel.id = "ponteModal";
    painel.hidden = true;
    painel.innerHTML = `
      <div class="modal-card" style="max-width:520px">
        <div class="modal-head"><h2>🌉 Ponte entre cadernos</h2>
          <button class="icon-btn" id="ponteFechar" title="Fechar">✕</button></div>
        <div id="ponteCorpo" style="padding:4px 2px 8px;line-height:1.55"></div>
      </div>`;
    document.body.appendChild(painel);
    painel.addEventListener("click", e => {
      if (e.target === painel || e.target.id === "ponteFechar") painel.hidden = true;
    });
    return painel;
  }
  const fmt = iso => iso ? new Date(iso).toLocaleString("pt-BR",
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  function desenharPainel() {
    if (!painel || painel.hidden) return;
    const corpo = painel.querySelector("#ponteCorpo");
    const passo = (n, titulo, feito, extra) => `
      <p style="margin:10px 0"><strong>${feito ? "✅" : n + "."} ${titulo}</strong>${extra || ""}</p>`;
    let html = `<p>As notas circulam entre este e os outros cadernos pela casa comum.
      A ponte precisa estar <strong>ligada nos dois lados</strong>.</p>`;
    if (store.connectError)
      html += `<p style="color:#e5484d"><strong>Erro ao conectar:</strong>
        ${esc(store.connectError.code)} — ${esc(store.connectError.message)}</p>`;
    if (store.lastError)
      html += `<p style="color:#e5484d"><strong>Último erro:</strong> ${esc(store.lastError)}</p>`;
    if (!state.configEnabled)
      html += `<p style="color:#e5484d">A casa comum está desligada no interruptor geral.</p>`;

    html += passo(1, "Conectar com o Google", !!state.user,
      state.user
        ? `<br><small>Conectado como ${esc(state.user.name || state.user.email)}</small>
           <br><button class="btn ghost small" id="ponteDesconectar">Desconectar</button>`
        : `<br><button class="btn primary small" id="ponteConectar">Conectar com o Google</button>`);
    html += passo(2, "Fazer backup", !!store.backupAt,
      `${store.backupAt ? `<br><small>Backup feito em ${fmt(store.backupAt)}</small>` : ""}
       <br><button class="btn ghost small" id="ponteBackup">⬇ Fazer backup agora</button>`);
    html += passo(3, "Ensaiar sem gravar", !!store.dryRunAt,
      `${store.dryRun ? `<br><small>Ensaio de ${fmt(store.dryRunAt)}: ${store.dryRun.enviar} para enviar,
        ${store.dryRun.receber} para receber, ${store.dryRun.jaIguais} já iguais
        (${store.dryRun.naCasa} notas na casa). Nada foi gravado.</small>` : ""}
       <br><button class="btn ghost small" id="ponteEnsaio" ${state.user ? "" : "disabled"}>Ensaiar sem gravar</button>`);
    const podeLigar = state.user && store.backupAt && store.dryRunAt;
    html += passo(4, "Ligar a ponte neste aparelho", store.enabled,
      store.enabled
        ? `<br><small>Ligada${store.lastSyncAt ? " · última sincronização " + fmt(store.lastSyncAt) : ""}</small>
           <br><button class="btn ghost small" id="ponteSincronizar">Sincronizar agora</button>
           <button class="btn ghost small" id="ponteDesligar">Desligar neste aparelho</button>`
        : `<br><button class="btn primary small" id="ponteLigar" ${podeLigar ? "" : "disabled"}>
             Ligar a ponte neste aparelho</button>
           ${podeLigar ? "" : "<br><small>Complete os passos 1 a 3 primeiro.</small>"}`);
    if (store.pendingDeletes.length)
      html += `<p style="color:#e5484d">${store.pendingDeletes.length} exclusões aguardando confirmação.
        <br><button class="btn ghost small" id="ponteConfirmarExclusoes">Confirmar exclusões na casa</button>
        <button class="btn ghost small" id="ponteCancelarExclusoes">Não excluir</button></p>`;
    corpo.innerHTML = html;

    const ligar = (id, fn) => { const b = corpo.querySelector(id); if (b) b.onclick = fn; };
    ligar("#ponteConectar", conectar);
    ligar("#ponteDesconectar", desconectar);
    ligar("#ponteBackup", fazerBackup);
    ligar("#ponteEnsaio", ensaiar);
    ligar("#ponteSincronizar", sincronizarAgora);
    ligar("#ponteLigar", () => {
      store.enabled = true; saveStore();
      ouvirCasa(); sincronizarAgora(); desenharPainel();
    });
    ligar("#ponteDesligar", () => {
      store.enabled = false; saveStore();
      pararDeOuvir(); desenharPainel();
    });
    ligar("#ponteConfirmarExclusoes", async () => {
      const lista = store.pendingDeletes.slice();
      store.pendingDeletes = []; store.lastError = ""; saveStore();
      for (const sharedId of lista) {
        const entry = store.map[sharedId];
        if (!entry) continue;
        await transact(tx => txDeleteNote(tx, sharedId,
          { baseRev: entry.baseRev, lastHash: entry.baseHash })).catch(() => {});
        delete store.map[sharedId];
      }
      saveStore(); desenharPainel();
    });
    ligar("#ponteCancelarExclusoes", () => {
      store.pendingDeletes = []; store.lastError = ""; saveStore(); desenharPainel();
    });
  }
  function abrirPainel() {
    montarPainel().hidden = false;
    preload();
    desenharPainel();
  }

  /* ---------- início ---------- */
  document.addEventListener("caderno-digital-mudou", () => {
    if (store.enabled && state.user && !state.applying) sincronizarAgora();
  });
  setInterval(() => {
    if (store.enabled && state.user && !document.hidden) sincronizarAgora();
  }, 60000);
  // Se já estava ligada neste aparelho, retoma sozinha ao abrir
  // (sem abrir janela do Google: só usa a sessão já guardada)
  if (store.enabled) {
    load().then(f => {
      f.authM.onAuthStateChanged(f.auth, user => {
        if (user && !state.user) aoEntrar(user);
      });
    }).catch(() => {});
  }
  window.CadernoPonte = { abrirPainel, sincronizarAgora,
    estado: () => ({ ligada: store.enabled, conectado: !!state.user,
      backupAt: store.backupAt, dryRunAt: store.dryRunAt, lastSyncAt: store.lastSyncAt }) };
})();

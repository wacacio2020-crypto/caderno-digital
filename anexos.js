"use strict";
/* =====================================================================
 * Anexos do Caderno Digital — mesmo esquema dos outros cadernos:
 * - Arquivo pequeno (até ~700 KB): guardado na própria nota.
 * - Arquivo grande, de qualquer tipo: vai para o Google Drive do dono
 *   (pasta "Caderno Digital - Anexos"), com envio retomável e barra
 *   de progresso. A nota guarda só a referência (driveId).
 * - Se o envio ao Drive falhar ou ainda não houver login, o arquivo
 *   fica guardado neste aparelho (IndexedDB próprio) como "pendente"
 *   e pode ser enviado depois — nada se perde.
 * - PDF abre dentro da nota (visualizador embutido); imagem, áudio e
 *   vídeo também têm prévia. Arrastar, colar ou botão 📎 anexam.
 * Login do Drive: mesma conta Google da ponte (projeto ponte-cadernos),
 * pedindo a permissão drive.file (só arquivos criados por este app).
 * Depende de a API do Drive estar ligada nesse projeto no Google
 * Cloud — ver docs/CONFIGURAR_DRIVE.md. Erro exato aparece na tela.
 * ===================================================================== */
(() => {
  const LIMITE_LOCAL = 700_000;
  const PASTA_DRIVE = "Caderno Digital - Anexos";
  /* configuração pública lida do ponte.js (fonte única, sem repetir) */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const tamanhoBonito = b => {
    if (b == null) return "";
    if (b < 1024) return b + " B";
    if (b < 1024 ** 2) return (b / 1024).toFixed(0) + " KB";
    if (b < 1024 ** 3) return (b / 1024 ** 2).toFixed(1).replace(".", ",") + " MB";
    return (b / 1024 ** 3).toFixed(2).replace(".", ",") + " GB";
  };
  const iconeDe = a =>
    a.tipo === "application/pdf" ? "📕" :
    a.tipo?.startsWith("image/") ? "🖼️" :
    a.tipo?.startsWith("audio/") ? "🎵" :
    a.tipo?.startsWith("video/") ? "🎬" : "📎";
  const toast = m => window.CadernoApp?.avisar ? window.CadernoApp.avisar(m) : alert(m);

  /* ---------- cópia pendente neste aparelho (IndexedDB próprio) ---------- */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("caderno-digital-anexos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("arquivos");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function guardarPendente(id, blob) {
    const db = await idb();
    await new Promise((res, rej) => {
      const tx = db.transaction("arquivos", "readwrite");
      tx.objectStore("arquivos").put(blob, id);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  async function lerPendente(id) {
    const db = await idb();
    return new Promise((res, rej) => {
      const r = db.transaction("arquivos").objectStore("arquivos").get(id);
      r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error);
    });
  }
  async function apagarPendente(id) {
    try {
      const db = await idb();
      await new Promise(res => {
        const tx = db.transaction("arquivos", "readwrite");
        tx.objectStore("arquivos").delete(id);
        tx.oncomplete = res; tx.onerror = res;
      });
    } catch {}
  }

  /* ---------- Google Drive (login pela conta da ponte) ---------- */
  let tokenDrive = null, tokenExpira = 0, pastaId = null;
  try {
    const salvo = JSON.parse(sessionStorage.getItem("caderno-digital-drive") || "null");
    if (salvo && salvo.expira > Date.now()) { tokenDrive = salvo.token; tokenExpira = salvo.expira; }
  } catch {}
  async function configPonte() {
    if (configPonte._cfg) return configPonte._cfg;
    const txt = await (await fetch("ponte.js")).text();
    const bloco = txt.match(/PONTE_CONFIG\s*=\s*\{([\s\S]*?)\};/);
    const cfg = {};
    if (bloco) for (const m of bloco[1].matchAll(/(\w+):\s*"([^"]+)"/g)) cfg[m[1]] = m[2];
    if (!Object.keys(cfg).length) throw new Error("Configuração da ponte não encontrada.");
    configPonte._cfg = cfg;
    return configPonte._cfg;
  }
  async function conectarDrive() {
    if (tokenDrive && tokenExpira > Date.now() + 60_000) return tokenDrive;
    const cfg = await configPonte();
    const base = "https://www.gstatic.com/firebasejs/11.10.0/";
    const [{ initializeApp, getApps }, a] = await Promise.all([
      import(base + "firebase-app.js"), import(base + "firebase-auth.js")]);
    const app = getApps().find(x => x.name === "drive") || initializeApp(cfg, "drive");
    const auth = a.getAuth(app);
    const provedor = new a.GoogleAuthProvider();
    provedor.addScope("https://www.googleapis.com/auth/drive.file");
    provedor.setCustomParameters({ prompt: "select_account" });
    const resultado = await a.signInWithPopup(auth, provedor);
    const cred = a.GoogleAuthProvider.credentialFromResult(resultado);
    if (!cred?.accessToken) throw new Error("O Google não devolveu a permissão do Drive.");
    tokenDrive = cred.accessToken;
    tokenExpira = Date.now() + 55 * 60_000;
    try { sessionStorage.setItem("caderno-digital-drive", JSON.stringify({ token: tokenDrive, expira: tokenExpira })); } catch {}
    return tokenDrive;
  }
  async function driveFetch(url, opcoes = {}) {
    const token = await conectarDrive();
    const r = await fetch(url, { ...opcoes, headers: { Authorization: "Bearer " + token, ...(opcoes.headers || {}) } });
    if (!r.ok) {
      let detalhe = "";
      try { detalhe = (await r.json())?.error?.message || ""; } catch {}
      throw new Error(`Drive respondeu ${r.status}${detalhe ? ": " + detalhe : ""}`);
    }
    return r;
  }
  async function pastaDrive() {
    if (pastaId) return pastaId;
    const q = encodeURIComponent(`name='${PASTA_DRIVE}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const lista = await (await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`)).json();
    if (lista.files?.length) return pastaId = lista.files[0].id;
    const criada = await (await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: PASTA_DRIVE, mimeType: "application/vnd.google-apps.folder" })
    })).json();
    return pastaId = criada.id;
  }
  /* envio retomável: serve para arquivo de qualquer tamanho */
  async function enviarAoDrive(blob, nome, tipo, aoProgredir) {
    const pasta = await pastaDrive();
    const inicio = await driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,webViewLink", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Upload-Content-Type": tipo || "application/octet-stream", "X-Upload-Content-Length": String(blob.size) },
      body: JSON.stringify({ name: nome, parents: [pasta] })
    });
    const sessao = inicio.headers.get("Location");
    if (!sessao) throw new Error("O Drive não abriu a sessão de envio.");
    return new Promise((res, rej) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", sessao);
      xhr.setRequestHeader("Content-Type", tipo || "application/octet-stream");
      xhr.upload.onprogress = e => { if (e.lengthComputable && aoProgredir) aoProgredir(Math.round(e.loaded / e.total * 100)); };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { res(JSON.parse(xhr.responseText)); } catch { rej(new Error("Resposta do Drive sem identificação do arquivo.")); }
        } else rej(new Error(`Drive respondeu ${xhr.status} no envio: ${xhr.responseText.slice(0, 300)}`));
      };
      xhr.onerror = () => rej(new Error("Falha de rede no envio ao Drive."));
      xhr.send(blob);
    });
  }
  async function baixarDoDrive(driveId) {
    const r = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveId)}?alt=media`);
    return r.blob();
  }

  /* ---------- anexar ---------- */
  const notaAtual = () => window.CadernoApp?.notaAberta?.() || null;
  function salvarNota(n, rolar) {
    window.CadernoApp?.tocarNota?.(n); desenhar(n);
    if (rolar) $("#anexosArea")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  async function anexarArquivos(arquivos) {
    const n = notaAtual();
    if (!n) { toast("Abra uma nota para anexar."); return; }
    n.anexos = n.anexos || [];
    for (const file of arquivos) {
      const anexo = {
        id: uid(), nome: file.name || "arquivo", tipo: file.type || "application/octet-stream",
        tamanho: file.size, criadoEm: new Date().toISOString(), fonte: "local"
      };
      n.anexos.push(anexo);
      if (file.size <= LIMITE_LOCAL) {
        anexo.dados = await new Promise((res, rej) => {
          const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file);
        });
        salvarNota(n, true);
        toast(`📎 ${anexo.nome} anexado na nota`);
      } else {
        /* grande: cópia neste aparelho primeiro, depois Drive */
        anexo.fonte = "pendente-drive";
        await guardarPendente(anexo.id, file);
        salvarNota(n, true);
        await tentarEnviar(n, anexo);
      }
    }
  }
  async function tentarEnviar(n, anexo) {
    const blob = await lerPendente(anexo.id);
    if (!blob) { toast("A cópia deste aparelho não foi encontrada; anexe de novo."); return; }
    anexo.enviando = 0; desenhar(n);
    try {
      const enviado = await enviarAoDrive(blob, anexo.nome, anexo.tipo, pct => {
        anexo.enviando = pct;
        const barra = document.querySelector(`[data-anexo="${anexo.id}"] .anexo-barra i`);
        const rotulo = document.querySelector(`[data-anexo="${anexo.id}"] .anexo-estado`);
        if (barra) barra.style.width = pct + "%";
        if (rotulo) rotulo.textContent = `Enviando ao Drive… ${pct}%`;
      });
      anexo.driveId = enviado.id;
      anexo.fonte = "drive";
      delete anexo.enviando;
      await apagarPendente(anexo.id);
      salvarNota(n);
      toast(`☁️ ${anexo.nome} guardado no seu Google Drive`);
    } catch (e) {
      delete anexo.enviando;
      anexo.erroDrive = String(e.code || e.message || e);
      salvarNota(n);
      toast("Não foi ao Drive ainda (ficou neste aparelho): " + anexo.erroDrive);
    }
  }

  /* ---------- desenho dos anexos na nota ---------- */
  const urlsAbertas = new Map();
  async function urlDoAnexo(anexo) {
    if (anexo.dados) return anexo.dados;
    if (urlsAbertas.has(anexo.id)) return urlsAbertas.get(anexo.id);
    let blob = await lerPendente(anexo.id);
    if (!blob && anexo.driveId) blob = await baixarDoDrive(anexo.driveId);
    if (!blob) throw new Error("Arquivo não encontrado neste aparelho nem no Drive.");
    const url = URL.createObjectURL(blob);
    urlsAbertas.set(anexo.id, url);
    return url;
  }
  function desenhar(n) {
    const area = $("#anexosArea");
    if (!area) return;
    const anexos = (n && n.anexos) || [];
    area.hidden = !n;
    area.innerHTML = `
      <div class="anexos-head"><strong>📎 Anexos${anexos.length ? ` (${anexos.length})` : ""}</strong>
        <span>pequeno fica na nota · grande vai ao seu Google Drive</span></div>
      ${anexos.length ? `<div class="anexos-grade">${anexos.map(a => `
        <div class="anexo-card" data-anexo="${a.id}">
          <div class="anexo-previa" data-previa="${a.id}">
            ${a.tipo === "application/pdf" && a.dados ? `<iframe title="${esc(a.nome)}" src="${a.dados}"></iframe>`
              : a.tipo?.startsWith("image/") && a.dados ? `<img src="${a.dados}" alt="${esc(a.nome)}">`
              : a.tipo?.startsWith("audio/") && a.dados ? `<audio controls src="${a.dados}"></audio>`
              : a.tipo?.startsWith("video/") && a.dados ? `<video controls src="${a.dados}"></video>`
              : `<span class="anexo-icone">${iconeDe(a)}</span>`}
          </div>
          <div class="anexo-info">
            <span class="anexo-nome" title="${esc(a.nome)}">${esc(a.nome)}</span>
            <span class="anexo-estado">${tamanhoBonito(a.tamanho)} · ${
              a.enviando != null ? `Enviando ao Drive… ${a.enviando}%`
              : a.fonte === "drive" ? "☁️ no Google Drive"
              : a.fonte === "pendente-drive" ? "⏳ neste aparelho, aguardando o Drive"
              : "nesta nota"}</span>
            ${a.enviando != null ? `<span class="anexo-barra"><i style="width:${a.enviando}%"></i></span>` : ""}
            ${a.erroDrive ? `<span class="anexo-erro">${esc(a.erroDrive)}</span>` : ""}
          </div>
          <div class="anexo-acoes">
            <button type="button" class="btn ghost small" data-abrir="${a.id}">${a.tipo === "application/pdf" ? "Abrir PDF" : "Abrir"}</button>
            ${a.driveId ? `<a class="btn ghost small" target="_blank" rel="noopener" href="https://drive.google.com/file/d/${encodeURIComponent(a.driveId)}/view">No Drive</a>` : ""}
            ${a.fonte === "pendente-drive" && a.enviando == null ? `<button type="button" class="btn ghost small" data-enviar="${a.id}">Enviar ao Drive</button>` : ""}
            <button type="button" class="btn ghost small" data-remover="${a.id}">Remover</button>
          </div>
        </div>`).join("")}</div>`
      : `<p class="anexos-vazio">Nenhum anexo. Toque em 📎 Anexar, arraste o arquivo para cá ou cole (Ctrl+V).</p>`}`;
    area.querySelectorAll("[data-abrir]").forEach(b => b.onclick = async () => {
      const a = anexos.find(x => x.id === b.dataset.abrir);
      if (!a) return;
      b.disabled = true; b.textContent = "Abrindo…";
      try {
        const url = await urlDoAnexo(a);
        const previa = area.querySelector(`[data-previa="${a.id}"]`);
        if (a.tipo === "application/pdf") previa.innerHTML = `<iframe title="${esc(a.nome)}" src="${url}"></iframe>`;
        else if (a.tipo?.startsWith("image/")) previa.innerHTML = `<img src="${url}" alt="${esc(a.nome)}">`;
        else if (a.tipo?.startsWith("audio/")) previa.innerHTML = `<audio controls autoplay src="${url}"></audio>`;
        else if (a.tipo?.startsWith("video/")) previa.innerHTML = `<video controls autoplay src="${url}"></video>`;
        else window.open(url, "_blank");
      } catch (e) { toast("Não consegui abrir: " + (e.code || e.message || e)); }
      b.disabled = false; b.textContent = a.tipo === "application/pdf" ? "Abrir PDF" : "Abrir";
    });
    area.querySelectorAll("[data-enviar]").forEach(b => b.onclick = () => {
      const a = anexos.find(x => x.id === b.dataset.enviar);
      if (a && n) tentarEnviar(n, a);
    });
    area.querySelectorAll("[data-remover]").forEach(b => b.onclick = async () => {
      const a = anexos.find(x => x.id === b.dataset.remover);
      if (!a || !n) return;
      if (!confirm(`Remover o anexo “${a.nome}” desta nota?${a.driveId ? " O arquivo continua no seu Google Drive." : ""}`)) return;
      n.anexos = n.anexos.filter(x => x.id !== a.id);
      await apagarPendente(a.id);
      salvarNota(n);
      toast("Anexo removido da nota");
    });
  }

  /* ---------- ligação com a tela ---------- */
  function ligar() {
    const btn = $("#btnAnexar"), input = $("#anexoFile");
    if (btn && input) {
      btn.onclick = () => { if (!notaAtual()) { toast("Abra uma nota para anexar."); return; } input.click(); };
      input.addEventListener("change", async () => {
        if (input.files.length) await anexarArquivos([...input.files]);
        input.value = "";
      });
    }
    const editor = $("#editorCol");
    if (editor) {
      editor.addEventListener("dragover", e => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); });
      editor.addEventListener("drop", async e => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        await anexarArquivos([...e.dataTransfer.files]);
      });
    }
    document.addEventListener("paste", async e => {
      const arquivos = [...(e.clipboardData?.files || [])];
      if (arquivos.length && notaAtual()) { e.preventDefault(); await anexarArquivos(arquivos); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar);
  else ligar();

  window.CadernoAnexos = { desenhar, anexarArquivos, conectarDrive, LIMITE_LOCAL };
})();

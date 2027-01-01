"use strict";
/* Caderno Digital — web primeiro, leve.
   Mesma base serve depois para Tauri (Windows) e Capacitor (Android).
   Dados só neste aparelho (IndexedDB, com reserva em localStorage).
   Login/sincronização (Firebase) entram depois, com ok do dono. */

const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hoje = () => new Date().toISOString().slice(0, 10);

/* ---------- estrutura planejada (DeepSeek/UpNote) ---------- */
const NOTEBOOKS_PADRAO = [
  { id: "inbox",    nome: "Caixa de Entrada",   icone: "📥" },
  { id: "diario",   nome: "Diário",             icone: "📅", filhos: [
      { id: "diario-2026", nome: "2026" }, { id: "diario-2027", nome: "2027" } ] },
  { id: "projetos", nome: "Projetos",           icone: "🗂️", filhos: [
      { id: "projeto-a", nome: "Projeto A" }, { id: "projeto-b", nome: "Projeto B" } ] },
  { id: "estudos",  nome: "Estudos e Leituras", icone: "📚", filhos: [
      { id: "leitura", nome: "Notas de Leitura" }, { id: "cursos", nome: "Cursos" } ] },
  { id: "ideias",   nome: "Ideias",             icone: "💡" },
  { id: "arquivo",  nome: "Arquivo",            icone: "🗄️" },
];
/* cor própria de cada caderno/tag (visual; não mexe nos dados) */
const CORES_CADERNO = {
  todas:"#38bdf8", favoritas:"#fbbf24", lixeira:"#fb7185", inbox:"#38bdf8",
  diario:"#7c5cff", "diario-2026":"#8b6cff", "diario-2027":"#a78bfa",
  projetos:"#3ddc97", "projeto-a":"#34d399", "projeto-b":"#2dd4bf",
  estudos:"#ffb84d", leitura:"#fb923c", cursos:"#facc15",
  ideias:"#ff6b9d", arquivo:"#94a3b8",
};
const PALETA = ["#7c5cff","#38bdf8","#3ddc97","#ffb84d","#ff6b9d","#2dd4bf","#f472b6","#a3e635"];
const corDe = chave => {
  if (CORES_CADERNO[chave]) return CORES_CADERNO[chave];
  let h = 0; for (const ch of String(chave)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETA[h % PALETA.length];
};

const ESPECIAIS = [
  { id: "todas",     nome: "Todas as notas", icone: "📒" },
  { id: "favoritas", nome: "Favoritas",      icone: "⭐" },
  { id: "lixeira",   nome: "Lixeira",        icone: "🗑️" },
];

const MODELOS = [
  { id: "diaria", icone: "📅", nome: "Nota Diária", desc: "Tarefas de hoje, notas rápidas e reflexão do dia.",
    caderno: "diario-2026", tags: "#diario #status/em-andamento",
    titulo: () => `${hoje()} — Registro Diário`,
    corpo: () => `## ✅ Tarefas de Hoje\n- [ ] \n- [ ] \n- [ ] \n\n## 📝 Notas Rápidas\n\n\n## 💡 Reflexão do Dia\n\n\n## 🔗 Notas Relacionadas\n- [[]]\n` },
  { id: "reuniao", icone: "🗣️", nome: "Ata de Reunião", desc: "Pauta, discussão, decisões e itens de ação.",
    caderno: "projetos", tags: "#tipo/reunião",
    titulo: () => `${hoje()} — Reunião: [Tema]`,
    corpo: () => `**Participantes:** \n**Horário:** \n\n## 📋 Pauta\n1. \n2. \n\n## 🗣️ Discussão\n\n\n## ✅ Decisões\n- [ ] \n\n## 📌 Itens de Ação\n| Item | Responsável | Prazo |\n|------|-------------|-------|\n|      |             |       |\n` },
  { id: "leitura", icone: "📖", nome: "Nota de Leitura", desc: "Resumo, pontos-chave, citações e conexões do livro.",
    caderno: "leitura", tags: "#tipo/referência",
    titulo: () => `《Título》`,
    corpo: () => `**Autor:** \n**Status:** Lendo / Concluído\n\n## 📖 Resumo em Uma Frase\n\n\n## 💡 Pontos-Chave\n1. \n2. \n\n## ✍️ Citações\n> \n\n## 🔗 Conexões\n- [[]]\n` },
  { id: "ideia", icone: "💡", nome: "Ideia Rápida", desc: "A ideia, por que é interessante e o próximo passo.",
    caderno: "ideias", tags: "#tipo/ideia #ideia",
    titulo: () => `💡 Ideia: [Título]`,
    corpo: () => `**Data:** ${hoje()}\n**Tag:** #ideia\n\n## A ideia\n\n\n## Por que é interessante\n\n\n## Próximo passo\n- [ ] \n` },
];

function notasIniciais() {
  const agora = Date.now();
  const mk = (titulo, caderno, tags, corpo, dias, extra = {}) => ({
    id: uid() + dias, titulo, caderno, tags, corpo,
    favorita: false, fixada: false, lixeira: false,
    criadaEm: agora - dias * 864e5, atualizadaEm: agora - dias * 864e5, ...extra,
  });
  return [
    mk("2026-12-30 — Registro Diário", "diario-2026", "#diario #status/em-andamento",
      "## ✅ Tarefas de Hoje\n- [x] Revisar estrutura\n- [ ] Escrever boas-vindas\n- [ ] Organizar Caixa de Entrada\n\n## 📝 Notas Rápidas\nEstrutura definida. Próximo passo: conectar a sincronização quando estiver pronto.\n\n## 💡 Reflexão do Dia\nO caderno está mais limpo.\n\n## 🔗 Notas Relacionadas\n- [[Visão Geral — Projeto A]]\n- [[Ideia: Sistema de Tags]]\n", 0, { fixada: true }),
    mk("2026-12-29 — Registro Diário", "diario-2026", "#diario",
      "## ✅ Tarefas de Hoje\n- [x] Organizar a Caixa de Entrada\n- [x] Revisar as tags do projeto\n\n## 📝 Notas Rápidas\nTags em três eixos: prioridade, status e tipo.\n", 1),
    mk("Ata de Reunião — Projeto A", "projeto-a", "#tipo/reunião #prioridade/alta",
      "**Participantes:** \n**Horário:** \n\n## 📋 Pauta\n1. Prazos do trimestre\n2. Responsáveis pelas entregas\n\n## ✅ Decisões\n- [x] Definimos prazo e responsáveis pelas entregas do trimestre.\n", 2),
    mk("Visão Geral — Projeto A", "projeto-a", "#status/em-andamento",
      "## Objetivo\n\n\n## Próximos passos\n- [ ] \n", 2, { favorita: true }),
    mk("《Livro 1》", "leitura", "#tipo/referência",
      "**Autor:** \n**Status:** Lendo\n\n## 📖 Resumo em Uma Frase\nResumo em uma frase e pontos-chave da leitura.\n\n## 💡 Pontos-Chave\n1. \n2. \n", 3),
    mk("💡 Ideia: Sistema de Tags", "ideias", "#tipo/ideia",
      "## A ideia\nPrioridade / status / tipo — três eixos de organização.\n\n## Por que é interessante\nAcha qualquer nota por qualquer eixo.\n\n## Próximo passo\n- [ ] Testar por uma semana\n", 3),
    mk("Ideia solta", "inbox", "#prioridade/média", "Anotar antes de esquecer. Depois vai para o caderno certo.\n", 4),
  ];
}

/* ---------- armazenamento: IndexedDB + reserva localStorage ---------- */
const DB_NOME = "caderno-digital", STORE = "estado";
function idbAbrir() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NOME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function guardar(estado) {
  try {
    const db = await idbAbrir();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(JSON.stringify(estado), "v1");
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  } catch { localStorage.setItem("caderno-digital-v1", JSON.stringify(estado)); }
}
async function carregar() {
  try {
    const db = await idbAbrir();
    const txt = await new Promise((res, rej) => {
      const req = db.transaction(STORE).objectStore(STORE).get("v1");
      req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
    });
    if (txt) return JSON.parse(txt);
  } catch { /* cai para a reserva */ }
  const txt = localStorage.getItem("caderno-digital-v1");
  return txt ? JSON.parse(txt) : null;
}

/* ---------- estado ---------- */
let estado = { cadernos: NOTEBOOKS_PADRAO, notas: [] };
let vista = "diario";           // id de caderno, especial ou "tag:#..."
let notaAbertaId = null;
let busca = "";
let previa = false;
let salvarTimer = null;

const todosCadernos = () => estado.cadernos.flatMap(c => [c, ...(c.filhos || [])]);
const nomeCaderno = id => (todosCadernos().find(c => c.id === id) || {}).nome || id;
const notaAberta = () => estado.notas.find(n => n.id === notaAbertaId) || null;

function persistir() {
  $("#saveState").textContent = "Salvando…";
  clearTimeout(salvarTimer);
  salvarTimer = setTimeout(async () => {
    await guardar(estado);
    $("#saveState").textContent = "Salvo neste aparelho ✓";
    document.dispatchEvent(new CustomEvent("caderno-digital-mudou"));
  }, 350);
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(t._timer); t._timer = setTimeout(() => t.hidden = true, 2600);
}
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tagsDe = n => (n.tags || "").split(/\s+/).filter(t => t.startsWith("#"));

/* ---------- contagens e filtros ---------- */
function idsDoCaderno(id) {
  const c = estado.cadernos.find(x => x.id === id);
  return c ? [c.id, ...(c.filhos || []).map(f => f.id)] : [id];
}
function notasDaVista() {
  let lista = estado.notas.slice();
  if (busca && vista !== "lixeira") lista = lista.filter(n => !n.lixeira); // busca é global
  else if (vista === "lixeira") lista = lista.filter(n => n.lixeira);
  else {
    lista = lista.filter(n => !n.lixeira);
    if (vista === "favoritas") lista = lista.filter(n => n.favorita);
    else if (vista.startsWith("tag:")) lista = lista.filter(n => tagsDe(n).includes(vista.slice(4)));
    else if (vista !== "todas") { const ids = idsDoCaderno(vista); lista = lista.filter(n => ids.includes(n.caderno)); }
  }
  if (busca) {
    const q = busca.toLowerCase();
    lista = lista.filter(n => (n.titulo + " " + n.corpo + " " + n.tags + " " + nomeCaderno(n.caderno)).toLowerCase().includes(q));
  }
  const ordem = $("#sortSelect").value;
  const pos = n => (typeof n.ordem === "number" && isFinite(n.ordem)) ? n.ordem : Infinity;
  lista.sort((a, b) =>
    (b.fixada - a.fixada) ||
    (ordem === "manual" ? (pos(a) - pos(b)) || (b.atualizadaEm - a.atualizadaEm)
     : ordem === "az" ? a.titulo.localeCompare(b.titulo, "pt-BR")
     : ordem === "old" ? a.atualizadaEm - b.atualizadaEm
     : b.atualizadaEm - a.atualizadaEm));
  return lista;
}
function contagem(id) {
  if (id === "todas") return estado.notas.filter(n => !n.lixeira).length;
  if (id === "favoritas") return estado.notas.filter(n => !n.lixeira && n.favorita).length;
  if (id === "lixeira") return estado.notas.filter(n => n.lixeira).length;
  const ids = idsDoCaderno(id);
  return estado.notas.filter(n => !n.lixeira && ids.includes(n.caderno)).length;
}

/* ---------- desenho: cadernos e tags ---------- */
function desenharCadernos() {
  const nav = $("#notebookTree");
  const item = (c, filho = false) =>
    `<button class="nb-item ${filho ? "child" : ""} ${vista === c.id ? "active" : ""}" data-vista="${c.id}" style="--c:${corDe(c.id)}">
       <span class="nb-dot"></span><span>${filho ? "" : (c.icone || "📓") + " "}${esc(c.nome)}</span>
       <span class="count">${contagem(c.id)}</span></button>`;
  nav.innerHTML =
    ESPECIAIS.slice(0, 2).map(c => item(c)).join("") +
    `<div class="nb-sep"></div>` +
    estado.cadernos.map(c => item(c) + (c.filhos || []).map(f => item(f, true)).join("")).join("") +
    `<div class="nb-sep"></div>` + item(ESPECIAIS[2]);
  nav.querySelectorAll("[data-vista]").forEach(b => b.onclick = () => { vista = b.dataset.vista; desenharTudo(); mostrarVista("notas"); });

  const tags = {};
  estado.notas.filter(n => !n.lixeira).forEach(n => tagsDe(n).forEach(t => tags[t] = (tags[t] || 0) + 1));
  $("#tagList").innerHTML = Object.entries(tags).sort((a, b) => b[1] - a[1])
    .map(([t, q]) => `<button class="tag-chip ${vista === "tag:" + t ? "active" : ""}" data-tag="${esc(t)}" style="--c:${corDe(t)}">${esc(t)}<span class="count">${q}</span></button>`).join("")
    || `<span style="color:var(--text3);font-size:12.5px">Sem tags ainda</span>`;
  $("#tagList").querySelectorAll("[data-tag]").forEach(b => b.onclick = () => { vista = "tag:" + b.dataset.tag; desenharTudo(); mostrarVista("notas"); });
}

/* ---------- desenho: lista de notas ---------- */
function tituloVista() {
  if (vista.startsWith("tag:")) return vista.slice(4);
  const esp = ESPECIAIS.find(c => c.id === vista);
  return esp ? esp.nome : nomeCaderno(vista);
}
function desenharLista() {
  const lista = notasDaVista();
  $("#listTitle").textContent = busca ? `Busca: “${busca}”` : tituloVista();
  $("#listCount").textContent = `${lista.length} nota${lista.length === 1 ? "" : "s"}`;
  $("#emptyList").hidden = lista.length > 0;
  $("#noteList").innerHTML = lista.map((n, i) => {
    const grupo = lista.filter(x => !!x.fixada === !!n.fixada);
    const gi = grupo.indexOf(n);
    return `
    <article class="note-card ${n.id === notaAbertaId ? "active" : ""}" data-nota="${n.id}" tabindex="0" role="button" aria-label="${esc(n.titulo || "Sem título")}">
      <div class="card-drag" data-arrastar="${n.id}" title="Arrastar nota até a posição desejada" aria-label="Arrastar nota até a posição desejada">⠿</div>
      <div class="card-main">
        <h3>${n.fixada ? "📌" : ""}${esc(n.titulo || "Sem título")}${n.favorita ? '<span class="fav">★</span>' : ""}${(n.anexos||[]).length ? '<span class="fav" title="Tem anexo">📎</span>' : ""}</h3>
        <p>${esc(n.corpo.replace(/[#>*`\-|\[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140)) || "Nota vazia"}</p>
        <div class="card-meta">
          ${tagsDe(n).slice(0, 3).map(t => `<span class="mini-tag" style="--c:${corDe(t)}">${esc(t)}</span>`).join("")}
          <span class="card-date">${new Date(n.atualizadaEm).toLocaleDateString("pt-BR")}</span>
        </div>
      </div>
      <div class="card-move" aria-label="Reorganizar nota">
        <button type="button" data-mover="subir" data-id="${n.id}" title="Subir nota — clique ou segure para ir subindo" aria-label="Subir nota, clique ou segure" ${gi === 0 ? "disabled" : ""}>▲</button>
        <button type="button" data-mover="descer" data-id="${n.id}" title="Descer nota — clique ou segure para ir descendo" aria-label="Descer nota, clique ou segure" ${gi === grupo.length - 1 ? "disabled" : ""}>▼</button>
        <button type="button" data-mover="posicao" data-id="${n.id}" title="Mover para posição…" aria-label="Mover para posição" ${grupo.length < 2 ? "disabled" : ""}>✋</button>
      </div>
    </article>`;
  }).join("");
  $("#noteList").querySelectorAll("[data-nota]").forEach(b => {
    b.onclick = e => { if (!e.target.closest("[data-mover],[data-arrastar]") && Date.now() > suprimirCliqueAte) abrirNota(b.dataset.nota); };
    b.onkeydown = e => { if ((e.key === "Enter" || e.key === " ") && !e.target.closest("[data-mover]")) { e.preventDefault(); abrirNota(b.dataset.nota); } };
  });
  $("#noteList").querySelectorAll("[data-mover]").forEach(b => {
    b.onclick = e => {
      e.stopPropagation();
      if (Date.now() <= suprimirCliqueAte) return; /* o clique do soltar já moveu */
      if (b.dataset.mover === "posicao") abrirMoverPara(b.dataset.id);
      else moverNota(b.dataset.id, b.dataset.mover === "subir" ? -1 : 1);
    };
    if (b.dataset.mover !== "posicao")
      b.onpointerdown = e => iniciarSegurar(e, b.dataset.id, b.dataset.mover === "subir" ? -1 : 1);
  });
  $("#noteList").querySelectorAll("[data-arrastar]").forEach(a =>
    a.onpointerdown = e => iniciarArrasto(e, a.dataset.arrastar));
}

/* ---------- subir / descer / arrastar / mover para posição ----------
   ▲▼: clique anda uma casa; SEGURAR vai subindo/descendo casa a
   casa até soltar. ⠿ é a alça: arrasta a nota (mouse ou toque) até
   a posição desejada, mostrando onde vai soltar. ✋ continua abrindo
   a lista numerada. A ordem fica guardada na nota (campo ordem, que
   a ponte leva como order) e a lista passa para "Minha ordem".
   Fixadas continuam no topo: mover não fixa/desafixa. */
let suprimirCliqueAte = 0;
function sequenciaCompleta(ordemAntes) {
  return estado.notas.filter(n => !n.lixeira).slice().sort((a, b) =>
    (b.fixada - a.fixada) ||
    ((ordemAntes === "manual" ? ((typeof a.ordem === "number" ? a.ordem : 1e15) - (typeof b.ordem === "number" ? b.ordem : 1e15)) : 0) ||
     (ordemAntes === "az" ? a.titulo.localeCompare(b.titulo, "pt-BR")
      : ordemAntes === "old" ? a.atualizadaEm - b.atualizadaEm
      : b.atualizadaEm - a.atualizadaEm)));
}
function rolarParaCard(card) {
  const col = card.closest(".col");
  if (!col) { card.scrollIntoView({ block: "nearest" }); return; }
  const c = col.getBoundingClientRect(), r = card.getBoundingClientRect();
  if (r.top < c.top + 8) col.scrollTop -= (c.top + 8 - r.top);
  else if (r.bottom > c.bottom - 8) col.scrollTop += (r.bottom - (c.bottom - 8));
}
function aplicarOrdem(todas, idMovida, msg) {
  const agora = Date.now();
  todas.forEach((n, i) => {
    const nova = (i + 1) * 10;
    if (n.ordem !== nova) { n.ordem = nova; n.atualizadaEm = agora; }
  });
  try { localStorage.setItem("caderno-digital-ordem", "manual"); } catch {}
  persistir(); desenharLista();
  const card = document.querySelector(`.note-card[data-nota="${idMovida}"]`);
  if (card) rolarParaCard(card);
  if (msg) toast(msg);
}
function moverNota(id, direcao, silencioso = false) {
  const visiveis = notasDaVista();
  const idx = visiveis.findIndex(n => n.id === id);
  const alvo = visiveis[idx + direcao];
  if (idx < 0 || !alvo || !!alvo.fixada !== !!visiveis[idx].fixada) return false;
  const sel = $("#sortSelect");
  const ordemAntes = sel.value;
  sel.value = "manual";
  const todas = sequenciaCompleta(ordemAntes);
  const ia = todas.findIndex(n => n.id === id);
  const ib = todas.findIndex(n => n.id === alvo.id);
  [todas[ia], todas[ib]] = [todas[ib], todas[ia]];
  aplicarOrdem(todas, id, silencioso ? "" : (direcao < 0 ? "Nota subiu ▲" : "Nota desceu ▼"));
  return true;
}
/* segurar ▲▼: anda casa a casa até soltar (soltou, parou) */
let segurar = null;
function iniciarSegurar(e, id, direcao) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  pararSegurar(false);
  segurar = { id, direcao, passos: 0, timer: null };
  const passo = () => {
    if (!segurar) return;
    if (!moverNota(id, direcao, true)) { pararSegurar(true); return; }
    segurar.passos++;
    const btn = document.querySelector(`.note-card[data-nota="${id}"] [data-mover="${direcao < 0 ? "subir" : "descer"}"]`);
    if (btn) btn.classList.add("segurando");
    /* primeira repetição espera um pouco; depois acelera de leve */
    const espera = segurar.passos === 1 ? 420 : Math.max(120, 235 - segurar.passos * 10);
    segurar.timer = setTimeout(passo, espera);
  };
  const soltar = () => pararSegurar(true);
  segurar.soltar = soltar;
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  window.addEventListener("blur", soltar);
  passo();
}
function pararSegurar(avisar) {
  if (!segurar) return;
  const { id, direcao, passos, timer, soltar } = segurar;
  segurar = null;
  clearTimeout(timer);
  window.removeEventListener("pointerup", soltar);
  window.removeEventListener("pointercancel", soltar);
  window.removeEventListener("blur", soltar);
  suprimirCliqueAte = Date.now() + 450;
  document.querySelectorAll(".card-move button.segurando").forEach(b => b.classList.remove("segurando"));
  if (avisar && passos > 0) {
    const visiveis = notasDaVista();
    const nota = visiveis.find(n => n.id === id);
    const grupo = nota ? visiveis.filter(x => !!x.fixada === !!nota.fixada) : [];
    const pos = grupo.findIndex(n => n.id === id) + 1;
    toast(passos === 1
      ? (direcao < 0 ? "Nota subiu ▲" : "Nota desceu ▼")
      : `Nota ${direcao < 0 ? "subiu" : "desceu"} para a posição ${pos} de ${grupo.length} ${direcao < 0 ? "▲" : "▼"}`);
  }
}
/* alça ⠿: arrastar a nota até a posição desejada (mouse e toque) */
let arrasto = null;
function iniciarArrasto(e, id) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const listaEl = $("#noteList");
  const visiveis = notasDaVista();
  const nota = visiveis.find(n => n.id === id);
  if (!nota) return;
  const grupo = visiveis.filter(x => !!x.fixada === !!nota.fixada);
  if (grupo.length < 2) return;
  listaEl.classList.add("arrastando-lista");
  const cards = grupo.map(n => listaEl.querySelector(`.note-card[data-nota="${n.id}"]`)).filter(Boolean);
  const card = cards.find(c => c.dataset.nota === id);
  if (!card) { listaEl.classList.remove("arrastando-lista"); return; }
  const rects = cards.map(c => c.getBoundingClientRect());
  const orig = cards.indexOf(card);
  const col = card.closest(".col");
  const indicador = document.createElement("div");
  indicador.className = "drop-indicator";
  indicador.innerHTML = `<span></span>`;
  listaEl.appendChild(indicador);
  arrasto = {
    id, card, cards, rects, orig, alvo: orig, grupo,
    startY: e.clientY, lastY: e.clientY,
    altura: card.offsetHeight, gap: 12,
    topoGrupo: rects[0].top, baseGrupo: rects[rects.length - 1].bottom,
    listaTopo: listaEl.getBoundingClientRect().top,
    col, scrollInicial: col ? col.scrollTop : 0, timer: null,
  };
  card.classList.add("arrastando");
  cards.forEach(c => { if (c !== card) c.classList.add("deslocando"); });
  document.body.classList.add("arrastando-nota");
  const mover = ev => { arrasto.lastY = ev.clientY; atualizarArrasto(); };
  const soltar = () => terminarArrasto();
  arrasto.mover = mover; arrasto.soltar = soltar;
  window.addEventListener("pointermove", mover, { passive: false });
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  /* rolagem automática ao encostar nas bordas da lista */
  arrasto.timer = setInterval(() => {
    if (!arrasto || !arrasto.col) return;
    const c = arrasto.col.getBoundingClientRect();
    if (arrasto.lastY < c.top + 34) arrasto.col.scrollTop -= 10;
    else if (arrasto.lastY > c.bottom - 34) arrasto.col.scrollTop += 10;
    else return;
    atualizarArrasto();
  }, 16);
  atualizarArrasto();
}
function atualizarArrasto() {
  if (!arrasto) return;
  const a = arrasto;
  const scrollDelta = a.col ? a.col.scrollTop - a.scrollInicial : 0;
  const dyBruto = (a.lastY - a.startY) + scrollDelta;
  const dyMin = a.topoGrupo - a.rects[a.orig].top;
  const dyMax = a.baseGrupo - a.rects[a.orig].bottom;
  const dy = Math.max(dyMin, Math.min(dyMax, dyBruto));
  a.card.style.transform = `translateY(${dy}px) scale(1.02)`;
  /* posição alvo: quantos centros dos outros ficaram acima do dedo/mouse */
  const yConteudo = a.lastY + scrollDelta;
  let alvo = 0;
  a.cards.forEach((c, i) => {
    if (i === a.orig) return;
    const centro = (a.rects[i].top + a.rects[i].bottom) / 2;
    if (centro < yConteudo) alvo++;
  });
  a.alvo = Math.max(0, Math.min(a.cards.length - 1, alvo));
  const desloc = a.altura + a.gap;
  a.cards.forEach((c, i) => {
    if (i === a.orig) return;
    let t = 0;
    if (a.orig < a.alvo && i > a.orig && i <= a.alvo) t = -desloc;
    else if (a.orig > a.alvo && i < a.orig && i >= a.alvo) t = desloc;
    c.style.transform = t ? `translateY(${t}px)` : "";
  });
  /* linha mostrando onde vai soltar */
  const semEla = a.cards.filter((_, i) => i !== a.orig);
  const antes = semEla.slice(0, a.alvo);
  const topoDestino = (a.topoGrupo - a.listaTopo)
    + antes.reduce((soma, c) => soma + c.offsetHeight + a.gap, 0);
  const ind = a.card.parentElement.querySelector(".drop-indicator");
  if (ind) {
    ind.style.top = `${topoDestino - 7}px`;
    ind.querySelector("span").textContent = `Solte aqui — posição ${a.alvo + 1} de ${a.cards.length}`;
  }
}
function terminarArrasto() {
  if (!arrasto) return;
  const a = arrasto;
  arrasto = null;
  clearInterval(a.timer);
  window.removeEventListener("pointermove", a.mover);
  window.removeEventListener("pointerup", a.soltar);
  window.removeEventListener("pointercancel", a.soltar);
  document.body.classList.remove("arrastando-nota");
  suprimirCliqueAte = Date.now() + 450;
  if (a.alvo !== a.orig) moverNotaParaPosicao(a.id, a.alvo + 1);
  else desenharLista();
}
/* destino = posição final (1 = primeira) dentro do grupo visível
   (fixadas entre si, demais entre si), na vista atual */
function moverNotaParaPosicao(id, destino) {
  const visiveis = notasDaVista();
  const nota = visiveis.find(n => n.id === id);
  if (!nota) return false;
  const grupo = visiveis.filter(x => !!x.fixada === !!nota.fixada);
  const atual = grupo.findIndex(n => n.id === id);
  destino = Math.max(1, Math.min(grupo.length, Math.round(destino) || 0));
  if (!destino || destino - 1 === atual) { toast(`A nota já está na posição ${atual + 1}`); return false; }
  const sel = $("#sortSelect");
  const ordemAntes = sel.value;
  sel.value = "manual";
  const todas = sequenciaCompleta(ordemAntes);
  const novoGrupo = grupo.filter(n => n.id !== id);
  novoGrupo.splice(destino - 1, 0, nota);
  /* notas fora do filtro mantêm o lugar: só os lugares do grupo mudam */
  const lugares = todas.map((n, i) => grupo.some(g => g.id === n.id) ? i : -1).filter(i => i >= 0);
  lugares.forEach((lugar, k) => { todas[lugar] = novoGrupo[k]; });
  aplicarOrdem(todas, id, `Nota movida para a posição ${destino} de ${grupo.length} ✋`);
  return true;
}
function abrirMoverPara(id) {
  const visiveis = notasDaVista();
  const nota = visiveis.find(n => n.id === id);
  if (!nota) return;
  const grupo = visiveis.filter(x => !!x.fixada === !!nota.fixada);
  const atual = grupo.findIndex(n => n.id === id) + 1;
  document.querySelector("#moverModal")?.remove();
  const modal = document.createElement("div");
  modal.id = "moverModal"; modal.className = "modal";
  modal.innerHTML = `
    <div class="modal-card mover-card" role="dialog" aria-label="Mover nota para posição">
      <div class="modal-head"><h2>✋ Mover para…</h2><button class="icon-btn" data-fechar aria-label="Fechar">✕</button></div>
      <p class="mover-desc">“${esc(nota.titulo || "Sem título")}” está na posição <strong>${atual} de ${grupo.length}</strong>${nota.fixada ? " (entre as fixadas)" : (visiveis.some(x => x.fixada) ? " (depois das fixadas, que ficam no topo)" : "")}. Toque na posição desejada ou digite o número:</p>
      <div class="mover-lista">
        ${grupo.map((n, i) => `<button type="button" class="mover-pos ${n.id === id ? "atual" : ""}" data-pos="${i + 1}" ${n.id === id ? "disabled" : ""}>
          <span class="mover-num">${i + 1}</span><span class="mover-titulo">${esc(n.titulo || "Sem título")}</span>${n.id === id ? '<span class="mover-aqui">← está aqui</span>' : ""}
        </button>`).join("")}
      </div>
      <form class="mover-form">
        <label>Ir para a posição <input type="number" min="1" max="${grupo.length}" step="1" value="${atual}" aria-label="Posição desejada"> de ${grupo.length}</label>
        <button type="submit" class="btn primary">Mover</button>
        <button type="button" class="btn ghost" data-fechar>Cancelar</button>
      </form>
    </div>`;
  document.body.appendChild(modal);
  const fechar = () => { modal.remove(); document.removeEventListener("keydown", escFecha); };
  const escFecha = e => { if (e.key === "Escape") fechar(); };
  document.addEventListener("keydown", escFecha);
  modal.addEventListener("click", e => { if (e.target === modal) fechar(); });
  modal.querySelectorAll("[data-fechar]").forEach(b => b.onclick = fechar);
  modal.querySelectorAll("[data-pos]").forEach(b => b.onclick = () => {
    if (moverNotaParaPosicao(id, Number(b.dataset.pos))) fechar();
  });
  modal.querySelector(".mover-form").onsubmit = e => {
    e.preventDefault();
    const v = Number(modal.querySelector("input[type=number]").value);
    if (!(v >= 1 && v <= grupo.length)) { toast(`Digite uma posição de 1 a ${grupo.length}`); return; }
    if (moverNotaParaPosicao(id, v)) fechar();
  };
  modal.querySelector("input[type=number]").select();
}

/* ---------- editor ---------- */
function desenharEditor() {
  const n = notaAberta();
  $("#editorEmpty").hidden = !!n;
  $("#editorMain").hidden = !n;
  $("#editorCol").classList.toggle("open", !!n);
  if (!n) return;
  if (document.activeElement !== $("#noteTitle")) $("#noteTitle").value = n.titulo;
  if (document.activeElement !== $("#noteTags")) $("#noteTags").value = n.tags;
  if (document.activeElement !== $("#noteBody")) $("#noteBody").value = n.corpo;
  $("#noteNotebook").innerHTML = todosCadernos()
    .map(c => `<option value="${c.id}" ${c.id === n.caderno ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
  $("#btnFav").textContent = n.favorita ? "★" : "☆";
  $("#btnFav").classList.toggle("active", n.favorita);
  $("#btnFixar").classList.toggle("active", n.fixada);
  $("#trashBanner").hidden = !n.lixeira;
  $("#btnTrash").style.display = n.lixeira ? "none" : "";
  $("#noteMeta").textContent = nomeCaderno(n.caderno);
  /* marcador de fita na cor do caderno da nota (tema Papel) */
  $("#editorMain").style.setProperty("--ribbon", corDe(n.caderno));
  $("#wordCount").textContent = `${(n.corpo.trim().match(/\S+/g) || []).length} palavras`;
  $("#updatedAt").textContent = "Editada em " + new Date(n.atualizadaEm).toLocaleString("pt-BR");
  $("#noteBody").hidden = previa;
  $("#notePreview").hidden = !previa;
  $("#btnPreview").textContent = previa ? "Editar" : "Prévia";
  if (previa) $("#notePreview").innerHTML = markdown(n.corpo);
  if (window.CadernoAnexos) window.CadernoAnexos.desenhar(n);
}
function desenharTudo() { desenharCadernos(); desenharLista(); desenharEditor(); }

function abrirNota(id) { notaAbertaId = id; previa = false; desenharLista(); desenharEditor(); mostrarVista("editor"); }
function tocar(n) { n.atualizadaEm = Date.now(); persistir(); }

function criarNota({ titulo = "Nova nota", corpo = "", caderno, tags = "" } = {}) {
  const destino = caderno || (todosCadernos().some(c => c.id === vista) ? vista : "inbox");
  const n = { id: uid(), titulo, corpo, caderno: destino, tags,
              favorita: false, fixada: false, lixeira: false,
              criadaEm: Date.now(), atualizadaEm: Date.now() };
  const ordens = estado.notas.filter(x => typeof x.ordem === "number").map(x => x.ordem);
  n.ordem = ordens.length ? Math.min(...ordens) - 10 : 10;
  estado.notas.unshift(n);
  if (vista === "lixeira" || vista === "favoritas" || vista.startsWith("tag:")) vista = destino;
  notaAbertaId = n.id; previa = false;
  persistir(); desenharTudo(); mostrarVista("editor");
  $("#noteTitle").focus(); $("#noteTitle").select();
  return n;
}

/* ---------- markdown simples (prévia) ---------- */
function markdown(txt) {
  const linhas = esc(txt).split("\n"); let html = "", emLista = false, emTabela = false;
  const inline = s => s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/\[\[(.+?)\]\]/g, '<a href="#">[[$1]]</a>');
  for (const l of linhas) {
    const tarefa = l.match(/^\s*- \[( |x)\] (.*)/i);
    if (tarefa) {
      if (!emLista) { html += "<ul>"; emLista = true; }
      const feita = tarefa[1].toLowerCase() === "x";
      html += `<li class="${feita ? "task-done" : ""}">${feita ? "☑" : "☐"} ${inline(tarefa[2])}</li>`; continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      if (/^\s*\|[\s\-|]+\|\s*$/.test(l)) continue;
      if (!emTabela) { html += "<table>"; emTabela = true; }
      html += "<tr>" + l.trim().slice(1, -1).split("|").map(c => `<td>${inline(c.trim())}</td>`).join("") + "</tr>"; continue;
    }
    if (emTabela) { html += "</table>"; emTabela = false; }
    const item = l.match(/^\s*[-*] (.*)/), num = l.match(/^\s*\d+\. (.*)/);
    if (item || num) {
      if (!emLista) { html += "<ul>"; emLista = true; }
      html += `<li>${inline((item || num)[1])}</li>`; continue;
    }
    if (emLista) { html += "</ul>"; emLista = false; }
    if (/^### /.test(l)) html += `<h3>${inline(l.slice(4))}</h3>`;
    else if (/^## /.test(l)) html += `<h2>${inline(l.slice(3))}</h2>`;
    else if (/^# /.test(l)) html += `<h1>${inline(l.slice(2))}</h1>`;
    else if (/^&gt; /.test(l)) html += `<blockquote>${inline(l.slice(5))}</blockquote>`;
    else if (l.trim()) html += `<p>${inline(l)}</p>`;
  }
  if (emLista) html += "</ul>";
  if (emTabela) html += "</table>";
  return html || "<p style='color:var(--text3)'>Nota vazia.</p>";
}

/* ---------- temas (escolha guardada neste aparelho) ---------- */
const TEMAS = [
  { id: "papel", nome: "Papel", desc: "caderno de verdade", cor: "#2e6b4f", amostra: ["#e9dcbf", "#fbf6ea", "#fffdf6", "#b3543f"] },
  { id: "indigo", nome: "Índigo", desc: "escuro índigo/ciano", cor: "#0b0d12", amostra: ["#0d1120", "#141a2e", "#1d2745", "#38bdf8"] },
  { id: "claro", nome: "Claro", desc: "limpo e luminoso", cor: "#eef1f8", amostra: ["#ffffff", "#f4f6fc", "#eef1f8", "#6d4aff"] },
  { id: "preto", nome: "Preto premium", desc: "preto com dourado", cor: "#000000", amostra: ["#08080a", "#101014", "#1a1a20", "#d4a94e"] },
  { id: "lousa", nome: "Lousa de Giz", desc: "quadro verde de giz", cor: "#173d2c", amostra: ["#1d4a36", "#24573f", "#2b6a4c", "#f5eeda"] },
  { id: "jornal", nome: "Jornal Antigo", desc: "papel de jornal serifado", cor: "#efe6d0", amostra: ["#f4ecd9", "#efe6d0", "#fbf6ea", "#8a2f2b"] },
  { id: "ceu", nome: "Céu Noturno", desc: "estrelas e lua dourada", cor: "#0a1030", amostra: ["#0d1440", "#121b52", "#1a2568", "#f0d48a"] },
  { id: "floresta", nome: "Floresta", desc: "verdes e tronco marrom", cor: "#12261a", amostra: ["#3a2a1c", "#173524", "#1e4630", "#7bc47f"] },
  { id: "aquario", nome: "Aquário", desc: "água azul e bolhas", cor: "#063a4a", amostra: ["#07566b", "#0a6b84", "#0e829e", "#7fe7dc"] },
  { id: "maquina", nome: "Máquina de Escrever", desc: "folha datilografada", cor: "#e8e2d4", amostra: ["#ddd5c2", "#e8e2d4", "#fbf8ef", "#222222"] },
  { id: "neon", nome: "Neon Cyberpunk", desc: "preto, rosa e ciano neon", cor: "#07030f", amostra: ["#120626", "#1a0a38", "#240f4d", "#ff2ea6"] },
  { id: "aquarela", nome: "Aquarela", desc: "manchas pastel de tinta", cor: "#f6efe8", amostra: ["#fdeef2", "#eef6fd", "#f3fbf0", "#e58bb1"] },
  { id: "biblioteca", nome: "Biblioteca", desc: "madeira escura e dourado", cor: "#2a1a10", amostra: ["#3a2415", "#2a1a10", "#f3e5c8", "#d4a94e"] },
  { id: "cafe", nome: "Café", desc: "creme e espresso", cor: "#f1e4d3", amostra: ["#4a2f22", "#f1e4d3", "#fbf3e6", "#b3543f"] },
];
const COR_TEMA = Object.fromEntries(TEMAS.map(t => [t.id, t.cor]));
function aplicarTema(tema, persistir = true) {
  document.documentElement.dataset.theme = tema;
  /* prévia ao passar o mouse não grava: só o clique confirma e guarda */
  if (persistir) { try { localStorage.setItem("caderno-digital-tema", tema); } catch {} }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && COR_TEMA[tema]) meta.content = COR_TEMA[tema];
  document.querySelectorAll("[data-tema]").forEach(b => {
    b.classList.toggle("active", b.dataset.tema === tema);
    b.setAttribute("aria-checked", b.dataset.tema === tema ? "true" : "false");
  });
  const atual = TEMAS.find(t => t.id === tema) || TEMAS[0];
  const rotulo = $("#temaAtual"); if (rotulo) rotulo.textContent = atual.nome;
  const sw = $("#temaSwatch");
  if (sw) sw.style.background = `linear-gradient(90deg, ${atual.amostra[0]} 0 34%, ${atual.amostra[1]} 34% 67%, ${atual.amostra[2]} 67% 100%)`;
}
/* ---------- eventos ---------- */

/* celular: uma coluna por vez (Cadernos → Notas → Nota) */
function mostrarVista(v) {
  document.body.dataset.view = v;
  document.querySelectorAll("[data-mobile-view]").forEach(b =>
    b.classList.toggle("active", b.dataset.mobileView === v));
}

function ligarEventos() {
  document.querySelectorAll("[data-mobile-view]").forEach(b =>
    b.onclick = () => mostrarVista(b.dataset.mobileView));
  const voltar = $("#btnVoltarNotas");
  if (voltar) voltar.onclick = () => mostrarVista("notas");
  /* menu em cascata de temas: amostras visuais, prévia ao passar o mouse */
  const grade = $("#temaGrade"), painel = $("#temaPainel"), btnTema = $("#btnTema");
  grade.innerHTML = TEMAS.map(t => `
    <button class="theme-option" role="menuitemradio" data-tema="${t.id}" title="${t.nome} — ${t.desc}">
      <span class="theme-swatch" aria-hidden="true">
        <i style="background:${t.amostra[0]}"></i><i style="background:${t.amostra[1]}"></i><i style="background:${t.amostra[2]}"></i>
        <b style="background:${t.amostra[3]}"></b>
      </span>
      <span class="theme-option-text"><strong>${t.nome}</strong><small>${t.desc}</small></span>
      <span class="theme-check" aria-hidden="true">✓</span>
    </button>`).join("");
  aplicarTema(document.documentElement.dataset.theme || "papel");
  let temaConfirmado = document.documentElement.dataset.theme || "papel";
  const fecharPainel = (reverter = true) => {
    painel.hidden = true; btnTema.setAttribute("aria-expanded", "false");
    if (reverter && document.documentElement.dataset.theme !== temaConfirmado)
      aplicarTema(temaConfirmado);
  };
  btnTema.onclick = e => {
    e.stopPropagation();
    const abrir = painel.hidden;
    painel.hidden = !abrir;
    btnTema.setAttribute("aria-expanded", abrir ? "true" : "false");
    if (abrir) temaConfirmado = document.documentElement.dataset.theme;
  };
  painel.addEventListener("click", e => e.stopPropagation());
  document.addEventListener("click", () => { if (!painel.hidden) fecharPainel(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !painel.hidden) fecharPainel(); });
  grade.querySelectorAll("[data-tema]").forEach(b => {
    b.addEventListener("mouseenter", () => aplicarTema(b.dataset.tema, false));
    b.addEventListener("focus", () => aplicarTema(b.dataset.tema, false));
    const confirmar = () => {
      if (painel.hidden && temaConfirmado === b.dataset.tema) return;
      temaConfirmado = b.dataset.tema;
      aplicarTema(b.dataset.tema);
      fecharPainel(false);
      toast(`Tema ${b.querySelector("strong")?.textContent || b.dataset.tema} aplicado`);
    };
    /* confirma já no apertar do mouse: a prévia muda o tamanho da barra e o
       painel pode se mexer antes do clique completar, revertendo a escolha */
    b.addEventListener("pointerdown", e => { e.preventDefault(); confirmar(); });
    b.onclick = confirmar;
  });
  painel.addEventListener("mouseleave", () => {
    if (document.documentElement.dataset.theme !== temaConfirmado) aplicarTema(temaConfirmado);
  });
  $("#btnNew").onclick = () => criarNota();
  $("#btnEmptyNew").onclick = () => criarNota();
  $("#btnEmptyNew2").onclick = () => criarNota();
  const abrirModelos = () => $("#templatesModal").hidden = false;
  $("#btnTemplates").onclick = abrirModelos;
  $("#btnEmptyTemplates").onclick = abrirModelos;
  $("#templatesModal").addEventListener("click", e => {
    if (e.target.id === "templatesModal" || e.target.hasAttribute("data-close")) $("#templatesModal").hidden = true;
  });
  $("#templateGrid").innerHTML = MODELOS.map(m => `
    <button class="template-card" data-modelo="${m.id}">
      <div class="t-icon">${m.icone}</div><h3>${m.nome}</h3><p>${m.desc}</p>
    </button>`).join("");
  $("#templateGrid").querySelectorAll("[data-modelo]").forEach(b => b.onclick = () => {
    const m = MODELOS.find(x => x.id === b.dataset.modelo);
    $("#templatesModal").hidden = true;
    criarNota({ titulo: m.titulo(), corpo: m.corpo(), caderno: m.caderno, tags: m.tags });
    toast(`Nota criada pelo modelo ${m.nome}`);
  });

  $("#globalSearch").addEventListener("input", e => { busca = e.target.value.trim(); desenharLista(); if (busca) mostrarVista("notas"); });
  try { const o = localStorage.getItem("caderno-digital-ordem"); if (o) $("#sortSelect").value = o; } catch {}
  $("#sortSelect").onchange = e => {
    try { localStorage.setItem("caderno-digital-ordem", e.target.value); } catch {}
    desenharLista();
  };
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("#globalSearch").focus(); }
    if (e.key === "Escape") $("#templatesModal").hidden = true;
  });

  const editar = campo => e => {
    const n = notaAberta(); if (!n) return;
    n[campo] = e.target.value; tocar(n);
    desenharCadernos(); desenharLista();
    $("#wordCount").textContent = `${(n.corpo.trim().match(/\S+/g) || []).length} palavras`;
    $("#updatedAt").textContent = "Editada em " + new Date(n.atualizadaEm).toLocaleString("pt-BR");
  };
  $("#noteTitle").addEventListener("input", editar("titulo"));
  $("#noteTags").addEventListener("input", editar("tags"));
  $("#noteBody").addEventListener("input", editar("corpo"));
  $("#noteNotebook").onchange = e => {
    const n = notaAberta(); if (!n) return;
    n.caderno = e.target.value; tocar(n); desenharTudo();
    toast(`Movida para ${nomeCaderno(n.caderno)}`);
  };
  $("#btnFav").onclick = () => { const n = notaAberta(); if (n) { n.favorita = !n.favorita; tocar(n); desenharTudo(); } };
  $("#btnFixar").onclick = () => { const n = notaAberta(); if (n) { n.fixada = !n.fixada; tocar(n); desenharTudo(); } };
  $("#btnPreview").onclick = () => { previa = !previa; desenharEditor(); };
  $("#btnDuplicate").onclick = () => {
    const n = notaAberta(); if (!n) return;
    criarNota({ titulo: n.titulo + " (cópia)", corpo: n.corpo, caderno: n.caderno, tags: n.tags });
    toast("Nota duplicada");
  };
  $("#btnTrash").onclick = () => {
    const n = notaAberta(); if (!n) return;
    n.lixeira = true; tocar(n); desenharTudo(); toast("Movida para a lixeira");
  };
  $("#btnRestore").onclick = () => {
    const n = notaAberta(); if (!n) return;
    n.lixeira = false; tocar(n); vista = n.caderno; desenharTudo(); toast("Nota restaurada");
  };
  $("#btnDeleteForever").onclick = () => {
    const n = notaAberta(); if (!n) return;
    if (!confirm(`Excluir definitivamente “${n.titulo}”? Não dá para desfazer.`)) return;
    estado.notas = estado.notas.filter(x => x.id !== n.id);
    notaAbertaId = null; persistir(); desenharTudo(); mostrarVista("notas"); toast("Nota excluída");
  };
  $("#btnNewNotebook").onclick = () => {
    const nome = prompt("Nome do novo caderno:");
    if (!nome || !nome.trim()) return;
    const c = { id: "nb-" + uid(), nome: nome.trim(), icone: "📓" };
    estado.cadernos.push(c); vista = c.id; persistir(); desenharTudo(); mostrarVista("notas");
    toast(`Caderno “${c.nome}” criado`);
  };
  $("#btnBackup").onclick = () => {
    const blob = new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `caderno-digital-backup-${hoje()}.json`;
    a.click(); URL.revokeObjectURL(a.href);
    toast("Backup baixado");
  };
  $("#restoreFile").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const dados = JSON.parse(await f.text());
      if (!Array.isArray(dados.notas) || !Array.isArray(dados.cadernos)) throw new Error("formato");
      estado = dados; notaAbertaId = null; vista = "todas";
      persistir(); desenharTudo(); toast("Backup restaurado");
    } catch { toast("Arquivo de backup inválido"); }
    e.target.value = "";
  });
}

/* ponte para a sincronização (sync.js) */
window.CadernoApp = {
  obterEstado: () => JSON.parse(JSON.stringify(estado)),
  aplicarEstado: novo => { estado = novo; notaAbertaId = null; persistir(); desenharTudo(); },
  notaAberta: () => notaAberta(),
  tocarNota: n => { tocar(n); desenharLista(); },
  avisar: msg => toast(msg),
};

/* ---------- início ---------- */
(async () => {
  const salvo = await carregar();
  if (salvo && Array.isArray(salvo.notas)) estado = salvo;
  else { estado = { cadernos: NOTEBOOKS_PADRAO, notas: notasIniciais() }; await guardar(estado); }
  const primeira = notasDaVista()[0];
  notaAbertaId = primeira ? primeira.id : null;
  ligarEventos();
  mostrarVista("notas");
  desenharTudo();
})();

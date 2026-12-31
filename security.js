"use strict";
/* Bloqueio igual aos outros cadernos: PIN (opcional, neste aparelho) +
   digital onde o aparelho suporta (WebAuthn/autenticador da plataforma;
   no Android, a digital do aparelho). Tela de bloqueio ao abrir, ao
   trocar de janela e após 5 min sem uso. O PIN nunca é guardado: só a
   impressão SHA-256 com sal. Sem PIN criado, nada bloqueia. */
(() => {
  const K_PIN = "caderno-digital-pin", K_BIO = "caderno-digital-digital";
  const INATIVIDADE_MS = 5 * 60 * 1000;
  const $ = s => document.querySelector(s);
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function hash(pin, sal) {
    const dados = new TextEncoder().encode(sal + ":" + pin);
    return b64(await crypto.subtle.digest("SHA-256", dados));
  }
  const guardado = () => { try { return JSON.parse(localStorage.getItem(K_PIN)); } catch { return null; } };
  const temPin = () => !!guardado();
  let pausadoAte = 0; // ex.: durante login do Google, não bloquear
  const pausado = () => Date.now() < pausadoAte ||
    !!sessionStorage.getItem("caderno-digital-login");

  /* ---------- tela de bloqueio ---------- */
  const tela = document.createElement("div");
  tela.className = "lock-screen"; tela.hidden = true;
  tela.setAttribute("role", "dialog"); tela.setAttribute("aria-label", "Caderno Digital bloqueado");
  tela.innerHTML = `<div class="lock-card">
    <img class="cd-icon big" src="icon.png" alt="">
    <h2>Caderno Digital bloqueado</h2>
    <p id="lockMsg">Digite seu PIN para abrir.</p>
    <div id="lockDots" class="lock-dots" aria-hidden="true"></div>
    <input id="lockPin" type="password" inputmode="numeric" autocomplete="current-password"
      maxlength="12" placeholder="PIN" aria-label="PIN">
    <label class="lock-mostrar"><input type="checkbox" id="lockMostrar"> Mostrar PIN</label>
    <div class="lock-pad" id="lockPad"></div>
    <div class="btn-group lock-btns">
      <button id="lockOpen" class="btn primary">Abrir</button>
      <button id="lockBio" class="btn ghost" hidden>👆 Usar digital</button>
    </div></div>`;
  document.body.appendChild(tela);
  const campo = $("#lockPin"), msg = $("#lockMsg"), dots = $("#lockDots");
  const desenharDots = () => {
    const g = guardado(), total = Math.max((g && g.len) || 4, campo.value.length);
    dots.innerHTML = Array.from({ length: total },
      (_, i) => `<span class="${i < campo.value.length ? "on" : ""}"></span>`).join("");
  };
  campo.addEventListener("input", () => {
    campo.value = campo.value.replace(/\D/g, "").slice(0, 12);
    desenharDots();
    const g = guardado();
    if (g && g.len && campo.value.length === g.len) tentarAbrir();
  });
  const pad = $("#lockPad");
  for (const tecla of ["1","2","3","4","5","6","7","8","9","C","0","⌫"]) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "lock-key"; b.textContent = tecla;
    b.onclick = () => {
      if (tecla === "C") campo.value = "";
      else if (tecla === "⌫") campo.value = campo.value.slice(0, -1);
      else if (campo.value.length < 12) campo.value += tecla;
      campo.dispatchEvent(new Event("input"));
      campo.focus();
    };
    pad.appendChild(b);
  }

  function bloquear() {
    if (!temPin() || pausado()) return;
    campo.value = ""; campo.type = "password"; $("#lockMostrar").checked = false;
    msg.textContent = "Digite seu PIN para abrir.";
    $("#lockBio").hidden = !localStorage.getItem(K_BIO);
    desenharDots();
    tela.hidden = false;
    document.body.classList.add("cd-bloqueado");
    setTimeout(() => campo.focus(), 60);
  }
  function desbloquear() {
    campo.value = ""; tela.hidden = true;
    document.body.classList.remove("cd-bloqueado");
    reiniciarInatividade();
  }
  async function tentarAbrir() {
    const g = guardado(); if (!g) { desbloquear(); return; }
    try {
      if (await hash(campo.value, g.sal) === g.hash) desbloquear();
      else {
        msg.textContent = "PIN incorreto. Tente de novo.";
        tela.querySelector(".lock-card").classList.remove("shake");
        void tela.offsetWidth;
        tela.querySelector(".lock-card").classList.add("shake");
        campo.value = ""; desenharDots(); campo.focus();
      }
    } catch (e) { msg.textContent = "Erro ao conferir o PIN: " + (e && e.message || e); }
  }
  $("#lockOpen").onclick = tentarAbrir;
  $("#lockMostrar").onchange = e => { campo.type = e.target.checked ? "text" : "password"; campo.focus(); };
  campo.addEventListener("keydown", e => { if (e.key === "Enter") tentarAbrir(); });

  /* ---------- digital (biometria do aparelho) ---------- */
  async function digitalDisponivel() {
    return !!(window.PublicKeyCredential &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false));
  }
  async function cadastrarDigital(avisar) {
    if (!await digitalDisponivel())
      throw new Error("Este aparelho/navegador não oferece digital aqui. O PIN continua valendo.");
    pausadoAte = Date.now() + 90000;
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "Caderno Digital" },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "dono", displayName: "Dono do caderno" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
      timeout: 60000,
    }});
    localStorage.setItem(K_BIO, b64(cred.rawId));
    avisar("Digital cadastrada neste aparelho. Ela abre o caderno no lugar do PIN.");
  }
  async function abrirComDigital() {
    const id = localStorage.getItem(K_BIO); if (!id) return;
    try {
      pausadoAte = Date.now() + 90000;
      await navigator.credentials.get({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: "public-key", id: unb64(id) }],
        userVerification: "required", timeout: 60000,
      }});
      desbloquear();
    } catch (e) {
      msg.textContent = "A digital não confirmou (" + (e && (e.name || e.message) || e) + "). Use o PIN.";
    }
  }
  $("#lockBio").onclick = abrirComDigital;

  /* ---------- configuração (criar / trocar / remover) ---------- */
  const modal = document.createElement("div");
  modal.className = "modal"; modal.hidden = true;
  modal.innerHTML = `<div class="modal-card lock-config">
    <div class="modal-head"><h2>🔒 Bloqueio do caderno</h2>
      <button class="icon-btn" id="lockCfgFechar" aria-label="Fechar">✕</button></div>
    <p id="lockCfgInfo" class="lock-info"></p>
    <label id="lockAtualWrap">PIN atual
      <input id="lockAtual" type="password" inputmode="numeric" maxlength="12" autocomplete="current-password"></label>
    <label>PIN novo (4 a 12 números)
      <input id="lockNovo" type="password" inputmode="numeric" maxlength="12" autocomplete="new-password"></label>
    <label>Repita o PIN novo
      <input id="lockNovo2" type="password" inputmode="numeric" maxlength="12" autocomplete="new-password"></label>
    <label class="lock-mostrar"><input type="checkbox" id="lockCfgMostrar"> Mostrar PIN</label>
    <p id="lockCfgMsg" class="lock-msg" role="status"></p>
    <div class="btn-group lock-cfg-btns">
      <button id="lockCfgSalvar" class="btn primary"></button>
      <button id="lockCfgBio" class="btn ghost">👆 Cadastrar digital</button>
      <button id="lockCfgAgora" class="btn ghost">Bloquear agora</button>
      <button id="lockCfgRemover" class="btn ghost danger">Remover bloqueio</button>
    </div></div>`;
  document.body.appendChild(modal);
  const cfgMsg = $("#lockCfgMsg");
  const avisar = t => { cfgMsg.textContent = t; };
  const soNumeros = el => el.addEventListener("input",
    () => el.value = el.value.replace(/\D/g, "").slice(0, 12));
  ["#lockAtual", "#lockNovo", "#lockNovo2"].forEach(s => soNumeros($(s)));
  $("#lockCfgMostrar").onchange = e => ["#lockAtual", "#lockNovo", "#lockNovo2"]
    .forEach(sel => $(sel).type = e.target.checked ? "text" : "password");

  function atualizarBotao() {
    const rotulo = temPin() ? "🔒 Bloquear" : "🔒 Criar PIN";
    const topo = $("#btnBloqueio"); if (topo) topo.textContent = rotulo;
    const lado = $("#btnPin"); if (lado) lado.textContent = temPin() ? "🔒 PIN / digital ✓" : "🔒 PIN / digital";
  }
  function configurar() {
    const g = guardado();
    $("#lockCfgInfo").textContent = g
      ? "Bloqueio ativo neste aparelho: pede o PIN ao abrir, ao trocar de janela e após 5 min sem uso."
      : "Sem bloqueio por enquanto — o caderno abre direto. Crie um PIN se quiser bloquear, igual aos outros cadernos. Vale só neste aparelho.";
    $("#lockAtualWrap").hidden = !g;
    $("#lockCfgSalvar").textContent = g ? "Trocar PIN" : "Criar PIN e bloquear";
    $("#lockCfgAgora").hidden = !g;
    $("#lockCfgRemover").hidden = !g;
    $("#lockCfgBio").hidden = !g;
    ["#lockAtual", "#lockNovo", "#lockNovo2"].forEach(s => $(s).value = "");
    avisar("");
    $("#lockCfgMostrar").checked = false;
    ["#lockAtual", "#lockNovo", "#lockNovo2"].forEach(sel => $(sel).type = "password");
    modal.hidden = false;
    setTimeout(() => $(g ? "#lockAtual" : "#lockNovo").focus(), 60);
  }
  const fecharCfg = () => { modal.hidden = true; };
  $("#lockCfgFechar").onclick = fecharCfg;
  modal.addEventListener("click", e => { if (e.target === modal) fecharCfg(); });

  async function conferirAtual() {
    const g = guardado(); if (!g) return true;
    if (await hash($("#lockAtual").value, g.sal) === g.hash) return true;
    avisar("PIN atual incorreto. Nada foi alterado."); return false;
  }
  $("#lockCfgSalvar").onclick = async () => {
    try {
      if (!await conferirAtual()) return;
      const pin = $("#lockNovo").value;
      if (!/^\d{4,12}$/.test(pin)) { avisar("O PIN novo precisa ter de 4 a 12 números."); return; }
      if ($("#lockNovo2").value !== pin) { avisar("Os PINs novos não bateram. Nada foi alterado."); return; }
      const sal = b64(crypto.getRandomValues(new Uint8Array(16)));
      localStorage.setItem(K_PIN, JSON.stringify({ sal, hash: await hash(pin, sal), len: pin.length }));
      atualizarBotao(); reiniciarInatividade();
      avisar("PIN salvo. O caderno pede o PIN ao abrir, ao trocar de janela e após 5 min sem uso. Use “Bloquear agora” para testar.");
      $("#lockAtualWrap").hidden = false;
      $("#lockCfgSalvar").textContent = "Trocar PIN";
      $("#lockCfgAgora").hidden = false;
      $("#lockCfgRemover").hidden = false;
      $("#lockCfgBio").hidden = false;
    } catch (e) { avisar("Erro ao salvar o PIN: " + (e && e.message || e)); }
  };
  $("#lockCfgBio").onclick = () =>
    cadastrarDigital(avisar).catch(e => avisar("Não deu para cadastrar a digital: " + (e && (e.name + " — " + e.message) || e)));
  $("#lockCfgAgora").onclick = () => { fecharCfg(); bloquear(); };
  $("#lockCfgRemover").onclick = async () => {
    if (!await conferirAtual()) return;
    localStorage.removeItem(K_PIN); localStorage.removeItem(K_BIO);
    atualizarBotao(); fecharCfg();
    const t = $("#toast");
    if (t) { t.textContent = "Bloqueio removido neste aparelho."; t.hidden = false;
      setTimeout(() => t.hidden = true, 3500); }
  };

  /* ---------- bloqueio automático ---------- */
  let timer = null;
  function reiniciarInatividade() {
    clearTimeout(timer);
    if (temPin() && tela.hidden)
      timer = setTimeout(bloquear, INATIVIDADE_MS);
  }
  for (const ev of ["pointerdown", "keydown", "touchstart"])
    document.addEventListener(ev, reiniciarInatividade, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) bloquear(); });

  window.CadernoSeguranca = {
    configurar, bloquear, temPin,
    pausar: segundos => { pausadoAte = Date.now() + (segundos || 90) * 1000; },
  };
  atualizarBotao();
  if (temPin()) bloquear(); else reiniciarInatividade();
})();

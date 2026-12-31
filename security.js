"use strict";
/* Bloqueio por PIN (web/Windows/Android) + digital onde o aparelho suporta
   (WebAuthn/autenticador da plataforma; no Android, a digital do aparelho).
   O PIN nunca é guardado: só a impressão SHA-256 com sal, neste aparelho. */
(() => {
  const K_PIN = "caderno-digital-pin", K_BIO = "caderno-digital-digital";
  const $ = s => document.querySelector(s);
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function hash(pin, sal) {
    const dados = new TextEncoder().encode(sal + ":" + pin);
    return b64(await crypto.subtle.digest("SHA-256", dados));
  }
  const pinGuardado = () => { try { return JSON.parse(localStorage.getItem(K_PIN)); } catch { return null; } };

  const tela = document.createElement("div");
  tela.className = "lock-screen"; tela.hidden = true;
  tela.innerHTML = `<div class="lock-card">
    <img class="cd-icon big" src="icon.png" alt="">
    <h2>Caderno Digital bloqueado</h2>
    <p id="lockMsg">Digite seu PIN para abrir.</p>
    <input id="lockPin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" placeholder="PIN">
    <div class="btn-group lock-btns">
      <button id="lockOpen" class="btn primary">Abrir</button>
      <button id="lockBio" class="btn ghost" hidden>Usar digital</button>
    </div></div>`;
  document.body.appendChild(tela);

  function bloquear() {
    if (!pinGuardado()) return;
    tela.hidden = false;
    $("#lockBio").hidden = !localStorage.getItem(K_BIO);
    setTimeout(() => $("#lockPin").focus(), 60);
  }
  async function tentarAbrir() {
    const g = pinGuardado(); if (!g) { tela.hidden = true; return; }
    if (await hash($("#lockPin").value, g.sal) === g.hash) {
      $("#lockPin").value = ""; tela.hidden = true;
    } else $("#lockMsg").textContent = "PIN incorreto. Tente de novo.";
  }
  $("#lockOpen").onclick = tentarAbrir;
  $("#lockPin").addEventListener("keydown", e => { if (e.key === "Enter") tentarAbrir(); });

  async function digitalDisponivel() {
    return !!(window.PublicKeyCredential &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false));
  }
  async function cadastrarDigital() {
    if (!await digitalDisponivel()) { alert("Este aparelho/navegador não oferece digital aqui. O PIN continua valendo."); return; }
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "Caderno Digital" },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "dono", displayName: "Dono do caderno" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
      timeout: 60000,
    }});
    localStorage.setItem(K_BIO, b64(cred.rawId));
    alert("Digital cadastrada neste aparelho. Ela abre o caderno no lugar do PIN.");
  }
  async function abrirComDigital() {
    const id = localStorage.getItem(K_BIO); if (!id) return;
    try {
      await navigator.credentials.get({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: "public-key", id: unb64(id) }],
        userVerification: "required", timeout: 60000,
      }});
      tela.hidden = true;
    } catch { $("#lockMsg").textContent = "A digital não confirmou. Use o PIN."; }
  }
  $("#lockBio").onclick = abrirComDigital;

  async function configurar() {
    const g = pinGuardado();
    if (!g) {
      const pin = prompt("Crie um PIN de 4 a 12 números para bloquear o Caderno Digital neste aparelho:");
      if (!pin) return;
      if (!/^\d{4,12}$/.test(pin)) { alert("O PIN precisa ter de 4 a 12 números."); return; }
      if (prompt("Repita o PIN para confirmar:") !== pin) { alert("Os PINs não bateram. Nada foi alterado."); return; }
      const sal = b64(crypto.getRandomValues(new Uint8Array(16)));
      localStorage.setItem(K_PIN, JSON.stringify({ sal, hash: await hash(pin, sal) }));
      alert("PIN criado. O caderno pede o PIN ao abrir e ao voltar para a tela.");
      if (confirm("Quer cadastrar também a digital deste aparelho (se ele tiver)?")) cadastrarDigital().catch(() => alert("Não deu para cadastrar a digital aqui. O PIN continua valendo."));
      return;
    }
    const acao = prompt("PIN já existe neste aparelho. Digite:\n1 = bloquear agora\n2 = trocar o PIN\n3 = cadastrar a digital\n4 = remover PIN e digital", "1");
    if (acao === "1") bloquear();
    else if (acao === "2") {
      if (await hash(prompt("PIN atual:") || "", g.sal) !== g.hash) { alert("PIN atual incorreto."); return; }
      localStorage.removeItem(K_PIN); configurar();
    } else if (acao === "3") cadastrarDigital().catch(() => alert("Não deu para cadastrar a digital aqui."));
    else if (acao === "4") {
      if (await hash(prompt("PIN atual para remover:") || "", g.sal) !== g.hash) { alert("PIN atual incorreto."); return; }
      localStorage.removeItem(K_PIN); localStorage.removeItem(K_BIO);
      alert("Bloqueio removido neste aparelho.");
    }
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) bloquear(); });
  window.CadernoSeguranca = { configurar, bloquear };
  if (pinGuardado()) bloquear();
})();

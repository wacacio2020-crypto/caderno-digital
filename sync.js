"use strict";
/* Sincronização Firebase (preparada, desligada até preencher
   firebase-config.js — ver docs/CONFIGURAR_FIREBASE.md).
   Login com Google; estado guardado em usuarios/{uid}/caderno-digital/estado.
   Mescla por nota (vale a edição mais recente), sem apagar nota do outro lado. */
(() => {
  let app = null, auth = null, db = null, usuario = null;
  const cfg = () => window.CADERNO_FIREBASE_CONFIG;
  async function iniciar() {
    if (app) return true;
    if (!cfg()) return false;
    const base = "https://www.gstatic.com/firebasejs/10.12.2/";
    const [{ initializeApp }, a, f] = await Promise.all([
      import(base + "firebase-app.js"), import(base + "firebase-auth.js"), import(base + "firebase-firestore.js")]);
    app = initializeApp(cfg());
    auth = a.getAuth(app); db = f.getFirestore(app);
    window.__cdAuth = a; window.__cdFs = f;
    await a.getRedirectResult(auth).catch(() => null);
    usuario = await new Promise(res => { const off = a.onAuthStateChanged(auth, u => { off(); res(u); }); });
    return true;
  }
  function mesclar(local, remoto) {
    if (!remoto) return local;
    const notas = new Map();
    for (const n of [...(remoto.notas || []), ...(local.notas || [])]) {
      const atual = notas.get(n.id);
      if (!atual || (n.atualizadaEm || 0) >= (atual.atualizadaEm || 0)) notas.set(n.id, n);
    }
    const cadernos = new Map();
    for (const c of [...(local.cadernos || []), ...(remoto.cadernos || [])])
      if (!cadernos.has(c.id)) cadernos.set(c.id, c);
    return { cadernos: [...cadernos.values()], notas: [...notas.values()] };
  }
  async function sincronizar() {
    if (!await iniciar()) {
      alert("A sincronização ainda não foi ligada: falta criar o projeto no Firebase e preencher firebase-config.js (passo a passo em docs/CONFIGURAR_FIREBASE.md). Suas notas seguem salvas neste aparelho.");
      return;
    }
    const a = window.__cdAuth, f = window.__cdFs;
    if (!usuario) {
      const provedor = new a.GoogleAuthProvider();
      provedor.setCustomParameters({ prompt: "select_account" });
      try { usuario = (await a.signInWithPopup(auth, provedor)).user; }
      catch (e) {
        if (e && /popup/.test(e.code || "")) { await a.signInWithRedirect(auth, provedor); return; }
        alert("Não consegui entrar com o Google: " + (e.code || e.message)); return;
      }
    }
    const ref = f.doc(db, "usuarios", usuario.uid, "caderno-digital", "estado");
    const snap = await f.getDoc(ref);
    const remoto = snap.exists() ? JSON.parse(snap.data().json || "null") : null;
    const junto = mesclar(window.CadernoApp.obterEstado(), remoto);
    window.CadernoApp.aplicarEstado(junto);
    await f.setDoc(ref, { json: JSON.stringify(junto), atualizadoEm: Date.now() });
    alert("Sincronizado com a sua conta Google ✓");
  }
  window.CadernoSync = { sincronizar };
})();

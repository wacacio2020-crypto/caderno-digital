// Monta dist/ com a página pronta (web, Tauri e Capacitor usam a mesma).
// Ícones e fonte viajam como texto .b64 no repositório e são restaurados aqui.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(raiz, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const f of ["index.html", "styles.css", "app.js", "security.js", "sync.js",
                 "firebase-config.js", "ponte.js", "anexos.js", "manifest.webmanifest", "icon.svg"])
  cpSync(join(raiz, f), join(dist, f));

const binarios = ["icon.png", "icons/icon-192.png", "icons/icon-512.png",
                  "icons/apple-touch-icon.png", "fonts/caveat-latin.woff2",
                  "fonts/caveat-latin-ext.woff2"];
for (const rel of binarios) {
  const destino = join(dist, rel);
  mkdirSync(dirname(destino), { recursive: true });
  const local = join(raiz, rel);
  if (existsSync(local)) cpSync(local, destino);
  else writeFileSync(destino, Buffer.from(readFileSync(join(raiz, "assets-b64", rel + ".b64"), "utf8").trim(), "base64"));
}
// ícone do Tauri (gerado na compilação a partir do mesmo PNG)
// O Windows exige icon.ico para gerar o recurso do executável; ele viaja
// como texto .b64 no repositório e é restaurado aqui, igual aos PNGs.
const tauriIcons = join(raiz, "src-tauri", "icons");
mkdirSync(tauriIcons, { recursive: true });
cpSync(join(dist, "icon.png"), join(tauriIcons, "icon.png"));
const icoLocal = join(raiz, "icon.ico");
if (existsSync(icoLocal)) cpSync(icoLocal, join(tauriIcons, "icon.ico"));
else writeFileSync(join(tauriIcons, "icon.ico"),
  Buffer.from(readFileSync(join(raiz, "assets-b64", "icon.ico.b64"), "utf8").trim(), "base64"));
console.log("dist pronto:", dist);

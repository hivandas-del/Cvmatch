// Tire le PDF d'un CV adapté (même rendu que « Télécharger en PDF ») avec Chrome sans fenêtre.
// Utilisé par la commande /postuler. Chrome tourne avec un profil à part (.chrome-cvmatch/) où tu es connecté à CVMatch.
//   node scripts/cv-pdf.mjs --connexion                    ouvre ce Chrome pour te connecter une fois (ferme-le ensuite)
//   node scripts/cv-pdf.mjs <adaptation_id> <fichier.pdf>  écrit le PDF
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const APP = process.env.CVMATCH_URL || "https://cvmatch-bice.vercel.app";
const PROFIL = resolve(import.meta.dirname, "..", ".chrome-cvmatch");
const chrome = [
  `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env["PROGRAMFILES(X86)"]}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env["PROGRAMFILES(X86)"]}\\Microsoft\\Edge\\Application\\msedge.exe`,
].find((p) => existsSync(p));
if (!chrome) { console.error("Chrome (ou Edge) introuvable."); process.exit(1); }

const [id, sortie] = process.argv.slice(2);
if (id === "--connexion") {
  spawn(chrome, [`--user-data-dir=${PROFIL}`, "--no-first-run", APP], { detached: true, stdio: "ignore" }).unref();
  console.log("Connecte-toi à CVMatch dans la fenêtre Chrome qui s'ouvre, puis ferme-la.");
  process.exit(0);
}
// Lettre de motivation → PDF A4 au format d'une vraie lettre : coordonnées, destinataire, lieu et date DU JOUR, objet,
// puis le corps écrit par CV MATCH. Pour les sites qui veulent un fichier.
//   node scripts/cv-pdf.mjs --lettre <lettre.json> <fichier.pdf>    json : {nom, contact, entreprise, poste, lieu, lettre}
if (id === "--lettre") {
  const [src, out] = process.argv.slice(3).map((p) => resolve(p));
  const l = JSON.parse(readFileSync(src, "utf8"));
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const en = /^\s*(dear|to whom)/i.test(l.lettre);
  // Coordonnées du CV, sans la mention de disponibilité (elle est dans la lettre, au mois en cours)
  const contact = (l.contact || []).map((x) => (typeof x === "string" ? x : x.url || x.texte)).filter((x) => x && !/dispon|availab/i.test(x));
  const ville = contact.find((x) => !/[@\d]|https?:/.test(x)) || "Paris";
  const date = new Date().toLocaleDateString(en ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const poste = String(l.poste || "").replace(/\s*\((h\/f|f\/h|m\/f|h\/f\/x)\)/i, "").trim();
  const html = resolve(dirname(out), "lettre.html");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:16mm 20mm}
body{font:10.5pt/1.42 Calibri,Carlito,Arial,sans-serif;color:#000;margin:0}
.exp p,.dest p{margin:0}.dest{margin:3mm 0 0 55%}.date{margin:5mm 0 0 55%}.objet{margin:6mm 0 5mm;font-weight:bold}
.corps{white-space:pre-line;text-align:justify}</style><body>
<div class="exp"><p><b>${esc(l.nom)}</b></p>${contact.map((x) => `<p>${esc(x)}</p>`).join("")}</div>
<div class="dest"><p><b>${esc(l.entreprise)}</b></p><p>${en ? "Recruitment Team" : "Service Recrutement"}</p>${l.lieu ? `<p>${esc(l.lieu)}</p>` : ""}</div>
<p class="date">${esc(ville)}, ${en ? "" : "le "}${date}</p>
<p class="objet">${en ? "Subject: Application for the position of" : "Objet : Candidature au poste de"} ${esc(poste)}</p>
<div class="corps">${esc(String(l.lettre).trim())}</div>`);
  rmSync(out, { force: true });
  execFileSync(chrome, ["--headless=new", "--no-first-run", "--no-pdf-header-footer", `--print-to-pdf=${out}`, pathToFileURL(html).href], { stdio: "ignore" });
  rmSync(html, { force: true });
  if (!existsSync(out)) { console.error("Chrome n'a pas écrit le PDF de la lettre."); process.exit(3); }
  console.log(out);
  process.exit(0);
}
if (!/^[0-9a-f-]{36}$/i.test(id || "") || !sortie) {
  console.error("Usage : node scripts/cv-pdf.mjs <adaptation_id> <fichier.pdf>   (ou --connexion)");
  process.exit(1);
}

const url = `${APP}/?imprimer=${id}`;
const base = [`--user-data-dir=${PROFIL}`, "--headless=new", "--no-first-run", "--virtual-time-budget=20000"];
// 1) La page a-t-elle bien affiché le CV ? (sinon : pas connecté, CV pas prêt, ou mauvais id)
const dom = execFileSync(chrome, [...base, "--dump-dom", url], { encoding: "utf8", maxBuffer: 20e6, stdio: ["ignore", "pipe", "ignore"] });
if (!dom.includes('data-cv-pret="1"')) {
  console.error(dom.includes("cv-feuille")
    ? "Le CV s'affiche mais n'a pas fini de se mettre en page : relance."
    : "CV introuvable : pas connecté dans le Chrome de CVMatch (node scripts/cv-pdf.mjs --connexion), ou CV pas encore prêt.");
  process.exit(2);
}
// 2) Impression A4 (marges et mise en page = CSS d'impression de l'appli)
const pdf = resolve(sortie);
mkdirSync(dirname(pdf), { recursive: true });
rmSync(pdf, { force: true });
execFileSync(chrome, [...base, "--no-pdf-header-footer", `--print-to-pdf=${pdf}`, url], { stdio: "ignore" });
if (!existsSync(pdf)) { console.error("Chrome n'a pas écrit le PDF."); process.exit(3); }
console.log(pdf);

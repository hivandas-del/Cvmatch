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
// Lettre de motivation (texte de CV MATCH) → PDF A4, même police que le CV. Pour les sites qui veulent un fichier.
//   node scripts/cv-pdf.mjs --lettre <lettre.txt> <fichier.pdf>
if (id === "--lettre") {
  const [txt, out] = process.argv.slice(3).map((p) => resolve(p));
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = resolve(dirname(out), "lettre.html");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:25mm}
body{font:11.5pt/1.55 Calibri,Carlito,Arial,sans-serif;color:#000;white-space:pre-line;margin:0}</style><body>${esc(readFileSync(txt, "utf8").trim())}`);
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

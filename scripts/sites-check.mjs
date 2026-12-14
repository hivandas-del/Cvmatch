// Vérifie la lecture des sites carrières : node --experimental-strip-types scripts/sites-check.mjs
// Avec des noms (ou --tout) : collecte pour de vrai les sites de la migration CAC 40, sans rien enregistrer.
//   node --experimental-strip-types scripts/sites-check.mjs "AXA" "Thales"
// Workday répond 429 à Node (pas à Supabase) : ces sites-là se testent depuis l'appli.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const racine = path.resolve(import.meta.dirname, "..");
const src = fs.readFileSync(path.join(racine, "supabase/functions/radar/index.ts"), "utf8")
  .replace(/^import .*supabase-js@2";/m, "const createClient: any = () => null; type SupabaseClient = any; (globalThis as any).Deno = { env: { get: () => \"\" }, serve: () => {} };");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "radar-")), "radar.ts");
fs.writeFileSync(tmp, `${src}\nexport { collectCareerSite };`);
const { lireFiche, lireLiens, collectCareerSite, lotsDeSites } = await import(pathToFileURL(tmp).href);

// Fiche JSON-LD multi-pays : le lieu français gagne, les accents sont décodés.
const ld = { "@type": "JobPosting", title: "Data Analyst F/H", description: `<p>Acc&eacute;l&eacute;rer</p>${" mot".repeat(120)}`, datePosted: "2026-12-01", employmentType: "FULL_TIME",
  jobLocation: [{ address: { addressLocality: "Madrid", addressCountry: "ES" } }, { address: { addressLocality: "Nanterre", addressCountry: "fr" } }] };
const f = lireFiche(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
assert.equal(f.location, "Nanterre, FR"); assert.equal(f.country, "FR"); assert.equal(f.contract, "CDI"); assert.match(f.description, /^Accélérer/);
// SuccessFactors : ville et code postal lus dans l'adresse.
const g = lireFiche('<html lang="fr-FR"><span itemprop="title">Data Manager F/H</span><span itemprop="description"><p>Missions</p></span>', "", "https://x.fr/job/Saint-Denis-Data-Manager-FH-93210/1/");
assert.equal(g.location, "Saint Denis 93210"); assert.equal(g.country, "FR");
assert.equal(lireFiche("<h1>Nos métiers</h1>", "Nos métiers"), null); // pas une offre
// Liens : plan de site (titre tiré de l'adresse) et page de résultats (titre du lien).
assert.deepEqual(lireLiens("<url><loc>https://x.fr/job/data-analyst-h-f/12</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://x.fr/equipe</loc></url>", "https://x.fr", /\/job\//),
  [{ url: "https://x.fr/job/data-analyst-h-f/12", titre: "data analyst h f", date: "2026-12-01" }]);
assert.equal(lireLiens('<a href="/job/9"><b>Chef de projet IA</b></a>', "https://x.fr", /\/job\//)[0].titre, "Chef de projet IA");
// Lots : un site « pages » est toujours seul, les autres au plus par 6, aucun oublié.
const faux = Array.from({ length: 20 }, (_, i) => ({ id: i, ats: i % 4 ? "workday" : "pages" }));
const lots = lotsDeSites(faux);
assert.equal(lots.flat().length, 20); assert.equal(new Set(lots.flat()).size, 20);
assert.ok(lots.every((l) => l.length <= 6 && (l.length === 1 || l.every((s) => s.ats !== "pages"))));
assert.deepEqual(lotsDeSites([]), []);
console.log("Lecture des fiches, des liens et des lots : OK");

const noms = process.argv.slice(2);
if (noms.length) {
  const sites = JSON.parse(fs.readFileSync(path.join(racine, "supabase/migrations/20261214_sites_cac40.sql"), "utf8").split("$sites$")[1]);
  for (const [company, , ats, config] of sites.filter((s) => noms.includes("--tout") || noms.includes(s[0]))) {
    const o = [];
    let err = "";
    const cpu = process.cpuUsage(); // Supabase coupe une exécution à 2 s de CPU : voir LOURDS dans radar/index.ts
    try { await collectCareerSite({ id: "", company, ats, config }, (x) => o.push(x)); } catch (e) { err = String(e.message).slice(0, 60).replace(/\s+/g, " "); }
    console.log(`${err ? "KO" : "ok"}  ${company} : ${o.length} offres, dont ${o.filter((x) => x.country === "FR").length} en France · ${Math.round(process.cpuUsage(cpu).user / 1000)} ms CPU ${err}`);
    for (const x of o.slice(0, 3)) console.log(`      ${x.title} | ${x.location} | ${x.contract} | ${(x.posted_at || "").slice(0, 10)}`);
  }
}

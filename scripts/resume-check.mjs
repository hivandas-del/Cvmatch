// Vérif rapide du résumé de la carte Swipe : node scripts/resume-check.mjs (rien ne s'affiche = OK)
import assert from "node:assert/strict";
import { resumer } from "../src/resume.js";

const offre = {
  title: "Data Analyst (F/H)",
  description: "Notre ambition ? Être le leader européen de l'assurance, avec 12 000 collaborateurs. Assurix recrute un Data Analyst (F/H) pour piloter la donnée sinistres. " +
    "Vos missions : • Construire des tableaux de bord Power BI pour les équipes métiers • Automatiser les contrôles de qualité des données en Python • Animer des ateliers avec les gestionnaires " +
    "Profil recherché : Bac +5, 2 à 3 ans d'expérience, maîtrise de SQL et Excel, anglais courant. Avantages : télétravail 2,5 jours par semaine, rémunération 42 à 48 k€, formation Tableau, budget de 900 k€.",
};
const r = resumer(offre);
assert.match(r.poste, /^Assurix recrute un Data Analyst/);
assert.equal(r.missions.length, 3); assert.match(r.missions[0], /^Construire des tableaux de bord/);
assert.deepEqual(r.competences, ["2–3 ans d'expérience", "Bac +5", "Anglais", "Python", "SQL", "Excel", "Power BI", "Qualité des données"]); // « Tableau » est dans les avantages
assert.equal(r.teletravail, "2,5 j/semaine"); assert.equal(r.salaire, "42k–48k €");

const tt = (description, o) => resumer({ description, ...o }).teletravail;
assert.equal(tt("Jusqu’à deux jours de télétravail par semaine."), "2 j/semaine");
assert.equal(tt("Pas de télétravail sur ce poste."), "Non");
assert.equal(tt("Hybrid: 3 days in the office, remote the rest."), "Partiel");
assert.equal(tt("3 days in office, 2 days remote."), "2 j/semaine");
assert.equal(tt("Remote: 3 days per week on site."), "Partiel");
assert.equal(tt("Building hybrid decision models, troubleshoot laptops remotely."), null);
assert.equal(tt("Des architectures cloud hybrides."), null);
assert.equal(tt("", { remote: "remote", source: "Himalayas" }), "Total");
assert.equal(tt("", { remote: "remote", source: "Business France VIE" }), "Possible");

const sal = (description) => resumer({ description }).salaire;
assert.equal(sal("Yearly salary: $99,000 — $132,000 USD"), "99k–132k $");
assert.equal(sal("avec un salaire de 45 000 - 55 000 € / an"), "45k–55k €");
assert.equal(sal("Salaire annuel brut CHF 95'000"), "95k CHF");
for (const t of ["reached €800M+ in ARR", "un budget de 450 K€ à piloter", "tickets restaurant de 11 € par jour, salaire motivant", "values from US$100mm"]) assert.equal(sal(t), null, t);

assert.deepEqual(resumer({}), { poste: null, missions: [], competences: [], teletravail: null, salaire: null });
// HelloWork : une seule phrase, pas de faux résumé, mais le télétravail est lu.
const hw = resumer({ title: "Data Analyst H/F", description: "Data Analyst H/F à Paris - 75, chez RSM, pour un CDI, en temps plein, Télétravail partiel" });
assert.equal(hw.poste, null); assert.equal(hw.teletravail, "Partiel");
// « SAS » forme de société, « The role of… » en pleine phrase : pas des repères.
assert.ok(!resumer({ description: "Carrefour SAS, acteur majeur. Le poste est à Massy." }).competences.includes("SAS"));
assert.ok(resumer({ description: "Maîtrise de SQL, SAS et Python." }).competences.includes("SAS"));

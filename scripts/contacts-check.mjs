// Vérif rapide du tri des contacts : node scripts/contacts-check.mjs (rien ne s'affiche = OK)
import assert from "node:assert/strict";
import { classer, nomsAnnonce } from "../src/contacts.js";

const offre = { title: "Data Engineer - Data Platform", location: "Paris, FR", description: "Tu rejoindras l'équipe de Marc Petit.\nContact : Julie Martin" };

// RH : le recruteur tech de la même ville passe devant le RH généraliste ; cité dans l'annonce = devant tout.
const rh = [
  { nom: "Anne Durand", poste: "HR Business Partner", lieu: "Lyon" },
  { nom: "Paul Roux", poste: "Tech Recruiter", lieu: "Paris, Île-de-France" },
];
const r = classer(rh, offre, "rh");
assert.equal(r[0].nom, "Paul Roux");
assert.deepEqual(r[0].raisons, ["recrute pour la tech / data", "même ville que l'offre"]);
assert.equal(classer([...rh, { nom: "Julie Martin", poste: "HR", lieu: "Nantes" }], offre, "rh")[0].nom, "Julie Martin");
assert.equal(classer([...rh, { nom: "Julie Martin", poste: "HR", lieu: "Nantes" }], offre, "rh")[0].exact, true);

// Managers : « Head of Data Platform » devant « Head of Data » (data seul ne compte pas).
const m = classer([{ nom: "A B", poste: "Head of Data", lieu: "" }, { nom: "C D", poste: "Head of Data Platform", lieu: "" }], offre, "managers");
assert.equal(m[0].nom, "C D");
assert.deepEqual(m[0].raisons, ["même domaine que le poste (platform)"]);
// Aucun indice : ordre de treg gardé.
assert.equal(classer([{ nom: "X Y", poste: "Head of Data" }, { nom: "Z W", poste: "Head of Data" }], {}, "managers")[0].nom, "X Y");
// Un nom court contenu dans un autre mot ne compte pas.
assert.equal(classer([{ nom: "Al", poste: "" }], { description: "global" }, "rh")[0].exact, false);

// Noms dans l'annonce.
assert.deepEqual(nomsAnnonce(offre.description), ["Julie Martin"]);
assert.deepEqual(nomsAnnonce("Poste rattaché à Marc Petit, CTO."), ["Marc Petit"]);
assert.deepEqual(nomsAnnonce("Contact : Service Recrutement"), []);
assert.deepEqual(nomsAnnonce("Votre interlocutrice : Marie-Claire Dupont"), ["Marie-Claire Dupont"]);
assert.deepEqual(nomsAnnonce("Data Analyst H/F à Paris"), []);
assert.deepEqual(classer([{ nom: "A", poste: null, lieu: null }], { description: null, location: null }, "rh")[0].score, 0); assert.deepEqual(nomsAnnonce(null), []);
// Faux positifs vus dans les vraies annonces (13/12).
for (const t of ["reporting to the Finance Manager, you will", "rattachée au Lead Data & Analytics", "Recruiter Technical Interview Job Offer",
  "contact d'expert·es IA & Data Des projets", "Contact Centre Operational Data", "rattaché au Chief Data Officer (Data",
  "Reporting to: Chief Financial Officer, Interim Manager"]) assert.deepEqual(nomsAnnonce(t), [], t);
assert.deepEqual(nomsAnnonce("you will report to Alexandre Bricet, Data Strategist."), ["Alexandre Bricet"]);
assert.deepEqual(nomsAnnonce("reporting to Andrea Wienand from the team"), ["Andrea Wienand"]);
assert.deepEqual(nomsAnnonce("please contact Tamanna Bilandi"), ["Tamanna Bilandi"]);
assert.deepEqual(nomsAnnonce("Contact person: Sunny Yu; Bryce Wang"), ["Sunny Yu"]);

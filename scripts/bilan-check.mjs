// Vérif rapide du bilan du Suivi : node scripts/bilan-check.mjs
import assert from "node:assert/strict";
import { bilan } from "../src/bilan.js";

const b = bilan([
  { statut: "À postuler", canal: "HelloWork", score: 90 }, // pas envoyée : ignorée
  { statut: "Envoyée", canal: "Carrières · AXA", score: 80 },
  { statut: "Entretien", canal: "Carrières · Thales", score: 75 },
  { statut: "Refusée", canal: "—", score: null },
  { statut: "Offre", canal: null, score: 60 },
]);
assert.deepEqual(b.total, { nom: "Total", envoyees: 4, reponses: 3, entretiens: 2 });
assert.deepEqual(b.sites, [
  { nom: "Sites carrières", envoyees: 2, reponses: 1, entretiens: 1 },
  { nom: "Non précisé", envoyees: 2, reponses: 2, entretiens: 1 },
]);
assert.deepEqual(b.notes.map((n) => [n.nom, n.envoyees]), [["75 et plus", 2], ["60 à 74", 1], ["Non notée", 1]]);
assert.equal(bilan([]).total.envoyees, 0);
console.log("bilan OK");

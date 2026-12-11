// Vérif rapide de l'assistant : node scripts/assistant-check.mjs (rien ne s'affiche = OK)
import assert from "node:assert/strict";
import { comprendre } from "../src/assistant.js";

const c = (t) => comprendre(t);
assert.deepEqual(c("filtre les offres avec seulement du claude code inscrit").f.mots, [["claude code"]]);
assert.deepEqual(c("je veux les offres qui parlent de Power BI").f.mots, [["power bi"]]);
const x = c("power bi ou tableau et python en Suisse, 75+ cette semaine");
assert.deepEqual(x.f.mots, [["power bi", "tableau"], ["python"]]);
assert.deepEqual(x.f.pays, ["CH"]);
assert.equal(x.f.seuil, 75);
assert.equal(x.f.periode, 7);
const y = c("montre-moi les CDI en télétravail à Paris, plus de 70");
assert.deepEqual(y.f.contrats, ["CDI"]);
assert.equal(y.f.remote, true);
assert.equal(y.q, "paris");
assert.equal(y.f.seuil, 70);
assert.equal(y.f.mots, undefined);
assert.equal(c("tout effacer").reset, true);
assert.equal(c("mes offres likées").vue, "likees");
assert.equal(c("ouvre le suivi").onglet, "suivi");
assert.equal(c("les mieux payées au Luxembourg").tri, "salaire");
assert.deepEqual(c("les VIE à Singapour").f, { contrats: ["VIE"], pays: ["SG"] });
assert.equal(c("bonjour").compris, true); // mot inconnu = cherché dans l'annonce
assert.equal(c("montre moi les offres").compris, false);

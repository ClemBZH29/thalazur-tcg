#!/usr/bin/env node
/**
 * Le meneur et ses effets (19/11/2026) : Galvaniser, Cri de ralliement et
 * Marque du chasseur, décomptés au tour de combat (avant) ou aux tours du
 * lanceur (après). Donjon infini, équipes de rares niv. 60 (tireur peu commun).
 *
 *   node scripts/audit-meneur.mjs 300                 # règles du dépôt
 *   node scripts/audit-meneur.mjs 300 /chemin/vers/src
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const N = Number(process.argv[2]) || 300;
const SRC = process.argv[3] ? pathToFileURL(process.argv[3].replace(/\/?$/, "/")).href : new URL("../src/", import.meta.url).href;
const R = await import(`${SRC}donjon/regles.js`);
const { default: extension } = await import(`${SRC}extensions/troupe-valeran/extension.js`);
const { DONJON } = await import(`${SRC}config/tiers.js`);
const roster = JSON.parse(readFileSync(new URL("extensions/troupe-valeran/roster.json", SRC), "utf8"));
const POOLS = R.cartesDonjon([{ ...extension, roster }]);
const f1 = (x) => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const quant = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))];
const moy = (l) => l.reduce((s, x) => s + x, 0) / (l.length || 1);

function descente(graine, { equipe, niveau, fiches = {} }) {
  const r = R.tirage(graine * 7919 + 17);
  const pools = POOLS;
  const niveaux = Object.fromEntries(equipe.map((c) => [`${c.ext}:${c.id}`, niveau]));
  const partie = R.creerPartie({ equipe, graine: graine * 104729, jour: "2026-09-28", pools, niveaux, fiches, mode: "infini", gainMode: 1, xpMode: DONJON.modes.infini.xp });
  for (let pas = 0; pas < 4000; pas++) {
    const o = R.ouverts(partie.plan);
    const nd = R.entrer(partie, o[Math.floor(r() * o.length)]);
    const genre = nd.genre === "tresor" && R.mimiqueSurgit(partie, r) ? "mimique" : nd.genre;
    if (genre === "tresor") R.tresor(partie, r, pools.artefacts);
    if (nd.genre === "repos") R.repos(partie);
    if (nd.genre === "evenement") {
      R.tirerRencontre(partie, r).choix(partie, { r, pools }).find((c) => c.ok !== false).f();
      if (!partie.equipe.some((u) => !u.ko)) break;
    }
    if (["combat", "elite", "boss", "mimique"].includes(genre)) {
      const C = R.demarrerCombat(partie, genre, r, pools);
      let f = null;
      for (let t = 0; t < 600 && !f; t++) {
        const u = R.prochain(partie, C);
        if (!u) { f = R.issue(partie, C); break; }
        const { geste, cible } = u.camp === "e" ? R.choixIA(partie, C, u, r) : R.choixAuto(partie, C, u, "concentrer");
        R.resoudre(partie, C, u, geste, cible, r);
        f = R.issue(partie, C);
      }
      if (f !== "victoire") break;
      R.victoire(partie, C, r, pools.artefacts);
      if (nd.genre === "boss") { if (partie.etage >= 200) break; R.descendre(partie, pools); }
    }
  }
  return partie.stats.gardiens;
}

const rares = POOLS.allies.filter((c) => c.tier === "rare");
// Une rare quand le rôle en a, sinon une peu commune (pas de tireur rare).
const de = (role) => { const l = rares.filter((c) => R.roleCarte(c) === role); return l.length ? l : POOLS.allies.filter((c) => c.tier === "peucommun" && R.roleCarte(c) === role); };
const choisir = (l, g, k) => l[(g * 31 + k * 7) % l.length];
const equipe = (roles) => (g) => roles.map((ro, k) => choisir(de(ro), g, k));
const cle = (c) => `${c.ext}:${c.id}`;
const mesure = (roles, tech = null) => {
  const g = Array.from({ length: N }, (_, i) => {
    const eq = equipe(roles)(i + 1);
    const fiches = tech ? Object.fromEntries(eq.filter((c) => R.roleCarte(c) === "meneur").map((c) => [cle(c), { tech }])) : {};
    return descente(i + 1, { equipe: eq, niveau: 60, fiches });
  });
  return `${quant(g, 0.5)} · ${quant(g, 0.9)} (moy. ${f1(moy(g))})`;
};
console.log(`# Meneur — ${N} descentes infinies par cas, rares niv. 60 (tireur peu commun)\n\nGardiens franchis : médiane · 9/10 sous (moyenne).\n\n| Équipe | Gardiens |\n|---|---|`);
for (const [nom, roles, tech] of [
  ["Frappeur, tireur, soigneur, garde (repère)", ["frappeur", "tireur", "soigneur", "garde"]],
  ["Frappeur, tireur, soigneur, frappeur (repère)", ["frappeur", "tireur", "soigneur", "frappeur"]],
  ["Frappeur, tireur, soigneur, meneur (Galvaniser)", ["frappeur", "tireur", "soigneur", "meneur"]],
  ["Frappeur, tireur, soigneur, meneur (Cri de ralliement)", ["frappeur", "tireur", "soigneur", "meneur"], "ralliement"],
  ["Frappeur, tireur, soigneur, meneur (Marque du chasseur)", ["frappeur", "tireur", "soigneur", "meneur"], "marque"],
  ["Frappeur, débrouillard, soigneur, meneur (Galvaniser)", ["frappeur", "debrouillard", "soigneur", "meneur"]],
]) console.log(`| ${nom} | ${mesure(roles, tech)} |`);

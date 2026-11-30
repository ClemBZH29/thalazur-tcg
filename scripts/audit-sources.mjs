#!/usr/bin/env node
/**
 * Les sources à mécanique propre (19/11/2026) : Triple-Socle et Grandes
 * Ruines Centrales, mesurées au donjon infini contre des repères.
 *
 *   node scripts/audit-sources.mjs          # 300 descentes par cas
 *   node scripts/audit-sources.mjs 300 /chemin/vers/src
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const N = Number(process.argv[2]) || 300;
const SRC = process.argv[3] ? pathToFileURL(process.argv[3].replace(/\/?$/, "/")).href : new URL("../src/", import.meta.url).href;
const R = await import(`${SRC}donjon/regles.js`);
const PV = await import(`${SRC}donjon/pouvoirs.js`);
const { default: extension } = await import(`${SRC}extensions/troupe-valeran/extension.js`);
const { DONJON } = await import(`${SRC}config/tiers.js`);
const roster = JSON.parse(readFileSync(new URL("extensions/troupe-valeran/roster.json", SRC), "utf8"));
const POOLS = R.cartesDonjon([{ ...extension, roster }]);
const f1 = (x) => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const quant = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))];
const moy = (l) => l.reduce((s, x) => s + x, 0) / (l.length || 1);

/* Une descente infinie */
function descente(graine, { equipe, niveau, artefacts = POOLS.artefacts, source = null }) {
  const r = R.tirage(graine * 7919 + 17);
  const pools = { ...POOLS, artefacts };
  const niveaux = Object.fromEntries(equipe.map((c) => [`${c.ext}:${c.id}`, niveau]));
  const partie = R.creerPartie({ equipe, source, graine: graine * 104729, jour: "2026-09-28", pools, niveaux, mode: "infini", gainMode: 1, xpMode: DONJON.modes.infini.xp });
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
      if (nd.genre === "boss") {
        if (partie.etage >= 200) break;
        R.descendre(partie, pools);
      }
    }
  }
  return { gardiens: partie.stats.gardiens, reliques: partie.reliques.length, etage: partie.etage };
}


const par = (tier) => POOLS.allies.filter((c) => c.tier === tier);
const equipeTier = (tier, n) => (g) => { const l = par(tier); const r = R.tirage(g * 17 + n); return Array.from({ length: n }, () => l[Math.floor(r() * l.length)]); };
const lieu = (id) => POOLS.lieux.find((l) => l.id.includes(id));
const critPeu = POOLS.lieux.find((l) => l.tier === "peucommun" && PV.sourceDe(l).m.length === 1 && PV.sourceDe(l).m[0] === "crit")
  || POOLS.lieux.find((l) => PV.sourceDe(l).m[0] === "crit");
const leg = POOLS.lieux.filter((l) => l.tier === "legendaire");
const mesure = (cas) => {
  const g = Array.from({ length: N }, (_, i) => descente(i + 1, { ...cas, equipe: cas.equipe(i + 1) }).gardiens);
  return `${quant(g, 0.5)} · ${quant(g, 0.9)} (moy. ${f1(moy(g))})`;
};
const ligne = (nom, cas) => console.log(`| ${nom} | ${mesure(cas)} |`);
console.log(`# Sources à mécanique propre — ${N} descentes infinies par cas\n`);
console.log("Gardiens franchis : médiane · 9/10 sous (moyenne).\n");
for (const [titre, tier, niveau] of [["Rares niv. 60", "rare", 60], ["Légendaires niv. 100", "legendaire", 100]]) {
  console.log(`\n## Triple-Socle — 4 ${titre}\n\n| Source | Gardiens |\n|---|---|`);
  const eq = equipeTier(tier, 4);
  ligne("Aucune source", { equipe: eq, niveau });
  ligne(`${critPeu.nom} niv. 100 (${PV.effetsSource(critPeu, 100).map((e) => e.texte).join(", ")})`, { equipe: eq, niveau, source: { c: critPeu, niveau: 100, etoile: false } });
  ligne(`${leg[0].nom} niv. 100 étoilé`, { equipe: eq, niveau, source: { c: leg[0], niveau: 100, etoile: true } });
  for (const [n, et] of [[1, false], [100, false], [100, true]]) {
    ligne(`Triple-Socle niv. ${n}${et ? " étoilé" : ""} (×${PV.SPECIALES.socle(n, et)})`, { equipe: eq, niveau, source: { c: lieu("triple-socle"), niveau: n, etoile: et } });
  }
}
for (const niveau of [25, 60, 100]) {
  console.log(`\n## Grandes Ruines Centrales — cartes niv. ${niveau}\n\n| Équipe | Gardiens |\n|---|---|`);
  ligne("4 communes, sans source", { equipe: equipeTier("commun", 4), niveau });
  ligne("4 peu communes, sans source", { equipe: equipeTier("peucommun", 4), niveau });
  ligne("4 rares, sans source", { equipe: equipeTier("rare", 4), niveau });
  ligne("4 légendaires, sans source", { equipe: equipeTier("legendaire", 4), niveau });
  for (const [n, et, taille] of [[1, false, 5], [100, false, 5], [100, true, 6]]) {
    ligne(`${taille} communes, Ruines niv. ${n}${et ? " étoilées" : ""} (+${Math.round(PV.SPECIALES.ruines(n) * 100)} %)`, { equipe: equipeTier("commun", taille), niveau, source: { c: lieu("grandes-ruines"), niveau: n, etoile: et } });
  }
}
for (const [titre, tier, niveau] of [["Rares niv. 60", "rare", 60], ["Légendaires niv. 100", "legendaire", 100]]) {
  console.log(`\n## Grand Marais — 4 ${titre}\n\n| Source | Gardiens |\n|---|---|`);
  const eq = equipeTier(tier, 4);
  ligne("Aucune source", { equipe: eq, niveau });
  for (const [n, et] of [[1, false], [100, false], [100, true]]) {
    ligne(`Grand Marais niv. ${n}${et ? " étoilé" : ""} (${PV.effetsSource(lieu("grand-marais"), n, et)[0].texte})`, { equipe: eq, niveau, source: { c: lieu("grand-marais"), niveau: n, etoile: et } });
  }
}

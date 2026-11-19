#!/usr/bin/env node
/**
 * Le cumul des reliques (19/11/2026) : ce que vaut chaque pouvoir quand on
 * en empile, et ce que coûte le pire cas.
 *
 *   node scripts/audit-cumul-reliques.mjs        # 40 descentes par cas
 *   node scripts/audit-cumul-reliques.mjs 100
 *   node scripts/audit-cumul-reliques.mjs 40 /chemin/vers/src   # autres règles
 *
 * 1. Par relique : sa valeur seule, le nombre d'exemplaires qui atteint le
 *    plafond, et la chance d'en avoir 2, 3 ou 4 sur une descente à huit
 *    reliques (tirage réel : palier puis relique du palier).
 * 2. Le pire cas, relique par relique : une descente infinie où **toute**
 *    relique trouvée est celle-là (huit exemplaires vite), comparée à la
 *    descente normale. Les adversaires d'élite la portent aussi.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const N = Number(process.argv[2]) || 40;
const SRC = process.argv[3] ? pathToFileURL(process.argv[3].replace(/\/?$/, "/")).href : new URL("../src/", import.meta.url).href;
const R = await import(`${SRC}donjon/regles.js`);
const PV = await import(`${SRC}donjon/pouvoirs.js`);
const { default: extension } = await import(`${SRC}extensions/troupe-valeran/extension.js`);
const { DONJON } = await import(`${SRC}config/tiers.js`);
const roster = JSON.parse(readFileSync(new URL("extensions/troupe-valeran/roster.json", SRC), "utf8"));
const POOLS = R.cartesDonjon([{ ...extension, roster }]);
const pct = (x) => `${Math.round(x * 1000) / 10} %`;
const f1 = (x) => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const quant = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))];
const moy = (l) => l.reduce((s, x) => s + x, 0) / (l.length || 1);
const comb = (n, k) => { let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i; return c; };
const auMoins = (k, p, n = 8) => { let s = 0; for (let j = k; j <= n; j++) s += comb(n, j) * p ** j * (1 - p) ** (n - j); return s; };

/* 1. La table */
const POIDS = { commun: 45, peucommun: 33, rare: 17, legendaire: 5 };
const parPalier = {};
for (const a of POOLS.artefacts) parPalier[a.tier] = (parPalier[a.tier] || 0) + 1;
console.log(`# Cumul des reliques — ${N} descentes par cas\n`);
console.log("## 1. Chaque relique, empilée\n");
console.log("| Relique | Palier | Pouvoir | 1 exemplaire | Plafond | Exemplaires au plafond | Chance d'en avoir ≥ 2 · ≥ 3 · ≥ 4 (8 reliques) |");
console.log("|---|---|---|---:|---:|---:|---|");
for (const a of POOLS.artefacts) {
  const p = POIDS[a.tier] / 100 / parPalier[a.tier];
  for (const e of PV.effetsArtefact(a)) {
    const M = PV.MECANIQUES[e.mec];
    const plaf = M.plafond ?? Infinity;
    const n = plaf === Infinity ? "aucun plafond" : Math.ceil(plaf / e.val - 1e-9);
    console.log(`| ${a.nom} | ${a.tier} | ${M.nom} (${e.mec}) | ${M.texte(e.val)} | ${plaf === Infinity ? "—" : M.entier ? plaf : pct(plaf)} | ${n} | ${pct(auMoins(2, p))} · ${pct(auMoins(3, p))} · ${pct(auMoins(4, p))} |`);
  }
}

/* 2. Le pire cas */
function descente(graine, { equipe, niveau, artefacts, source = null }) {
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
  return { gardiens: partie.stats.gardiens, reliques: partie.reliques.length };
}

const ORDRE = ["legendaire", "rare", "peucommun", "commun"];
const equipeDe = (g, taille) => {
  const r = R.tirage(g * 31 + 7);
  const coll = new Set();
  const poids = [["commun", 58], ["peucommun", 28], ["rare", 11], ["legendaire", 3]];
  while (coll.size < taille) {
    let x = r() * 100, t = "commun";
    for (const [k, v] of poids) { x -= v; if (x <= 0) { t = k; break; } }
    const l = POOLS.allies.filter((c) => c.tier === t);
    coll.add(l[Math.floor(r() * l.length)]);
  }
  return [...coll].sort((a, b) => ORDRE.indexOf(a.tier) - ORDRE.indexOf(b.tier)).slice(0, 4);
};
const PROFILS = {
  "Avancé (45 cartes, niv. 60)": { niveau: 60, equipe: (g) => equipeDe(g, 45) },
  "Fort (4 légendaires niv. 100)": { niveau: 100, equipe: (g) => { const l = POOLS.allies.filter((c) => c.tier === "legendaire"); const r = R.tirage(g); return Array.from({ length: 4 }, () => l[Math.floor(r() * l.length)]); } },
};
console.log("\n## 2. Le pire cas : toutes les reliques trouvées sont la même (infini, gardiens franchis, médiane · 9/10 sous)\n");
const cas = [["Reliques au hasard (normal)", POOLS.artefacts], ...POOLS.artefacts.map((a) => [a.nom, [a]])];
console.log(`| Relique répétée | ${Object.keys(PROFILS).join(" | ")} |\n|---|${Object.keys(PROFILS).map(() => "---:").join("|")}|`);
for (const [nom, artefacts] of cas) {
  const cols = Object.values(PROFILS).map((P) => {
    const g = Array.from({ length: N }, (_, i) => descente(i + 1, { equipe: P.equipe(i + 1), niveau: P.niveau, artefacts }).gardiens);
    return `${quant(g, 0.5)} · ${quant(g, 0.9)} (moy. ${f1(moy(g))})`;
  });
  console.log(`| ${nom} | ${cols.join(" | ")} |`);
}

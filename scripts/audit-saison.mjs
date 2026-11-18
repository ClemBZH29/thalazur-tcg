/**
 * Audit des saisons — ce que rapporte un calendrier, et à qui.
 *
 *   node scripts/audit-saison.mjs
 *
 * Rejoue chaque saison de `src/config/saisons.js` avec les règles du site
 * pour quatre profils de présence, et compare ce qu'elle rapporte au revenu
 * ordinaire de la même période (gain passif et missions de Bodégué, en
 * équivalent boosters). Échoue si l'assidu gagne plus de 35 % de son revenu
 * ordinaire : l'événement est un bonus, pas un second gain passif. Signale
 * aussi ce qui manque encore pour ouvrir la saison (images, cartes promo).
 */
import { existsSync } from "node:fs";
import { ECONOMIE } from "../src/config/tiers.js";
import { COSMETIQUES, SAISONS } from "../src/config/saisons.js";
import { DOS_PAR_ID } from "../src/config/dos.js";
import { ecartJours, lireSaison, numero, ouvrirPorte, plusJours, reclamerDefi, verser, saisonVide } from "../src/saison/regles.js";

const PRIX = ECONOMIE.prix;
// Revenu ordinaire d'un joueur assidu, par jour, en boosters : le gain passif
// (3 par jour) et les missions (1,2 par jour, scripts/audit-missions.mjs).
const ORDINAIRE = (ECONOMIE.parHeure * 24) / PRIX + 1.2;
const PLAFOND = 0.35;

/** Un joueur fictif : PO, boosters au choix, cartes promo, ensembles. */
const vide = () => ({ bourse: { po: 0, gagne: 0 }, sachets: {}, collections: {}, dos: { gagnes: [], choisi: null }, stats: {}, saisons: {} });
const CARTES = { 1: { id: "p1" }, 2: { id: "p2" }, 3: { id: "p3" }, 4: { id: "p4" } };

/**
 * `vient(j)` : le joueur passe-t-il le jour j (1 = premier) ? `reussit(j)` :
 * remplit-il le défi ce jour-là ? Le défi est réclamé à la main : on simule
 * l'écart de compteur par une mesure qui le remplit.
 */
function jouer(s, { vient, reussit }) {
  let e = vide();
  const jours = ecartJours(s.debut, s.grace) + 1;
  for (let j = 1; j <= jours; j++) {
    if (!vient(j)) continue;
    const jour = plusJours(s.debut, j - 1);
    // Le défi du jour, s'il y en a un et que le joueur le remplit.
    if (j <= s.defis.length && reussit(j)) {
      const D = { jour, k: j, type: "boosters", n: 1, depart: 0, reclame: false };
      e = { ...e, saisons: { ...e.saisons, [s.id]: { ...lireSaison(e, s), defi: D } } };
      e = reclamerDefi(e, s, { jour, mesures: { boosters: 1 }, cartes: CARTES });
    }
    // Toutes les portes qu'il peut ouvrir ce jour-là, la sienne d'abord.
    for (let k = numero(s, jour); k >= 1; k--) e = ouvrirPorte(e, s, k, { jour, cartes: CARTES });
  }
  const S = lireSaison(e, s);
  const sachets = e.sachets["*"] || 0;
  return {
    po: e.bourse.po, sachets, cartes: Object.keys(e.collections[s.promo] || {}).length,
    ensembles: S.ensembles.length, portes: S.portes.length, reussis: S.reussis.length,
    boosters: e.bourse.po / PRIX + sachets,
  };
}

let echec = false;
for (const s of SAISONS) {
  const jours = ecartJours(s.debut, s.fin) + 1;
  console.log(`\n${s.nom} (${s.id}) : ${jours} jours, du ${s.debut} au ${s.fin}, portes ouvrables jusqu'au ${s.grace}`);

  // Ce que vaut le calendrier entier, poste par poste.
  let tout = { ...vide(), saisons: { [s.id]: saisonVide() } };
  for (const r of s.portes) tout = verser(tout, s, r, { cartes: CARTES });
  const poPortes = tout.bourse.po, sachetsPortes = tout.sachets["*"] || 0;
  const poDefis = s.defi.po * s.defis.length;
  const sachetsPaliers = s.paliers.reduce((n, p) => n + (p.recompense.sachets || 0), 0);
  console.log(`  Portes : ${poPortes} PO et ${sachetsPortes} boosters au choix`);
  console.log(`  Défis  : ${poDefis} PO (${s.defis.length} × ${s.defi.po}) ; paliers : ${sachetsPaliers} booster(s)`);

  const profils = [
    ["Assidu (tous les jours, tous les défis)", { vient: () => true, reussit: () => true }],
    ["Régulier (5 jours sur 7, 4 défis sur 5)", { vient: (j) => j % 7 !== 3 && j % 7 !== 6, reussit: (j) => j % 5 !== 0 }],
    ["Week-ends seulement", { vient: (j) => [5, 6].includes((j + 1) % 7) || j >= 24, reussit: () => true }],
    ["Arrivé le 15, assidu ensuite", { vient: (j) => j >= 15, reussit: () => true }],
  ];
  console.log("\n  Profil                                      PO   Boosters  Total(b)  /jour  vs ordinaire  Promo  Ensemble  Défis");
  for (const [nom, p] of profils) {
    const r = jouer(s, p);
    const part = r.boosters / (ORDINAIRE * jours);
    console.log(`  ${nom.padEnd(42)} ${String(r.po).padStart(5)} ${String(r.sachets).padStart(9)} ${r.boosters.toFixed(1).padStart(9)} ${(r.boosters / jours).toFixed(2).padStart(6)} ${(part * 100).toFixed(0).padStart(11)} % ${String(r.cartes).padStart(6)} ${String(r.ensembles).padStart(9)} ${String(r.reussis).padStart(6)}`);
    if (nom.startsWith("Assidu") && part > PLAFOND) {
      console.log(`  ✗ L'assidu gagne ${(part * 100).toFixed(0)} % de son revenu ordinaire (plafond ${PLAFOND * 100} %).`);
      echec = true;
    }
  }

  // Ce qui manque pour ouvrir.
  const manques = [];
  for (const r of [...s.portes, ...s.paliers.map((p) => p.recompense)]) {
    const dos = r.cosmetique && DOS_PAR_ID[COSMETIQUES[r.cosmetique]?.dos];
    if (dos && !existsSync(new URL(`../public/${dos.fichier}`, import.meta.url))) manques.push(`image du dos « ${dos.nom} » (public/${dos.fichier})`);
    else if (dos?.provisoire) manques.push(`image définitive du dos « ${dos.nom} » (public/${dos.fichier} est provisoire)`);
  }
  if (!existsSync(new URL(`../src/extensions/${s.promo}/roster.json`, import.meta.url))) {
    manques.push(`cartes promo : extension src/extensions/${s.promo}/ sans roster (les cartes gagnées attendront dans la partie)`);
  }
  if (manques.length) console.log(`\n  À livrer avant le ${s.debut} :\n${[...new Set(manques)].map((m) => `   - ${m}`).join("\n")}`);
}
console.log(`\nRevenu ordinaire de référence : ${ORDINAIRE.toFixed(1)} boosters par jour (gain passif et missions).`);
if (echec) process.exit(1);

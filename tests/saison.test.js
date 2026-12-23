/** La saison : portes du calendrier, rattrapage, défi du jour, paliers. */
import { describe, expect, test } from "vitest";
import {
  ecartJours, evaluerSaison, lireSaison, mettreAJourSaisons, numero, ouvrirPorte, plusJours, porteOuvrable,
  reclamerDefi, saisonDuJour, verserAttente,
} from "../src/saison/regles.js";
import { COSMETIQUES, SAISONS, SAISON_PAR_ID } from "../src/config/saisons.js";
import { TYPE_PAR_ID, mesuresMissions } from "../src/missions/regles.js";
import { DOS_PAR_ID } from "../src/config/dos.js";
import { etatVide } from "../src/lib/storage.js";

const S = SAISON_PAR_ID["solstice-noir-2026"];
const CARTES = { 1: { id: "1-promo-a", tier: "rare" }, 2: { id: "2-promo-b" }, 3: { id: "3-promo-c" }, 4: { id: "4-promo-d" } };
const le = (j, h = 10) => new Date(2026, 11, j, h, 0); // décembre 2026, heure locale
const jourDe = (j) => `2026-12-${String(j).padStart(2, "0")}`;
const po = (e) => e.bourse.po;
/** Un joueur qui a tout ouvert : de quoi rendre faisable chaque défi du barème. */
function joueur() {
  const coll = {};
  for (let i = 0; i < 30; i++) coll[`p${i}`] = { normale: 3, rainbow: 0, carte: { type: "pnj", tier: "commun" } };
  coll.l0 = { normale: 2, rainbow: 0, carte: { type: "lieu" } };
  return { ...etatVide(), collections: { troupe: coll }, stats: { descentes: 6 }, reliquaire: { ouvert: 1 } };
}
const ctx = { surplus: 100, dissolubles: 100, pnj: 30, lieux: 1, nouvellesParBooster: 2, descentes: 6, reliquaire: true };
const passer = (e, d) => mettreAJourSaisons(e, { mesures: mesuresMissions(e), ctx, maintenant: d, cartes: CARTES });

describe("le barème", () => {
  test("une porte et un défi par jour, du début à la fin", () => {
    for (const s of SAISONS) {
      expect(s.portes).toHaveLength(ecartJours(s.debut, s.fin) + 1);
      expect(s.defis).toHaveLength(ecartJours(s.debut, s.finDefis || s.fin) + 1);
      expect(s.debut <= s.fin && s.fin <= (s.finDefis || s.fin) && (s.finDefis || s.fin) <= s.grace).toBe(true);
    }
  });
  test("chaque défi est un type de mission connu", () => {
    for (const s of SAISONS) for (const d of [...s.defis, s.secours]) expect(TYPE_PAR_ID[d.type]).toBeTruthy();
  });
  test("chaque ensemble promis existe, avec un dos connu", () => {
    for (const s of SAISONS) {
      for (const r of [...s.portes, ...s.paliers.map((p) => p.recompense)]) {
        if (!r.cosmetique) continue;
        expect(COSMETIQUES[r.cosmetique]).toBeTruthy();
        expect(DOS_PAR_ID[COSMETIQUES[r.cosmetique].dos]).toBeTruthy();
      }
    }
  });
  test("Solstice Noir : dernière porte le 25/12, quatre cartes promo", () => {
    expect(plusJours(S.debut, S.portes.length - 1)).toBe("2026-12-25");
    const cartes = [...S.portes, ...S.paliers.map((p) => p.recompense)].filter((r) => r.carte != null);
    expect(cartes.map((r) => r.carte).sort()).toEqual([1, 2, 3, 4]);
    expect(S.portes.at(-1).cosmetique).toBe("solstice-noir");
  });
});

describe("la disposition", () => {
  test("chaque porte occupe un rectangle plein, une seule fois, sans trou", () => {
    for (const s of SAISONS) {
      for (const [nom, lignes] of Object.entries(s.disposition)) {
        const grille = lignes.map((l) => l.trim().split(/\s+/).map(Number));
        const largeur = grille[0].length;
        expect(grille.every((r) => r.length === largeur), nom).toBe(true);
        for (let k = 1; k <= s.portes.length; k++) {
          const cases = grille.flatMap((r, y) => r.map((v, x) => (v === k ? [x, y] : null)).filter(Boolean));
          expect(cases.length, `${nom} : porte ${k}`).toBeGreaterThan(0);
          const xs = cases.map((c) => c[0]), ys = cases.map((c) => c[1]);
          const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
          expect(w * h, `${nom} : porte ${k} n'est pas un rectangle`).toBe(cases.length);
        }
        expect(grille.flat().every((v) => v >= 1 && v <= s.portes.length), nom).toBe(true);
      }
    }
  });
});

describe("le calendrier", () => {
  test("la saison se voit du 01/12 au 31/12 inclus", () => {
    expect(saisonDuJour("2026-11-30")).toBeNull();
    expect(saisonDuJour("2026-12-01")?.id).toBe(S.id);
    expect(saisonDuJour("2026-12-31")?.id).toBe(S.id);
    expect(saisonDuJour("2027-01-01")).toBeNull();
  });
  test("le 25/12 est le jour 25", () => {
    expect(numero(S, "2026-12-25")).toBe(25);
    expect(ecartJours("2026-12-31", "2027-01-02")).toBe(2);
  });
});

describe("les portes", () => {
  test("la porte du jour s'ouvre et paie, une seule fois", () => {
    let e = joueur();
    const avant = po(e);
    e = ouvrirPorte(e, S, 1, { jour: jourDe(1), cartes: CARTES });
    expect(po(e)).toBe(avant + S.portes[0].po);
    expect(ouvrirPorte(e, S, 1, { jour: jourDe(1), cartes: CARTES })).toBe(e);
  });

  test("les PO des portes varient, pour 680 PO en tout", () => {
    const montants = S.portes.filter((r) => r.po).map((r) => r.po);
    expect(montants).toHaveLength(17);
    expect(montants.reduce((a, b) => a + b, 0)).toBe(680);
    expect(new Set(montants).size).toBeGreaterThan(5);
  });
  test("une porte à venir reste fermée", () => {
    // Un seul état : deux appels à `joueur()` peuvent tomber sur deux
    // millisecondes différentes (l'horloge de la bourse), et le test échouait
    // alors une fois de temps en temps.
    const avant = joueur();
    expect(ouvrirPorte(avant, S, 2, { jour: jourDe(1) })).toEqual(avant);
  });
  test("une seule porte manquée par jour, en plus de celle du jour", () => {
    let e = joueur();
    const j = jourDe(5);
    e = ouvrirPorte(e, S, 5, { jour: j, cartes: CARTES });
    e = ouvrirPorte(e, S, 1, { jour: j, cartes: CARTES });
    const bloque = ouvrirPorte(e, S, 2, { jour: j, cartes: CARTES });
    expect(bloque).toBe(e);
    expect(lireSaison(e, S).portes).toEqual([1, 5]);
    // Le lendemain, un nouveau rattrapage.
    e = ouvrirPorte(e, S, 2, { jour: jourDe(6), cartes: CARTES });
    expect(lireSaison(e, S).portes).toEqual([1, 2, 5]);
  });
  test("jusqu'au 31/12, toujours une seule porte manquée par jour", () => {
    let e = joueur();
    for (let k = 1; k <= 25; k++) e = ouvrirPorte(e, S, k, { jour: jourDe(25), cartes: CARTES });
    expect(lireSaison(e, S).portes).toEqual([1, 25]);
    for (let j = 26; j <= 31; j++) for (let k = 1; k <= 25; k++) e = ouvrirPorte(e, S, k, { jour: jourDe(j), cartes: CARTES });
    // Six jours de grâce, six portes de plus.
    expect(lireSaison(e, S).portes).toHaveLength(8);
  });
  test("une porte à venir ne se prend pas en rattrapage", () => {
    expect(porteOuvrable(S, lireSaison(joueur(), S), 25, jourDe(24))).toBe(false);
  });
  test("pendant la grâce, tout ce qui reste s'ouvre ; après, plus rien", () => {
    const e = joueur();
    expect(porteOuvrable(S, lireSaison(e, S), 3, "2026-12-31")).toBe(true);
    expect(porteOuvrable(S, lireSaison(e, S), 3, "2027-01-01")).toBe(false);
  });
  test("une carte promo entre dans l'extension promo", () => {
    const e = ouvrirPorte(joueur(), S, 6, { jour: jourDe(6), cartes: CARTES });
    expect(e.collections[S.promo]["1-promo-a"].normale).toBe(1);
  });
  test("une carte promo pas encore au catalogue attend, puis se verse", () => {
    let e = ouvrirPorte(joueur(), S, 6, { jour: jourDe(6), cartes: {} });
    expect(lireSaison(e, S).attente).toEqual([1]);
    expect(e.collections[S.promo]).toBeUndefined();
    e = verserAttente(e, S, { cartes: CARTES });
    expect(lireSaison(e, S).attente).toEqual([]);
    expect(e.collections[S.promo]["1-promo-a"].normale).toBe(1);
  });
  test("la dernière porte donne le dos et note l'ensemble", () => {
    const e = ouvrirPorte(joueur(), S, 25, { jour: jourDe(25), cartes: CARTES });
    expect(e.dos.gagnes).toContain("solstice-noir");
    expect(lireSaison(e, S).ensembles).toEqual(["solstice-noir"]);
  });
  test("des boosters au choix tombent dans les sachets au choix", () => {
    const e = ouvrirPorte(joueur(), S, 4, { jour: jourDe(4), cartes: CARTES });
    expect(e.sachets["*"]).toBe(1);
  });
});

describe("le défi du jour", () => {
  test("posé au premier passage du jour, il part du compteur du moment", () => {
    const e = passer({ ...joueur(), boosters: { troupe: 12 } }, le(1));
    const D = lireSaison(e, S).defi;
    expect(D).toMatchObject({ jour: jourDe(1), k: 1, type: "boosters", n: 2, depart: 12 });
  });
  test("rien avant la saison", () => {
    const e = joueur();
    expect(passer(e, new Date(2026, 10, 30, 10))).toBe(e);
  });
  test("rempli, il se réclame une fois", () => {
    let e = passer({ ...joueur(), boosters: { troupe: 12 } }, le(1));
    e = { ...e, boosters: { troupe: 14 } };
    const avant = po(e);
    e = reclamerDefi(e, S, { jour: jourDe(1), mesures: mesuresMissions(e), cartes: CARTES });
    expect(po(e)).toBe(avant + 50);
    expect(reclamerDefi(e, S, { jour: jourDe(1), mesures: mesuresMissions(e), cartes: CARTES })).toBe(e);
    expect(e.stats.defisSaison).toBe(1);
  });
  test("pas rempli à minuit, il est perdu ; rempli et oublié, il est payé", () => {
    let e = passer({ ...joueur(), boosters: { troupe: 12 } }, le(1));
    e = passer(e, le(2));
    expect(lireSaison(e, S).reussis).toEqual([]);
    e = { ...e, stats: { ...e.stats, descentes: 7 } };      // défi du 2 : une descente
    const avant = po(e);
    e = passer(e, le(3));
    expect(lireSaison(e, S).reussis).toEqual([2]);
    expect(po(e)).toBe(avant + 50);
  });
  test("un défi impossible devient le défi de secours", () => {
    const e = mettreAJourSaisons(joueur(), { mesures: mesuresMissions(joueur()), ctx: { ...ctx, pnj: 0 }, maintenant: le(2) });
    expect(lireSaison(e, S).defi.type).toBe(S.secours.type);
  });
  test("des défis jusqu'au 31/12, plus rien ensuite", () => {
    let e = passer(joueur(), le(25));
    e = passer(e, le(26));
    expect(lireSaison(e, S).defi).toMatchObject({ jour: jourDe(26), k: 26 });
    e = passer(e, le(31));
    expect(lireSaison(e, S).defi).toMatchObject({ jour: jourDe(31), k: 31 });
    e = passer(e, new Date(2027, 0, 1, 10));
    expect(lireSaison(e, S).defi).toBeNull();
  });
  test("une cible baissée au barème vaut pour le défi déjà confié, sans perdre l'avancée", () => {
    // Confié le 23/12 avec l'ancienne cible (5 commandes), 4 déjà livrées.
    const confie = { jour: jourDe(23), k: 23, type: "commandes", n: 5, depart: 10, reclame: false };
    let e = { ...joueur(), stats: { ...joueur().stats, commandes: 14 } };
    e = { ...e, saisons: { [S.id]: { ...lireSaison(e, S), defi: confie, cree: "2026-12-01" } } };
    const vu = evaluerSaison(e, S, { jour: jourDe(23), mesures: mesuresMissions(e) }).defi;
    expect(vu).toMatchObject({ n: 4, valeur: 4, atteint: true, quoi: "Livrer 4 commandes à Tafix" });
    const avant = po(e);
    e = reclamerDefi(e, S, { jour: jourDe(23), mesures: mesuresMissions(e), cartes: CARTES });
    expect(po(e)).toBe(avant + 50);
  });
  test("dix défis : un booster ; vingt : la quatrième carte promo", () => {
    let e = { ...joueur(), boosters: { troupe: 0 } };
    for (let j = 1; j <= 25; j++) {
      e = passer(e, le(j));
      const D = lireSaison(e, S).defi;
      const mesure = TYPE_PAR_ID[D.type].mesure;
      // Remplit le défi du jour en poussant son compteur.
      if (mesure === "possedees") {
        const coll = { ...e.collections.troupe };
        for (let i = 0; i < D.n; i++) coll[`neuve-${j}-${i}`] = { normale: 1, rainbow: 0, carte: { type: "pnj" } };
        e = { ...e, collections: { ...e.collections, troupe: coll } };
      } else if (mesure === "boosters") {
        e = { ...e, boosters: { troupe: (e.boosters.troupe || 0) + D.n } };
      } else {
        e = { ...e, stats: { ...e.stats, [mesure]: (e.stats[mesure] || 0) + D.n } };
      }
      e = reclamerDefi(e, S, { jour: jourDe(j), mesures: mesuresMissions(e), cartes: CARTES });
    }
    const fin = lireSaison(e, S);
    expect(fin.reussis).toHaveLength(25);
    expect(fin.paliers).toEqual([10, 20]);
    expect(e.collections[S.promo]["4-promo-d"].normale).toBe(1);
  });
});

describe("ce que voit le joueur", () => {
  test("la pastille compte la porte du jour, une porte manquée, le défi prêt", () => {
    let e = passer({ ...joueur(), boosters: { troupe: 0 } }, le(3));
    const ev = (x) => evaluerSaison(x, S, { jour: jourDe(3), mesures: mesuresMissions(x) });
    expect(ev(e).aReclamer).toBe(2); // porte du jour + une manquée
    e = ouvrirPorte(e, S, 3, { jour: jourDe(3) });
    e = ouvrirPorte(e, S, 1, { jour: jourDe(3) });
    expect(ev(e).aReclamer).toBe(0); // la 2e attend demain
  });
});

describe("deux appareils", () => {
  test("une porte ouverte des deux côtés ne paie qu'une fois", async () => {
    const { fusionner3 } = await import("../src/lib/nuage/fusion.js");
    const base = joueur();
    const ici = ouvrirPorte(base, S, 1, { jour: jourDe(1), cartes: CARTES });
    const la = ouvrirPorte(base, S, 1, { jour: jourDe(1), cartes: CARTES });
    const f = fusionner3(base, ici, la, etatVide());
    expect(f.saisons[S.id].portes).toEqual([1]);
    expect(f.bourse.po).toBe(ici.bourse.po);
  });
  test("deux portes différentes s'additionnent", async () => {
    const { fusionner3 } = await import("../src/lib/nuage/fusion.js");
    const base = joueur();
    const ici = ouvrirPorte(base, S, 2, { jour: jourDe(2), cartes: CARTES });
    const la = ouvrirPorte(base, S, 1, { jour: jourDe(2), cartes: CARTES });
    const f = fusionner3(base, ici, la, etatVide());
    expect(f.saisons[S.id].portes).toEqual([1, 2]);
  });
  test("une carte promo gagnée des deux côtés reste en un exemplaire", async () => {
    const { fusionner3 } = await import("../src/lib/nuage/fusion.js");
    const cartes = { 1: { id: "1-promo-a", num: 1 } };
    const base = joueur();
    const ici = ouvrirPorte(base, S, 6, { jour: jourDe(6), cartes });
    const la = ouvrirPorte(base, S, 6, { jour: jourDe(6), cartes });
    const f = fusionner3(base, ici, la, etatVide());
    expect(f.collections[S.promo]["1-promo-a"].normale).toBe(1);
  });
});

describe("la musique de la saison", async () => {
  const { themeDonjon } = await import("../src/saison/regles.js");
  const SOL = await import("../src/son/musique-solstice.js");
  const DJ = await import("../src/son/musique.js");
  test("le Coin du feu appelle le Solstice toute l'année, même sans saison et sans l'option", () => {
    expect(themeDonjon({ source: { ext: "saison", nom: "Coin du feu" }, musiqueSaison: false })).toBe("solstice");
  });
  test("pendant la saison, son thème si le joueur l'a gardé", () => {
    expect(themeDonjon({ saison: S })).toBe("solstice");
    expect(themeDonjon({ saison: S, musiqueSaison: false })).toBe("donjon");
    expect(themeDonjon({ source: { ext: "troupe-valeran", nom: "Azar" } })).toBe("donjon");
  });
  test("la partition tient dans sa boucle et n'appelle que des instruments déclarés", () => {
    for (const P of [SOL.PARTITION, DJ.PARTITION]) {
      for (const [b, , inst] of P.evenements) {
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(P.temps);
        expect(P.instruments[inst] || P.alterne?.[inst], inst).toBeTruthy();
      }
      for (const alt of Object.values(P.alterne || {})) for (const i of alt) expect(P.instruments[i], i).toBeTruthy();
    }
  });
  test("chaque échantillon des deux thèmes existe dans public/son/orchestre", async () => {
    const { existsSync } = await import("node:fs");
    for (const P of [SOL.PARTITION, DJ.PARTITION]) {
      for (const I of Object.values(P.instruments)) for (const [, nom] of I.ech) {
        expect(existsSync(new URL(`../public/son/orchestre/${nom}.mp3`, import.meta.url)), nom).toBe(true);
      }
    }
  });
  test("le thème du Donjon n'a pas bougé : mêmes évènements qu'avant la partition", () => {
    expect(DJ.PARTITION.evenements).toBe(DJ.EVENEMENTS);
    expect(DJ.PARTITION.bpm).toBe(96);
    expect(DJ.EVENEMENTS.length).toBeGreaterThan(1000);
  });
});

describe("les cartes promo au Donjon", async () => {
  const { cartesDonjon, origineCarte, roleCarte, prixRachat, RACHAT_MIRKO } = await import("../src/donjon/regles.js");
  const { effetsSource, effetsArtefact } = await import("../src/donjon/pouvoirs.js");
  const { BOOSTERS } = await import("../src/extensions/index.js");
  const { themeDonjon } = await import("../src/saison/regles.js");
  const POOLS = cartesDonjon(BOOSTERS);
  const promo = (nom) => POOLS.promo.toutes.find((c) => c.nom.startsWith(nom));
  test("les quatre cartes du Solstice sont dans l'extension Saison, hors des listes communes", () => {
    expect(POOLS.promo.toutes).toHaveLength(4);
    for (const liste of ["toutes", "allies", "monstres", "rivaux", "lieux", "artefacts"]) {
      expect(POOLS[liste].some((c) => c.ext === "saison"), liste).toBe(false);
    }
    expect(POOLS.promo.allies.map((c) => c.nom).sort()).toEqual(["Kobold du Solstice", "Mendares du Solstice"]);
  });
  test("le kobold part intendant avec Main secourable et Galvaniser, Mendares soigneur avec Double frappe et Soin", () => {
    const k = promo("Kobold"), m = promo("Mendares");
    expect(roleCarte(k)).toBe("intendant");
    expect([origineCarte(k, "geste"), origineCarte(k, "tech")]).toEqual(["secours", "galva"]);
    expect(roleCarte(m)).toBe("soigneur");
    expect([origineCarte(m, "geste"), origineCarte(m, "tech")]).toEqual(["double", "soin"]);
  });
  test("le Coin du feu donne Apprentissage et Contrebande, et appelle la musique du Solstice", () => {
    const c = promo("Coin du feu");
    expect(effetsSource(c, 1).map((e) => e.mec)).toEqual(["xp", "butin"]);
    expect(themeDonjon({ source: c, musiqueSaison: false })).toBe("solstice");
  });
  test("Mirko rachète la Caisse au prix d'une légendaire", () => {
    const caisse = promo("Caisse"), autre = { ...caisse, nom: "Autre chose", ext: "saison" };
    expect(effetsArtefact(caisse).map((e) => e.mec)).toEqual(["resistance"]);
    const p = { etage: 1, mode: "jour", gain: 1, taux: 1, benediction: 0, equipe: [], reliques: [] };
    expect(prixRachat(p, caisse)).toBeGreaterThan(prixRachat(p, autre));
    expect(RACHAT_MIRKO).toBe(2);
  });
});

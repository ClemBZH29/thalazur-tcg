/** La chasse aux Kobolds du Solstice : le Donjon, la jauge, ses paliers, la fusion, la purge. */
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import extension from "../src/extensions/troupe-valeran/extension.js";
import { cartesDonjon, creerPartie, demarrerCombat, tirage, victoire } from "../src/donjon/regles.js";
import {
  chasseOuverte, compterKobolds, compterTicket, evaluerCommunaute, fusionnerSaisons, purgerAvantSaisons,
  reclamerCommun, titresSaisons,
} from "../src/saison/regles.js";
import { SAISON_PAR_ID } from "../src/config/saisons.js";
import { etatVide } from "../src/lib/storage.js";

const roster = JSON.parse(readFileSync(new URL("../src/extensions/troupe-valeran/roster.json", import.meta.url), "utf8"));
const POOLS = cartesDonjon([{ ...extension, roster }]);
const equipe = POOLS.allies.slice(0, 4);
const s = SAISON_PAR_ID["solstice-noir-2026"];
const C = s.communaute;
const KOBOLD = { id: "001-kobold-du-solstice", num: "001", nom: "Kobold du Solstice", type: "pnj", tier: "commun", rep1: "Farfadet", ext: "saison" };
const cartes = { 1: { ...KOBOLD } };

describe("le Kobold au Donjon", () => {
  const partie = (kobold) => creerPartie({ equipe, graine: 5, jour: "x", pools: POOLS, kobold });

  test("hors chasse, la descente reste celle d'avant", () => {
    const a = demarrerCombat(partie(null), "combat", tirage(9), POOLS);
    const b = demarrerCombat(partie(null), "combat", tirage(9), POOLS);
    expect(a.ennemis.map((m) => m.c.id)).toEqual(b.ennemis.map((m) => m.c.id));
    expect(a.ennemis.some((m) => m.kobold)).toBe(false);
  });

  test("pendant la chasse, il s'ajoute (au plus un), jamais aux mimiques", () => {
    const k = { carte: KOBOLD, chance: 1 };
    for (const genre of ["combat", "elite", "boss"]) {
      const sans = demarrerCombat(partie(null), genre, tirage(3), POOLS).ennemis.length;
      const avec = demarrerCombat(partie(k), genre, tirage(3), POOLS).ennemis;
      expect(avec.length).toBe(sans + 1);
      expect(avec.filter((m) => m.kobold).length).toBe(1);
    }
    expect(demarrerCombat(partie(k), "mimique", tirage(3), POOLS).ennemis.some((m) => m.kobold)).toBe(false);
  });

  test("un adversaire comme les autres, compté à la victoire", () => {
    const p = partie({ carte: KOBOLD, chance: 1 });
    const CC = demarrerCombat(p, "combat", tirage(4), POOLS);
    const ko = CC.ennemis.find((m) => m.kobold);
    expect(ko.pvMax).toBeGreaterThan(0);
    for (const m of CC.ennemis) { m.pv = 0; m.ko = true; }
    victoire(p, CC, tirage(1), []);
    expect(p.stats.kobolds).toBe(1);
  });

  test("environ un combat sur cinq", () => {
    const p = creerPartie({ equipe, graine: 5, jour: "x", pools: POOLS, kobold: { carte: KOBOLD, chance: C.chance } });
    let n = 0;
    for (let i = 0; i < 2000; i++) n += demarrerCombat(p, "combat", tirage(i), POOLS).ennemis.some((m) => m.kobold) ? 1 : 0;
    expect(n / 2000).toBeGreaterThan(0.15);
    expect(n / 2000).toBeLessThan(0.25);
  });
});

describe("la jauge et ses paliers", () => {
  const jour = "2026-12-10";
  const e0 = etatVide();

  test("la chasse court pendant les défis, pas après", () => {
    expect(chasseOuverte(s, "2026-11-30")).toBe(false);
    expect(chasseOuverte(s, "2026-12-01")).toBe(true);
    expect(chasseOuverte(s, "2026-12-25")).toBe(true);
    // Prolongée jusqu'au 31/12 (23/12/2026).
    expect(chasseOuverte(s, "2026-12-31")).toBe(true);
    expect(chasseOuverte(s, "2027-01-01")).toBe(false);
    expect(compterKobolds(e0, s, 3, { jour: "2027-01-01" })).toBe(e0);
  });

  test("un palier se réclame avec la jauge franchie et cinq tickets dépensés", () => {
    let e = compterKobolds(e0, s, 12, { jour });
    expect(evaluerCommunaute(e, s, { jour, total: 600 }).paliers[0].reclamable).toBe(false);
    for (let i = 0; i < C.ticketsRequis; i++) e = compterTicket(e, s, { jour });
    const ev = evaluerCommunaute(e, s, { jour, total: 600 });
    expect(ev.kobolds).toBe(12);
    expect(ev.eligible).toBe(true);
    expect(ev.paliers.map((p) => p.reclamable)).toEqual([true, false, false, false, false]);
    const apres = reclamerCommun(e, s, 500, { jour, total: 600, cartes });
    expect(apres.tickets.donjon).toBe((e.tickets?.donjon || 0) + 2);
    expect(reclamerCommun(apres, s, 500, { jour, total: 600, cartes })).toBe(apres);
    expect(reclamerCommun(e, s, 1500, { jour, total: 600, cartes })).toBe(e);
  });

  test("la rainbow du Kobold, le titre, le coffre", () => {
    let e = e0;
    for (let i = 0; i < C.ticketsRequis; i++) e = compterTicket(e, s, { jour });
    for (const n of [3000, 5000, 7500]) e = reclamerCommun(e, s, n, { jour, total: 8000, cartes });
    expect(e.collections.saison[KOBOLD.id].rainbow).toBe(1);
    expect(titresSaisons(e)).toEqual([{ id: "saison:solstice-noir-2026:5000", titre: "Fléau des Kobolds" }]);
    expect(e.sachets["*"]).toBe(3);
    expect(e.tickets.donjon).toBe(5);
    // Après la grâce, plus rien ne se réclame.
    expect(evaluerCommunaute(e, s, { jour: "2027-01-01", total: 8000 }).aReclamer).toBe(0);
  });
});

describe("deux appareils et l'avant-saison", () => {
  test("les Kobolds s'additionnent, un palier pris des deux côtés se reprend", () => {
    const base = { [s.id]: { kobolds: 10, tickets: 5, communs: [] } };
    const ici = { [s.id]: { kobolds: 30, tickets: 6, communs: [500] } };
    const la = { [s.id]: { kobolds: 15, tickets: 5, communs: [500] } };
    const { saisons, doublons } = fusionnerSaisons(base, ici, la);
    expect(saisons[s.id].kobolds).toBe(35);
    expect(saisons[s.id].tickets).toBe(6);
    expect(saisons[s.id].communs).toEqual([500]);
    expect(doublons.tickets).toBe(2);
  });

  test("avant l'ouverture, ni calendrier ni carte promo dans la partie", () => {
    const e = { ...etatVide(), saisons: { [s.id]: { portes: [1] } }, collections: { saison: { x: { normale: 1 } }, "troupe-valeran": {} } };
    const p = purgerAvantSaisons(e, "2026-11-19");
    expect(p.saisons).toEqual({});
    expect(p.collections).toEqual({ "troupe-valeran": {} });
    // Après l'ouverture : une saison née en novembre (essai) part aussi ; née à l'ouverture, elle reste.
    const p2 = purgerAvantSaisons(e, "2026-12-01");
    expect(p2.saisons).toEqual({});
    expect(p2.collections).toEqual({ "troupe-valeran": {} });
    const vraie = { ...e, saisons: { [s.id]: { portes: [1], kobolds: 4, cree: "2026-12-01" } } };
    expect(purgerAvantSaisons(vraie, "2026-12-03")).toBe(vraie);
    expect(purgerAvantSaisons({ ...vraie, saisons: { [s.id]: { portes: [1], cree: "2026-11-30" } } }, "2026-12-03").saisons).toEqual({});
    // Une horloge en retard ne retire pas une vraie saison du compte.
    expect(purgerAvantSaisons(vraie, "2026-11-20")).toBe(vraie);
  });
});

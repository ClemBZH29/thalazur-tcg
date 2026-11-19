/** La dotation de l'aperçu des testeurs (1.1.0). */
import { describe, expect, test } from "vitest";
import { BOOSTERS } from "../src/extensions/index.js";
import { doterApercu } from "../src/lib/sauvegarde/apercu.js";
import { etatVide } from "../src/lib/storage.js";

describe("l'aperçu des testeurs", () => {
  test("toutes les cartes des extensions ouvertes, sans full art ni PJ, et 10 000 vestiges", () => {
    const e = doterApercu(etatVide());
    const troupe = BOOSTERS.find((b) => b.statut === "ouvert");
    const coll = e.collections[troupe.id];
    expect(Object.keys(coll).length).toBe(troupe.roster.lignes.length);
    expect(Object.values(coll).every((x) => x.normale === 3 && ["commun", "peucommun", "rare", "legendaire"].includes(x.carte.tier))).toBe(true);
    expect(Object.keys(coll).some((id) => id.startsWith("pj-"))).toBe(false);
    expect(e.reliquaire.vestiges).toBe(10000);
  });
  test("une seule fois par partie", () => {
    const e = doterApercu(etatVide());
    const joue = { ...e, reliquaire: { ...e.reliquaire, vestiges: 12 } };
    expect(doterApercu(joue)).toBe(joue);
  });
});

describe("outils de développement", async () => {
  const { doterTout, starResetTout } = await import("../src/lib/sauvegarde/apercu.js");
  const { etatVide } = await import("../src/lib/storage.js");
  test("toutes les cartes, promo comprises, deux rainbow ; puis le STAR RESET global les retire", () => {
    const e = doterTout(etatVide());
    const tout = Object.values(e.collections).flatMap((c) => Object.values(c));
    expect(tout.length).toBeGreaterThan(200);
    expect(e.collections.saison).toBeTruthy();
    expect(tout.every((x) => x.normale === 3 && x.rainbow === 2)).toBe(true);
    const r = starResetTout(e);
    expect(Object.values(r.collections).flatMap((c) => Object.values(c)).every((x) => !x.normale && !x.rainbow)).toBe(true);
  });
});

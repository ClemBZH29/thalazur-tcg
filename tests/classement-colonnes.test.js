/** Les compteurs que les colonnes du classement lisent (13/10/2026). */
import { describe, expect, test } from "vitest";
const { terminer, idPartie } = await import("../src/jeu/donjon.js");
const { etatVide } = await import("../src/lib/storage.js");
const { fusionnerDonjon } = await import("../src/lib/nuage/fusion.js");
const { trier, colonneSaison } = await import("../src/succes/Classement.jsx");
const { assainirLigne } = await import("../src/succes/classement.js");
const { resumeClassement } = await import("../src/succes/regles.js");

const jour = new Date().toLocaleDateString("sv");
const infini = { id: 1, graine: 3, jour, mode: "infini", etage: 7, equipe: [] };

describe("colonnes du classement", () => {
  test("l'étage le plus profond de l'infini est retenu, et ne recule pas", () => {
    const e = { ...etatVide(), donjon: { jour, tentatives: 0, partie: infini, etageMax: 4 } };
    const resume = { issue: "chute", etage: 7, gardiens: 6, complete: false, mode: "infini", id: idPartie(infini) };
    const apres = terminer(e, { butin: 10, resume });
    expect(apres.donjon.etageMax).toBe(7);
    expect(apres.donjon.recordInfini).toBe(6);
    const moins = { ...e, donjon: { ...e.donjon, etageMax: 9 } };
    expect(terminer(moins, { butin: 10, resume }).donjon.etageMax).toBe(9);
  });

  test("deux appareils : l'étage le plus profond l'emporte", () => {
    expect(fusionnerDonjon({}, { etageMax: 5 }, { etageMax: 8 }).etageMax).toBe(8);
  });

  test("le tri suit la colonne choisie, puis la renommée", () => {
    const l = [
      { pseudo: "A", renommee: 100, eclats: 5 },
      { pseudo: "B", renommee: 300, eclats: 5 },
      { pseudo: "C", renommee: 50, eclats: 90 },
    ];
    expect(trier(l, "renommee").map((x) => x.pseudo)).toEqual(["B", "A", "C"]);
    expect(trier(l, "eclats").map((x) => x.pseudo)).toEqual(["C", "B", "A"]);
  });
});

describe("la colonne de la saison (30/11/2026)", () => {
  test("pendant le Solstice : « Kobolds du Solstice », le compte de cette saison seulement", () => {
    const c = colonneSaison("2026-12-10");
    expect(c.nom).toBe("Kobolds du Solstice");
    expect(c.val({ saison: { id: "solstice-noir-2026", kobolds: 42 } })).toBe(42);
    expect(c.val({ saison: { id: "autre-saison", kobolds: 42 } })).toBe(0);
    expect(c.txt(42)).toBe("42");
    expect(c.txt(0)).toBe("—");
  });
  test("hors saison : « Saison », et rien", () => {
    const c = colonneSaison("2027-02-01");
    expect(c.nom).toBe("Saison");
    expect(c.txt(c.val({ saison: { id: "solstice-noir-2026", kobolds: 42 } }))).toBe("—");
  });
  test("lecture bornée d'une ligne écrite par un autre joueur", () => {
    expect(assainirLigne({ pseudo: "a", saison: { id: "solstice-noir-2026", kobolds: 1e9 } }).saison.kobolds).toBe(1000000);
    expect(assainirLigne({ pseudo: "a", saison: { id: 3 } }).saison).toBeUndefined();
  });
  test("publication : rien sans Kobold", () => {
    const cat = { extensions: [], parId: new Map() };
    expect(resumeClassement(cat, etatVide(), null).saison).toBeUndefined();
  });
});

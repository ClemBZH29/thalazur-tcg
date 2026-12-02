import { describe, expect, test } from "vitest";
import { reliquesPromo } from "../src/saison/regles.js";

const SOLSTICE = { id: "s", promo: "saison", debut: "2026-12-01", fin: "2026-12-25", grace: "2026-12-31", reliques: [3] };
const SOLSTICE_2027 = { ...SOLSTICE, id: "s2", debut: "2027-12-01", fin: "2027-12-25", grace: "2027-12-31" };
const PRINTEMPS = { id: "p", promo: "saison", debut: "2027-04-01", fin: "2027-04-20", grace: "2027-04-26", reliques: [] };
const CAISSE = { ext: "saison", num: "003", id: "003-caisse", type: "artefact" };
const AUTRE = { ext: "saison", num: "009", id: "009-autre", type: "artefact" };
const saisons = [SOLSTICE, PRINTEMPS, SOLSTICE_2027];

describe("les artéfacts promo au Donjon", () => {
  test("pendant sa saison, grâce comprise, la relique tombe pour tout le monde", () => {
    expect(reliquesPromo([CAISSE, AUTRE], "2026-12-01", saisons)).toEqual([CAISSE]);
    expect(reliquesPromo([CAISSE], "2026-12-31", saisons)).toEqual([CAISSE]);
  });
  test("hors de sa saison, elle ne tombe pour personne, jusqu'à la saison suivante qui la déclare", () => {
    expect(reliquesPromo([CAISSE], "2026-11-30", saisons)).toEqual([]);
    expect(reliquesPromo([CAISSE], "2027-01-01", saisons)).toEqual([]);
    expect(reliquesPromo([CAISSE], "2027-04-10", saisons)).toEqual([]);
    expect(reliquesPromo([CAISSE], "2027-12-01", saisons)).toEqual([CAISSE]);
  });
});

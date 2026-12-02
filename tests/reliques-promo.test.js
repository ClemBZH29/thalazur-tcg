import { describe, expect, test } from "vitest";
import { reliquesPromo } from "../src/saison/regles.js";

const SAISON = { id: "s", promo: "saison", debut: "2026-12-01", fin: "2026-12-25", grace: "2026-12-31" };
const CAISSE = { ext: "saison", id: "003-caisse", type: "artefact" };
const AUTRE = { ext: "ancienne", id: "001-relique", type: "artefact" };
const possede = { saison: { "003-caisse": { normale: 1 } } };

describe("les artéfacts promo au Donjon", () => {
  test("pendant l'événement, la relique de la saison tombe pour tout le monde", () => {
    expect(reliquesPromo([CAISSE, AUTRE], {}, "2026-12-02", [SAISON])).toEqual([CAISSE]);
    expect(reliquesPromo([CAISSE], {}, "2026-12-25", [SAISON])).toEqual([CAISSE]);
  });
  test("avant et après l'événement, seulement pour qui la possède", () => {
    expect(reliquesPromo([CAISSE], {}, "2026-11-30", [SAISON])).toEqual([]);
    expect(reliquesPromo([CAISSE], {}, "2026-12-26", [SAISON])).toEqual([]);
    expect(reliquesPromo([CAISSE], possede, "2027-01-15", [SAISON])).toEqual([CAISSE]);
  });
});

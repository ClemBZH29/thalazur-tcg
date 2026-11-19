/** L'équipe d'un record de profondeur, au classement (1.1.2). */
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import extension from "../src/extensions/troupe-valeran/extension.js";
import { cartesDonjon, creerPartie, photoRecord, allie } from "../src/donjon/regles.js";
import { idPartie, terminer } from "../src/jeu/donjon.js";
import { assainirEquipe, assainirLigne } from "../src/succes/classement.js";
import { resumeClassement } from "../src/succes/regles.js";
import { fusionnerDonjon } from "../src/lib/nuage/fusion.js";

const roster = JSON.parse(readFileSync(new URL("../src/extensions/troupe-valeran/roster.json", import.meta.url), "utf8"));
const POOLS = cartesDonjon([{ ...extension, roster }]);
const partie = () => {
  const p = creerPartie({ equipe: POOLS.allies.slice(0, 3), graine: 3, jour: "x", pools: POOLS, mode: "infini" });
  const r = allie(p, POOLS.allies[9]); r.recrue = true; p.equipe.push(r);
  p.etage = 12; p.stats.gardiens = 11; p.benediction = 2;
  p.reliques = [POOLS.artefacts[0], POOLS.artefacts[0], { ...POOLS.artefacts[1], pretee: true }];
  return p;
};

describe("photoRecord", () => {
  test("l'équipe, recrue marquée, les reliques gardées et les autels", () => {
    const ph = photoRecord(partie());
    expect(ph.cartes).toHaveLength(4);
    expect(ph.cartes[3].recrue).toBe(true);
    expect(ph.reliques).toHaveLength(2);
    expect(ph).toMatchObject({ etage: 12, gardiens: 11, autels: 2 });
  });
});

describe("la fin de descente garde la photo d'un nouveau record seulement", () => {
  const p = partie();
  const id = idPartie(p);
  const etat = (etageMax) => ({ donjon: { jour: "2026-11-19", tentatives: 0, etageMax, partie: p }, bourse: {}, stats: {} });
  const resume = { issue: "defaite", etage: 12, gardiens: 11, mode: "infini", id, pas: p.pas || 0, photo: photoRecord(p) };
  test("plus profond : photographiée, montrée par défaut, sans fuite dans `dernier`", () => {
    const e = terminer(etat(8), { butin: 0, resume });
    expect(e.donjon.equipeRecord).toMatchObject({ etage: 12, montrer: true });
    expect(e.donjon.dernier.photo).toBeUndefined();
  });
  test("pas plus profond : rien", () => {
    const e = terminer(etat(20), { butin: 0, resume });
    expect(e.donjon?.equipeRecord).toBeUndefined();
  });
});

describe("publication et lecture", () => {
  const er = { ...photoRecord(partie()), jour: "2026-11-19", montrer: true, maj: 1 };
  const cat = { extensions: [], parId: new Map() };
  test("publiée si montrée et à jour avec l'étage, sans montrer ni maj", () => {
    const l = resumeClassement(cat, { donjon: { etageMax: 12, equipeRecord: er } }, null);
    expect(l.equipe.etage).toBe(12);
    expect(l.equipe.montrer).toBeUndefined();
    expect(resumeClassement(cat, { donjon: { etageMax: 12, equipeRecord: { ...er, montrer: false } } }, null).equipe).toBeUndefined();
    expect(resumeClassement(cat, { donjon: { etageMax: 30, equipeRecord: er } }, null).equipe).toBeUndefined();
  });
  test("une équipe falsifiée est bornée", () => {
    const x = assainirEquipe({ etage: 1e9, cartes: Array(9).fill({ ext: "e", id: "i", niveau: 900, etoiles: "4" }), reliques: "x", source: { ext: 1 }, jour: "<b>" });
    expect(x.cartes).toHaveLength(6);
    expect(x.cartes[0]).toMatchObject({ niveau: 100, etoiles: 0, recrue: false });
    expect(x).toMatchObject({ etage: 100000, reliques: [], source: null, jour: "" });
    expect(assainirEquipe({ cartes: [] })).toBeNull();
    expect(assainirLigne({ pseudo: "a" }).equipe).toBeUndefined();
  });
});

describe("fusion", () => {
  test("l'étage le plus profond l'emporte, puis le dernier choix", () => {
    const a = { etage: 10, maj: 5, montrer: true }, b = { etage: 12, maj: 1, montrer: false };
    expect(fusionnerDonjon({}, { equipeRecord: a }, { equipeRecord: b }).equipeRecord).toBe(b);
    const c = { etage: 12, maj: 9, montrer: true };
    expect(fusionnerDonjon({}, { equipeRecord: c }, { equipeRecord: b }).equipeRecord).toBe(c);
  });
});

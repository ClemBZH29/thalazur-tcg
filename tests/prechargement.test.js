/** La liste des illustrations préchargées suit le dossier public. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, test } from "vitest";
import {
  DOSSIERS, PAGES, RACINE, VARIANTES, _prete, ecartees, imagesDePage, preparerPage, vagues,
} from "../src/lib/prechargement.js";

const PUBLIC = new URL("../public/", import.meta.url);

/** Un écran qui répond aux requêtes « étroites » (téléphone) ou non (bureau). */
const telephone = () => true;
const bureau = () => false;

describe("préchargement", () => {
  test("chaque fichier listé existe", () => {
    for (const n of RACINE) expect(existsSync(new URL(`${n}.webp`, PUBLIC)), n).toBe(true);
    for (const [d, noms] of Object.entries(DOSSIERS)) {
      for (const n of noms) expect(existsSync(new URL(`${d}/${n}.webp`, PUBLIC)), `${d}/${n}`).toBe(true);
    }
  });

  test("chaque dossier listé l'est en entier : une image ajoutée ne s'oublie pas", () => {
    for (const [d, noms] of Object.entries(DOSSIERS)) {
      const sur = readdirSync(new URL(`${d}/`, PUBLIC)).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5));
      expect([...sur].sort(), d).toEqual([...noms].sort());
    }
  });

  test("les vagues couvrent tout, sans doublon, quand l'écran n'est pas connu", () => {
    const toutes = vagues("/").flat();
    const attendu = RACINE.length + Object.values(DOSSIERS).reduce((s, l) => s + l.length, 0);
    expect(toutes.length).toBe(attendu);
    expect(new Set(toutes).size).toBe(toutes.length);
  });
});

describe("préchargement : variantes d'écran", () => {
  test("chaque variante nomme des images de son dossier, d'un seul côté", () => {
    for (const v of VARIANTES) {
      for (const n of [...v.siEtroit, ...v.sinon]) expect(DOSSIERS[v.dossier], `${v.dossier}/${n}`).toContain(n);
      expect(v.siEtroit.filter((n) => v.sinon.includes(n))).toEqual([]);
      expect(v.etroit).toMatch(/^\(max-width: \d+px\)$/);
    }
  });

  test("la requête de chaque variante est celle de la page qui choisit l'image", () => {
    const lire = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
    const sources = { missions: lire("../src/styles/missions.css"), kazim: lire("../src/mines/Personnages.jsx") };
    for (const v of VARIANTES) expect(sources[v.dossier], v.dossier).toContain(v.etroit);
  });

  test("au téléphone, aucune image de bureau ; au bureau, aucune image de téléphone", () => {
    const tel = vagues("/", [], telephone).flat();
    const bur = vagues("/", [], bureau).flat();
    for (const v of VARIANTES) {
      for (const n of v.sinon) expect(tel).not.toContain(`/${v.dossier}/${n}.webp`);
      for (const n of v.siEtroit) expect(tel).toContain(`/${v.dossier}/${n}.webp`);
      for (const n of v.siEtroit) expect(bur).not.toContain(`/${v.dossier}/${n}.webp`);
      for (const n of v.sinon) expect(bur).toContain(`/${v.dossier}/${n}.webp`);
    }
    const ecart = VARIANTES.reduce((s, v) => s + v.sinon.length, 0);
    expect(vagues("/").flat().length - tel.length).toBe(ecart);
  });

  test("un écran inconnu n'écarte rien", () => {
    expect(ecartees(() => null).size).toBe(0);
  });
});

describe("préchargement : la page visée", () => {
  const ImageDOrigine = globalThis.Image;
  afterEach(() => { globalThis.Image = ImageDOrigine; });

  test("chaque page listée renvoie à des dossiers connus et à une vraie page du site", () => {
    const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
    for (const [page, dossiers] of Object.entries(PAGES)) {
      expect(app, page).toContain(`vers: "${page}"`);
      for (const d of dossiers) expect(DOSSIERS[d], d).toBeDefined();
    }
  });

  test("les images d'une page suivent l'écran", () => {
    expect(imagesDePage("/", "/comptoir", bureau)).toHaveLength(DOSSIERS.comptoir.length);
    expect(imagesDePage("/", "/missions", telephone)).toContain("/missions/decor-tel-mur.webp");
    expect(imagesDePage("/", "/missions", telephone)).not.toContain("/missions/decor-mur.webp");
    expect(imagesDePage("/", "/mines", bureau)).not.toContain("/kazim/faveur-fond-mobile.webp");
    expect(imagesDePage("/", "/boutique", bureau)).toEqual([]);
  });

  test("une seule page est tenue décodée à la fois", () => {
    const creees = [];
    globalThis.Image = class { constructor() { creees.push(this); } decode() { return Promise.resolve(); } };
    preparerPage("/", "/mines");
    expect(_prete()).toEqual({ page: "/mines", n: DOSSIERS.kazim.length });
    // La même page, approchée deux fois : rien de plus.
    preparerPage("/", "/mines");
    expect(creees).toHaveLength(DOSSIERS.kazim.length);
    // Une autre page : la précédente est relâchée.
    preparerPage("/", "/comptoir");
    expect(_prete()).toEqual({ page: "/comptoir", n: DOSSIERS.comptoir.length });
    // Une page sans images listées ne relâche rien.
    preparerPage("/", "/boutique");
    expect(_prete().page).toBe("/comptoir");
  });
});

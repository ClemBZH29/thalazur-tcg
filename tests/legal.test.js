/**
 * Identité de l'éditeur : une seule vérité, entre `config/legal.js` et les
 * conditions de vente, page statique qui en recopie les valeurs.
 */
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { LEGAL } from "../src/config/legal.js";

const PAGE = new URL("../public/conditions-de-vente.html", import.meta.url);

const chiffres = (texte) => texte.replace(/\D/g, "");

/** Clé de Luhn, celle des numéros SIREN et SIRET : une faute de frappe la casse. */
function cleValide(numero) {
  const somme = [...numero].reverse().reduce((total, c, i) => {
    const n = Number(c) * (i % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  return somme % 10 === 0;
}

/** Ce que les conditions de vente doivent dire comme le site. */
const IDENTITE = [
  LEGAL.editeur,
  LEGAL.entreprise.siret,
  LEGAL.entreprise.rcs,
  LEGAL.entreprise.adresse,
  LEGAL.entreprise.telephone,
  LEGAL.entreprise.tva,
  LEGAL.contact,
  ...(LEGAL.mediateur
    ? ["mention", "nom", "adresse", "telephone", "site", "courriel"].map((champ) => LEGAL.mediateur[champ])
    : []),
].filter(Boolean);

describe("identité de l'éditeur", () => {
  test("le nom porte la mention d'entrepreneur individuel", () => {
    expect(LEGAL.editeur).toMatch(/(^EI | EI$|entrepreneur individuel)/i);
  });

  test("le SIRET est bien formé et s'accorde avec le numéro RCS", () => {
    const siret = chiffres(LEGAL.entreprise.siret);
    expect(siret).toHaveLength(14);
    expect(cleValide(siret)).toBe(true);
    expect(cleValide(siret.slice(0, 9))).toBe(true);
    expect(chiffres(LEGAL.entreprise.rcs)).toBe(siret.slice(0, 9));
  });

  test("le contact est une adresse e-mail, la date est au format JJ/MM/AAAA", () => {
    expect(LEGAL.contact).toMatch(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/);
    expect(LEGAL.miseAJour).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });

  test("un médiateur nommé l'est en entier, et son adhésion court encore", () => {
    if (!LEGAL.mediateur) return;
    for (const champ of ["mention", "nom", "adresse", "telephone", "site", "courriel"]) {
      expect(LEGAL.mediateur[champ], champ).toBeTruthy();
    }
    const [jour, mois, annee] = LEGAL.mediateur.jusquAu.split("/").map(Number);
    const finDuJour = new Date(annee, mois - 1, jour, 23, 59, 59);
    expect(
      finDuJour.getTime(),
      `L'adhésion au médiateur a pris fin le ${LEGAL.mediateur.jusquAu} : la renouveler, puis mettre la date à jour dans config/legal.js`,
    ).toBeGreaterThan(Date.now());
  });
});

/**
 * L'encadré sur les garanties légales (annexe à l'article D. 211-3 du Code de
 * la consommation) : son début, et les trois renvois qu'il fait aux textes.
 */
const ENCADRE = [
  "Le consommateur dispose d'un délai de deux ans à compter de la fourniture du contenu numérique",
  "articles L. 224-25-1 à L. 224-25-31 du code de la consommation",
  "article L. 242-18-1 du code de la consommation",
  "articles 1641 à 1649 du code civil",
];

describe("conditions de vente", () => {
  const page = readFileSync(PAGE, "utf8");

  test("la page reprend l'identité et le médiateur de config/legal.js", () => {
    expect(LEGAL.mediateur, "médiateur dans config/legal.js").toBeTruthy();
    expect(IDENTITE.filter((valeur) => !page.includes(valeur))).toEqual([]);
  });

  test("la page porte l'encadré officiel sur les garanties", () => {
    const encadre = page.match(/<div class="encadre">([\s\S]*?)<\/div>/)?.[1] ?? "";
    expect(ENCADRE.filter((passage) => !encadre.includes(passage))).toEqual([]);
  });

  test("la page est complète : ni passage surligné, ni bandeau de projet, ni blanc, version datée", () => {
    expect(page, "passage surligné").not.toMatch(/<mark[\s>]/);
    expect(page, "bandeau de projet").not.toMatch(/class="projet"/);
    expect(page).not.toMatch(/à compléter|à valider|à décider/i);
    expect(page).toMatch(/Version du \d{2}\/\d{2}\/\d{4}\./);
  });

  test("la page reste statique : aucun script, aucune ressource d'un autre domaine", () => {
    // Elle n'a pas la CSP d'index.html : c'est ce test qui tient la règle.
    expect(page).not.toMatch(/<script/i);
    const ressources = [...page.matchAll(/<(?:link|img|iframe|source|video|audio)\b[^>]*\b(?:href|src)="([^"]+)"/gi)]
      .map((m) => m[1]);
    expect(ressources.filter((adresse) => /^(?:https?:)?\/\//.test(adresse))).toEqual([]);
    expect(page).not.toMatch(/@import|url\(/i);
  });
});

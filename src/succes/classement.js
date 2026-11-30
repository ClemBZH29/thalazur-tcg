/**
 * La ligne publique d'un joueur au classement, et son pseudo.
 *
 * C'est tout ce qui sort de la partie vers les autres joueurs : un pseudo
 * choisi à la main, le titre affiché, et des chiffres de progression. Rien ne
 * vient du compte Google (ni nom, ni photo, ni adresse), et rien ne part tant
 * que le joueur n'a pas coché « apparaître au classement ».
 */
import { resumeClassement } from "./regles.js";
import { cadrageValide } from "../lib/cadrage.js";
import { estBordure, estTypo } from "../config/bordures.js";
import { COSMETIQUES } from "../config/saisons.js";

/**
 * Les ornements gagnés en jeu : bordures et typographies des ensembles de
 * saison versés dans la partie (`saisons[id].ensembles`).
 */
export function ensemblesGagnes(etat) {
  const cles = new Set();
  for (const S of Object.values(etat?.saisons || {})) {
    for (const id of (Array.isArray(S?.ensembles) ? S.ensembles : [])) {
      const ens = COSMETIQUES[id];
      if (ens?.bordure) cles.add(ens.bordure);
      if (ens?.typo) cles.add(ens.typo);
    }
  }
  return [...cles];
}

/** Les clés d'ornements possédées : collections achetées et ensembles gagnés. */
export const ornementsPossedes = (etat, collections = []) => [...new Set([...collections, ...ensemblesGagnes(etat)])];

export const PSEUDO_MIN = 2;
export const PSEUDO_MAX = 24;

/** Espaces resserrés, caractères de contrôle retirés, longueur bornée. */
export function nettoyerPseudo(v) {
  return String(v ?? "")
    // Contrôle et formatage invisibles (Cc, Cf : espaces nulles, inversions
    // de sens), séparateurs de ligne et de paragraphe.
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, PSEUDO_MAX);
}

export const pseudoValide = (v) => nettoyerPseudo(v).length >= PSEUDO_MIN;

/**
 * La bordure et la typographie portées : celles choisies au profil, si le
 * joueur les possède (`possedes` : `ornementsPossedes`, les collections
 * lues dans `achats/{uid}` et les ensembles gagnés). Les règles Firestore
 * font la même vérification à l'écriture pour les collections.
 */
export function ornementsPortes(profil, possedes = []) {
  const p = profil || {};
  return {
    bordure: estBordure(p.bordure) && possedes.includes(p.bordure) ? p.bordure : null,
    typo: estTypo(p.typo) && possedes.includes(p.typo) ? p.typo : null,
  };
}

/**
 * Le document `classement/{uid}`, sans ses deux horodatages serveur. Les
 * champs `bordure` et `typo` ne sont écrits que s'ils sont portés : une ligne
 * sans ornement garde la forme qu'elle avait avant leur arrivée.
 */
export function ligneClassement(catalogue, etat, mine, titres, collections = []) {
  const profil = etat.profil || {};
  const titre = titres.find((t) => t.id === profil.titre)?.titre || "";
  const { bordure, typo } = ornementsPortes(profil, ornementsPossedes(etat, collections));
  return {
    pseudo: nettoyerPseudo(profil.pseudo), titre, ...resumeClassement(catalogue, etat, mine),
    ...(bordure ? { bordure } : {}), ...(typo ? { typo } : {}),
  };
}

/** Un entier entre 0 et `max`, ou 0 : jamais un objet, une chaîne ou NaN. */
const borne = (v, max) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);
const objet = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** Au plus 40 entrées, comme les règles Firestore. */
const entrees = (v) => (objet(v) ? Object.entries(v).slice(0, 40) : []);

const chaine = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const refCarte = (c) => (objet(c) && typeof c.ext === "string" && typeof c.id === "string" ? { ext: chaine(c.ext, 40), id: chaine(c.id, 80) } : null);

/** L'équipe d'un record (1.1.2) telle qu'un autre joueur l'a publiée, bornée. */
export function assainirEquipe(x) {
  if (!objet(x)) return null;
  const cartes = (Array.isArray(x.cartes) ? x.cartes : []).slice(0, 6).map((c) => {
    const r = refCarte(c);
    return r && { ...r, niveau: Math.max(1, borne(c.niveau, 100)), etoiles: borne(c.etoiles, 4), recrue: c.recrue === true };
  }).filter(Boolean);
  if (!cartes.length) return null;
  const s = refCarte(x.source);
  return {
    etage: borne(x.etage, 100000), gardiens: borne(x.gardiens, 100000), autels: borne(x.autels, 1000),
    jour: /^\d{4}-\d{2}-\d{2}$/.test(x.jour) ? x.jour : "",
    cartes,
    source: s && { ...s, niveau: Math.max(1, borne(x.source.niveau, 100)), etoile: x.source.etoile === true },
    reliques: (Array.isArray(x.reliques) ? x.reliques : []).slice(0, 9).map(refCarte).filter(Boolean),
  };
}

/**
 * Une ligne du classement telle qu'un autre joueur l'a écrite, ramenée à la
 * forme que la page attend.
 *
 * Les règles Firestore ne savent pas parcourir une table : elles bornent le
 * nombre d'extensions et de premières complétions, pas leurs valeurs. Une
 * ligne falsifiée (`pct` qui serait un objet) faisait tomber la page du
 * classement chez tous les joueurs (« Objects are not valid as a React
 * child »). Tout ce qui sort d'ici est un nombre borné ou une chaîne.
 */
export function assainirLigne(x) {
  const l = objet(x) ? x : {};
  const extensions = {};
  for (const [id, e] of entrees(l.extensions)) {
    if (!objet(e)) continue;
    extensions[id] = { pct: borne(e.pct, 100), irisees: borne(e.irisees, 100000) };
  }
  const premiers = {};
  for (const [id, t] of entrees(l.premiers)) {
    if (typeof t === "number" && Number.isFinite(t) && t > 0) premiers[id] = t;
  }
  const c = objet(l.carte) ? l.carte : null;
  const carte = c && typeof c.ext === "string" && typeof c.id === "string"
    ? { ext: c.ext.slice(0, 40), id: c.id.slice(0, 80), rainbow: c.rainbow === true, ...(cadrageValide(c) || {}) } : null;
  return {
    pseudo: nettoyerPseudo(typeof l.pseudo === "string" ? l.pseudo : ""),
    titre: typeof l.titre === "string" ? l.titre.slice(0, 80) : "",
    score: borne(l.score, 10000),
    boosters: borne(l.boosters, 1000000),
    strate: borne(l.strate, 100000),
    succes: borne(l.succes, 10000),
    // Absents d'une ligne publiée avant le 13/10/2026 : zéro, jusqu'à sa
    // prochaine publication.
    renommee: borne(l.renommee, 1000000),
    eclats: borne(l.eclats, 100000000),
    ventes: borne(l.ventes, 10000000),
    heures: borne(l.heures, 10000000),
    etage: borne(l.etage, 100000),
    carte,
    extensions,
    premiers,
    // La colonne de la saison (30/11/2026) : une saison nommée et un compte borné.
    ...(objet(l.saison) && typeof l.saison.id === "string"
      ? { saison: { id: l.saison.id.slice(0, 60), kobolds: borne(l.saison.kobolds, 1000000) } } : {}),
    // L'équipe d'un record (1.1.2) : présente seulement si elle tient debout.
    ...(assainirEquipe(l.equipe) ? { equipe: assainirEquipe(l.equipe) } : {}),
    // Bordure et typographie d'une collection : une clé connue, ou rien.
    ...(estBordure(l.bordure) ? { bordure: l.bordure } : {}),
    ...(estTypo(l.typo) ? { typo: l.typo } : {}),
  };
}

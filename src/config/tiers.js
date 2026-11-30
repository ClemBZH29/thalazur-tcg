/**
 * Les paliers de rareté. Le cadre étant
 * un asset unique, la rareté se lit à la teinte appliquée sur ses traits —
 * le PNG sert de masque, le portrait n'est jamais recoloré.
 *
 * `tele` = durée de la lueur annonciatrice avant le retournement (ms).
 * `flip` = durée du retournement (ms). Un légendaire tourne lentement :
 *          le tempo est lui-même une information.
 */
export const TIERS = [
  { id: "commun",     nom: "Commun",     encoches: 1, lueur: "#8fb8d8", teinte: null,      teinteA: 0,    tele: 150, flip: 430, motes: 0,  ombre: 0 },
  { id: "peucommun",  nom: "Peu commun", encoches: 2, lueur: "#4e8c7e", teinte: "#3f9c86", teinteA: 0.5,  tele: 230, flip: 470, motes: 8,  ombre: 0 },
  { id: "rare",       nom: "Rare",       encoches: 3, lueur: "#d19a3c", teinte: "#d19a3c", teinteA: 0.68, tele: 470, flip: 640, motes: 16, ombre: 0.24 },
  { id: "legendaire", nom: "Légendaire", encoches: 4, lueur: "#b33049", teinte: "#b33049", teinteA: 0.7,  tele: 820, flip: 840, motes: 28, ombre: 0.56 },

  // Hors roster, hors tables d'emplacement : tirées pour le booster entier.
  // Elles portent le cadre pleine illustration et n'affichent aucun texte.
  { id: "fullart",    nom: "Full art", encoches: 0, lueur: "#b33049", teinte: "#b33049", teinteA: 0.74, tele: 1700, flip: 1000, motes: 42, ombre: 0.72, pleine: true },
  { id: "pj",         nom: "Carte PJ", encoches: 0, lueur: "#e3ecf4", teinte: null,      teinteA: 0,    tele: 2300, flip: 1250, motes: 58, ombre: 0.84, pleine: true, noir: true },
];

export const TIER_ORDER = TIERS.map((t) => t.id);

/** Les paliers issus du roster, par opposition aux cartes hors roster. */
export const TIERS_ROSTER = TIERS.filter((t) => !t.pleine);
/**
 * Les cartes **hors collection** (1.1.0) : des adversaires que le Donjon
 * fabrique, les mimiques, et qu'on n'obtient jamais. Cadre gris, aucune
 * encoche. Le palier n'est pas dans `TIERS` : ni la bibliothèque, ni les
 * boosters, ni le Comptoir ne le voient ; seul l'affichage d'une carte le lit.
 */
export const HORS_COLLECTION = { id: "hors", nom: "Hors collection", encoches: 0, lueur: "#8d959c", teinte: "#8d959c", teinteA: 0.8 };
export const TIER_INFO = { ...Object.fromEntries(TIERS.map((t) => [t.id, t])), hors: HORS_COLLECTION };

/**
 * Structure d'emplacements. Chaque position a sa propre table : c'est ce qui
 * produit la montée. Les trois premières cartes sont un plancher de communes,
 * le quatrième hésite entre commune et peu commune, le cinquième est enrichi.
 *
 * Recalibrage du 14/10/2026 (docs/audit-tirage.md, scripts/audit-tirage.mjs).
 * Ce qui compte pour le joueur n'est pas le nombre de cartes d'un palier par
 * booster, mais la chance de tirer **une carte précise** : la table est divisée
 * entre toutes les cartes du palier. Avec 110 communes, 66 peu communes,
 * 33 rares et 11 légendaires, l'ancienne table rendait une légendaire précise
 * aussi fréquente qu'une rare précise (0,71 % contre 0,77 %), et une peu
 * commune aussi fréquente qu'une commune : on complétait les légendaires avant
 * les rares. La nouvelle table double à peu près la rareté à chaque palier :
 * 3,1 % · 1,9 % · 0,9 % · 0,45 % par carte précise et par booster, filet et
 * Appel compris. Une légendaire dans un booster sur vingt et un, environ 30 %
 * de chances d'une rare ou mieux.
 */
export const SLOTS = [
  { commun: 1 },
  { commun: 1 },
  { commun: 1 },
  { commun: 0.45, peucommun: 0.52, rare: 0.028, legendaire: 0.002 },
  { peucommun: 0.72, rare: 0.25, legendaire: 0.03 },
];

/**
 * Booster exceptionnel : les cinq emplacements passent en Rare ou mieux. Une
 * légendaire en moyenne par Appel (elle était à 1,5 : l'Appel apportait à lui
 * seul un sixième des légendaires du jeu).
 */
export const TABLE_APPEL = { rare: 0.8, legendaire: 0.2 };

/**
 * `rainbow` est une surcouche indépendante du palier, tirée par carte.
 * `fullart` et `pj` sont des tirages du booster entier, pas de l'emplacement.
 */
export const TAUX_DEFAUT = {
  rainbow: 0.03,
  appel: 0.006,
  fullart: 1 / 4096,
  pj: 1 / 8192,
};

/**
 * Filets de sécurité, sur le modèle de Hearthstone. Sans eux, quatre visiteurs
 * sur cinq découvriraient le site sans jamais croiser le palier qui justifie
 * tout le dispositif.
 *
 * Ils sont muets (14/10/2026) : l'écran annonçait « légendaire garantie », et
 * deux premières légendaires sur trois sortent du filet — le joueur apprenait
 * que sa carte était forcée au moment où elle devait le surprendre. Un quart
 * des légendaires viennent du filet ; c'est voulu, cela borne la malchance.
 */
export const GARANTIES = {
  premierLegendaire: 10, // une légendaire garantie dans les dix premiers boosters
  intervalle: 40,        // puis une légendaire forcée après trente-neuf boosters sans
};

/** Revente automatique des doublons, en pièces d'or. */
export const REVENTE = { commun: 2, peucommun: 5, rare: 15, legendaire: 50, fullart: 250, pj: 600 };

/**
 * Économie. Le point fixe : un booster contient en moyenne 3,43 communes,
 * 1,22 peu commune, 0,30 rare et 0,05 légendaire (filet et Appel compris),
 * soit 20 PO de revente quand la collection est avancée — un coût net de
 * 100 PO, donc 3,6 boosters par jour. Au démarrage rien n'est doublon, le
 * rythme réel part de 3,0 et monte vers 3,6 à mesure que le roster se remplit.
 */
export const ECONOMIE = {
  depart: 600,
  prix: 120,
  parHeure: 15,
  plafond: 720, // 48 h d'accumulation : on peut sauter un jour sans rien perdre
};

/*
 * Les Mines de Kazim n'ont plus de conversion ici (07/10/2026) : elles
 * vendaient leur étoile aux kobolds, et l'application convertissait ×15 avec
 * un plafond de 480 PO par jour. Les commandes de Tafix paient désormais en
 * PO du site, à prix fixe — voir `COMMANDES` dans src/mines/donnees.js.
 */

/**
 * Le Donjon, vu de l'application.
 *
 * Deux modes (`modes`) :
 *
 * - **le donjon du jour**, une descente par jour, la même carte pour tous, une
 *   composition et une source imposées (06/10/2026). Imposée, l'équipe est
 *   moins forte que celle qu'on aurait choisie (butin −20 % pour une
 *   collection moyenne, presque −50 % pour un débutant) : le butin y compte
 *   ×2,5 au lieu de ×2 ;
 * - **le donjon infini** (06/10/2026) : une entrée de 100 PO, ni fuite ni
 *   remontée, l'équipe va jusqu'à la chute et rapporte tout le sac, sans
 *   plafond. La chute immobilise l'équipe un jour : c'est elle qui borne le
 *   nombre de descentes.
 *
 * **Une seule unité, la PO (1.1.0).** Le sac comptait des pièces, converties
 * à la fin : linéairement au donjon du jour, par une courbe concave à
 * l'infini (1,1 × sac^0,7). Le joueur voyait des « +N PO » qui étaient des
 * pièces, et leur somme ne tombait pas sur le total versé. Désormais chaque
 * gain est compté en PO au moment où il tombe (`taux`, PO par pièce de
 * barème), et le sac est ce que l'on touchera. À l'infini, le frein est mis à
 * la source : les gains d'un étage suivent la racine de l'étage (`racine`) au
 * lieu de l'étage, le total d'une descente croît comme étage^1,5, à peu près
 * comme le faisait la courbe (étage^1,4). `taux` est calé pour que chaque
 * profil retombe sur ce que la courbe lui versait (docs/conception/donjon.md).
 *
 * Mesures : `node scripts/audit-donjon.mjs` et docs/conception/donjon.md.
 */
export const DONJON = {
  modes: {
    jour: { tentatives: 1, gain: 2.5, xp: 1, taux: 0.6 },
    infini: {
      // `entree` : le prix d'un ticket, en PO. Depuis la 1.1.2, l'entrée ne se
      // paie plus au Donjon : on y entre avec un ticket, acheté à la boutique
      // (src/jeu/donjon.js, `acheterTickets`).
      tentatives: Infinity, gain: 1, xp: 0.5, entree: 100, taux: 0.24, racine: true,
      // Les descentes commencées avant la 1.1.0 (sac en pièces) finissent sur
      // l'ancienne courbe : voir `poDuSac`.
      conversion: { coef: 1.1, expo: 0.7 },
    },
  },
  // Les débuts adoucis : adversaires affaiblis et butin réduit, qui remontent
  // en ligne droite jusqu'au jeu normal à la `jusqua`-ième descente jouée.
  // Indexé sur les boosters, l'apprentissage disparaissait avant la première
  // descente : un bêta-testeur en avait ouvert quarante dans sa première
  // heure (retour du 06/10/2026). Mesuré par scripts/audit-donjon.mjs.
  apprentissage: { jusqua: 5, difficulte: 0.75, gain: 0.4 },
};

/**
 * Les PO d'un sac. `partie.taux` dit que le sac est déjà en PO (descente
 * commencée en 1.1.0 ou après) ; sans lui, c'est un sac de pièces d'avant,
 * converti comme il l'aurait été.
 */
export function poDuSac(sac, { mode = "jour", taux } = {}) {
  if (!(sac > 0)) return 0;
  if (taux != null) return Math.round(sac);
  const k = DONJON.modes[mode]?.conversion;
  return Math.round(k ? k.coef * Math.pow(sac, k.expo) : sac * DONJON.modes.jour.taux);
}

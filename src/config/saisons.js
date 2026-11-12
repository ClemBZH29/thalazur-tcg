/**
 * Les saisons : des événements éphémères, un onglet « Saison » qui n'existe
 * que pendant leurs dates.
 *
 * Une saison, c'est un calendrier de portes et de défis :
 *
 * - **une porte par jour**, la récompense de présence : elle s'ouvre d'un
 *   geste, sans condition ;
 * - **un défi par jour**, la récompense d'assiduité : il suit un compteur de
 *   la partie, comme les missions de Bodégué (`src/missions/regles.js`), et
 *   se perd à minuit s'il n'est pas rempli ;
 * - **des paliers de défis**, pour qui va au bout.
 *
 * Une porte manquée se rattrape (une par jour en plus de celle du jour, et
 * toutes à partir de la `nuit`) ; un défi manqué, non. La porte récompense
 * d'être venu, le défi d'être venu ce jour-là.
 *
 * Ajouter une saison, c'est ajouter une entrée à `SAISONS` : le code ne
 * connaît que la forme. Le raisonnement et le barème sont dans
 * docs/conception/saison.md ; `node scripts/audit-saison.mjs` les mesure.
 *
 * Récompenses possibles (portes et paliers) :
 *   { po: n }                       des PO
 *   { sachets: n }                  n boosters au choix
 *   { carte: num }                  une carte promo de l'extension `promo`
 *   { cosmetique: id }              un ensemble cosmétique de `COSMETIQUES`
 * Une récompense peut en combiner plusieurs.
 */

/**
 * Les ensembles cosmétiques : dos de carte, bordure de la ligne au
 * classement, typographie du nom et du titre. Seul le dos existe déjà dans
 * le code (`src/config/dos.js`) ; la bordure et la typographie seront
 * versées le jour où le classement saura les montrer.
 */
export const COSMETIQUES = {
  "solstice-noir": { dos: "solstice-noir", bordure: "solstice-noir", typo: "solstice-noir" },
};

/** Les défis : un type de mission de Bodégué (`src/config/missions.js`) et sa cible. */
const d = (type, n) => ({ type, n });

export const SAISONS = [
  {
    id: "solstice-noir-2026",
    nom: "Le Solstice Noir",
    hote: "Mendares",
    // L'extension où vont les cartes promo (code SAI), par numéro.
    promo: "saison",
    // Jours locaux, comme les missions : minuit à l'heure du joueur.
    debut: "2026-12-01",
    // Dernier défi et dernière porte : la nuit du Solstice.
    fin: "2026-12-25",
    // Les portes restent ouvrables jusqu'à ce jour inclus ; l'onglet s'efface après.
    grace: "2026-12-31",
    // À partir de ce jour, toutes les portes manquées s'ouvrent.
    nuit: "2026-12-24",
    // Portes manquées rouvertes chaque jour, en plus de celle du jour.
    rattrapage: 1,
    // Ce que rapporte un défi rempli.
    defi: { po: 50 },
    // Défi de remplacement quand celui du jour n'est pas faisable (mode pas
    // encore ouvert, collection trop complète…).
    secours: d("boosters", 1),
    // Une porte par jour, de la première (01/12) à la dernière (25/12).
    portes: [
      { po: 40 }, { po: 40 }, { po: 40 },
      { sachets: 1 },                       // 04/12, vendredi
      { po: 40 },
      { carte: 1 },                         // 06/12, dimanche
      { po: 40 }, { po: 40 }, { po: 40 }, { po: 40 },
      { sachets: 1 },                       // 11/12, vendredi
      { po: 40 },
      { carte: 2 },                         // 13/12, dimanche
      { po: 40 }, { po: 40 }, { po: 40 }, { po: 40 },
      { sachets: 1 },                       // 18/12, vendredi
      { po: 40 },
      { carte: 3 },                         // 20/12, dimanche
      { po: 40 }, { po: 40 }, { po: 40 },
      { sachets: 2 },                       // 24/12, la veillée
      { cosmetique: "solstice-noir" },      // 25/12, la nuit du Solstice
    ],
    // Un défi par jour. Les cibles reprennent celles des missions du jour.
    defis: [
      d("boosters", 2), d("descentes", 1), d("commandes", 3), d("ventes", 5), d("expeditions", 1),
      d("nouvelles", 2), d("gardiens", 2), d("dissous", 10), d("boosters", 3), d("commandes", 4),
      d("descentes", 1), d("ventes", 8), d("expeditions", 2), d("gardiens", 2), d("boosters", 2),
      d("dissous", 15), d("commandes", 3), d("descentes", 2), d("ventes", 5), d("nouvelles", 2),
      d("gardiens", 3), d("expeditions", 1), d("commandes", 5), d("boosters", 3), d("descentes", 1),
    ],
    // Paliers de défis réussis, versés au défi qui les atteint.
    paliers: [
      { n: 10, recompense: { sachets: 1 } },
      { n: 20, recompense: { carte: 4 } },
    ],
  },
];

export const SAISON_PAR_ID = Object.fromEntries(SAISONS.map((s) => [s.id, s]));

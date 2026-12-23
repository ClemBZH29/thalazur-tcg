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
 * Une porte manquée se rattrape, une par jour en plus de celle du jour,
 * jusqu'à la fin de la grâce ; un défi manqué, non. La porte récompense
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
 *   { tickets: n }                  des tickets du donjon infini
 *   { rainbow: num }                la version rainbow d'une carte promo
 *   { titre: "…" }                  un titre de profil (classement)
 * Une récompense peut en combiner plusieurs.
 */

/**
 * Les ensembles cosmétiques : dos de carte (`src/config/dos.js`), bordure de
 * la ligne au classement et typographie du nom et du titre
 * (`src/config/bordures.js`). Le dos est versé dans `dos.gagnes` ; la
 * bordure et la typographie se lisent dans `saisons[id].ensembles`
 * (`ensemblesGagnes`, src/succes/classement.js).
 */
export const COSMETIQUES = {
  "solstice-noir": { nom: "Solstice Noir", dos: "solstice-noir", bordure: "solstice-noir", typo: "solstice-noir" },
};

/** Les défis : un type de mission de Bodégué (`src/config/missions.js`) et sa cible. */
const d = (type, n) => ({ type, n });

export const SAISONS = [
  {
    id: "solstice-noir-2026",
    nom: "Le Solstice Noir",
    hote: "Mendares",
    // La scène de la page (01/12/2026) : le portrait détouré de l'hôte, le
    // ciel derrière l'en-tête (recadré de l'affiche de la 1.1.2, provisoire)
    // et l'éclipse dessinée en CSS.
    portrait: "saison/mendares.webp",
    // Les artéfacts promo (numéros) qui tombent au Donjon pendant la saison,
    // du premier jour à la fin de la grâce, pour tout le monde et seulement
    // alors : la Caisse de vin du Tratoë (src/saison/regles.js, reliquesPromo).
    reliques: [3],
    // `houx` : les coins du calendrier, sapin, baies et givre (dessinés en SVG).
    scene: { ciel: "saison/ciel-solstice.webp", eclipse: true, houx: true },
    // Le thème musical de la saison (src/son/musique-solstice.js) : joué dans
    // l'onglet, et au Donjon si le joueur le garde (profil, `reglages.musiqueSaison`).
    musique: "solstice",
    // L'extension où vont les cartes promo (code SAI), par numéro.
    promo: "saison",
    // Jours locaux, comme les missions : minuit à l'heure du joueur.
    debut: "2026-12-01",
    // Dernière porte : la nuit du Solstice.
    fin: "2026-12-25",
    // Dernier défi et fin de la chasse aux Kobolds (23/12/2026, Clément :
    // prolongés jusqu'au bout de la grâce, au lieu de s'arrêter le 25/12).
    // Absent, c'est `fin`.
    finDefis: "2026-12-31",
    // Les portes restent ouvrables jusqu'à ce jour inclus ; l'onglet s'efface après.
    grace: "2026-12-31",
    // Portes manquées rouvertes chaque jour, en plus de celle du jour, grâce comprise.
    rattrapage: 1,
    // Ce que rapporte un défi rempli.
    defi: { po: 50 },
    // Défi de remplacement quand celui du jour n'est pas faisable (mode pas
    // encore ouvert, collection trop complète…).
    secours: d("boosters", 1),
    // Une porte par jour, de la première (01/12) à la dernière (25/12).
    // Les PO varient d'une porte à l'autre (19/11/2026, Clément : 40 partout
    // faisait un calendrier monotone), pour le même total : 680 PO sur les
    // 17 portes ordinaires, qui montent un peu vers Noël.
    portes: [
      { po: 25 }, { po: 30 }, { po: 35 },   // 01 à 03/12
      { sachets: 1 },                       // 04/12, vendredi
      { po: 45 },
      { carte: 1 },                         // 06/12, dimanche
      { po: 20 }, { po: 30 }, { po: 40 }, { po: 60 },
      { sachets: 1 },                       // 11/12, vendredi
      { po: 35 },
      { carte: 2 },                         // 13/12, dimanche
      { po: 25 }, { po: 40 }, { po: 50 }, { po: 30 },
      { sachets: 1 },                       // 18/12, vendredi
      { po: 45 },
      { carte: 3 },                         // 20/12, dimanche
      { po: 35 }, { po: 55 }, { po: 80 },   // 21 à 23/12
      { sachets: 2 },                       // 24/12, la veillée
      { cosmetique: "solstice-noir" },      // 25/12, la nuit du Solstice
    ],
    // Un défi par jour, du premier jour à `finDefis`. Les cibles reprennent
    // celles des missions du jour. Le 23/12 : 4 commandes au lieu de 5
    // (23/12/2026, Clément) ; un défi déjà confié se juge sur la cible du
    // barème (`cibleDefi`), sans rien perdre de ce qui est déjà livré.
    defis: [
      d("boosters", 2), d("descentes", 1), d("commandes", 3), d("ventes", 5), d("expeditions", 1),
      d("nouvelles", 2), d("gardiens", 2), d("dissous", 10), d("boosters", 3), d("commandes", 4),
      d("descentes", 1), d("ventes", 8), d("expeditions", 2), d("gardiens", 2), d("boosters", 2),
      d("dissous", 15), d("commandes", 3), d("descentes", 2), d("ventes", 5), d("nouvelles", 2),
      d("gardiens", 3), d("expeditions", 1), d("commandes", 4), d("boosters", 3), d("descentes", 1),
      // 26 à 31/12, la prolongation.
      d("ventes", 5), d("expeditions", 1), d("commandes", 3), d("gardiens", 2), d("boosters", 2),
      d("descentes", 1),
    ],
    // La disposition du calendrier, comme un calendrier de l'Avent : les
    // numéros dans le désordre, chaque case à la taille de ce qu'elle cache.
    // Une ligne par rangée, une porte par colonne ; une porte qui couvre
    // plusieurs cases forme un rectangle. `large` : 8 colonnes, bureau ;
    // `etroit` : 4 colonnes, téléphone.
    disposition: {
      large: [
        " 3  6  6 25 25 25 11 15",
        " 9  6  6 25 25 25 11  1",
        " 4 21 14 25 25 25 13 13",
        " 4  2 24 24 17  8 13 13",
        "19 22 24 24 18 20 20  7",
        "10 16 12  5 18 20 20 23",
      ],
      // Au téléphone, la grande porte du 25 ferme le calendrier, comme un
      // final, et les premières portes (1, 3, 9) ouvrent le haut de l'écran
      // (relectures du 01/12/2026).
      etroit: [
        " 1  3  9  2",
        " 6  6  4  5",
        " 6  6  4  7",
        " 8 11 13 13",
        "10 11 13 13",
        "12 14 15 16",
        "20 20 17 18",
        "20 20 19 18",
        "24 24 21 22",
        "24 24 23 22",
        "25 25 25 25",
        "25 25 25 25",
      ],
    },
    // Paliers de défis réussis, versés au défi qui les atteint.
    paliers: [
      { n: 10, recompense: { sachets: 1 } },
      { n: 20, recompense: { carte: 4 } },
    ],
    // La chasse communautaire (docs/conception/saison.md) : pendant les
    // défis (jusqu'à `finDefis`), un Kobold du Solstice peut s'ajouter aux adversaires d'un combat
    // du Donjon (hors mimique). Ceux qu'on abat remplissent une jauge commune
    // à tous les joueurs ; ses paliers se réclament jusqu'à la fin de la
    // grâce, par qui a dépensé `ticketsRequis` tickets de l'infini pendant
    // l'événement.
    communaute: {
      nom: "La chasse aux Kobolds",
      // L'en-tête de la colonne du classement pendant la saison (hors saison : « Saison »).
      colonne: "Kobolds du Solstice",
      // Le Kobold du Solstice : la carte promo n° 1.
      carte: 1,
      // Sa chance de se joindre à un combat (au plus un par combat).
      chance: 0.2,
      ticketsRequis: 5,
      paliers: [
        { n: 500, recompense: { tickets: 2 } },
        { n: 1500, recompense: { sachets: 2 } },
        { n: 3000, recompense: { rainbow: 1 } },
        { n: 5000, recompense: { titre: "Fléau des Kobolds" } },
        { n: 7500, recompense: { sachets: 3, tickets: 5 }, coffre: true },
      ],
    },
  },
];

/**
 * Les lieux dont la source de pouvoir appelle un thème au Donjon, toute
 * l'année : « extension:nom en slug » (le numéro n'est pas encore fixé).
 */
export const MUSIQUE_SOURCES = {
  "saison:coin-du-feu": "solstice",
};

export const SAISON_PAR_ID = Object.fromEntries(SAISONS.map((s) => [s.id, s]));

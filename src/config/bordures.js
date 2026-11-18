/**
 * Les bordures et typographies du classement.
 *
 * Chaque collection de la boutique (src/config/boutique.js) en apporte une de
 * chaque, sous sa propre clé ; elles se portent séparément. Le dessin est dans
 * src/styles/bordures.css (classes `bord-<clé>` et `typo-<clé>`), les images
 * dans `public/bordures/` : l'ornement répété aux quatre coins, et pour
 * certaines un fond glissé sous les chiffres.
 */
export const BORDURES = {
  salamangre: { nom: "Bordure Salamangre", coin: "bordures/salamangre-coin.png" },
  "voute-celeste": { nom: "Bordure de la Voûte Céleste", coin: "bordures/voute-celeste-coin.png" },
  "chaines-infernales": {
    nom: "Bordure des Chaînes Infernales",
    coin: "bordures/chaines-infernales-coin.png",
    fond: "bordures/chaines-infernales-fumee.webp",
  },
};

/** Les typographies : le pseudo et le titre dans les lettres de la collection. */
export const TYPOS = {
  salamangre: { nom: "Lettres Salamangre", polices: "Cormorant SC, Cormorant Garamond" },
  "voute-celeste": { nom: "Lettres de la Voûte Céleste", polices: "Cinzel Decorative, Cormorant Garamond" },
  "chaines-infernales": { nom: "Lettres des Chaînes Infernales", polices: "Pirata One, Metamorphous" },
};

export const estBordure = (cle) => typeof cle === "string" && Object.hasOwn(BORDURES, cle);
export const estTypo = (cle) => typeof cle === "string" && Object.hasOwn(TYPOS, cle);

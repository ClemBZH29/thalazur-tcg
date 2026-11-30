/**
 * Extension « Saison » : les cartes promo des événements (le Solstice Noir
 * pour commencer). Elle ne se vend pas en booster : ses cartes se gagnent
 * dans l'onglet Saison (src/config/saisons.js). Statut « promo » : visible
 * dans la bibliothèque (onglet à part), absente de la boutique, hors des
 * succès de collection ; au Donjon, seules les cartes possédées servent
 * (jamais en adversaire ni en relique, voir `cartesDonjon`).
 *
 * Roster : `npm run roster -- "TCG - PROMO SAISON - Solstice 2026.xlsx" saison`
 * (feuille « Cartes promo », voir scripts/xlsx-to-json.mjs).
 */
export default {
  id: "saison",
  // Ne jamais le changer après publication : il est au pied des cartes (SAI-001).
  code: "SAI",
  titre: "Saison",
  statut: "promo",
  ratio: 0.55,
  accent: "#9d7cf0",
  cire: "#8e1b2c",
  sceau: "S",
  resume: "Les cartes promo des saisons de Thalazur, à gagner pendant les événements.",
  ordre: 900,
};

import { boutiqueOuverte, lireAchats } from "../config/boutique.js";
import { CLE_COMPTE } from "../lib/nuage/firebase.js";

/**
 * Les achats de la boutique, côté appareil.
 *
 * La vérité est dans `achats/{uid}`, que seul le serveur écrit et que
 * `EcouteAchats.jsx` écoute. Cet appareil n'en garde qu'un souvenir, pour une seule
 * raison : sans lui, le dos d'une collection achetée redeviendrait le dos
 * commun à chaque ouverture du site, le temps que le compte se rétablisse et
 * que le document arrive. Le souvenir ne vaut que pour le compte suivi par
 * l'appareil, et la première lecture du document le remplace.
 *
 * Ce souvenir ne donne rien à qui le modifierait : un dos ne se voit que sur
 * son propre écran, et ce qui se montre aux autres (la bordure du classement)
 * sera vérifié par les règles Firestore contre `achats/{uid}`.
 */
const CLE = "brume-thalazur:achats";

/**
 * La recette de la boutique (`npm run recette:boutique`) : le site construit
 * pour un canal de prévisualisation, avec le vrai compte Google et la vraie
 * base, mais le rayon visible et les paiements de l'environnement de test de
 * Stripe. Rien n'y est doté d'office, contrairement à l'aperçu des testeurs.
 */
export const RECETTE_BOUTIQUE = import.meta.env?.MODE === "recette-boutique";

/**
 * Le rayon « Collections » se montre-t-il ? Quand la vente est ouverte, et en
 * développement ou en recette, où il sert à l'essai avec les liens de test.
 */
export const RAYON_COLLECTIONS = boutiqueOuverte() || import.meta.env.DEV || RECETTE_BOUTIQUE;

/** En développement et en recette, l'achat passe par l'environnement de test de Stripe. */
export const PAIEMENT_DE_TEST = import.meta.env.DEV || RECETTE_BOUTIQUE;

/**
 * En développement seulement, la page de paiement s'ouvre dans un autre
 * onglet : Stripe ne sait pas revenir sur le poste de développement. Partout
 * ailleurs, l'acheteur part et revient dans le même onglet, sur la boutique.
 */
export const PAIEMENT_A_COTE = import.meta.env.DEV;

const lire = (cle) => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } };

/** Les achats retenus pour le compte que suit cet appareil, ou aucun. */
export function achatsRetenus() {
  const souvenir = lire(CLE);
  const suivi = lire(CLE_COMPTE)?.uid;
  if (!souvenir || !suivi || souvenir.uid !== suivi) return {};
  return lireAchats({ collections: souvenir.collections }, { test: PAIEMENT_DE_TEST });
}

export function retenirAchats(uid, achats) {
  try { localStorage.setItem(CLE, JSON.stringify({ uid, collections: achats })); }
  catch { /* quota : le dos attendra la lecture du compte */ }
}

export function oublierAchats() {
  try { localStorage.removeItem(CLE); } catch { /* rien à oublier */ }
}

export const memesAchats = (a, b) => JSON.stringify(a) === JSON.stringify(b);

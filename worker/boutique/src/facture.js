/**
 * La facture interne d'une vente (27/11/2026) : une pièce numérotée par
 * vente, gardée dans `factures/{numéro}` pour la comptabilité. Elle n'est pas
 * envoyée à l'acheteur : le reçu de Stripe et la confirmation de commande lui
 * suffisent (décision de l'éditeur).
 *
 * Numérotation continue par année civile : F2026-00001, F2026-00002… Le
 * compteur (`compteurs/factures-AAAA`) est incrémenté par Firestore en une
 * écriture atomique. Les paiements de test ont leur propre série (TEST-…),
 * pour ne jamais trouer la série réelle.
 */
import { COLLECTIONS } from "../../../src/config/boutique.js";
import { LEGAL } from "../../../src/config/legal.js";

/** L'année civile d'une date, à Paris. */
export const anneeParis = (d) => Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(d));

export function numeroFacture(annee, rang, reel) {
  return `${reel ? "" : "TEST-"}F${annee}-${String(rang).padStart(5, "0")}`;
}

/** Le contenu de la facture, mentions comprises, figé au jour de la vente. */
export function facture(numero, commande) {
  const nomCollection = COLLECTIONS[commande.collection]?.nom || commande.collection;
  return {
    numero,
    date: commande.date,
    vendeur: {
      nom: LEGAL.editeur, adresse: LEGAL.entreprise.adresse || "", siret: LEGAL.entreprise.siret, rcs: LEGAL.entreprise.rcs,
    },
    client: { nom: commande.nom || "Client particulier", compte: commande.uid || "" },
    lignes: { designation: `Collection ${nomCollection} (contenu numérique : dos de carte, bordure et typographie de classement)`, quantite: 1, prixUnitaire: commande.montant },
    total: commande.montant,
    devise: "EUR",
    tva: LEGAL.entreprise.tva,
    paiement: { mode: "Carte bancaire (Stripe)", date: commande.date, reference: commande.session },
    commande: commande.numero,
    reel: commande.reel,
  };
}

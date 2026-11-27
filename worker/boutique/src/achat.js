/**
 * Que faire d'un événement de Stripe : la décision, sans réseau ni horloge.
 *
 * Trois suites possibles :
 *  - « livrer »   : paiement confirmé, joueur et collection connus ;
 *  - « signaler » : paiement confirmé mais impossible à livrer (lien ouvert
 *    sans passer par le site, collection inconnue). Il est noté à part, pour
 *    être livré ou remboursé à la main ;
 *  - « ignorer »  : rien à faire (autre événement, paiement pas encore
 *    confirmé, paiement de test d'un compte qui n'est pas testeur).
 */
import { estCollection } from "../../../src/config/boutique.js";

/**
 * Un paiement immédiat arrive par le premier événement. Un moyen de paiement
 * à confirmation différée arrive d'abord « non payé », puis par le second.
 */
const EVENEMENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];

/** Un UID Firebase : assez strict pour servir de nom de document. */
const UID = /^[A-Za-z0-9]{6,128}$/;

const court = (valeur, taille) => (typeof valeur === "string" ? valeur.slice(0, taille) : null);

export function lireAchat(evenement, testeurs = []) {
  if (!EVENEMENTS.includes(evenement?.type)) return { suite: "ignorer", raison: "événement sans objet ici" };
  const session = evenement.data?.object ?? {};
  if (session.payment_status !== "paid") return { suite: "ignorer", raison: "paiement pas encore confirmé" };

  const reel = evenement.livemode === true;
  const uid = session.client_reference_id;
  const collection = session.metadata?.collection;
  const fiche = {
    session: String(session.id || evenement.id || "inconnue").replace(/[^A-Za-z0-9_]/g, "").slice(0, 200) || "inconnue",
    lien: court(session.payment_link, 200),
    date: new Date((session.created ?? evenement.created ?? 0) * 1000),
    montant: Number.isInteger(session.amount_total) ? session.amount_total : null,
    devise: court(session.currency, 8),
    reel,
    // L'acheteur a coché la case des conditions de vente sur la page de paiement.
    cgv: session.consent?.terms_of_service === "accepted",
  };

  // Le numéro de commande montré à l'acheteur, tiré de la référence de
  // Stripe : il sert à retrouver la commande (confirmation, rétractation).
  const numero = numeroDeCommande(fiche.session);
  // L'adresse donnée à Stripe, pour la confirmation de commande. Elle ne va
  // pas dans `achats/{uid}`, que le joueur lit, mais dans `commandes/`.
  const details = session.customer_details ?? {};
  const acheteur = {
    courriel: typeof details.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email) ? details.email.slice(0, 254) : null,
    nom: court(details.name, 120),
  };

  const joueur = typeof uid === "string" && UID.test(uid);
  if (!reel && !(joueur && testeurs.includes(uid))) {
    return { suite: "ignorer", raison: "paiement de test hors des comptes testeurs" };
  }
  if (!estCollection(collection)) {
    return { suite: "signaler", raison: "collection inconnue", fiche: { ...fiche, uid: court(uid, 128), collection: court(collection, 60) } };
  }
  if (!joueur) {
    return { suite: "signaler", raison: "paiement sans compte de joueur", fiche: { ...fiche, uid: court(uid, 128), collection } };
  }
  return { suite: "livrer", uid, collection, fiche, numero, acheteur };
}

/** « TH- » et les dix derniers caractères de la référence de Stripe, en majuscules. */
export function numeroDeCommande(session) {
  const fin = String(session || "").replace(/[^A-Za-z0-9]/g, "").slice(-10).toUpperCase();
  return fin ? `TH-${fin}` : null;
}

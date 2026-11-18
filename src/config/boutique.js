/**
 * La boutique des collections (achats en euros).
 *
 * Une collection réunit un dos de carte, une bordure de classement et une
 * typographie. Elle se paie par un lien de paiement Stripe ; c'est le serveur
 * `worker/boutique` qui la livre, dans le document `achats/{uid}`. Ce fichier
 * est lu par le site, par ce serveur et par `scripts/boutique-liens.mjs` : la
 * clé d'une collection est aussi la métadonnée `collection` de son lien de
 * paiement.
 *
 * `prix` est en centimes d'euro. `lien` est le lien de paiement réel,
 * `lienTest` celui de l'environnement de test de Stripe, qui ne sert qu'en
 * développement. Voir docs/conception/boutique-collections.md.
 */

/**
 * L'interrupteur de la vente. Tant qu'il est faux, le rayon reste caché, même
 * une fois les liens renseignés : la boutique s'ouvre par une décision, pas
 * parce qu'une adresse a été collée ici.
 */
export const EN_VENTE = false;

export const COLLECTIONS = {
  salamangre: {
    nom: "Famille Salamangre",
    prix: 299,
    lien: null,
    lienTest: "https://buy.stripe.com/test_fZu8wPbhQ5wH59h8qh0Jq01",
  },
  "voute-celeste": {
    nom: "Voûte Céleste",
    prix: 299,
    lien: null,
    lienTest: "https://buy.stripe.com/test_aFa5kDdpY0cn8lt9ul0Jq00",
  },
  "chaines-infernales": {
    nom: "Chaînes Infernales",
    prix: 299,
    lien: null,
    lienTest: "https://buy.stripe.com/test_aFa00jadMf7hatB7md0Jq02",
  },
};

/** Les conditions de vente, telles que la page de paiement les cite. */
export const CONDITIONS = "https://thalazur.io/conditions-de-vente.html";

/** Où Stripe renvoie l'acheteur après le paiement : un réglage de chaque lien. */
export const RETOUR = "https://thalazur.io/?achat={CHECKOUT_SESSION_ID}";

/**
 * La demande de livraison immédiate et la perte du droit de rétractation
 * (article L. 221-28, 13° du Code de la consommation). Elles sont recueillies
 * deux fois : par une case sur le site, avant le départ vers Stripe, puis par
 * la case de la page de paiement, dont l'acceptation est notée dans la fiche
 * de l'achat (`cgv`). Le texte de Stripe s'écrit en Markdown.
 */
const DEMANDE =
  "Je demande à recevoir la collection tout de suite, sans attendre la fin du délai de 14 jours, " +
  "et je reconnais perdre mon droit de rétractation dès sa livraison.";

export const CONSENTEMENT = {
  site: DEMANDE,
  stripe: `J'accepte les [conditions de vente](${CONDITIONS}). ${DEMANDE}`,
};

/** Vrai si la clé désigne une collection (et pas une propriété héritée). */
export const estCollection = (cle) => typeof cle === "string" && Object.hasOwn(COLLECTIONS, cle);

export const boutiqueOuverte = () => EN_VENTE && Object.values(COLLECTIONS).some((c) => c.lien);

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
 * développement. `dos` nomme le dos de carte de la collection
 * (src/config/dos.js). Voir docs/conception/boutique-collections.md.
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
    resume: "La maison de la cour enrichie par le commerce des fleurs : bouquet émaillé, or et vert profond.",
    dos: "salamangre",
    prix: 299,
    lien: null,
    lienTest: "https://buy.stripe.com/test_fZu8wPbhQ5wH59h8qh0Jq01",
  },
  "voute-celeste": {
    nom: "Voûte Céleste",
    resume: "La lune bleue de Thalazur au cœur d'un atlas céleste : bleu glace sur noir.",
    dos: "voute-celeste",
    prix: 299,
    lien: null,
    lienTest: "https://buy.stripe.com/test_aFa5kDdpY0cn8lt9ul0Jq00",
  },
  "chaines-infernales": {
    nom: "Chaînes Infernales",
    resume: "Un portail de feu et de fumée, retenu par ses chaînes : fer sombre et braise.",
    dos: "chaines-infernales",
    prix: 299,
    lien: null,
    lienTest: "https://buy.stripe.com/test_aFa00jadMf7hatB7md0Jq02",
  },
};

/**
 * L'adresse du serveur de la boutique (worker/boutique), donnée par
 * `npm run boutique:deployer` : c'est lui qui sert le formulaire de
 * rétractation, « Renoncer au contrat ici » (GET /renoncer). Tant qu'elle
 * manque, le lien ne s'affiche nulle part.
 */
export const SERVEUR = null;
export const RENONCER = SERVEUR ? `${SERVEUR.replace(/\/$/, "")}/renoncer` : null;

/** Les conditions de vente, telles que la page de paiement les cite. */
export const CONDITIONS = "https://thalazur.io/conditions-de-vente.html";

/**
 * Où Stripe renvoie l'acheteur après le paiement : un réglage de chaque lien.
 * Stripe remplace `{CHECKOUT_SESSION_ID}` ; le site ouvre alors la boutique
 * et la fenêtre du retour (src/boutique/RetourAchat.jsx).
 */
export const retourVers = (origine) => `${origine}/?achat={CHECKOUT_SESSION_ID}`;
export const RETOUR = retourVers("https://thalazur.io");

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

/**
 * Équiper une collection : son dos, sa bordure et sa typographie ensemble
 * (chacun se change ensuite séparément au profil). Le dos est choisi dans
 * `dos`, la bordure et la typographie dans `profil`, comme le titre.
 */
export function equiperCollection(etat, cle) {
  if (!estCollection(cle)) return etat;
  return {
    ...etat,
    dos: { ...(etat?.dos || {}), gagnes: Array.isArray(etat?.dos?.gagnes) ? etat.dos.gagnes : [], choisi: COLLECTIONS[cle].dos },
    profil: { ...(etat?.profil || {}), bordure: cle, typo: cle },
  };
}

/** Vrai si la clé désigne une collection (et pas une propriété héritée). */
export const estCollection = (cle) => typeof cle === "string" && Object.hasOwn(COLLECTIONS, cle);

export const boutiqueOuverte = () => EN_VENTE && Object.values(COLLECTIONS).some((c) => c.lien);

/** Le prix tel qu'il s'affiche : « 2,99 € ». */
export const prixAffiche = (cle) =>
  `${(COLLECTIONS[cle].prix / 100).toFixed(2).replace(".", ",")}\u00a0€`;

/** Un UID Firebase, tel que le serveur l'accepte (worker/boutique/src/achat.js). */
const UID = /^[A-Za-z0-9]{6,128}$/;

/**
 * L'adresse où part l'acheteur : le lien de paiement, avec l'UID du joueur
 * que Stripe rendra au serveur (`client_reference_id`). Nulle si la collection
 * n'a pas de lien dans cet environnement ou si le joueur n'est pas connecté :
 * un paiement sans UID ne pourrait pas être livré.
 */
export function adresseAchat(cle, uid, { test = false } = {}) {
  if (!estCollection(cle) || typeof uid !== "string" || !UID.test(uid)) return null;
  const lien = COLLECTIONS[cle][test ? "lienTest" : "lien"];
  return lien ? `${lien}?client_reference_id=${uid}` : null;
}

/**
 * Au retour de Stripe, l'adresse porte `?achat=<session>` (voir `RETOUR`).
 * Rend l'identifiant de la session, ou `null` : il sert seulement à
 * reconnaître la livraison quand elle arrive, il ne prouve aucun paiement.
 */
export function sessionRetour(recherche) {
  let valeur = null;
  try { valeur = new URLSearchParams(recherche || "").get("achat"); } catch { /* adresse illisible */ }
  return valeur && /^cs_(test|live)_[A-Za-z0-9]{8,200}$/.test(valeur) ? valeur : null;
}

/**
 * Le document `achats/{uid}`, ramené à ce que le site en lit : pour chaque
 * collection connue et livrée, la session de son paiement et s'il était réel.
 * Dans l'ordre du catalogue, pour que deux lectures se comparent.
 *
 * Un achat de test (`reel` faux) n'existe que pour les versions d'essai
 * (`test` vrai : développement et recette). Le site publié l'ignore : rien
 * de ce qui se joue en essai ne s'y voit, pas même pour le testeur.
 */
export function lireAchats(document, { test = false } = {}) {
  const livrees = document?.collections;
  const achats = {};
  if (!livrees || typeof livrees !== "object") return achats;
  for (const cle of Object.keys(COLLECTIONS)) {
    const fiche = Object.hasOwn(livrees, cle) ? livrees[cle] : null;
    if (!fiche || typeof fiche !== "object") continue;
    if (fiche.reel !== true && !test) continue;
    achats[cle] = { session: typeof fiche.session === "string" ? fiche.session : null, reel: fiche.reel === true };
  }
  return achats;
}

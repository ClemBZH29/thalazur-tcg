/**
 * La boutique des collections (achats en euros).
 *
 * Une collection réunit un dos de carte, une bordure de classement et une
 * typographie. Elle se paie par un lien de paiement Stripe ; c'est le serveur
 * `worker/boutique` qui la livre, dans le document `achats/{uid}`. Ce fichier
 * est lu par le site ET par ce serveur : la clé d'une collection est aussi la
 * métadonnée `collection` de son lien de paiement.
 *
 * `prix` est en centimes d'euro. Tant qu'une collection n'a pas de `lien`,
 * elle n'est pas en vente, et le rayon ne s'affiche que s'il en existe un
 * (`boutiqueOuverte`). Voir docs/conception/boutique-collections.md.
 */
export const COLLECTIONS = {
  salamangre: { nom: "Famille Salamangre", prix: null, lien: null },
  "voute-celeste": { nom: "Voûte Céleste", prix: null, lien: null },
  "chaines-infernales": { nom: "Chaînes Infernales", prix: 299, lien: null },
};

/** Vrai si la clé désigne une collection (et pas une propriété héritée). */
export const estCollection = (cle) => typeof cle === "string" && Object.hasOwn(COLLECTIONS, cle);

export const boutiqueOuverte = () => Object.values(COLLECTIONS).some((c) => c.lien);

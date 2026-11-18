/**
 * Les dos de carte.
 *
 * Un dos est un cosmétique : il habille le verso de toutes les cartes du
 * joueur (ouverture, bibliothèque, Reliquaire, Comptoir, Missions, grimoire).
 * Il ne trahit jamais le palier — la charte des dos s'applique à chacun
 * (claude/charte-dos-de-carte.md) : même grille, aucun texte, pas de rouge
 * ni d'effet arc-en-ciel.
 *
 * Dans la sauvegarde : `dos: { gagnes: [id…], choisi: id | null }`. Le dos
 * commun n'a pas à être gagné ; `choisi` nul ou inconnu le désigne.
 *
 * Le dos d'une collection de la boutique (`collection`) ne se gagne pas : il
 * appartient à qui a acheté la collection, d'après `achats/{uid}`, que seul
 * le serveur écrit. L'inscrire dans `gagnes` ne le donne donc pas. Le choix,
 * lui, reste dans la sauvegarde comme pour les autres dos.
 */
export const DOS_DEFAUT = "brumes";

export const DOS = [
  {
    id: "brumes",
    nom: "Dos des Brumes",
    fichier: "carte-dos.webp",
    fond: "#012544",
    obtention: "Le dos de tout aventurier.",
  },
  {
    id: "eclaireur",
    nom: "Dos de l'Éclaireur",
    fichier: "dos/eclaireur.webp",
    fond: "#080302",
    exclusif: true,
    // Puce posée sur la vignette au profil : d'où vient le dos.
    puce: "Bêta-test",
    obtention: "Offert aux bêta-testeurs, qui ont arpenté Thalazur avant son ouverture.",
  },
  {
    // Dernière porte du calendrier du Solstice Noir (src/config/saisons.js).
    // Dernière porte du calendrier du Solstice Noir (src/config/saisons.js).
    id: "solstice-noir",
    nom: "Dos du Solstice Noir",
    fichier: "dos/solstice-noir.webp",
    fond: "#050a08",
    exclusif: true,
    puce: "Solstice Noir 2026",
    obtention: "Dernière porte du calendrier du Solstice Noir, la nuit du 25 décembre 2026.",
  },
  // Les dos des collections (src/config/boutique.js). Images provisoires,
  // en 400 × 600, tirées de la maquette : à remplacer par les originaux en
  // 1024 × 1536 avant l'ouverture de la vente.
  {
    id: "salamangre",
    nom: "Dos de la Famille Salamangre",
    fichier: "dos/salamangre.webp",
    fond: "#223320",
    exclusif: true,
    collection: "salamangre",
    puce: "Collection",
    obtention: "Collection Famille Salamangre, à la boutique.",
  },
  {
    id: "voute-celeste",
    nom: "Dos de la Voûte Céleste",
    fichier: "dos/voute-celeste.webp",
    fond: "#10141b",
    exclusif: true,
    collection: "voute-celeste",
    puce: "Collection",
    obtention: "Collection Voûte Céleste, à la boutique.",
  },
  {
    id: "chaines-infernales",
    nom: "Dos des Chaînes Infernales",
    fichier: "dos/chaines-infernales.webp",
    fond: "#191311",
    exclusif: true,
    collection: "chaines-infernales",
    puce: "Collection",
    obtention: "Collection Chaînes Infernales, à la boutique.",
  },
];

export const DOS_PAR_ID = Object.fromEntries(DOS.map((d) => [d.id, d]));

/**
 * Les dos que le joueur peut choisir : le commun, ceux qu'il a gagnés, et
 * ceux des collections qu'il possède (`collections` : leurs clés).
 * `essais` : des dos prêtés par la version d'essai, comme s'ils étaient
 * gagnés (jamais enregistrés dans `dos.gagnes`).
 */
export function dosDisponibles(etat, collections = [], essais = []) {
  const gagnes = new Set([...(Array.isArray(etat?.dos?.gagnes) ? etat.dos.gagnes : []), ...essais]);
  const possedees = new Set(collections);
  return DOS.filter((d) => d.id === DOS_DEFAUT
    || (d.collection ? possedees.has(d.collection) : gagnes.has(d.id)));
}

/** Le dos affiché : le choisi s'il est disponible, le commun sinon. */
export function dosChoisi(etat, collections = [], essais = []) {
  const id = etat?.dos?.choisi;
  return dosDisponibles(etat, collections, essais).find((d) => d.id === id) || DOS_PAR_ID[DOS_DEFAUT];
}

/** L'état avec ce dos choisi. Il ne s'affichera que s'il est disponible. */
export function choisirDos(etat, id) {
  return { ...etat, dos: { gagnes: Array.isArray(etat?.dos?.gagnes) ? etat.dos.gagnes : [], choisi: id } };
}

/** Ajoute un dos gagné (sans doublon). `choisir` : il devient le dos affiché. */
export function gagnerDos(etat, id, { choisir = false } = {}) {
  const dos = etat?.dos || {};
  const gagnes = Array.isArray(dos.gagnes) ? dos.gagnes : [];
  return {
    ...etat,
    dos: {
      gagnes: gagnes.includes(id) ? gagnes : [...gagnes, id],
      choisi: choisir ? id : (dos.choisi ?? null),
    },
  };
}

/**
 * Fusion entre deux appareils, ou à l'import : un dos gagné l'est partout
 * (union) ; le choix est une valeur, celle de l'appareil s'il l'a changée
 * depuis la base, celle de l'autre côté sinon.
 */
export function fusionnerDos(base, ici, la) {
  const liste = (d) => (Array.isArray(d?.gagnes) ? d.gagnes : []);
  const gagnes = [...new Set([...liste(la), ...liste(ici)])];
  const choisi = (ici?.choisi ?? null) !== (base?.choisi ?? null) ? (ici?.choisi ?? null) : (la?.choisi ?? null);
  return { gagnes, choisi };
}

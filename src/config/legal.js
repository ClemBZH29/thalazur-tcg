/**
 * Mentions légales, identité du vendeur et contact RGPD.
 *
 * Le site est édité à titre professionnel depuis la création de l'entreprise
 * individuelle (01/11/2026). L'exemption des sites personnels, qui permet de
 * ne publier que les coordonnées de l'hébergeur, ne s'applique donc plus : la
 * page Confidentialité publie l'identité de l'éditeur (LCEN, article 1-1), et
 * les conditions de vente la reprennent.
 *
 * Tant qu'un champ vaut `null`, la page l'affiche comme « à compléter », pour
 * que l'oubli se voie. Deux champs font exception et ne s'affichent que
 * renseignés : l'adresse et le téléphone de l'entreprise (voir plus bas).
 *
 * Les conditions de vente sont une page statique qui recopie ces valeurs
 * (`public/conditions-de-vente.html`) : `tests/legal.test.js` vérifie que
 * les deux disent la même chose, et exige un médiateur nommé.
 */
export const LEGAL = {
  site: "thalazur.io",
  /**
   * Dénomination de l'éditeur et vendeur. Les initiales « EI » suivent le
   * nom : la mention est obligatoire pour un entrepreneur individuel.
   */
  editeur: "Clément L'Huillier EI",
  /** Directeur de la publication : pour une personne physique, elle-même. */
  directeur: "Clément L'Huillier",
  /** Adresse e-mail où écrire : questions, réclamations, demandes sur ses données. */
  contact: "contact@thalazur.io",
  entreprise: {
    forme: "entrepreneur individuel",
    siret: "132 547 738 00014",
    rcs: "132 547 738 R.C.S. Angers",
    /**
     * Adresse d'établissement et téléphone : non publiés, ni sur le site ni
     * dans les conditions de vente (décision de l'éditeur du 16/11/2026, prise
     * en connaissance de cause). Ceux de l'entreprise individuelle sont
     * l'adresse et le numéro personnels de l'éditeur. Les textes les
     * attendent d'un éditeur professionnel et d'un vendeur à distance : une
     * adresse de domiciliation et un numéro dédié y répondraient sans exposer
     * le domicile. Renseignés ici, ils s'affichent sur la page, et le test
     * les exige alors dans les conditions de vente.
     */
    adresse: null,
    telephone: null,
    /** Franchise en base : pas de numéro de TVA, mais la mention est due. */
    tva: "TVA non applicable, article 293 B du CGI",
  },
  /**
   * Médiateur de la consommation, obligatoire avant la première vente.
   * Coordonnées et mention sont celles que le CM2C demande d'afficher (espace
   * professionnel, 16/11/2026) : sur le site et dans les conditions de vente.
   * L'adhésion vaut jusqu'à la date `jusquAu` ; passé ce jour,
   * `tests/legal.test.js` échoue tant qu'elle n'est pas renouvelée.
   */
  mediateur: {
    nom: "CM2C (Centre de la médiation de la consommation de conciliateurs de justice)",
    adresse: "49 rue de Ponthieu, 75008 Paris",
    telephone: "01 89 47 00 14",
    site: "https://www.cm2c.net/declarer-un-litige.php",
    courriel: "litiges@cm2c.net",
    jusquAu: "16/11/2029",
    mention:
      "Conformément aux dispositions du Code de la consommation concernant « le processus de médiation des litiges de la consommation », après nous avoir sollicités et à défaut de réponse vous satisfaisant, vous avez la possibilité de recourir gratuitement à une procédure de médiation de la consommation auprès de :",
  },
  /**
   * Conservation : un compte sans aucune utilisation pendant ce nombre
   * d'années est supprimé, partie comprise. Chaque écriture repousse
   * l'échéance (champ `expire`, politique TTL Firestore) ; les identités
   * sont purgées par `scripts/purge-comptes.mjs`.
   */
  conservationAns: 5,
  /** Date de dernière mise à jour de la politique (JJ/MM/AAAA). */
  miseAJour: "27/11/2026",
  hebergeur: {
    nom: "GitHub, Inc. (GitHub Pages)",
    adresse: "88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis",
  },
  /** Les illustrations des cartes, servies à part (voir VITE_PORTRAITS_BASE). */
  hebergeurImages: {
    nom: "Google Ireland Limited (Firebase Hosting)",
    adresse: "Gordon House, Barrow Street, Dublin 4, Irlande",
  },
  sousTraitant: {
    nom: "Google Ireland Limited (Firebase)",
    adresse: "Gordon House, Barrow Street, Dublin 4, Irlande",
  },
  /**
   * La boutique (achats en euros) : le prestataire de paiement, le service
   * d'envoi des e-mails et l'hébergeur du serveur qui reçoit la confirmation
   * de Stripe (worker/boutique). Adresses relevées le 27/11/2026.
   */
  boutique: {
    paiement: { nom: "Stripe Payments Europe, Limited", adresse: "1 Grand Canal Street Lower, Grand Canal Dock, Dublin, D02 H210, Irlande" },
    courriel: { nom: "Sendinblue SAS (Brevo)", adresse: "17 rue Salneuve, 75017 Paris" },
    serveur: { nom: "Cloudflare, Inc. (Workers)", adresse: "101 Townsend Street, San Francisco, CA 94107, États-Unis" },
    /** Les pièces d'une vente se gardent dix ans (article L. 123-22 du Code de commerce). */
    conservationAns: 10,
  },
};

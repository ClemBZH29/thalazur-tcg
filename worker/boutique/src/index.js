/**
 * Le serveur de la boutique (Cloudflare Worker).
 *
 * `POST /stripe`, appelée par Stripe quand un paiement aboutit. Le serveur
 * vérifie la signature, décide (achat.js), puis écrit la collection dans
 * `achats/{uid}` : le site, qui écoute ce document, la voit arriver. Il note
 * la commande dans `commandes/{numéro}` (que seul ce serveur lit) et envoie
 * la confirmation par e-mail (courriel.js). L'adresse de l'acheteur sert à
 * cet envoi et n'est pas gardée (minimisation, avis juridique du
 * 27/11/2026) : Stripe la conserve avec le paiement.
 * Il ne détient aucune clé de Stripe et n'appelle jamais Stripe.
 *
 * Pas de formulaire de rétractation : le droit est écarté dès la livraison
 * (article L. 221-28, 13° du Code de la consommation), avis juridique du
 * 27/11/2026. Ce qui compte est la preuve de l'accord exprès, gardée dans la
 * commande (`consentement`).
 *
 * Secrets (jamais dans le dépôt) :
 *  - STRIPE_WEBHOOK_SECRET       secret de signature du webhook réel ;
 *  - STRIPE_WEBHOOK_SECRET_TEST  celui du webhook de test ;
 *  - FIREBASE_SERVICE_ACCOUNT    clé JSON du compte de service ;
 *  - TESTEURS                    UID Firebase, séparés par des virgules, seuls
 *                                livrés pour un paiement de test ;
 *  - BREVO_API_KEY               clé de l'API d'envoi de Brevo. Absente, rien
 *                                n'est envoyé (la livraison se fait quand même).
 *
 * Réponses : 200 quand l'envoi est traité (ou sans suite), 400 si la
 * signature est fausse, 500 si l'écriture a échoué : Stripe renvoie alors
 * l'événement, pendant trois jours, jusqu'à obtenir 200.
 */
import { signatureValide } from "./stripe.js";
import { lireAchat } from "./achat.js";
import { ecrire, incrementer, lire } from "./firestore.js";
import { anneeParis, facture, numeroFacture } from "./facture.js";
import { conditionsJointes, confirmation, envoyer } from "./courriel.js";
import { CONSENTEMENT } from "../../../src/config/boutique.js";

const reponse = (message, status = 200) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Après la livraison : la commande notée, sa facture interne numérotée
 * (facture.js), puis la confirmation envoyée une
 * seule fois (un envoi rejoué par Stripe ne la renvoie pas). Un échec d'envoi
 * est noté dans la commande (`courriel`) sans faire échouer la livraison.
 */
async function noterEtConfirmer(compte, env, achat) {
  if (!achat.numero) return;
  const chemin = `commandes/${achat.numero}`;
  const avant = await lire(compte, chemin);
  const commande = {
    numero: achat.numero, session: achat.fiche.session, uid: achat.uid, collection: achat.collection,
    date: achat.fiche.date, montant: achat.fiche.montant ?? 0, reel: achat.fiche.reel, cgv: achat.fiche.cgv,
    nom: achat.acheteur?.nom ?? null,
    // La preuve de l'accord exprès à la livraison immédiate et de la perte du
    // droit de rétractation : le texte exact de la case de Stripe, et si elle
    // a été cochée (Stripe ne laisse pas payer sans), à la date du paiement.
    consentement: { texte: CONSENTEMENT.stripe, coche: achat.fiche.cgv, date: achat.fiche.date },
  };
  await ecrire(compte, chemin, commande, Object.keys(commande));
  // La facture interne, une seule fois par commande.
  if (!avant?.facture) {
    const annee = anneeParis(commande.date);
    const rang = await incrementer(compte, `compteurs/factures-${commande.reel ? "" : "test-"}${annee}`, "dernier");
    if (!Number.isInteger(rang) || rang < 1) throw new Error(`Compteur de factures illisible (${rang})`);
    const numero = numeroFacture(annee, rang, commande.reel);
    await ecrire(compte, `factures/${numero}`, facture(numero, commande));
    await ecrire(compte, chemin, { facture: numero }, ["facture"]);
  }
  const adresse = achat.acheteur?.courriel;
  if (avant?.courriel === "envoye" || !adresse || !env.BREVO_API_KEY) return;
  try {
    const m = confirmation(commande);
    await envoyer(env, { a: adresse, nom: commande.nom, sujet: m.sujet, texte: m.texte, html: m.html, pieces: await conditionsJointes() });
    await ecrire(compte, chemin, { courriel: "envoye" }, ["courriel"]);
  } catch (erreur) {
    console.error(`Confirmation à renvoyer (${achat.numero}) : ${erreur.message}`);
    await ecrire(compte, chemin, { courriel: "echec" }, ["courriel"]).catch(() => {});
  }
}

export default {
  async fetch(requete, env) {
    if (new URL(requete.url).pathname !== "/stripe") return reponse("Introuvable", 404);
    if (requete.method !== "POST") return reponse("Méthode refusée", 405);

    const corps = await requete.text();
    const secrets = [env.STRIPE_WEBHOOK_SECRET, env.STRIPE_WEBHOOK_SECRET_TEST];
    if (!(await signatureValide(corps, requete.headers.get("stripe-signature"), secrets))) {
      return reponse("Signature refusée", 400);
    }

    let evenement;
    try {
      evenement = JSON.parse(corps);
    } catch {
      return reponse("Corps illisible", 400);
    }

    const testeurs = String(env.TESTEURS || "").split(",").map((uid) => uid.trim()).filter(Boolean);
    const achat = lireAchat(evenement, testeurs);
    if (achat.suite === "ignorer") return reponse(`Sans suite : ${achat.raison}`);

    try {
      const compte = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
      if (achat.suite === "livrer") {
        await ecrire(
          compte,
          `achats/${achat.uid}`,
          { collections: { [achat.collection]: achat.fiche }, maj: new Date() },
          // Les accents graves protègent le trait d'union du nom de champ.
          [`collections.\`${achat.collection}\``, "maj"],
        );
        await noterEtConfirmer(compte, env, achat);
        return reponse("Livré");
      }
      await ecrire(compte, `achatsSansCompte/${achat.fiche.session}`, { ...achat.fiche, raison: achat.raison, maj: new Date() });
      console.warn(`Paiement à traiter à la main (${achat.raison}) : ${achat.fiche.session}`);
      return reponse("Signalé");
    } catch (erreur) {
      console.error(`Livraison à reprendre (${evenement.id}) : ${erreur.message}`);
      return reponse("Livraison à reprendre", 500);
    }
  },
};

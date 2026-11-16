/**
 * Le serveur de la boutique (Cloudflare Worker).
 *
 * Une seule adresse, `POST /stripe`, appelée par Stripe quand un paiement
 * aboutit. Le serveur vérifie la signature, décide (achat.js), puis écrit la
 * collection dans `achats/{uid}` : le site, qui écoute ce document, la voit
 * arriver. Il ne détient aucune clé de Stripe et n'appelle jamais Stripe.
 *
 * Secrets (jamais dans le dépôt) :
 *  - STRIPE_WEBHOOK_SECRET       secret de signature du webhook réel ;
 *  - STRIPE_WEBHOOK_SECRET_TEST  celui du webhook de test ;
 *  - FIREBASE_SERVICE_ACCOUNT    clé JSON du compte de service ;
 *  - TESTEURS                    UID Firebase, séparés par des virgules, seuls
 *                                livrés pour un paiement de test.
 *
 * Réponses : 200 quand l'envoi est traité (ou sans suite), 400 si la
 * signature est fausse, 500 si l'écriture a échoué : Stripe renvoie alors
 * l'événement, pendant trois jours, jusqu'à obtenir 200.
 */
import { signatureValide } from "./stripe.js";
import { lireAchat } from "./achat.js";
import { ecrire } from "./firestore.js";

const reponse = (message, status = 200) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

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

/**
 * Le serveur de la boutique (Cloudflare Worker).
 *
 * `POST /stripe`, appelée par Stripe quand un paiement aboutit. Le serveur
 * vérifie la signature, décide (achat.js), puis écrit la collection dans
 * `achats/{uid}` : le site, qui écoute ce document, la voit arriver. Il note
 * la commande dans `commandes/{numéro}` (adresse de l'acheteur comprise, que
 * seul ce serveur lit) et envoie la confirmation par e-mail (courriel.js).
 * Il ne détient aucune clé de Stripe et n'appelle jamais Stripe.
 *
 * `GET /renoncer` et `POST /renoncer` : la fonction de rétractation
 * (renoncer.js), qui note la déclaration dans `retractations/{numéro}` et en
 * accuse réception.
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
import { ecrire, lire } from "./firestore.js";
import { accuseRetractation, alerteRetractation, conditionsJointes, confirmation, dateParis, envoyer } from "./courriel.js";
import { confirmee, formulaire, introuvable } from "./renoncer.js";
import { LEGAL } from "../../../src/config/legal.js";

const reponse = (message, status = 200) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Après la livraison : la commande notée, puis la confirmation envoyée une
 * seule fois (un envoi rejoué par Stripe ne la renvoie pas). Un échec d'envoi
 * est noté dans la commande (`courriel`) sans faire échouer la livraison.
 */
async function noterEtConfirmer(compte, env, achat, origine) {
  if (!achat.numero) return;
  const chemin = `commandes/${achat.numero}`;
  const avant = await lire(compte, chemin);
  const commande = {
    numero: achat.numero, session: achat.fiche.session, uid: achat.uid, collection: achat.collection,
    date: achat.fiche.date, montant: achat.fiche.montant ?? 0, reel: achat.fiche.reel, cgv: achat.fiche.cgv,
    courrielAcheteur: achat.acheteur?.courriel ?? null, nom: achat.acheteur?.nom ?? null,
  };
  await ecrire(compte, chemin, commande, Object.keys(commande));
  if (avant?.courriel === "envoye" || !achat.acheteur?.courriel || !env.BREVO_API_KEY) return;
  try {
    const m = confirmation(commande, `${origine}/renoncer?commande=${encodeURIComponent(achat.numero)}`);
    await envoyer(env, { a: commande.courrielAcheteur, nom: commande.nom, sujet: m.sujet, texte: m.texte, html: m.html, pieces: await conditionsJointes() });
    await ecrire(compte, chemin, { courriel: "envoye" }, ["courriel"]);
  } catch (erreur) {
    console.error(`Confirmation à renvoyer (${achat.numero}) : ${erreur.message}`);
    await ecrire(compte, chemin, { courriel: "echec" }, ["courriel"]).catch(() => {});
  }
}

/** POST /renoncer : la déclaration, vérifiée contre la commande, puis l'accusé de réception. */
async function renoncer(requete, env) {
  const f = await requete.formData().catch(() => null);
  const champ = (n, max) => String(f?.get(n) ?? "").trim().slice(0, max);
  const numero = champ("commande", 20).toUpperCase().replace(/\s+/g, "");
  const courriel = champ("courriel", 254);
  const nom = champ("nom", 120);
  if (champ("site", 200)) return formulaire(numero); // le champ piège : un robot l'a rempli
  if (!/^TH-[A-Z0-9]{4,12}$/.test(numero) || !courriel.includes("@")) return introuvable(numero);
  const compte = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const commande = await lire(compte, `commandes/${numero}`);
  if (!commande || String(commande.courrielAcheteur || "").toLowerCase() !== courriel.toLowerCase()) return introuvable(numero);
  const deja = await lire(compte, `retractations/${numero}`);
  if (deja?.date) return confirmee(numero, dateParis(deja.date), true);
  const demande = { numero, courriel, nom: nom || null, date: new Date() };
  await ecrire(compte, `retractations/${numero}`, demande);
  try {
    const a = accuseRetractation(demande, commande);
    await envoyer(env, { a: courriel, nom, sujet: a.sujet, texte: a.texte, html: a.html });
    const v = alerteRetractation(demande, commande);
    await envoyer(env, { a: LEGAL.contact, sujet: v.sujet, texte: v.texte, html: v.html, repondreA: courriel });
  } catch (erreur) {
    console.error(`Accusé de rétractation à renvoyer (${numero}) : ${erreur.message}`);
  }
  return confirmee(numero, dateParis(demande.date));
}

export default {
  async fetch(requete, env) {
    const adresse = new URL(requete.url);
    if (adresse.pathname === "/renoncer") {
      if (requete.method === "GET") return formulaire(adresse.searchParams.get("commande")?.slice(0, 20) || "");
      if (requete.method === "POST") {
        try {
          return await renoncer(requete, env);
        } catch (erreur) {
          console.error(`Rétractation en panne : ${erreur.message}`);
          return formulaire("", `Le formulaire est momentanément indisponible. Écrivez à ${LEGAL.contact} : votre message vaut déclaration.`);
        }
      }
      return reponse("Méthode refusée", 405);
    }
    if (adresse.pathname !== "/stripe") return reponse("Introuvable", 404);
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
        await noterEtConfirmer(compte, env, achat, adresse.origin);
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

/**
 * Les e-mails de la boutique, envoyés par Brevo (Sendinblue SAS, France,
 * données hébergées dans l'Union européenne) : la confirmation de commande,
 * et l'accusé de réception d'une rétractation.
 *
 * La confirmation est le « support durable » que la loi demande au vendeur à
 * distance : elle reprend la commande, le prix, la demande de livraison
 * immédiate et la renonciation au droit de rétractation, mot pour mot, et
 * joint les conditions de vente du jour.
 *
 * Les textes sont construits ici, sans réseau (testés) ; seul `envoyer`
 * appelle Brevo. Secret : BREVO_API_KEY.
 */
import { COLLECTIONS, CONDITIONS, CONSENTEMENT } from "../../../src/config/boutique.js";
import { LEGAL } from "../../../src/config/legal.js";

export const EXPEDITEUR = { name: "La Brume de Thalazur", email: LEGAL.contact };

const echapper = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** JJ/MM/AAAA à HH:MM, heure de Paris. */
export function dateParis(d) {
  const f = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).formatToParts(d);
  const p = Object.fromEntries(f.map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} à ${p.hour}:${p.minute}`;
}

/** 299 (centimes) → « 2,99 € ». */
export const euros = (centimes) => `${(centimes / 100).toFixed(2).replace(".", ",")} €`;

/** Un message en deux versions, texte et HTML, depuis une liste de paragraphes et de lignes « libellé : valeur ». */
function composer(blocs) {
  const texte = blocs.map((b) => (Array.isArray(b) ? b.map(([l, v]) => `${l} : ${v}`).join("\n") : b)).join("\n\n");
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1d2427;font-size:15px;line-height:1.55">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:10px;padding:24px 26px">
${blocs.map((b) => (Array.isArray(b)
    ? `<table role="presentation" style="border-collapse:collapse;margin:4px 0 14px">${b.map(([l, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#5b6468;vertical-align:top">${echapper(l)}</td><td style="padding:3px 0"><b>${echapper(v)}</b></td></tr>`).join("")}</table>`
    : `<p style="margin:0 0 14px">${echapper(b).replace(/(https:\/\/[^\s]+)/g, '<a href="$1" style="color:#1f5f8b">$1</a>')}</p>`)).join("\n")}
</div></body></html>`;
  return { texte, html };
}

const vendeur = () => [
  `${LEGAL.editeur}, SIRET ${LEGAL.entreprise.siret}, ${LEGAL.entreprise.rcs}.`,
  LEGAL.entreprise.adresse && `${LEGAL.entreprise.adresse}.`,
  `${LEGAL.entreprise.tva}.`,
  `Contact : ${LEGAL.contact}${LEGAL.entreprise.telephone ? `, ${LEGAL.entreprise.telephone}` : ""}.`,
].filter(Boolean).join(" ");

/**
 * La confirmation de commande. `commande` : { numero, collection, montant,
 * date, nom }. `lienRenoncer` : l'adresse du formulaire de rétractation.
 */
export function confirmation(commande, lienRenoncer) {
  const fiche = COLLECTIONS[commande.collection];
  const nomCollection = fiche?.nom || commande.collection;
  const { texte, html } = composer([
    `Bonjour${commande.nom ? ` ${commande.nom}` : ""},`,
    "Merci pour votre achat dans la boutique de La Brume de Thalazur. Ce message confirme votre commande ; gardez-le.",
    [
      ["Commande", commande.numero],
      ["Date", dateParis(commande.date)],
      ["Article", `Collection ${nomCollection} (dos de carte, bordure et typographie de classement)`],
      ["Prix payé", `${euros(commande.montant)}, paiement unique (${LEGAL.entreprise.tva})`],
    ],
    "Livraison : la collection a été livrée sur votre compte de jeu. Vous pouvez l'équiper depuis votre profil.",
    `Votre demande de livraison immédiate : avant le paiement, vous avez coché la case suivante, sur le site puis sur la page de paiement : « ${CONSENTEMENT.site} »`,
    `Les conditions de vente en vigueur le jour de votre achat sont jointes à ce message. Elles sont aussi en ligne : ${CONDITIONS}`,
    `Renoncer au contrat : ${lienRenoncer}`,
    `Vendeur : ${vendeur()}`,
  ]);
  return { sujet: `Votre achat : ${nomCollection} (commande ${commande.numero})`, texte, html };
}

/** L'accusé de réception d'une rétractation, envoyé à l'acheteur. */
export function accuseRetractation(demande, commande) {
  const nomCollection = COLLECTIONS[commande.collection]?.nom || commande.collection;
  const { texte, html } = composer([
    `Bonjour${demande.nom ? ` ${demande.nom}` : ""},`,
    "Nous avons bien reçu votre déclaration de rétractation.",
    [
      ["Commande", commande.numero],
      ["Article", `Collection ${nomCollection}`],
      ["Déclaration reçue le", dateParis(demande.date)],
      ["Adresse indiquée", demande.courriel],
    ],
    `Votre demande est traitée selon la section 7 des conditions de vente (${CONDITIONS}). Nous vous répondons sous 14 jours.`,
    `Vendeur : ${vendeur()}`,
  ]);
  return { sujet: `Rétractation reçue (commande ${commande.numero})`, texte, html };
}

/** La même déclaration, pour le vendeur. */
export function alerteRetractation(demande, commande) {
  const { texte, html } = composer([
    "Une déclaration de rétractation vient d'arriver par le formulaire.",
    [
      ["Commande", commande.numero],
      ["Collection", commande.collection],
      ["Compte", commande.uid || "inconnu"],
      ["Payée le", dateParis(commande.date)],
      ["Reçue le", dateParis(demande.date)],
      ["Nom", demande.nom || "non indiqué"],
      ["Adresse", demande.courriel],
      ["Paiement réel", commande.reel ? "oui" : "non (test)"],
    ],
    "À traiter sous 14 jours (section 7 des conditions de vente).",
  ]);
  return { sujet: `Rétractation : ${commande.numero}`, texte, html };
}

/**
 * Envoie un message par l'API de Brevo. `pieces` : [{ name, content }] en
 * base64. Lève une erreur si Brevo refuse.
 */
export async function envoyer(env, { a, nom, sujet, texte, html, pieces = [], repondreA = null }) {
  if (!env.BREVO_API_KEY) throw new Error("BREVO_API_KEY absente");
  const reponse = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: EXPEDITEUR,
      to: [{ email: a, ...(nom ? { name: nom } : {}) }],
      ...(repondreA ? { replyTo: { email: repondreA } } : {}),
      subject: sujet,
      textContent: texte,
      htmlContent: html,
      ...(pieces.length ? { attachment: pieces } : {}),
    }),
  });
  if (!reponse.ok) throw new Error(`Brevo a refusé l'envoi (${reponse.status})`);
}

/** Les conditions de vente du jour, en pièce jointe ; rien si la page ne répond pas. */
export async function conditionsJointes() {
  try {
    const r = await fetch(CONDITIONS);
    if (!r.ok) return [];
    const octets = new Uint8Array(await r.arrayBuffer());
    let binaire = "";
    for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
    return [{ name: "conditions-de-vente.html", content: btoa(binaire) }];
  } catch {
    return [];
  }
}

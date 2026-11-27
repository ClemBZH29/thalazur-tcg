/**
 * La fonction de rétractation : « Renoncer au contrat ici ». Une page servie
 * par le serveur de la boutique (GET /renoncer), un formulaire classique,
 * sans script, et la page de réponse (POST /renoncer).
 *
 * L'acheteur donne le numéro de sa commande (dans l'e-mail de confirmation,
 * dont le lien le préremplit) et l'adresse qu'il a donnée au paiement :
 * l'accusé de réception ne part qu'à cette adresse, pour que le formulaire
 * ne serve pas à écrire à n'importe qui.
 */
import { LEGAL } from "../../../src/config/legal.js";
import { CONDITIONS } from "../../../src/config/boutique.js";

const echapper = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function page(titre, corps, statut = 200) {
  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${echapper(titre)} - La Brume de Thalazur</title>
<style>
body{margin:0;background:#0d1417;color:#ece3d2;font:16px/1.55 system-ui,-apple-system,Segoe UI,Arial,sans-serif}
main{max-width:560px;margin:0 auto;padding:32px 20px 48px}
h1{font:600 28px/1.2 Georgia,serif;margin:0 0 12px}
p{color:#b7b2a4;margin:0 0 14px}
a{color:#8fb8d8}
form{display:grid;gap:14px;margin-top:20px;padding:20px;border-radius:12px;background:#1a272c;border:1px solid #2c3d43}
label{display:grid;gap:6px;font-weight:600;color:#ece3d2}
label span{font-weight:400;font-size:14px;color:#8c989a}
input{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #687a80;background:#0d1417;color:#ece3d2}
input:focus-visible,button:focus-visible{outline:2px solid #e8a33d;outline-offset:2px}
button{font:600 16px system-ui,sans-serif;padding:12px 16px;border:0;border-radius:8px;background:#e8a33d;color:#1b1206;cursor:pointer}
.piege{position:absolute;left:-9999px}
.avis{padding:12px 14px;border-radius:8px;background:#223136;border-left:3px solid #e8a33d;color:#ece3d2}
</style></head>
<body><main>${corps}
<p style="margin-top:28px;font-size:14px">${echapper(LEGAL.editeur)} · <a href="mailto:${LEGAL.contact}">${LEGAL.contact}</a> · <a href="${CONDITIONS}">Conditions de vente</a></p>
</main></body></html>`;
  return new Response(html, { status: statut, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

/** Le formulaire, prérempli par `?commande=` (lien de l'e-mail de confirmation). */
export function formulaire(commande = "", erreur = "") {
  return page("Renoncer au contrat", `
<h1>Renoncer au contrat</h1>
<p>Ce formulaire vous permet de déclarer votre rétractation pour un achat fait dans la boutique de La Brume de Thalazur. Les cas où ce droit s'applique sont décrits à la section 7 des <a href="${CONDITIONS}">conditions de vente</a>.</p>
<p>Un accusé de réception vous est envoyé par e-mail, avec la date et l'heure de votre déclaration.</p>
${erreur ? `<p class="avis" role="alert">${echapper(erreur)}</p>` : ""}
<form method="post" action="/renoncer">
  <label>Numéro de commande <span>Il figure dans l'e-mail de confirmation, sous la forme TH-XXXXXXXXXX.</span>
    <input name="commande" required maxlength="20" autocomplete="off" value="${echapper(commande)}"></label>
  <label>Adresse e-mail <span>Celle que vous avez donnée lors du paiement.</span>
    <input name="courriel" type="email" required maxlength="254" autocomplete="email"></label>
  <label>Nom <span>Facultatif.</span>
    <input name="nom" maxlength="120" autocomplete="name"></label>
  <label class="piege" aria-hidden="true">Site web <input name="site" tabindex="-1" autocomplete="off"></label>
  <button type="submit">Confirmer la rétractation</button>
</form>`);
}

export const confirmee = (numero, date, deja = false) => page("Rétractation reçue", `
<h1>Rétractation reçue</h1>
<p class="avis">${deja ? "Votre déclaration pour cette commande avait déjà été reçue" : "Votre déclaration est enregistrée"} : commande <b>${echapper(numero)}</b>, le ${echapper(date)}.</p>
<p>${deja ? "L'accusé de réception vous a été envoyé à ce moment-là." : "Un accusé de réception vient de vous être envoyé par e-mail."} Nous vous répondons sous 14 jours. Pour toute question : <a href="mailto:${LEGAL.contact}">${LEGAL.contact}</a>.</p>`);

export const introuvable = (commande) => formulaire(commande,
  `Nous ne trouvons pas de commande avec ce numéro et cette adresse. Vérifiez-les dans l'e-mail de confirmation, ou écrivez à ${LEGAL.contact} en indiquant votre nom, la collection et la date de l'achat.`);

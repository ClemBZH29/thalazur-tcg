/**
 * Signature des webhooks Stripe.
 *
 * Stripe signe chaque envoi : l'en-tête `Stripe-Signature` porte un
 * horodatage `t` et une ou plusieurs signatures `v1`, chacune étant le
 * HMAC-SHA256 de « t.corps » avec le secret du webhook. Sans cette
 * vérification, n'importe qui pourrait s'offrir une collection en appelant
 * l'adresse du serveur.
 */
const TOLERANCE_S = 300;
const texte = new TextEncoder();

async function hmac(secret, message) {
  const cle = await crypto.subtle.importKey(
    "raw", texte.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const octets = new Uint8Array(await crypto.subtle.sign("HMAC", cle, texte.encode(message)));
  return [...octets].map((o) => o.toString(16).padStart(2, "0")).join("");
}

/** Comparaison en temps constant : sa durée ne dit rien de l'endroit où deux chaînes diffèrent. */
function egales(a, b) {
  if (a.length !== b.length) return false;
  let ecart = 0;
  for (let i = 0; i < a.length; i++) ecart |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return ecart === 0;
}

/**
 * Vrai si `corps` (le texte brut reçu) est signé par l'un des `secrets`, et
 * que l'envoi date de moins de cinq minutes : un envoi capturé ne se rejoue
 * pas plus tard.
 */
export async function signatureValide(corps, enTete, secrets, maintenant = Date.now()) {
  const champs = String(enTete || "").split(",").map((champ) => champ.trim().split("="));
  const t = champs.find(([cle]) => cle === "t")?.[1];
  const signatures = champs.filter(([cle]) => cle === "v1").map(([, valeur]) => valeur || "");
  if (!t || !/^\d+$/.test(t) || signatures.length === 0) return false;
  if (Math.abs(maintenant / 1000 - Number(t)) > TOLERANCE_S) return false;
  for (const secret of secrets.filter(Boolean)) {
    const attendue = await hmac(secret, `${t}.${corps}`);
    if (signatures.some((signature) => egales(signature, attendue))) return true;
  }
  return false;
}

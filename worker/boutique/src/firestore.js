/**
 * Écriture dans Firestore par son API REST, au nom d'un compte de service.
 *
 * Pas de SDK : deux appels HTTP suffisent. Le premier échange une assertion
 * signée par la clé du compte de service contre un jeton d'une heure ; le
 * second écrit le document. Le compte de service n'a qu'un rôle (Utilisateur
 * Cloud Datastore) et passe au-dessus des règles Firestore : c'est ce qui
 * permet d'interdire toute écriture d'achat depuis un navigateur.
 */
const texte = new TextEncoder();
const base64url = (octets) =>
  btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Le jeton est gardé le temps de sa validité : un Worker sert plusieurs requêtes. */
let jeton = null;
export const oublierJeton = () => { jeton = null; };

async function cleDeSignature(pem) {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

export async function jetonGoogle(compte, maintenant = Date.now()) {
  if (jeton && jeton.expire > maintenant + 60000) return jeton.valeur;
  const emis = Math.floor(maintenant / 1000);
  const enTete = base64url(texte.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const charge = base64url(texte.encode(JSON.stringify({
    iss: compte.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: emis,
    exp: emis + 3600,
  })));
  const signature = base64url(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", await cleDeSignature(compte.private_key), texte.encode(`${enTete}.${charge}`),
  ));
  const reponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${enTete}.${charge}.${signature}`,
    }).toString(),
  });
  if (!reponse.ok) throw new Error(`Jeton Google refusé (${reponse.status})`);
  const { access_token: valeur, expires_in: duree } = await reponse.json();
  jeton = { valeur, expire: maintenant + duree * 1000 };
  return valeur;
}

/** Une valeur JavaScript dans le format typé de l'API REST. */
export function valeur(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (Number.isInteger(v)) return { integerValue: String(v) };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([cle, x]) => [cle, valeur(x)])) } };
}

/**
 * Écrit `champs` dans le document `chemin`. Avec un `masque`, seuls les
 * champs nommés sont touchés (le reste du document est conservé) ; sans
 * masque, le document est remplacé. Écrire deux fois la même chose ne change
 * rien : un envoi rejoué par Stripe ne livre pas deux fois.
 */
export async function ecrire(compte, chemin, champs, masque = []) {
  const requete = masque.map((champ) => `updateMask.fieldPaths=${encodeURIComponent(champ)}`).join("&");
  const adresse = `https://firestore.googleapis.com/v1/projects/${compte.project_id}/databases/(default)/documents/${chemin}`
    + (requete ? `?${requete}` : "");
  const reponse = await fetch(adresse, {
    method: "PATCH",
    headers: { authorization: `Bearer ${await jetonGoogle(compte)}`, "content-type": "application/json" },
    body: JSON.stringify({ fields: valeur(champs).mapValue.fields }),
  });
  if (reponse.status === 401) oublierJeton();
  if (!reponse.ok) throw new Error(`Écriture Firestore refusée (${reponse.status}) : ${chemin}`);
}

/** Une valeur typée de l'API REST, ramenée à du JavaScript (chaînes, nombres, booléens, dates). */
function lireValeur(v = {}) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return new Date(v.timestampValue);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, lireValeur(x)]));
  return null;
}

/** Le document `chemin`, ou null s'il n'existe pas. */
export async function lire(compte, chemin) {
  const adresse = `https://firestore.googleapis.com/v1/projects/${compte.project_id}/databases/(default)/documents/${chemin}`;
  const reponse = await fetch(adresse, { headers: { authorization: `Bearer ${await jetonGoogle(compte)}` } });
  if (reponse.status === 404) return null;
  if (reponse.status === 401) oublierJeton();
  if (!reponse.ok) throw new Error(`Lecture Firestore refusée (${reponse.status}) : ${chemin}`);
  const { fields = {} } = await reponse.json();
  return lireValeur({ mapValue: { fields } });
}

const racine = (compte) => `projects/${compte.project_id}/databases/(default)/documents`;

/**
 * Ajoute 1 au champ `champ` du document `chemin` (créé au besoin) et rend la
 * nouvelle valeur. L'incrément est fait par Firestore, en une écriture
 * atomique : deux ventes simultanées n'ont jamais le même numéro.
 */
export async function incrementer(compte, chemin, champ) {
  const reponse = await fetch(`https://firestore.googleapis.com/v1/${racine(compte)}:commit`, {
    method: "POST",
    headers: { authorization: `Bearer ${await jetonGoogle(compte)}`, "content-type": "application/json" },
    body: JSON.stringify({ writes: [{
      update: { name: `${racine(compte)}/${chemin}`, fields: {} },
      updateMask: { fieldPaths: [] },
      updateTransforms: [{ fieldPath: champ, increment: { integerValue: "1" } }],
    }] }),
  });
  if (reponse.status === 401) oublierJeton();
  if (!reponse.ok) throw new Error(`Compteur Firestore refusé (${reponse.status}) : ${chemin}`);
  const { writeResults } = await reponse.json();
  return Number(writeResults?.[0]?.transformResults?.[0]?.integerValue);
}

/** Tous les documents d'une collection : [{ id, ...champs }]. */
export async function lister(compte, collection) {
  const docs = [];
  let page = "";
  do {
    const reponse = await fetch(`https://firestore.googleapis.com/v1/${racine(compte)}/${collection}?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`,
      { headers: { authorization: `Bearer ${await jetonGoogle(compte)}` } });
    if (!reponse.ok) throw new Error(`Lecture Firestore refusée (${reponse.status}) : ${collection}`);
    const json = await reponse.json();
    for (const d of json.documents || []) docs.push({ id: d.name.split("/").pop(), ...lireValeur({ mapValue: { fields: d.fields || {} } }) });
    page = json.nextPageToken || "";
  } while (page);
  return docs;
}

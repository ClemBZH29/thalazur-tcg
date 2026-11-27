/** Le serveur de la boutique (worker/boutique) : signature, décision, écriture. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { signatureValide } from "../worker/boutique/src/stripe.js";
import { lireAchat } from "../worker/boutique/src/achat.js";
import { ecrire, oublierJeton, valeur } from "../worker/boutique/src/firestore.js";
import serveur from "../worker/boutique/src/index.js";
import { accuseRetractation, confirmation, dateParis, euros } from "../worker/boutique/src/courriel.js";
import { numeroDeCommande } from "../worker/boutique/src/achat.js";
import { CONSENTEMENT } from "../src/config/boutique.js";
import { COLLECTIONS, EN_VENTE, boutiqueOuverte, estCollection } from "../src/config/boutique.js";

const SECRET = "whsec_essai";
const JOUEUR = "Kq3xJoueurDeTest0123456789ab";
const texte = new TextEncoder();

async function signer(corps, secret = SECRET, t = Math.floor(Date.now() / 1000)) {
  const cle = await crypto.subtle.importKey("raw", texte.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const octets = new Uint8Array(await crypto.subtle.sign("HMAC", cle, texte.encode(`${t}.${corps}`)));
  return `t=${t},v1=${[...octets].map((o) => o.toString(16).padStart(2, "0")).join("")}`;
}

const evenement = (objet = {}, champs = {}) => ({
  id: "evt_1",
  type: "checkout.session.completed",
  livemode: true,
  created: 1794830001,
  data: {
    object: {
      id: "cs_live_a1B2",
      payment_status: "paid",
      client_reference_id: JOUEUR,
      metadata: { collection: "chaines-infernales" },
      payment_link: "plink_1",
      amount_total: 299,
      currency: "eur",
      created: 1794830000,
      consent: { terms_of_service: "accepted" },
      ...objet,
    },
  },
  ...champs,
});

/** Un compte de service de fantaisie, avec une vraie clé RSA pour signer l'assertion. */
async function compteDeService() {
  const paire = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["sign", "verify"],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", paire.privateKey));
  const lignes = btoa(String.fromCharCode(...der)).replace(/(.{64})/g, "$1\n");
  return {
    publique: paire.publicKey,
    compte: {
      project_id: "demo-thalazur",
      client_email: "boutique-worker@demo-thalazur.iam.gserviceaccount.com",
      private_key: `-----BEGIN PRIVATE KEY-----\n${lignes}\n-----END PRIVATE KEY-----\n`,
    },
  };
}

/** Remplace le réseau : note les appels, répond comme Google (ou en panne). */
function fauxReseau({ firestore = 200 } = {}) {
  const appels = [];
  vi.stubGlobal("fetch", vi.fn(async (adresse, options = {}) => {
    appels.push({ adresse: String(adresse), options });
    if (String(adresse).startsWith("https://oauth2.googleapis.com/")) {
      return new Response(JSON.stringify({ access_token: "jeton-essai", expires_in: 3600 }), { status: 200 });
    }
    return new Response("{}", { status: firestore });
  }));
  return appels;
}

afterEach(() => {
  vi.unstubAllGlobals();
  oublierJeton();
});

describe("catalogue des collections", () => {
  test("les clés servent de métadonnée et de nom de champ : minuscules, chiffres, traits d'union", () => {
    for (const cle of Object.keys(COLLECTIONS)) expect(cle).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  test("une propriété héritée n'est pas une collection", () => {
    expect(estCollection("chaines-infernales")).toBe(true);
    expect(estCollection("constructor")).toBe(false);
    expect(estCollection(undefined)).toBe(false);
  });

  test("chaque collection a un prix, et ses liens sont bien ceux de Stripe", () => {
    for (const { prix, lien, lienTest } of Object.values(COLLECTIONS)) {
      expect(Number.isInteger(prix) && prix > 0).toBe(true);
      if (lien) expect(lien).toMatch(/^https:\/\/buy\.stripe\.com\/(?!test_)[A-Za-z0-9]+$/);
      if (lienTest) expect(lienTest).toMatch(/^https:\/\/buy\.stripe\.com\/test_[A-Za-z0-9]+$/);
    }
  });

  test("la boutique n'ouvre que par l'interrupteur, et jamais sans lien réel", () => {
    expect(boutiqueOuverte()).toBe(EN_VENTE && Object.values(COLLECTIONS).some((c) => c.lien));
    if (EN_VENTE) for (const { lien } of Object.values(COLLECTIONS)) expect(lien).toBeTruthy();
  });
});

describe("signature de Stripe", () => {
  const corps = JSON.stringify(evenement());

  test("un envoi signé avec le bon secret passe", async () => {
    expect(await signatureValide(corps, await signer(corps), [SECRET])).toBe(true);
  });

  test("le second secret (test ou réel) vaut aussi, un secret absent ne compte pas", async () => {
    expect(await signatureValide(corps, await signer(corps), [undefined, SECRET])).toBe(true);
    expect(await signatureValide(corps, await signer(corps), [undefined, ""])).toBe(false);
  });

  test("un autre secret, un corps retouché ou un en-tête absent sont refusés", async () => {
    expect(await signatureValide(corps, await signer(corps, "whsec_autre"), [SECRET])).toBe(false);
    expect(await signatureValide(corps.replace("chaines-infernales", "salamangre"), await signer(corps), [SECRET])).toBe(false);
    expect(await signatureValide(corps, null, [SECRET])).toBe(false);
    expect(await signatureValide(corps, "t=abc,v1=00", [SECRET])).toBe(false);
  });

  test("un envoi vieux de plus de cinq minutes ne se rejoue pas", async () => {
    const hier = Math.floor(Date.now() / 1000) - 301;
    expect(await signatureValide(corps, await signer(corps, SECRET, hier), [SECRET])).toBe(false);
  });
});

describe("décision", () => {
  test("paiement confirmé, joueur et collection connus : on livre", () => {
    const achat = lireAchat(evenement());
    expect(achat).toMatchObject({ suite: "livrer", uid: JOUEUR, collection: "chaines-infernales" });
    expect(achat.fiche).toEqual({
      session: "cs_live_a1B2", lien: "plink_1", date: new Date(1794830000000),
      montant: 299, devise: "eur", reel: true, cgv: true,
    });
  });

  test("un moyen de paiement différé est livré à sa confirmation, pas avant", () => {
    expect(lireAchat(evenement({ payment_status: "unpaid" })).suite).toBe("ignorer");
    expect(lireAchat(evenement({}, { type: "checkout.session.async_payment_succeeded" })).suite).toBe("livrer");
  });

  test("les autres événements sont sans suite", () => {
    expect(lireAchat(evenement({}, { type: "charge.refunded" })).suite).toBe("ignorer");
    expect(lireAchat(null).suite).toBe("ignorer");
  });

  test("un paiement de test n'est livré qu'à un compte testeur", () => {
    const essai = evenement({ id: "cs_test_1" }, { livemode: false });
    expect(lireAchat(essai).suite).toBe("ignorer");
    expect(lireAchat(essai, ["unAutre0123"]).suite).toBe("ignorer");
    expect(lireAchat(essai, [JOUEUR])).toMatchObject({ suite: "livrer", fiche: { reel: false } });
  });

  test("un paiement réel sans compte ou sans collection connue est signalé, pas perdu", () => {
    const sansCompte = lireAchat(evenement({ client_reference_id: null }));
    expect(sansCompte).toMatchObject({ suite: "signaler", raison: "paiement sans compte de joueur" });
    const cheminPiege = lireAchat(evenement({ client_reference_id: "../joueurs/alice" }));
    expect(cheminPiege.suite).toBe("signaler");
    const inconnue = lireAchat(evenement({ metadata: { collection: "constructor" } }));
    expect(inconnue).toMatchObject({ suite: "signaler", raison: "collection inconnue" });
    expect(lireAchat(evenement({ metadata: {} })).suite).toBe("signaler");
  });

  test("la case des conditions de vente non cochée se voit dans la fiche", () => {
    expect(lireAchat(evenement({ consent: null })).fiche.cgv).toBe(false);
  });
});

describe("écriture dans Firestore", () => {
  test("les valeurs prennent le format typé de l'API", () => {
    expect(valeur({ a: "x", n: 3, v: true, rien: null, d: new Date(0), m: { b: "y" } })).toEqual({
      mapValue: { fields: {
        a: { stringValue: "x" }, n: { integerValue: "3" }, v: { booleanValue: true }, rien: { nullValue: null },
        d: { timestampValue: "1970-01-01T00:00:00.000Z" }, m: { mapValue: { fields: { b: { stringValue: "y" } } } },
      } },
    });
  });

  test("l'assertion est signée par la clé du compte, et le jeton sert deux fois", async () => {
    const { compte, publique } = await compteDeService();
    const appels = fauxReseau();
    await ecrire(compte, "achats/abc", { maj: new Date(0) }, ["maj"]);
    await ecrire(compte, "achats/abc", { maj: new Date(0) }, ["maj"]);

    const jetons = appels.filter((a) => a.adresse.includes("oauth2"));
    expect(jetons).toHaveLength(1);
    const [enTete, charge, signature] = new URLSearchParams(jetons[0].options.body).get("assertion").split(".");
    const octets = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    expect(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publique, octets(signature), texte.encode(`${enTete}.${charge}`))).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(octets(charge)))).toMatchObject({
      iss: compte.client_email, scope: "https://www.googleapis.com/auth/datastore",
    });

    const ecritures = appels.filter((a) => a.adresse.includes("firestore"));
    expect(ecritures).toHaveLength(2);
    expect(ecritures[0].options.headers.authorization).toBe("Bearer jeton-essai");
  });

  test("une écriture refusée lève une erreur", async () => {
    const { compte } = await compteDeService();
    fauxReseau({ firestore: 503 });
    await expect(ecrire(compte, "achats/abc", { maj: new Date(0) })).rejects.toThrow(/503/);
  });
});

describe("le serveur, de bout en bout", () => {
  async function appeler(corps, { signature, env = {}, methode = "POST", chemin = "/stripe" } = {}) {
    const { compte } = await compteDeService();
    return serveur.fetch(
      new Request(`https://boutique.exemple${chemin}`, {
        method: methode,
        headers: signature === null ? {} : { "stripe-signature": signature ?? (await signer(corps)) },
        body: methode === "POST" ? corps : undefined,
      }),
      { STRIPE_WEBHOOK_SECRET: SECRET, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(compte), TESTEURS: "", ...env },
    );
  }

  test("un paiement réel est livré dans achats/{uid}, sans toucher aux autres collections", async () => {
    const appels = fauxReseau();
    const reponse = await appeler(JSON.stringify(evenement()));
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toBe("Livré");

    const [ecriture] = appels.filter((a) => a.adresse.includes("firestore"));
    expect(ecriture.options.method).toBe("PATCH");
    expect(ecriture.adresse).toContain(`/projects/demo-thalazur/databases/(default)/documents/achats/${JOUEUR}?`);
    expect(ecriture.adresse).toContain(`updateMask.fieldPaths=${encodeURIComponent("collections.`chaines-infernales`")}`);
    expect(ecriture.adresse).toContain("updateMask.fieldPaths=maj");
    const champs = JSON.parse(ecriture.options.body).fields;
    expect(Object.keys(champs.collections.mapValue.fields)).toEqual(["chaines-infernales"]);
    expect(champs.collections.mapValue.fields["chaines-infernales"].mapValue.fields).toMatchObject({
      session: { stringValue: "cs_live_a1B2" }, montant: { integerValue: "299" },
      reel: { booleanValue: true }, cgv: { booleanValue: true },
    });
  });

  test("l'envoi rejoué par Stripe réécrit la même fiche : pas de double livraison", async () => {
    const appels = fauxReseau();
    const corps = JSON.stringify(evenement());
    await appeler(corps);
    await appeler(corps);
    const fiches = appels.filter((a) => a.adresse.includes("/documents/achats/"))
      .map((a) => JSON.parse(a.options.body).fields.collections);
    expect(fiches).toHaveLength(2);
    expect(fiches[1]).toEqual(fiches[0]);
  });

  test("signature fausse ou absente : 400, et rien n'est écrit", async () => {
    const appels = fauxReseau();
    const corps = JSON.stringify(evenement());
    expect((await appeler(corps, { signature: await signer(corps, "whsec_autre") })).status).toBe(400);
    expect((await appeler(corps, { signature: null })).status).toBe(400);
    expect(appels).toHaveLength(0);
  });

  test("un paiement de test n'est livré qu'au testeur déclaré", async () => {
    const appels = fauxReseau();
    const corps = JSON.stringify(evenement({ id: "cs_test_1" }, { livemode: false }));
    const signature = await signer(corps, "whsec_test");
    const env = { STRIPE_WEBHOOK_SECRET_TEST: "whsec_test" };
    expect(await (await appeler(corps, { signature, env })).text()).toMatch(/^Sans suite/);
    expect(appels).toHaveLength(0);
    expect(await (await appeler(corps, { signature, env: { ...env, TESTEURS: ` autre0123 , ${JOUEUR} ` } })).text()).toBe("Livré");
  });

  test("un paiement sans compte est noté à part, pour être traité à la main", async () => {
    const appels = fauxReseau();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const reponse = await appeler(JSON.stringify(evenement({ client_reference_id: null })));
    expect(await reponse.text()).toBe("Signalé");
    const [ecriture] = appels.filter((a) => a.adresse.includes("firestore"));
    expect(ecriture.adresse).toMatch(/\/documents\/achatsSansCompte\/cs_live_a1B2$/);
    expect(JSON.parse(ecriture.options.body).fields.raison).toEqual({ stringValue: "paiement sans compte de joueur" });
  });

  test("écriture en panne : 500, pour que Stripe renvoie l'événement", async () => {
    fauxReseau({ firestore: 503 });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await appeler(JSON.stringify(evenement()))).status).toBe(500);
  });

  test("toute autre adresse ou méthode est refusée", async () => {
    fauxReseau();
    expect((await appeler("", { chemin: "/" })).status).toBe(404);
    expect((await appeler("", { methode: "GET" })).status).toBe(405);
  });
});

/* ── La confirmation de commande et la rétractation (27/11/2026) ─────────── */

/** Un Firestore en mémoire derrière l'API REST, et Brevo qui note ses envois. */
function fauxServices({ brevo = 201 } = {}) {
  const docs = new Map(), envois = [];
  vi.stubGlobal("fetch", vi.fn(async (adresse, options = {}) => {
    const a = String(adresse);
    if (a.startsWith("https://oauth2.googleapis.com/")) return new Response(JSON.stringify({ access_token: "j", expires_in: 3600 }));
    if (a.startsWith("https://api.brevo.com/")) { envois.push(JSON.parse(options.body)); return new Response("{}", { status: brevo }); }
    if (a.startsWith("https://thalazur.io/")) return new Response("<html>CGV</html>");
    const chemin = decodeURIComponent(a.split("/documents/")[1].split("?")[0]);
    if (options.method === "PATCH") {
      const champs = JSON.parse(options.body).fields;
      docs.set(chemin, { ...(a.includes("updateMask") ? docs.get(chemin) : {}), ...champs });
      return new Response("{}");
    }
    return docs.has(chemin) ? new Response(JSON.stringify({ fields: docs.get(chemin) })) : new Response("{}", { status: 404 });
  }));
  return { docs, envois };
}

describe("confirmation de commande", () => {
  async function payer(env = {}, objet = {}) {
    const { compte } = await compteDeService();
    const corps = JSON.stringify(evenement({ customer_details: { email: "lea@exemple.fr", name: "Léa" }, ...objet }));
    return serveur.fetch(new Request("https://boutique.exemple/stripe", { method: "POST", headers: { "stripe-signature": await signer(corps) }, body: corps }),
      { STRIPE_WEBHOOK_SECRET: SECRET, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(compte), BREVO_API_KEY: "cle", ...env });
  }

  test("le numéro de commande vient de la référence de Stripe", () => {
    expect(numeroDeCommande("cs_live_a1B2c3D4e5F6g7")).toBe("TH-C3D4E5F6G7");
    expect(numeroDeCommande("")).toBeNull();
  });

  test("livrée, la commande est notée à part et confirmée une seule fois, CGV jointes", async () => {
    const { docs, envois } = fauxServices();
    expect(await (await payer()).text()).toBe("Livré");
    const numero = numeroDeCommande("cs_live_a1B2");
    const commande = docs.get(`commandes/${numero}`);
    expect(commande.courrielAcheteur).toEqual({ stringValue: "lea@exemple.fr" });
    expect(commande.courriel).toEqual({ stringValue: "envoye" });
    expect(JSON.stringify(docs.get(`achats/${JOUEUR}`))).not.toContain("lea@exemple.fr");
    expect(envois).toHaveLength(1);
    expect(envois[0].to).toEqual([{ email: "lea@exemple.fr", name: "Léa" }]);
    expect(envois[0].textContent).toContain(CONSENTEMENT.site);
    expect(envois[0].textContent).toContain(`/renoncer?commande=${numero}`);
    expect(envois[0].attachment[0].name).toBe("conditions-de-vente.html");
    await payer();
    expect(envois).toHaveLength(1);
  });

  test("Brevo en panne : livré quand même, la commande garde la trace de l'échec", async () => {
    const { docs } = fauxServices({ brevo: 500 });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await (await payer()).text()).toBe("Livré");
    expect(docs.get(`commandes/${numeroDeCommande("cs_live_a1B2")}`).courriel).toEqual({ stringValue: "echec" });
  });

  test("les textes : prix, date de Paris, renonciation mot pour mot", () => {
    expect(euros(299)).toBe("2,99 €");
    expect(dateParis(new Date("2026-12-01T08:05:00Z"))).toBe("01/12/2026 à 09:05");
    const m = confirmation({ numero: "TH-X", collection: "salamangre", montant: 299, date: new Date("2026-12-01T08:05:00Z"), nom: "<b>" }, "https://s/renoncer");
    expect(m.sujet).toBe("Votre achat : Famille Salamangre (commande TH-X)");
    expect(m.html).not.toContain("<b><");
    expect(m.html).toContain("&lt;b&gt;");
    expect(accuseRetractation({ date: new Date("2026-12-02T10:00:00Z"), courriel: "a@b.fr" }, { numero: "TH-X", collection: "salamangre" }).texte).toContain("02/12/2026 à 11:00");
  });
});

describe("renoncer au contrat", () => {
  async function declarer(champs, env = {}) {
    const { compte } = await compteDeService();
    return serveur.fetch(new Request("https://boutique.exemple/renoncer", { method: "POST", body: new URLSearchParams(champs) }),
      { FIREBASE_SERVICE_ACCOUNT: JSON.stringify(compte), BREVO_API_KEY: "cle", ...env });
  }
  const commande = (docs) => docs.set("commandes/TH-ABCDEF1234", {
    numero: { stringValue: "TH-ABCDEF1234" }, collection: { stringValue: "salamangre" }, uid: { stringValue: JOUEUR },
    courrielAcheteur: { stringValue: "Lea@Exemple.fr" }, date: { timestampValue: "2026-12-01T08:00:00Z" }, reel: { booleanValue: true },
  });

  test("le formulaire s'affiche, prérempli par le lien de l'e-mail", async () => {
    fauxServices();
    const r = await serveur.fetch(new Request("https://boutique.exemple/renoncer?commande=TH-ABCDEF1234"), {});
    expect(r.headers.get("content-type")).toContain("text/html");
    const html = await r.text();
    expect(html).toContain('value="TH-ABCDEF1234"');
    expect(html).toContain("Confirmer la rétractation");
  });

  test("commande et adresse concordantes : déclaration notée, accusé à l'acheteur, alerte au vendeur", async () => {
    const { docs, envois } = fauxServices();
    commande(docs);
    const html = await (await declarer({ commande: "th-abcdef1234", courriel: "lea@exemple.fr", nom: "Léa" })).text();
    expect(html).toContain("Rétractation reçue");
    expect(docs.get("retractations/TH-ABCDEF1234").courriel).toEqual({ stringValue: "lea@exemple.fr" });
    expect(envois.map((e) => e.to[0].email)).toEqual(["lea@exemple.fr", "contact@thalazur.io"]);
    expect(envois[1].replyTo).toEqual({ email: "lea@exemple.fr" });
    // Une seconde déclaration ne renvoie rien.
    expect(await (await declarer({ commande: "TH-ABCDEF1234", courriel: "lea@exemple.fr" })).text()).toContain("déjà été reçue");
    expect(envois).toHaveLength(2);
  });

  test("une autre adresse, un numéro inconnu ou le champ piège : rien n'est envoyé", async () => {
    const { docs, envois } = fauxServices();
    commande(docs);
    expect(await (await declarer({ commande: "TH-ABCDEF1234", courriel: "autre@exemple.fr" })).text()).toContain("Nous ne trouvons pas");
    expect(await (await declarer({ commande: "TH-0000000000", courriel: "lea@exemple.fr" })).text()).toContain("Nous ne trouvons pas");
    await declarer({ commande: "TH-ABCDEF1234", courriel: "lea@exemple.fr", site: "spam" });
    expect(envois).toHaveLength(0);
    expect(docs.has("retractations/TH-ABCDEF1234")).toBe(false);
  });
});

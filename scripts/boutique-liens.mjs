/**
 * Contrôle et réglage des liens de paiement de la boutique.
 *
 * Les liens se créent à la main dans Stripe, une fois dans l'environnement de
 * test et une fois en réel. Ce script relit ceux qui sont actifs, vérifie
 * qu'ils portent les réglages attendus (docs/conception/boutique-collections.md)
 * et pose le texte de la case des conditions de vente, qui se règle par l'API
 * (`custom_text.terms_of_service_acceptance`).
 *
 *   npm run boutique:liens                             contrôle, sans rien changer
 *   node scripts/boutique-liens.mjs --regler           pose le texte de la case, en test
 *   node scripts/boutique-liens.mjs --regler --reel    même chose sur les liens réels
 *
 *   node scripts/boutique-liens.mjs --regler --retour=https://thalazur-tcg--boutique-xxxx.web.app
 *     liens de test seulement : renvoie l'acheteur, après le paiement, vers
 *     la version d'essai (npm run recette:boutique) au lieu de thalazur.io.
 *     Sans cette option, --regler remet le retour vers thalazur.io.
 *
 * (Les options se passent par `node` : sous PowerShell, `npm run … -- --regler`
 * perd son séparateur et l'option n'arrive pas jusqu'au script.)
 *
 * Le script demande une clé de Stripe, saisie masquée, et ne la garde nulle
 * part : ni fichier, ni historique du terminal. En test, la clé secrète de
 * l'environnement (« sk_test_… ») convient. En réel, créer une clé limitée
 * (« rk_live_… ») avec le seul droit d'écriture sur les liens de paiement, et
 * la supprimer après usage. Aucune clé ne va dans le dépôt.
 */
import { pathToFileURL } from "node:url";
import { COLLECTIONS, CONSENTEMENT, RETOUR, estCollection, retourVers } from "../src/config/boutique.js";

const API = "https://api.stripe.com/v1";

const euros = (centimes, devise = "eur") =>
  (centimes / 100).toLocaleString("fr-FR", { style: "currency", currency: String(devise).toUpperCase() });

/**
 * L'origine passée par `--retour=…` : une adresse https, réduite à son
 * origine. `null` si elle manque ou ne convient pas.
 */
export function origineRetour(texte) {
  try {
    const u = new URL(texte);
    return u.protocol === "https:" ? u.origin : null;
  } catch { return null; }
}

/** La nature d'une clé de Stripe, ou `null` si ce n'en est pas une qui convient. */
export function natureCle(cle) {
  const trouve = /^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/.exec(cle ?? "");
  return trouve ? { reel: trouve[2] === "live", limitee: trouve[1] === "rk" } : null;
}

/**
 * Les écarts d'un lien avec ce que la boutique attend, sans réseau.
 * `articles` est la liste des articles du lien, ou `null` si la clé ne donne
 * pas le droit de la lire.
 *  - `ecarts` : à corriger à la main dans Stripe ;
 *  - `remarques` : ce qui n'a pas pu être vérifié ;
 *  - `texteAPoser` : le texte de la case n'est pas le nôtre (le script le pose).
 */
export function controlerLien(lien, articles, retour = RETOUR) {
  const ecarts = [];
  const remarques = [];
  const collection = lien.metadata?.collection;

  if (!collection) ecarts.push("métadonnée « collection » absente");
  else if (!estCollection(collection)) ecarts.push(`métadonnée « collection » inconnue : ${collection}`);

  if (lien.consent_collection?.terms_of_service !== "required") ecarts.push("case des conditions de vente non exigée");
  const retourAPoser = lien.after_completion?.type !== "redirect" || lien.after_completion.redirect?.url !== retour;
  if (retourAPoser) ecarts.push(`retour après paiement différent de ${retour}`);
  if (lien.allow_promotion_codes) ecarts.push("codes promotionnels acceptés");
  if (lien.automatic_tax?.enabled) ecarts.push("calcul automatique de la taxe activé");
  if (lien.phone_number_collection?.enabled) ecarts.push("numéro de téléphone demandé");
  if (lien.shipping_address_collection) ecarts.push("adresse de livraison demandée");
  if (lien.billing_address_collection === "required") ecarts.push("adresse de facturation exigée");
  if (lien.custom_fields?.length) ecarts.push("champ supplémentaire demandé à l'acheteur");

  if (articles === null) {
    remarques.push("prix et quantité non vérifiés (la clé ne permet pas de lire les articles)");
  } else if (articles.length !== 1) {
    ecarts.push(`${articles.length} articles au lieu d'un seul`);
  } else {
    const [article] = articles;
    const attendu = estCollection(collection) ? COLLECTIONS[collection].prix : null;
    const montant = article.price?.unit_amount;
    const devise = article.price?.currency;
    if (article.quantity !== 1) ecarts.push(`quantité de ${article.quantity} au lieu de 1`);
    if (article.adjustable_quantity?.enabled) ecarts.push("quantité modifiable par l'acheteur");
    if (devise !== "eur") ecarts.push(`prix en ${String(devise).toUpperCase()} au lieu d'euros`);
    else if (attendu !== null && montant !== attendu) ecarts.push(`prix de ${euros(montant)} au lieu de ${euros(attendu)}`);
  }

  return {
    collection: estCollection(collection) ? collection : null,
    ecarts,
    remarques,
    texteAPoser: lien.custom_text?.terms_of_service_acceptance?.message !== CONSENTEMENT.stripe,
    retourAPoser,
  };
}

/**
 * Le bilan par collection : chacune doit avoir un lien actif, et un seul.
 * `controles` : liste de `{ lien, controle }`. Le champ comparé au catalogue
 * est `lien` en réel, `lienTest` en test.
 */
export function bilan(controles, reel) {
  const champ = reel ? "lien" : "lienTest";
  const collections = Object.entries(COLLECTIONS).map(([cle, fiche]) => {
    const trouves = controles.filter((c) => c.controle.collection === cle);
    const alertes = [];
    if (!trouves.length) alertes.push("aucun lien actif");
    if (trouves.length > 1) alertes.push(`${trouves.length} liens actifs : n'en garder qu'un`);
    if (trouves.length === 1) {
      const adresse = trouves[0].lien.url;
      if (!fiche[champ]) alertes.push(`à reporter dans le catalogue (${champ})`);
      else if (fiche[champ] !== adresse) alertes.push(`le catalogue (${champ}) pointe ailleurs : ${fiche[champ]}`);
    }
    return { cle, nom: fiche.nom, trouves, alertes };
  });
  const orphelins = controles.filter((c) => !c.controle.collection);
  const conforme =
    !orphelins.length &&
    collections.every((c) => !c.alertes.length && c.trouves[0].controle.ecarts.length === 0 && !c.trouves[0].controle.texteAPoser);
  return { collections, orphelins, conforme };
}

// --- Le réseau et le terminal ---------------------------------------------

async function appel(cle, chemin, corps) {
  const reponse = await fetch(`${API}${chemin}`, {
    method: corps ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${cle}`,
      ...(corps ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: corps ? new URLSearchParams(corps).toString() : undefined,
  });
  const json = await reponse.json().catch(() => ({}));
  if (!reponse.ok) {
    const erreur = new Error(json.error?.message || `Stripe a répondu ${reponse.status}`);
    erreur.statut = reponse.status;
    throw erreur;
  }
  return json;
}

async function liensActifs(cle) {
  const liens = [];
  let apres = null;
  do {
    const page = await appel(cle, `/payment_links?active=true&limit=100${apres ? `&starting_after=${apres}` : ""}`);
    liens.push(...page.data);
    apres = page.has_more ? page.data.at(-1)?.id : null;
  } while (apres);
  return liens;
}

/** Les articles d'un lien, ou `null` si la clé n'a pas le droit de les lire. */
async function articlesDe(cle, lien) {
  try {
    return (await appel(cle, `/payment_links/${lien.id}/line_items?limit=10`)).data;
  } catch (erreur) {
    if (erreur.statut === 401 || erreur.statut === 403) return null;
    throw erreur;
  }
}

/** Lit une ligne au clavier sans l'afficher. */
function saisieMasquee(invite) {
  return new Promise((resoudre, rejeter) => {
    const entree = process.stdin;
    if (!entree.isTTY) {
      rejeter(new Error("Pas de terminal pour saisir la clé : lancer la commande dans un terminal, ou définir STRIPE_CLE."));
      return;
    }
    process.stdout.write(invite);
    let saisie = "";
    const finir = () => {
      entree.setRawMode(false);
      entree.pause();
      entree.off("data", lire);
      process.stdout.write("\n");
    };
    function lire(bloc) {
      for (const caractere of bloc) {
        if (caractere === "\r" || caractere === "\n") {
          finir();
          resoudre(saisie.trim());
          return;
        }
        if (caractere === "\u0003") {
          finir();
          rejeter(new Error("Abandon."));
          return;
        }
        if (caractere === "\u007f" || caractere === "\b") saisie = saisie.slice(0, -1);
        else if (caractere >= " ") saisie += caractere;
      }
    }
    entree.setRawMode(true);
    entree.setEncoding("utf8");
    entree.resume();
    entree.on("data", lire);
  });
}

async function controler(cle, retour) {
  const liens = await liensActifs(cle);
  const controles = [];
  for (const lien of liens) controles.push({ lien, controle: controlerLien(lien, await articlesDe(cle, lien), retour) });
  return controles;
}

function afficher({ collections, orphelins }) {
  const detail = ({ lien, controle }) => {
    console.log(`  ${lien.url}`);
    console.log(`  ${lien.id}`);
    for (const ecart of controle.ecarts) console.log(`  À corriger dans Stripe : ${ecart}`);
    for (const remarque of controle.remarques) console.log(`  Remarque : ${remarque}`);
    console.log(`  Texte de la case : ${controle.texteAPoser ? "à poser" : "en place"}`);
  };
  for (const { cle, nom, trouves, alertes } of collections) {
    console.log(`\n${nom} (${cle})`);
    trouves.forEach(detail);
    for (const alerte of alertes) console.log(`  Attention : ${alerte}`);
  }
  if (orphelins.length) {
    console.log("\nLiens actifs sans collection connue");
    orphelins.forEach(detail);
  }
}

async function principal() {
  const regler = process.argv.includes("--regler");
  const cle = process.env.STRIPE_CLE?.trim() || (await saisieMasquee("Clé de Stripe (saisie masquée) : "));
  const nature = natureCle(cle);
  if (!nature) throw new Error("Ce n'est pas une clé secrète ou limitée de Stripe (« sk_… » ou « rk_… »).");
  if (regler && nature.reel && !process.argv.includes("--reel")) {
    throw new Error("Clé de l'environnement réel : ajouter --reel pour modifier les liens en production.");
  }

  const option = process.argv.find((a) => a.startsWith("--retour="));
  let retour = RETOUR;
  if (option) {
    const origine = origineRetour(option.slice("--retour=".length));
    if (!origine) throw new Error("--retour attend une adresse https, par exemple https://thalazur-tcg--boutique-xxxx.web.app");
    if (nature.reel) throw new Error("--retour ne sert qu'aux liens de test : les liens réels renvoient toujours vers thalazur.io.");
    retour = retourVers(origine);
  }

  let controles = await controler(cle, retour);
  console.log(`Stripe, environnement ${nature.reel ? "RÉEL" : "de test"} : ${controles.length} lien(s) actif(s)`);
  console.log(`Retour attendu après paiement : ${retour}`);

  if (regler) {
    let regles = 0;
    for (const { lien, controle } of controles) {
      const champs = {};
      // Stripe refuse ce texte tant que la case n'est pas exigée.
      if (controle.texteAPoser && lien.consent_collection?.terms_of_service === "required") {
        champs["custom_text[terms_of_service_acceptance][message]"] = CONSENTEMENT.stripe;
      }
      if (controle.retourAPoser && controle.collection) {
        champs["after_completion[type]"] = "redirect";
        champs["after_completion[redirect][url]"] = retour;
      }
      if (!Object.keys(champs).length) continue;
      await appel(cle, `/payment_links/${lien.id}`, champs);
      regles++;
    }
    console.log(`Lien(s) réglé(s) : ${regles}.`);
    if (regles) controles = await controler(cle, retour);
  }

  const resultat = bilan(controles, nature.reel);
  afficher(resultat);
  console.log(resultat.conforme ? "\nTout est conforme." : "\nIl reste des points à traiter (voir ci-dessus).");
  if (!resultat.conforme && !regler && controles.some((c) => c.controle.texteAPoser || c.controle.retourAPoser)) {
    console.log("Pour poser le texte de la case et le retour : node scripts/boutique-liens.mjs --regler");
  }
  process.exitCode = resultat.conforme ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((erreur) => {
    console.error(erreur.message);
    process.exitCode = 2;
  });
}

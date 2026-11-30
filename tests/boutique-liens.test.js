/** Le contrôle des liens de paiement (scripts/boutique-liens.mjs) et les textes de consentement. */
import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { bilan, controlerLien, natureCle, origineRetour } from "../scripts/boutique-liens.mjs";
import { COLLECTIONS, CONDITIONS, CONSENTEMENT, RETOUR, retourVers } from "../src/config/boutique.js";
import { LEGAL } from "../src/config/legal.js";

/** Un lien tel que Stripe le renvoie, réglé comme la boutique l'attend. */
const lien = (champs = {}) => ({
  id: "plink_1",
  url: "https://buy.stripe.com/test_abc",
  active: true,
  metadata: { collection: "salamangre" },
  consent_collection: { terms_of_service: "required" },
  after_completion: { type: "redirect", redirect: { url: RETOUR } },
  allow_promotion_codes: false,
  automatic_tax: { enabled: false },
  phone_number_collection: { enabled: false },
  shipping_address_collection: null,
  billing_address_collection: "auto",
  custom_fields: [],
  custom_text: { terms_of_service_acceptance: { message: CONSENTEMENT.stripe } },
  ...champs,
});
const article = (champs = {}) => ({ quantity: 1, price: { unit_amount: 299, currency: "eur" }, ...champs });

describe("textes de consentement", () => {
  test("la case de Stripe renvoie aux conditions de vente publiées", () => {
    expect(CONDITIONS).toBe(`https://${LEGAL.site}/conditions-de-vente.html`);
    expect(existsSync(new URL("../public/conditions-de-vente.html", import.meta.url))).toBe(true);
    expect(CONSENTEMENT.stripe).toContain(`[conditions de vente](${CONDITIONS})`);
    expect(RETOUR.startsWith(`https://${LEGAL.site}/`)).toBe(true);
  });

  test("les deux cases portent la demande de livraison immédiate et la perte du droit de rétractation", () => {
    for (const texte of [CONSENTEMENT.site, CONSENTEMENT.stripe]) {
      expect(texte).toMatch(/Je demande à recevoir la collection tout de suite/);
      expect(texte).toMatch(/je reconnais perdre mon droit de rétractation/);
      expect(texte).not.toContain("—");
    }
    // Stripe limite ce texte : on reste très en dessous.
    expect(CONSENTEMENT.stripe.length).toBeLessThanOrEqual(500);
  });
});

describe("nature d'une clé de Stripe", () => {
  test("clé secrète ou limitée, de test ou réelle", () => {
    expect(natureCle("sk_test_51AbCdEfGh")).toEqual({ reel: false, limitee: false });
    expect(natureCle("rk_live_51AbCdEfGh")).toEqual({ reel: true, limitee: true });
  });

  test("tout le reste est refusé", () => {
    for (const autre of ["pk_test_51AbCdEfGh", "whsec_abcdefgh", "sk_test_", "", undefined, " sk_test_51AbCdEfGh"]) {
      expect(natureCle(autre)).toBeNull();
    }
  });
});

describe("contrôle d'un lien", () => {
  test("un lien bien réglé n'a aucun écart", () => {
    expect(controlerLien(lien(), [article()])).toEqual({
      collection: "salamangre", ecarts: [], remarques: [], texteAPoser: false, retourAPoser: false,
    });
  });

  test("le texte de Stripe par défaut est à poser, sans être un écart", () => {
    const controle = controlerLien(lien({ custom_text: { terms_of_service_acceptance: null } }), [article()]);
    expect(controle.texteAPoser).toBe(true);
    expect(controle.ecarts).toEqual([]);
  });

  test("métadonnée absente ou inconnue : le lien n'est rattaché à aucune collection", () => {
    const sans = controlerLien(lien({ metadata: {} }), [article()]);
    expect(sans.collection).toBeNull();
    expect(sans.ecarts).toEqual(["métadonnée « collection » absente"]);
    const inconnue = controlerLien(lien({ metadata: { collection: "constructor" } }), [article()]);
    expect(inconnue.collection).toBeNull();
    expect(inconnue.ecarts[0]).toMatch(/inconnue : constructor/);
  });

  test.each([
    ["case des conditions non exigée", { consent_collection: { terms_of_service: "none" } }, /non exigée/],
    ["retour vers une autre adresse", { after_completion: { type: "redirect", redirect: { url: "https://thalazur.io/" } } }, /retour après paiement/],
    ["page de confirmation de Stripe", { after_completion: { type: "hosted_confirmation" } }, /retour après paiement/],
    ["codes promotionnels", { allow_promotion_codes: true }, /codes promotionnels/],
    ["taxe automatique", { automatic_tax: { enabled: true } }, /taxe/],
    ["téléphone demandé", { phone_number_collection: { enabled: true } }, /téléphone/],
    ["adresse de livraison", { shipping_address_collection: { allowed_countries: ["FR"] } }, /livraison/],
    ["adresse de facturation exigée", { billing_address_collection: "required" }, /facturation/],
    ["champ supplémentaire", { custom_fields: [{ key: "pseudo" }] }, /champ supplémentaire/],
  ])("%s", (_nom, champs, attendu) => {
    const { ecarts } = controlerLien(lien(champs), [article()]);
    expect(ecarts).toHaveLength(1);
    expect(ecarts[0]).toMatch(attendu);
  });

  test("prix, devise et quantité sont ceux du catalogue", () => {
    expect(COLLECTIONS.salamangre.prix).toBe(299);
    expect(controlerLien(lien(), [article({ price: { unit_amount: 399, currency: "eur" } })]).ecarts[0]).toMatch(/^prix de 3,99\s€ au lieu de 2,99\s€$/);
    expect(controlerLien(lien(), [article({ price: { unit_amount: 299, currency: "usd" } })]).ecarts[0]).toMatch(/USD/);
    expect(controlerLien(lien(), [article({ quantity: 2 })]).ecarts[0]).toMatch(/quantité de 2/);
    expect(controlerLien(lien(), [article({ adjustable_quantity: { enabled: true } })]).ecarts[0]).toMatch(/modifiable/);
    expect(controlerLien(lien(), [article(), article()]).ecarts[0]).toMatch(/2 articles/);
  });

  test("articles illisibles avec la clé : une remarque, pas un écart", () => {
    const controle = controlerLien(lien(), null);
    expect(controle.ecarts).toEqual([]);
    expect(controle.remarques).toHaveLength(1);
  });
});

describe("bilan par collection", () => {
  const controle = (cle, champs = {}) => {
    const l = lien({ id: `plink_${cle}`, url: `https://buy.stripe.com/test_${cle.replace(/-/g, "")}`, metadata: { collection: cle }, ...champs });
    return { lien: l, controle: controlerLien(l, [article()]) };
  };
  const tous = () => Object.keys(COLLECTIONS).map((cle) => controle(cle));

  test("chaque collection est rattachée à son lien", () => {
    const { collections, orphelins } = bilan(tous(), false);
    expect(collections.map((c) => c.cle)).toEqual(Object.keys(COLLECTIONS));
    expect(collections.every((c) => c.trouves.length === 1)).toBe(true);
    expect(orphelins).toEqual([]);
  });

  test("une collection sans lien, ou avec deux, est signalée", () => {
    const [premier, ...autres] = tous();
    expect(bilan(autres, false).collections[0].alertes).toEqual(["aucun lien actif"]);
    const double = bilan([premier, premier, ...autres], false);
    expect(double.collections[0].alertes[0]).toMatch(/2 liens actifs/);
    expect(double.conforme).toBe(false);
  });

  test("un lien sans collection connue est mis à part et empêche la conformité", () => {
    const { orphelins, conforme } = bilan([...tous(), controle("salamangre", { metadata: {} })], false);
    expect(orphelins).toHaveLength(1);
    expect(conforme).toBe(false);
  });

  test("le catalogue du site est comparé aux liens trouvés, dans le bon environnement", () => {
    for (const reel of [false, true]) {
      const champ = reel ? "lien" : "lienTest";
      const { collections, conforme } = bilan(tous(), reel);
      for (const c of collections) {
        const inscrit = COLLECTIONS[c.cle][champ];
        if (!inscrit) expect(c.alertes).toEqual([`à reporter dans le catalogue (${champ})`]);
        else if (inscrit !== c.trouves[0].lien.url) expect(c.alertes[0]).toMatch(/pointe ailleurs/);
        else expect(c.alertes).toEqual([]);
      }
      expect(conforme).toBe(collections.every((c) => !c.alertes.length));
    }
  });
});

describe("retour vers la version d'essai", () => {
  const ESSAI = "https://thalazur-tcg--boutique-ab12cd34.web.app";

  test("l'option donne une origine https, rien d'autre", () => {
    expect(origineRetour(`${ESSAI}/#/boutique`)).toBe(ESSAI);
    for (const autre of ["http://exemple.fr", "thalazur.io", "", "javascript:alert(1)"]) expect(origineRetour(autre)).toBeNull();
  });

  test("le lien est comparé au retour demandé, et l'écart se règle", () => {
    expect(RETOUR).toBe("https://thalazur.io/?achat={CHECKOUT_SESSION_ID}");
    const essai = retourVers(ESSAI);
    const versSite = controlerLien(lien(), [article()], essai);
    expect(versSite.retourAPoser).toBe(true);
    expect(versSite.ecarts[0]).toContain(essai);
    const versEssai = lien({ after_completion: { type: "redirect", redirect: { url: essai } } });
    expect(controlerLien(versEssai, [article()], essai).retourAPoser).toBe(false);
    expect(controlerLien(versEssai, [article()]).retourAPoser).toBe(true);
  });
});

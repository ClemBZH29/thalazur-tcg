import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { phaseDuBuild } from "./src/config/phases.js";

/**
 * Politique de sécurité du contenu (CSP), posée dans index.html au build.
 *
 * GitHub Pages ne permet pas d'ajouter des en-têtes HTTP : la balise <meta>
 * est le seul moyen. Elle n'est posée qu'au build, parce que le serveur de
 * développement de Vite injecte ses propres scripts en ligne.
 *
 * Chaque origine a sa raison :
 *   script-src   googletagmanager.com — le script Google Analytics (après accord)
 *                apis.google.com      — chargé par Firebase Auth pour la fenêtre de connexion
 *   connect-src  *.googleapis.com     — Firestore, Identity Toolkit, jetons, installations
 *                google-analytics.com — envoi des mesures (après accord)
 *   frame-src    le domaine d'authentification Firebase et accounts.google.com
 *   img-src      googleusercontent.com — la photo de profil Google
 *   img-src et connect-src : l'origine de VITE_PORTRAITS_BASE, quand les
 *                portraits sont servis ailleurs que par le site (images et
 *                inventaire.json, lu par fetch)
 *
 * Une origine qui manque se voit tout de suite : la console du navigateur
 * signale « Refused to … because it violates the Content Security Policy ».
 */
/** « https://images.thalazur.io » pour une base absolue ; rien pour une base
 *  relative, déjà couverte par 'self'. Une base mal formée fait échouer le
 *  build plutôt que de publier un site dont les images seraient bloquées. */
export function originePortraits(base) {
  if (!base || !/^https?:\/\//.test(base)) return "";
  return ` ${new URL(base).origin}`;
}

function csp(env) {
  const auth = env.VITE_FIREBASE_AUTH_DOMAIN ? `https://${env.VITE_FIREBASE_AUTH_DOMAIN}` : "";
  const portraits = originePortraits(env.VITE_PORTRAITS_BASE);
  const regles = [
    "default-src 'self'",
    "script-src 'self' https://www.googletagmanager.com https://apis.google.com",
    // Les attributs style={{…}} de React exigent 'unsafe-inline' pour les styles.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.googleusercontent.com https://*.google-analytics.com https://*.googletagmanager.com${portraits}`,
    "font-src 'self'",
    `connect-src 'self' https://*.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com${portraits}`,
    `frame-src ${auth} https://accounts.google.com`.replace("  ", " "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  return regles.join("; ");
}

/**
 * Budget du paquet d'entrée : ce que tout visiteur télécharge avant de voir
 * quoi que ce soit, quelle que soit la page. Garde-fou à cliquet, comme ceux
 * de tests/charte.test.js : le build échoue si le paquet le dépasse.
 *
 * Il pesait 624 Ko avant la 1.1.2, 525 Ko depuis que quatre pages se chargent
 * à la demande, 523 Ko depuis que l'ouverture des boosters fait de même
 * (03/12/2026 : il avait atteint 551 Ko et bloqué le déploiement). Dépassé ? Charger la nouveauté à la demande (`lazy`, comme
 * les pages de src/App.jsx) plutôt que relever le chiffre : le relever est
 * une décision, pas une retouche. Le paquet a maigri ? Baisser le chiffre.
 */
export const BUDGET_ENTREE_KO = 530;

function budgetPaquet() {
  return {
    name: "budget-paquet",
    apply: "build",
    generateBundle(_options, paquet) {
      for (const morceau of Object.values(paquet)) {
        if (morceau.type !== "chunk" || !morceau.isEntry) continue;
        const ko = Math.round(Buffer.byteLength(morceau.code) / 1000);
        if (ko > BUDGET_ENTREE_KO) {
          this.error(`Le paquet d'entrée pèse ${ko} Ko, pour un budget de ${BUDGET_ENTREE_KO} Ko `
            + "(BUDGET_ENTREE_KO, vite.config.js). Chargez à la demande ce qui vient d'être ajouté "
            + "(lazy, voir src/App.jsx) au lieu de relever le budget.");
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  /* La phase du site (bêta, page d'attente, ouvert) est résolue ici, une fois,
     et posée dans l'environnement avant que Vite ne lise les VITE_* : le site
     la reçoit comme une constante. Sans valeur explicite, elle suit la date
     (src/config/phases.js). */
  const fichier = loadEnv(mode, process.cwd(), "VITE_");
  /* Les tests tournent toujours en bêta (format 10), quelle que soit la phase
     publiée : l'historique des migrations s'y vérifie tel quel. Ceux du
     lancement passent en phase ouverte eux-mêmes (tests/lancement.test.js). */
  process.env.VITE_SITE_ETAT = mode === "test"
    ? "beta"
    : phaseDuBuild(process.env.VITE_SITE_ETAT || fichier.VITE_SITE_ETAT);
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const phase = process.env.VITE_SITE_ETAT;
  return {
    /* Les tests tournent dans des processus séparés, un par fichier en cours.
       Sans plafond, Vitest en lance autant que de cœurs : sur un poste chargé,
       Windows refusait la mémoire et les processus tombaient (18/11/2026).
       Quatre suffisent : la suite tient en une vingtaine de secondes. */
    test: { maxWorkers: 4 },
    plugins: [
      react(),
      budgetPaquet(),
      {
        // Lue par la page d'attente, qui relit index.html de temps en temps :
        // quand la version publiée n'est plus la sienne, elle recharge.
        name: "phase-du-site",
        transformIndexHtml: (html) => html.replace(
          /<meta charset="UTF-8" \/>/,
          `<meta charset="UTF-8" />\n    <meta name="phase-site" content="${phase}" />`
        ),
      },
      {
        name: "securite-en-tetes",
        apply: "build",
        transformIndexHtml: (html) => html.replace(
          /<meta charset="UTF-8" \/>/,
          `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${csp({ ...env, ...process.env })}" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />`
        ),
      },
    ],
    base: "./",
    resolve: {
      alias: {
        /* La racine montée par main.jsx. Pour la page d'attente seule, le jeu
           n'entre pas dans le paquet : rien à réveiller depuis la console. */
        "@racine": fileURLToPath(new URL(
          phase === "ferme" ? "./src/lancement/RacineAttente.jsx" : "./src/RacineJeu.jsx", import.meta.url)),
      },
    },
    build: {
      // Les SDK Firebase dépassent 500 Ko, mais ne se chargent qu'à la demande.
      chunkSizeWarningLimit: 700,
    },
  };
});

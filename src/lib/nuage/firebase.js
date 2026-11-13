/**
 * Accès à Firebase, chargé à la demande.
 *
 * Le SDK pèse plus lourd que tout le jeu. Un visiteur qui ne se connecte
 * jamais et refuse la mesure d'audience ne le télécharge jamais, et ne
 * contacte jamais Google. Le compte se charge au clic sur « Se connecter »,
 * ou au démarrage si ce navigateur a déjà une session ouverte ; la mesure
 * d'audience, seulement après accord (voir src/lib/mesure.js).
 *
 * La configuration vient des variables d'environnement `VITE_FIREBASE_*`,
 * lues au build (fichier `.env.local` en développement, variables du dépôt
 * dans GitHub Actions). Ces valeurs ne sont pas des secrets : elles figurent
 * dans le JavaScript servi à tout le monde. Ce qui protège les données, ce
 * sont les règles Firestore (`firestore.rules`).
 */

import { APERCU } from "../../config/apercu.js";

const env = import.meta.env;

export const CONFIG = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
};

/**
 * Sans configuration, le site reste entièrement local et le bouton se tait.
 * L'aperçu des testeurs aussi : ses parties sont dotées d'office et ne doivent
 * pas rejoindre un vrai compte (src/config/apercu.js).
 */
export const nuageConfigure = !APERCU && Boolean(CONFIG.apiKey && CONFIG.projectId && CONFIG.appId);

/** La mesure d'audience demande en plus l'identifiant Google Analytics. */
export const mesureConfiguree = nuageConfigure && Boolean(CONFIG.measurementId);

/** La marque de l'appareil : `{ uid, revision }` du compte qu'il suit. */
export const CLE_COMPTE = "brume-thalazur:compte";

/**
 * Cet appareil suit-il un compte ? Alors sa partie locale peut avoir du
 * retard sur celle du compte, et rien d'automatique (tirage des missions du
 * jour, retour des expéditions) ne doit s'y faire avant de l'avoir lue —
 * voir `compteLu` dans src/jeu/Jeu.jsx.
 */
export function compteSuivi() {
  if (!nuageConfigure) return false;
  try { return Boolean(localStorage.getItem(CLE_COMPTE)); } catch { return false; }
}

let promesseApp = null;
let promesse = null;

/**
 * L'application Firebase seule, sans service. Partagée par le compte et par
 * la mesure d'audience : chacun charge ensuite son propre module, et un
 * visiteur qui refuse la mesure sans se connecter n'en télécharge aucun.
 */
export function chargerApp() {
  if (!nuageConfigure) return Promise.reject(new Error("Firebase non configuré"));
  if (!promesseApp) {
    promesseApp = import("firebase/app")
      .then((m) => m.getApps()[0] || m.initializeApp(CONFIG))
      .catch((e) => { promesseApp = null; throw e; });
  }
  return promesseApp;
}

export function chargerFirebase() {
  if (!nuageConfigure) return Promise.reject(new Error("Firebase non configuré"));
  if (!promesse) {
    promesse = Promise.all([
      chargerApp(),
      // Par les deux fichiers de réexport, pas par le SDK entier : voir sdk-firestore.js.
      import("./sdk-auth.js"),
      import("./sdk-firestore.js"),
    ]).then(([appli, auth, fs]) => {
      const a = auth.getAuth(appli);
      a.languageCode = "fr";
      const db = fs.getFirestore(appli);
      return { auth: a, db, A: auth, F: fs };
    }).catch((e) => { promesse = null; throw e; });
  }
  return promesse;
}

/**
 * Ce navigateur garde-t-il une session Firebase ouverte ? Lu directement dans
 * la base IndexedDB où Firebase Auth la range, sans télécharger le SDK.
 *
 * Le site ne rétablissait la session qu'en présence de sa propre marque
 * (`brume-thalazur:compte`, posée à la première synchronisation). Qu'elle
 * manque — synchronisation interrompue, stockage local vidé à part — et le
 * joueur se retrouvait déconnecté alors que Firebase le connaissait encore.
 *
 * Ouvrir une base qui n'existe pas la créerait vide, et Firebase la trouverait
 * ensuite sans son magasin : l'ouverture est donc annulée dès qu'elle
 * déclencherait une création.
 */
export function sessionMemorisee() {
  if (!nuageConfigure || typeof indexedDB === "undefined") return Promise.resolve(false);
  return new Promise((resoudre) => {
    let req;
    try { req = indexedDB.open("firebaseLocalStorageDb"); } catch { resoudre(false); return; }
    req.onupgradeneeded = () => { req.transaction.abort(); };
    req.onerror = () => resoudre(false);
    req.onblocked = () => resoudre(false);
    req.onsuccess = () => {
      const db = req.result;
      try {
        if (!db.objectStoreNames.contains("firebaseLocalStorage")) { db.close(); resoudre(false); return; }
        const lecture = db.transaction("firebaseLocalStorage", "readonly")
          .objectStore("firebaseLocalStorage").getAllKeys();
        lecture.onsuccess = () => {
          db.close();
          resoudre((lecture.result || []).some((k) => String(k).startsWith("firebase:authUser:")));
        };
        lecture.onerror = () => { db.close(); resoudre(false); };
      } catch { db.close(); resoudre(false); }
    };
  });
}

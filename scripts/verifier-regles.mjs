/**
 * Vérification des règles Firestore contre l'émulateur, avant publication.
 *
 * Les règles ne se testent pas dans `npm test` : il faut l'émulateur
 * Firestore (Java). À lancer à la main, depuis le dossier du dépôt :
 *
 *   npm i --no-save firebase-tools @firebase/rules-unit-testing@5   (la 6 demande firebase 13)
 *   npx firebase-tools emulators:exec --only firestore --project demo-thalazur "node scripts/verifier-regles.mjs"
 *
 * Le projet « demo-… » est un projet fictif : rien ne touche à la production.
 * Chaque ligne affiche OK ou ÉCHEC ; le code de sortie vaut 1 au moindre échec.
 */
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-thalazur",
  firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});

const echeance = () => Timestamp.fromMillis(Date.now() + 1825 * 86400000);
const ligne = (champs = {}) => ({
  pseudo: "Siobhan", titre: "", score: 1200, extensions: { t: { pct: 12, irisees: 0 } },
  boosters: 30, strate: 4, succes: 3, premiers: {}, maj: serverTimestamp(), expire: echeance(),
  ...champs,
});

const alice = env.authenticatedContext("alice").firestore();
const bob = env.authenticatedContext("bob").firestore();
const anonyme = env.unauthenticatedContext().firestore();

let echecs = 0;
const verifier = async (nom, attendu, promesse) => {
  try {
    await (attendu ? assertSucceeds(promesse) : assertFails(promesse));
    console.log("OK    ", nom);
  } catch (e) {
    echecs++;
    console.log("ÉCHEC ", nom, "—", e.message);
  }
};

await verifier("écrire sa propre ligne", true, setDoc(doc(alice, "classement/alice"), ligne()));
await verifier("écrire la ligne d'un autre", false, setDoc(doc(bob, "classement/alice"), ligne()));
await verifier("champ inconnu (e-mail)", false, setDoc(doc(alice, "classement/alice"), ligne({ email: "x@y" })));
const colonnes = { renommee: 345, eclats: 120, ventes: 214, heures: 96, etage: 6, carte: { ext: "troupe-valeran", id: "219-hida", rainbow: false } };
await verifier("ligne avec les colonnes du 13/10/2026", true, setDoc(doc(alice, "classement/alice"), ligne(colonnes)));
await verifier("carte préférée retirée (null)", true, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, carte: null })));
await verifier("carte préférée avec un champ en trop", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, carte: { ...colonnes.carte, url: "https://x" } })));
await verifier("carte préférée cadrée", true, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, carte: { ...colonnes.carte, x: 40, y: 20, z: 160 } })));
await verifier("cadrage hors borne", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, carte: { ...colonnes.carte, x: 40, y: 20, z: 40 } })));
await verifier("renommée négative", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, renommee: -1 })));
await verifier("étage non entier", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, etage: 2.5 })));
// L'équipe du record (1.1.2).
const equipe = { etage: 42, gardiens: 42, autels: 6, jour: "2026-11-12",
  cartes: [{ ext: "troupe-valeran", id: "037-carlin-beren", niveau: 12, recrue: true }],
  source: { ext: "troupe-valeran", id: "119-triple-socle", niveau: 72, etoile: true }, reliques: [{ ext: "troupe-valeran", id: "004-pochon" }] };
await verifier("équipe du record", true, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, equipe })));
await verifier("équipe du record : sept cartes", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, equipe: { ...equipe, cartes: Array(7).fill(equipe.cartes[0]) } })));
await verifier("équipe du record : champ inconnu", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, equipe: { ...equipe, triche: 1 } })));
await verifier("colonne de la saison", true, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, saison: { id: "solstice-noir-2026", kobolds: 42 } })));
await verifier("colonne de la saison : compte négatif", false, setDoc(doc(alice, "classement/alice"), ligne({ ...colonnes, saison: { id: "solstice-noir-2026", kobolds: -1 } })));
await verifier("pseudo d'un caractère", false, setDoc(doc(alice, "classement/alice"), ligne({ pseudo: "a" })));
await verifier("pseudo de 25 caractères", false, setDoc(doc(alice, "classement/alice"), ligne({ pseudo: "x".repeat(25) })));
await verifier("score hors borne", false, setDoc(doc(alice, "classement/alice"), ligne({ score: 10001 })));
await verifier("score non entier", false, setDoc(doc(alice, "classement/alice"), ligne({ score: 12.5 })));
await verifier("horodatage fourni par l'appareil", false, setDoc(doc(alice, "classement/alice"), ligne({ maj: Timestamp.now() })));
await verifier("échéance trop courte", false, setDoc(doc(alice, "classement/alice"), ligne({ expire: Timestamp.now() })));
await verifier("lire le classement connecté", true, getDocs(collection(bob, "classement")));
await verifier("lire le classement sans compte", false, getDocs(collection(anonyme, "classement")));
await verifier("effacer la ligne d'un autre", false, deleteDoc(doc(bob, "classement/alice")));
await verifier("effacer sa propre ligne", true, deleteDoc(doc(alice, "classement/alice")));
await verifier("effacer sa ligne inexistante", true, deleteDoc(doc(bob, "classement/bob")));
await verifier("lire la partie d'un autre", false, getDocs(collection(bob, "joueurs")));

// Achats de la boutique : le serveur les écrit (ici, règles levées), le joueur les lit.
await env.withSecurityRulesDisabled(async (serveur) => {
  await setDoc(doc(serveur.firestore(), "achats/alice"), { collections: { salamangre: { reel: true } } });
  await setDoc(doc(serveur.firestore(), "achatsSansCompte/cs_1"), { raison: "paiement sans compte de joueur" });
});
await verifier("lire ses achats", true, getDoc(doc(alice, "achats/alice")));
await verifier("lire les achats d'un autre", false, getDoc(doc(bob, "achats/alice")));
await verifier("lire des achats sans compte", false, getDoc(doc(anonyme, "achats/alice")));
await verifier("s'offrir une collection", false, setDoc(doc(alice, "achats/alice"), { collections: { "voute-celeste": { reel: true } } }));
await verifier("se créer des achats", false, setDoc(doc(bob, "achats/bob"), { collections: { salamangre: { reel: true } } }));
await verifier("effacer les achats d'un autre", false, deleteDoc(doc(bob, "achats/alice")));
await verifier("effacer ses achats avec son compte", true, deleteDoc(doc(alice, "achats/alice")));
await verifier("lire les paiements non rattachés", false, getDoc(doc(alice, "achatsSansCompte/cs_1")));

// Bordure et typographie au classement : seulement d'une collection achetée.
await env.withSecurityRulesDisabled(async (serveur) => {
  await setDoc(doc(serveur.firestore(), "achats/alice"), { collections: { salamangre: { reel: true } } });
});
await verifier("porter la bordure d'une collection achetée", true,
  setDoc(doc(alice, "classement/alice"), ligne({ bordure: "salamangre", typo: "salamangre" })));
await verifier("porter la bordure d'une collection non achetée", false,
  setDoc(doc(alice, "classement/alice"), ligne({ bordure: "chaines-infernales" })));
await verifier("porter une typographie sans aucun achat", false,
  setDoc(doc(bob, "classement/bob"), ligne({ typo: "salamangre" })));
await verifier("porter la bordure d'un ensemble de saison", true,
  setDoc(doc(bob, "classement/bob"), ligne({ bordure: "solstice-noir", typo: "solstice-noir" })));
await verifier("porter une bordure inconnue", false, setDoc(doc(bob, "classement/bob"), ligne({ bordure: "solstice-blanc" })));
await verifier("retirer sa bordure (null)", true, setDoc(doc(alice, "classement/alice"), ligne({ bordure: null })));
await env.withSecurityRulesDisabled(async (serveur) => {
  await setDoc(doc(serveur.firestore(), "achats/bob"), { collections: { salamangre: { reel: false } } });
});
await verifier("porter la bordure d'un achat de test", false, setDoc(doc(bob, "classement/bob"), ligne({ bordure: "salamangre" })));

// La jauge de la chasse aux Kobolds (essai : écrite à toute date).
const jauge = (db, uid, n) => setDoc(doc(db, `communaute/essai-solstice-noir-2026/joueurs/${uid}`), { kobolds: n, maj: serverTimestamp() });
await verifier("ouvrir sa ligne de la jauge (40 d'avance)", true, jauge(alice, "alice", 40));
await verifier("monter trop vite", false, jauge(alice, "alice", 200));
await verifier("redescendre", false, jauge(alice, "alice", 10));
await verifier("écrire la ligne d'un autre", false, jauge(bob, "alice", 41));
await verifier("lire la jauge sans compte", true, getDoc(doc(env.unauthenticatedContext().firestore(), "communaute/essai-solstice-noir-2026/joueurs/alice")));
await verifier("écrire la vraie jauge avant la chasse", false,
  setDoc(doc(bob, "communaute/solstice-noir-2026/joueurs/bob"), { kobolds: 1, maj: serverTimestamp() }));

await env.cleanup();
console.log(echecs ? `\n${echecs} échec(s).` : "\nToutes les règles se comportent comme prévu.");
process.exit(echecs ? 1 : 0);

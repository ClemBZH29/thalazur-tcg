/**
 * Ce que le site utilise de Firestore, et rien d'autre.
 *
 * `import("firebase/firestore")` rendait le module entier : le paquet publié
 * portait tout le SDK (562 Ko), faute pour le compilateur de savoir ce qui
 * servait. En nommant ici les fonctions utilisées, il retire le reste
 * (443 Ko, mesuré le 13/11/2026).
 *
 * `Compte.jsx` les lit toujours par `F.xxx` : pour en utiliser une nouvelle,
 * l'ajouter à cette liste. tests/nuage-sdk.test.js échoue si on l'oublie —
 * sinon `F.xxx` vaudrait `undefined`, et l'erreur n'apparaîtrait qu'en jeu.
 */
export {
  Timestamp, collection, count, deleteDoc, doc, getAggregateFromServer, getDoc, getDocs, getFirestore, onSnapshot,
  runTransaction, serverTimestamp, setDoc, sum,
} from "firebase/firestore";

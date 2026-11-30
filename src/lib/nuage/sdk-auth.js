/**
 * Ce que le site utilise de Firebase Auth, et rien d'autre (129 Ko ramenés à
 * 71 Ko). Même principe et même garde que sdk-firestore.js : une fonction
 * lue par `A.xxx` dans `Compte.jsx` doit figurer ici.
 */
export {
  GoogleAuthProvider, deleteUser, getAuth, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut,
} from "firebase/auth";

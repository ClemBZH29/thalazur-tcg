# Boutique des collections (achats en euros)

Raisonnement de conception : ce que fait cette partie du site, et pourquoi elle le fait ainsi. Pour travailler sur le projet, voir le [README](../../README.md). À ne pas confondre avec la [boutique des boosters](boutique-et-tirage.md), qui se paie en pièces du jeu.

## Ce qui est vendu

Une **collection** réunit trois éléments décoratifs : un dos de carte, une bordure de classement et une typographie. Elle ne donne aucun avantage de jeu. Le catalogue tient dans `src/config/boutique.js` : la clé d'une collection (`salamangre`, `voute-celeste`, `chaines-infernales`) est aussi la métadonnée `collection` de son lien de paiement. Une collection sans lien n'est pas en vente, et le rayon ne s'affiche que s'il existe au moins un lien : la boutique s'ouvre en renseignant les liens, sans autre interrupteur.

Les conditions de vente sont dans `public/conditions-de-vente.html` (voir [comptes et confidentialité](comptes-et-confidentialite.md)).

## Le montage

```
Site (thalazur.io)                      Stripe                     worker/boutique              Firestore
  bouton « Acheter »  ── lien de paiement + UID du joueur ──▶ page de paiement
                                          paiement réussi ──▶ webhook signé ──▶ vérifie, puis écrit ──▶ achats/{uid}
  retour sur le site  ◀── redirection ───
  écoute achats/{uid} ◀───────────────────────────────────────────────────────────────────────────────
```

Quatre choix, et leurs raisons.

- **Des liens de paiement, un par collection.** Le site ouvre `https://buy.stripe.com/…?client_reference_id=<UID Firebase>` et n'appelle jamais l'API de Stripe. Aucune clé de Stripe n'existe, ni sur le site ni sur le serveur : il n'y a rien à voler qui permette d'encaisser ou de rembourser.
- **Un webhook pour livrer.** Le retour du joueur sur le site ne prouve rien (il peut fermer l'onglet après avoir payé, ou forger l'adresse de retour). C'est Stripe qui prévient le serveur, par un envoi signé.
- **L'achat vit hors de la sauvegarde.** La partie est écrite par le navigateur : n'importe qui peut s'y donner un dos. L'achat est dans `achats/{uid}`, que seul le serveur écrit. Il survit aux remises à zéro, suit le joueur sur ses appareils, et la bordure affichée au classement ne peut pas être usurpée.
- **Un Cloudflare Worker**, comme pour la boîte à idées. Pas de formule Firebase payante, pas de serveur à maintenir, et le site reste statique : il ne charge aucun script de Stripe, la CSP ne bouge pas.

## Le serveur (`worker/boutique`)

Une seule adresse, `POST /stripe`. Trois fichiers, chacun testable seul :

| Fichier | Rôle |
|---|---|
| `src/stripe.js` | Vérifie la signature de l'envoi (HMAC-SHA256 de « horodatage.corps »), et refuse un envoi vieux de plus de cinq minutes |
| `src/achat.js` | Décide quoi faire de l'événement, sans réseau ni horloge |
| `src/firestore.js` | Écrit dans Firestore par son API REST, au nom d'un compte de service (assertion signée, jeton d'une heure gardé en mémoire) |

La décision :

| Situation | Suite |
|---|---|
| Paiement confirmé, joueur et collection connus | **Livrer** : `achats/{uid}`, champ `collections.<clé>` |
| Paiement confirmé, mais sans UID de joueur ou avec une collection inconnue | **Signaler** : `achatsSansCompte/{session}`, à livrer ou rembourser à la main |
| Paiement de test (`livemode` faux) d'un compte absent de `TESTEURS` | Ignorer |
| Paiement pas encore confirmé, ou tout autre événement | Ignorer |

Deux événements sont écoutés : `checkout.session.completed` (paiement immédiat) et `checkout.session.async_payment_succeeded` (moyen de paiement à confirmation différée, si l'un d'eux était activé un jour). Dans les deux cas, seule une session « payée » est livrée.

**Rejouable.** L'écriture ne touche que le champ de la collection payée (masque de mise à jour) et y pose toujours la même fiche : Stripe peut renvoyer dix fois le même événement, la collection n'est livrée qu'une fois et les autres ne sont pas touchées.

**Réponses.** 200 quand l'envoi est traité ou sans suite, 400 si la signature est fausse, 500 si l'écriture a échoué : Stripe renvoie alors l'événement, pendant trois jours, jusqu'à obtenir 200.

La fiche d'un achat : `session` (identifiant Stripe), `lien`, `date`, `montant` en centimes, `devise`, `reel` (faux pour un paiement de test), `cgv` (la case des conditions de vente a été cochée sur la page de paiement : c'est la trace du consentement). Ni nom ni adresse e-mail : ils restent chez Stripe.

## Les règles Firestore

`achats/{uid}` : lecture et effacement par son propriétaire, aucune création ni modification depuis un navigateur. Le serveur passe par un compte de service (rôle « Utilisateur Cloud Datastore », et rien d'autre), donc au-dessus des règles. L'effacement est ouvert au joueur pour la suppression de son compte, qui emporte ses achats (droit à l'effacement, et conditions de vente). `achatsSansCompte` n'est lisible que depuis la console.

`scripts/verifier-regles.mjs` joue ces cas contre l'émulateur.

## Mise en place

Les secrets ne sont jamais dans le dépôt. Depuis le dossier du dépôt :

```
npx wrangler@4 login
npm run boutique:deployer                                  # donne l'adresse du serveur
npm run boutique:secret -- FIREBASE_SERVICE_ACCOUNT        # coller le contenu de la clé JSON
npm run boutique:secret -- TESTEURS                        # UID Firebase des testeurs, séparés par des virgules
npm run boutique:secret -- STRIPE_WEBHOOK_SECRET_TEST      # « whsec_… » du webhook de test
npm run boutique:secret -- STRIPE_WEBHOOK_SECRET           # « whsec_… » du webhook réel, à l'ouverture
npx firebase-tools deploy --only firestore:rules           # publie les règles : configuration de production
npm run boutique:journal                                   # suit les envois en direct
```

Dans Stripe, le webhook pointe sur `https://<adresse du serveur>/stripe` et n'écoute que les deux événements ci-dessus. Il en faut un en mode test et un en mode réel : chacun a son secret.

Chaque lien de paiement doit porter : la métadonnée `collection`, la case des conditions de vente exigée, la quantité fixée à 1, et la redirection vers `https://thalazur.io/?achat={CHECKOUT_SESSION_ID}`.

## Ce qui reste à construire

- Le rayon « Collections », l'écoute de `achats/{uid}` par le site, le choix du dos, de la bordure et de la typographie au profil, leur affichage au classement.
- La case de demande de livraison immédiate et de renonciation, avant le départ vers Stripe, et le texte de la case de Stripe (script des liens).
- L'e-mail envoyé à la livraison, qui confirme l'achat et la renonciation, et le lien « Renoncer au contrat ici » avec son accusé de réception : les deux demandent un service d'envoi d'e-mails, à choisir.
- Stripe dans la page Confidentialité, et le lien vers les conditions de vente au pied du site.

## Tests

`tests/boutique-worker.test.js` : signature (bon secret, mauvais secret, corps retouché, envoi périmé), décision (chaque ligne du tableau, dont un UID en forme de chemin), écriture (format typé, assertion vérifiée avec la clé publique, jeton réutilisé), et le serveur de bout en bout avec un faux réseau (livraison, envoi rejoué, signature fausse, paiement de test, paiement sans compte, panne de Firestore).

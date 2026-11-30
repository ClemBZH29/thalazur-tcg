# Boutique des collections (achats en euros)

Raisonnement de conception : ce que fait cette partie du site, et pourquoi elle le fait ainsi. Pour travailler sur le projet, voir le [README](../../README.md). À ne pas confondre avec la [boutique des boosters](boutique-et-tirage.md), qui se paie en pièces du jeu.

## Ce qui est vendu

Une **collection** réunit trois éléments décoratifs : un dos de carte, une bordure de classement et une typographie. Elle ne donne aucun avantage de jeu. Le catalogue tient dans `src/config/boutique.js` : la clé d'une collection (`salamangre`, `voute-celeste`, `chaines-infernales`) est aussi la métadonnée `collection` de son lien de paiement. Chaque collection y porte son prix (en centimes), son lien de paiement réel (`lien`) et celui de l'environnement de test de Stripe (`lienTest`, servi en développement seulement).

Le rayon ne s'affiche que si l'interrupteur `EN_VENTE` est vrai **et** qu'un lien réel existe. Les liens peuvent donc être créés, contrôlés et inscrits au catalogue bien avant l'ouverture : la boutique s'ouvre par une décision, pas parce qu'une adresse a été collée.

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

- **Des liens de paiement, un par collection.** Le site ouvre `https://buy.stripe.com/…?client_reference_id=<UID Firebase>` et n'appelle jamais l'API de Stripe. Aucune clé de Stripe n'est gardée, ni sur le site ni sur le serveur : il n'y a rien à voler qui permette d'encaisser ou de rembourser. Le seul usage d'une clé est ponctuel, au terminal, pour le script des liens (voir plus bas).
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

Chaque lien de paiement doit porter : la métadonnée `collection`, la case des conditions de vente exigée, la quantité fixée à 1, le prix du catalogue, et la redirection vers `https://thalazur.io/?achat={CHECKOUT_SESSION_ID}`. Il ne demande ni téléphone, ni adresse de livraison, ni code promotionnel, et ne calcule pas de taxe (franchise en base).

## Le consentement, et le script des liens

L'acheteur demande la livraison immédiate et reconnaît perdre son droit de rétractation (article L. 221-28, 13° du Code de la consommation) à deux reprises : par une case sur le site, avant le départ vers Stripe, puis par la case de la page de paiement. Les deux textes sont dans `CONSENTEMENT` (`src/config/boutique.js`), pour rester identiques à la lettre près ; celui de Stripe ajoute le lien vers les conditions de vente. L'acceptation de la seconde case est la trace gardée dans la fiche de l'achat (`cgv`).

Par défaut, la case de Stripe affiche un texte générique. Le nôtre se pose par l'API (`custom_text.terms_of_service_acceptance`), et les liens se créent à la main, deux fois (test et réel) : `scripts/boutique-liens.mjs` relit donc les liens actifs, compare chaque réglage à ce qui est attendu, vérifie que chaque collection a un lien et un seul, que le catalogue du site pointe dessus, puis pose le texte.

```
npm run boutique:liens                             # contrôle, sans rien changer
node scripts/boutique-liens.mjs --regler           # pose le texte de la case, en test
node scripts/boutique-liens.mjs --regler --reel    # même chose sur les liens réels : configuration de production
```

Les options se passent par `node` : sous PowerShell, `npm run … -- --regler` perd son séparateur et l'option n'arrive pas jusqu'au script.

Le script demande une clé de Stripe, saisie masquée, et ne l'écrit nulle part. En test, la clé secrète de l'environnement de test convient. En réel, créer une clé limitée au seul droit d'écriture sur les liens de paiement, et la supprimer après usage. Sans le drapeau `--reel`, une clé réelle ne peut que contrôler.

Le premier achat de bout en bout a été joué dans l'environnement de test le 17/11/2026 : paiement par la carte de test, envoi signé accepté, fiche écrite dans `achats/{uid}` avec `reel` faux et `cgv` vrai.

## Le site

**Lire les achats.** `src/jeu/EcouteAchats.jsx` écoute `achats/{uid}` dès qu'un joueur est connecté, et pose ce qu'il lit dans l'état du jeu (`useJeu().achats`, et `collections` pour les seules clés). Une collection payée sur le téléphone apparaît donc d'elle-même sur l'ordinateur. Si la lecture est refusée (règles pas encore publiées) ou impossible, le joueur n'a simplement rien acheté : rien ne s'affiche, rien ne casse.

**Le souvenir de l'appareil.** Sans lui, le dos d'une collection redeviendrait le dos commun à chaque ouverture du site, le temps que la session se rétablisse. L'appareil retient donc les collections lues en dernier (`brume-thalazur:achats`), pour le seul compte qu'il suit ; la première lecture du document le remplace, la déconnexion l'efface. Le modifier à la main ne donne rien d'intéressant : un dos ne se voit que sur son propre écran, et ce qui se montre aux autres (la bordure au classement) devra être vérifié par les règles Firestore contre `achats/{uid}`.

**Le dos.** Chaque collection nomme son dos (`src/config/dos.js`, champ `collection`). Un tel dos ne se gagne pas : `dosDisponibles(etat, collections)` ne le propose qu'à qui possède la collection, même s'il est inscrit dans `dos.gagnes` de la sauvegarde. Le choix du dos, lui, reste dans la sauvegarde. Les trois images sont les originaux en 1024 × 1536 (27/11/2026).

**Le rayon.** `src/boutique/RayonCollections.jsx`, sous l'étagère des boosters. Il se montre quand la vente est ouverte, et en développement (`RAYON_COLLECTIONS`, `src/jeu/achats.js`). Son code se charge à la demande ; dans le site publié, tant que `EN_VENTE` est faux, il n'est même pas dans les fichiers.

**L'apparence** suit la maquette (`maquette-boutique-dos.html`) et les arbitrages consignés dans le document de projet `claude/boutique-apparence.md`, qui fait référence. En résumé :

- *La page à rayons* (1.1.2, `src/components/Etagere.jsx`, `src/styles/boutique-rayons.css`) : Boosters et Objets en PO, Collections en euros quand la vente est ouverte (ou en essai). Une puce de sommaire par rayon en tête de page (des boutons, pas des ancres : le fragment de l'adresse est la route ; celle des Collections est à l'encre de brume), la caisse sous le titre puisqu'elle sert aux deux rayons en PO, un titre par rayon, sans phrase ni mention de monnaie. L'étagère des boosters est resserrée (sachet en vedette, une ligne dessous, deux par ligne au téléphone). Le rayon Objets tient le ticket du donjon infini et la place des objets de saison. La page défile et a son pied, sur le site publié aussi.
- *Un article* : le dos incliné, la ligne de classement du joueur portant la bordure et la typographie de la collection, le nom, une description (absente au téléphone), le prix ; « Possédée » et « Équipée » le remplacent après l'achat. Un champ `nouveau` au catalogue pose un badge. Sous la vitrine, le rappel des dos possédés et le lien vers le profil.
- *La fenêtre* : à gauche un aperçu de hauteur fixe, à trois vues dont les puces ne bougent pas. « Dos » : la carte qui s'incline sous le pointeur. « À l'ouverture » : la déchirure du site rejouée (classes et découpes de `Sachet.jsx`, à largeur réduite), puis cinq cartes face cachée au dos de la collection. « Au classement » : sept lignes, celle du joueur seule portant la collection. À droite, la fiche et l'achat.

Les lignes d'aperçu sont de vraies lignes du classement (`src/succes/LigneClassement.jsx`, le composant de la page Succès). Le classement montré est le vrai quand le joueur est connecté, des figurants aux noms inventés sinon ; la ligne du joueur est celle que sa partie donne aujourd'hui, qu'il figure au classement ou non.

**Bordures et typographies.** `src/config/bordures.js` les nomme, `src/styles/bordures.css` les dessine (classes `bord-<clé>` et `typo-<clé>`, portées séparément), `public/bordures/` garde l'ornement de coin de chacune et la fumée des Chaînes Infernales. Leurs couleurs viennent des dos et sont des jetons (`--sal-…`, `--cel-…`, `--inf-…`). Les polices (Cormorant SC, Cormorant Garamond, Cinzel Decorative, Pirata One, Metamorphous) sont des paquets `@fontsource`, sous licence SIL Open Font License, servis par le site ; leurs fichiers ne se téléchargent que si une ligne les porte. Les images sont posées en style par la ligne, pas par une variable lue dans la feuille : une adresse relative s'y résoudrait par rapport au fichier CSS. **Les porter.** Le choix est dans la sauvegarde, à côté du titre : `profil.bordure` et `profil.typo` (clés de collection). Il se fait au profil, onglet « Apparence », avec un aperçu de la ligne ; « L'équiper » (boutique, retour de paiement) pose d'un coup le dos, la bordure et la typographie (`equiperCollection`). La ligne publiée (`ligneClassement`) n'écrit `bordure` et `typo` que si la collection est possédée, et la page du classement les affiche. Les règles Firestore vérifient chaque champ contre `achats/{uid}` : une bordure non achetée est refusée, même écrite à la main. La ligne est republiée quand les collections changent (achat, remise à zéro d'essai). L'ensemble du Solstice Noir, gagné en jeu et non acheté, demandera une autre vérification.

**Ce qui se joue en essai reste en essai.** Un achat de test (`reel` faux) n'existe que dans les versions d'essai (`npm run dev`, `npm run recette:boutique`) : le site publié l'ignore à la lecture (`lireAchats`), si bien que son dos, sa bordure et sa typographie n'y apparaissent pour personne, testeur compris. La ligne du classement ne publie que les ornements d'achats réels, et les règles Firestore refusent les autres : en essai, sa propre ligne les montre sur son seul écran. Le choix (`dos.choisi`, `profil.bordure`, `profil.typo`) voyage avec la sauvegarde, mais sans la collection il retombe sur le dos commun et sur aucune bordure.

La fiche, selon le joueur :

| Joueur | Ce que montre la fenêtre |
|---|---|
| Non connecté | « Se connecter avec Google pour acheter » : sans UID, le paiement ne pourrait pas être livré |
| Connecté | La case de demande de livraison immédiate (`CONSENTEMENT.site`), décochée à chaque ouverture, puis « Payer » : le bouton reste éteint tant qu'elle n'est pas cochée |
| Possède la collection | « L'équiper » (aujourd'hui : son dos), et le lien vers le profil |

« Payer » ouvre le lien de paiement avec l'UID (`adresseAchat`). En production, dans le même onglet. En développement, le lien de test s'ouvre dans un autre onglet (le retour de Stripe mène au site publié, pas au poste de développement) et un bouton « Simuler la livraison » permet de voir les états sans payer.

**La recette en ligne.** `npm run recette:boutique` construit le site en mode `recette-boutique` et le publie sur le canal de prévisualisation Firebase `boutique` (sept jours) : vrai compte Google, vraie base, rayon visible, liens de test de Stripe. À la différence de l'aperçu des testeurs (`npm run apercu`, canal `recette`), rien n'y est doté d'office et le compte n'est pas coupé : une partie jouée là rejoint le compte, comme sur le site. Le domaine du canal doit figurer parmi les domaines autorisés de Firebase Authentication pour que la connexion Google y marche. Pour que le retour de Stripe y revienne aussi, les liens de test se règlent sur l'adresse du canal : `node scripts/boutique-liens.mjs --regler --retour=https://<adresse du canal>` (`--regler` seul les remet sur thalazur.io). Hors développement, l'acheteur part et revient dans le même onglet ; en développement, la page de paiement s'ouvre à côté, Stripe ne sachant pas revenir sur le poste.

**Le retour de Stripe.** L'adresse de retour porte `?achat=<session>` ; le site ouvre alors la boutique, d'où l'acheteur était parti. `src/boutique/RetourAchat.jsx`, chargé seulement dans ce cas, attend que la livraison arrive (une collection de `achats/{uid}` qui porte cette session), puis propose d'équiper le dos. Ce retour ne prouve rien et ne déclenche rien : fermer la fenêtre ou l'onglet ne change pas la livraison. Le paramètre est retiré de l'adresse aussitôt lu.

## Ce qui reste à construire

- La bordure et la typographie de l'ensemble du Solstice Noir (gagné en jeu : la règle ne peut pas le vérifier contre `achats/{uid}`).

## Tests

`tests/boutique-site.test.js` : les bordures (une par collection, images présentes, polices sous licence OFL et servies par le site), l'adresse d'achat (jamais sans UID valide), la lecture du retour de Stripe et du document des achats, le dos réservé à qui possède la collection, le souvenir de l'appareil, et trois gardes sur le code : le rayon se charge à la demande, la case n'est jamais précochée et le paiement ne part pas sans elle, aucune adresse de Stripe hors du catalogue.

`tests/boutique-liens.test.js` : les deux textes de consentement (mêmes termes, lien vers la page publiée), la nature d'une clé, chaque écart qu'un lien peut présenter, et le bilan par collection (lien manquant, en double, sans collection, catalogue qui pointe ailleurs).

`tests/boutique-worker.test.js` : le catalogue (prix, forme des liens, interrupteur), signature (bon secret, mauvais secret, corps retouché, envoi périmé), décision (chaque ligne du tableau, dont un UID en forme de chemin), écriture (format typé, assertion vérifiée avec la clé publique, jeton réutilisé), et le serveur de bout en bout avec un faux réseau (livraison, envoi rejoué, signature fausse, paiement de test, paiement sans compte, panne de Firestore).


## La confirmation de commande (27/11/2026)

**Le service d'envoi : Brevo** (Sendinblue SAS, France), choisi pour ses
données hébergées dans l'Union européenne, son API HTTP qu'un Worker appelle
sans SDK, et son offre gratuite (300 e-mails par jour). L'expéditeur est
`contact@thalazur.io` : le domaine thalazur.io doit être authentifié chez
Brevo (enregistrements DNS DKIM, DMARC, et le code de vérification), sans
quoi les messages partent en indésirables. Secret : `BREVO_API_KEY`.

**La confirmation** (`worker/boutique/src/courriel.js`). À la livraison, le
serveur note la commande dans `commandes/{numéro}` (numéro « TH- » et les
dix derniers caractères de la référence de Stripe ; nom donné à Stripe), puis
envoie la confirmation à l'adresse donnée à Stripe (`customer_details`) : commande, date,
article, prix, livraison, la demande de livraison immédiate mot pour mot
(`CONSENTEMENT.site`), l'identité du vendeur, et les conditions de vente du
jour en pièce jointe (la page publiée, relue à l'envoi). Une seule fois :
`courriel: "envoye"` dans la commande arrête les envois rejoués par Stripe ;
un échec d'envoi est noté (`courriel: "echec"`) sans faire échouer la
livraison. L'adresse de l'acheteur n'est écrite nulle part (minimisation,
avis juridique du 27/11/2026) : Stripe la garde avec le paiement, c'est là
qu'on la retrouve pour renvoyer une confirmation. `commandes` est fermé aux
navigateurs.

**La preuve de l'accord.** La commande garde `consentement` : le texte exact
de la case de Stripe (`CONSENTEMENT.stripe`), si elle a été cochée, et la
date du paiement.

**La facture interne** (`worker/boutique/src/facture.js`). Une pièce par
vente, dans `factures/{numéro}`, numérotée en continu par année civile
(F2026-00001…) : le compteur `compteurs/factures-AAAA` est incrémenté par
Firestore en une écriture atomique (`incrementer`). Une seule par commande
(`facture` dans la commande). Les paiements de test ont leur série,
TEST-F2026-…, pour ne jamais trouer la série réelle. Elle porte les mentions
d'une facture (vendeur, adresse, SIRET, client, désignation, prix, mention
de TVA, paiement) mais n'est pas envoyée à l'acheteur : le reçu de Stripe
fait foi (décision du 27/11/2026). `npm run boutique:factures -- <clé.json>
[année] [dossier]` (ou `node scripts/factures.mjs …` sous PowerShell) en tire
le livre des recettes en CSV et les factures en une page HTML à imprimer.

**Vente en France seulement** (27/11/2026) : seules les cartes émises en
France sont acceptées, par une règle Radar de Stripe, réglée dans le tableau
de bord (pas dans le code). Les conditions de vente (section 5) et la mention
du rayon le disent.

**Les achats faits par un mineur** sans accord parental sont remboursés à
l'amiable sur demande d'un parent (pratique, pas de clause). **La fermeture
du jeu** : préavis de 60 jours, sans remboursement, et aucune nouvelle
collection mise en vente pendant ce préavis (section 9).

**Pas de formulaire de rétractation** (avis juridique du 27/11/2026). Le
contenu est livré aussitôt payé, après une case par laquelle l'acheteur
demande l'exécution immédiate et reconnaît perdre son droit : le contrat
entre dans l'exception de l'article L. 221-28, 13° du Code de la
consommation, et le droit de rétractation n'existe plus pour lui. Restent
dus : l'information claire sur la perte du droit avant l'achat, et la preuve
de l'accord exprès. Un formulaire « Renoncer au contrat ici » avait été
écrit le même jour puis retiré (historique Git). Avant la livraison, la
rétractation se demande par e-mail (section 7 des conditions de vente).

**Sur le site.** Avec la vente ouverte, le pied du site porte « Conditions de
vente ». La page Confidentialité a un bloc « Achats dans la boutique »
(Stripe, Brevo, Cloudflare, base légale, conservation de dix ans).

**À la mise en place**, en plus de la liste plus haut :

```
npm run boutique:secret -- BREVO_API_KEY     # clé API de Brevo (SMTP & API → Clés API)
npm run boutique:deployer                     # le serveur, avec la confirmation
```

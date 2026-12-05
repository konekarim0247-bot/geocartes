# GéoCartes — version 1

## 1. Architecture et choix techniques
| Élément | Choix | Pourquoi |
|---|---|---|
| Type | Application web installable (PWA) | Fonctionne sur Android, sans Play Store ni Android Studio, légère |
| Code | HTML, CSS, JavaScript sans bibliothèque | Aucune compilation, facile à modifier |
| Base locale | IndexedDB | Les données restent sur le téléphone |
| Hors connexion | Service worker (`sw.js`) | Les fichiers sont mis en cache à la première visite |

Fichiers : `index.html` (structure), `style.css` (apparence), `logic.js` (répétition espacée, validation), `app.js` (écrans et stockage), `sw.js` et `manifest.webmanifest` (installation, hors connexion).

## 2. Écrans
Accueil (tableau de bord) · Mes cours (matières, chapitres) · Flashcards (recherche, filtres, création) · Révisions (5 modes, historique) · Statistiques (graphique, progression, sauvegarde).
Le thème est un champ de chaque carte ; une session est enregistrée à la fin de chaque révision.

## 3. Installation sur Android
Une PWA doit être publiée en HTTPS (ouvrir `index.html` directement depuis le téléphone ne permet pas le mode hors connexion).
1. Décompressez l'archive.
2. Publiez le dossier `flashcards` sur un hébergeur statique, par exemple GitHub Pages (créer un dépôt, téléverser les fichiers, puis Settings > Pages) ou Netlify (glisser-déposer).
3. Ouvrez l'adresse obtenue dans Chrome sur le téléphone, avec Internet.
4. Menu ⋮ > « Installer l'application » ou « Ajouter à l'écran d'accueil ».
5. Coupez Internet et relancez l'application pour vérifier.

Essai sur ordinateur : dans le dossier, `python -m http.server 8000`, puis http://localhost:8000.

## 4. Utilisation
Créez une matière, un chapitre, puis vos cartes. En révision, répondez mentalement, affichez la réponse et notez-vous.

| Note | Effet |
|---|---|
| À revoir | revient dans la session, programmée à 10 minutes |
| Difficile | intervalle × 1,2 (au moins 1 jour) |
| Bien | 1 jour, 3 jours, puis intervalle × facilité (2,5 au départ) |
| Facile | 4 jours au départ, puis croissance plus forte |

L'intervalle est limité à 365 jours. C'est un algorithme inspiré de SM-2 (famille d'Anki), simplifié.

## 5. Tests
- `node --test tests/logic.test.js` : planification, série, validation, fusion.
- `python tests/e2e.py` (nécessite Playwright et Chromium) : parcours complet.
- À la main sur le téléphone : créer une carte, fermer, rouvrir sans Internet, exporter.

## 6. Données et sécurité
Aucun compte, aucun envoi de données, aucune clé secrète. Effacer les données de Chrome supprime vos cartes : exportez souvent.
L'importation fusionne : en cas de même identifiant, la version déjà présente est conservée.

## 7. Mise à jour
Après modification d'un fichier, changez `geocartes-v1` en `geocartes-v2` dans `sw.js`, republiez, puis fermez et rouvrez l'application deux fois.

## 8. Pas encore inclus (prochaines étapes)
1. Génération par IA depuis PDF, Word ou texte, avec écran de validation des cartes. La clé API sera gardée sur un petit serveur intermédiaire, jamais dans l'application. Nécessite Internet et peut être payant.
2. Explication simplifiée d'une réponse (IA).
3. Types de questions (définition, mécanisme, comparaison, formule, examen).
4. Synchronisation facultative entre appareils.

# Abysse 12

Jeu coopératif de déduction pour Android, en français, hors ligne : toi et 3 ou 4 coéquipiers bots.
Le réacteur de la station s'emballe : débranchez tous les câbles par paires, sans toucher le rouge.

Univers, nom, personnages, textes et dessins sont originaux (`src/ui/art.js`, `src/ui/text.js`).

## Obtenir l'APK
1. Crée un dépôt GitHub vide, puis pousse le contenu de ce dossier sur la branche `main` :
   ```bash
   git remote add origin https://github.com/TON-COMPTE/abysse-12.git
   git push -u origin main
   ```
2. Chaque push sur `main` lance **Actions › Build APK** : tests, compilation, puis publication de `abysse-12.apk` dans une **Release**.
3. Ouvre la page *Releases* depuis ton téléphone et installe l'APK.

Si l'étape de Release échoue avec une erreur 403 : *Settings › Actions › General › Workflow permissions › Read and write*.

L'APK est signé avec une clé fixe (`android/app/abysse-debug.keystore`) : une mise à jour s'installe par-dessus l'ancienne version
sans perdre réglages ni bilan. Cette clé est publique si le dépôt l'est : ne la réutilise pas pour le Play Store.

## Configuration jouée
48 câbles bleus (1 à 12 en 4 exemplaires), 1 rouge à la position connue, 2 jaunes parmi 3 positions possibles, 4 ou 5 joueurs.
Outils partagés : autant que de joueurs, tirés parmi 12.

## Réglages (roue dentée)
Nombre de joueurs, aide à la déduction (aucune, possibles, pourcentages), réflexion des bots, rythme, vibrations.

## Les bots
- **Déduction exacte** (`src/engine/belief.js`) : probabilité de chaque valeur à chaque emplacement, par dénombrement complet des
  distributions compatibles (ordre des câbles, jetons, échecs, annonces, sonar, balises, échange). Le test la compare à une énumération brute.
- **Décision** (`src/engine/ai.js`) : les meilleurs coups sont joués jusqu'au bout dans les mêmes futurs imaginés ; le bot retient celui qui
  fait gagner l'équipe le plus souvent.
- **Pas de triche** : un test vérifie qu'en changeant les câbles que le bot ne voit pas, sa décision reste identique.

Limites : l'optimum absolu d'un jeu coopératif à information cachée n'est pas calculable en pratique. Les bots prennent les annonces au pied
de la lettre et ne cherchent pas d'intention derrière le choix d'un coéquipier. Dans les futurs imaginés (pas dans la situation réelle),
le raisonnement après un échange est simplifié.

Mesurer une équipe de bots : `npm run sim -- 4 200 full '{"budget":300}'` (joueurs, parties, `quick` ou `full`, options).

Résultats mesurés (équipes composées uniquement de bots, sur ordinateur) :

| | 4 joueurs | 5 joueurs |
|---|---|---|
| Politique rapide seule | 88 % (1000 parties) | 88 % (600 parties) |
| Avec simulation (0,3 à 0,4 s par coup) | 97 % ± 3 (120 parties) | 99 % ± 2 (100 parties) |

## Développement
```bash
npm install
npm run dev      # dans le navigateur
npm test         # règles, déduction, bots
npm run android  # build web + copie dans le projet Android
```
`scripts/icons.py` régénère les icônes.

Polices : B612 et Dela Gothic One (licence SIL OFL). 

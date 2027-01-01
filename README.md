# Emily in Paris Simulator — version légère

Version optimisée du build public **Paris Atlas — City Explorer**.

## Fonctionnalités conservées

- Simulateur 3D complet avec marche et conduite
- Sons de la ville, pas, trafic et moteur
- Carte, monuments, panoramas et réglages graphiques

## Optimisations appliquées

- Mode graphique **Balanced** activé par défaut
- Anti-aliasing MSAA désactivé par défaut
- Bloom et ombres de contact désactivés par défaut
- Ombres du renderer et anticrénelage matériel désactivés
- Ratio de pixels limité à 0,75 en mode Balanced
- Distance de rendu réduite à 6 000 unités
- Compression gzip des ressources texte et cache local des fichiers manquants

## Lancer le simulateur

```bash
npm start
```

Ouvrir [http://localhost:3000](http://localhost:3000).

Les fichiers présents dans `assets/` sont servis localement. Les autres ressources sont récupérées depuis le site original puis stockées dans `.cache/` pour les prochaines visites. Un accès Internet est donc nécessaire au premier chargement des ressources non incluses.

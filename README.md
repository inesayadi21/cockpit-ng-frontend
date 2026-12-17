# CockpitNgFrontend

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.19.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Architecture (CockpitNG)

```
demo-data.ts  →  query-engine.ts  →  widget-content  →  visionneuse / éditeur
(les données)    (filtre, joint,     (dessine les 10     (pages)
                  calcule, agrège)    types de widgets)
```

- **Un widget ne contient aucun chiffre** : il désigne une requête (`queryId`), exécutée à l'affichage.
- `services/demo-data.ts` : données de **démonstration**, à remplacer par des appels au backend.
- `services/query-engine.ts` : fonctions pures, sans Angular. Toute règle de calcul est ici.
- `services/dashboard-filters.ts` : traduit les filtres de l'écran pour le moteur.
- `services/dashboard-layout.ts` : placement sur la grille et résolution des collisions.
- `services/dashboard-context.ts` : clic sur une ligne de tableau → autre tableau de bord filtré sur cette ligne.
  Le contexte et le fil d'Ariane voyagent dans l'historique du navigateur, jamais dans l'adresse.
- `services/dashboard-transfer.ts` : export et import d'un tableau de bord **avec ses requêtes** ; le fichier est
  vérifié en entier avant l'import.
- Sans zone.js, un changement déclenché hors d'un clic (minuterie, bouton « précédent ») doit appeler `markForCheck()`.
- `services/xlsx.ts` : fabrique les fichiers Excel, sans bibliothèque (un .xlsx est un ZIP de fichiers XML).
- Sauvegarde automatique : l'éditeur range le travail en cours dans un **brouillon à part**
  (`cockpitng.draft.v1.<id>`) ; la version publiée ne change qu'au clic sur « Enregistrer ».
- `components/widget-content` : seul endroit où l'on dessine un widget.

### Pièges connus

- L'application tourne **sans zone.js** : après un `setTimeout`/`setInterval`, utiliser un signal ou `markForCheck()`.
- Un widget se **remplace** (`{ ...w, title }`), il ne se modifie jamais sur place, sinon il n'est pas redessiné.
- `*ngFor` sur une liste recalculée à chaque affichage : toujours mettre un `trackBy`
  (sinon perte du focus, voire erreur NG0103 avec des `<option>`).
- Tout est enregistré dans le `localStorage` du navigateur (clés `cockpitng.*`). Si la forme des données change,
  augmenter le numéro de version de la clé.

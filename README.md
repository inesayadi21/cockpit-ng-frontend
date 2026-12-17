# CockpitNgFrontend

Ce dépôt contient les deux parties de CockpitNG :
- **le front Angular**, à la racine (`src/`) : `npm start` pour l'utiliser sans serveur, sur http://localhost:4200 ;
- **le serveur de démonstration**, dans `backend/` (Spring Boot, Java 25) : voir [backend/README.md](backend/README.md).

Pour tout lancer avec le serveur : `cd backend && ./mvnw spring-boot:run` dans un premier terminal, puis
`npm run start:api` à la racine dans un second, et ouvrir http://localhost:4201.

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

### Vérifications du projet CockpitNG

| Commande | Ce qu'elle vérifie |
|---|---|
| `npm run lint` | ESLint : erreurs que le compilateur laisse passer, et accessibilité des pages (`eslint.config.js`) |
| `npm run i18n` | aucun texte sans traduction anglaise ou arabe |
| `npx ng test --watch=false` | tous les tests, une seule fois |
| `npm run build` | la version publiée compile |

Elles tournent aussi **à chaque envoi sur GitHub** (`.github/workflows/verifications.yml`), avec les tests du serveur
(`backend/`, `./mvnw verify`). Une coche verte à côté d'un commit veut dire que tout est passé.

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
- `services/rich-text.ts` : mise en forme du widget « Texte » (`**gras**`, `# titre`, `- liste`…). Le texte est découpé
  en morceaux, jamais inséré comme du HTML : aucun script ne peut s'y cacher.
- `services/i18n.ts`, `i18n-en.ts` et `i18n-ar.ts` : français, anglais et arabe. **Le texte français est la clé** : `{{ 'Enregistrer' | t }}`
  dans une page, `t('Enregistrer')` dans le code. `npm run i18n` liste les textes sans traduction.
- `services/audit-log.ts` : journal des actions (création, partage, export…), affiché dans Paramètres. Il est gardé dans
  le navigateur : à envoyer au backend pour qu'il ait valeur de preuve.
- `services/api.ts` : lien avec le backend (dossier `backend/` de ce dépôt). `npm start` = sans serveur, tout reste
  dans le navigateur ; `npm run start:api` = avec serveur (port 4201). Les écritures partent une par une, dans l'ordre ;
  un refus affiche un bandeau, et un tableau de bord non enregistré redevient un brouillon.
- `services/theme.ts` et `styles.css` : mode clair ou sombre. Chaque couleur est une variable `--c-…` qui contient les deux
  valeurs. Sans choix de l'utilisateur, on suit le réglage de son appareil.
- `services/limits.ts` : nombres maximums du cahier des charges (tableaux de bord, requêtes, widgets, lignes).
- Versions : chaque « Enregistrer » garde la version remplacée (10 au maximum, `cockpitng.versions.v1.<id>`).
- Annuler / rétablir (éditeur) : toute modification passe par `patchConfig`, qui retient l'état d'avant.
- Filtre « Période » : les dates sont calculées d'après la date du jour (`periodRange`) ; l'exercice est l'année civile.
- Filtre « paramétrable » : une condition de requête ou un filtre de widget que le lecteur peut changer. Ses choix
  restent dans son navigateur ; la requête enregistrée n'est pas modifiée.
- Sans zone.js, un changement déclenché hors d'un clic (minuterie, bouton « précédent ») doit appeler `markForCheck()`.
- `services/xlsx.ts` : fabrique les fichiers Excel, sans bibliothèque (un .xlsx est un ZIP de fichiers XML).
- Sauvegarde automatique : l'éditeur range le travail en cours dans un **brouillon à part**
  (`cockpitng.draft.v1.<id>`) ; la version publiée ne change qu'au clic sur « Enregistrer ».
- `components/widget-content` : seul endroit où l'on dessine un widget.
- `directives/dialog-focus.ts` : à poser (`appDialogFocus`) sur toute fenêtre modale. Le focus clavier y entre à
  l'ouverture, Tab tourne à l'intérieur, et le focus revient au bouton d'origine à la fermeture.

### Pièges connus

- L'application tourne **sans zone.js** : après un `setTimeout`/`setInterval`, utiliser un signal ou `markForCheck()`.
- Un widget se **remplace** (`{ ...w, title }`), il ne se modifie jamais sur place, sinon il n'est pas redessiné.
- Les gabarits utilisent `@if` / `@for` (plus de `*ngIf` / `*ngFor`). Le `track` de `@for` doit désigner un identifiant
  stable (`track w.id`) : sinon perte du focus, voire erreur NG0103 avec des `<option>`.
- Dans un `(click)` ou un `(keydown)`, **jamais `condition && action()`** : quand l'expression vaut `false`, Angular annule
  l'action par défaut du navigateur (`preventDefault`). Un clic sur l'étiquette d'un bouton radio ne le cocherait plus,
  Échap n'effacerait plus un champ de recherche. Écrire `condition ? action() : null`.
- Fenêtre modale : fond `role="presentation"` qui ne se ferme que si `$event.target === $event.currentTarget`,
  fermeture par Échap, et `appDialogFocus` sur l'élément `role="dialog"`.
- Un élément cliquable doit être un `<button>` (ou un vrai bouton radio / case à cocher). Si un clic sur une zone entière
  sert de raccourci pour la souris, l'équivalent clavier doit exister, et le commentaire `eslint-disable` le dit.
- Tout est enregistré dans le `localStorage` du navigateur (clés `cockpitng.*`). Si la forme des données change,
  augmenter le numéro de version de la clé.
- CSS : écrire `margin-inline-start`, `inset-inline-end`, `text-align: start`… et non `left` / `right`, pour que la page
  se retourne toute seule en arabe. Les gestes à la souris multiplient par `direction` (1 ou -1).
- Une `<option>` traduite doit toujours avoir un `[value]` : sinon c'est le texte traduit qui serait enregistré.
- Une nouvelle option de widget s'ajoute aussi dans `OPTION_CHECKS` (`dashboard-transfer.ts`), qui vérifie les imports.
- Dans le CSS d'un composant, utiliser `var(--c-text)`, `var(--c-surface)`… et jamais un gris, un blanc ou un noir écrit en
  dur : il serait illisible dans un des deux thèmes. Une couleur choisie par l'utilisateur passe par `onTheme()`.

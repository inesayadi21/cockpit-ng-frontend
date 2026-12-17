# Mini-backend CockpitNG

Backend de **démonstration** (Spring Boot 4, Java 25, base H2 dans un fichier). Il enregistre les tableaux de bord,
les requêtes, le partage, les versions, les notifications et le journal d'audit.

## Lancer
1. Dans ce dossier `backend/` : `./mvnw spring-boot:run` (sous Windows : `.\mvnw.cmd spring-boot:run`).
   Port 8090, accessible depuis cet ordinateur seulement.
2. À la racine du dépôt : `npm run start:api`, puis ouvrir http://localhost:4201

Comptes fictifs : `ines`, `karim`, `sonia` (administratrice), `trabelsi`, avec un mot de passe commun.
Il n'est jamais publié : au premier démarrage, s'il n'est pas réglé, le serveur en tire un au hasard et l'affiche
une seule fois dans le terminal (ligne « Mot de passe des comptes de démonstration »). Pour choisir le vôtre, créez
`config/application.properties` (ignoré par Git) avec la ligne `cockpit.demo.password=...`, avant le premier démarrage.
Pour repartir de zéro : arrêter le serveur et supprimer le dossier `data/`.

Créer un compte : lien « Créer un compte » sous le formulaire de connexion (`POST /api/signup`, seule adresse ouverte
sans connexion avec `/login`). Un nouveau compte n'est jamais administrateur ni membre d'une équipe : se choisir
une équipe donnerait accès à ses tableaux de bord. Son nom ne peut reprendre ni celui d'une personne ni celui d'une équipe.
Les mots de passe sont gardés sous forme d'empreinte BCrypt : personne, pas même un administrateur, ne peut les relire.

Contre les robots (`Throttle.java`) : 5 mots de passe faux de suite bloquent l'identifiant 5 minutes (réponse 429),
et au plus 10 comptes peuvent être créés par heure. Seule l'administratrice peut ajouter une requête au catalogue
partagé (200 au plus) ; chacun garde 50 requêtes personnelles.

## Se repérer
- `Api.java` : les adresses (`/api/...`), sans aucune règle
- `Dashboards.java` : tableaux de bord ; `rightOf` est le seul endroit qui décide des droits
- `Queries.java`, `Audit.java`, `Users.java` : requêtes, journal, comptes
- `SecurityConfig.java` : connexion, session, protection CSRF ; `Throttle.java` : freins anti-robots
- `db/migration` : schéma de la base (Flyway) ; on ajoute un fichier `V2__...`, on ne modifie jamais `V1`

Tests : `./mvnw test`

## Limites connues
- Les chiffres des widgets restent des données de démonstration calculées dans le navigateur.
- Pas de HTTPS. Les compteurs anti-robots vivent en mémoire (remis à zéro au redémarrage) et ne distinguent pas les
  adresses IP : un robot peut bloquer un identifiant 5 minutes. Ne pas mettre en ligne tel quel.
- Pas d'écran pour gérer les comptes (rôle, équipe, suppression, mot de passe oublié).
- Pas de transfert de propriété, d'e-mails, ni de versions pour les requêtes.

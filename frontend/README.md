# SmartHealth — client web

Angular 21 (standalone, signals, zoneless) · Tailwind CSS v4 · GSAP · Google Sans Flex + Material Symbols.

## Lancer

Démarrer d'abord le backend (passerelle 8080 + Keycloak 8180) depuis `ProjectSOC2026` :

```powershell
docker compose up -d --build
```

Puis le client en mode développement :

```powershell
npm install
```

```powershell
npm start
```

Ouvrir http://localhost:4200. Le serveur de dev relaie `/api`, `/graphql`, `/ws`, `/actuator` vers la passerelle et `/realms` vers Keycloak (`proxy.conf.json`), donc aucune configuration CORS n'est nécessaire.

En Docker, le service `frontend` (nginx) est servi sur http://localhost:3000 avec les mêmes règles de proxy (`nginx.conf`).

## Comptes de démonstration (realm `healthcare`)

| Rôle | Identifiant | Mot de passe |
|---|---|---|
| Médecin | `dr.trabelsi` | `medecin123` |
| Patient | `patient.benali` | `patient123` |
| Admin | `admin.hopital` | `admin123` |

## Fonctionnalités

**Portail patient** (`/portail`, rôle `PATIENT`) — accueil, prise de rendez-vous par spécialité/médecin/date, déplacement et annulation, ordonnances, suivi des ambulances, profil et contact d'urgence.

**Console médicale** (`/console`, rôles `MEDECIN` / `ADMIN`)

| Page | Services utilisés |
|---|---|
| Tableau de bord | GraphQL (patients, risques, constantes), télémétrie SSE, orchestrateur, REST |
| Surveillance live | Télémétrie (flux SSE, alertes, acquittement, simulateur de capteur, seuils) |
| Interventions | Orchestrateur (workflows étape par étape) + REST urgences (ambulances) |
| Patients / dossier | REST (CRUD), GraphQL (fiche), télémétrie, SOAP (droits CNAM) |
| Rendez-vous, médecins | REST |
| Assurance CNAM | SOAP (droits, feuille de soins, historique) |
| État du système (admin) | Actuator de la passerelle + ping de chaque service |

## Notes techniques

- **Authentification** : connexion intégrée à l'application (grant *password* du client public `healthcare-web`, déjà activé dans le realm), rafraîchissement automatique du jeton, déconnexion côté Keycloak. Jetons en `sessionStorage`.
- **Lien compte ↔ dossier patient** : Keycloak ajoute la claim `patientId` au jeton (attribut utilisateur modifiable par un administrateur uniquement).
- **Contrôle d'accès** : la passerelle transmet l'identité vérifiée aux services (`X-Auth-Roles`, `X-Auth-Patient-Id`, en-têtes du client supprimés) ; le portail REST n'autorise un patient que sur son propre dossier, ses rendez-vous et ses ordonnances. Le personnel (`MEDECIN`, `ADMIN`) voit tout.
- **Temps réel** : `EventSource` ne permet pas d'en-tête `Authorization`, le flux SSE est donc lu avec `fetch()` (reconnexion automatique).
- **Animations** : directives GSAP réutilisables dans `src/app/shared/motion.ts` (`appReveal`, `appCountUp`, `appFlash`, `appLift`) ; `prefers-reduced-motion` est respecté.

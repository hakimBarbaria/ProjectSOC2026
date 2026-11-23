# Service 4 — Telemetrie Medicale & Alerte Urgence Temps Reel (gRPC)

Node.js 20+ · `@grpc/grpc-js` · Express 5 (passerelle HTTP + Server-Sent Events)

| | |
|---|---|
| gRPC | `localhost:50051` (variable `GRPC_PORT`) — contrat : [proto/telemetrie.proto](proto/telemetrie.proto) |
| HTTP / SSE | `http://localhost:8084/api/telemetrie` (variable `HTTP_PORT`) |
| Sante | http://localhost:8084/health |

## Lancer

```powershell
npm install
```

```powershell
npm start
```

Dans d'autres terminaux :

```powershell
npm run centrale
```

```powershell
npm run simulation
```

```powershell
npm run capteur -- --patient P003 --scenario crise-cardiaque
```

```powershell
npm test
```

Docker :

```powershell
docker build -t smarthealth/telemetrie-grpc .
```

```powershell
docker run -p 50051:50051 -p 8084:8084 smarthealth/telemetrie-grpc
```

## Architecture

```
 capteurs IoT virtuels ──gRPC stream──▶ ┌────────────────────────────┐ ──gRPC stream──▶ centrale / orchestrateur
 (scripts/capteur-virtuel.js)           │ CentraleSurveillance        │                  (AbonnerAlertes)
                                        │  - validation des mesures   │ ──HTTP POST────▶ webhook optionnel
                                        │  - moteur de seuils         │                  (ALERTE_WEBHOOK_URL)
                                        │  - anti-rebond              │ ──SSE──────────▶ client web / API Gateway
                                        │  - historique en memoire    │                  (/api/telemetrie/flux)
                                        └────────────────────────────┘
```

Les navigateurs ne parlant pas gRPC nativement, Express expose les memes donnees en JSON et un flux SSE pour le client web.

## RPC (`smarthealth.telemetrie.v1.TelemetrieMedicale`)

| RPC | Type | Usage |
|---|---|---|
| `EnvoyerFluxMesures` | client streaming | Le capteur envoie un flux continu ; resume (mesures, alertes) a la fermeture |
| `SurveillerEnDirect` | bidirectionnel | Accuse immediat par mesure, avec les alertes declenchees |
| `EnvoyerMesure` | unaire | Mesure ponctuelle |
| `AbonnerAlertes` | server streaming | Diffusion temps reel des alertes (filtre patient / priorite min, rejeu des alertes non acquittees) |
| `SuivreConstantes` | server streaming | Constantes d'un patient en direct |
| `DernieresConstantes`, `ListerAlertes`, `AcquitterAlerte`, `ObtenirSeuils` | unaire | Consultation / acquittement |

## Detection des seuils critiques

Une mesure peut ne contenir que certaines constantes (oxymetre, accelerometre...) : une constante absente ne declenche jamais d'alerte.
Pour un meme type d'alerte, seule la plus prioritaire est retenue.

| Type | Regles (priorite) |
|---|---|
| `CRISE_CARDIAQUE` | FC ≥ 150 ou ≤ 40 ; FC > 120 **et** SpO2 < 90 % (CRITIQUE) |
| `TACHYCARDIE` / `BRADYCARDIE` | FC > 120 (HAUTE), > 100 (MOYENNE) / FC < 50 (HAUTE) |
| `HYPOXIE` | SpO2 < 85 (CRITIQUE), < 90 (HAUTE), < 94 (MOYENNE) |
| `DETRESSE_RESPIRATOIRE` | FR > 30 ou < 8 ; FR > 24 **et** SpO2 < 90 (CRITIQUE) ; FR > 24 (HAUTE) |
| `HYPERTENSION` / `HYPOTENSION` | TAS ≥ 180 ou TAD ≥ 120 (CRITIQUE), TAS ≥ 160 (HAUTE) / TAS < 80 (CRITIQUE), < 90 (HAUTE) |
| `HYPERTHERMIE` / `HYPOTHERMIE` | T ≥ 40 (HAUTE), ≥ 38.5 (MOYENNE) / T < 35 (HAUTE) |
| `CHUTE` | chute detectee par l'accelerometre (CRITIQUE) |

**Anti-rebond** : une alerte de meme type pour le meme patient n'est pas re-emise pendant `ALERTE_ANTI_REBOND_MS` (30 s), sauf si sa priorite s'aggrave.

## Passerelle HTTP

| Methode | Route | Role |
|---|---|---|
| GET | `/api/telemetrie/patients` | Patients suivis : derniere mesure, alertes actives |
| GET | `/api/telemetrie/patients/{id}/constantes?limite=20` | Dernieres mesures |
| POST | `/api/telemetrie/mesures` | Injecter une mesure JSON (meme format que le message protobuf) |
| GET | `/api/telemetrie/alertes?patientId=&prioriteMin=&statut=&limite=` | Alertes, plus recentes en premier |
| GET | `/api/telemetrie/alertes/{id}` | Detail d'une alerte (avec la mesure declenchante) |
| POST | `/api/telemetrie/alertes/{id}/acquittement` | `{"acquitteePar":"Dr. Trabelsi"}` |
| GET | `/api/telemetrie/flux?patientId=&prioriteMin=&mesures=true` | SSE : evenements `alerte`, `alerte-maj`, `mesure`, `ping` |
| GET | `/api/telemetrie/seuils` | Regles de detection |
| GET | `/api/telemetrie/proto` | Contrat `.proto` |

Client web :

```js
const flux = new EventSource("http://localhost:8084/api/telemetrie/flux?prioriteMin=HAUTE");
flux.addEventListener("alerte", (e) => afficherAlerte(JSON.parse(e.data)));
```

## Integration au workflow d'urgence (Partie A)

L'orchestrateur recoit les alertes soit en s'abonnant a `AbonnerAlertes` (gRPC, recommande), soit via le webhook
`ALERTE_WEBHOOK_URL` (POST JSON de chaque alerte ≥ `ALERTE_WEBHOOK_PRIORITE_MIN`, defaut `HAUTE`).
Chaque alerte porte `patient_id` (P001...) et `id`, a transmettre aux services SOAP (droits CNAM), REST
(`/api/urgences/rendez-vous`, `/api/urgences/ambulances` avec `alerteId`) et GraphQL (`ajouterAlerte`).

## Configuration

| Variable | Defaut |
|---|---|
| `GRPC_PORT` / `GRPC_HOST` | `50051` / `0.0.0.0` |
| `HTTP_PORT` | `8084` |
| `ALERTE_ANTI_REBOND_MS` | `30000` |
| `ALERTE_WEBHOOK_URL` / `ALERTE_WEBHOOK_PRIORITE_MIN` | — / `HAUTE` |
| `HISTORIQUE_MESURES` (par patient) / `HISTORIQUE_ALERTES` | `500` / `1000` |
| `CORS_ALLOWED_ORIGINS` | `*` |
| `TELEMETRIE_GRPC` (scripts capteur / centrale) | `localhost:50051` |

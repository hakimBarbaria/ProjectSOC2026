# Service 2 — Portail Patient & Prise de Rendez-vous (REST)

Spring Boot 3.4 · Java 17 · Spring Data JPA · H2 en memoire · OpenAPI 3 (springdoc)

| | |
|---|---|
| Port | `8082` (variable `PORT`) |
| Swagger UI | http://localhost:8082/swagger-ui.html |
| OpenAPI | http://localhost:8082/v3/api-docs (export statique : [docs/openapi.yaml](docs/openapi.yaml)) |
| Sante | http://localhost:8082/actuator/health |
| Console H2 | http://localhost:8082/h2-console (`jdbc:h2:mem:portail`, user `sa`) |

## Lancer

```powershell
mvn spring-boot:run
```

```powershell
mvn test
```

Docker :

```powershell
docker build -t smarthealth/portail-rest .
```

```powershell
docker run -p 8082:8082 smarthealth/portail-rest
```

## Donnees de demonstration

Chargees au demarrage (avant que le serveur n'accepte des requetes), coherentes avec les autres services :

- Patients **P001–P004** (memes identifiants que SOAP / GraphQL / gRPC). Vignettes CNAM : P001 `CNAM-123456`, P002 `CNAM-654321` (connues du service SOAP), P003 `CNAM-789012`, P004 `CNAM-345678`.
- Medecins M001 Trabelsi (Cardiologie), M002 Gharbi (Diabétologie), M003 Mejri (Pneumologie), M004 Ben Salah (Médecine d'urgence).
- Creneaux generes sur 21 jours a partir d'aujourd'hui (lun–ven 9h–12h / 14h–16h, urgences 7j/7 8h–20h).
- Rendez-vous passes et a venir, ordonnances (dont une expiree pour P004).

## Ressources

| Methode | Route | Role |
|---|---|---|
| GET | `/api/patients` | Liste des patients |
| GET | `/api/patients/{id}` | Profil patient |
| POST | `/api/patients` | Creer un profil |
| PUT | `/api/patients/{id}` | Mise a jour complete du profil |
| PATCH | `/api/patients/{id}/coordonnees` | Mise a jour partielle des coordonnees / contact d'urgence |
| GET | `/api/patients/{id}/rendez-vous?statut=` | Rendez-vous du patient |
| GET | `/api/patients/{id}/prescriptions?statut=ACTIVE\|DELIVREE\|EXPIREE` | Historique des ordonnances |
| GET | `/api/patients/{id}/interventions` | Ambulances envoyees au patient |
| GET | `/api/ordonnances/{id}` | Detail d'une ordonnance |
| GET | `/api/medecins?specialite=` | Medecins |
| GET | `/api/creneaux?specialite=&medecinId=&date=&disponible=` | Creneaux (par defaut : disponibles, 14 jours) |
| GET/POST | `/api/rendez-vous` | Lister (`patientId`, `medecinId`, `statut`) / prendre un rendez-vous |
| GET/PUT/DELETE | `/api/rendez-vous/{id}` | Consulter / modifier (creneau, motif, type, statut) / supprimer |
| PATCH | `/api/rendez-vous/{id}/annulation` | Annuler (le creneau redevient libre) |
| POST | `/api/urgences/rendez-vous` | **Workflow d'urgence** : reserve le 1er creneau libre (CRITIQUE ≤ 2h, HAUTE ≤ 6h, sinon 24h) ou ouvre un creneau d'urgence dans 30 min |
| POST | `/api/urgences/ambulances` | **Workflow d'urgence** : envoie une ambulance (adresse du patient par defaut) |
| GET | `/api/urgences/ambulances[/{id}]` | Suivi des interventions |
| PATCH | `/api/urgences/ambulances/{id}/statut` | DEPECHEE → EN_ROUTE → SUR_PLACE → TRANSPORT_HOPITAL → TERMINEE / ANNULEE |

Regles metier : un creneau ne peut etre reserve qu'une fois (verrou optimiste `@Version`), un creneau passe n'est pas reservable,
un rendez-vous annule ou termine n'est plus modifiable. Erreurs au format RFC 7807 (`application/problem+json`) :
404 ressource introuvable, 409 conflit metier, 400 validation (avec le detail des champs dans `erreurs`).

## Exemples

```bash
curl "http://localhost:8082/api/creneaux?specialite=Cardiologie"

curl -X POST http://localhost:8082/api/rendez-vous -H "Content-Type: application/json" \
  -d '{"patientId":"P002","creneauId":12,"motif":"Palpitations","type":"CONSULTATION"}'

curl -X PATCH http://localhost:8082/api/patients/P002/coordonnees -H "Content-Type: application/json" \
  -d '{"coordonnees":{"telephone":"+21629000111"}}'

# Etape 3 du workflow : appele par l'orchestrateur apres une alerte gRPC
curl -X POST http://localhost:8082/api/urgences/rendez-vous -H "Content-Type: application/json" \
  -d '{"patientId":"P003","specialite":"Cardiologie","motif":"Crise cardiaque detectee","priorite":"CRITIQUE","alerteId":"ALR-82085D4B"}'
curl -X POST http://localhost:8082/api/urgences/ambulances -H "Content-Type: application/json" \
  -d '{"patientId":"P003","motif":"Suspicion de syndrome coronarien aigu","priorite":"CRITIQUE","alerteId":"ALR-82085D4B"}'
```

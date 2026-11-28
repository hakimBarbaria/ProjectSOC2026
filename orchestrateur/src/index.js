import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { abonnerAuxAlertes } from "./grpc.js";
import { liste, trouver, traiterAlerte } from "./workflow.js";
import { registerWithEureka } from "./eureka.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "200kb" }));

app.get("/health", (_req, res) => res.json({ statut: "UP", service: "orchestrateur", interventions: liste().length }));

// Fallback entry point: the telemetry service can POST its alerts here
// (set ALERTE_WEBHOOK_URL=http://localhost:8085/webhooks/alerte on that service)
app.post("/webhooks/alerte", (req, res) => {
  const alerte = req.body;
  if (!alerte?.id || !alerte?.patient_id || !alerte?.priorite) {
    return res.status(400).json({ erreur: "alerte invalide (id, patient_id, priorite requis)" });
  }
  traiterAlerte(alerte, "webhook"); // runs in the background, answer immediately
  res.status(202).json({ recu: true, alerteId: alerte.id });
});

app.get("/api/interventions", (req, res) => {
  const { patientId } = req.query;
  res.json(patientId ? liste().filter((i) => i.patientId === String(patientId).toUpperCase()) : liste());
});

app.get("/api/interventions/:id", (req, res) => {
  const iv = trouver(req.params.id);
  if (!iv) return res.status(404).json({ erreur: `Intervention ${req.params.id} introuvable` });
  res.json(iv);
});

app.listen(config.port, () => console.log(`Orchestrateur pret sur http://localhost:${config.port}`));
abonnerAuxAlertes((alerte, source) => traiterAlerte(alerte, source));

const deregister = registerWithEureka({ app: "orchestrateur", port: config.port });
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await deregister();
    process.exit(0);
  });
}
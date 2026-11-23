import express from "express";
import cors from "cors";
import { readFileSync } from "node:fs";
import { PROTO_PATH } from "../proto.js";
import { correspond } from "../domain/centrale.js";
import { PRIORITES, REGLES, REGLES_COMBINEES, rangPriorite } from "../domain/seuils.js";

/**
 * Passerelle HTTP (Express) devant la centrale gRPC.
 * Les navigateurs ne parlant pas gRPC nativement, le client web et l'API Gateway
 * consomment ces routes JSON + un flux Server-Sent Events pour le temps reel.
 */
export function creerApp(centrale, { corsOrigins = "*", antiRebondMs, grpcPort } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: corsOrigins === "*" ? true : corsOrigins.split(",").map((s) => s.trim()) }));
  app.use(express.json({ limit: "100kb" }));

  const protoTexte = readFileSync(PROTO_PATH, "utf-8");
  const base = "/api/telemetrie";

  app.get("/health", (_req, res) => {
    res.json({ statut: "UP", service: "telemetrie-grpc", grpcPort, uptime_s: Math.round(process.uptime()), stats: centrale.stats });
  });

  // ------------------------------------------------------------------ documentation
  app.get(`${base}/proto`, (_req, res) => res.type("text/plain; charset=utf-8").send(protoTexte));

  app.get(`${base}/seuils`, (_req, res) => {
    res.json({
      delai_anti_rebond_ms: antiRebondMs,
      regles: REGLES,
      regles_combinees: REGLES_COMBINEES.map(({ test, ...r }) => r)
    });
  });

  // ------------------------------------------------------------------ patients & constantes
  app.get(`${base}/patients`, (_req, res) => res.json(centrale.patients()));

  app.get(`${base}/patients/:id/constantes`, (req, res) => {
    const limite = entier(req.query.limite, 20);
    res.json({ patient_id: req.params.id.toUpperCase(), mesures: centrale.dernieresMesures(req.params.id, limite) });
  });

  /** Injection d'une mesure en JSON (tests, demo, capteurs HTTP). */
  app.post(`${base}/mesures`, (req, res) => {
    const r = centrale.recevoir(req.body ?? {});
    res.status(r.acceptee ? 201 : 400).json({ acceptee: r.acceptee, erreur: r.erreur || undefined, recue_le_ms: r.recue_le_ms, alertes: r.alertes });
  });

  // ------------------------------------------------------------------ alertes
  app.get(`${base}/alertes`, (req, res) => {
    const prioriteMin = String(req.query.prioriteMin ?? "").toUpperCase();
    if (prioriteMin && !PRIORITES.includes(prioriteMin)) {
      return erreur(res, 400, `prioriteMin invalide (valeurs : ${PRIORITES.slice(1).join(", ")})`);
    }
    res.json(
      centrale.listerAlertes({
        patient_id: req.query.patientId,
        priorite_min: prioriteMin || undefined,
        statut: req.query.statut ? String(req.query.statut).toUpperCase() : undefined,
        limite: entier(req.query.limite, 50)
      })
    );
  });

  app.get(`${base}/alertes/:id`, (req, res) => {
    const a = centrale.alerte(req.params.id);
    if (!a) return erreur(res, 404, `Alerte '${req.params.id}' introuvable`);
    res.json(a);
  });

  app.post(`${base}/alertes/:id/acquittement`, (req, res) => {
    const a = centrale.acquitter(req.params.id, req.body?.acquitteePar);
    if (!a) return erreur(res, 404, `Alerte '${req.params.id}' introuvable`);
    res.json(a);
  });

  // ------------------------------------------------------------------ temps reel (SSE)
  /**
   * Flux Server-Sent Events. Parametres : patientId, prioriteMin, mesures=true pour
   * recevoir aussi les constantes en direct.
   * Evenements : "alerte", "alerte-maj", "mesure", "ping".
   */
  app.get(`${base}/flux`, (req, res) => {
    const filtre = {
      patient_id: req.query.patientId,
      priorite_min: rangPriorite(String(req.query.prioriteMin ?? "").toUpperCase())
    };
    const avecMesures = req.query.mesures === "true";

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 3000\n\n");
    const envoyer = (evt, data) => res.write(`event: ${evt}\ndata: ${JSON.stringify(data)}\n\n`);

    const surAlerte = (a) => correspond(a, filtre) && envoyer("alerte", a);
    const surMaj = (a) => correspond(a, filtre) && envoyer("alerte-maj", a);
    const surMesure = (m) => (!filtre.patient_id || m.patient_id === String(filtre.patient_id).toUpperCase()) && envoyer("mesure", m);

    centrale.on("alerte", surAlerte);
    centrale.on("alerte-maj", surMaj);
    if (avecMesures) centrale.on("mesure", surMesure);
    const ping = setInterval(() => envoyer("ping", { t: Date.now() }), 15_000);

    req.on("close", () => {
      clearInterval(ping);
      centrale.off("alerte", surAlerte);
      centrale.off("alerte-maj", surMaj);
      centrale.off("mesure", surMesure);
    });
  });

  // ------------------------------------------------------------------ erreurs
  app.use((req, res) => erreur(res, 404, `Route ${req.method} ${req.path} introuvable`));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === "entity.parse.failed") return erreur(res, 400, "JSON mal forme");
    console.error(err);
    erreur(res, 500, "Erreur interne");
  });

  return app;
}

function entier(v, defaut) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 500) : defaut;
}

function erreur(res, status, detail) {
  res.status(status).type("application/problem+json").json({ status, title: status === 404 ? "Ressource introuvable" : "Requete invalide", detail });
}

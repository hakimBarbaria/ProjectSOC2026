import { config } from "./config.js";
import { CentraleSurveillance } from "./domain/centrale.js";
import { brancherWebhook } from "./domain/webhook.js";
import { demarrerServeurGrpc } from "./grpc/serveur.js";
import { creerApp } from "./http/app.js";
import { registerWithEureka } from "./eureka.js";

const log = (msg) => console.log(`${new Date().toISOString()} ${msg}`);

const centrale = new CentraleSurveillance({
  antiRebondMs: config.alerteAntiRebondMs,
  historiqueMesures: config.historiqueMesures,
  historiqueAlertes: config.historiqueAlertes
});

centrale.on("alerte", (a) => log(`[ALERTE ${a.priorite}] ${a.patient_id} ${a.type} - ${a.message}`));
brancherWebhook(centrale, { url: config.alerteWebhookUrl, prioriteMin: config.alerteWebhookPrioriteMin, log });

const { serveur, port: grpcPort } = await demarrerServeurGrpc(centrale, {
  host: config.grpcHost,
  port: config.grpcPort,
  antiRebondMs: config.alerteAntiRebondMs,
  log
});
log(`Serveur gRPC TelemetrieMedicale a l'ecoute sur ${config.grpcHost}:${grpcPort}`);

const app = creerApp(centrale, { corsOrigins: config.corsOrigins, antiRebondMs: config.alerteAntiRebondMs, grpcPort });
const http = app.listen(config.httpPort, () => log(`Passerelle HTTP/SSE sur http://localhost:${config.httpPort}/api/telemetrie`));

const deregister = registerWithEureka({ app: "telemetrie", port: config.httpPort, log });
async function arreter() {
  log("Arret en cours...");
  await deregister();
  http.close();
  serveur.tryShutdown(() => process.exit(0));
  setTimeout(() => serveur.forceShutdown(), 3000).unref();
}
process.on("SIGINT", arreter);
process.on("SIGTERM", arreter);

import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

const PROTO_PATH = fileURLToPath(new URL("../proto/telemetrie.proto", import.meta.url));
const definition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: Number,
  enums: String,
  defaults: true,
  oneofs: false
});
const { TelemetrieMedicale } = grpc.loadPackageDefinition(definition).smarthealth.telemetrie.v1;

/**
 * Workflow step 1: subscribe to the real-time alert stream (server streaming RPC).
 * Reconnects automatically if the telemetry service restarts.
 */
export function abonnerAuxAlertes(onAlerte, log = console.log) {
  let stopped = false;
  let client;
  let call;

  let retry = null;
  const reconnecter = (raison) => {
    if (stopped || retry) return; // "error" and "end" can both fire for one stream
    retry = setTimeout(() => {
      retry = null;
      connecter();
    }, 3000);
    log(`[gRPC] connexion perdue (${raison}), nouvelle tentative dans 3 s...`);
    call?.removeAllListeners();
    call?.on("error", () => {}); // late errors from the closed stream must not crash the process
    client?.close(); // release the previous channel before opening a new one
  };

  const connecter = () => {
    if (stopped) return;
    client = new TelemetrieMedicale(config.telemetrieGrpc, grpc.credentials.createInsecure());
    call = client.AbonnerAlertes({
      patient_id: "",
      priorite_min: config.prioriteMin,
      inclure_recentes: false
    });
    log(`[gRPC] abonne aux alertes >= ${config.prioriteMin} sur ${config.telemetrieGrpc}`);
    call.on("data", (alerte) => onAlerte(alerte, "gRPC"));
    call.on("error", (e) => {
      if (stopped || e.code === grpc.status.CANCELLED) return;
      reconnecter(e.details || e.message);
    });
    // A server-side close without error (e.g. graceful restart) must also resubscribe.
    call.on("end", () => reconnecter("flux termine par le serveur"));
  };

  connecter();
  return () => {
    stopped = true;
    clearTimeout(retry);
    call?.cancel();
    client?.close();
  };
}
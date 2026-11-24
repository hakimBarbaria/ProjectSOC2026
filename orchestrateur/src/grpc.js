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

  const connecter = () => {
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
      log(`[gRPC] connexion perdue (${e.details || e.message}), nouvelle tentative dans 3 s...`);
      setTimeout(connecter, 3000);
    });
  };

  connecter();
  return () => {
    stopped = true;
    call?.cancel();
    client?.close();
  };
}
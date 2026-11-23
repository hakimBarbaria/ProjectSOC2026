#!/usr/bin/env node
/**
 * Console de la centrale de surveillance : s'abonne en streaming gRPC aux alertes.
 *
 * Usage : node scripts/centrale-surveillance.js [--priorite HAUTE] [--patient P003] [--serveur localhost:50051]
 */
import grpc from "@grpc/grpc-js";
import { TelemetrieMedicale } from "../src/proto.js";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith("--") ? [...acc, [v.slice(2), arr[i + 1]]] : acc), [])
);
const serveur = args.serveur ?? process.env.TELEMETRIE_GRPC ?? "localhost:50051";
const couleurs = { CRITIQUE: "\x1b[41m\x1b[97m", HAUTE: "\x1b[31m", MOYENNE: "\x1b[33m", BASSE: "\x1b[36m" };
const reset = "\x1b[0m";

const client = new TelemetrieMedicale(serveur, grpc.credentials.createInsecure());

function abonner() {
  const call = client.AbonnerAlertes({
    patient_id: args.patient?.toUpperCase() ?? "",
    priorite_min: args.priorite?.toUpperCase() ?? "MOYENNE",
    inclure_recentes: true
  });
  console.log(`Centrale connectee a ${serveur} - en attente d'alertes (priorite >= ${args.priorite ?? "MOYENNE"})...`);
  call.on("data", (a) => {
    const heure = new Date(a.horodatage_ms).toLocaleTimeString("fr-FR");
    console.log(`${couleurs[a.priorite] ?? ""}[${heure}] ${a.priorite.padEnd(8)} ${a.patient_id} ${a.type}${reset} ${a.message} (${a.id})`);
  });
  call.on("error", (e) => {
    if (e.code === grpc.status.CANCELLED) return;
    console.error(`Connexion perdue (${e.details || e.message}), nouvelle tentative dans 3 s...`);
    setTimeout(abonner, 3000);
  });
  process.once("SIGINT", () => {
    call.cancel();
    client.close();
  });
}

abonner();

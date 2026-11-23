#!/usr/bin/env node
/**
 * Simulation multi-patients : lance un capteur virtuel par patient, avec un scenario
 * coherent avec son dossier (cf. tableau de bord GraphQL) :
 *   P001 insuffisance cardiaque -> tachycardie
 *   P002 asthme                 -> detresse respiratoire
 *   P003 post-infarctus         -> crise cardiaque
 *   P004 diabete type 2         -> chute
 *
 * Usage : node scripts/simulation.js [--nombre 40] [--intervalle 1000] [--serveur localhost:50051]
 */
import { demarrerCapteur } from "./capteur-virtuel.js";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith("--") ? [...acc, [v.slice(2), arr[i + 1]]] : acc), [])
);
const commun = {
  serveur: args.serveur,
  nombre: args.nombre ? Number(args.nombre) : 40,
  intervalle: args.intervalle ? Number(args.intervalle) : 1000
};

const capteurs = [
  { patient: "P001", capteur: "CAP-P001-CARDIO", scenario: "tachycardie", mode: "direct" },
  { patient: "P002", capteur: "CAP-P002-OXY", scenario: "detresse-respiratoire", mode: "direct" },
  { patient: "P003", capteur: "CAP-P003-CARDIO", scenario: "crise-cardiaque", mode: "direct" },
  { patient: "P004", capteur: "CAP-P004-ACCEL", scenario: "chute", mode: "flux" }
];

const resultats = await Promise.allSettled(capteurs.map((c) => demarrerCapteur({ ...commun, ...c })));
resultats.forEach((r, i) => {
  if (r.status === "rejected") console.error(`[${capteurs[i].capteur}] erreur : ${r.reason.message}`);
});
console.log("Simulation terminee.");

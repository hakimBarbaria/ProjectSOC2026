#!/usr/bin/env node
/**
 * Capteur IoT virtuel : simule un objet connecte medical porte par un patient a domicile
 * et envoie ses mesures en streaming gRPC a la centrale de surveillance.
 *
 * Usage :
 *   node scripts/capteur-virtuel.js --patient P003 --scenario crise-cardiaque
 *   node scripts/capteur-virtuel.js --patient P001 --scenario chute --mode flux --nombre 20 --intervalle 500
 *
 * Options :
 *   --serveur     adresse gRPC (defaut : $TELEMETRIE_GRPC ou localhost:50051)
 *   --patient     identifiant patient (defaut P001)
 *   --capteur     identifiant capteur (defaut CAP-<patient>-MULTI)
 *   --scenario    normal | tachycardie | crise-cardiaque | detresse-respiratoire | chute | hypertension | fievre
 *   --mode        direct (bidirectionnel, accuse par mesure) | flux (client streaming, resume final)
 *   --nombre      nombre de mesures (defaut 30 ; 0 = infini)
 *   --intervalle  delai entre deux mesures en ms (defaut 1000)
 */
import grpc from "@grpc/grpc-js";
import { pathToFileURL } from "node:url";
import { TelemetrieMedicale } from "../src/proto.js";

export const SCENARIOS = {
  normal: () => ({}),
  // Montee progressive de la frequence cardiaque
  tachycardie: (p) => ({ frequence_cardiaque: 80 + p * 60, spo2: 97 - p * 3 }),
  // Tachycardie extreme + desaturation : crise cardiaque
  "crise-cardiaque": (p) => ({
    frequence_cardiaque: 80 + p * 85,
    spo2: 97 - p * 12,
    tension_systolique: 125 - p * 40,
    tension_diastolique: 80 - p * 25,
    frequence_respiratoire: 16 + p * 10
  }),
  "detresse-respiratoire": (p) => ({ frequence_respiratoire: 16 + p * 22, spo2: 97 - p * 16, frequence_cardiaque: 85 + p * 30 }),
  hypertension: (p) => ({ tension_systolique: 130 + p * 70, tension_diastolique: 85 + p * 40 }),
  fievre: (p) => ({ temperature: 36.8 + p * 3.6, frequence_cardiaque: 80 + p * 25 }),
  // Chute brutale aux 2/3 du scenario (toutes les 30 mesures en mode infini)
  chute: (_p, i, total) =>
    (total > 0 ? i === Math.floor((total * 2) / 3) : i % 30 === 20) ? { chute_detectee: true, acceleration_g: 3.8 } : {}
};

const bruit = (amplitude) => (Math.random() * 2 - 1) * amplitude;

/** Genere la i-eme mesure du scenario (progression 0 -> 1 sur le premier tiers puis plateau). */
export function genererMesure({ patient, capteur, scenario }, i, total) {
  const progression = total > 0 ? Math.min(1, Math.max(0, (i - total / 3) / (total / 3))) : Math.min(1, i / 30);
  const base = {
    frequence_cardiaque: 75 + bruit(4),
    spo2: 97 + bruit(1),
    temperature: 36.8 + bruit(0.2),
    tension_systolique: 125 + bruit(5),
    tension_diastolique: 80 + bruit(3),
    frequence_respiratoire: 15 + bruit(2)
  };
  const deviation = (SCENARIOS[scenario] ?? SCENARIOS.normal)(progression, i, total);
  const m = { ...base, ...deviation };
  return {
    capteur_id: capteur,
    patient_id: patient,
    horodatage_ms: Date.now(),
    frequence_cardiaque: Math.round(m.frequence_cardiaque + (deviation.frequence_cardiaque ? bruit(2) : 0)),
    spo2: Math.min(100, Math.round(m.spo2)),
    temperature: Math.round(m.temperature * 10) / 10,
    tension_systolique: Math.round(m.tension_systolique),
    tension_diastolique: Math.round(m.tension_diastolique),
    frequence_respiratoire: Math.round(m.frequence_respiratoire),
    chute_detectee: Boolean(m.chute_detectee),
    ...(m.acceleration_g ? { acceleration_g: m.acceleration_g } : {})
  };
}

/**
 * Demarre un capteur. Retourne une promesse resolue a la fin de l'emission.
 */
export function demarrerCapteur({
  serveur = process.env.TELEMETRIE_GRPC ?? "localhost:50051",
  patient = "P001",
  capteur,
  scenario = "normal",
  mode = "direct",
  nombre = 30,
  intervalle = 1000,
  log = console.log
} = {}) {
  capteur ??= `CAP-${patient}-MULTI`;
  if (!SCENARIOS[scenario]) throw new Error(`Scenario inconnu : ${scenario} (${Object.keys(SCENARIOS).join(", ")})`);
  const client = new TelemetrieMedicale(serveur, grpc.credentials.createInsecure());
  const options = { patient, capteur, scenario };
  log(`[${capteur}] connexion a ${serveur} - patient ${patient}, scenario "${scenario}", mode ${mode}`);

  return new Promise((resolve, reject) => {
    let call;
    if (mode === "flux") {
      call = client.EnvoyerFluxMesures((err, resume) => {
        client.close();
        if (err) return reject(err);
        log(`[${capteur}] resume : ${resume.mesures_recues} mesures acceptees, ${resume.mesures_rejetees} rejetees, ` +
          `${resume.alertes_declenchees} alertes (${resume.alerte_ids.join(", ") || "aucune"}) en ${resume.duree_ms} ms`);
        resolve(resume);
      });
    } else {
      call = client.SurveillerEnDirect();
      call.on("data", (accuse) => {
        if (!accuse.acceptee) log(`[${capteur}] mesure rejetee : ${accuse.erreur}`);
        for (const a of accuse.alertes) log(`[${capteur}] <<< ALERTE ${a.priorite} ${a.type} : ${a.message} (${a.id})`);
      });
      call.on("end", () => {
        client.close();
        resolve();
      });
    }
    call.on("error", (err) => {
      client.close();
      reject(err);
    });

    let i = 0;
    const tick = () => {
      if (nombre > 0 && i >= nombre) {
        clearInterval(timer);
        call.end();
        return;
      }
      const m = genererMesure(options, i, nombre);
      call.write(m);
      log(`[${capteur}] >>> FC ${m.frequence_cardiaque} bpm | SpO2 ${m.spo2}% | T ${m.temperature}°C | TA ${m.tension_systolique}/${m.tension_diastolique} | FR ${m.frequence_respiratoire}${m.chute_detectee ? " | CHUTE" : ""}`);
      i++;
    };
    const timer = setInterval(tick, intervalle);
    tick();
    const stop = () => {
      clearInterval(timer);
      call.end();
    };
    process.once("SIGINT", stop);
  });
}

function lireArguments(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const cle = argv[i].slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      args[cle] = val;
    }
  }
  return args;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = lireArguments(process.argv.slice(2));
  demarrerCapteur({
    serveur: a.serveur,
    patient: a.patient?.toUpperCase(),
    capteur: a.capteur,
    scenario: a.scenario,
    mode: a.mode,
    nombre: a.nombre !== undefined ? Number(a.nombre) : undefined,
    intervalle: a.intervalle !== undefined ? Number(a.intervalle) : undefined
  }).catch((e) => {
    console.error(`Erreur : ${e.message}`);
    process.exit(1);
  });
}

import grpc from "@grpc/grpc-js";
import { TelemetrieMedicale } from "../proto.js";
import { correspond } from "../domain/centrale.js";
import { rangPriorite, REGLES } from "../domain/seuils.js";

/**
 * Implementation du service gRPC TelemetrieMedicale.
 * @param {import("../domain/centrale.js").CentraleSurveillance} centrale
 * @param {{ antiRebondMs: number, log?: (msg: string) => void }} options
 */
export function creerImplementation(centrale, { antiRebondMs, log = () => {} }) {
  const versAccuse = (r) => ({
    acceptee: r.acceptee,
    erreur: r.erreur,
    recue_le_ms: r.recue_le_ms,
    alertes: r.alertes
  });

  return {
    /** Streaming client : flux de mesures -> resume. */
    EnvoyerFluxMesures(call, callback) {
      const debut = Date.now();
      const resume = { capteur_id: "", patient_id: "", mesures_recues: 0, mesures_rejetees: 0, alertes_declenchees: 0, alerte_ids: [] };
      call.on("data", (mesure) => {
        const r = centrale.recevoir(mesure);
        resume.capteur_id ||= r.mesure.capteur_id;
        resume.patient_id ||= r.mesure.patient_id;
        if (r.acceptee) resume.mesures_recues++;
        else resume.mesures_rejetees++;
        resume.alertes_declenchees += r.alertes.length;
        resume.alerte_ids.push(...r.alertes.map((a) => a.id));
      });
      call.on("end", () => {
        log(`[gRPC] flux ${resume.capteur_id || "?"} termine : ${resume.mesures_recues} mesures, ${resume.alertes_declenchees} alertes`);
        callback(null, { ...resume, duree_ms: Date.now() - debut });
      });
      call.on("error", () => {}); // client annule : rien a renvoyer
    },

    /** Streaming bidirectionnel : un accuse par mesure, avec les alertes declenchees. */
    SurveillerEnDirect(call) {
      call.on("data", (mesure) => {
        const r = centrale.recevoir(mesure);
        call.write(versAccuse(r));
      });
      call.on("end", () => call.end());
      call.on("error", () => {});
    },

    /** Unaire. */
    EnvoyerMesure(call, callback) {
      callback(null, versAccuse(centrale.recevoir(call.request)));
    },

    /** Streaming serveur : diffusion des alertes en temps reel. */
    AbonnerAlertes(call) {
      const filtre = {
        patient_id: call.request.patient_id || undefined,
        priorite_min: rangPriorite(call.request.priorite_min),
        statut: call.request.statut
      };
      if (call.request.inclure_recentes) {
        centrale
          .listerAlertes({ ...call.request, statut: "NOUVELLE", limite: call.request.limite || 50 })
          .reverse()
          .forEach((a) => call.write(a));
      }
      const surAlerte = (a) => {
        if (correspond(a, filtre)) call.write(a);
      };
      centrale.on("alerte", surAlerte);
      log(`[gRPC] abonne aux alertes (patient=${filtre.patient_id ?? "*"}, priorite>=${call.request.priorite_min})`);
      const fin = () => centrale.off("alerte", surAlerte);
      call.on("cancelled", fin);
      call.on("close", fin);
      call.on("error", fin);
    },

    /** Streaming serveur : constantes d'un patient en direct. */
    SuivreConstantes(call) {
      const patientId = String(call.request.patient_id || "").toUpperCase();
      if (!patientId) {
        call.destroy({ code: grpc.status.INVALID_ARGUMENT, details: "patient_id obligatoire" });
        return;
      }
      const surMesure = (m) => {
        if (m.patient_id === patientId) call.write(m);
      };
      centrale.on("mesure", surMesure);
      const fin = () => centrale.off("mesure", surMesure);
      call.on("cancelled", fin);
      call.on("close", fin);
      call.on("error", fin);
    },

    DernieresConstantes(call, callback) {
      const patientId = String(call.request.patient_id || "").toUpperCase();
      if (!patientId) {
        return callback({ code: grpc.status.INVALID_ARGUMENT, details: "patient_id obligatoire" });
      }
      callback(null, { patient_id: patientId, mesures: centrale.dernieresMesures(patientId, call.request.limite || 20) });
    },

    ListerAlertes(call, callback) {
      callback(null, { alertes: centrale.listerAlertes(call.request) });
    },

    AcquitterAlerte(call, callback) {
      const { alerte_id, acquittee_par } = call.request;
      const a = centrale.acquitter(alerte_id, acquittee_par);
      if (!a) return callback({ code: grpc.status.NOT_FOUND, details: `Alerte '${alerte_id}' introuvable` });
      callback(null, a);
    },

    ObtenirSeuils(_call, callback) {
      callback(null, { regles: REGLES, delai_anti_rebond_ms: antiRebondMs });
    }
  };
}

/**
 * Demarre le serveur gRPC. Retourne { serveur, port }.
 */
export function demarrerServeurGrpc(centrale, { host = "0.0.0.0", port = 50051, antiRebondMs = 30_000, log } = {}) {
  const serveur = new grpc.Server({
    "grpc.keepalive_time_ms": 30_000,
    "grpc.keepalive_permit_without_calls": 1
  });
  serveur.addService(TelemetrieMedicale.service, creerImplementation(centrale, { antiRebondMs, log }));
  return new Promise((resolve, reject) => {
    serveur.bindAsync(`${host}:${port}`, grpc.ServerCredentials.createInsecure(), (err, portEffectif) => {
      if (err) return reject(err);
      resolve({ serveur, port: portEffectif });
    });
  });
}

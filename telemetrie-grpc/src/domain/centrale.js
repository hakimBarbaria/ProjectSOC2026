import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import { evaluerMesure, normaliserMesure, validerMesure, rangPriorite } from "./seuils.js";

/**
 * Centrale de surveillance : recoit les mesures, detecte les alertes,
 * conserve un historique en memoire et diffuse les evenements temps reel.
 *
 * Evenements emis :
 *   - "mesure"      (mesure)  : toute mesure acceptee
 *   - "alerte"      (alerte)  : nouvelle alerte (apres anti-rebond)
 *   - "alerte-maj"  (alerte)  : alerte acquittee
 */
export class CentraleSurveillance extends EventEmitter {
  constructor({ antiRebondMs = 30_000, historiqueMesures = 500, historiqueAlertes = 1000, horloge = Date.now } = {}) {
    super();
    this.setMaxListeners(0); // un abonne par flux gRPC / SSE
    this.antiRebondMs = antiRebondMs;
    this.maxMesures = historiqueMesures;
    this.maxAlertes = historiqueAlertes;
    this.horloge = horloge;
    /** @type {Map<string, object[]>} patientId -> mesures (plus ancienne en premier) */
    this.mesures = new Map();
    /** @type {object[]} alertes (plus ancienne en premier) */
    this.alertes = [];
    /** @type {Map<string, {priorite: string, horodatage: number}>} "patient|type" -> derniere emission */
    this.dernieresEmissions = new Map();
    this.stats = { mesuresRecues: 0, mesuresRejetees: 0, alertesEmises: 0, alertesFiltrees: 0, demarrage: this.horloge() };
  }

  /**
   * Traite une mesure brute. Retourne { acceptee, erreur, recue_le_ms, mesure, alertes }.
   */
  recevoir(brute) {
    const recue_le_ms = this.horloge();
    const mesure = normaliserMesure(brute, recue_le_ms);
    const erreur = validerMesure(mesure);
    if (erreur) {
      this.stats.mesuresRejetees++;
      return { acceptee: false, erreur, recue_le_ms, mesure, alertes: [] };
    }

    this.stats.mesuresRecues++;
    const historique = this.mesures.get(mesure.patient_id) ?? [];
    historique.push(mesure);
    if (historique.length > this.maxMesures) historique.splice(0, historique.length - this.maxMesures);
    this.mesures.set(mesure.patient_id, historique);
    this.emit("mesure", mesure);

    const alertes = [];
    for (const detection of evaluerMesure(mesure)) {
      if (this.#estRebond(mesure.patient_id, detection, recue_le_ms)) {
        this.stats.alertesFiltrees++;
        continue;
      }
      const alerte = {
        id: `ALR-${randomUUID().slice(0, 8).toUpperCase()}`,
        patient_id: mesure.patient_id,
        capteur_id: mesure.capteur_id,
        ...detection,
        horodatage_ms: recue_le_ms,
        statut: "NOUVELLE",
        acquittee_par: "",
        acquittee_le_ms: 0,
        mesure
      };
      this.alertes.push(alerte);
      if (this.alertes.length > this.maxAlertes) this.alertes.splice(0, this.alertes.length - this.maxAlertes);
      this.stats.alertesEmises++;
      alertes.push(alerte);
      this.emit("alerte", alerte);
    }
    return { acceptee: true, erreur: "", recue_le_ms, mesure, alertes };
  }

  /**
   * Anti-rebond : une alerte de meme type pour le meme patient n'est re-emise que si
   * le delai est ecoule ou si la priorite s'aggrave.
   */
  #estRebond(patientId, detection, maintenant) {
    const cle = `${patientId}|${detection.type}`;
    const precedente = this.dernieresEmissions.get(cle);
    const aggravation = precedente && rangPriorite(detection.priorite) > rangPriorite(precedente.priorite);
    if (precedente && !aggravation && maintenant - precedente.horodatage < this.antiRebondMs) {
      return true;
    }
    this.dernieresEmissions.set(cle, { priorite: detection.priorite, horodatage: maintenant });
    return false;
  }

  dernieresMesures(patientId, limite = 20) {
    const h = this.mesures.get(String(patientId).toUpperCase()) ?? [];
    return h.slice(-Math.max(1, limite)).reverse();
  }

  /** Liste les alertes, plus recentes en premier. */
  listerAlertes({ patient_id, priorite_min, statut, limite = 50 } = {}) {
    const min = rangPriorite(priorite_min);
    const out = [];
    for (let i = this.alertes.length - 1; i >= 0 && out.length < (limite > 0 ? limite : 50); i--) {
      const a = this.alertes[i];
      if (correspond(a, { patient_id, priorite_min: min, statut })) out.push(a);
    }
    return out;
  }

  alerte(id) {
    return this.alertes.find((a) => a.id === id) ?? null;
  }

  acquitter(id, par) {
    const a = this.alerte(id);
    if (!a) return null;
    if (a.statut !== "ACQUITTEE") {
      a.statut = "ACQUITTEE";
      a.acquittee_par = par || "centrale";
      a.acquittee_le_ms = this.horloge();
      this.emit("alerte-maj", a);
    }
    return a;
  }

  patients() {
    const ids = new Set([...this.mesures.keys(), ...this.alertes.map((a) => a.patient_id)]);
    return [...ids].sort().map((id) => {
      const h = this.mesures.get(id) ?? [];
      const actives = this.alertes.filter((a) => a.patient_id === id && a.statut === "NOUVELLE");
      const pire = actives.reduce((max, a) => (rangPriorite(a.priorite) > rangPriorite(max) ? a.priorite : max), "PRIORITE_INCONNUE");
      return {
        patient_id: id,
        derniere_mesure: h.at(-1) ?? null,
        nombre_mesures: h.length,
        alertes_actives: actives.length,
        priorite_max_active: pire === "PRIORITE_INCONNUE" ? null : pire
      };
    });
  }
}

/** Filtre commun aux listes et aux abonnements. `priorite_min` est un rang numerique. */
export function correspond(alerte, { patient_id, priorite_min = 0, statut }) {
  if (patient_id && alerte.patient_id !== String(patient_id).toUpperCase()) return false;
  if (priorite_min && rangPriorite(alerte.priorite) < priorite_min) return false;
  if (statut && statut !== "STATUT_ALERTE_INCONNU" && alerte.statut !== statut) return false;
  return true;
}

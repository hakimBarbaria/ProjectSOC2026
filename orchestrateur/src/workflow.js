import { verifierDroitsCNAM, rest, graphql, telemetrie } from "./clients.js";
import { config } from "./config.js";

const PRIORITES = ["PRIORITE_INCONNUE", "BASSE", "MOYENNE", "HAUTE", "CRITIQUE"];
const rang = (p) => Math.max(0, PRIORITES.indexOf(p));

const SPECIALITE = {
  CRISE_CARDIAQUE: "Cardiologie",
  TACHYCARDIE: "Cardiologie",
  BRADYCARDIE: "Cardiologie",
  HYPERTENSION: "Cardiologie",
  HYPOTENSION: "Cardiologie",
  HYPOXIE: "Pneumologie",
  DETRESSE_RESPIRATOIRE: "Pneumologie"
};

// In-memory store of workflow runs
const interventions = [];
const dejaTraitees = new Set();
const recents = new Map(); // patientId -> { iv, rang, ts }
let compteur = 0;

export const liste = () => interventions;
export const trouver = (id) => interventions.find((i) => i.id === id);

export async function traiterAlerte(alerte, source = "inconnue", log = console.log) {
  if (rang(alerte.priorite) < rang(config.prioriteMin)) return null; // below threshold
  if (dejaTraitees.has(alerte.id)) return null; // same alert received by gRPC AND webhook
  dejaTraitees.add(alerte.id);
  if (dejaTraitees.size > 5000) dejaTraitees.delete(dejaTraitees.values().next().value); // bounded memory

  // One sensor reading can raise several alerts (e.g. heart attack + tachycardia + hypoxia).
  // Merge them into the running intervention instead of dispatching a second ambulance.
  const prec = recents.get(alerte.patient_id);
  if (prec && Date.now() - prec.ts < config.fusionMs && rang(alerte.priorite) <= prec.rang) {
    prec.iv.alertesLiees.push({ id: alerte.id, type: alerte.type, priorite: alerte.priorite, message: alerte.message });
    telemetrie.acquitter(alerte.id, `Orchestrateur ${prec.iv.id}`).catch(() => {});
    log(`[workflow] alerte ${alerte.id} (${alerte.type}) rattachee a ${prec.iv.id}`);
    return prec.iv;
  }

  const iv = {
    id: `INT-${String(++compteur).padStart(4, "0")}`,
    alerteId: alerte.id,
    patientId: alerte.patient_id,
    source,
    statut: "EN_COURS",
    debut: new Date().toISOString(),
    alerte: {
      type: alerte.type,
      priorite: alerte.priorite,
      message: alerte.message,
      parametre: alerte.parametre,
      valeur: alerte.valeur
    },
    alertesLiees: [],
    etapes: [],
    decision: {},
    fiche: null
  };
  interventions.unshift(iv);
  recents.set(alerte.patient_id, { iv, rang: rang(alerte.priorite), ts: Date.now() });
  log(`[workflow] ${iv.id} demarre: ${alerte.patient_id} ${alerte.type} (${alerte.priorite}) via ${source}`);

  // Runs one step, records its result and duration. Never throws.
  const etape = async (nom, protocole, fn) => {
    const e = { nom, protocole, statut: "EN_COURS" };
    iv.etapes.push(e);
    const t0 = Date.now();
    try {
      e.resultat = await fn();
      e.statut = "OK";
    } catch (err) {
      e.statut = "ECHEC";
      e.erreur = err.message;
      log(`[workflow] ${iv.id} etape "${nom}" en echec: ${err.message}`);
    }
    e.dureeMs = Date.now() - t0;
    return e;
  };

  // Step 1: alert received (gRPC)
  iv.etapes.push({
    nom: "Reception de l'alerte",
    protocole: source === "webhook" ? "HTTP (webhook)" : "gRPC",
    statut: "OK",
    resultat: { alerteId: alerte.id, type: alerte.type, priorite: alerte.priorite }
  });

  // Step 2: patient record (REST) + insurance rights (SOAP)
  let patient = null;
  await etape("Dossier patient", "REST", async () => {
    patient = await rest.patient(alerte.patient_id);
    return { id: patient.id, nom: `${patient.prenom} ${patient.nom}`, vignette: patient.numeroVignetteCNAM };
  });
  if (!patient) {
    iv.statut = "ECHEC";
    iv.fin = new Date().toISOString();
    return iv;
  }

  const assurance = await etape("Verification des droits CNAM", "SOAP", () =>
    verifierDroitsCNAM({
      patientId: patient.id,
      numeroVignetteCNAM: patient.numeroVignetteCNAM,
      codeActe: "C"
    })
  );
  // Business rule: a life-threatening emergency is NEVER blocked by an insurance problem.
  iv.decision.droitsCNAM = assurance.statut === "OK" ? assurance.resultat.droitsValides : null;
  iv.decision.tauxRemboursement = assurance.resultat?.tauxRemboursement ?? 0;

  // Step 3: ambulance (CRITIQUE) or urgent appointment (HAUTE) via REST
  const motif = `${alerte.type}: ${alerte.message}`.slice(0, 250);
  if (alerte.priorite === "CRITIQUE") {
    iv.decision.action = "AMBULANCE";
    await etape("Envoi d'une ambulance", "REST", async () => {
      const r = await rest.envoyerAmbulance({
        patientId: patient.id,
        motif,
        priorite: "CRITIQUE",
        alerteId: alerte.id
      });
      iv.decision.reference = { ambulanceId: r.id, vehicule: r.vehicule, delaiEstimeMinutes: r.delaiEstimeMinutes };
      return r;
    });
  } else {
    iv.decision.action = "RENDEZ_VOUS_URGENCE";
    await etape("Reservation d'un creneau d'urgence", "REST", async () => {
      const corps = { patientId: patient.id, motif, priorite: alerte.priorite, alerteId: alerte.id };
      let r;
      try {
        r = await rest.reserverUrgence({ ...corps, specialite: SPECIALITE[alerte.type] });
      } catch (e) {
        if (e.status !== 404) throw e;
        r = await rest.reserverUrgence(corps); // unknown specialty -> any doctor
      }
      iv.decision.reference = { rendezVousId: r.id, debut: r.creneau?.debut, medecin: r.creneau?.medecin?.nom };
      return r;
    });
  }

  // Step 4: consolidated emergency sheet (GraphQL)
  await etape("Synchronisation de l'alerte vers le tableau de bord", "GraphQL", () => graphql.ajouterAlerte(alerte));
  await etape("Fiche d'intervention consolidee", "GraphQL", async () => {
    iv.fiche = await graphql.fiche(patient.id);
    return { patient: iv.fiche ? `${iv.fiche.prenom} ${iv.fiche.nom}` : "introuvable dans le dashboard" };
  });

  // Step 5: acknowledge the alert in the telemetry service
  await etape("Acquittement de l'alerte", "HTTP (gRPC gateway)", () =>
    telemetrie.acquitter(alerte.id, `Orchestrateur ${iv.id}`)
  );

  const echecs = iv.etapes.filter((e) => e.statut === "ECHEC");
  iv.statut = echecs.length === 0 ? "TERMINEE" : "PARTIELLE";
  iv.fin = new Date().toISOString();
  log(`[workflow] ${iv.id} ${iv.statut} (${iv.decision.action})`);
  return iv;
}
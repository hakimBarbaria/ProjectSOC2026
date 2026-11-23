/**
 * Moteur de detection des depassements de seuils critiques.
 * Fonctions pures : aucune dependance a gRPC ni a Express.
 */

export const PRIORITES = ["PRIORITE_INCONNUE", "BASSE", "MOYENNE", "HAUTE", "CRITIQUE"];

export const rangPriorite = (p) => Math.max(0, PRIORITES.indexOf(p));

/** Libelles et unites des constantes mesurees. */
export const PARAMETRES = {
  frequence_cardiaque: { libelle: "Frequence cardiaque", unite: "bpm", min: 0, max: 300 },
  spo2: { libelle: "SpO2", unite: "%", min: 0, max: 100 },
  temperature: { libelle: "Temperature", unite: "°C", min: 25, max: 45 },
  tension_systolique: { libelle: "Tension systolique", unite: "mmHg", min: 30, max: 300 },
  tension_diastolique: { libelle: "Tension diastolique", unite: "mmHg", min: 20, max: 200 },
  frequence_respiratoire: { libelle: "Frequence respiratoire", unite: "/min", min: 0, max: 80 },
  acceleration_g: { libelle: "Acceleration", unite: "g", min: 0, max: 50 }
};

/**
 * Regles simples (une constante comparee a un seuil). Elles sont evaluees toutes ;
 * pour un meme type d'alerte, seule la plus prioritaire est retenue.
 */
export const REGLES = [
  // Coeur
  { parametre: "frequence_cardiaque", operateur: ">=", valeur: 150, type: "CRISE_CARDIAQUE", priorite: "CRITIQUE", description: "Tachycardie extreme : suspicion de crise cardiaque" },
  { parametre: "frequence_cardiaque", operateur: "<=", valeur: 40, type: "CRISE_CARDIAQUE", priorite: "CRITIQUE", description: "Bradycardie extreme : risque d'arret cardiaque" },
  { parametre: "frequence_cardiaque", operateur: ">", valeur: 120, type: "TACHYCARDIE", priorite: "HAUTE", description: "Tachycardie" },
  { parametre: "frequence_cardiaque", operateur: ">", valeur: 100, type: "TACHYCARDIE", priorite: "MOYENNE", description: "Frequence cardiaque elevee" },
  { parametre: "frequence_cardiaque", operateur: "<", valeur: 50, type: "BRADYCARDIE", priorite: "HAUTE", description: "Bradycardie" },
  // Oxygenation
  { parametre: "spo2", operateur: "<", valeur: 85, type: "HYPOXIE", priorite: "CRITIQUE", description: "Desaturation severe" },
  { parametre: "spo2", operateur: "<", valeur: 90, type: "HYPOXIE", priorite: "HAUTE", description: "Desaturation" },
  { parametre: "spo2", operateur: "<", valeur: 94, type: "HYPOXIE", priorite: "MOYENNE", description: "SpO2 basse" },
  // Respiration
  { parametre: "frequence_respiratoire", operateur: ">", valeur: 30, type: "DETRESSE_RESPIRATOIRE", priorite: "CRITIQUE", description: "Polypnee severe : detresse respiratoire" },
  { parametre: "frequence_respiratoire", operateur: "<", valeur: 8, type: "DETRESSE_RESPIRATOIRE", priorite: "CRITIQUE", description: "Bradypnee severe : detresse respiratoire" },
  { parametre: "frequence_respiratoire", operateur: ">", valeur: 24, type: "DETRESSE_RESPIRATOIRE", priorite: "HAUTE", description: "Polypnee" },
  // Tension arterielle
  { parametre: "tension_systolique", operateur: ">=", valeur: 180, type: "HYPERTENSION", priorite: "CRITIQUE", description: "Crise hypertensive" },
  { parametre: "tension_diastolique", operateur: ">=", valeur: 120, type: "HYPERTENSION", priorite: "CRITIQUE", description: "Crise hypertensive (diastolique)" },
  { parametre: "tension_systolique", operateur: ">=", valeur: 160, type: "HYPERTENSION", priorite: "HAUTE", description: "Hypertension severe" },
  { parametre: "tension_systolique", operateur: "<", valeur: 80, type: "HYPOTENSION", priorite: "CRITIQUE", description: "Hypotension severe : risque de choc" },
  { parametre: "tension_systolique", operateur: "<", valeur: 90, type: "HYPOTENSION", priorite: "HAUTE", description: "Hypotension" },
  // Temperature
  { parametre: "temperature", operateur: ">=", valeur: 40, type: "HYPERTHERMIE", priorite: "HAUTE", description: "Hyperthermie majeure" },
  { parametre: "temperature", operateur: ">=", valeur: 38.5, type: "HYPERTHERMIE", priorite: "MOYENNE", description: "Fievre" },
  { parametre: "temperature", operateur: "<", valeur: 35, type: "HYPOTHERMIE", priorite: "HAUTE", description: "Hypothermie" },
  // Accelerometre
  { parametre: "chute_detectee", operateur: "==", valeur: 1, type: "CHUTE", priorite: "CRITIQUE", description: "Chute detectee par l'accelerometre" }
];

/**
 * Regles combinees : plusieurs constantes anormales simultanement aggravent le diagnostic.
 */
export const REGLES_COMBINEES = [
  {
    type: "CRISE_CARDIAQUE",
    priorite: "CRITIQUE",
    parametre: "frequence_cardiaque",
    description: "Tachycardie > 120 bpm avec SpO2 < 90 % : suspicion de syndrome coronarien aigu",
    test: (m) => m.frequence_cardiaque > 120 && m.spo2 < 90,
    seuil: 120
  },
  {
    type: "DETRESSE_RESPIRATOIRE",
    priorite: "CRITIQUE",
    parametre: "frequence_respiratoire",
    description: "Polypnee > 24/min avec SpO2 < 90 % : detresse respiratoire",
    test: (m) => m.frequence_respiratoire > 24 && m.spo2 < 90,
    seuil: 24
  }
];

const COMPARATEURS = {
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
  "==": (a, b) => a === b
};

const estDefini = (v) => v !== undefined && v !== null && !Number.isNaN(v);

/**
 * Normalise une mesure recue (gRPC ou JSON) : champs absents -> undefined, horodatage par defaut.
 */
export function normaliserMesure(brute, maintenant = Date.now()) {
  const m = {
    capteur_id: String(brute.capteur_id ?? "").trim(),
    patient_id: String(brute.patient_id ?? "").trim().toUpperCase(),
    horodatage_ms: Number(brute.horodatage_ms) > 0 ? Number(brute.horodatage_ms) : maintenant,
    chute_detectee: Boolean(brute.chute_detectee)
  };
  for (const p of Object.keys(PARAMETRES)) {
    if (estDefini(brute[p]) && brute[p] !== "") m[p] = Number(brute[p]);
  }
  return m;
}

/**
 * Verifie la coherence d'une mesure normalisee. Retourne un message d'erreur ou null.
 */
export function validerMesure(m) {
  if (!m.capteur_id) return "capteur_id obligatoire";
  if (!/^P\d{3,}$/.test(m.patient_id)) return "patient_id invalide (format attendu : P001)";
  const constantes = Object.keys(PARAMETRES).filter((p) => estDefini(m[p]));
  if (constantes.length === 0 && !m.chute_detectee) return "la mesure ne contient aucune constante";
  for (const p of constantes) {
    const { min, max, libelle } = PARAMETRES[p];
    if (!Number.isFinite(m[p]) || m[p] < min || m[p] > max) {
      return `${libelle} hors plage physiologique plausible (${min}-${max}) : ${m[p]}`;
    }
  }
  if (m.horodatage_ms > Date.now() + 60_000) return "horodatage dans le futur";
  return null;
}

/**
 * Evalue une mesure normalisee et retourne la liste des alertes detectees
 * (une seule par type, la plus prioritaire), triees par priorite decroissante.
 * Chaque element : { type, priorite, parametre, valeur, seuil, message }.
 */
export function evaluerMesure(m) {
  const parType = new Map();
  const retenir = (a) => {
    const actuelle = parType.get(a.type);
    if (!actuelle || rangPriorite(a.priorite) > rangPriorite(actuelle.priorite)) parType.set(a.type, a);
  };

  for (const r of REGLES) {
    const brute = r.parametre === "chute_detectee" ? (m.chute_detectee ? 1 : undefined) : m[r.parametre];
    if (!estDefini(brute)) continue;
    if (COMPARATEURS[r.operateur](brute, r.valeur)) {
      retenir({
        type: r.type,
        priorite: r.priorite,
        parametre: r.parametre,
        valeur: brute,
        seuil: r.valeur,
        message: formaterMessage(r.description, r.parametre, brute, r.operateur, r.valeur, m)
      });
    }
  }

  for (const r of REGLES_COMBINEES) {
    if (r.test(m)) {
      retenir({
        type: r.type,
        priorite: r.priorite,
        parametre: r.parametre,
        valeur: m[r.parametre],
        seuil: r.seuil,
        message: `${r.description} (FC ${m.frequence_cardiaque ?? "-"} bpm, SpO2 ${m.spo2 ?? "-"} %, FR ${m.frequence_respiratoire ?? "-"}/min)`
      });
    }
  }

  return [...parType.values()].sort((a, b) => rangPriorite(b.priorite) - rangPriorite(a.priorite));
}

function formaterMessage(description, parametre, valeur, operateur, seuil, m) {
  if (parametre === "chute_detectee") {
    return m.acceleration_g ? `${description} (pic ${m.acceleration_g} g)` : description;
  }
  const { libelle, unite } = PARAMETRES[parametre];
  return `${description} : ${libelle} ${valeur} ${unite} (seuil ${operateur} ${seuil} ${unite})`;
}

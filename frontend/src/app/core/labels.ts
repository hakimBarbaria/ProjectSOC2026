export type Tone = 'neutral' | 'info' | 'success' | 'warn' | 'danger' | 'critical';

interface Label {
  label: string;
  tone: Tone;
  icon?: string;
}

const L = (label: string, tone: Tone, icon?: string): Label => ({ label, tone, icon });

export const STATUT_RDV: Record<string, Label> = {
  PLANIFIE: L('Planifié', 'info', 'schedule'),
  CONFIRME: L('Confirmé', 'success', 'check_circle'),
  ANNULE: L('Annulé', 'neutral', 'cancel'),
  TERMINE: L('Terminé', 'neutral', 'task_alt'),
};

export const TYPE_RDV: Record<string, Label> = {
  CONSULTATION: L('Consultation', 'neutral', 'stethoscope'),
  SUIVI: L('Suivi', 'neutral', 'monitor_heart'),
  TELECONSULTATION: L('Téléconsultation', 'neutral', 'videocam'),
  URGENCE: L('Urgence', 'danger', 'emergency'),
};

export const STATUT_ORDONNANCE: Record<string, Label> = {
  ACTIVE: L('Active', 'success', 'medication'),
  DELIVREE: L('Délivrée', 'info', 'local_pharmacy'),
  EXPIREE: L('Expirée', 'neutral', 'history'),
};

export const PRIORITE: Record<string, Label> = {
  PRIORITE_INCONNUE: L('Inconnue', 'neutral'),
  BASSE: L('Basse', 'neutral', 'keyboard_arrow_down'),
  MOYENNE: L('Moyenne', 'warn', 'remove'),
  HAUTE: L('Haute', 'danger', 'keyboard_arrow_up'),
  CRITIQUE: L('Critique', 'critical', 'priority_high'),
};

export const RISQUE: Record<string, Label> = {
  LOW: L('Faible', 'success'),
  MEDIUM: L('Modéré', 'warn'),
  HIGH: L('Élevé', 'danger'),
  CRITICAL: L('Critique', 'critical'),
};

export const STATUT_AMBULANCE: Record<string, Label> = {
  DEPECHEE: L('Dépêchée', 'warn', 'notifications_active'),
  EN_ROUTE: L('En route', 'info', 'ambulance'),
  SUR_PLACE: L('Sur place', 'info', 'location_on'),
  TRANSPORT_HOPITAL: L('Transport hôpital', 'info', 'local_hospital'),
  TERMINEE: L('Terminée', 'success', 'task_alt'),
  ANNULEE: L('Annulée', 'neutral', 'cancel'),
};

export const AMBULANCE_FLOW = ['DEPECHEE', 'EN_ROUTE', 'SUR_PLACE', 'TRANSPORT_HOPITAL', 'TERMINEE'] as const;

export const STATUT_WORKFLOW: Record<string, Label> = {
  EN_COURS: L('En cours', 'info', 'progress_activity'),
  TERMINEE: L('Terminée', 'success', 'task_alt'),
  PARTIELLE: L('Partielle', 'warn', 'rule'),
  ECHEC: L('Échec', 'danger', 'error'),
};

export const STATUT_ALERTE: Record<string, Label> = {
  NOUVELLE: L('Nouvelle', 'danger', 'notifications_active'),
  ACQUITTEE: L('Acquittée', 'neutral', 'done_all'),
};

export const PROTOCOLE_TONE: Record<string, string> = {
  REST: 'bg-[#d3e3fd] text-[#041e49] dark:bg-[#0842a0] dark:text-[#d3e3fd]',
  SOAP: 'bg-[#ffe8b3] text-[#4a2800] dark:bg-[#4a3800] dark:text-[#fdd663]',
  GraphQL: 'bg-[#fbd9ef] text-[#5a0a3f] dark:bg-[#5c1a46] dark:text-[#ffd7f0]',
  gRPC: 'bg-[#c4eed0] text-[#072711] dark:bg-[#0f5223] dark:text-[#c4eed0]',
};

export function protocoleTone(p: string): string {
  const k = Object.keys(PROTOCOLE_TONE).find((x) => p.includes(x));
  return k ? PROTOCOLE_TONE[k] : 'bg-surface-3 text-ink-2';
}

export const TYPE_ALERTE: Record<string, string> = {
  CRISE_CARDIAQUE: 'Crise cardiaque',
  TACHYCARDIE: 'Tachycardie',
  BRADYCARDIE: 'Bradycardie',
  HYPOXIE: 'Hypoxie',
  SPO2_BAS: 'SpO₂ basse',
  DETRESSE_RESPIRATOIRE: 'Détresse respiratoire',
  HYPERTENSION: 'Hypertension',
  HYPOTENSION: 'Hypotension',
  HYPERTHERMIE: 'Hyperthermie',
  HYPOTHERMIE: 'Hypothermie',
  CHUTE: 'Chute',
};

export const ALERTE_ICON: Record<string, string> = {
  CRISE_CARDIAQUE: 'cardiology',
  TACHYCARDIE: 'ecg_heart',
  BRADYCARDIE: 'ecg_heart',
  HYPOXIE: 'spo2',
  SPO2_BAS: 'spo2',
  DETRESSE_RESPIRATOIRE: 'pulmonology',
  HYPERTENSION: 'blood_pressure',
  HYPOTENSION: 'blood_pressure',
  HYPERTHERMIE: 'thermostat',
  HYPOTHERMIE: 'thermostat',
  CHUTE: 'personal_injury',
};

export const typeAlerte = (t: string) => TYPE_ALERTE[t] ?? t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

/** Vital signs shown across the app (telemetry field names). */
export const CONSTANTES = [
  { key: 'frequence_cardiaque', label: 'Fréquence cardiaque', short: 'FC', unit: 'bpm', icon: 'ecg_heart', min: 50, max: 100 },
  { key: 'spo2', label: 'Saturation O₂', short: 'SpO₂', unit: '%', icon: 'spo2', min: 94, max: 100 },
  { key: 'temperature', label: 'Température', short: 'T°', unit: '°C', icon: 'thermostat', min: 35, max: 38.4 },
  { key: 'tension_systolique', label: 'Tension systolique', short: 'TAS', unit: 'mmHg', icon: 'blood_pressure', min: 90, max: 159 },
  { key: 'frequence_respiratoire', label: 'Fréquence respiratoire', short: 'FR', unit: '/min', icon: 'pulmonology', min: 8, max: 24 },
] as const;

export type ConstanteKey = (typeof CONSTANTES)[number]['key'];

export const ACTES_CNAM = [
  { code: 'C', label: 'Consultation généraliste', taux: 80 },
  { code: 'CS', label: 'Consultation spécialiste', taux: 80 },
  { code: 'K', label: 'Acte technique (K)', taux: 50 },
  { code: 'B', label: 'Analyse biologique (B)', taux: 50 },
];

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

/** Stable pastel avatar colour from a string. */
export function avatarTone(seed: string): string {
  const tones = [
    'bg-[#d3e3fd] text-[#041e49]',
    'bg-[#c4eed0] text-[#072711]',
    'bg-[#ffe8b3] text-[#4a2800]',
    'bg-[#fbd9ef] text-[#5a0a3f]',
    'bg-[#e8def8] text-[#21005d]',
    'bg-[#c2e7ff] text-[#001d35]',
  ];
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return tones[h % tones.length];
}

export function toIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------- REST (portail-rest)
export type Sexe = 'M' | 'F';
export type StatutRendezVous = 'PLANIFIE' | 'CONFIRME' | 'ANNULE' | 'TERMINE';
export type TypeRendezVous = 'CONSULTATION' | 'SUIVI' | 'TELECONSULTATION' | 'URGENCE';
export type StatutOrdonnance = 'ACTIVE' | 'DELIVREE' | 'EXPIREE';
export type Priorite = 'BASSE' | 'MOYENNE' | 'HAUTE' | 'CRITIQUE';
export type StatutIntervention = 'DEPECHEE' | 'EN_ROUTE' | 'SUR_PLACE' | 'TRANSPORT_HOPITAL' | 'TERMINEE' | 'ANNULEE';

export interface Coordonnees {
  email?: string | null;
  telephone?: string | null;
  adresse?: string | null;
  ville?: string | null;
  codePostal?: string | null;
}

export interface ContactUrgence {
  nom?: string | null;
  telephone?: string | null;
}

export interface Patient {
  id: string;
  nom: string;
  prenom: string;
  dateNaissance?: string;
  age?: number;
  sexe?: Sexe;
  cin?: string;
  numeroVignetteCNAM?: string;
  groupeSanguin?: string;
  allergies?: string;
  coordonnees?: Coordonnees;
  contactUrgence?: ContactUrgence;
}

export interface PatientRequest {
  id?: string;
  nom: string;
  prenom: string;
  dateNaissance: string;
  sexe: Sexe;
  cin?: string | null;
  numeroVignetteCNAM?: string | null;
  groupeSanguin?: string | null;
  allergies?: string | null;
  coordonnees?: Coordonnees;
  contactUrgence?: ContactUrgence;
}

export interface Medecin {
  id: string;
  nom: string;
  prenom: string;
  specialite: string;
  service: string;
  telephone: string;
}

export interface Creneau {
  id: number;
  debut: string;
  fin: string;
  disponible: boolean;
  urgence: boolean;
  medecin: Medecin;
}

export interface RendezVous {
  id: number;
  patientId: string;
  patientNom: string;
  creneau: Creneau;
  motif: string;
  type: TypeRendezVous;
  statut: StatutRendezVous;
  notes?: string;
  dateCreation?: string;
  dateModification?: string;
}

export interface LigneOrdonnance {
  medicament: string;
  dosage: string;
  posologie: string;
  dureeJours: number;
}

export interface Ordonnance {
  id: string;
  patientId: string;
  medecin: Medecin;
  dateEmission: string;
  dateValidite: string;
  statut: StatutOrdonnance;
  remarques?: string;
  lignes: LigneOrdonnance[];
}

export interface InterventionAmbulance {
  id: number;
  patientId: string;
  patientNom: string;
  adresse: string;
  motif: string;
  priorite: Priorite;
  statut: StatutIntervention;
  vehicule: string;
  delaiEstimeMinutes: number;
  alerteOrigineId?: string;
  dateDemande: string;
  dateMiseAJour?: string;
}

// ---------------------------------------------------------------- GraphQL (dashboard)
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Vital {
  date: string;
  frequenceCardiaque: number;
  spo2: number;
  temperature: number;
  tensionSys: number;
  tensionDia: number;
}

export interface DashAlerte {
  id: string;
  type: string;
  gravite: RiskLevel;
  message: string;
  date: string;
}

export interface Traitement {
  medicament: string;
  posologie: string;
  debut: string;
}

export interface Soin {
  date: string;
  type: string;
  medecin: string;
  notes?: string;
}

export interface DashPatient {
  id: string;
  nom: string;
  prenom: string;
  age: number;
  service: string;
  pathologie: string;
  niveauRisque: RiskLevel;
  vitals: Vital[];
  alertes: DashAlerte[];
  traitementEnCours?: Traitement | null;
  historiqueSoins?: Soin[];
}

// ---------------------------------------------------------------- Telemetrie (gRPC gateway)
export type PrioriteAlerte = Priorite | 'PRIORITE_INCONNUE';

export interface Mesure {
  capteur_id: string;
  patient_id: string;
  horodatage_ms: number;
  chute_detectee?: boolean;
  frequence_cardiaque?: number;
  spo2?: number;
  temperature?: number;
  tension_systolique?: number;
  tension_diastolique?: number;
  frequence_respiratoire?: number;
  acceleration_g?: number;
}

export interface AlerteTelemetrie {
  id: string;
  patient_id: string;
  capteur_id: string;
  type: string;
  priorite: PrioriteAlerte;
  parametre: string;
  valeur: number;
  seuil: number;
  message: string;
  horodatage_ms: number;
  statut: 'NOUVELLE' | 'ACQUITTEE';
  acquittee_par: string;
  acquittee_le_ms: number;
  mesure?: Mesure;
}

export interface PatientTelemetrie {
  patient_id: string;
  derniere_mesure: Mesure | null;
  nombre_mesures: number;
  alertes_actives: number;
  priorite_max_active: Priorite | null;
}

export interface Regle {
  parametre: string;
  operateur?: string;
  valeur?: number;
  seuil?: number;
  type: string;
  priorite: Priorite;
  description: string;
}

export interface Seuils {
  delai_anti_rebond_ms: number;
  regles: Regle[];
  regles_combinees: Regle[];
}

export interface ResultatMesure {
  acceptee: boolean;
  erreur?: string;
  recue_le_ms: number;
  alertes: AlerteTelemetrie[];
}

export type FluxEvent =
  | { type: 'alerte' | 'alerte-maj'; data: AlerteTelemetrie }
  | { type: 'mesure'; data: Mesure }
  | { type: 'ping'; data: { t: number } };

// ---------------------------------------------------------------- Orchestrateur
export type StatutWorkflow = 'EN_COURS' | 'TERMINEE' | 'PARTIELLE' | 'ECHEC';

export interface EtapeWorkflow {
  nom: string;
  protocole: string;
  statut: 'EN_COURS' | 'OK' | 'ECHEC';
  resultat?: unknown;
  erreur?: string;
  dureeMs?: number;
}

export interface Intervention {
  id: string;
  alerteId: string;
  patientId: string;
  source: string;
  statut: StatutWorkflow;
  debut: string;
  fin?: string;
  alerte: { type: string; priorite: Priorite; message: string; parametre?: string; valeur?: number };
  alertesLiees: { id: string; type: string; priorite: Priorite; message: string }[];
  etapes: EtapeWorkflow[];
  decision: {
    droitsCNAM?: boolean | null;
    tauxRemboursement?: number;
    action?: 'AMBULANCE' | 'RENDEZ_VOUS_URGENCE';
    reference?: Record<string, unknown>;
  };
  fiche: (DashPatient & Record<string, unknown>) | null;
}

// ---------------------------------------------------------------- SOAP (CNAM)
export interface DroitsCNAM {
  droitsValides: boolean;
  tauxRemboursement: number;
  message: string;
}

export interface FeuilleDeSoins {
  numeroFeuille: string;
  statut: string;
  tauxRemboursement: number;
  montantRembourse: number;
}

export interface ActeCNAM {
  numeroFeuille: string;
  codeActe: string;
  medecinId: string;
  dateActe: string;
  montant: number;
  tauxRemboursement: number;
}

// ---------------------------------------------------------------- Auth
export type Role = 'PATIENT' | 'MEDECIN' | 'ADMIN';

export interface SessionUser {
  username: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  roles: Role[];
  patientId?: string;
}

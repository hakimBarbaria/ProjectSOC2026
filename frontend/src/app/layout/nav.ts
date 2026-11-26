export interface NavItem {
  label: string;
  icon: string;
  path: string;
  exact?: boolean;
  adminOnly?: boolean;
  section?: string;
  keywords?: string;
}

export const PATIENT_NAV: NavItem[] = [
  { label: 'Accueil', icon: 'home', path: '/portail', exact: true, keywords: 'tableau resume' },
  { label: 'Mes rendez-vous', icon: 'calendar_month', path: '/portail/rendez-vous', exact: true, keywords: 'rdv consultation' },
  { label: 'Prendre rendez-vous', icon: 'event_available', path: '/portail/rendez-vous/nouveau', keywords: 'reserver creneau rdv' },
  { label: 'Ordonnances', icon: 'medication', path: '/portail/ordonnances', keywords: 'prescriptions medicaments' },
  { label: 'Urgences', icon: 'ambulance', path: '/portail/urgences', keywords: 'ambulance intervention' },
  { label: 'Mon profil', icon: 'account_circle', path: '/portail/profil', keywords: 'coordonnees adresse telephone contact' },
];

export const STAFF_NAV: NavItem[] = [
  { label: 'Tableau de bord', icon: 'space_dashboard', path: '/console', exact: true, section: 'Suivi', keywords: 'dashboard accueil graphql' },
  { label: 'Surveillance live', icon: 'monitor_heart', path: '/console/surveillance', section: 'Suivi', keywords: 'telemetrie alertes constantes temps reel grpc' },
  { label: 'Interventions', icon: 'emergency', path: '/console/interventions', section: 'Suivi', keywords: 'orchestrateur ambulance urgences workflow' },
  { label: 'Patients', icon: 'groups', path: '/console/patients', section: 'Gestion', keywords: 'dossier liste creer' },
  { label: 'Rendez-vous', icon: 'calendar_month', path: '/console/rendez-vous', section: 'Gestion', keywords: 'rdv agenda planning' },
  { label: 'Médecins & créneaux', icon: 'stethoscope', path: '/console/medecins', section: 'Gestion', keywords: 'docteurs planning disponibilites' },
  { label: 'Assurance CNAM', icon: 'verified_user', path: '/console/cnam', section: 'Gestion', keywords: 'soap droits feuille de soins remboursement' },
  { label: 'État du système', icon: 'dns', path: '/console/systeme', section: 'Administration', adminOnly: true, keywords: 'sante services passerelle routes' },
];

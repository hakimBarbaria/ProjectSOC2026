/**
 * All backend calls are same-origin and relative: the Angular dev server
 * (proxy.conf.json) and nginx in Docker forward them to the API gateway (8080)
 * and to Keycloak (8180).
 */
const REALM = '/realms/healthcare/protocol/openid-connect';

export const KEYCLOAK = {
  clientId: 'healthcare-web',
  tokenUrl: `${REALM}/token`,
  logoutUrl: `${REALM}/logout`,
};

/** Paths that go through the gateway and need the bearer token. */
export const PROTECTED_PREFIXES = ['/api/', '/graphql', '/ws', '/actuator/'];

export const DEMO_ACCOUNTS = [
  { username: 'dr.trabelsi', password: 'medecin123', label: 'Médecin', detail: 'Dr Hichem Trabelsi', icon: 'stethoscope' },
  { username: 'patient.benali', password: 'patient123', label: 'Patient', detail: 'Sami Ben Ali', icon: 'person' },
  { username: 'admin.hopital', password: 'admin123', label: 'Administrateur', detail: 'Admin Hôpital', icon: 'admin_panel_settings' },
];

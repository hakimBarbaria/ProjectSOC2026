import { XMLParser } from "fast-xml-parser";
import { config } from "./config.js";

// ---------------------------------------------------------------- generic HTTP helper
async function http(url, { method = "GET", body, headers = {}, raw = false } = {}) {
  const res = await fetch(url, {
    method,
    headers: { ...(body && !raw ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(config.timeoutMs)
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`${method} ${url} -> HTTP ${res.status} ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return raw ? text : text ? JSON.parse(text) : null;
}

// ---------------------------------------------------------------- SOAP (Service 1)
const NS = "http://enicarthage.tn/smarthealth/patient";
const xmlParser = new XMLParser({ removeNSPrefix: true, parseTagValue: false });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function verifierDroitsCNAM({ patientId, numeroVignetteCNAM, codeActe }) {
  const envelope = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:pat="${NS}">
  <soapenv:Header/>
  <soapenv:Body>
    <pat:verifierDroitsCNAMRequest>
      <pat:patientId>${esc(patientId)}</pat:patientId>
      <pat:numeroVignetteCNAM>${esc(numeroVignetteCNAM ?? "")}</pat:numeroVignetteCNAM>
      <pat:codeActe>${esc(codeActe)}</pat:codeActe>
    </pat:verifierDroitsCNAMRequest>
  </soapenv:Body>
</soapenv:Envelope>`;

  let text;
  try {
    text = await http(config.soapUrl, {
      method: "POST",
      body: envelope,
      raw: true,
      headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: '""' }
    });
  } catch (e) {
    throw new Error(`SOAP indisponible: ${e.message}`);
  }
  const body = xmlParser.parse(text)?.Envelope?.Body;
  if (body?.Fault) throw new Error(`SOAP Fault: ${body.Fault.faultstring}`);
  const r = body?.verifierDroitsCNAMResponse;
  if (!r) throw new Error("Reponse SOAP inattendue");
  return {
    droitsValides: r.droitsValides === "true",
    tauxRemboursement: Number(r.tauxRemboursement),
    message: r.message
  };
}

// ---------------------------------------------------------------- REST (Service 2)
const R = () => config.restUrl;
export const rest = {
  patient: (id) => http(`${R()}/api/patients/${encodeURIComponent(id)}`),
  reserverUrgence: (body) => http(`${R()}/api/urgences/rendez-vous`, { method: "POST", body }),
  envoyerAmbulance: (body) => http(`${R()}/api/urgences/ambulances`, { method: "POST", body })
};

// ---------------------------------------------------------------- GraphQL (Service 3)
async function gql(query, variables) {
  const res = await http(config.graphqlUrl, { method: "POST", body: { query, variables } });
  if (res.errors?.length) throw new Error(`GraphQL: ${res.errors[0].message}`);
  return res.data;
}

const RISK = { BASSE: "LOW", MOYENNE: "MEDIUM", HAUTE: "HIGH", CRITIQUE: "CRITICAL" };

export const graphql = {
  ajouterAlerte: (alerte) =>
    gql(
      `mutation($id: ID!, $type: String!, $gravite: RiskLevel!, $message: String!) {
         ajouterAlerte(patientId: $id, type: $type, gravite: $gravite, message: $message) { id }
       }`,
      { id: alerte.patient_id, type: alerte.type, gravite: RISK[alerte.priorite] ?? "MEDIUM", message: alerte.message }
    ),

  fiche: (patientId) =>
    gql(
      `query($id: ID!) {
         patient(id: $id) {
           id nom prenom age service pathologie niveauRisque
           vitals(last: 3) { date frequenceCardiaque spo2 temperature tensionSys tensionDia }
           alertes(last: 5) { id type gravite message date }
           traitementEnCours { medicament posologie debut }
           historiqueSoins(limit: 3) { date type medecin notes }
         }
       }`,
      { id: patientId }
    ).then((d) => d.patient)
};

// ---------------------------------------------------------------- gRPC service, HTTP side
export const telemetrie = {
  acquitter: (alerteId, par) =>
    http(`${config.telemetrieHttpUrl}/api/telemetrie/alertes/${encodeURIComponent(alerteId)}/acquittement`, {
      method: "POST",
      body: { acquitteePar: par }
    })
};
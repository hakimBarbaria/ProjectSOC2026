import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AuthService } from './auth.service';
import {
  ActeCNAM,
  AlerteTelemetrie,
  DashAlerte,
  DashPatient,
  DroitsCNAM,
  FeuilleDeSoins,
  FluxEvent,
  Intervention,
  Mesure,
  PatientTelemetrie,
  ResultatMesure,
  RiskLevel,
  Seuils,
} from './models';

// ================================================================ Service 3 — GraphQL dashboard
const PATIENT_CARD = `id nom prenom age service pathologie niveauRisque
  vitals(last: 1) { date frequenceCardiaque spo2 temperature tensionSys tensionDia }
  alertes(last: 3) { id type gravite message date }
  traitementEnCours { medicament posologie debut }`;

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private http = inject(HttpClient);

  private query<T>(query: string, variables?: Record<string, unknown>): Observable<T> {
    return this.http.post<{ data?: T; errors?: { message: string }[] }>('/graphql', { query, variables }).pipe(
      map((r) => {
        if (r.errors?.length) throw new Error(`GraphQL : ${r.errors[0].message}`);
        return r.data as T;
      }),
    );
  }

  patients(filter?: { service?: string; pathologie?: string; niveauRisque?: RiskLevel }): Observable<DashPatient[]> {
    return this.query<{ patients: DashPatient[] }>(
      `query($filter: PatientFilter) { patients(filter: $filter) { ${PATIENT_CARD} } }`,
      { filter: filter ?? null },
    ).pipe(map((d) => d.patients));
  }

  services(): Observable<string[]> {
    return this.query<{ services: string[] }>('{ services }').pipe(map((d) => d.services));
  }

  patient(id: string): Observable<DashPatient | null> {
    return this.query<{ patient: DashPatient | null }>(
      `query($id: ID!) { patient(id: $id) {
        id nom prenom age service pathologie niveauRisque
        vitals(last: 20) { date frequenceCardiaque spo2 temperature tensionSys tensionDia }
        alertes(last: 20) { id type gravite message date }
        traitementEnCours { medicament posologie debut }
        historiqueSoins { date type medecin notes }
      } }`,
      { id },
    ).pipe(map((d) => d.patient));
  }

  ajouterAlerte(v: { patientId: string; type: string; gravite: RiskLevel; message: string }): Observable<DashAlerte> {
    return this.query<{ ajouterAlerte: DashAlerte }>(
      `mutation($patientId: ID!, $type: String!, $gravite: RiskLevel!, $message: String!) {
        ajouterAlerte(patientId: $patientId, type: $type, gravite: $gravite, message: $message) { id type gravite message date }
      }`,
      v,
    ).pipe(map((d) => d.ajouterAlerte));
  }
}

// ================================================================ Service 4 — telemetry (gRPC gateway)
@Injectable({ providedIn: 'root' })
export class TelemetrieApi {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private base = '/api/telemetrie';

  patients(): Observable<PatientTelemetrie[]> {
    return this.http.get<PatientTelemetrie[]>(`${this.base}/patients`);
  }
  constantes(patientId: string, limite = 30): Observable<Mesure[]> {
    return this.http
      .get<{ mesures: Mesure[] }>(`${this.base}/patients/${encodeURIComponent(patientId)}/constantes`, { params: { limite } })
      .pipe(map((r) => r.mesures));
  }
  alertes(q: { patientId?: string; prioriteMin?: string; statut?: string; limite?: number } = {}): Observable<AlerteTelemetrie[]> {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(q)) if (v) p = p.set(k, String(v));
    return this.http.get<AlerteTelemetrie[]>(`${this.base}/alertes`, { params: p });
  }
  acquitter(id: string, par: string): Observable<AlerteTelemetrie> {
    return this.http.post<AlerteTelemetrie>(`${this.base}/alertes/${encodeURIComponent(id)}/acquittement`, { acquitteePar: par });
  }
  seuils(): Observable<Seuils> {
    return this.http.get<Seuils>(`${this.base}/seuils`);
  }
  envoyerMesure(m: Partial<Mesure>): Observable<ResultatMesure> {
    return this.http.post<ResultatMesure>(`${this.base}/mesures`, m);
  }

  /**
   * Real-time stream (Server-Sent Events). EventSource cannot send an
   * Authorization header, so the stream is read with fetch(). Reconnects with
   * back-off until unsubscribed. `status` reports 'connecting' | 'live' | 'offline'.
   */
  flux(
    opts: { patientId?: string; prioriteMin?: string; mesures?: boolean } = {},
    status?: (s: 'connecting' | 'live' | 'offline') => void,
  ): Observable<FluxEvent> {
    return new Observable<FluxEvent>((sub) => {
      const ctrl = new AbortController();
      let attempt = 0;
      let closed = false;
      const qs = new URLSearchParams();
      if (opts.patientId) qs.set('patientId', opts.patientId);
      if (opts.prioriteMin) qs.set('prioriteMin', opts.prioriteMin);
      if (opts.mesures) qs.set('mesures', 'true');

      const connect = async (): Promise<void> => {
        while (!closed) {
          status?.('connecting');
          try {
            const token = await this.auth.validToken();
            const res = await fetch(`${this.base}/flux?${qs}`, {
              headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
              signal: ctrl.signal,
            });
            if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
            status?.('live');
            attempt = 0;
            const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = '';
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += value;
              let idx: number;
              while ((idx = buffer.search(/\r?\n\r?\n/)) >= 0) {
                const block = buffer.slice(0, idx);
                buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
                const evt = parseSse(block);
                if (evt) sub.next(evt);
              }
            }
          } catch {
            if (closed) return;
          }
          if (closed) return;
          status?.('offline');
          attempt++;
          await new Promise((r) => setTimeout(r, Math.min(15_000, 1_000 * 2 ** Math.min(attempt, 4))));
        }
      };
      void connect();
      return () => {
        closed = true;
        ctrl.abort();
      };
    });
  }
}

function parseSse(block: string): FluxEvent | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return null;
  try {
    return { type: event, data: JSON.parse(data.join('\n')) } as FluxEvent;
  } catch {
    return null;
  }
}

// ================================================================ Orchestrator
@Injectable({ providedIn: 'root' })
export class OrchestrateurApi {
  private http = inject(HttpClient);
  interventions(patientId?: string): Observable<Intervention[]> {
    return this.http.get<Intervention[]>('/api/interventions', { params: patientId ? { patientId } : {} });
  }
  intervention(id: string): Observable<Intervention> {
    return this.http.get<Intervention>(`/api/interventions/${encodeURIComponent(id)}`);
  }
}

// ================================================================ Service 1 — SOAP (CNAM)
const NS = 'http://enicarthage.tn/smarthealth/patient';
const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

@Injectable({ providedIn: 'root' })
export class CnamApi {
  private http = inject(HttpClient);

  private call(operation: string, fields: Record<string, unknown>): Observable<Element> {
    const inner = Object.entries(fields)
      .map(([k, v]) => `<pat:${k}>${esc(v)}</pat:${k}>`)
      .join('');
    const envelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:pat="${NS}">
  <soapenv:Header/>
  <soapenv:Body><pat:${operation}Request>${inner}</pat:${operation}Request></soapenv:Body>
</soapenv:Envelope>`;
    return this.http
      .post('/ws', envelope, { responseType: 'text', headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' } })
      .pipe(
        map((xml) => {
          const doc = new DOMParser().parseFromString(xml, 'text/xml');
          const fault = doc.getElementsByTagNameNS('*', 'Fault')[0];
          if (fault) throw new Error(`SOAP : ${fault.getElementsByTagName('faultstring')[0]?.textContent ?? 'erreur'}`);
          const res = doc.getElementsByTagNameNS(NS, `${operation}Response`)[0];
          if (!res) throw new Error('Réponse SOAP inattendue');
          return res;
        }),
      );
  }

  verifierDroits(patientId: string, numeroVignetteCNAM: string, codeActe: string): Observable<DroitsCNAM> {
    return this.call('verifierDroitsCNAM', { patientId, numeroVignetteCNAM, codeActe }).pipe(
      map((r) => ({
        droitsValides: text(r, 'droitsValides') === 'true',
        tauxRemboursement: Number(text(r, 'tauxRemboursement')),
        message: text(r, 'message'),
      })),
    );
  }

  emettreFeuille(v: { patientId: string; medecinId: string; codeActe: string; dateActe: string; montant: number }): Observable<FeuilleDeSoins> {
    return this.call('emettreFeuilleDeSoins', v).pipe(
      map((r) => ({
        numeroFeuille: text(r, 'numeroFeuille'),
        statut: text(r, 'statut'),
        tauxRemboursement: Number(text(r, 'tauxRemboursement')),
        montantRembourse: Number(text(r, 'montantRembourse')),
      })),
    );
  }

  historique(patientId: string): Observable<ActeCNAM[]> {
    return this.call('consulterHistorique', { patientId }).pipe(
      map((r) =>
        Array.from(r.getElementsByTagNameNS(NS, 'acte')).map((a) => ({
          numeroFeuille: text(a, 'numeroFeuille'),
          codeActe: text(a, 'codeActe'),
          medecinId: text(a, 'medecinId'),
          dateActe: text(a, 'dateActe'),
          montant: Number(text(a, 'montant')),
          tauxRemboursement: Number(text(a, 'tauxRemboursement')),
        })),
      ),
    );
  }
}

function text(el: Element, tag: string): string {
  return el.getElementsByTagNameNS(NS, tag)[0]?.textContent?.trim() ?? '';
}

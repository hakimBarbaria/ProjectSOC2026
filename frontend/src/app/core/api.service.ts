import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ContactUrgence,
  Coordonnees,
  Creneau,
  InterventionAmbulance,
  Medecin,
  Ordonnance,
  Patient,
  PatientRequest,
  Priorite,
  RendezVous,
  StatutIntervention,
  StatutOrdonnance,
  StatutRendezVous,
  TypeRendezVous,
} from './models';

function params(obj: Record<string, string | number | boolean | null | undefined>): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
  return p;
}

/** Service 2 — patient portal & appointments (REST, Spring Boot). */
@Injectable({ providedIn: 'root' })
export class PortailApi {
  private http = inject(HttpClient);

  // patients
  patients(): Observable<Patient[]> {
    return this.http.get<Patient[]>('/api/patients');
  }
  patient(id: string): Observable<Patient> {
    return this.http.get<Patient>(`/api/patients/${encodeURIComponent(id)}`);
  }
  creerPatient(body: PatientRequest): Observable<Patient> {
    return this.http.post<Patient>('/api/patients', body);
  }
  modifierPatient(id: string, body: PatientRequest): Observable<Patient> {
    return this.http.put<Patient>(`/api/patients/${encodeURIComponent(id)}`, body);
  }
  modifierCoordonnees(id: string, body: { coordonnees?: Coordonnees; contactUrgence?: ContactUrgence }): Observable<Patient> {
    return this.http.patch<Patient>(`/api/patients/${encodeURIComponent(id)}/coordonnees`, body);
  }
  rendezVousPatient(id: string, statut?: StatutRendezVous): Observable<RendezVous[]> {
    return this.http.get<RendezVous[]>(`/api/patients/${encodeURIComponent(id)}/rendez-vous`, { params: params({ statut }) });
  }
  prescriptions(id: string, statut?: StatutOrdonnance): Observable<Ordonnance[]> {
    return this.http.get<Ordonnance[]>(`/api/patients/${encodeURIComponent(id)}/prescriptions`, { params: params({ statut }) });
  }
  interventionsPatient(id: string): Observable<InterventionAmbulance[]> {
    return this.http.get<InterventionAmbulance[]>(`/api/patients/${encodeURIComponent(id)}/interventions`);
  }
  ordonnance(id: string): Observable<Ordonnance> {
    return this.http.get<Ordonnance>(`/api/ordonnances/${encodeURIComponent(id)}`);
  }

  // medecins & creneaux
  medecins(specialite?: string): Observable<Medecin[]> {
    return this.http.get<Medecin[]>('/api/medecins', { params: params({ specialite }) });
  }
  creneaux(q: { medecinId?: string; specialite?: string; date?: string; disponible?: boolean } = {}): Observable<Creneau[]> {
    return this.http.get<Creneau[]>('/api/creneaux', { params: params(q) });
  }

  // rendez-vous
  rendezVous(q: { patientId?: string; medecinId?: string; statut?: StatutRendezVous } = {}): Observable<RendezVous[]> {
    return this.http.get<RendezVous[]>('/api/rendez-vous', { params: params(q) });
  }
  rendezVousById(id: number): Observable<RendezVous> {
    return this.http.get<RendezVous>(`/api/rendez-vous/${id}`);
  }
  prendreRendezVous(body: { patientId: string; creneauId: number; motif: string; type?: TypeRendezVous; notes?: string }): Observable<RendezVous> {
    return this.http.post<RendezVous>('/api/rendez-vous', body);
  }
  modifierRendezVous(
    id: number,
    body: { creneauId?: number; motif?: string; type?: TypeRendezVous; statut?: StatutRendezVous; notes?: string },
  ): Observable<RendezVous> {
    return this.http.put<RendezVous>(`/api/rendez-vous/${id}`, body);
  }
  annulerRendezVous(id: number): Observable<RendezVous> {
    return this.http.patch<RendezVous>(`/api/rendez-vous/${id}/annulation`, {});
  }
  supprimerRendezVous(id: number): Observable<void> {
    return this.http.delete<void>(`/api/rendez-vous/${id}`);
  }

  // urgences
  ambulances(patientId?: string): Observable<InterventionAmbulance[]> {
    return this.http.get<InterventionAmbulance[]>('/api/urgences/ambulances', { params: params({ patientId }) });
  }
  envoyerAmbulance(body: { patientId: string; adresse?: string; motif: string; priorite: Priorite }): Observable<InterventionAmbulance> {
    return this.http.post<InterventionAmbulance>('/api/urgences/ambulances', body);
  }
  changerStatutAmbulance(id: number, statut: StatutIntervention): Observable<InterventionAmbulance> {
    return this.http.patch<InterventionAmbulance>(`/api/urgences/ambulances/${id}/statut`, { statut });
  }
  reserverUrgence(body: { patientId: string; specialite?: string; motif: string; priorite?: Priorite }): Observable<RendezVous> {
    return this.http.post<RendezVous>('/api/urgences/rendez-vous', body);
  }
}

/** Gateway health (admin). */
@Injectable({ providedIn: 'root' })
export class SystemApi {
  private http = inject(HttpClient);
  health(): Observable<{ status: string }> {
    return this.http.get<{ status: string }>('/actuator/health');
  }
  routes(): Observable<{ route_id: string; uri: string; order: number; predicate: string }[]> {
    return this.http.get<{ route_id: string; uri: string; order: number; predicate: string }[]>('/actuator/gateway/routes');
  }
  /** Round-trip time of a cheap call, or an error. */
  ping(url: string, init?: { method?: string; body?: unknown }): Observable<number> {
    const t0 = performance.now();
    const req =
      init?.method === 'POST'
        ? this.http.post(url, init.body, { responseType: 'text' })
        : this.http.get(url, { responseType: 'text' });
    return req.pipe(map(() => Math.round(performance.now() - t0)));
  }
}

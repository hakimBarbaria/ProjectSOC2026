import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, of } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { ALERTE_ICON, CONSTANTES, PRIORITE, RISQUE, STATUT_RDV, STATUT_WORKFLOW, TYPE_RDV, typeAlerte } from '../../core/labels';
import { ActeCNAM, AlerteTelemetrie, DashPatient, DroitsCNAM, Intervention, InterventionAmbulance, Mesure, Ordonnance, Patient, RendezVous } from '../../core/models';
import { CnamApi, DashboardApi, OrchestrateurApi, TelemetrieApi } from '../../core/services';
import { ToastService } from '../../core/ui.service';
import { AuthService } from '../../core/auth.service';
import { Avatar, Badge, Empty, ErrorState, Skeleton, Sparkline, Spinner, loader } from '../../shared/ui';
import { Flash, Reveal } from '../../shared/motion';
import { OrdonnanceCard } from '../portal/prescriptions';
import { AmbulanceCard } from '../portal/emergencies';
import { PatientForm } from './patient-form';

type Tab = 'apercu' | 'dossier' | 'rdv' | 'ordonnances' | 'soins' | 'cnam' | 'urgences';

@Component({
  selector: 'app-patient-detail',
  imports: [DatePipe, DecimalPipe, RouterLink, Avatar, Badge, Empty, ErrorState, Skeleton, Sparkline, Spinner, Flash, Reveal, OrdonnanceCard, AmbulanceCard, PatientForm],
  templateUrl: './patient-detail.html',
})
export class PatientDetail {
  readonly id = input.required<string>();
  private rest = inject(PortailApi);
  private dash = inject(DashboardApi);
  private tele = inject(TelemetrieApi);
  private orch = inject(OrchestrateurApi);
  private cnam = inject(CnamApi);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  protected RISQUE = RISQUE;
  protected PRIORITE = PRIORITE;
  protected STATUT_RDV = STATUT_RDV;
  protected TYPE_RDV = TYPE_RDV;
  protected STATUT_WORKFLOW = STATUT_WORKFLOW;
  protected CONSTANTES = CONSTANTES;
  protected ALERTE_ICON = ALERTE_ICON;
  protected typeAlerte = typeAlerte;

  protected tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'apercu', label: 'Aperçu', icon: 'monitor_heart' },
    { id: 'dossier', label: 'Dossier', icon: 'badge' },
    { id: 'rdv', label: 'Rendez-vous', icon: 'calendar_month' },
    { id: 'ordonnances', label: 'Ordonnances', icon: 'medication' },
    { id: 'soins', label: 'Historique de soins', icon: 'history' },
    { id: 'cnam', label: 'Assurance', icon: 'verified_user' },
    { id: 'urgences', label: 'Urgences', icon: 'ambulance' },
  ];
  protected tab = signal<Tab>('apercu');
  protected editOpen = signal(false);

  protected patient = loader<Patient>(() => this.rest.patient(this.id()), { immediate: false });
  protected fiche = loader<DashPatient | null>(() => this.dash.patient(this.id()), { immediate: false });
  protected mesures = loader<Mesure[]>(() => this.tele.constantes(this.id(), 40).pipe(catchError(() => of([] as Mesure[]))), { immediate: false });
  protected alertes = loader<AlerteTelemetrie[]>(() => this.tele.alertes({ patientId: this.id(), limite: 30 }).pipe(catchError(() => of([] as AlerteTelemetrie[]))), { immediate: false });
  protected rdv = loader<RendezVous[]>(() => this.rest.rendezVousPatient(this.id()), { immediate: false });
  protected ordonnances = loader<Ordonnance[]>(() => this.rest.prescriptions(this.id()), { immediate: false });
  protected ambulances = loader<InterventionAmbulance[]>(() => this.rest.interventionsPatient(this.id()), { immediate: false });
  protected workflows = loader<Intervention[]>(() => this.orch.interventions(this.id()).pipe(catchError(() => of([] as Intervention[]))), { immediate: false });
  protected actes = loader<ActeCNAM[]>(() => this.cnam.historique(this.id()), { immediate: false });

  protected droits = signal<DroitsCNAM | null>(null);
  protected droitsBusy = signal(false);
  protected droitsError = signal<string | null>(null);
  protected live = signal(false);
  private stream?: Subscription;

  /** Telemetry measurements oldest → newest. */
  protected series = computed(() => (this.mesures.data() ?? []).slice().reverse());
  protected latest = computed<Partial<Mesure> | null>(() => {
    const m = this.series().at(-1);
    if (m) return m;
    const v = this.fiche.data()?.vitals?.[0];
    return v
      ? { frequence_cardiaque: v.frequenceCardiaque, spo2: v.spo2, temperature: v.temperature, tension_systolique: v.tensionSys, tension_diastolique: v.tensionDia, horodatage_ms: Date.parse(v.date) }
      : null;
  });
  protected source = computed(() => (this.series().length ? 'Télémétrie (gRPC)' : this.fiche.data()?.vitals?.length ? 'Tableau de bord (GraphQL)' : null));
  protected activeAlerts = computed(() => (this.alertes.data() ?? []).filter((a) => a.statut === 'NOUVELLE'));
  protected upcoming = computed(() => (this.rdv.data() ?? []).filter((r) => r.statut !== 'ANNULE' && r.statut !== 'TERMINE' && new Date(r.creneau.fin) >= new Date()).length);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => this.loadAll());
    });
    inject(DestroyRef).onDestroy(() => this.stream?.unsubscribe());
  }

  private loadAll(): void {
    this.tab.set('apercu');
    this.droits.set(null);
    this.droitsError.set(null);
    for (const l of [this.patient, this.fiche, this.mesures, this.alertes, this.rdv, this.ordonnances]) l.reload();
    this.stream?.unsubscribe();
    this.stream = this.tele.flux({ patientId: this.id(), mesures: true }, (s) => this.live.set(s === 'live')).subscribe((e) => {
      if (e.type === 'mesure') this.mesures.set([e.data, ...(this.mesures.data() ?? [])].slice(0, 40));
      else if (e.type === 'alerte') this.alertes.set([e.data, ...(this.alertes.data() ?? [])]);
      else if (e.type === 'alerte-maj') this.alertes.set((this.alertes.data() ?? []).map((a) => (a.id === e.data.id ? e.data : a)));
    });
  }

  openTab(t: Tab): void {
    this.tab.set(t);
    if (t === 'urgences') {
      this.ambulances.reload();
      this.workflows.reload();
    }
    if (t === 'cnam' && !this.actes.data()) this.actes.reload();
  }

  val(key: string): number | undefined {
    const l = this.latest() as Record<string, number | undefined> | null;
    return l ? l[key] : undefined;
  }

  points(key: string): number[] {
    const tele = this.series().map((m) => (m as unknown as Record<string, number>)[key]).filter((v) => typeof v === 'number');
    if (tele.length > 1) return tele;
    const map: Record<string, keyof NonNullable<DashPatient['vitals']>[number]> = {
      frequence_cardiaque: 'frequenceCardiaque',
      spo2: 'spo2',
      temperature: 'temperature',
      tension_systolique: 'tensionSys',
    };
    const f = map[key];
    return f ? (this.fiche.data()?.vitals ?? []).slice().reverse().map((v) => v[f] as number) : [];
  }

  abnormal(key: string, v: number | undefined): boolean {
    const c = CONSTANTES.find((x) => x.key === key);
    return !!c && v !== undefined && (v < c.min || v > c.max);
  }

  verifierDroits(): void {
    const p = this.patient.data();
    if (!p) return;
    this.droitsBusy.set(true);
    this.droitsError.set(null);
    this.cnam.verifierDroits(p.id, p.numeroVignetteCNAM ?? '', 'C').subscribe({
      next: (d) => {
        this.droits.set(d);
        this.droitsBusy.set(false);
      },
      error: (e) => {
        this.droitsBusy.set(false);
        this.droitsError.set(errorMessage(e));
      },
    });
  }

  ack(a: AlerteTelemetrie): void {
    this.tele.acquitter(a.id, this.auth.user()?.name || this.auth.user()?.username || 'console').subscribe({
      next: (u) => this.alertes.set((this.alertes.data() ?? []).map((x) => (x.id === u.id ? u : x))),
      error: (e) => this.toast.error(errorMessage(e)),
    });
  }

  onSaved(p: Patient): void {
    this.patient.set(p);
  }
}

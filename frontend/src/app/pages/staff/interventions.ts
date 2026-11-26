import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PortailApi } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { AMBULANCE_FLOW, PRIORITE, STATUT_AMBULANCE, STATUT_WORKFLOW, protocoleTone, typeAlerte, ALERTE_ICON } from '../../core/labels';
import { Intervention, InterventionAmbulance, Patient, Priorite, StatutIntervention } from '../../core/models';
import { OrchestrateurApi, TelemetrieApi } from '../../core/services';
import { ToastService } from '../../core/ui.service';
import { Badge, Dialog, Empty, ErrorState, PageHeader, Skeleton, Spinner, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';
import { AmbulanceCard } from '../portal/emergencies';

@Component({
  selector: 'app-interventions',
  imports: [DatePipe, JsonPipe, RouterLink, FormsModule, Badge, Dialog, Empty, ErrorState, PageHeader, Skeleton, Spinner, Reveal, AmbulanceCard],
  templateUrl: './interventions.html',
})
export class Interventions {
  private orch = inject(OrchestrateurApi);
  private rest = inject(PortailApi);
  private tele = inject(TelemetrieApi);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  protected STATUT_WORKFLOW = STATUT_WORKFLOW;
  protected STATUT_AMBULANCE = STATUT_AMBULANCE;
  protected PRIORITE = PRIORITE;
  protected ALERTE_ICON = ALERTE_ICON;
  protected protocoleTone = protocoleTone;
  protected typeAlerte = typeAlerte;

  protected tab = signal<'workflows' | 'ambulances'>((this.route.snapshot.queryParamMap.get('vue') as 'ambulances') || 'workflows');
  protected selectedId = signal<string | null>(this.route.snapshot.queryParamMap.get('id'));
  protected runs = loader<Intervention[]>(() => this.orch.interventions());
  protected ambulances = loader<InterventionAmbulance[]>(() => this.rest.ambulances());
  protected patients = loader<Patient[]>(() => this.rest.patients(), { immediate: false });
  protected ambFilter = signal<'actives' | 'toutes'>('actives');
  protected updating = signal<number | null>(null);
  protected showRaw = signal(false);

  // manual dispatch
  protected dispatchOpen = signal(false);
  protected dispatch = { patientId: '', motif: '', priorite: 'CRITIQUE' as Priorite, adresse: '' };
  protected dispatching = signal(false);

  protected selected = computed(() => {
    const list = this.runs.data() ?? [];
    return list.find((r) => r.id === this.selectedId()) ?? list[0] ?? null;
  });
  protected shownAmbulances = computed(() =>
    (this.ambulances.data() ?? [])
      .filter((a) => this.ambFilter() === 'toutes' || (a.statut !== 'TERMINEE' && a.statut !== 'ANNULEE'))
      .sort((a, b) => b.dateDemande.localeCompare(a.dateDemande)),
  );
  protected activeAmbulances = computed(() => (this.ambulances.data() ?? []).filter((a) => a.statut !== 'TERMINEE' && a.statut !== 'ANNULEE').length);
  protected stats = computed(() => {
    const r = this.runs.data() ?? [];
    return {
      total: r.length,
      ambulance: r.filter((x) => x.decision.action === 'AMBULANCE').length,
      rdv: r.filter((x) => x.decision.action === 'RENDEZ_VOUS_URGENCE').length,
      partial: r.filter((x) => x.statut === 'PARTIELLE' || x.statut === 'ECHEC').length,
    };
  });

  constructor() {
    // The orchestrator reacts to telemetry alerts: refresh when one arrives,
    // and poll lightly in case the stream is unavailable.
    const sub = this.tele.flux({ prioriteMin: 'HAUTE' }).subscribe((e) => {
      if (e.type === 'alerte' || e.type === 'alerte-maj') setTimeout(() => this.refresh(), 1500);
    });
    const poll = setInterval(() => this.refresh(), 10_000);
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      clearInterval(poll);
    });
  }

  private refresh(): void {
    if (document.hidden) return;
    this.orch.interventions().subscribe({ next: (r) => this.runs.set(r), error: () => undefined });
    this.rest.ambulances().subscribe({ next: (a) => this.ambulances.set(a), error: () => undefined });
  }

  setTab(t: 'workflows' | 'ambulances'): void {
    this.tab.set(t);
    void this.router.navigate([], { queryParams: { vue: t === 'ambulances' ? t : null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  select(iv: Intervention): void {
    this.selectedId.set(iv.id);
    this.showRaw.set(false);
    void this.router.navigate([], { queryParams: { id: iv.id }, queryParamsHandling: 'merge', replaceUrl: true });
    if (matchMedia('(max-width: 1279px)').matches) queueMicrotask(() => document.getElementById('workflow-detail')?.scrollIntoView({ behavior: 'smooth' }));
  }

  totalMs(iv: Intervention): number | null {
    return iv.fin ? new Date(iv.fin).getTime() - new Date(iv.debut).getTime() : null;
  }

  ref(iv: Intervention): [string, unknown][] {
    return Object.entries(iv.decision.reference ?? {});
  }

  next(a: InterventionAmbulance): StatutIntervention | null {
    const i = AMBULANCE_FLOW.indexOf(a.statut as (typeof AMBULANCE_FLOW)[number]);
    return i >= 0 && i < AMBULANCE_FLOW.length - 1 ? AMBULANCE_FLOW[i + 1] : null;
  }

  setStatus(a: InterventionAmbulance, statut: StatutIntervention): void {
    this.updating.set(a.id);
    this.rest.changerStatutAmbulance(a.id, statut).subscribe({
      next: (u) => {
        this.ambulances.set((this.ambulances.data() ?? []).map((x) => (x.id === u.id ? u : x)));
        this.updating.set(null);
        this.toast.success(`Intervention #${u.id} : ${STATUT_AMBULANCE[u.statut].label}`);
      },
      error: (e) => {
        this.updating.set(null);
        this.toast.error(errorMessage(e));
      },
    });
  }

  openDispatch(): void {
    this.dispatch = { patientId: '', motif: '', priorite: 'CRITIQUE', adresse: '' };
    if (!this.patients.data()) this.patients.reload();
    this.dispatchOpen.set(true);
  }

  submitDispatch(): void {
    if (!this.dispatch.patientId || !this.dispatch.motif.trim()) return this.toast.error('Patient et motif sont obligatoires.');
    this.dispatching.set(true);
    this.rest
      .envoyerAmbulance({ patientId: this.dispatch.patientId, motif: this.dispatch.motif.trim(), priorite: this.dispatch.priorite, adresse: this.dispatch.adresse.trim() || undefined })
      .subscribe({
        next: (a) => {
          this.dispatching.set(false);
          this.dispatchOpen.set(false);
          this.ambulances.set([a, ...(this.ambulances.data() ?? [])]);
          this.setTab('ambulances');
          this.toast.success(`Ambulance ${a.vehicule} dépêchée · ${a.delaiEstimeMinutes} min`);
        },
        error: (e) => {
          this.dispatching.set(false);
          this.toast.error(errorMessage(e));
        },
      });
  }
}

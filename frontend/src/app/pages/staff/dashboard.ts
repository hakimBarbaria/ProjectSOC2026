import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PortailApi } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { PRIORITE, RISQUE, STATUT_WORKFLOW, typeAlerte, ALERTE_ICON, toIsoDate } from '../../core/labels';
import { AlerteTelemetrie, DashPatient, Intervention, RendezVous, RiskLevel } from '../../core/models';
import { DashboardApi, OrchestrateurApi, TelemetrieApi } from '../../core/services';
import { Avatar, Badge, Empty, ErrorState, Skeleton, loader } from '../../shared/ui';
import { CountUp, Lift, Reveal } from '../../shared/motion';

const RISK_ORDER: RiskLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, Avatar, Badge, Empty, ErrorState, Skeleton, CountUp, Lift, Reveal],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  private dash = inject(DashboardApi);
  private tele = inject(TelemetrieApi);
  private orch = inject(OrchestrateurApi);
  private rest = inject(PortailApi);
  protected auth = inject(AuthService);
  protected RISQUE = RISQUE;
  protected PRIORITE = PRIORITE;
  protected STATUT_WORKFLOW = STATUT_WORKFLOW;
  protected typeAlerte = typeAlerte;
  protected ALERTE_ICON = ALERTE_ICON;
  protected riskLevels = RISK_ORDER;

  protected patients = loader<DashPatient[]>(() => this.dash.patients());
  protected services = loader<string[]>(() => this.dash.services());
  protected alertes = loader<AlerteTelemetrie[]>(() => this.tele.alertes({ statut: 'NOUVELLE', limite: 50 }));
  protected interventions = loader<Intervention[]>(() => this.orch.interventions());
  protected rdv = loader<RendezVous[]>(() => this.rest.rendezVous());

  protected service = signal<string | null>(null);
  protected risk = signal<RiskLevel | null>(null);
  protected search = signal('');
  protected live = signal<'connecting' | 'live' | 'offline'>('connecting');

  protected filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    return (this.patients.data() ?? [])
      .filter((p) => (!this.service() || p.service === this.service()) && (!this.risk() || p.niveauRisque === this.risk()))
      .filter((p) => !q || `${p.prenom} ${p.nom} ${p.id} ${p.pathologie}`.toLowerCase().includes(q))
      .sort((a, b) => RISK_ORDER.indexOf(a.niveauRisque) - RISK_ORDER.indexOf(b.niveauRisque));
  });
  protected riskCounts = computed(() => {
    const c: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const p of this.patients.data() ?? []) c[p.niveauRisque]++;
    return c;
  });
  protected todayRdv = computed(() => {
    const t = toIsoDate(new Date());
    return (this.rdv.data() ?? []).filter((r) => r.creneau.debut.startsWith(t) && r.statut !== 'ANNULE').sort((a, b) => a.creneau.debut.localeCompare(b.creneau.debut));
  });
  protected runningInterventions = computed(() => (this.interventions.data() ?? []).filter((i) => i.statut === 'EN_COURS').length);
  protected criticalAlerts = computed(() => (this.alertes.data() ?? []).filter((a) => a.priorite === 'CRITIQUE').length);

  protected kpis = computed(() => [
    { label: 'Patients suivis', value: this.patients.data()?.length ?? null, icon: 'groups', tone: 'bg-primary-soft text-on-primary-soft', hint: `${this.riskCounts()['CRITICAL'] + this.riskCounts()['HIGH']} à risque élevé`, link: '/console/patients' },
    { label: 'Alertes actives', value: this.alertes.data()?.length ?? null, icon: 'notifications_active', tone: 'bg-danger-soft text-danger', hint: `${this.criticalAlerts()} critique(s)`, link: '/console/surveillance' },
    { label: 'Interventions', value: this.interventions.data()?.length ?? null, icon: 'emergency', tone: 'bg-warn-soft text-warn', hint: `${this.runningInterventions()} en cours`, link: '/console/interventions' },
    { label: 'RDV aujourd’hui', value: this.rdv.data() ? this.todayRdv().length : null, icon: 'calendar_today', tone: 'bg-success-soft text-success', hint: `${(this.rdv.data() ?? []).filter((r) => r.statut === 'PLANIFIE').length} à confirmer`, link: '/console/rendez-vous' },
  ]);

  protected greeting = new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour';
  protected today = new Date();

  constructor() {
    // Live alert feed: new alerts are prepended, acknowledged ones removed.
    const sub = this.tele.flux({}, (s) => this.live.set(s)).subscribe((e) => {
      if (e.type === 'alerte') this.alertes.set([e.data, ...(this.alertes.data() ?? []).filter((a) => a.id !== e.data.id)]);
      else if (e.type === 'alerte-maj' && e.data.statut === 'ACQUITTEE') {
        this.alertes.set((this.alertes.data() ?? []).filter((a) => a.id !== e.data.id));
        this.interventions.reload();
      }
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  latest(p: DashPatient) {
    return p.vitals[0];
  }

  vitalTone(key: 'fc' | 'spo2' | 't' | 'tas', v: number): string {
    const bad = key === 'fc' ? v > 120 || v < 50 : key === 'spo2' ? v < 90 : key === 't' ? v >= 38.5 || v < 35 : v >= 160 || v < 90;
    const warn = key === 'fc' ? v > 100 : key === 'spo2' ? v < 94 : key === 't' ? v >= 37.8 : v >= 140;
    return bad ? 'text-danger' : warn ? 'text-warn' : 'text-ink';
  }

  ago(ms: number): string {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return `il y a ${s} s`;
    if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
    return `il y a ${Math.round(s / 3600)} h`;
  }
}

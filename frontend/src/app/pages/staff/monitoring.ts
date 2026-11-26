import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin, of, catchError } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http';
import { ALERTE_ICON, CONSTANTES, PRIORITE, STATUT_ALERTE, typeAlerte } from '../../core/labels';
import { AlerteTelemetrie, Mesure, Patient, PatientTelemetrie, ResultatMesure } from '../../core/models';
import { TelemetrieApi } from '../../core/services';
import { ToastService } from '../../core/ui.service';
import { Badge, Dialog, Empty, ErrorState, PageHeader, Skeleton, Sparkline, Spinner, loader } from '../../shared/ui';
import { Flash, Reveal } from '../../shared/motion';

type Scenario = { id: string; label: string; icon: string; values: Partial<Mesure> };

const SCENARIOS: Scenario[] = [
  { id: 'normal', label: 'Normal', icon: 'favorite', values: { frequence_cardiaque: 76, spo2: 98, temperature: 36.8, tension_systolique: 122, tension_diastolique: 78, frequence_respiratoire: 15 } },
  { id: 'tachy', label: 'Tachycardie', icon: 'ecg_heart', values: { frequence_cardiaque: 128, spo2: 95, temperature: 37.3, tension_systolique: 138, tension_diastolique: 88, frequence_respiratoire: 20 } },
  { id: 'hypoxie', label: 'Hypoxie', icon: 'spo2', values: { frequence_cardiaque: 104, spo2: 87, temperature: 37.1, tension_systolique: 128, tension_diastolique: 80, frequence_respiratoire: 26 } },
  { id: 'fievre', label: 'Fièvre', icon: 'thermostat', values: { frequence_cardiaque: 98, spo2: 96, temperature: 39.2, tension_systolique: 118, tension_diastolique: 74, frequence_respiratoire: 21 } },
  { id: 'crise', label: 'Crise cardiaque', icon: 'cardiology', values: { frequence_cardiaque: 158, spo2: 86, temperature: 37.6, tension_systolique: 92, tension_diastolique: 58, frequence_respiratoire: 28 } },
  { id: 'chute', label: 'Chute', icon: 'personal_injury', values: { frequence_cardiaque: 110, spo2: 95, chute_detectee: true, acceleration_g: 6.2 } },
];

@Component({
  selector: 'app-monitoring',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, Badge, Dialog, Empty, ErrorState, PageHeader, Skeleton, Sparkline, Spinner, Flash, Reveal],
  templateUrl: './monitoring.html',
})
export class Monitoring {
  private tele = inject(TelemetrieApi);
  private rest = inject(PortailApi);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private destroy = inject(DestroyRef);

  protected CONSTANTES = CONSTANTES;
  protected PRIORITE = PRIORITE;
  protected STATUT_ALERTE = STATUT_ALERTE;
  protected ALERTE_ICON = ALERTE_ICON;
  protected typeAlerte = typeAlerte;
  protected scenarios = SCENARIOS;

  protected tiles = loader<PatientTelemetrie[]>(() => this.tele.patients());
  protected alerts = loader<AlerteTelemetrie[]>(() => this.tele.alertes({ limite: 100 }));
  protected directory = loader<Patient[]>(() => this.rest.patients().pipe(catchError(() => of([] as Patient[]))));
  protected seuils = loader(() => this.tele.seuils(), { immediate: false });
  protected history = signal<Record<string, Mesure[]>>({});

  protected status = signal<'connecting' | 'live' | 'offline'>('connecting');
  protected paused = signal(false);
  protected alertFilter = signal<'NOUVELLE' | 'ALL'>('NOUVELLE');
  protected acking = signal<string | null>(null);
  protected seuilsOpen = signal(false);
  protected eventsPerMin = signal(0);
  private eventTimes: number[] = [];

  // simulator
  protected simPatient = 'P001';
  protected simValues: Partial<Mesure> = { ...SCENARIOS[0].values };
  protected simScenario = signal('normal');
  protected simBusy = signal(false);
  protected simResult = signal<ResultatMesure | null>(null);
  protected autoSend = signal(false);
  private autoTimer: ReturnType<typeof setInterval> | undefined;
  private stream?: Subscription;

  protected shownAlerts = computed(() => (this.alerts.data() ?? []).filter((a) => this.alertFilter() === 'ALL' || a.statut === 'NOUVELLE'));
  protected newCount = computed(() => (this.alerts.data() ?? []).filter((a) => a.statut === 'NOUVELLE').length);
  protected names = computed(() => Object.fromEntries((this.directory.data() ?? []).map((p) => [p.id, `${p.prenom} ${p.nom}`])) as Record<string, string>);
  protected simPatients = computed(() => {
    const ids = new Set([...(this.directory.data() ?? []).map((p) => p.id), ...(this.tiles.data() ?? []).map((t) => t.patient_id)]);
    if (!ids.size) ['P001', 'P002', 'P003', 'P004'].forEach((x) => ids.add(x));
    return [...ids].sort();
  });

  constructor() {
    this.loadHistory();
    this.connect();
    const tick = setInterval(() => {
      const now = Date.now();
      this.eventTimes = this.eventTimes.filter((t) => now - t < 60_000);
      this.eventsPerMin.set(this.eventTimes.length);
    }, 2000);
    this.destroy.onDestroy(() => {
      clearInterval(tick);
      clearInterval(this.autoTimer);
      this.stream?.unsubscribe();
    });
  }

  private loadHistory(): void {
    this.tele.patients().subscribe({
      next: (list) => {
        if (!list.length) return;
        forkJoin(list.map((p) => this.tele.constantes(p.patient_id, 30).pipe(catchError(() => of([] as Mesure[]))))).subscribe((all) => {
          const h: Record<string, Mesure[]> = {};
          list.forEach((p, i) => (h[p.patient_id] = all[i].slice().reverse()));
          this.history.set({ ...h, ...this.history() });
        });
      },
      error: () => undefined,
    });
  }

  private connect(): void {
    this.stream?.unsubscribe();
    this.stream = this.tele.flux({ mesures: true }, (s) => this.status.set(s)).subscribe((e) => {
      if (this.paused() || e.type === 'ping') return;
      this.eventTimes.push(Date.now());
      if (e.type === 'mesure') this.onMesure(e.data);
      else if (e.type === 'alerte') {
        this.alerts.set([e.data, ...(this.alerts.data() ?? []).filter((a) => a.id !== e.data.id)]);
        this.patchTile(e.data.patient_id, (t) => ({ ...t, alertes_actives: t.alertes_actives + 1, priorite_max_active: worse(t.priorite_max_active, e.data.priorite) }));
        if (e.data.priorite === 'CRITIQUE') this.toast.error(`Alerte critique · ${e.data.patient_id} · ${typeAlerte(e.data.type)}`);
      } else if (e.type === 'alerte-maj') {
        this.alerts.set((this.alerts.data() ?? []).map((a) => (a.id === e.data.id ? e.data : a)));
        if (e.data.statut === 'ACQUITTEE') this.refreshTilesSoon();
      }
    });
  }

  private onMesure(m: Mesure): void {
    const h = { ...this.history() };
    h[m.patient_id] = [...(h[m.patient_id] ?? []), m].slice(-30);
    this.history.set(h);
    const exists = (this.tiles.data() ?? []).some((t) => t.patient_id === m.patient_id);
    if (!exists) {
      this.tiles.set([...(this.tiles.data() ?? []), { patient_id: m.patient_id, derniere_mesure: m, nombre_mesures: 1, alertes_actives: 0, priorite_max_active: null }].sort((a, b) => a.patient_id.localeCompare(b.patient_id)));
    } else this.patchTile(m.patient_id, (t) => ({ ...t, derniere_mesure: { ...(t.derniere_mesure ?? {}), ...m }, nombre_mesures: t.nombre_mesures + 1 }));
  }

  private patchTile(id: string, fn: (t: PatientTelemetrie) => PatientTelemetrie): void {
    this.tiles.set((this.tiles.data() ?? []).map((t) => (t.patient_id === id ? fn(t) : t)));
  }

  private tilesTimer: ReturnType<typeof setTimeout> | undefined;
  private refreshTilesSoon(): void {
    clearTimeout(this.tilesTimer);
    this.tilesTimer = setTimeout(() => this.tele.patients().subscribe({ next: (l) => this.tiles.set(l), error: () => undefined }), 400);
  }

  togglePause(): void {
    this.paused.update((p) => !p);
    if (!this.paused()) {
      this.tiles.reload();
      this.alerts.reload();
    }
  }

  series(pid: string, key: string): number[] {
    return (this.history()[pid] ?? []).map((m) => (m as unknown as Record<string, number>)[key]).filter((v) => typeof v === 'number');
  }

  value(m: Mesure | null, key: string): number | undefined {
    return m ? (m as unknown as Record<string, number | undefined>)[key] : undefined;
  }

  isAbnormal(key: string, v: number | undefined): boolean {
    const c = CONSTANTES.find((x) => x.key === key);
    return !!c && v !== undefined && (v < c.min || v > c.max);
  }

  ack(a: AlerteTelemetrie): void {
    this.acking.set(a.id);
    const by = this.auth.user()?.name || this.auth.user()?.username || 'console';
    this.tele.acquitter(a.id, by).subscribe({
      next: (u) => {
        this.alerts.set((this.alerts.data() ?? []).map((x) => (x.id === u.id ? u : x)));
        this.acking.set(null);
        this.refreshTilesSoon();
      },
      error: (e) => {
        this.acking.set(null);
        this.toast.error(errorMessage(e));
      },
    });
  }

  ackAll(): void {
    for (const a of (this.alerts.data() ?? []).filter((x) => x.statut === 'NOUVELLE')) this.ack(a);
  }

  // ---------------------------------------------------------------- simulator
  pickScenario(s: Scenario): void {
    this.simScenario.set(s.id);
    this.simValues = { ...s.values };
  }

  send(values: Partial<Mesure> = this.simValues): void {
    this.simBusy.set(true);
    const body: Partial<Mesure> = { capteur_id: `WEB-${this.simPatient}`, patient_id: this.simPatient, ...clean(values) };
    this.tele.envoyerMesure(body).subscribe({
      next: (r) => {
        this.simBusy.set(false);
        this.simResult.set(r);
        if (!r.acceptee) this.toast.error(r.erreur ?? 'Mesure refusée');
      },
      error: (e) => {
        this.simBusy.set(false);
        this.simResult.set(null);
        this.toast.error(errorMessage(e));
        this.stopAuto();
      },
    });
  }

  toggleAuto(): void {
    if (this.autoSend()) return this.stopAuto();
    this.autoSend.set(true);
    const tick = () => {
      const base = this.simValues;
      const j = (v: number | undefined, d: number, dec = 0) => (v === undefined ? undefined : +(v + (Math.random() * 2 - 1) * d).toFixed(dec));
      this.send({
        ...base,
        frequence_cardiaque: j(base.frequence_cardiaque, 3),
        spo2: base.spo2 === undefined ? undefined : Math.min(100, j(base.spo2, 1)!),
        temperature: j(base.temperature, 0.1, 1),
        tension_systolique: j(base.tension_systolique, 3),
        tension_diastolique: j(base.tension_diastolique, 2),
        frequence_respiratoire: j(base.frequence_respiratoire, 1),
      });
    };
    tick();
    this.autoTimer = setInterval(tick, 2500);
  }

  stopAuto(): void {
    clearInterval(this.autoTimer);
    this.autoSend.set(false);
  }

  openSeuils(): void {
    this.seuilsOpen.set(true);
    if (!this.seuils.data()) this.seuils.reload();
  }

  ago(ms: number): string {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return `${s} s`;
    if (s < 3600) return `${Math.round(s / 60)} min`;
    return `${Math.round(s / 3600)} h`;
  }
}

const RANK = ['BASSE', 'MOYENNE', 'HAUTE', 'CRITIQUE'];
function worse<T extends string | null>(a: T, b: string): T {
  return (RANK.indexOf(b) > RANK.indexOf(a ?? '') ? b : a) as T;
}

function clean(v: Partial<Mesure>): Partial<Mesure> {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null && x !== '' && !(typeof x === 'number' && Number.isNaN(x)))) as Partial<Mesure>;
}

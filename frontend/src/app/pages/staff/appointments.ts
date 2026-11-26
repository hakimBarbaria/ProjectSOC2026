import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PortailApi } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { STATUT_RDV, TYPE_RDV, toIsoDate } from '../../core/labels';
import { Medecin, RendezVous, StatutRendezVous } from '../../core/models';
import { ToastService } from '../../core/ui.service';
import { Avatar, Badge, ConfirmService, Empty, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';

type Period = 'today' | 'upcoming' | 'past' | 'all';

@Component({
  selector: 'app-staff-appointments',
  imports: [DatePipe, RouterLink, Avatar, Badge, Empty, ErrorState, PageHeader, Skeleton, Reveal],
  template: `<app-page-header title="Rendez-vous" subtitle="Agenda de tous les médecins : confirmez, clôturez ou annulez les consultations.">
      <a routerLink="nouveau" class="btn btn-filled"><span aria-hidden="true" class="icon text-[20px]!">add</span>Nouveau rendez-vous</a>
    </app-page-header>

    <div class="mb-6 flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        @for (p of periods; track p.id) {
          <button class="chip" [attr.aria-pressed]="period() === p.id" (click)="period.set(p.id)">
            @if (period() === p.id) { <span aria-hidden="true" class="icon text-[18px]!">check</span> }{{ p.label }}
          </button>
        }
        <span class="mx-1 hidden h-6 w-px bg-line sm:block"></span>
        @for (s of statuts; track s) {
          <button class="chip" [attr.aria-pressed]="statut() === s" (click)="statut.set(statut() === s ? null : s)">{{ STATUT_RDV[s].label }} <span class="text-ink-3">{{ counts()[s] }}</span></button>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button class="chip" [attr.aria-pressed]="!medecin()" (click)="medecin.set(null)">Tous les médecins</button>
        @for (m of medecins(); track m.id) {
          <button class="chip h-9! pl-1!" [attr.aria-pressed]="medecin() === m.id" (click)="medecin.set(medecin() === m.id ? null : m.id)"><app-avatar [name]="m.prenom + ' ' + m.nom" [size]="26" />Dr {{ m.nom }}</button>
        }
        <div class="ml-auto flex h-10 w-full items-center gap-2 rounded-full bg-surface-2 px-4 sm:w-64">
          <span aria-hidden="true" class="icon text-[20px]! text-ink-3">search</span>
          <input class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-3" placeholder="Patient ou motif" [value]="q()" (input)="q.set($any($event.target).value)" aria-label="Rechercher" />
        </div>
      </div>
    </div>

    @if (list.loading()) {
      <div class="flex flex-col gap-2">@for (i of [1, 2, 3, 4]; track i) { <app-skeleton class="h-20" /> }</div>
    } @else if (list.error()) {
      <app-error [message]="list.error()!" (retry)="list.reload()" />
    } @else {
      @for (g of grouped(); track g.day; let gi = $index) {
        <section [appReveal]="gi" class="mb-6">
          <h2 class="sticky top-16 z-10 -mx-2 mb-2 bg-bg/90 px-2 py-2 text-sm font-medium text-ink-2 backdrop-blur">{{ g.date | date: 'EEEE d MMMM y' }} <span class="text-ink-3">· {{ g.items.length }}</span></h2>
          <div class="card divide-y divide-line overflow-hidden">
            @for (r of g.items; track r.id) {
              <div class="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors hover:bg-surface-1">
                <span class="w-24 font-mono text-sm text-primary">{{ r.creneau.debut | date: 'HH:mm' }}–{{ r.creneau.fin | date: 'HH:mm' }}</span>
                <a [routerLink]="['/console/patients', r.patientId]" class="flex min-w-0 flex-1 items-center gap-3">
                  <app-avatar [name]="r.patientNom" [size]="36" />
                  <span class="min-w-0"><span class="block truncate text-[15px] text-ink">{{ r.patientNom }}</span><span class="block truncate text-xs text-ink-3">{{ r.motif }}</span></span>
                </a>
                <span class="hidden text-sm text-ink-2 md:block">Dr {{ r.creneau.medecin.nom }}</span>
                <app-badge [tone]="TYPE_RDV[r.type].tone" [icon]="TYPE_RDV[r.type].icon">{{ TYPE_RDV[r.type].label }}</app-badge>
                <app-badge [tone]="STATUT_RDV[r.statut].tone">{{ STATUT_RDV[r.statut].label }}</app-badge>
                <div class="flex gap-1">
                  @if (r.statut === 'PLANIFIE') {
                    <button class="btn-icon size-9!" title="Confirmer" aria-label="Confirmer" [disabled]="busy() === r.id" (click)="setStatut(r, 'CONFIRME')"><span aria-hidden="true" class="icon text-[20px]! text-success">check_circle</span></button>
                  }
                  @if (r.statut === 'PLANIFIE' || r.statut === 'CONFIRME') {
                    <button class="btn-icon size-9!" title="Marquer terminé" aria-label="Marquer terminé" [disabled]="busy() === r.id" (click)="setStatut(r, 'TERMINE')"><span aria-hidden="true" class="icon text-[20px]!">task_alt</span></button>
                    <a class="btn-icon size-9!" title="Déplacer" aria-label="Déplacer" routerLink="nouveau" [queryParams]="{ deplacer: r.id }"><span aria-hidden="true" class="icon text-[20px]!">event_repeat</span></a>
                    <button class="btn-icon size-9!" title="Annuler" aria-label="Annuler" [disabled]="busy() === r.id" (click)="cancel(r)"><span aria-hidden="true" class="icon text-[20px]! text-danger">event_busy</span></button>
                  } @else {
                    <button class="btn-icon size-9!" title="Supprimer" aria-label="Supprimer" [disabled]="busy() === r.id" (click)="remove(r)"><span aria-hidden="true" class="icon text-[20px]!">delete</span></button>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      } @empty {
        <div class="card"><app-empty icon="event_note" title="Aucun rendez-vous" text="Aucun rendez-vous ne correspond à ces filtres." /></div>
      }
    }`,
})
export class StaffAppointments {
  private api = inject(PortailApi);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  protected STATUT_RDV = STATUT_RDV;
  protected TYPE_RDV = TYPE_RDV;
  protected statuts: StatutRendezVous[] = ['PLANIFIE', 'CONFIRME', 'TERMINE', 'ANNULE'];
  protected periods: { id: Period; label: string }[] = [
    { id: 'upcoming', label: 'À venir' },
    { id: 'today', label: 'Aujourd’hui' },
    { id: 'past', label: 'Passés' },
    { id: 'all', label: 'Tous' },
  ];

  protected list = loader<RendezVous[]>(() => this.api.rendezVous());
  protected period = signal<Period>('upcoming');
  protected statut = signal<StatutRendezVous | null>(null);
  protected medecin = signal<string | null>(null);
  protected q = signal('');
  protected busy = signal<number | null>(null);

  protected medecins = computed(() => {
    const m = new Map<string, Medecin>();
    for (const r of this.list.data() ?? []) m.set(r.creneau.medecin.id, r.creneau.medecin);
    return [...m.values()].sort((a, b) => a.nom.localeCompare(b.nom));
  });
  private inPeriod = computed(() => {
    const today = toIsoDate(new Date());
    return (this.list.data() ?? []).filter((r) => {
      const d = r.creneau.debut.slice(0, 10);
      switch (this.period()) {
        case 'today':
          return d === today;
        case 'upcoming':
          return d >= today;
        case 'past':
          return d < today;
        default:
          return true;
      }
    });
  });
  protected counts = computed(() => {
    const c: Record<string, number> = { PLANIFIE: 0, CONFIRME: 0, TERMINE: 0, ANNULE: 0 };
    for (const r of this.inPeriod()) c[r.statut]++;
    return c;
  });
  protected grouped = computed(() => {
    const q = this.q().trim().toLowerCase();
    const items = this.inPeriod()
      .filter((r) => (!this.statut() || r.statut === this.statut()) && (!this.medecin() || r.creneau.medecin.id === this.medecin()))
      .filter((r) => !q || `${r.patientNom} ${r.motif} ${r.patientId}`.toLowerCase().includes(q))
      .sort((a, b) => (this.period() === 'past' ? b.creneau.debut.localeCompare(a.creneau.debut) : a.creneau.debut.localeCompare(b.creneau.debut)));
    const groups: { day: string; date: Date; items: RendezVous[] }[] = [];
    for (const r of items) {
      const day = r.creneau.debut.slice(0, 10);
      const g = groups.at(-1);
      if (g && g.day === day) g.items.push(r);
      else groups.push({ day, date: new Date(day + 'T00:00:00'), items: [r] });
    }
    return groups;
  });

  private replace(u: RendezVous): void {
    this.list.set((this.list.data() ?? []).map((x) => (x.id === u.id ? u : x)));
  }

  setStatut(r: RendezVous, statut: StatutRendezVous): void {
    this.busy.set(r.id);
    this.api.modifierRendezVous(r.id, { statut }).subscribe({
      next: (u) => {
        this.replace(u);
        this.busy.set(null);
        this.toast.success(`${u.patientNom} · ${STATUT_RDV[u.statut].label.toLowerCase()}`);
      },
      error: (e) => {
        this.busy.set(null);
        this.toast.error(errorMessage(e));
      },
    });
  }

  async cancel(r: RendezVous): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Annuler le rendez-vous ?', message: `${r.patientNom} — ${r.motif}. Le créneau redeviendra disponible.`, confirm: 'Annuler le rendez-vous', danger: true }))) return;
    this.busy.set(r.id);
    this.api.annulerRendezVous(r.id).subscribe({
      next: (u) => {
        this.replace(u);
        this.busy.set(null);
        this.toast.success('Rendez-vous annulé');
      },
      error: (e) => {
        this.busy.set(null);
        this.toast.error(errorMessage(e));
      },
    });
  }

  async remove(r: RendezVous): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Supprimer définitivement ?', message: `Le rendez-vous de ${r.patientNom} (${r.motif}) sera supprimé de l’historique. Cette action est irréversible.`, confirm: 'Supprimer', danger: true, icon: 'delete' }))) return;
    this.busy.set(r.id);
    this.api.supprimerRendezVous(r.id).subscribe({
      next: () => {
        this.list.set((this.list.data() ?? []).filter((x) => x.id !== r.id));
        this.busy.set(null);
        this.toast.success('Rendez-vous supprimé');
      },
      error: (e) => {
        this.busy.set(null);
        this.toast.error(errorMessage(e));
      },
    });
  }
}

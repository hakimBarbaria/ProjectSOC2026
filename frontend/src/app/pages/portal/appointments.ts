import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { STATUT_RDV, TYPE_RDV } from '../../core/labels';
import { RendezVous } from '../../core/models';
import { PatientContext, ToastService } from '../../core/ui.service';
import { Badge, ConfirmService, Empty, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';
import { PatientGate, onPatient } from './patient-gate';

type Tab = 'avenir' | 'passes' | 'annules';

@Component({
  selector: 'app-portal-appointments',
  imports: [DatePipe, RouterLink, Badge, Empty, ErrorState, PageHeader, Skeleton, Reveal, PatientGate],
  template: `<app-patient-gate>
    <app-page-header title="Mes rendez-vous" subtitle="Consultez, déplacez ou annulez vos consultations.">
      <a routerLink="/portail/rendez-vous/nouveau" class="btn btn-filled"><span aria-hidden="true" class="icon text-[20px]!">add</span>Prendre rendez-vous</a>
    </app-page-header>

    <div class="mb-6 inline-flex rounded-full border border-line-strong p-1" role="tablist">
      @for (t of tabs; track t.id) {
        <button role="tab" class="flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors" [attr.aria-selected]="tab() === t.id"
          [class.bg-primary-soft]="tab() === t.id" [class.text-on-primary-soft]="tab() === t.id" [class.text-ink-2]="tab() !== t.id" (click)="tab.set(t.id)">
          @if (tab() === t.id) { <span aria-hidden="true" class="icon text-[18px]!">check</span> }
          {{ t.label }} <span class="text-xs opacity-70">{{ counts()[t.id] }}</span>
        </button>
      }
    </div>

    @if (rdv.loading()) {
      <div class="flex flex-col gap-3">@for (i of [1, 2, 3]; track i) { <app-skeleton class="h-28" /> }</div>
    } @else if (rdv.error()) {
      <app-error [message]="rdv.error()!" (retry)="rdv.reload()" />
    } @else {
      <div class="flex flex-col gap-3">
        @for (r of shown(); track r.id; let i = $index) {
          <article [appReveal]="i" class="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <div class="flex w-full items-center gap-4 sm:w-auto">
              <div class="flex w-16 shrink-0 flex-col items-center rounded-2xl bg-surface-2 py-2 text-center">
                <span class="text-[11px] font-medium tracking-wide text-primary uppercase">{{ r.creneau.debut | date: 'MMM' }}</span>
                <span class="text-2xl leading-tight text-ink">{{ r.creneau.debut | date: 'd' }}</span>
                <span class="text-[11px] text-ink-3">{{ r.creneau.debut | date: 'EEE' }}</span>
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm text-ink-2">{{ r.creneau.debut | date: 'HH:mm' }} – {{ r.creneau.fin | date: 'HH:mm' }} · Dr {{ r.creneau.medecin.prenom }} {{ r.creneau.medecin.nom }}</p>
                <p class="mt-0.5 truncate text-lg text-ink">{{ r.motif }}</p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <app-badge [tone]="STATUT_RDV[r.statut].tone" [icon]="STATUT_RDV[r.statut].icon">{{ STATUT_RDV[r.statut].label }}</app-badge>
                  <app-badge [tone]="TYPE_RDV[r.type].tone" [icon]="TYPE_RDV[r.type].icon">{{ TYPE_RDV[r.type].label }}</app-badge>
                  <app-badge icon="stethoscope">{{ r.creneau.medecin.specialite }}</app-badge>
                </div>
              </div>
            </div>
            @if (tab() === 'avenir') {
              <div class="flex shrink-0 gap-2 sm:ml-auto">
                <a class="btn btn-outline btn-sm" routerLink="/portail/rendez-vous/nouveau" [queryParams]="{ deplacer: r.id, specialite: r.creneau.medecin.specialite }"><span aria-hidden="true" class="icon text-[18px]!">event_repeat</span>Déplacer</a>
                <button class="btn btn-sm btn-text text-danger!" [disabled]="busy() === r.id" (click)="cancel(r)"><span aria-hidden="true" class="icon text-[18px]!">event_busy</span>Annuler</button>
              </div>
            }
          </article>
        } @empty {
          <div class="card">
            <app-empty [icon]="tab() === 'avenir' ? 'event_available' : 'history'" [title]="tab() === 'avenir' ? 'Aucun rendez-vous à venir' : 'Rien à afficher'"
              [text]="tab() === 'avenir' ? 'Réservez une consultation avec l’un de nos médecins.' : undefined">
              @if (tab() === 'avenir') {
                <a routerLink="/portail/rendez-vous/nouveau" class="btn btn-tonal mt-2">Prendre rendez-vous</a>
              }
            </app-empty>
          </div>
        }
      </div>
    }
  </app-patient-gate>`,
})
export class PortalAppointments {
  private api = inject(PortailApi);
  private ctx = inject(PatientContext);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  protected STATUT_RDV = STATUT_RDV;
  protected TYPE_RDV = TYPE_RDV;

  protected tabs: { id: Tab; label: string }[] = [
    { id: 'avenir', label: 'À venir' },
    { id: 'passes', label: 'Passés' },
    { id: 'annules', label: 'Annulés' },
  ];
  protected tab = signal<Tab>('avenir');
  protected busy = signal<number | null>(null);

  protected rdv = loader<RendezVous[]>(() => (this.ctx.id() ? this.api.rendezVousPatient(this.ctx.id()!) : of([])), { immediate: false });

  private groups = computed(() => {
    const now = new Date();
    const all = this.rdv.data() ?? [];
    const avenir = all.filter((r) => r.statut !== 'ANNULE' && r.statut !== 'TERMINE' && new Date(r.creneau.fin) >= now).sort((a, b) => a.creneau.debut.localeCompare(b.creneau.debut));
    const annules = all.filter((r) => r.statut === 'ANNULE').sort((a, b) => b.creneau.debut.localeCompare(a.creneau.debut));
    const passes = all.filter((r) => !avenir.includes(r) && !annules.includes(r)).sort((a, b) => b.creneau.debut.localeCompare(a.creneau.debut));
    return { avenir, passes, annules };
  });
  protected counts = computed(() => ({ avenir: this.groups().avenir.length, passes: this.groups().passes.length, annules: this.groups().annules.length }));
  protected shown = computed(() => this.groups()[this.tab()]);

  constructor() {
    onPatient(() => this.rdv.reload());
  }

  async cancel(r: RendezVous): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Annuler ce rendez-vous ?',
      message: `${r.motif} — le créneau sera libéré et proposé à d’autres patients.`,
      confirm: 'Annuler le rendez-vous',
      danger: true,
      icon: 'event_busy',
    });
    if (!ok) return;
    this.busy.set(r.id);
    this.api.annulerRendezVous(r.id).subscribe({
      next: (u) => {
        this.rdv.set((this.rdv.data() ?? []).map((x) => (x.id === u.id ? u : x)));
        this.toast.success('Rendez-vous annulé');
        this.busy.set(null);
      },
      error: (e) => {
        this.toast.error(errorMessage(e));
        this.busy.set(null);
      },
    });
  }
}

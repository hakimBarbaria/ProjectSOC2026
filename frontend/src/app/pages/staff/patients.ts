import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PortailApi } from '../../core/api.service';
import { RISQUE } from '../../core/labels';
import { DashPatient, Patient } from '../../core/models';
import { DashboardApi } from '../../core/services';
import { Avatar, Badge, Empty, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';
import { PatientForm } from './patient-form';
import { catchError, of } from 'rxjs';

@Component({
  selector: 'app-patients',
  imports: [RouterLink, Avatar, Badge, Empty, ErrorState, PageHeader, Skeleton, Reveal, PatientForm],
  template: `<app-page-header title="Patients" subtitle="Annuaire des dossiers du portail patient.">
      @if (view() === 'grid') {
        <button class="btn-icon" aria-label="Affichage liste" (click)="view.set('list')"><span aria-hidden="true" class="icon">view_list</span></button>
      } @else {
        <button class="btn-icon" aria-label="Affichage grille" (click)="view.set('grid')"><span aria-hidden="true" class="icon">grid_view</span></button>
      }
      <button class="btn btn-filled" (click)="formOpen.set(true)"><span aria-hidden="true" class="icon text-[20px]!">person_add</span>Nouveau patient</button>
    </app-page-header>

    <div class="mb-6 flex h-12 max-w-xl items-center gap-3 rounded-full bg-surface-2 px-5">
      <span aria-hidden="true" class="icon text-ink-3">search</span>
      <input class="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-3" placeholder="Nom, dossier, CIN, ville…" [value]="q()" (input)="q.set($any($event.target).value)" aria-label="Rechercher un patient" />
      @if (q()) { <button class="btn-icon size-8!" aria-label="Effacer" (click)="q.set('')"><span aria-hidden="true" class="icon text-[18px]!">close</span></button> }
    </div>

    @if (list.loading()) {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">@for (i of [1, 2, 3, 4, 5, 6]; track i) { <app-skeleton class="h-40 rounded-3xl!" /> }</div>
    } @else if (list.error()) {
      <app-error [message]="list.error()!" (retry)="list.reload()" />
    } @else if (view() === 'grid') {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        @for (p of shown(); track p.id; let i = $index) {
          <a [appReveal]="i" [routerLink]="[p.id]" class="card card-hover flex flex-col gap-4 p-5">
            <div class="flex items-center gap-3">
              <app-avatar [name]="p.prenom + ' ' + p.nom" [size]="48" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-[17px] text-ink">{{ p.prenom }} {{ p.nom }}</p>
                <p class="text-sm text-ink-3"><span class="font-mono">{{ p.id }}</span> · {{ p.age }} ans · {{ p.sexe === 'F' ? 'F' : 'M' }}</p>
              </div>
              @if (risk()[p.id]; as r) { <app-badge [tone]="RISQUE[r.niveauRisque].tone">{{ RISQUE[r.niveauRisque].label }}</app-badge> }
            </div>
            <div class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
              @if (risk()[p.id]; as r) { <span><span aria-hidden="true" class="icon mr-1 align-[-5px] text-[18px]! text-ink-3">local_hospital</span>{{ r.service }}</span> }
              <span><span aria-hidden="true" class="icon mr-1 align-[-5px] text-[18px]! text-ink-3">location_on</span>{{ p.coordonnees?.ville || '—' }}</span>
              <span><span aria-hidden="true" class="icon mr-1 align-[-5px] text-[18px]! text-ink-3">bloodtype</span>{{ p.groupeSanguin || '—' }}</span>
            </div>
            @if (p.allergies) { <p class="truncate text-xs text-danger"><span aria-hidden="true" class="icon mr-1 align-[-4px] text-[16px]!">allergy</span>{{ p.allergies }}</p> }
          </a>
        } @empty {
          <div class="card sm:col-span-2 xl:col-span-3"><app-empty icon="person_search" title="Aucun patient trouvé" /></div>
        }
      </div>
    } @else {
      <div class="card overflow-x-auto">
        <table class="table">
          <thead><tr><th>Patient</th><th>Dossier</th><th>Âge</th><th>Ville</th><th>CNAM</th><th>Risque</th><th></th></tr></thead>
          <tbody>
            @for (p of shown(); track p.id) {
              <tr class="cursor-pointer" (click)="router.navigate(['/console/patients', p.id])">
                <td><span class="flex items-center gap-3"><app-avatar [name]="p.prenom + ' ' + p.nom" [size]="32" /><span class="text-ink">{{ p.prenom }} {{ p.nom }}</span></span></td>
                <td class="font-mono">{{ p.id }}</td>
                <td>{{ p.age }}</td>
                <td>{{ p.coordonnees?.ville || '—' }}</td>
                <td class="font-mono text-xs">{{ p.numeroVignetteCNAM || '—' }}</td>
                <td>@if (risk()[p.id]; as r) { <app-badge [tone]="RISQUE[r.niveauRisque].tone">{{ RISQUE[r.niveauRisque].label }}</app-badge> } @else { — }</td>
                <td class="text-right"><span aria-hidden="true" class="icon text-ink-3">chevron_right</span></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    <app-patient-form [(open)]="formOpen" (saved)="onCreated($event)" />`,
})
export class Patients {
  private api = inject(PortailApi);
  private dash = inject(DashboardApi);
  protected router = inject(Router);
  protected RISQUE = RISQUE;

  protected list = loader<Patient[]>(() => this.api.patients());
  private dashboard = loader<DashPatient[]>(() => this.dash.patients().pipe(catchError(() => of([] as DashPatient[]))));
  protected q = signal('');
  protected view = signal<'grid' | 'list'>('grid');
  protected formOpen = signal(false);

  protected risk = computed(() => Object.fromEntries((this.dashboard.data() ?? []).map((d) => [d.id, d])) as Record<string, DashPatient>);
  protected shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return (this.list.data() ?? [])
      .filter((p) => !q || `${p.prenom} ${p.nom} ${p.id} ${p.cin ?? ''} ${p.coordonnees?.ville ?? ''} ${p.numeroVignetteCNAM ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.id.localeCompare(b.id));
  });

  onCreated(p: Patient): void {
    this.list.set([...(this.list.data() ?? []), p]);
    void this.router.navigate(['/console/patients', p.id]);
  }
}

import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { STATUT_AMBULANCE, STATUT_RDV, TYPE_RDV } from '../../core/labels';
import { PatientContext } from '../../core/ui.service';
import { InterventionAmbulance, Ordonnance, RendezVous } from '../../core/models';
import { Badge, ErrorState, Skeleton, loader } from '../../shared/ui';
import { Lift, Reveal } from '../../shared/motion';
import { PatientGate, onPatient } from './patient-gate';

@Component({
  selector: 'app-portal-home',
  imports: [DatePipe, RouterLink, Badge, ErrorState, Skeleton, Reveal, Lift, PatientGate],
  templateUrl: './home.html',
})
export class PortalHome {
  private api = inject(PortailApi);
  protected ctx = inject(PatientContext);
  protected STATUT_RDV = STATUT_RDV;
  protected TYPE_RDV = TYPE_RDV;
  protected STATUT_AMBULANCE = STATUT_AMBULANCE;

  protected rdv = loader<RendezVous[]>(() => (this.ctx.id() ? this.api.rendezVousPatient(this.ctx.id()!) : of([])), { immediate: false });
  protected ordonnances = loader<Ordonnance[]>(() => (this.ctx.id() ? this.api.prescriptions(this.ctx.id()!, 'ACTIVE') : of([])), { immediate: false });
  protected urgences = loader<InterventionAmbulance[]>(() => (this.ctx.id() ? this.api.interventionsPatient(this.ctx.id()!) : of([])), { immediate: false });

  protected upcoming = computed(() =>
    (this.rdv.data() ?? [])
      .filter((r) => (r.statut === 'PLANIFIE' || r.statut === 'CONFIRME') && new Date(r.creneau.fin) >= new Date())
      .sort((a, b) => a.creneau.debut.localeCompare(b.creneau.debut)),
  );
  protected next = computed(() => this.upcoming()[0]);
  protected activeEmergency = computed(() => (this.urgences.data() ?? []).find((u) => u.statut !== 'TERMINEE' && u.statut !== 'ANNULEE'));
  protected greeting = (() => {
    const h = new Date().getHours();
    return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
  })();
  protected today = new Date();

  protected actions = [
    { icon: 'event_available', label: 'Prendre rendez-vous', text: 'Choisissez un médecin et un créneau libre', path: '/portail/rendez-vous/nouveau', tone: 'bg-primary-soft text-on-primary-soft' },
    { icon: 'calendar_month', label: 'Mes rendez-vous', text: 'Consulter, déplacer ou annuler', path: '/portail/rendez-vous', tone: 'bg-success-soft text-success' },
    { icon: 'medication', label: 'Ordonnances', text: 'Traitements en cours et historique', path: '/portail/ordonnances', tone: 'bg-warn-soft text-warn' },
    { icon: 'account_circle', label: 'Mon profil', text: 'Coordonnées et contact d’urgence', path: '/portail/profil', tone: 'bg-surface-3 text-ink-2' },
  ];

  constructor() {
    onPatient(() => {
      this.rdv.reload();
      this.ordonnances.reload();
      this.urgences.reload();
    });
  }

  daysUntil(iso: string): string {
    const d = new Date(iso);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const day = new Date(d);
    day.setHours(0, 0, 0, 0);
    const n = Math.round((day.getTime() - start.getTime()) / 86_400_000);
    return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : `Dans ${n} jours`;
  }
}

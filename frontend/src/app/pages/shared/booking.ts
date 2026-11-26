import { ChangeDetectorRef, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { PortailApi } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http';
import { toIsoDate } from '../../core/labels';
import { Creneau, Medecin, Patient, RendezVous, TypeRendezVous } from '../../core/models';
import { PatientContext, ToastService } from '../../core/ui.service';
import { Avatar, Empty, ErrorState, PageHeader, Skeleton, Spinner, loader } from '../../shared/ui';
import { Reveal, reducedMotion } from '../../shared/motion';

interface Day {
  iso: string;
  date: Date;
  count: number;
}

@Component({
  selector: 'app-booking',
  imports: [DatePipe, FormsModule, RouterLink, Avatar, Empty, ErrorState, PageHeader, Skeleton, Spinner, Reveal],
  templateUrl: './booking.html',
})
export class Booking {
  private api = inject(PortailApi);
  private auth = inject(AuthService);
  private ctx = inject(PatientContext);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  protected staff = this.auth.isStaff();
  protected base = this.staff ? '/console/rendez-vous' : '/portail/rendez-vous';
  private q = this.route.snapshot.queryParamMap;
  protected rescheduleId = Number(this.q.get('deplacer')) || null;

  protected slots = loader<Creneau[]>(() => this.api.creneaux({ disponible: true }));
  protected patients = loader<Patient[]>(() => this.api.patients(), { immediate: this.staff });
  protected original = signal<RendezVous | null>(null);

  protected specialite = signal<string | null>(this.q.get('specialite'));
  protected medecinId = signal<string | null>(this.q.get('medecin'));
  protected day = signal<string | null>(this.q.get('date'));
  protected selected = signal<Creneau | null>(null);
  protected patientId = signal<string | null>(this.q.get('patient'));
  protected patientQuery = signal('');

  protected motif = '';
  protected type: TypeRendezVous = 'CONSULTATION';
  protected notes = '';
  private originalType: TypeRendezVous | null = null;
  protected submitting = signal(false);
  protected done = signal<RendezVous | null>(null);
  protected formError = signal<string | null>(null);

  private successEl = viewChild<ElementRef<HTMLElement>>('success');
  private panelEl = viewChild<ElementRef<HTMLElement>>('panel');

  protected types: { id: TypeRendezVous; label: string; icon: string }[] = [
    { id: 'CONSULTATION', label: 'Consultation', icon: 'stethoscope' },
    { id: 'SUIVI', label: 'Suivi', icon: 'monitor_heart' },
    { id: 'TELECONSULTATION', label: 'Téléconsultation', icon: 'videocam' },
  ];

  /** Future slots only (the API already returns 14 days of free slots). */
  private future = computed(() => {
    const now = Date.now();
    return (this.slots.data() ?? []).filter((c) => new Date(c.debut).getTime() > now);
  });
  protected specialites = computed(() => [...new Set(this.future().map((c) => c.medecin.specialite))].sort());
  protected medecins = computed(() => {
    const map = new Map<string, Medecin>();
    for (const c of this.future()) if (!this.specialite() || c.medecin.specialite === this.specialite()) map.set(c.medecin.id, c.medecin);
    return [...map.values()].sort((a, b) => a.nom.localeCompare(b.nom));
  });
  private filtered = computed(() =>
    this.future().filter(
      (c) => (!this.specialite() || c.medecin.specialite === this.specialite()) && (!this.medecinId() || c.medecin.id === this.medecinId()),
    ),
  );
  protected days = computed<Day[]>(() => {
    const counts = new Map<string, number>();
    for (const c of this.filtered()) {
      const k = c.debut.slice(0, 10);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const out: Day[] = [];
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    for (let i = 0; i < 15; i++) {
      const date = new Date(d.getTime() + i * 86_400_000);
      const iso = toIsoDate(date);
      out.push({ iso, date, count: counts.get(iso) ?? 0 });
    }
    return out;
  });
  /** Slots of the selected day, grouped by doctor then split morning / afternoon. */
  protected groups = computed(() => {
    const day = this.day();
    const list = this.filtered().filter((c) => c.debut.startsWith(day ?? '#'));
    const byDoc = new Map<string, { medecin: Medecin; matin: Creneau[]; aprem: Creneau[] }>();
    for (const c of list.sort((a, b) => a.debut.localeCompare(b.debut))) {
      const g = byDoc.get(c.medecin.id) ?? { medecin: c.medecin, matin: [], aprem: [] };
      (Number(c.debut.slice(11, 13)) < 13 ? g.matin : g.aprem).push(c);
      byDoc.set(c.medecin.id, g);
    }
    return [...byDoc.values()];
  });
  protected firstFree = computed(() => this.filtered().slice().sort((a, b) => a.debut.localeCompare(b.debut))[0] ?? null);
  protected patientMatches = computed(() => {
    const q = this.patientQuery().trim().toLowerCase();
    return (this.patients.data() ?? []).filter((p) => !q || `${p.prenom} ${p.nom} ${p.id}`.toLowerCase().includes(q)).slice(0, 6);
  });
  protected selectedPatient = computed(() => (this.patients.data() ?? []).find((p) => p.id === this.patientId()) ?? null);

  constructor() {
    if (this.rescheduleId) {
      this.api.rendezVousById(this.rescheduleId).subscribe({
        next: (r) => {
          this.original.set(r);
          this.motif = r.motif;
          this.type = r.type === 'URGENCE' ? 'CONSULTATION' : r.type;
          this.originalType = this.type;
          this.notes = r.notes ?? '';
          this.patientId.set(r.patientId);
          this.cdr.markForCheck();
        },
        error: (e) => this.toast.error(errorMessage(e)),
      });
    }
    if (!this.staff) void this.ctx.resolve().then((p) => p && this.patientId.set(p.id));

    // Pick the first day that has free slots whenever the filters change.
    effect(() => {
      const days = this.days();
      untracked(() => {
        const cur = days.find((d) => d.iso === this.day());
        if (!cur || cur.count === 0) this.day.set(days.find((d) => d.count > 0)?.iso ?? null);
        const s = this.selected();
        if (s && !this.filtered().includes(s)) this.selected.set(null);
      });
    });
  }

  pickSpecialite(s: string | null): void {
    this.specialite.set(s);
    if (this.medecinId() && !this.medecins().some((m) => m.id === this.medecinId())) this.medecinId.set(null);
  }

  pick(c: Creneau): void {
    this.selected.set(c);
    this.formError.set(null);
    const p = this.panelEl()?.nativeElement;
    if (p && !reducedMotion()) gsap.fromTo(p, { scale: 0.98, opacity: 0.6 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
    if (p && matchMedia('(max-width: 1279px)').matches) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  jumpToFirst(): void {
    const f = this.firstFree();
    if (!f) return;
    this.day.set(f.debut.slice(0, 10));
    this.pick(f);
  }

  submit(): void {
    const c = this.selected();
    const pid = this.patientId();
    if (!c) return;
    if (!pid) return this.formError.set(this.staff ? 'Choisissez un patient.' : 'Dossier patient introuvable.');
    if (!this.rescheduleId && !this.motif.trim()) return this.formError.set('Indiquez le motif de la consultation.');
    this.submitting.set(true);
    this.formError.set(null);
    const req = this.rescheduleId
      ? this.api.modifierRendezVous(this.rescheduleId, {
          creneauId: c.id,
          motif: this.motif.trim() || undefined,
          // only send the type when the user changed it (keeps URGENCE appointments as such)
          type: this.type !== this.originalType ? this.type : undefined,
          notes: this.notes.trim() || undefined,
        })
      : this.api.prendreRendezVous({ patientId: pid, creneauId: c.id, motif: this.motif.trim(), type: this.type, notes: this.notes.trim() || undefined });
    req.subscribe({
      next: (r) => {
        this.submitting.set(false);
        this.done.set(r);
        queueMicrotask(() => requestAnimationFrame(() => this.celebrate()));
      },
      error: (e) => {
        this.submitting.set(false);
        this.formError.set(errorMessage(e));
        if (String(this.formError()).includes('plus disponible')) this.slots.reload();
      },
    });
  }

  again(): void {
    this.done.set(null);
    this.selected.set(null);
    this.motif = '';
    this.notes = '';
    this.slots.reload();
    void this.router.navigate([], { queryParams: {} });
  }

  private celebrate(): void {
    const el = this.successEl()?.nativeElement;
    if (!el || reducedMotion()) return;
    const tl = gsap.timeline();
    tl.from(el.querySelector('[data-ring]'), { scale: 0, duration: 0.6, ease: 'back.out(1.8)' })
      .fromTo(el.querySelector('[data-check]'), { strokeDashoffset: 48 }, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, '-=0.2')
      .from(el.querySelectorAll('[data-line]'), { y: 14, opacity: 0, stagger: 0.07, duration: 0.5, ease: 'power3.out' }, '-=0.2');
  }
}

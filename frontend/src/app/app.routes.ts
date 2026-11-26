import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './core/auth.service';
import { authGuard, guestGuard, roleGuard } from './core/http';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: 'connexion',
    canActivate: [guestGuard],
    title: 'Connexion · SmartHealth',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: () => inject(Router).parseUrl(inject(AuthService).homePath()) },
      {
        path: 'portail',
        canActivate: [roleGuard('PATIENT')],
        children: [
          { path: '', title: 'Accueil · SmartHealth', loadComponent: () => import('./pages/portal/home').then((m) => m.PortalHome) },
          { path: 'rendez-vous', title: 'Mes rendez-vous · SmartHealth', loadComponent: () => import('./pages/portal/appointments').then((m) => m.PortalAppointments) },
          { path: 'rendez-vous/nouveau', title: 'Prendre rendez-vous · SmartHealth', loadComponent: () => import('./pages/shared/booking').then((m) => m.Booking) },
          { path: 'ordonnances', title: 'Ordonnances · SmartHealth', loadComponent: () => import('./pages/portal/prescriptions').then((m) => m.PortalPrescriptions) },
          { path: 'urgences', title: 'Urgences · SmartHealth', loadComponent: () => import('./pages/portal/emergencies').then((m) => m.PortalEmergencies) },
          { path: 'profil', title: 'Mon profil · SmartHealth', loadComponent: () => import('./pages/portal/profile').then((m) => m.PortalProfile) },
        ],
      },
      {
        path: 'console',
        canActivate: [roleGuard('MEDECIN', 'ADMIN')],
        children: [
          { path: '', title: 'Tableau de bord · SmartHealth', loadComponent: () => import('./pages/staff/dashboard').then((m) => m.Dashboard) },
          { path: 'surveillance', title: 'Surveillance live · SmartHealth', loadComponent: () => import('./pages/staff/monitoring').then((m) => m.Monitoring) },
          { path: 'interventions', title: 'Interventions · SmartHealth', loadComponent: () => import('./pages/staff/interventions').then((m) => m.Interventions) },
          { path: 'patients', title: 'Patients · SmartHealth', loadComponent: () => import('./pages/staff/patients').then((m) => m.Patients) },
          { path: 'patients/:id', title: 'Dossier patient · SmartHealth', loadComponent: () => import('./pages/staff/patient-detail').then((m) => m.PatientDetail) },
          { path: 'rendez-vous', title: 'Rendez-vous · SmartHealth', loadComponent: () => import('./pages/staff/appointments').then((m) => m.StaffAppointments) },
          { path: 'rendez-vous/nouveau', title: 'Nouveau rendez-vous · SmartHealth', loadComponent: () => import('./pages/shared/booking').then((m) => m.Booking) },
          { path: 'medecins', title: 'Médecins & créneaux · SmartHealth', loadComponent: () => import('./pages/staff/doctors').then((m) => m.Doctors) },
          { path: 'cnam', title: 'Assurance CNAM · SmartHealth', loadComponent: () => import('./pages/staff/cnam').then((m) => m.Cnam) },
          {
            path: 'systeme',
            canActivate: [roleGuard('ADMIN')],
            title: 'État du système · SmartHealth',
            loadComponent: () => import('./pages/staff/system').then((m) => m.SystemStatus),
          },
        ],
      },
      { path: '**', title: 'Page introuvable · SmartHealth', loadComponent: () => import('./pages/not-found').then((m) => m.NotFound) },
    ],
  },
];

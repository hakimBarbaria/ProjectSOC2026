import 'package:flutter/material.dart';

import '../services/auth_service.dart';
import '../widgets.dart';
import 'patient/profil_screen.dart';
import 'patient/rendez_vous_screen.dart';
import 'staff/alertes_screen.dart';
import 'staff/interventions_screen.dart';
import 'staff/patients_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _Tab {
  const _Tab(this.label, this.icon, this.page);
  final String label;
  final IconData icon;
  final Widget page;
}

class _HomeScreenState extends State<HomeScreen> {
  final AuthService _auth = AuthService.instance;
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final List<_Tab> tabs;
    if (_auth.isStaff) {
      tabs = [
        const _Tab('Alertes', Icons.notifications_active, AlertesScreen()),
        const _Tab('Patients', Icons.groups, PatientsScreen()),
        const _Tab(
          'Interventions',
          Icons.local_hospital,
          InterventionsScreen(),
        ),
      ];
    } else if (_auth.isPatient) {
      tabs = [
        const _Tab('Mon dossier', Icons.person, ProfilScreen()),
        const _Tab('Rendez-vous', Icons.event, RendezVousScreen()),
      ];
    } else {
      tabs = [];
    }

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_auth.fullName, style: const TextStyle(fontSize: 16)),
            Text(
              _auth.roles
                  .where(
                    (r) => r == 'MEDECIN' || r == 'ADMIN' || r == 'PATIENT',
                  )
                  .join(', '),
              style: const TextStyle(fontSize: 12),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Déconnexion',
            icon: const Icon(Icons.logout),
            onPressed: _auth.logout,
          ),
        ],
      ),
      body: tabs.isEmpty
          ? const ErrorView(
              message: 'Aucun rôle (PATIENT, MEDECIN, ADMIN) pour ce compte.',
            )
          : IndexedStack(
              index: _index,
              children: [for (final t in tabs) t.page],
            ),
      bottomNavigationBar: tabs.isEmpty
          ? null
          : NavigationBar(
              selectedIndex: _index,
              onDestinationSelected: (i) => setState(() => _index = i),
              destinations: [
                for (final t in tabs)
                  NavigationDestination(icon: Icon(t.icon), label: t.label),
              ],
            ),
    );
  }
}

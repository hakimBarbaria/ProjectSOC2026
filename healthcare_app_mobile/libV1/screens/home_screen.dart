import 'package:flutter/material.dart';

import '../services/auth_service.dart';
import '../theme.dart';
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
  const _Tab(this.label, this.icon, this.selectedIcon, this.page);
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final Widget page;
}

String _roleLabel(List<String> roles) {
  if (roles.contains('ADMIN')) return 'Administrateur';
  if (roles.contains('MEDECIN')) return 'Médecin';
  if (roles.contains('PATIENT')) return 'Patient';
  return 'Aucun rôle';
}

class _HomeScreenState extends State<HomeScreen> {
  final AuthService _auth = AuthService.instance;
  int _index = 0;

  Future<void> _confirmLogout() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Se déconnecter ?'),
        content: const Text(
          'Vous devrez vous reconnecter pour accéder à vos données.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Déconnexion'),
          ),
        ],
      ),
    );
    if (ok == true) _auth.logout();
  }

  @override
  Widget build(BuildContext context) {
    final List<_Tab> tabs;
    if (_auth.isStaff) {
      tabs = const [
        _Tab(
          'Alertes',
          Icons.notifications_none_rounded,
          Icons.notifications_active_rounded,
          AlertesScreen(),
        ),
        _Tab(
          'Patients',
          Icons.groups_outlined,
          Icons.groups_rounded,
          PatientsScreen(),
        ),
        _Tab(
          'Interventions',
          Icons.local_hospital_outlined,
          Icons.local_hospital_rounded,
          InterventionsScreen(),
        ),
      ];
    } else if (_auth.isPatient) {
      tabs = const [
        _Tab(
          'Mon dossier',
          Icons.person_outline_rounded,
          Icons.person_rounded,
          ProfilScreen(),
        ),
        _Tab(
          'Rendez-vous',
          Icons.calendar_month_outlined,
          Icons.calendar_month_rounded,
          RendezVousScreen(),
        ),
      ];
    } else {
      tabs = const [];
    }

    return Scaffold(
      appBar: styledAppBar(
        titleSpacing: 16,
        title: Row(
          children: [
            Avatar(initialsOf(_auth.fullName), size: 38),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _auth.fullName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.title,
                  ),
                  Text(_roleLabel(_auth.roles), style: AppText.caption),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Déconnexion',
            icon: const Icon(Icons.logout_rounded),
            onPressed: _confirmLogout,
          ),
          const SizedBox(width: 4),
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
              backgroundColor: Colors.white,
              surfaceTintColor: Colors.transparent,
              indicatorColor: AppColors.primarySoft,
              selectedIndex: _index,
              onDestinationSelected: (i) => setState(() => _index = i),
              destinations: [
                for (final t in tabs)
                  NavigationDestination(
                    icon: Icon(t.icon),
                    selectedIcon: Icon(
                      t.selectedIcon,
                      color: AppColors.primary,
                    ),
                    label: t.label,
                  ),
              ],
            ),
    );
  }
}

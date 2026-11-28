import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../theme.dart';
import '../../widgets.dart';

Color _statutColor(String? s) {
  switch (s) {
    case 'CONFIRME':
      return AppColors.success;
    case 'PLANIFIE':
      return AppColors.info;
    case 'ANNULE':
      return AppColors.danger;
    default:
      return AppColors.textMuted;
  }
}

String _statutLabel(String? s) {
  switch (s) {
    case 'CONFIRME':
      return 'Confirmé';
    case 'PLANIFIE':
      return 'Planifié';
    case 'ANNULE':
      return 'Annulé';
    case 'TERMINE':
      return 'Terminé';
    default:
      return humanize(s);
  }
}

/// My appointments (REST) + booking and cancellation.
class RendezVousScreen extends StatefulWidget {
  const RendezVousScreen({super.key});

  @override
  State<RendezVousScreen> createState() => _RendezVousScreenState();
}

class _RendezVousScreenState extends State<RendezVousScreen> {
  final ApiClient _api = ApiClient.instance;

  /// {'patientId': ..., 'rdv': [...] sorted by date} or null if no patient is linked
  Future<Json?> _load() async {
    final p = await _api.monProfil();
    if (p == null) return null;
    final id = p['id'] as String;
    final rdv = await _api.rendezVous(id);
    rdv.sort(
      (a, b) => '${(a['creneau'] as Map?)?['debut']}'.compareTo(
        '${(b['creneau'] as Map?)?['debut']}',
      ),
    );
    return {'patientId': id, 'rdv': rdv};
  }

  bool _actif(Json r) => r['statut'] == 'PLANIFIE' || r['statut'] == 'CONFIRME';

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _annuler(Json rdv, Future<void> Function() refresh) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Annuler le rendez-vous ?'),
        content: const Text('Le créneau sera libéré pour d’autres patients.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Non'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Oui, annuler'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await _api.annulerRendezVous(rdv['id'] as int);
      await refresh();
      _toast('Rendez-vous annulé');
    } catch (e) {
      _toast(errorText(e));
    }
  }

  Future<void> _reserver(
    String patientId,
    Future<void> Function() refresh,
  ) async {
    final done = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => BookingScreen(patientId: patientId)),
    );
    if (done == true) {
      await refresh(); // reload the list right away so the new appointment shows up
      _toast('Rendez-vous confirmé');
    }
  }

  Widget _card(Json r, Future<void> Function() refresh) {
    final c = (r['creneau'] as Map?) ?? {};
    final m = (c['medecin'] as Map?) ?? {};
    final statut = r['statut'] as String?;
    final actif = _actif(r);
    final color = _statutColor(statut);
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              DateBlock(
                c['debut'],
                color: actif ? AppColors.primary : AppColors.textMuted,
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Dr ${m['prenom'] ?? ''} ${m['nom'] ?? ''}',
                            style: AppText.title,
                          ),
                        ),
                        Pill(_statutLabel(statut), color: color),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text('${m['specialite'] ?? ''}', style: AppText.muted),
                    const SizedBox(height: 6),
                    Text('${r['motif'] ?? ''}', style: AppText.body),
                  ],
                ),
              ),
            ],
          ),
          if (actif) ...[
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: () => _annuler(r, refresh),
                style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                icon: const Icon(Icons.event_busy_rounded, size: 18),
                label: const Text('Annuler'),
              ),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return LiveData<Json?>(
      load: _load,
      interval: const Duration(seconds: 15),
      builder: (context, data, refresh) {
        if (data == null) {
          return const EmptyState(
            icon: Icons.person_search_outlined,
            title: 'Aucun dossier patient lié',
            subtitle: 'Votre compte n’est associé à aucun dossier patient.',
          );
        }
        final patientId = data['patientId'] as String;
        final rdv = (data['rdv'] as List).cast<Json>();
        final actifs = rdv.where(_actif).toList(); // soonest first
        final autres = rdv
            .where((r) => !_actif(r))
            .toList()
            .reversed
            .toList(); // latest first

        return Scaffold(
          backgroundColor: Colors.transparent,
          floatingActionButton: FloatingActionButton.extended(
            onPressed: () => _reserver(patientId, refresh),
            icon: const Icon(Icons.add_rounded),
            label: const Text('Prendre rendez-vous'),
          ),
          body: rdv.isEmpty
              ? const EmptyState(
                  icon: Icons.event_available_outlined,
                  title: 'Aucun rendez-vous',
                  subtitle: 'Prenez votre premier rendez-vous avec le bouton ci-dessous.',
                )
              : RefreshIndicator(
                  onRefresh: refresh,
                  child: ListView(
                    padding: const EdgeInsets.only(bottom: 96),
                    children: [
                      if (actifs.isNotEmpty) const SectionTitle('À venir'),
                      for (final r in actifs) _card(r, refresh),
                      if (autres.isNotEmpty) const SectionTitle('Historique'),
                      for (final r in autres) _card(r, refresh),
                    ],
                  ),
                ),
        );
      },
    );
  }
}

class BookingScreen extends StatefulWidget {
  const BookingScreen({super.key, required this.patientId});
  final String patientId;

  @override
  State<BookingScreen> createState() => _BookingScreenState();
}

class _BookingScreenState extends State<BookingScreen> {
  final ApiClient _api = ApiClient.instance;
  late Future<List<String>> _specs;
  String? _spec;
  Future<List<Json>>? _slots;

  @override
  void initState() {
    super.initState();
    _specs = _api.specialites();
  }

  Future<void> _book(Json slot) async {
    final ctrl = TextEditingController(text: 'Consultation');
    final medecin = (slot['medecin'] as Map?) ?? {};
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Confirmer le rendez-vous'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${fmtDateTime(slot['debut'])}\nDr ${medecin['prenom'] ?? ''} ${medecin['nom'] ?? ''}',
              style: AppText.body.copyWith(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: ctrl,
              decoration: fieldDecoration(label: 'Motif'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Confirmer'),
          ),
        ],
      ),
    );
    final motif = ctrl.text.trim().isEmpty ? 'Consultation' : ctrl.text.trim();
    ctrl.dispose();
    if (ok != true) return;
    try {
      await _api.prendreRendezVous(
        patientId: widget.patientId,
        creneauId: slot['id'] as int,
        motif: motif,
      );
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: simpleAppBar('Prendre rendez-vous'),
      body: FutureView<List<String>>(
        future: _specs,
        onRetry: () => setState(() => _specs = _api.specialites()),
        builder: (context, specs) => Column(
          children: [
            Container(
              color: Colors.white,
              padding: const EdgeInsets.all(16),
              child: DropdownButtonFormField<String>(
                decoration: fieldDecoration(
                  label: 'Spécialité',
                  icon: Icons.local_hospital_outlined,
                ),
                items: [
                  for (final s in specs)
                    DropdownMenuItem(value: s, child: Text(s)),
                ],
                onChanged: (v) {
                  if (v == null) return;
                  setState(() {
                    _spec = v;
                    _slots = _api.creneaux(v);
                  });
                },
              ),
            ),
            const Divider(height: 1, color: AppColors.border),
            Expanded(
              child: _slots == null
                  ? const EmptyState(
                      icon: Icons.touch_app_outlined,
                      title: 'Choisissez une spécialité',
                      subtitle: 'Les prochains créneaux disponibles s’afficheront ici.',
                    )
                  : FutureView<List<Json>>(
                      future: _slots!,
                      onRetry: () =>
                          setState(() => _slots = _api.creneaux(_spec!)),
                      builder: (context, slots) {
                        if (slots.isEmpty) {
                          return const EmptyState(
                            icon: Icons.event_busy_outlined,
                            title: 'Aucun créneau disponible',
                          );
                        }
                        return ListView.builder(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          itemCount: slots.length,
                          itemBuilder: (context, i) {
                            final s = slots[i];
                            final m = (s['medecin'] as Map?) ?? {};
                            return AppCard(
                              onTap: () => _book(s),
                              child: Row(
                                children: [
                                  DateBlock(s['debut']),
                                  const SizedBox(width: 14),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Dr ${m['prenom'] ?? ''} ${m['nom'] ?? ''}',
                                          style: AppText.title,
                                        ),
                                        Text(
                                          '${m['specialite'] ?? ''}',
                                          style: AppText.muted,
                                        ),
                                      ],
                                    ),
                                  ),
                                  const Icon(
                                    Icons.chevron_right_rounded,
                                    color: AppColors.textMuted,
                                  ),
                                ],
                              ),
                            );
                          },
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

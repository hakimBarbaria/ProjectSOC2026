import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../widgets.dart';

/// My appointments (REST) + booking and cancellation.
class RendezVousScreen extends StatefulWidget {
  const RendezVousScreen({super.key});

  @override
  State<RendezVousScreen> createState() => _RendezVousScreenState();
}

class _RendezVousScreenState extends State<RendezVousScreen> {
  final ApiClient _api = ApiClient.instance;
  late Future<Json?> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  /// {'patientId': ..., 'rdv': [...]} or null if no patient is linked to this account
  Future<Json?> _load() async {
    final p = await _api.monProfil();
    if (p == null) return null;
    final id = p['id'] as String;
    final rdv = await _api.rendezVous(id);
    rdv.sort(
      (a, b) => '${(b['creneau'] as Map?)?['debut']}'.compareTo(
        '${(a['creneau'] as Map?)?['debut']}',
      ),
    );
    return {'patientId': id, 'rdv': rdv};
  }

  void _reload() => setState(() => _future = _load());

  Future<void> _annuler(Json rdv) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Annuler le rendez-vous ?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Non'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Oui, annuler'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await _api.annulerRendezVous(rdv['id'] as int);
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _reserver(String patientId) async {
    final done = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => BookingScreen(patientId: patientId)),
    );
    if (done == true) _reload();
  }

  @override
  Widget build(BuildContext context) {
    return FutureView<Json?>(
      future: _future,
      onRetry: _reload,
      builder: (context, data) {
        if (data == null) {
          return const ErrorView(
            message: 'Aucun dossier patient lié à votre adresse e-mail.',
          );
        }
        final patientId = data['patientId'] as String;
        final rdv = (data['rdv'] as List).cast<Json>();
        return Scaffold(
          floatingActionButton: FloatingActionButton.extended(
            onPressed: () => _reserver(patientId),
            icon: const Icon(Icons.add),
            label: const Text('Prendre rendez-vous'),
          ),
          body: rdv.isEmpty
              ? const Center(child: Text('Aucun rendez-vous'))
              : RefreshIndicator(
                  onRefresh: () async => _reload(),
                  child: ListView.separated(
                    padding: const EdgeInsets.only(bottom: 88),
                    itemCount: rdv.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, i) {
                      final r = rdv[i];
                      final c = (r['creneau'] as Map?) ?? {};
                      final m = (c['medecin'] as Map?) ?? {};
                      final statut = r['statut'] as String?;
                      final actif =
                          statut == 'PLANIFIE' || statut == 'CONFIRME';
                      return ListTile(
                        isThreeLine: true,
                        leading: Icon(
                          Icons.event,
                          color: actif ? Colors.teal : Colors.grey,
                        ),
                        title: Text(
                          'Dr ${m['prenom'] ?? ''} ${m['nom'] ?? ''} · ${m['specialite'] ?? ''}',
                        ),
                        subtitle: Text(
                          '${fmtDateTime(c['debut'])}\n${r['motif']} · $statut',
                        ),
                        trailing: actif
                            ? TextButton(
                                onPressed: () => _annuler(r),
                                child: const Text('Annuler'),
                              )
                            : null,
                      );
                    },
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
            ),
            const SizedBox(height: 12),
            TextField(
              controller: ctrl,
              decoration: const InputDecoration(labelText: 'Motif'),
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
      appBar: AppBar(title: const Text('Prendre rendez-vous')),
      body: FutureView<List<String>>(
        future: _specs,
        onRetry: () => setState(() => _specs = _api.specialites()),
        builder: (context, specs) => Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: DropdownButtonFormField<String>(
                decoration: const InputDecoration(
                  labelText: 'Spécialité',
                  border: OutlineInputBorder(),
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
            Expanded(
              child: _slots == null
                  ? const Center(child: Text('Choisissez une spécialité'))
                  : FutureView<List<Json>>(
                      future: _slots!,
                      onRetry: () =>
                          setState(() => _slots = _api.creneaux(_spec!)),
                      builder: (context, slots) {
                        if (slots.isEmpty) {
                          return const Center(
                            child: Text('Aucun créneau disponible'),
                          );
                        }
                        return ListView.separated(
                          itemCount: slots.length,
                          separatorBuilder: (_, __) => const Divider(height: 1),
                          itemBuilder: (context, i) {
                            final s = slots[i];
                            final m = (s['medecin'] as Map?) ?? {};
                            return ListTile(
                              leading: const Icon(Icons.schedule),
                              title: Text(fmtDateTime(s['debut'])),
                              subtitle: Text(
                                'Dr ${m['prenom'] ?? ''} ${m['nom'] ?? ''}',
                              ),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: () => _book(s),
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

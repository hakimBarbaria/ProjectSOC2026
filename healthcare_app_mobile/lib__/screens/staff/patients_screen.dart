import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../widgets.dart';

/// Medical dashboard (GraphQL): filter patients by risk level, open a consolidated sheet.
class PatientsScreen extends StatefulWidget {
  const PatientsScreen({super.key});

  @override
  State<PatientsScreen> createState() => _PatientsScreenState();
}

class _PatientsScreenState extends State<PatientsScreen> {
  final ApiClient _api = ApiClient.instance;
  String? _risque;
  late Future<List<Json>> _future;

  @override
  void initState() {
    super.initState();
    _future = _api.dashboardPatients();
  }

  void _reload() =>
      setState(() => _future = _api.dashboardPatients(niveauRisque: _risque));

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Row(
            children: [
              const Text('Niveau de risque : '),
              const SizedBox(width: 8),
              DropdownButton<String?>(
                value: _risque,
                items: const [
                  DropdownMenuItem<String?>(value: null, child: Text('Tous')),
                  DropdownMenuItem<String?>(value: 'LOW', child: Text('LOW')),
                  DropdownMenuItem<String?>(
                    value: 'MEDIUM',
                    child: Text('MEDIUM'),
                  ),
                  DropdownMenuItem<String?>(value: 'HIGH', child: Text('HIGH')),
                  DropdownMenuItem<String?>(
                    value: 'CRITICAL',
                    child: Text('CRITICAL'),
                  ),
                ],
                onChanged: (v) {
                  _risque = v;
                  _reload();
                },
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureView<List<Json>>(
            future: _future,
            onRetry: _reload,
            builder: (context, patients) {
              if (patients.isEmpty)
                return const Center(child: Text('Aucun patient'));
              return RefreshIndicator(
                onRefresh: () async => _reload(),
                child: ListView.separated(
                  itemCount: patients.length,
                  separatorBuilder: (_, __) => const Divider(height: 1),
                  itemBuilder: (context, i) {
                    final p = patients[i];
                    final risk = p['niveauRisque'] as String?;
                    return ListTile(
                      leading: CircleAvatar(
                        backgroundColor: prioriteColor(risk),
                        foregroundColor: Colors.white,
                        child: Text('${p['prenom']}'.substring(0, 1)),
                      ),
                      title: Text(
                        '${p['prenom']} ${p['nom']} (${p['age']} ans)',
                      ),
                      subtitle: Text('${p['service']} · ${p['pathologie']}'),
                      trailing: Chip(
                        label: Text(
                          risk ?? '-',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                          ),
                        ),
                        backgroundColor: prioriteColor(risk),
                        visualDensity: VisualDensity.compact,
                      ),
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              PatientDetailScreen(patientId: p['id'] as String),
                        ),
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

/// One GraphQL query returns profile, vitals, alerts, treatment and care history.
class PatientDetailScreen extends StatefulWidget {
  const PatientDetailScreen({super.key, required this.patientId});
  final String patientId;

  @override
  State<PatientDetailScreen> createState() => _PatientDetailScreenState();
}

class _PatientDetailScreenState extends State<PatientDetailScreen> {
  late Future<Json?> _future;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.fiche(widget.patientId);
  }

  void _reload() =>
      setState(() => _future = ApiClient.instance.fiche(widget.patientId));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Dossier ${widget.patientId}')),
      body: FutureView<Json?>(
        future: _future,
        onRetry: _reload,
        builder: (context, f) {
          if (f == null)
            return const Center(child: Text('Patient introuvable'));
          final vitals = (f['vitals'] as List? ?? []);
          final alertes = (f['alertes'] as List? ?? []);
          final soins = (f['historiqueSoins'] as List? ?? []);
          final traitement = f['traitementEnCours'] as Map?;
          return ListView(
            padding: const EdgeInsets.only(bottom: 16),
            children: [
              Section(
                title: '${f['prenom']} ${f['nom']}',
                children: [
                  kv('Âge', '${f['age']} ans'),
                  kv('Service', f['service']),
                  kv('Pathologie', f['pathologie']),
                  kv('Risque', f['niveauRisque']),
                ],
              ),
              Section(
                title: 'Dernières constantes',
                children: [
                  if (vitals.isEmpty) const Text('Aucune mesure'),
                  for (final v in vitals)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Text(
                        '${fmtDateTime(v['date'])}\n'
                        'FC ${v['frequenceCardiaque']} bpm · SpO₂ ${v['spo2']} % · '
                        '${v['temperature']} °C · TA ${v['tensionSys']}/${v['tensionDia']}',
                      ),
                    ),
                ],
              ),
              Section(
                title: 'Alertes récentes',
                children: [
                  if (alertes.isEmpty) const Text('Aucune alerte'),
                  for (final a in alertes)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.warning_amber_rounded,
                        color: prioriteColor(a['gravite'] as String?),
                      ),
                      title: Text('${a['type']}'),
                      subtitle: Text(
                        '${a['message']}\n${fmtDateTime(a['date'])}',
                      ),
                    ),
                ],
              ),
              Section(
                title: 'Traitement en cours',
                children: [
                  if (traitement == null)
                    const Text('Aucun traitement')
                  else ...[
                    kv('Médicament', traitement['medicament']),
                    kv('Posologie', traitement['posologie']),
                    kv('Depuis', traitement['debut']),
                  ],
                ],
              ),
              Section(
                title: 'Historique des soins',
                children: [
                  if (soins.isEmpty) const Text('Aucun soin'),
                  for (final s in soins)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.medical_services_outlined),
                      title: Text('${s['type']} · ${s['date']}'),
                      subtitle: Text(
                        '${s['medecin']}${s['notes'] != null ? ' – ${s['notes']}' : ''}',
                      ),
                    ),
                ],
              ),
            ],
          );
        },
      ),
    );
  }
}

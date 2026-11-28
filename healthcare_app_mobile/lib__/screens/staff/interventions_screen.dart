import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../widgets.dart';

/// Workflow runs of the orchestrator (alert -> SOAP -> REST -> GraphQL).
class InterventionsScreen extends StatefulWidget {
  const InterventionsScreen({super.key});

  @override
  State<InterventionsScreen> createState() => _InterventionsScreenState();
}

IconData _statutIcon(String? s) {
  switch (s) {
    case 'TERMINEE':
    case 'OK':
      return Icons.check_circle;
    case 'PARTIELLE':
      return Icons.warning_amber_rounded;
    case 'ECHEC':
      return Icons.error;
    default:
      return Icons.hourglass_top;
  }
}

Color _statutColor(String? s) {
  switch (s) {
    case 'TERMINEE':
    case 'OK':
      return Colors.green.shade700;
    case 'PARTIELLE':
      return Colors.orange.shade800;
    case 'ECHEC':
      return Colors.red.shade700;
    default:
      return Colors.blueGrey;
  }
}

class _InterventionsScreenState extends State<InterventionsScreen> {
  late Future<List<Json>> _future;

  @override
  void initState() {
    super.initState();
    _future = ApiClient.instance.interventions();
  }

  void _reload() =>
      setState(() => _future = ApiClient.instance.interventions());

  @override
  Widget build(BuildContext context) {
    return FutureView<List<Json>>(
      future: _future,
      onRetry: _reload,
      builder: (context, list) {
        if (list.isEmpty) {
          return RefreshIndicator(
            onRefresh: () async => _reload(),
            child: ListView(
              children: const [
                SizedBox(height: 120),
                Center(
                  child: Text(
                    'Aucune intervention. Lancez un scénario de capteur.',
                  ),
                ),
              ],
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: () async => _reload(),
          child: ListView.separated(
            itemCount: list.length,
            separatorBuilder: (_, __) => const Divider(height: 1),
            itemBuilder: (context, i) {
              final iv = list[i];
              final alerte = (iv['alerte'] as Map?) ?? {};
              final decision = (iv['decision'] as Map?) ?? {};
              final statut = iv['statut'] as String?;
              return ListTile(
                isThreeLine: true,
                leading: Icon(
                  _statutIcon(statut),
                  color: _statutColor(statut),
                  size: 32,
                ),
                title: Text('${iv['id']} · patient ${iv['patientId']}'),
                subtitle: Text(
                  '${alerte['type']} (${alerte['priorite']}) → ${decision['action'] ?? '—'}\n'
                  '${fmtDateTime(iv['debut'])}',
                ),
                trailing: Text(
                  statut ?? '',
                  style: TextStyle(color: _statutColor(statut), fontSize: 12),
                ),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => InterventionDetailScreen(intervention: iv),
                  ),
                ),
              );
            },
          ),
        );
      },
    );
  }
}

class InterventionDetailScreen extends StatelessWidget {
  const InterventionDetailScreen({super.key, required this.intervention});
  final Json intervention;

  String _cnam(Map decision) {
    final v = decision['droitsCNAM'];
    if (v == true)
      return 'Droits valides (remboursement ${decision['tauxRemboursement']} %)';
    if (v == false)
      return 'Droits non valides (urgence prise en charge quand même)';
    return 'Non vérifiés (service SOAP indisponible)';
  }

  @override
  Widget build(BuildContext context) {
    final iv = intervention;
    final alerte = (iv['alerte'] as Map?) ?? {};
    final decision = (iv['decision'] as Map?) ?? {};
    final reference = decision['reference'] as Map?;
    final liees = (iv['alertesLiees'] as List? ?? []);
    final etapes = (iv['etapes'] as List? ?? []);

    return Scaffold(
      appBar: AppBar(title: Text('${iv['id']}')),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 16),
        children: [
          Section(
            title: 'Alerte déclenchante',
            children: [
              kv('Patient', iv['patientId']),
              kv('Type', '${alerte['type']} (${alerte['priorite']})'),
              kv('Message', alerte['message']),
              kv('Source', iv['source']),
              kv('Début', fmtDateTime(iv['debut'])),
              kv('Statut', iv['statut']),
            ],
          ),
          Section(
            title: 'Décision',
            children: [
              kv('Action', decision['action']),
              kv('CNAM', _cnam(decision)),
              if (reference != null) ...[
                for (final e in reference.entries) kv('${e.key}', e.value),
              ],
            ],
          ),
          if (liees.isNotEmpty)
            Section(
              title: 'Alertes rattachées',
              children: [
                for (final a in liees)
                  Text('• ${a['type']} (${a['priorite']})'),
              ],
            ),
          Section(
            title: 'Étapes du workflow',
            children: [
              for (final e in etapes)
                ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    _statutIcon(e['statut'] as String?),
                    color: _statutColor(e['statut'] as String?),
                  ),
                  title: Text('${e['nom']}'),
                  subtitle: Text(
                    '${e['protocole']}'
                    '${e['dureeMs'] != null ? ' · ${e['dureeMs']} ms' : ''}'
                    '${e['erreur'] != null ? '\n${e['erreur']}' : ''}',
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

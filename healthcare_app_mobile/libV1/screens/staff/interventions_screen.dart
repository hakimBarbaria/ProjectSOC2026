import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../theme.dart';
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
      return Icons.check_rounded;
    case 'PARTIELLE':
      return Icons.priority_high_rounded;
    case 'ECHEC':
      return Icons.close_rounded;
    default:
      return Icons.hourglass_top_rounded;
  }
}

Color _statutColor(String? s) {
  switch (s) {
    case 'TERMINEE':
    case 'OK':
      return AppColors.success;
    case 'PARTIELLE':
      return AppColors.warning;
    case 'ECHEC':
      return AppColors.danger;
    default:
      return AppColors.info;
  }
}

String _statutLabel(String? s) {
  switch (s) {
    case 'TERMINEE':
      return 'Terminée';
    case 'PARTIELLE':
      return 'Partielle';
    case 'ECHEC':
      return 'Échec';
    case 'EN_COURS':
      return 'En cours';
    default:
      return humanize(s);
  }
}

String _actionLabel(Object? a) {
  switch (a) {
    case 'AMBULANCE':
      return 'Ambulance dépêchée';
    case 'RENDEZ_VOUS_URGENCE':
      return 'Rendez-vous d’urgence';
    default:
      return a == null ? 'Aucune action' : humanize(a);
  }
}

IconData _actionIcon(Object? a) =>
    a == 'AMBULANCE' ? Icons.emergency_rounded : Icons.event_available_rounded;

Color _protocoleColor(String? p) {
  final s = p ?? '';
  if (s.startsWith('gRPC')) return const Color(0xFF7C3AED);
  if (s.startsWith('REST')) return AppColors.info;
  if (s.startsWith('SOAP')) return const Color(0xFFB45309);
  if (s.startsWith('GraphQL')) return const Color(0xFFE10098);
  return AppColors.textMuted;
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
                SizedBox(height: 80),
                EmptyState(
                  icon: Icons.local_hospital_outlined,
                  title: 'Aucune intervention',
                  subtitle: 'Elles sont créées automatiquement quand une alerte grave est détectée.',
                ),
              ],
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: () async => _reload(),
          child: ListView.builder(
            padding: const EdgeInsets.symmetric(vertical: 8),
            itemCount: list.length,
            itemBuilder: (context, i) {
              final iv = list[i];
              final alerte = (iv['alerte'] as Map?) ?? {};
              final decision = (iv['decision'] as Map?) ?? {};
              final statut = iv['statut'] as String?;
              final color = _statutColor(statut);
              return AppCard(
                accent: color,
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => InterventionDetailScreen(intervention: iv),
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${iv['id']} · patient ${iv['patientId']}',
                            style: AppText.title,
                          ),
                        ),
                        Pill(
                          _statutLabel(statut),
                          color: color,
                          icon: _statutIcon(statut),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Icon(
                          _actionIcon(decision['action']),
                          size: 18,
                          color: AppColors.primary,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            _actionLabel(decision['action']),
                            style: AppText.body.copyWith(
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${humanize(alerte['type'])} (${niveauLabel(alerte['priorite'] as String?)})',
                      style: AppText.muted,
                    ),
                    const SizedBox(height: 8),
                    Text(fmtDateTime(iv['debut']), style: AppText.caption),
                  ],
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

  String? _etapeSubtitle(Map e) {
    final parts = <String>[
      if (e['dureeMs'] != null) '${e['dureeMs']} ms',
      if (e['erreur'] != null) '${e['erreur']}',
    ];
    return parts.isEmpty ? null : parts.join(' · ');
  }

  String _refLabel(String key) {
    switch (key) {
      case 'ambulanceId':
        return 'Ambulance n°';
      case 'vehicule':
        return 'Véhicule';
      case 'delaiEstimeMinutes':
        return 'Délai estimé';
      case 'rendezVousId':
        return 'Rendez-vous n°';
      case 'debut':
        return 'Début';
      case 'medecin':
        return 'Médecin';
      default:
        return humanize(key);
    }
  }

  String _refValue(String key, Object? v) {
    if (key == 'delaiEstimeMinutes') return '$v min';
    if (key == 'debut') return fmtDateTime(v);
    if (key == 'medecin') return 'Dr $v';
    return '$v';
  }

  @override
  Widget build(BuildContext context) {
    final iv = intervention;
    final alerte = (iv['alerte'] as Map?) ?? {};
    final decision = (iv['decision'] as Map?) ?? {};
    final reference = decision['reference'] as Map?;
    final liees = (iv['alertesLiees'] as List? ?? []);
    final etapes = (iv['etapes'] as List? ?? []);
    final statut = iv['statut'] as String?;

    final cnamValue = decision['droitsCNAM'];
    final String cnamText;
    final Color cnamColor;
    final IconData cnamIcon;
    if (cnamValue == true) {
      cnamText =
          'Droits valides · remboursement ${decision['tauxRemboursement']} %';
      cnamColor = AppColors.success;
      cnamIcon = Icons.verified_rounded;
    } else if (cnamValue == false) {
      cnamText = 'Droits non valides · urgence prise en charge quand même';
      cnamColor = AppColors.warning;
      cnamIcon = Icons.report_gmailerrorred_rounded;
    } else {
      cnamText = 'Droits non vérifiés (service SOAP indisponible)';
      cnamColor = AppColors.textMuted;
      cnamIcon = Icons.help_outline_rounded;
    }

    return Scaffold(
      appBar: simpleAppBar('${iv['id']}'),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          AppCard(
            accent: _statutColor(statut),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(humanize(alerte['type']), style: AppText.h2),
                    ),
                    Pill(
                      _statutLabel(statut),
                      color: _statutColor(statut),
                      icon: _statutIcon(statut),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text('${alerte['message']}', style: AppText.body),
                const SizedBox(height: 12),
                InfoRow('Patient', iv['patientId']),
                InfoRow('Priorité', niveauLabel(alerte['priorite'] as String?)),
                InfoRow('Source', iv['source']),
                InfoRow('Début', fmtDateTime(iv['debut'])),
              ],
            ),
          ),
          SectionCard(
            title: 'Décision automatique',
            icon: _actionIcon(decision['action']),
            children: [
              Text(
                _actionLabel(decision['action']),
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: AppColors.text,
                ),
              ),
              const SizedBox(height: 10),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(cnamIcon, size: 18, color: cnamColor),
                  const SizedBox(width: 8),
                  Expanded(child: Text(cnamText, style: AppText.body)),
                ],
              ),
              if (reference != null && reference.isNotEmpty) ...[
                const SizedBox(height: 8),
                const Divider(color: AppColors.border),
                for (final e in reference.entries)
                  InfoRow(
                    _refLabel('${e.key}'),
                    _refValue('${e.key}', e.value),
                  ),
              ],
            ],
          ),
          if (liees.isNotEmpty)
            SectionCard(
              title: 'Alertes rattachées (${liees.length})',
              icon: Icons.link_rounded,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final a in liees)
                      Pill(
                        humanize((a as Map)['type']),
                        color: prioriteColor(a['priorite'] as String?),
                      ),
                  ],
                ),
              ],
            ),
          SectionCard(
            title: 'Déroulement du workflow',
            icon: Icons.account_tree_outlined,
            children: [
              for (var i = 0; i < etapes.length; i++)
                TimelineTile(
                  title: '${(etapes[i] as Map)['nom']}',
                  subtitle: _etapeSubtitle(etapes[i] as Map),
                  color: _statutColor((etapes[i] as Map)['statut'] as String?),
                  icon: _statutIcon((etapes[i] as Map)['statut'] as String?),
                  isLast: i == etapes.length - 1,
                  trailing: Pill(
                    '${(etapes[i] as Map)['protocole']}',
                    color: _protocoleColor(
                      (etapes[i] as Map)['protocole'] as String?,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

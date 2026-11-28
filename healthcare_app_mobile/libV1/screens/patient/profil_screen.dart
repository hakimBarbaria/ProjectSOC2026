import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../theme.dart';
import '../../widgets.dart';

/// Patient portal: profile + prescriptions (REST). The patient is found by e-mail.
class ProfilScreen extends StatefulWidget {
  const ProfilScreen({super.key});

  @override
  State<ProfilScreen> createState() => _ProfilScreenState();
}

class _ProfilScreenState extends State<ProfilScreen> {
  late Future<Json?> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<Json?> _load() async {
    final p = await ApiClient.instance.monProfil();
    if (p == null) return null;
    p['ordonnances'] = await ApiClient.instance.prescriptions(
      p['id'] as String,
    );
    return p;
  }

  void _reload() => setState(() => _future = _load());

  @override
  Widget build(BuildContext context) {
    return FutureView<Json?>(
      future: _future,
      onRetry: _reload,
      builder: (context, p) {
        if (p == null) {
          return const EmptyState(
            icon: Icons.person_search_outlined,
            title: 'Aucun dossier patient lié',
            subtitle:
                'Votre adresse e-mail ne correspond à aucun dossier patient.',
          );
        }
        final coord = (p['coordonnees'] as Map?) ?? {};
        final urgence = (p['contactUrgence'] as Map?) ?? {};
        final ordonnances = (p['ordonnances'] as List? ?? []);
        final allergies = (p['allergies'] ?? '').toString().trim();

        return RefreshIndicator(
          onRefresh: () async => _reload(),
          child: ListView(
            padding: const EdgeInsets.only(bottom: 24),
            children: [
              Container(
                margin: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [AppColors.primaryDark, AppColors.primary],
                  ),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 60,
                          height: 60,
                          alignment: Alignment.center,
                          decoration: const BoxDecoration(
                            color: Colors.white,
                            shape: BoxShape.circle,
                          ),
                          child: Text(
                            initials(p['prenom'], p['nom']),
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${p['prenom']} ${p['nom']}',
                                style: const TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w700,
                                  color: Colors.white,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${p['age']} ans · ${humanize(p['sexe'])} · N° ${p['id']}',
                                style: const TextStyle(
                                  color: Color(0xE6FFFFFF),
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        _heroChip(
                          Icons.bloodtype_rounded,
                          'Groupe ${humanize(p['groupeSanguin'])}',
                        ),
                        _heroChip(
                          Icons.warning_amber_rounded,
                          allergies.isEmpty
                              ? 'Aucune allergie connue'
                              : allergies,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              SectionCard(
                title: 'Assurance maladie',
                icon: Icons.shield_outlined,
                children: [InfoRow('Vignette CNAM', p['numeroVignetteCNAM'])],
              ),
              SectionCard(
                title: 'Coordonnées',
                icon: Icons.contact_mail_outlined,
                children: [
                  InfoRow('E-mail', coord['email']),
                  InfoRow('Téléphone', coord['telephone']),
                  InfoRow(
                    'Adresse',
                    '${coord['adresse'] ?? ''}, ${coord['codePostal'] ?? ''} ${coord['ville'] ?? ''}',
                  ),
                ],
              ),
              SectionCard(
                title: 'Contact d’urgence',
                icon: Icons.emergency_outlined,
                children: [
                  InfoRow('Nom', urgence['nom']),
                  InfoRow('Téléphone', urgence['telephone']),
                ],
              ),
              SectionCard(
                title: 'Ordonnances (${ordonnances.length})',
                icon: Icons.description_outlined,
                children: [
                  if (ordonnances.isEmpty)
                    const Text('Aucune ordonnance', style: AppText.muted),
                  for (var i = 0; i < ordonnances.length; i++)
                    _ordonnance(
                      ordonnances[i] as Map,
                      i == ordonnances.length - 1,
                    ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _heroChip(IconData icon, String text) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    decoration: BoxDecoration(
      color: const Color(0x26FFFFFF),
      borderRadius: BorderRadius.circular(99),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 15, color: Colors.white),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            text,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
  );

  Widget _ordonnance(Map o, bool last) {
    final lignes = (o['lignes'] as List? ?? []);
    final medecin = (o['medecin'] as Map?) ?? {};
    return Container(
      margin: EdgeInsets.only(bottom: last ? 0 : 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Dr ${medecin['prenom'] ?? ''} ${medecin['nom'] ?? ''}',
                  style: AppText.title,
                ),
              ),
              Pill(humanize(o['statut']), color: AppColors.info),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            'Émise le ${fmtDate(o['dateEmission'])}',
            style: AppText.caption,
          ),
          const SizedBox(height: 8),
          for (final l in lignes)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.medication_rounded,
                    size: 16,
                    color: AppColors.primary,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${(l as Map)['medicament']} ${l['dosage'] ?? ''}'
                      '${l['posologie'] != null ? ' · ${l['posologie']}' : ''}',
                      style: AppText.body,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

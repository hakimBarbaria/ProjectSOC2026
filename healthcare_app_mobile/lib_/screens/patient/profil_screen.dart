import 'package:flutter/material.dart';

import '../../services/api_client.dart';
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
          return const ErrorView(
            message: 'Aucun dossier patient lié à votre adresse e-mail.',
          );
        }
        final coord = (p['coordonnees'] as Map?) ?? {};
        final urgence = (p['contactUrgence'] as Map?) ?? {};
        final ordonnances = (p['ordonnances'] as List? ?? []);
        return RefreshIndicator(
          onRefresh: () async => _reload(),
          child: ListView(
            padding: const EdgeInsets.only(bottom: 16),
            children: [
              Section(
                title: '${p['prenom']} ${p['nom']}',
                children: [
                  kv('N° patient', p['id']),
                  kv('Âge', '${p['age']} ans'),
                  kv('Sexe', p['sexe']),
                  kv('Groupe sanguin', p['groupeSanguin']),
                  kv('Allergies', p['allergies']),
                  kv('Vignette CNAM', p['numeroVignetteCNAM']),
                ],
              ),
              Section(
                title: 'Coordonnées',
                children: [
                  kv('E-mail', coord['email']),
                  kv('Téléphone', coord['telephone']),
                  kv(
                    'Adresse',
                    '${coord['adresse'] ?? ''}, ${coord['ville'] ?? ''} ${coord['codePostal'] ?? ''}',
                  ),
                ],
              ),
              Section(
                title: 'Contact d’urgence',
                children: [
                  kv('Nom', urgence['nom']),
                  kv('Téléphone', urgence['telephone']),
                ],
              ),
              Section(
                title: 'Ordonnances',
                children: [
                  if (ordonnances.isEmpty) const Text('Aucune ordonnance'),
                  for (final o in ordonnances)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.description_outlined),
                      title: Text('${o['id']} · ${o['statut']}'),
                      subtitle: Text(
                        'Dr ${(o['medecin'] as Map?)?['nom'] ?? '-'} · émise le ${o['dateEmission']}\n'
                        '${((o['lignes'] as List?) ?? []).map((l) => '${l['medicament']} ${l['dosage'] ?? ''} – ${l['posologie'] ?? ''}').join('\n')}',
                      ),
                    ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}

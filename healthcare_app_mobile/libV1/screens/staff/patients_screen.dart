import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../theme.dart';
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
  String _query = '';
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
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: Column(
            children: [
              TextField(
                onChanged: (v) =>
                    setState(() => _query = v.trim().toLowerCase()),
                decoration: fieldDecoration(
                  hint: 'Rechercher un patient, un service, une pathologie…',
                  icon: Icons.search_rounded,
                ),
              ),
              const SizedBox(height: 10),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    // for (final e in _filters.entries)
                    //   Padding(
                    //     padding: const EdgeInsets.only(right: 8),
                    //     child: ChoiceChip(
                    //       label: Text(e.value),
                    //       selected: _risque == e.key,
                    //       showCheckmark: false,
                    //       selectedColor: AppColors.primary,
                    //       backgroundColor: Colors.white,
                    //       side: const BorderSide(color: AppColors.border),
                    //       labelStyle: TextStyle(
                    //         fontWeight: FontWeight.w600,
                    //         color: _risque == e.key
                    //             ? Colors.white
                    //             : AppColors.text,
                    //       ),
                    //       onSelected: (_) {
                    //         _risque = e.key;
                    //         _reload();
                    //       },
                    //     ),
                    //   ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const Divider(height: 1, color: AppColors.border),
        Expanded(
          child: FutureView<List<Json>>(
            future: _future,
            onRetry: _reload,
            builder: (context, all) {
              final patients = all.where((p) {
                final hay =
                    '${p['prenom']} ${p['nom']} ${p['service']} ${p['pathologie']}'
                        .toLowerCase();
                return hay.contains(_query);
              }).toList();
              if (patients.isEmpty) {
                return const EmptyState(
                  icon: Icons.search_off_rounded,
                  title: 'Aucun patient trouvé',
                  subtitle: 'Modifiez la recherche ou le niveau de risque.',
                );
              }
              return RefreshIndicator(
                onRefresh: () async => _reload(),
                child: ListView.builder(
                  padding: const EdgeInsets.only(top: 8, bottom: 16),
                  itemCount: patients.length + 1,
                  itemBuilder: (context, i) {
                    if (i == 0) {
                      return Padding(
                        padding: const EdgeInsets.fromLTRB(20, 4, 20, 4),
                        child: Text(
                          '${patients.length} patient${patients.length > 1 ? 's' : ''}',
                          style: AppText.caption,
                        ),
                      );
                    }
                    final p = patients[i - 1];
                    final risk = p['niveauRisque'] as String?;
                    final color = prioriteColor(risk);
                    return AppCard(
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              PatientDetailScreen(patientId: p['id'] as String),
                        ),
                      ),
                      child: Row(
                        children: [
                          Avatar(initials(p['prenom'], p['nom']), color: color),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${p['prenom']} ${p['nom']}',
                                  style: AppText.title,
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '${p['age']} ans · ${p['service']}',
                                  style: AppText.muted,
                                ),
                                Text(
                                  '${p['pathologie']}',
                                  style: AppText.caption,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Pill(niveauLabel(risk), color: color),
                          const Icon(
                            Icons.chevron_right_rounded,
                            color: AppColors.textMuted,
                          ),
                        ],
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

Color _fcColor(num v) => (v > 120 || v < 45)
    ? AppColors.danger
    : (v > 100 || v < 55)
    ? AppColors.warning
    : AppColors.success;

Color _spo2Color(num v) => v < 90
    ? AppColors.danger
    : v < 94
    ? AppColors.warning
    : AppColors.success;

Color _tempColor(num v) => v >= 39
    ? AppColors.danger
    : (v >= 37.8 || v < 35.5)
    ? AppColors.warning
    : AppColors.success;

Color _taColor(num sys) => (sys >= 160 || sys < 90)
    ? AppColors.danger
    : sys >= 140
    ? AppColors.warning
    : AppColors.success;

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
      appBar: simpleAppBar('Dossier patient'),
      body: FutureView<Json?>(
        future: _future,
        onRetry: _reload,
        builder: (context, f) {
          if (f == null) {
            return const EmptyState(
              icon: Icons.person_off_outlined,
              title: 'Patient introuvable',
            );
          }
          final risk = f['niveauRisque'] as String?;
          final vitals = (f['vitals'] as List? ?? []);
          final alertes = (f['alertes'] as List? ?? []);
          final soins = (f['historiqueSoins'] as List? ?? []);
          final traitement = f['traitementEnCours'] as Map?;
          final last = vitals.isEmpty ? null : vitals.first as Map;

          return ListView(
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
                child: Row(
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        initials(f['prenom'], f['nom']),
                        style: const TextStyle(
                          fontSize: 20,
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
                            '${f['prenom']} ${f['nom']}',
                            style: const TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${f['age']} ans · ${f['service']}',
                            style: const TextStyle(
                              color: Color(0xE6FFFFFF),
                              fontSize: 13,
                            ),
                          ),
                          Text(
                            '${f['pathologie']}',
                            style: const TextStyle(
                              color: Color(0xB3FFFFFF),
                              fontSize: 12.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(99),
                      ),
                      child: Text(
                        'Risque ${niveauLabel(risk).toLowerCase()}',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: prioriteColor(risk),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              SectionCard(
                title: 'Constantes vitales',
                icon: Icons.monitor_heart_outlined,
                trailing: last == null
                    ? null
                    : Text(fmtDateTime(last['date']), style: AppText.caption),
                children: [
                  if (last == null)
                    const Text('Aucune mesure disponible', style: AppText.muted)
                  else ...[
                    Row(
                      children: [
                        Expanded(
                          child: MetricTile(
                            icon: Icons.favorite_rounded,
                            label: 'Fréquence cardiaque',
                            value: '${last['frequenceCardiaque']}',
                            unit: 'bpm',
                            color: _fcColor(last['frequenceCardiaque'] as num),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: MetricTile(
                            icon: Icons.air_rounded,
                            label: 'Saturation O₂',
                            value: '${last['spo2']}',
                            unit: '%',
                            color: _spo2Color(last['spo2'] as num),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: MetricTile(
                            icon: Icons.thermostat_rounded,
                            label: 'Température',
                            value: '${last['temperature']}',
                            unit: '°C',
                            color: _tempColor(last['temperature'] as num),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: MetricTile(
                            icon: Icons.speed_rounded,
                            label: 'Tension',
                            value:
                                '${last['tensionSys']}/${last['tensionDia']}',
                            unit: 'mmHg',
                            color: _taColor(last['tensionSys'] as num),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
              SectionCard(
                title: 'Alertes récentes',
                icon: Icons.notifications_active_outlined,
                children: [
                  if (alertes.isEmpty)
                    const Text('Aucune alerte', style: AppText.muted),
                  for (var i = 0; i < alertes.length; i++)
                    TimelineTile(
                      title: humanize((alertes[i] as Map)['type']),
                      subtitle:
                          '${(alertes[i] as Map)['message']}\n'
                          '${fmtDateTime((alertes[i] as Map)['date'])}',
                      color: prioriteColor(
                        (alertes[i] as Map)['gravite'] as String?,
                      ),
                      icon: Icons.warning_amber_rounded,
                      isLast: i == alertes.length - 1,
                    ),
                ],
              ),
              SectionCard(
                title: 'Traitement en cours',
                icon: Icons.medication_outlined,
                children: [
                  if (traitement == null)
                    const Text('Aucun traitement', style: AppText.muted)
                  else ...[
                    Text(
                      '${traitement['medicament']}',
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.text,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text('${traitement['posologie']}', style: AppText.body),
                    const SizedBox(height: 6),
                    Text(
                      'Depuis le ${fmtDate(traitement['debut'])}',
                      style: AppText.caption,
                    ),
                  ],
                ],
              ),
              SectionCard(
                title: 'Historique des soins',
                icon: Icons.history_rounded,
                children: [
                  if (soins.isEmpty)
                    const Text('Aucun soin enregistré', style: AppText.muted),
                  for (var i = 0; i < soins.length; i++)
                    TimelineTile(
                      title: '${(soins[i] as Map)['type']}',
                      subtitle:
                          '${fmtDate((soins[i] as Map)['date'])} · '
                          '${(soins[i] as Map)['medecin']}'
                          '${(soins[i] as Map)['notes'] != null ? '\n${(soins[i] as Map)['notes']}' : ''}',
                      color: AppColors.primary,
                      icon: Icons.medical_services_outlined,
                      isLast: i == soins.length - 1,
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

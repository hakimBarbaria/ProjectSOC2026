import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../theme.dart';
import '../../widgets.dart';

/// Live alert feed: initial list over REST + real-time updates over SSE
/// (the browser build polls every 5 s instead, SSE cannot stream there).
class AlertesScreen extends StatefulWidget {
  const AlertesScreen({super.key});

  @override
  State<AlertesScreen> createState() => _AlertesScreenState();
}

class _AlertesScreenState extends State<AlertesScreen> {
  final ApiClient _api = ApiClient.instance;
  final List<Json> _alertes = [];
  StreamSubscription<Json>? _sub;
  Timer? _retry;
  Timer? _poll;
  bool _live = false;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
    if (kIsWeb) {
      _poll = Timer.periodic(const Duration(seconds: 5), (_) => _load());
    } else {
      _connect();
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    _retry?.cancel();
    _poll?.cancel();
    super.dispose();
  }

  void _sort() => _alertes.sort(
    (a, b) => ((b['horodatage_ms'] ?? 0) as num).compareTo(
      (a['horodatage_ms'] ?? 0) as num,
    ),
  );

  Future<void> _load() async {
    try {
      final list = await _api.alertes();
      if (!mounted) return;
      setState(() {
        _alertes
          ..clear()
          ..addAll(list);
        _sort();
        _loading = false;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = errorText(e);
      });
    }
  }

  void _connect() {
    _sub?.cancel();
    _sub = _api.fluxAlertes().listen(
      _onEvent,
      onError: _onDisconnect,
      onDone: () => _onDisconnect(null),
      cancelOnError: true,
    );
  }

  void _onEvent(Json evt) {
    if (!mounted) return;
    if (evt['event'] == 'open') {
      setState(() => _live = true);
      return;
    }
    final a = Json.from(evt['alerte'] as Map);
    setState(() {
      final i = _alertes.indexWhere((x) => x['id'] == a['id']);
      if (i >= 0) {
        _alertes[i] = a;
      } else {
        _alertes.insert(0, a);
      }
      _sort();
    });
    final p = a['priorite'];
    if (evt['event'] == 'alerte' && (p == 'CRITIQUE' || p == 'HAUTE')) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          backgroundColor: prioriteColor(p as String?),
          content: Text('${humanize(a['type'])} · patient ${a['patient_id']}'),
        ),
      );
    }
  }

  void _onDisconnect(Object? e) {
    if (!mounted) return;
    setState(() {
      _live = false;
      if (e != null) _error = errorText(e);
    });
    _retry?.cancel();
    _retry = Timer(const Duration(seconds: 4), () {
      if (mounted) _connect();
    });
  }

  Future<void> _acquitter(Json a) async {
    try {
      final maj = await _api.acquitter(a['id'] as String);
      if (!mounted) return;
      setState(() {
        final i = _alertes.indexWhere((x) => x['id'] == maj['id']);
        if (i >= 0) _alertes[i] = maj;
      });
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final nonAck = _alertes.where((a) => a['statut'] != 'ACQUITTEE').toList();
    final crit = nonAck.where((a) => a['priorite'] == 'CRITIQUE').length;
    final haute = nonAck.where((a) => a['priorite'] == 'HAUTE').length;
    final live = _live || kIsWeb;

    return Column(
      children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
          child: Column(
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text('Surveillance temps réel', style: AppText.h2),
                  ),
                  Pill(
                    kIsWeb
                        ? 'Actualisation 5 s'
                        : (_live ? 'En direct' : 'Connexion…'),
                    color: live ? AppColors.success : AppColors.warning,
                    icon: Icons.circle,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: StatTile(
                      label: 'Critiques',
                      value: '$crit',
                      color: AppColors.danger,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: StatTile(
                      label: 'Élevées',
                      value: '$haute',
                      color: AppColors.orange,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: StatTile(
                      label: 'À acquitter',
                      value: '${nonAck.length}',
                      color: AppColors.info,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const Divider(height: 1, color: AppColors.border),
        Expanded(child: _body()),
      ],
    );
  }

  Widget _body() {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_alertes.isEmpty) {
      return RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          children: [
            const SizedBox(height: 80),
            EmptyState(
              icon: Icons.verified_outlined,
              title: _error ?? 'Aucune alerte en cours',
              subtitle: _error == null
                  ? 'Les alertes des capteurs connectés apparaîtront ici en direct.'
                  : 'Tirez vers le bas pour réessayer.',
            ),
          ],
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.builder(
        padding: const EdgeInsets.symmetric(vertical: 8),
        itemCount: _alertes.length,
        itemBuilder: (context, i) => _card(_alertes[i]),
      ),
    );
  }

  Widget _metricChip(String text) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
    decoration: BoxDecoration(
      color: AppColors.background,
      borderRadius: BorderRadius.circular(8),
    ),
    child: Text(text, style: AppText.caption),
  );

  Widget _card(Json a) {
    final color = prioriteColor(a['priorite'] as String?);
    final acq = a['statut'] == 'ACQUITTEE';
    final mesure = (a['mesure'] as Map?) ?? {};
    final chips = <Widget>[];
    void metric(String label, Object? v, String unit) {
      if (v is num && v > 0) chips.add(_metricChip('$label $v$unit'));
    }

    metric('FC', mesure['frequence_cardiaque'], ' bpm');
    metric('SpO₂', mesure['spo2'], ' %');
    metric('Temp.', mesure['temperature'], ' °C');
    metric('FR', mesure['frequence_respiratoire'], '/min');

    return AppCard(
      accent: acq ? AppColors.border : color,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Pill(
                niveauLabel(a['priorite'] as String?),
                color: acq ? AppColors.textMuted : color,
                icon: Icons.warning_amber_rounded,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  humanize(a['type']),
                  style: AppText.title.copyWith(
                    color: acq ? AppColors.textMuted : AppColors.text,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              const Icon(
                Icons.person_outline_rounded,
                size: 15,
                color: AppColors.textMuted,
              ),
              const SizedBox(width: 4),
              Text('Patient ${a['patient_id']}', style: AppText.caption),
              if ((a['capteur_id'] ?? '').toString().isNotEmpty) ...[
                const SizedBox(width: 10),
                const Icon(
                  Icons.sensors_rounded,
                  size: 15,
                  color: AppColors.textMuted,
                ),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    '${a['capteur_id']}',
                    overflow: TextOverflow.ellipsis,
                    style: AppText.caption,
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 8),
          Text('${a['message']}', style: AppText.body),
          if (chips.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(spacing: 6, runSpacing: 6, children: chips),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  acq
                      ? 'Acquittée par ${a['acquittee_par']} · ${fmtMs(a['acquittee_le_ms'])}'
                      : fmtMs(a['horodatage_ms']),
                  style: AppText.caption,
                ),
              ),
              if (!acq)
                FilledButton.tonalIcon(
                  onPressed: () => _acquitter(a),
                  icon: const Icon(Icons.done_all_rounded, size: 18),
                  label: const Text('Acquitter'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

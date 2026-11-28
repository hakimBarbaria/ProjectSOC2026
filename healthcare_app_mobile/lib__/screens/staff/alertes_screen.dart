import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../../services/api_client.dart';
import '../../widgets.dart';

/// Live alert feed: initial list over REST + real-time updates over SSE.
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
      // The browser HTTP client buffers the whole response, so SSE cannot stream: poll instead.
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
          backgroundColor: prioriteColor(p as String?),
          content: Text('${a['type']} – patient ${a['patient_id']}'),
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
    return Column(
      children: [
        Container(
          width: double.infinity,
          color: (_live || kIsWeb)
              ? Colors.green.shade50
              : Colors.orange.shade50,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Row(
            children: [
              Icon(
                Icons.circle,
                size: 10,
                color: (_live || kIsWeb) ? Colors.green : Colors.orange,
              ),
              const SizedBox(width: 8),
              Text(
                kIsWeb
                    ? 'Mode web : actualisation toutes les 5 s'
                    : _live
                    ? 'Flux temps réel connecté'
                    : 'Connexion au flux…',
              ),
            ],
          ),
        ),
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
            const SizedBox(height: 120),
            Center(child: Text(_error ?? 'Aucune alerte pour le moment')),
          ],
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        itemCount: _alertes.length,
        separatorBuilder: (_, __) => const Divider(height: 1),
        itemBuilder: (context, i) {
          final a = _alertes[i];
          final acq = a['statut'] == 'ACQUITTEE';
          return ListTile(
            isThreeLine: true,
            leading: CircleAvatar(
              backgroundColor: prioriteColor(a['priorite'] as String?),
              foregroundColor: Colors.white,
              child: Icon(acq ? Icons.check : Icons.warning_amber_rounded),
            ),
            title: Text('${a['type']} · ${a['patient_id']}'),
            subtitle: Text(
              '${a['message']}\n${fmtMs(a['horodatage_ms'])}'
              '${acq ? ' · acquittée par ${a['acquittee_par']}' : ''}',
            ),
            trailing: acq
                ? null
                : IconButton(
                    tooltip: 'Acquitter',
                    icon: const Icon(Icons.done_all),
                    onPressed: () => _acquitter(a),
                  ),
          );
        },
      ),
    );
  }
}

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../config.dart';
import 'auth_service.dart';

class ApiException implements Exception {
  ApiException(this.status, this.message);
  final int? status;
  final String message;
  @override
  String toString() => message;
}

String errorText(Object? e) {
  if (e is ApiException) return e.message;
  if (e is TimeoutException ||
      e is SocketException ||
      e is http.ClientException) {
    return 'Serveur injoignable. Vérifiez que Docker tourne, que le téléphone '
        'est sur le même Wi-Fi que le PC et que l’IP dans config.dart est correcte.';
  }
  return e.toString().replaceFirst('Exception: ', '');
}

typedef Json = Map<String, dynamic>;

/// Everything goes through the API Gateway with the Keycloak bearer token.
class ApiClient {
  ApiClient._();
  static final ApiClient instance = ApiClient._();

  final AuthService _auth = AuthService.instance;
  static const Duration _timeout = Duration(seconds: 12);

  Uri _uri(String path, [Map<String, String>? query]) {
    final base = Uri.parse('${AppConfig.gatewayUrl}$path');
    return (query == null || query.isEmpty)
        ? base
        : base.replace(queryParameters: query);
  }

  Future<Map<String, String>> _headers({bool json = false}) async => {
    'Authorization': 'Bearer ${await _auth.validToken()}',
    'Accept': 'application/json',
    if (json) 'Content-Type': 'application/json',
  };

  dynamic _parse(http.Response res) {
    final body = utf8.decode(res.bodyBytes);
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return body.isEmpty ? null : jsonDecode(body);
    }
    var msg = 'Erreur ${res.statusCode}';
    if (res.statusCode == 401) {
      msg = 'Session expirée, reconnectez-vous';
    } else if (res.statusCode == 403) {
      msg = 'Accès refusé pour votre rôle';
    } else {
      try {
        final j = jsonDecode(body);
        if (j is Map) {
          msg =
              (j['detail'] ?? j['message'] ?? j['erreur'] ?? j['error'] ?? msg)
                  .toString();
        }
      } catch (_) {}
    }
    throw ApiException(res.statusCode, msg);
  }

  List<Json> _list(dynamic d) =>
      (d as List).map((e) => Json.from(e as Map)).toList();

  Future<dynamic> _get(String path, [Map<String, String>? query]) async =>
      _parse(
        await http
            .get(_uri(path, query), headers: await _headers())
            .timeout(_timeout),
      );

  Future<dynamic> _post(String path, Object body) async => _parse(
    await http
        .post(
          _uri(path),
          headers: await _headers(json: true),
          body: jsonEncode(body),
        )
        .timeout(_timeout),
  );

  Future<dynamic> _patch(String path) async => _parse(
    await http.patch(_uri(path), headers: await _headers()).timeout(_timeout),
  );

  // ------------------------------------------------------------ REST: patient portal

  /// The patient record is found with the `patientId` claim of the Keycloak token
  /// (direct call, no need to list patients). Fallback: match by e-mail.
  Future<Json?> monProfil() async {
    final id = _auth.patientId;
    if (id.isNotEmpty) {
      try {
        return Json.from(await _get('/api/patients/$id') as Map);
      } on ApiException catch (e) {
        if (e.status == 404) return null;
        rethrow;
      }
    }
    final email = _auth.email.toLowerCase();
    for (final p in _list(await _get('/api/patients'))) {
      final c = p['coordonnees'];
      if (c is Map && (c['email'] ?? '').toString().toLowerCase() == email)
        return p;
    }
    return null;
  }

  Future<List<Json>> prescriptions(String patientId) async =>
      _list(await _get('/api/patients/$patientId/prescriptions'));

  Future<List<Json>> rendezVous(String patientId) async =>
      _list(await _get('/api/patients/$patientId/rendez-vous'));

  Future<List<String>> specialites() async {
    final set = <String>{};
    for (final m in _list(await _get('/api/medecins'))) {
      final s = m['specialite'];
      if (s != null) set.add(s.toString());
    }
    return set.toList()..sort();
  }

  Future<List<Json>> creneaux(String specialite) async {
    final list = _list(
      await _get('/api/creneaux', {
        'specialite': specialite,
        'disponible': 'true',
      }),
    ).where((c) => c['urgence'] != true).toList();
    list.sort((a, b) => a['debut'].toString().compareTo(b['debut'].toString()));
    return list.take(40).toList();
  }

  Future<Json> prendreRendezVous({
    required String patientId,
    required int creneauId,
    required String motif,
  }) async => Json.from(
    await _post('/api/rendez-vous', {
      'patientId': patientId,
      'creneauId': creneauId,
      'motif': motif,
      'type': 'CONSULTATION',
    }) as Map,
  );

  Future<void> annulerRendezVous(int id) async {
    await _patch('/api/rendez-vous/$id/annulation');
  }

  // ------------------------------------------------------------ GraphQL: medical dashboard

  Future<Json> _graphql(String query, [Json? variables]) async {
    final res = await http
        .post(
          _uri('/graphql'),
          headers: await _headers(json: true),
          body: jsonEncode({'query': query, 'variables': variables ?? {}}),
        )
        .timeout(_timeout);
    final json = Json.from(_parse(res) as Map);
    final errors = json['errors'];
    if (errors is List && errors.isNotEmpty) {
      throw ApiException(null, (errors.first as Map)['message'].toString());
    }
    return Json.from(json['data'] as Map);
  }

  Future<List<Json>> dashboardPatients({String? niveauRisque}) async {
    final data = await _graphql(
      r'''query($f: PatientFilter) {
            patients(filter: $f) { id nom prenom age service pathologie niveauRisque }
          }''',
      {
        'f': niveauRisque == null ? null : {'niveauRisque': niveauRisque},
      },
    );
    return _list(data['patients']);
  }

  Future<Json?> fiche(String patientId) async {
    final data = await _graphql(
      r'''query($id: ID!) {
            patient(id: $id) {
              id nom prenom age service pathologie niveauRisque
              vitals(last: 3) { date frequenceCardiaque spo2 temperature tensionSys tensionDia }
              alertes(last: 5) { id type gravite message date }
              traitementEnCours { medicament posologie debut }
              historiqueSoins(limit: 5) { date type medecin notes }
            }
          }''',
      {'id': patientId},
    );
    final p = data['patient'];
    return p == null ? null : Json.from(p as Map);
  }

  // ------------------------------------------------------------ telemetry (gRPC gateway) + orchestrator

  Future<List<Json>> alertes({
    String prioriteMin = 'MOYENNE',
    int limite = 40,
  }) async => _list(
    await _get('/api/telemetrie/alertes', {
      'prioriteMin': prioriteMin,
      'limite': '$limite',
    }),
  );

  Future<Json> acquitter(String alerteId) async => Json.from(
    await _post('/api/telemetrie/alertes/$alerteId/acquittement', {
      'acquitteePar': _auth.username,
    }) as Map,
  );

  Future<List<Json>> interventions() async =>
      _list(await _get('/api/interventions'));

  /// Server-Sent Events with a Bearer header (the browser EventSource cannot do that, we can).
  /// Yields {'event': 'open'} once connected, then {'event': 'alerte' | 'alerte-maj', 'alerte': {...}}.
  Stream<Json> fluxAlertes({String prioriteMin = 'MOYENNE'}) async* {
    final client = http.Client();
    try {
      final req = http.Request(
        'GET',
        _uri('/api/telemetrie/flux', {'prioriteMin': prioriteMin}),
      );
      req.headers.addAll({
        'Authorization': 'Bearer ${await _auth.validToken()}',
        'Accept': 'text/event-stream',
        'Cache-Control': 'no-cache',
      });
      final res = await client.send(req);
      if (res.statusCode != 200) {
        throw ApiException(
          res.statusCode,
          'Flux d’alertes refusé (${res.statusCode})',
        );
      }
      yield {'event': 'open'};

      var event = 'message';
      final lines = res.stream
          .transform(utf8.decoder)
          .transform(const LineSplitter());
      await for (final line in lines) {
        if (line.startsWith('event:')) {
          event = line.substring(6).trim();
        } else if (line.startsWith('data:')) {
          if (event == 'alerte' || event == 'alerte-maj') {
            final data = jsonDecode(line.substring(5).trim());
            yield {'event': event, 'alerte': Json.from(data as Map)};
          }
        } else if (line.isEmpty) {
          event = 'message';
        }
      }
    } finally {
      client.close();
    }
  }
}

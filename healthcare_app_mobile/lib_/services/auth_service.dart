import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_appauth/flutter_appauth.dart';

import '../config.dart';

class AuthService extends ChangeNotifier {
  AuthService._();
  static final AuthService instance = AuthService._();

  final FlutterAppAuth _appAuth = const FlutterAppAuth();
  static const List<String> _scopes = ['openid', 'profile', 'email'];
  static const String _discovery =
      '${AppConfig.keycloakIssuer}/.well-known/openid-configuration';

  String? _accessToken;
  String? _refreshToken;
  DateTime? _expiry;
  Map<String, dynamic> _claims = {};
  Future<void>? _refreshing;

  bool get isLoggedIn => _accessToken != null;
  String get username => (_claims['preferred_username'] ?? '').toString();
  String get fullName => (_claims['name'] ?? username).toString();
  String get email => (_claims['email'] ?? '').toString();

  List<String> get roles {
    final realmAccess = _claims['realm_access'];
    if (realmAccess is Map && realmAccess['roles'] is List) {
      return List<String>.from(realmAccess['roles'] as List);
    }
    return const [];
  }

  bool get isStaff => roles.contains('MEDECIN') || roles.contains('ADMIN');
  bool get isPatient => roles.contains('PATIENT');

  Future<void> login() async {
    final r = await _appAuth.authorizeAndExchangeCode(
      AuthorizationTokenRequest(
        AppConfig.clientId,
        AppConfig.redirectUri,
        discoveryUrl: _discovery,
        scopes: _scopes,
        allowInsecureConnections: true, // http (dev only). Remove with HTTPS.
      ),
    );
    _store(r.accessToken, r.refreshToken, r.accessTokenExpirationDateTime);
  }

  /// Returns a valid access token, refreshing it first if it is about to expire.
  Future<String> validToken() async {
    if (_accessToken == null) throw Exception('Non connecté');
    final expiry = _expiry;
    if (expiry != null &&
        DateTime.now().isAfter(expiry.subtract(const Duration(seconds: 30)))) {
      _refreshing ??= _refresh().whenComplete(() => _refreshing = null);
      await _refreshing;
    }
    return _accessToken!;
  }

  Future<void> _refresh() async {
    final refresh = _refreshToken;
    if (refresh == null) {
      logout();
      throw Exception('Session expirée, reconnectez-vous');
    }
    try {
      final r = await _appAuth.token(
        TokenRequest(
          AppConfig.clientId,
          AppConfig.redirectUri,
          discoveryUrl: _discovery,
          refreshToken: refresh,
          scopes: _scopes,
          allowInsecureConnections: true,
        ),
      );
      _store(r.accessToken, r.refreshToken, r.accessTokenExpirationDateTime);
    } catch (_) {
      logout();
      throw Exception('Session expirée, reconnectez-vous');
    }
  }

  void logout() {
    _accessToken = null;
    _refreshToken = null;
    _expiry = null;
    _claims = {};
    notifyListeners();
  }

  void _store(String? access, String? refresh, DateTime? expiry) {
    if (access == null) throw Exception('Aucun access token reçu');
    _accessToken = access;
    _refreshToken = refresh ?? _refreshToken;
    _expiry = expiry;
    _claims = _decode(access);
    notifyListeners();
  }

  static Map<String, dynamic> _decode(String jwt) {
    final payload = jwt.split('.')[1];
    final json = utf8.decode(base64Url.decode(base64Url.normalize(payload)));
    return jsonDecode(json) as Map<String, dynamic>;
  }
}

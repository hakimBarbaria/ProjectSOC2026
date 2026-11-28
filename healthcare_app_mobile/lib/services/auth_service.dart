import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_appauth/flutter_appauth.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config.dart';

/// Keycloak login (Authorization Code + PKCE) and token handling.
/// The session is saved in SharedPreferences, so the user stays logged in after a restart.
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

  // Saved session (SharedPreferences)
  static const String _kAccess = 'auth.access_token';
  static const String _kRefresh = 'auth.refresh_token';
  static const String _kExpiry = 'auth.expiry_ms';
  static const String _kPasswordMode = 'auth.password_mode';

  /// false until the saved session has been read at startup (the app shows a splash screen).
  bool _ready = false;
  bool get isReady => _ready;

  /// Web test mode: flutter_appauth has no web implementation, so the web build logs in with
  /// username/password (Keycloak "direct access grant"). Never use this in production.
  bool _passwordMode = false;
  static final Uri _tokenUri = Uri.parse(
    '${AppConfig.keycloakIssuer}/protocol/openid-connect/token',
  );

  bool get isLoggedIn => _accessToken != null;
  String get username => (_claims['preferred_username'] ?? '').toString();
  String get fullName => (_claims['name'] ?? username).toString();
  String get email => (_claims['email'] ?? '').toString();

  /// Patient record number, set in Keycloak as the user attribute `patientId`.
  String get patientId {
    final v = _claims['patientId'];
    if (v is List && v.isNotEmpty) return v.first.toString();
    return (v ?? '').toString();
  }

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

  Future<void> loginWithPassword(String username, String password) async {
    final res = await http
        .post(
          _tokenUri,
          body: {
            'grant_type': 'password',
            'client_id': AppConfig.webClientId,
            'username': username,
            'password': password,
            'scope': 'openid profile email',
          },
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      var detail = 'Identifiants invalides';
      try {
        final j = jsonDecode(utf8.decode(res.bodyBytes));
        detail = (j['error_description'] ?? detail).toString();
      } catch (_) {}
      throw Exception(detail);
    }
    _passwordMode = true;
    _storeTokenJson(
      jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>,
    );
  }

  void _storeTokenJson(Map<String, dynamic> j) {
    final expiresIn = (j['expires_in'] as num?)?.toInt() ?? 300;
    _store(
      j['access_token'] as String?,
      j['refresh_token'] as String?,
      DateTime.now().add(Duration(seconds: expiresIn)),
    );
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
      if (_passwordMode) {
        final res = await http
            .post(
              _tokenUri,
              body: {
                'grant_type': 'refresh_token',
                'client_id': AppConfig.webClientId,
                'refresh_token': refresh,
              },
            )
            .timeout(const Duration(seconds: 15));
        if (res.statusCode != 200) throw Exception('refresh impossible');
        _storeTokenJson(
          jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>,
        );
        return;
      }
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

  /// Called once at startup: reloads the saved session; if the access token has expired,
  /// it is refreshed with the saved refresh token. Any failure just means "log in again".
  Future<void> restore() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final access = prefs.getString(_kAccess);
      final refresh = prefs.getString(_kRefresh);
      if (access != null && refresh != null) {
        _accessToken = access;
        _refreshToken = refresh;
        final ms = prefs.getInt(_kExpiry);
        _expiry = ms == null ? null : DateTime.fromMillisecondsSinceEpoch(ms);
        _passwordMode = prefs.getBool(_kPasswordMode) ?? false;
        _claims = _decode(access);

        final expiry = _expiry;
        if (expiry != null &&
            DateTime.now().isAfter(
              expiry.subtract(const Duration(seconds: 30)),
            )) {
          await _refresh().timeout(const Duration(seconds: 10));
        }
      }
    } catch (_) {
      logout(); // corrupted/expired session: start clean
    } finally {
      _ready = true;
      notifyListeners();
    }
  }

  Future<void> _persist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final access = _accessToken;
      final refresh = _refreshToken;
      if (access == null || refresh == null) return;
      await prefs.setString(_kAccess, access);
      await prefs.setString(_kRefresh, refresh);
      final expiry = _expiry;
      if (expiry == null) {
        await prefs.remove(_kExpiry);
      } else {
        await prefs.setInt(_kExpiry, expiry.millisecondsSinceEpoch);
      }
      await prefs.setBool(_kPasswordMode, _passwordMode);
    } catch (_) {
      // storage unavailable: the session just won't survive a restart
    }
  }

  Future<void> _wipe() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_kAccess);
      await prefs.remove(_kRefresh);
      await prefs.remove(_kExpiry);
      await prefs.remove(_kPasswordMode);
    } catch (_) {}
  }

  void logout() {
    _accessToken = null;
    _refreshToken = null;
    _expiry = null;
    _claims = {};
    _passwordMode = false;
    unawaited(_wipe());
    notifyListeners();
  }

  void _store(String? access, String? refresh, DateTime? expiry) {
    if (access == null) throw Exception('Aucun access token reçu');
    _accessToken = access;
    _refreshToken = refresh ?? _refreshToken;
    _expiry = expiry;
    _claims = _decode(access);
    unawaited(_persist());
    notifyListeners();
  }

  static Map<String, dynamic> _decode(String jwt) {
    final payload = jwt.split('.')[1];
    final json = utf8.decode(base64Url.decode(base64Url.normalize(payload)));
    return jsonDecode(json) as Map<String, dynamic>;
  }
}
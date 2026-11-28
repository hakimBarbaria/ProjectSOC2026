import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../services/auth_service.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  // Web TEST mode only: prefilled with the demo doctor account
  final TextEditingController _user = TextEditingController(
    text: 'dr.trabelsi',
  );
  final TextEditingController _pass = TextEditingController(text: 'medecin123');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _user.dispose();
    _pass.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (kIsWeb) {
        await AuthService.instance.loginWithPassword(
          _user.text.trim(),
          _pass.text,
        );
      } else {
        await AuthService.instance.login();
      }
    } on PlatformException catch (e) {
      if (mounted) {
        setState(
          () => _error =
              'Connexion annulée ou impossible.\n'
              'Vérifiez Keycloak (port 8180) et `adb reverse`.\n(${e.code})',
        );
      }
    } catch (e) {
      if (mounted)
        setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.monitor_heart,
                    size: 88,
                    color: theme.colorScheme.primary,
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Smart Healthcare',
                    style: theme.textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 4),
                  const Text('Hôpital connecté & suivi à domicile'),
                  const SizedBox(height: 32),
                  if (kIsWeb) ...[
                    TextField(
                      controller: _user,
                      decoration: const InputDecoration(
                        labelText: 'Utilisateur',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _pass,
                      obscureText: true,
                      onSubmitted: (_) => _busy ? null : _login(),
                      decoration: const InputDecoration(
                        labelText: 'Mot de passe',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],
                  FilledButton.icon(
                    onPressed: _busy ? null : _login,
                    icon: _busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.login),
                    label: Text(
                      kIsWeb
                          ? 'Se connecter (mode test web)'
                          : 'Se connecter avec Keycloak',
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    Text(
                      _error!,
                      textAlign: TextAlign.center,
                      style: TextStyle(color: theme.colorScheme.error),
                    ),
                  ],
                  const SizedBox(height: 32),
                  const Text(
                    'Comptes de démonstration\n'
                    'dr.trabelsi / medecin123  (médecin)\n'
                    'patient.benali / patient123  (patient)',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Colors.black54, fontSize: 12),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

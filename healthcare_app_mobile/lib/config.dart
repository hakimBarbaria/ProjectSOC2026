class AppConfig {
  /// API Gateway. With `adb reverse` (see the steps) localhost works on the emulator and on a USB phone.
  static const String gatewayUrl = String.fromEnvironment(
    'GATEWAY_URL',
    defaultValue: 'http://192.168.1.53:8080',
  );

  /// Must be EXACTLY the issuer written in the tokens (Keycloak KC_HOSTNAME) and configured in the gateway.
  static const String keycloakIssuer = String.fromEnvironment(
    'KEYCLOAK_ISSUER',
    defaultValue: 'http://192.168.1.53:8180/realms/healthcare',
  );

  static const String clientId = 'healthcare-mobile';

  /// Client used for the in-app login form (password grant / "Direct access grants" must be ON
  /// for this client in Keycloak). 'healthcare-web' already allows it; you can switch to
  /// clientId ('healthcare-mobile') after enabling Direct access grants on that client.
  static const String webClientId = 'healthcare-web';
  static const String passwordClientId = webClientId;

  /// Custom scheme registered in Keycloak AND in android/app/build.gradle.kts (appAuthRedirectScheme).
  static const String redirectUri =
      'tn.enicar.healthcare.mobile:/oauthredirect';
}

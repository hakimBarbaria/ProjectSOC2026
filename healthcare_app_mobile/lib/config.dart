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

  /// Web TEST mode only (password grant). Run web on port 5173 so Keycloak accepts the origin.
  static const String webClientId = 'healthcare-web';

  /// Custom scheme registered in Keycloak AND in android/app/build.gradle.kts (appAuthRedirectScheme).
  static const String redirectUri =
      'tn.enicar.healthcare.mobile:/oauthredirect';
}

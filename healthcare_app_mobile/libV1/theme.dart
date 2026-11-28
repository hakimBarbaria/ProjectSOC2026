import 'package:flutter/material.dart';

/// Design tokens of the app (medical blue-teal palette, neutral slate greys).
class AppColors {
  AppColors._();

  static const Color primary = Color(0xFF0B6E8A);
  static const Color primaryDark = Color(0xFF07485C);
  static const Color primarySoft = Color(0xFFE6F3F7);
  static const Color background = Color(0xFFF3F6F9);
  static const Color border = Color(0xFFE2E8F0);
  static const Color text = Color(0xFF1B2A3A);
  static const Color textMuted = Color(0xFF64748B);

  static const Color success = Color(0xFF15803D);
  static const Color warning = Color(0xFFD97706);
  static const Color orange = Color(0xFFEA580C);
  static const Color danger = Color(0xFFD92D20);
  static const Color info = Color(0xFF2563EB);
}

class AppText {
  AppText._();

  static const TextStyle h1 = TextStyle(
    fontSize: 26,
    fontWeight: FontWeight.w700,
    color: AppColors.text,
    letterSpacing: -0.3,
  );
  static const TextStyle h2 = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w700,
    color: AppColors.text,
  );
  static const TextStyle title = TextStyle(
    fontSize: 15.5,
    fontWeight: FontWeight.w600,
    color: AppColors.text,
  );
  static const TextStyle body = TextStyle(
    fontSize: 14,
    color: AppColors.text,
    height: 1.35,
  );
  static const TextStyle muted = TextStyle(
    fontSize: 13,
    color: AppColors.textMuted,
    height: 1.3,
  );
  static const TextStyle caption = TextStyle(
    fontSize: 12,
    color: AppColors.textMuted,
  );
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: AppColors.primary).copyWith(
    primary: AppColors.primary,
    onPrimary: Colors.white,
    surface: Colors.white,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AppColors.background,
  );
}

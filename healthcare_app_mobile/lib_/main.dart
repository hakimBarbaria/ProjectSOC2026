// import 'package:flutter/material.dart';

// import 'screens/home_screen.dart';
// import 'screens/login_screen.dart';
// import 'services/auth_service.dart';

// void main() => runApp(const HealthcareApp());

// class HealthcareApp extends StatelessWidget {
//   const HealthcareApp({super.key});

//   @override
//   Widget build(BuildContext context) => MaterialApp(
//     title: 'Smart Healthcare',
//     debugShowCheckedModeBanner: false,
//     theme: ThemeData(
//       colorSchemeSeed: const Color(0xFF0E7C86),
//       useMaterial3: true,
//     ),
//     // Switches between login and home as soon as the login state changes
//     home: ListenableBuilder(
//       listenable: AuthService.instance,
//       builder: (context, _) => AuthService.instance.isLoggedIn
//           ? const HomeScreen()
//           : const LoginScreen(),
//     ),
//   );
// }

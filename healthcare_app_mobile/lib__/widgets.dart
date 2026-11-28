import 'package:flutter/material.dart';

import 'services/api_client.dart';

Color prioriteColor(String? p) {
  switch (p) {
    case 'CRITIQUE':
    case 'CRITICAL':
      return Colors.red.shade700;
    case 'HAUTE':
    case 'HIGH':
      return Colors.deepOrange;
    case 'MOYENNE':
    case 'MEDIUM':
      return Colors.amber.shade800;
    default:
      return Colors.green.shade700;
  }
}

String _two(int n) => n.toString().padLeft(2, '0');

String fmtDateTime(Object? iso) {
  if (iso == null) return '-';
  final d = DateTime.tryParse(iso.toString());
  if (d == null) return iso.toString();
  final l = d.toLocal();
  return '${_two(l.day)}/${_two(l.month)}/${l.year} ${_two(l.hour)}:${_two(l.minute)}';
}

String fmtMs(Object? ms) {
  if (ms is! num) return '-';
  return fmtDateTime(
    DateTime.fromMillisecondsSinceEpoch(ms.toInt()).toIso8601String(),
  );
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.message, this.onRetry});
  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.error_outline, size: 48, color: Colors.redAccent),
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center),
          if (onRetry != null) ...[
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Réessayer'),
            ),
          ],
        ],
      ),
    ),
  );
}

/// Loading spinner / error with retry / content.
class FutureView<T> extends StatelessWidget {
  const FutureView({
    super.key,
    required this.future,
    required this.builder,
    required this.onRetry,
  });
  final Future<T> future;
  final Widget Function(BuildContext context, T data) builder;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => FutureBuilder<T>(
    future: future,
    builder: (context, snap) {
      if (snap.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snap.hasError) {
        return ErrorView(message: errorText(snap.error), onRetry: onRetry);
      }
      return builder(context, snap.data as T);
    },
  );
}

class Section extends StatelessWidget {
  const Section({super.key, required this.title, required this.children});
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.fromLTRB(12, 8, 12, 4),
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const Divider(),
          ...children,
        ],
      ),
    ),
  );
}

Widget kv(String label, Object? value) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 2),
  child: Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(
        width: 120,
        child: Text(label, style: const TextStyle(color: Colors.black54)),
      ),
      Expanded(child: Text(value?.toString() ?? '-')),
    ],
  ),
);

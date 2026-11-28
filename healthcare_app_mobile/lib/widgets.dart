import 'dart:async';

import 'package:flutter/material.dart';

import 'services/api_client.dart';
import 'theme.dart';

// ------------------------------------------------------------------ formatting helpers

Color prioriteColor(String? p) {
  switch (p) {
    case 'CRITIQUE':
    case 'CRITICAL':
      return AppColors.danger;
    case 'HAUTE':
    case 'HIGH':
      return AppColors.orange;
    case 'MOYENNE':
    case 'MEDIUM':
      return AppColors.warning;
    default:
      return AppColors.success;
  }
}

/// Works for alert priorities (BASSE..CRITIQUE) and risk levels (LOW..CRITICAL).
String niveauLabel(String? p) {
  switch (p) {
    case 'CRITIQUE':
    case 'CRITICAL':
      return 'Critique';
    case 'HAUTE':
    case 'HIGH':
      return 'Élevé';
    case 'MOYENNE':
    case 'MEDIUM':
      return 'Modéré';
    case 'BASSE':
    case 'LOW':
      return 'Faible';
    default:
      return p ?? '-';
  }
}

/// CRISE_CARDIAQUE -> "Crise cardiaque"
String humanize(Object? v) {
  final s = (v ?? '').toString().replaceAll('_', ' ').trim().toLowerCase();
  if (s.isEmpty) return '-';
  return s[0].toUpperCase() + s.substring(1);
}

const List<String> _mois = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

String _two(int n) => n.toString().padLeft(2, '0');

DateTime? _parse(Object? iso) {
  if (iso == null) return null;
  return DateTime.tryParse(iso.toString())?.toLocal();
}

String fmtDateTime(Object? iso) {
  final d = _parse(iso);
  if (d == null) return iso?.toString() ?? '-';
  return '${d.day} ${_mois[d.month - 1]} ${d.year} à ${_two(d.hour)}:${_two(d.minute)}';
}

String fmtDate(Object? iso) {
  final d = _parse(iso);
  if (d == null) return iso?.toString() ?? '-';
  return '${d.day} ${_mois[d.month - 1]} ${d.year}';
}

String fmtMs(Object? ms) {
  if (ms is! num) return '-';
  return fmtDateTime(
    DateTime.fromMillisecondsSinceEpoch(ms.toInt()).toIso8601String(),
  );
}

String initials(Object? first, Object? last) {
  final a = (first ?? '').toString();
  final b = (last ?? '').toString();
  return '${a.isNotEmpty ? a[0] : ''}${b.isNotEmpty ? b[0] : ''}'.toUpperCase();
}

String initialsOf(String fullName) {
  final parts = fullName
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first[0].toUpperCase();
  return (parts.first[0] + parts.last[0]).toUpperCase();
}

// ------------------------------------------------------------------ app bars

AppBar styledAppBar({
  required Widget title,
  List<Widget>? actions,
  double? titleSpacing,
}) => AppBar(
  title: title,
  actions: actions,
  titleSpacing: titleSpacing,
  backgroundColor: Colors.white,
  foregroundColor: AppColors.text,
  elevation: 0,
  scrolledUnderElevation: 0,
  surfaceTintColor: Colors.transparent,
  bottom: const PreferredSize(
    preferredSize: Size.fromHeight(1),
    child: Divider(height: 1, color: AppColors.border),
  ),
);

AppBar simpleAppBar(String title) =>
    styledAppBar(title: Text(title, style: AppText.h2));

// ------------------------------------------------------------------ building blocks

class AppCard extends StatelessWidget {
  const AppCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.margin = const EdgeInsets.fromLTRB(16, 6, 16, 6),
    this.onTap,
    this.accent,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;
  final VoidCallback? onTap;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final content = Padding(padding: padding, child: child);
    final bar = accent;
    return Container(
      margin: margin,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          // The colored bar is a positioned layer over the card: no IntrinsicHeight,
          // so no rounding overflow when the text wraps.
          child: bar == null
              ? content
              : Stack(
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(left: 4),
                      child: content,
                    ),
                    Positioned(
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: 4,
                      child: ColoredBox(color: bar),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}

class Pill extends StatelessWidget {
  const Pill(
    this.label, {
    super.key,
    this.color = AppColors.primary,
    this.icon,
  });

  final String label;
  final Color color;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
    decoration: BoxDecoration(
      color: color.withAlpha(30),
      borderRadius: BorderRadius.circular(99),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[
          Icon(icon, size: 12, color: color),
          const SizedBox(width: 5),
        ],
        Text(
          label,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w700,
            color: color,
          ),
        ),
      ],
    ),
  );
}

class IconBadge extends StatelessWidget {
  const IconBadge(
    this.icon, {
    super.key,
    this.color = AppColors.primary,
    this.size = 34,
  });

  final IconData icon;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: color.withAlpha(26),
      borderRadius: BorderRadius.circular(10),
    ),
    child: Icon(icon, size: size * 0.55, color: color),
  );
}

class Avatar extends StatelessWidget {
  const Avatar(
    this.text, {
    super.key,
    this.color = AppColors.primary,
    this.size = 44,
  });

  final String text;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: color.withAlpha(30),
      shape: BoxShape.circle,
    ),
    child: Text(
      text,
      style: TextStyle(
        fontWeight: FontWeight.w700,
        color: color,
        fontSize: size * 0.36,
      ),
    ),
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 16, 20, 4),
    child: Text(
      text.toUpperCase(),
      style: const TextStyle(
        fontSize: 11.5,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.9,
        color: AppColors.textMuted,
      ),
    ),
  );
}

class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    required this.title,
    required this.icon,
    required this.children,
    this.trailing,
  });

  final String title;
  final IconData icon;
  final List<Widget> children;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => AppCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            IconBadge(icon),
            const SizedBox(width: 10),
            Expanded(child: Text(title, style: AppText.title)),
            if (trailing != null) trailing!,
          ],
        ),
        const SizedBox(height: 12),
        ...children,
      ],
    ),
  );
}

class InfoRow extends StatelessWidget {
  const InfoRow(this.label, this.value, {super.key});

  final String label;
  final Object? value;

  @override
  Widget build(BuildContext context) {
    final text = (value == null || value.toString().isEmpty)
        ? '-'
        : value.toString();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 118, child: Text(label, style: AppText.muted)),
          Expanded(
            child: Text(
              text,
              style: AppText.body.copyWith(fontWeight: FontWeight.w500),
            ),
          ),
        ],
      ),
    );
  }
}

class StatTile extends StatelessWidget {
  const StatTile({
    super.key,
    required this.label,
    required this.value,
    required this.color,
  });

  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    decoration: BoxDecoration(
      color: color.withAlpha(20),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value,
          style: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.w800,
            color: color,
            height: 1.1,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
        ),
      ],
    ),
  );
}

/// One vital sign (heart rate, SpO2...) with a status color.
class MetricTile extends StatelessWidget {
  const MetricTile({
    super.key,
    required this.icon,
    required this.label,
    required this.value,
    this.unit = '',
    this.color = AppColors.primary,
  });

  final IconData icon;
  final String label;
  final String value;
  final String unit;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: color.withAlpha(16),
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: color.withAlpha(60)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(icon, size: 16, color: color),
            const SizedBox(width: 6),
            Expanded(child: Text(label, style: AppText.caption)),
          ],
        ),
        const SizedBox(height: 8),
        Text.rich(
          TextSpan(
            text: value,
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              color: color,
            ),
            children: [
              TextSpan(
                text: unit.isEmpty ? '' : ' $unit',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

/// Calendar-style date block (month, day, time).
class DateBlock extends StatelessWidget {
  const DateBlock(this.iso, {super.key, this.color = AppColors.primary});

  final Object? iso;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final d = _parse(iso);
    return Container(
      width: 56,
      padding: const EdgeInsets.symmetric(vertical: 8),
      decoration: BoxDecoration(
        color: color.withAlpha(24),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            d == null ? '-' : _mois[d.month - 1].toUpperCase(),
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: color,
              letterSpacing: 0.6,
            ),
          ),
          Text(
            d == null ? '' : '${d.day}',
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w800,
              color: color,
              height: 1.1,
            ),
          ),
          Text(
            d == null ? '' : '${_two(d.hour)}:${_two(d.minute)}',
            style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
          ),
        ],
      ),
    );
  }
}

/// Vertical timeline entry (workflow steps, care history).
class TimelineTile extends StatelessWidget {
  const TimelineTile({
    super.key,
    required this.title,
    required this.color,
    required this.icon,
    this.subtitle,
    this.trailing,
    this.isLast = false,
  });

  final String title;
  final String? subtitle;
  final Color color;
  final IconData icon;
  final Widget? trailing;
  final bool isLast;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 28),
        child: Padding(
          padding: EdgeInsets.only(left: 42, bottom: isLast ? 0 : 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.text,
                      ),
                    ),
                  ),
                  if (trailing != null) trailing!,
                ],
              ),
              if (subtitle != null)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(subtitle!, style: AppText.muted),
                ),
            ],
          ),
        ),
      ),
      if (!isLast)
        const Positioned(
          left: 13,
          top: 30,
          bottom: 0,
          width: 2,
          child: ColoredBox(color: AppColors.border),
        ),
      Positioned(
        left: 0,
        top: 0,
        child: Container(
          width: 28,
          height: 28,
          decoration: BoxDecoration(
            color: color.withAlpha(30),
            shape: BoxShape.circle,
          ),
          child: Icon(icon, size: 16, color: color),
        ),
      ),
    ],
  );
}

// ------------------------------------------------------------------ states

class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
  });

  final IconData icon;
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 72,
            height: 72,
            decoration: const BoxDecoration(
              color: AppColors.primarySoft,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 34, color: AppColors.primary),
          ),
          const SizedBox(height: 16),
          Text(title, style: AppText.title, textAlign: TextAlign.center),
          if (subtitle != null) ...[
            const SizedBox(height: 6),
            Text(subtitle!, style: AppText.muted, textAlign: TextAlign.center),
          ],
        ],
      ),
    ),
  );
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 72,
            height: 72,
            decoration: BoxDecoration(
              color: AppColors.danger.withAlpha(24),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.cloud_off_rounded,
              size: 34,
              color: AppColors.danger,
            ),
          ),
          const SizedBox(height: 16),
          Text(message, style: AppText.body, textAlign: TextAlign.center),
          if (onRetry != null) ...[
            const SizedBox(height: 16),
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

/// Loads data and keeps it fresh.
/// - silent auto-refresh every [interval]: the old data stays on screen (no spinner flash)
/// - `refresh` is handed to the builder: call it after an action (booking, cancel...)
///   and use it for pull-to-refresh
class LiveData<T> extends StatefulWidget {
  const LiveData({
    super.key,
    required this.load,
    required this.builder,
    this.interval,
  });

  final Future<T> Function() load;
  final Widget Function(
    BuildContext context,
    T data,
    Future<void> Function() refresh,
  )
  builder;
  final Duration? interval;

  @override
  State<LiveData<T>> createState() => _LiveDataState<T>();
}

class _LiveDataState<T> extends State<LiveData<T>> {
  T? _data;
  bool _hasData = false;
  Object? _error;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _fetch();
    final every = widget.interval;
    if (every != null) _timer = Timer.periodic(every, (_) => _fetch());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _fetch() async {
    try {
      final d = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = d;
        _hasData = true;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e); // previous data (if any) stays visible
    }
  }

  void _retry() {
    setState(() => _error = null);
    _fetch();
  }

  @override
  Widget build(BuildContext context) {
    if (_hasData) return widget.builder(context, _data as T, _fetch);
    if (_error != null)
      return ErrorView(message: errorText(_error), onRetry: _retry);
    return const Center(child: CircularProgressIndicator());
  }
}

/// Rounded white search/input decoration used across the app.
InputDecoration fieldDecoration({
  String? label,
  String? hint,
  IconData? icon,
  Widget? suffix,
}) {
  OutlineInputBorder border(Color c, [double w = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: BorderSide(color: c, width: w),
  );
  return InputDecoration(
    labelText: label,
    hintText: hint,
    prefixIcon: icon == null ? null : Icon(icon, size: 20),
    suffixIcon: suffix,
    filled: true,
    fillColor: Colors.white,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    border: border(AppColors.border),
    enabledBorder: border(AppColors.border),
    focusedBorder: border(AppColors.primary, 1.6),
  );
}

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// UniConnect theme — blue and gold university palette.
class AppTheme {
  AppTheme._();

  static const Color primary = Color(0xFF1C0ED7);
  static const Color primaryLight = Color(0xFF5145EA);
  static const Color primaryDark = Color(0xFF100778);
  static const Color accent = Color(0xFFF7BC08);
  static const Color background = Color(0xFFF6F7FF);
  static const Color surface = Colors.white;
  static const Color textPrimary = Color(0xFF171B3B);
  static const Color textSecondary = Color(0xFF68708E);
  static const Color border = Color(0xFFE5E7F3);

  static ThemeData get light => ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: background,
        colorScheme: ColorScheme.fromSeed(
          seedColor: primary,
          primary: primary,
          secondary: accent,
          surface: surface,
          background: background,
        ),
        textTheme: GoogleFonts.interTextTheme().copyWith(
          headlineLarge: GoogleFonts.inter(
            fontWeight: FontWeight.w700,
            color: textPrimary,
            fontSize: 28,
          ),
          headlineMedium: GoogleFonts.inter(
            fontWeight: FontWeight.w700,
            color: textPrimary,
            fontSize: 22,
          ),
          titleLarge: GoogleFonts.inter(
            fontWeight: FontWeight.w600,
            color: textPrimary,
            fontSize: 18,
          ),
          bodyLarge: GoogleFonts.inter(color: textPrimary, fontSize: 15),
          bodyMedium: GoogleFonts.inter(color: textPrimary, fontSize: 14),
          bodySmall: GoogleFonts.inter(color: textSecondary, fontSize: 12),
        ),
        appBarTheme: AppBarTheme(
          backgroundColor: surface,
          foregroundColor: textPrimary,
          elevation: 0,
          centerTitle: false,
          titleTextStyle: GoogleFonts.inter(
            fontWeight: FontWeight.w600,
            color: textPrimary,
            fontSize: 18,
          ),
        ),
        cardTheme: CardThemeData(
          color: surface,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(color: border),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: background,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(color: border),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(color: border),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: primary, width: 1.5),
          ),
          contentPadding:
              const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        ),
        elevatedButtonTheme: ElevatedButtonThemeData(
          style: ElevatedButton.styleFrom(
            backgroundColor: primary,
            foregroundColor: Colors.white,
            elevation: 0,
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            textStyle:
                GoogleFonts.inter(fontWeight: FontWeight.w600, fontSize: 15),
          ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            foregroundColor: primary,
            side: const BorderSide(color: primary),
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          ),
        ),
        bottomNavigationBarTheme: const BottomNavigationBarThemeData(
          backgroundColor: Colors.white,
          selectedItemColor: primary,
          unselectedItemColor: textSecondary,
          type: BottomNavigationBarType.fixed,
          elevation: 8,
        ),
      );
}

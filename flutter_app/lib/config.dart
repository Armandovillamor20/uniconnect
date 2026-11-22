/// App-wide configuration for UniConnect mobile app.
///
/// IMPORTANT: change [baseUrl] to point to your running backend.
/// - When testing on an Android emulator, use `http://10.0.2.2:3000`
///   (the emulator's alias for the host machine's localhost).
/// - When testing on a physical device, use your machine's LAN IP,
///   e.g. `http://192.168.1.100:3000`.
/// - For production, deploy the Next.js backend to a public URL.
class AppConfig {
  AppConfig._();

  /// Base URL of the UniConnect backend (the Next.js admin/API server).
  static const String baseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://localhost:3000');

  /// App display name.
  static const String appName = 'UniConnect';

  /// University name shown on the splash/login screens.
  static const String universityName = 'University';
}

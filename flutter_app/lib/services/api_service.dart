import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config.dart';
import '../models/models.dart';

/// Centralized API client for UniConnect backend.
///
/// All endpoints map to the Next.js API routes defined in the
/// `src/app/api/*` directory of the backend project.
class ApiService {
  static const String _tokenKey = 'uniconnect_token';

  static String _url(String path) => '${AppConfig.baseUrl}$path';

  static Future<String?> getToken() async {
    final sp = await SharedPreferences.getInstance();
    return sp.getString(_tokenKey);
  }

  static Future<void> saveToken(String token) async {
    final sp = await SharedPreferences.getInstance();
    await sp.setString(_tokenKey, token);
  }

  static Future<void> clearToken() async {
    final sp = await SharedPreferences.getInstance();
    final token = sp.getString(_tokenKey);
    final res = await http.post(Uri.parse(_url('/api/auth/logout')), headers: _headers(token));
    if (res.statusCode != 200) throw Exception('Sign-out failed. Please try again.');
    await sp.remove(_tokenKey);
  }

  static Map<String, String> _headers([String? token]) => {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  // ============== AUTH ==============

  static Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await http.post(
      Uri.parse(_url('/api/auth/login')),
      headers: _headers(),
      body: jsonEncode({'email': email, 'password': password}),
    );
    final body = jsonDecode(res.body);
    if (res.statusCode != 200) throw Exception(body['error'] ?? 'Login failed');
    await saveToken(body['token']);
    return body;
  }

  static Future<Map<String, dynamic>> register(Map<String, dynamic> data) async {
    final res = await http.post(
      Uri.parse(_url('/api/auth/register')),
      headers: _headers(),
      body: jsonEncode(data),
    );
    final body = jsonDecode(res.body);
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception(body['error'] ?? 'Registration failed');
    }
    await saveToken(body['token']);
    return body;
  }

  static Future<User> me() async {
    final token = await getToken();
    final res = await http.get(Uri.parse(_url('/api/me')), headers: _headers(token));
    if (res.statusCode != 200) throw Exception('Unauthorized');
    final body = jsonDecode(res.body);
    return User.fromJson(body['user']);
  }

  static Future<Map<String, dynamic>> registrationProof({Uint8List? jpeg}) async {
    final uri = Uri.parse(_url('/api/student/registration-proof'));
    final headers = _headers(await getToken());
    final response = jpeg == null
        ? await http.get(uri, headers: headers)
        : await http.put(uri, headers: {...headers, 'Content-Type': 'image/jpeg'}, body: jpeg);
    if (response.statusCode != 200) {
      String message = 'Could not access COR verification. Please try again.';
      try {
        final data = jsonDecode(response.body);
        if (data['error'] is String) message = data['error'];
      } catch (_) {}
      throw Exception(message);
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  // ============== ANNOUNCEMENTS ==============

  static Future<List<Announcement>> getAnnouncements({String? category, String? search}) async {
    final token = await getToken();
    final params = <String>[];
    if (category != null) params.add('category=$category');
    if (search != null && search.isNotEmpty) params.add('search=${Uri.encodeQueryComponent(search)}');
    final q = params.isEmpty ? '' : '?${params.join('&')}';
    final res = await http.get(
      Uri.parse(_url('/api/announcements$q')),
      headers: _headers(token),
    );
    if (res.statusCode != 200) throw Exception('Failed to load announcements');
    final body = jsonDecode(res.body);
    return (body['announcements'] as List)
        .map((e) => Announcement.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<Announcement> getAnnouncement(String id) async {
    final token = await getToken();
    final res = await http.get(
      Uri.parse(_url('/api/announcements/$id')),
      headers: _headers(token),
    );
    if (res.statusCode != 200) throw Exception('Failed to load announcement');
    final body = jsonDecode(res.body);
    return Announcement.fromJson(body['announcement']);
  }

  static Future<void> recordView(String id) async {
    final token = await getToken();
    await http.post(
      Uri.parse(_url('/api/announcements/$id/view')),
      headers: _headers(token),
    );
  }

  // ============== FEEDBACK ==============

  static Future<List<Feedback>> getFeedback(String announcementId) async {
    final token = await getToken();
    final res = await http.get(
      Uri.parse(_url('/api/announcements/$announcementId/feedback')),
      headers: _headers(token),
    );
    if (res.statusCode != 200) throw Exception('Failed to load feedback');
    final body = jsonDecode(res.body);
    return (body['feedbacks'] as List)
        .map((e) => Feedback.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<Feedback> postFeedback(
    String announcementId, {
    required String type,
    String? reaction,
    String? comment,
  }) async {
    final token = await getToken();
    final res = await http.post(
      Uri.parse(_url('/api/announcements/$announcementId/feedback')),
      headers: _headers(token),
      body: jsonEncode({
        'type': type,
        if (reaction != null) 'reaction': reaction,
        if (comment != null) 'comment': comment,
      }),
    );
    if (res.statusCode != 200 && res.statusCode != 201) {
      var message = 'Failed to submit feedback';
      try {
        final body = jsonDecode(res.body);
        if (body is Map && body['error'] is String) message = body['error'];
      } catch (_) {}
      throw Exception(message);
    }
    final body = jsonDecode(res.body);
    return Feedback.fromJson(body['feedback']);
  }

  static Future<List<Map<String, dynamic>>> inbox() async {
    final res = await http.get(Uri.parse(_url('/api/notifications')), headers: _headers(await getToken()));
    if (res.statusCode != 200) throw Exception('Could not load notifications');
    return (jsonDecode(res.body)['notifications'] as List).cast<Map<String, dynamic>>();
  }

  static Future<void> markRead(int id) async {
    final res = await http.patch(Uri.parse(_url('/api/notifications')), headers: _headers(await getToken()), body: jsonEncode({'id': id}));
    if (res.statusCode != 200) throw Exception('Could not update notification');
  }

  // ============== CATEGORIES ==============

  static Future<List<Category>> getCategories() async {
    final res = await http.get(Uri.parse(_url('/api/categories')));
    if (res.statusCode != 200) throw Exception('Failed to load categories');
    final body = jsonDecode(res.body);
    return (body['categories'] as List)
        .map((e) => Category.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  // ============== FAQ CHATBOT ==============

  static Future<Map<String, dynamic>> askFaq(String question, {String? sessionId}) async {
    final token = await getToken();
    final res = await http.post(
      Uri.parse(_url('/api/faq')),
      headers: _headers(token),
      body: jsonEncode({'question': question, if (sessionId != null) 'sessionId': sessionId}),
    );
    if (res.statusCode != 200) {
      String message = 'Chatbot request failed (HTTP ${res.statusCode})';
      try {
        final body = jsonDecode(res.body);
        if (body is Map && body['error'] is String) message = body['error'];
      } catch (_) {}
      throw Exception(message);
    }
    return jsonDecode(res.body);
  }
}

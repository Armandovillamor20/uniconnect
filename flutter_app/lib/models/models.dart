/// Data models for UniConnect.
library;

class User {
  final String id;
  final String email;
  final String name;
  final String role;
  final bool verified;
  final String? studentId;
  final String? program;
  final String? yearLevel;
  final String? department;
  final String? officeName;

  User({
    required this.id,
    required this.email,
    required this.name,
    required this.role,
    this.verified = false,
    this.studentId,
    this.program,
    this.yearLevel,
    this.department,
    this.officeName,
  });

  factory User.fromJson(Map<String, dynamic> j) => User(
        id: j['id'].toString(),
        email: (j['email'] as String?) ?? '', // Feedback API returns partial user data
        name: j['name'] as String,
        role: (j['role'] as String?) ?? '', // May be absent in comment author data
        verified: j['verified'] == true,
        studentId: j['studentId'] as String?,
        program: j['program'] as String?,
        yearLevel: j['yearLevel'] as String?,
        department: j['department'] as String?,
        officeName: j['officeName'] as String?,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'email': email,
        'name': name,
        'role': role,
        'verified': verified,
        'studentId': studentId,
        'program': program,
        'yearLevel': yearLevel,
        'department': department,
        'officeName': officeName,
      };

  bool get isStudent => role == 'STUDENT';
}

class Category {
  final String id;
  final String name;
  final String color;

  Category({required this.id, required this.name, required this.color});

  factory Category.fromJson(Map<String, dynamic> j) => Category(
        id: j['id'].toString(),
        name: j['name'] as String,
        color: (j['color'] as String?) ?? '#0f766e',
      );
}

class Announcement {
  final String id;
  final String title;
  final String content;
  final String? aiSummary;
  final String? aiKeywords;
  final String? aiCategorySuggestion;
  final String? targetPrograms;
  final String? targetYearLevels;
  final String? targetDepartments;
  final String status;
  final DateTime? scheduledAt;
  final DateTime? publishedAt;
  final String publishingOffice;
  final bool isVerified;
  final DateTime createdAt;
  final Category? category;
  final String? sourceDocumentUrl;
  final String? documentName;
  final String? documentText;
  final int viewCount;
  final int feedbackCount;
  List<Feedback> feedbacks;

  Announcement({
    required this.id,
    required this.title,
    required this.content,
    this.aiSummary,
    this.aiKeywords,
    this.aiCategorySuggestion,
    this.targetPrograms,
    this.targetYearLevels,
    this.targetDepartments,
    required this.status,
    this.scheduledAt,
    this.publishedAt,
    required this.publishingOffice,
    required this.isVerified,
    required this.createdAt,
    this.category,
    this.sourceDocumentUrl,
    this.documentName,
    this.documentText,
    this.viewCount = 0,
    this.feedbackCount = 0,
    this.feedbacks = const [],
  });

  factory Announcement.fromJson(Map<String, dynamic> j) {
    final count = j['_count'] as Map<String, dynamic>?;
    return Announcement(
      id: j['id'].toString(),
      title: j['title'] as String,
      content: j['content'] as String,
      aiSummary: j['aiSummary'] as String?,
      aiKeywords: j['aiKeywords'] as String?,
      aiCategorySuggestion: j['aiCategorySuggestion'] as String?,
      targetPrograms: j['targetPrograms'] as String?,
      targetYearLevels: j['targetYearLevels'] as String?,
      targetDepartments: j['targetDepartments'] as String?,
      status: j['status'] as String,
      scheduledAt: j['scheduledAt'] != null ? DateTime.parse(j['scheduledAt']) : null,
      publishedAt: j['publishedAt'] != null ? DateTime.parse(j['publishedAt']) : null,
      publishingOffice: j['publishingOffice'] as String,
      isVerified: (j['isVerified'] as bool?) ?? true,
      createdAt: DateTime.parse(j['createdAt']),
      category: j['category'] != null ? Category.fromJson(j['category']) : null,
      sourceDocumentUrl: j['sourceDocumentUrl'] as String?,
      documentName: j['document']?['fileName'] as String?,
      documentText: j['document']?['extractedText'] as String?,
      viewCount: count?['views'] as int? ?? 0,
      feedbackCount: count?['feedbacks'] as int? ?? 0,
      feedbacks: (j['feedbacks'] as List<dynamic>?)
              ?.map((e) => Feedback.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
    );
  }

  List<String> get keywords =>
      aiKeywords?.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty).toList() ?? [];
}

class Feedback {
  final String id;
  final String type; // COMMENT | REACTION
  final String? reaction;
  final String? comment;
  final String? sentiment;
  final DateTime createdAt;
  final User user;

  Feedback({
    required this.id,
    required this.type,
    this.reaction,
    this.comment,
    this.sentiment,
    required this.createdAt,
    required this.user,
  });

  factory Feedback.fromJson(Map<String, dynamic> j) => Feedback(
        id: j['id'].toString(),
        type: j['type'] as String,
        reaction: j['reaction'] as String?,
        comment: j['comment'] as String?,
        sentiment: j['sentiment'] as String?,
        createdAt: DateTime.parse(j['createdAt']),
        user: User.fromJson(j['user'] as Map<String, dynamic>),
      );
}

class ChatMessage {
  final String role; // user | assistant
  final String content;
  final List<String>? sources;
  final List<Map<String, dynamic>> citations;
  final bool redirected;

  ChatMessage({
    required this.role,
    required this.content,
    this.sources,
    this.citations = const [],
    this.redirected = false,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> j) => ChatMessage(
        role: j['role'] as String,
        content: j['content'] as String,
        sources: (j['sources'] as List<dynamic>?)?.cast<String>(),
        redirected: (j['redirected'] as bool?) ?? false,
      );
}

class FaqSession {
  final String id;
  final String title;
  final DateTime updatedAt;
  final List<ChatMessage> messages;

  FaqSession({
    required this.id,
    required this.title,
    required this.updatedAt,
    required this.messages,
  });
}

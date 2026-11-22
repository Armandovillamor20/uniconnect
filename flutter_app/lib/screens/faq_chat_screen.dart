import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/theme.dart';
import 'announcement_detail_screen.dart';

/// UniBot — Document-based FAQ Chatbot screen.
/// Asks questions against official university documents via the backend.
class FaqChatScreen extends StatefulWidget {
  final User user;
  const FaqChatScreen({super.key, required this.user});

  @override
  State<FaqChatScreen> createState() => _FaqChatScreenState();
}

class _FaqChatScreenState extends State<FaqChatScreen> {
  final _messages = <ChatMessage>[];
  final _ctrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  String? _sessionId;
  bool _sending = false;

  Future<void> _send() async {
    final q = _ctrl.text.trim();
    if (q.isEmpty || _sending) return;
    setState(() {
      _messages.add(ChatMessage(role: 'user', content: q));
      _sending = true;
    });
    _ctrl.clear();
    _scrollToBottom();

    try {
      final res = await ApiService.askFaq(q, sessionId: _sessionId);
      if (!mounted) return;
      _sessionId = res['sessionId']?.toString();
      setState(() {
        _messages.add(ChatMessage(
          role: 'assistant',
          content: (res['answer'] ?? 'No response received.').toString(),
          sources: (res['sources'] as List?)?.cast<String>(),
          citations: (res['citations'] as List? ?? []).cast<Map<String, dynamic>>(),
          redirected: res['redirected'] == true,
        ));
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _messages.removeLast();
      });
      if (_ctrl.text.isEmpty) _ctrl.text = q;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) {
        setState(() => _sending = false);
        _scrollToBottom();
      }
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              width: 32, height: 32,
              decoration: BoxDecoration(
                color: AppTheme.primary, borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.smart_toy, color: Colors.white, size: 18),
            ),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('UniBot', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                Text('Document-based FAQ',
                    style: TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
              ],
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: _messages.isEmpty
                ? _emptyState()
                : ListView.builder(
                    controller: _scrollCtrl,
                    padding: const EdgeInsets.all(16),
                    itemCount: _messages.length,
                    itemBuilder: (_, i) => _bubble(_messages[i]),
                  ),
          ),
          if (_sending)
            const Padding(
              padding: EdgeInsets.only(bottom: 8),
              child: SizedBox(
                height: 16, width: 16,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
            ),
          _inputBar(),
        ],
      ),
    );
  }

  Widget _emptyState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 64, height: 64,
              decoration: BoxDecoration(
                color: AppTheme.primary.withOpacity(0.1),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Icon(Icons.smart_toy, color: AppTheme.primary, size: 32),
            ),
            const SizedBox(height: 16),
            Text('Ask UniBot', style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 6),
            Text(
              'I answer questions using official university documents. Try asking about enrollment, schedules, requirements, or deadlines.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textSecondary),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8, runSpacing: 8,
              alignment: WrapAlignment.center,
              children: [
                _suggestion('When is enrollment?'),
                _suggestion('What are the graduation requirements?'),
                _suggestion('How do I apply for a scholarship?'),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _suggestion(String text) {
    return ActionChip(
      label: Text(text),
      onPressed: () {
        _ctrl.text = text;
        _send();
      },
    );
  }

  Widget _bubble(ChatMessage m) {
    final isUser = m.role == 'user';
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(12),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.of(context).size.width * 0.82,
        ),
        decoration: BoxDecoration(
          color: isUser ? AppTheme.primary : Colors.white,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(12),
            topRight: const Radius.circular(12),
            bottomLeft: Radius.circular(isUser ? 12 : 4),
            bottomRight: Radius.circular(isUser ? 4 : 12),
          ),
          border: isUser ? null : Border.all(color: AppTheme.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            MarkdownBody(
              data: m.content,
              styleSheet: MarkdownStyleSheet(
                p: TextStyle(
                  color: isUser ? Colors.white : AppTheme.textPrimary,
                  fontSize: 14,
                  height: 1.4,
                ),
              ),
            ),
            if (m.redirected) ...[
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.amber.withOpacity(0.2),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.info_outline, size: 12, color: Colors.amber[800]),
                    const SizedBox(width: 4),
                    Text(
                      'Redirected — contact office for details',
                      style: TextStyle(fontSize: 10, color: Colors.amber[800]),
                    ),
                  ],
                ),
              ),
            ],
            if (m.citations.isNotEmpty) ...m.citations.map((citation) => ExpansionTile(
              title: Text(citation['label'].toString()), children: [
                SelectableText(citation['excerpt'].toString()),
                TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) =>
                  AnnouncementDetailScreen(announcementId: citation['announcementId'].toString()))),
                  child: const Text('Open announcement')),
              ],
            )) else if (m.sources != null && m.sources!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Sources: ${m.sources!.join(", ")}',
                style: TextStyle(
                  fontSize: 10,
                  color: isUser ? Colors.white70 : AppTheme.textSecondary,
                  fontStyle: FontStyle.italic,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _inputBar() {
    return SafeArea(
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: AppTheme.border)),
        ),
        child: Row(
          children: [
            Expanded(
              child: TextField(
                controller: _ctrl,
                enabled: !_sending,
                decoration: const InputDecoration(
                  hintText: 'Ask about announcements, requirements, deadlines...',
                  isDense: true,
                  border: OutlineInputBorder(),
                ),
                onSubmitted: (_) => _send(),
              ),
            ),
            const SizedBox(width: 8),
            IconButton(
              onPressed: _sending ? null : _send,
              icon: const Icon(Icons.send),
              color: AppTheme.primary,
            ),
          ],
        ),
      ),
    );
  }
}

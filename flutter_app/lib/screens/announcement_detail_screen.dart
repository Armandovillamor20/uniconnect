import 'package:flutter/material.dart' hide Feedback;
import 'package:timeago/timeago.dart' as timeago;
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/theme.dart';

class AnnouncementDetailScreen extends StatefulWidget {
  final String announcementId;
  const AnnouncementDetailScreen({super.key, required this.announcementId});

  @override
  State<AnnouncementDetailScreen> createState() =>
      _AnnouncementDetailScreenState();
}

class _AnnouncementDetailScreenState extends State<AnnouncementDetailScreen> {
  Announcement? _announcement;
  List<Feedback> _feedbacks = [];
  bool _loading = true;
  bool _canInteract = false;
  bool _showFullContent = false;
  bool _submittingComment = false;
  bool _submittingReaction = false;
  String? _myReaction;
  final _commentCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final a = await ApiService.getAnnouncement(widget.announcementId);
      final f = await ApiService.getFeedback(widget.announcementId);
      final currentUser = await ApiService.me();
      if (!mounted) return;
      setState(() {
        _announcement = a;
        _feedbacks = f;
        _canInteract = !currentUser.isStudent || currentUser.verified;
        _myReaction = null;
        for (final feedback in f) {
          if (feedback.type == 'REACTION' && feedback.user.id == currentUser.id) {
            _myReaction = feedback.reaction;
            break;
          }
        }
        _loading = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() => _loading = false);
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _react(String reaction) async {
    if (_submittingReaction || _myReaction == reaction) return;
    setState(() => _submittingReaction = true);
    try {
      await ApiService.postFeedback(widget.announcementId,
          type: 'REACTION', reaction: reaction);
      if (!mounted) return;
      await _load();
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _submittingReaction = false);
    }
  }

  Future<void> _comment() async {
    final text = _commentCtrl.text.trim();
    if (text.isEmpty || _submittingComment) return;
    setState(() { _submittingComment = true; });
    try {
      await ApiService.postFeedback(widget.announcementId,
          type: 'COMMENT', comment: text);
      if (!mounted) return;
      _commentCtrl.clear();
      await _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() { _submittingComment = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading)
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final a = _announcement;
    if (a == null)
      return const Scaffold(body: Center(child: Text('Not found')));

    return Scaffold(
      appBar: AppBar(title: const Text('Announcement')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Header
          if (a.category != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: _hex(a.category!.color).withOpacity(0.12),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(
                a.category!.name,
                style: TextStyle(
                    color: _hex(a.category!.color),
                    fontWeight: FontWeight.w600),
              ),
            ),
          const SizedBox(height: 12),
          Text(a.title, style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 8),
          Row(
            children: [
              const Icon(Icons.verified, size: 14, color: Colors.green),
              const SizedBox(width: 4),
              Text(a.publishingOffice,
                  style: const TextStyle(fontWeight: FontWeight.w500)),
              const SizedBox(width: 8),
              Text('· ${timeago.format(a.createdAt)}',
                  style:
                      TextStyle(color: AppTheme.textSecondary, fontSize: 12)),
            ],
          ),
          const SizedBox(height: 16),

          if (a.documentName != null)
            ExpansionTile(title: Text(a.documentName!), subtitle: const Text('Official source document'),
              children: [Padding(padding: const EdgeInsets.all(12), child: SelectableText(a.documentText ?? 'Text is unavailable for this attachment. Contact the publishing office.'))]),
          // AI Summary
          if (a.aiSummary != null) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTheme.primary.withOpacity(0.06),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppTheme.primary.withOpacity(0.2)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(Icons.auto_awesome,
                          size: 16, color: AppTheme.primary),
                      const SizedBox(width: 6),
                      Text(
                        'AI Student-Friendly Summary',
                        style: TextStyle(
                          color: AppTheme.primary,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(a.aiSummary!,
                      style: const TextStyle(fontSize: 14, height: 1.5)),
                  if (a.keywords.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: a.keywords
                          .map((k) => Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(6),
                                  border: Border.all(color: AppTheme.border),
                                ),
                                child: Text(k,
                                    style: const TextStyle(fontSize: 11)),
                              ))
                          .toList(),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 16),
          ],

          // Full content
          Text('Full Announcement',
              style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          AnimatedCrossFade(
            duration: const Duration(milliseconds: 200),
            crossFadeState: _showFullContent
                ? CrossFadeState.showSecond
                : CrossFadeState.showFirst,
            firstChild: Text(
              a.content,
              style: TextStyle(
                  color: AppTheme.textPrimary, height: 1.5, fontSize: 14),
              maxLines: 4,
              overflow: TextOverflow.ellipsis,
            ),
            secondChild: Text(
              a.content,
              style: TextStyle(
                  color: AppTheme.textPrimary, height: 1.5, fontSize: 14),
            ),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () =>
                  setState(() => _showFullContent = !_showFullContent),
              child: Text(_showFullContent ? 'Show less' : 'Read more'),
            ),
          ),

          const Divider(height: 32),

          // Reactions
          Row(
            children: [
              _reactionChip('like', Icons.thumb_up_outlined, 'Helpful'),
              const SizedBox(width: 8),
              _reactionChip('love', Icons.favorite_outline, 'Love'),
              const SizedBox(width: 8),
              _reactionChip('confused', Icons.help_outline, 'Confused'),
            ],
          ),
          const SizedBox(height: 16),

          // Comments
          Text(
              'Comments (${_feedbacks.where((f) => f.type == 'COMMENT').length})',
              style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 12),
          if (!_canInteract)
            const Text('Campus verification is required to comment or react. Check your COR status in Profile.')
          else
            Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _commentCtrl,
                  decoration: const InputDecoration(
                    hintText: 'Add a comment...',
                    isDense: true,
                  ),
                  onSubmitted: (_) { if (!_submittingComment) _comment(); },
                ),
              ),
              const SizedBox(width: 8),
              IconButton(
                onPressed: _submittingComment ? null : _comment,
                icon: _submittingComment
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.send),
                color: AppTheme.primary,
              ),
            ],
          ),
          const SizedBox(height: 12),
          ..._feedbacks
              .where((f) => f.type == 'COMMENT')
              .map((f) => _commentTile(f)),
        ],
      ),
    );
  }

  Widget _reactionChip(String reaction, IconData icon, String label) {
    final selected = _myReaction == reaction;
    final count = _feedbacks
        .where((f) => f.type == 'REACTION' && f.reaction == reaction)
        .length;
    return GestureDetector(
      onTap: _canInteract ? () => _react(reaction) : null,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: selected
              ? AppTheme.primary.withOpacity(0.1)
              : AppTheme.background,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: selected ? AppTheme.primary : AppTheme.border,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon,
                size: 16,
                color: selected ? AppTheme.primary : AppTheme.textSecondary),
            const SizedBox(width: 4),
            Text(label,
                style: TextStyle(
                  fontSize: 12,
                  color: selected ? AppTheme.primary : AppTheme.textSecondary,
                  fontWeight: selected ? FontWeight.w600 : FontWeight.normal,
                )),
            if (count > 0) ...[
              const SizedBox(width: 4),
              Text('· $count',
                  style: TextStyle(
                    fontSize: 12,
                    color: selected ? AppTheme.primary : AppTheme.textSecondary,
                  )),
            ],
          ],
        ),
      ),
    );
  }

  Widget _commentTile(Feedback f) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CircleAvatar(
            backgroundColor: AppTheme.primary.withOpacity(0.15),
            child: Text(
              f.user.name.isNotEmpty ? f.user.name[0].toUpperCase() : '?',
              style: TextStyle(
                  color: AppTheme.primary, fontWeight: FontWeight.w600),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(f.user.name,
                        style: const TextStyle(
                            fontWeight: FontWeight.w600, fontSize: 13)),
                    const SizedBox(width: 6),
                    if (f.user.program != null)
                      Text('${f.user.program} · ${f.user.yearLevel ?? ''}',
                          style: TextStyle(
                              color: AppTheme.textSecondary, fontSize: 11)),
                    const Spacer(),
                    Text(timeago.format(f.createdAt),
                        style: TextStyle(
                            color: AppTheme.textSecondary, fontSize: 11)),
                  ],
                ),
                const SizedBox(height: 2),
                Text(f.comment ?? '', style: const TextStyle(fontSize: 14)),
                if (f.sentiment != null && f.sentiment != 'neutral') ...[
                  const SizedBox(height: 4),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: f.sentiment == 'positive'
                          ? Colors.green.withOpacity(0.1)
                          : Colors.red.withOpacity(0.1),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      f.sentiment!,
                      style: TextStyle(
                        fontSize: 10,
                        color: f.sentiment == 'positive'
                            ? Colors.green
                            : Colors.red,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Color _hex(String hex) {
    final cleaned = hex.replaceAll('#', '');
    return Color(int.parse('FF$cleaned', radix: 16));
  }
}

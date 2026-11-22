import 'package:flutter/material.dart';
import '../services/api_service.dart';
import 'announcement_detail_screen.dart';

class InboxScreen extends StatefulWidget {
  const InboxScreen({super.key});
  @override
  State<InboxScreen> createState() => _InboxState();
}

class _InboxState extends State<InboxScreen> {
  late Future<List<Map<String, dynamic>>> _items = ApiService.inbox();

  Future<void> _open(Map<String, dynamic> item) async {
    try {
      await ApiService.markRead(item['id'] as int);
      if (!mounted) return;
      setState(() => _items = ApiService.inbox());
      await Navigator.push(context, MaterialPageRoute(builder: (_) =>
        AnnouncementDetailScreen(announcementId: item['announcementId'].toString())));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not open this notice. Refresh and try again.')));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Notifications'), actions: [
      IconButton(tooltip: 'Refresh', icon: const Icon(Icons.refresh), onPressed: () => setState(() => _items = ApiService.inbox())),
    ]),
    body: FutureBuilder<List<Map<String, dynamic>>>(future: _items, builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
      if (snapshot.hasError) return const Center(child: Text('Could not load notifications. Tap refresh to retry.'));
      final items = snapshot.data ?? [];
      if (items.isEmpty) return const Center(child: Text('No notifications yet.'));
      return ListView.builder(itemCount: items.length, itemBuilder: (_, i) {
        final item = items[i];
        final unread = item['readAt'] == null;
        return ListTile(leading: Icon(unread ? Icons.mark_email_unread_outlined : Icons.drafts_outlined),
          title: Text(item['title'] as String), subtitle: Text(unread ? 'Unread' : 'Read'), onTap: () => _open(item));
      });
    }),
  );
}

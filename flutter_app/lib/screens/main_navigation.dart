import 'package:flutter/material.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../theme/theme.dart';
import 'announcement_detail_screen.dart';
import 'faq_chat_screen.dart';
import 'profile_screen.dart';
import 'inbox_screen.dart';

/// Main app shell with bottom navigation: Feed | Search | Chatbot | Profile
class MainNavigation extends StatefulWidget {
  final User user;
  const MainNavigation({super.key, required this.user});

  @override
  State<MainNavigation> createState() => _MainNavigationState();
}

class _MainNavigationState extends State<MainNavigation> {
  int _index = 0;
  int _feedRevision = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _index,
        children: [
          FeedScreen(key: ValueKey(_feedRevision), user: widget.user),
          SearchScreen(user: widget.user),
          FaqChatScreen(user: widget.user),
          ProfileScreen(user: widget.user, onCorVerified: () => setState(() => _feedRevision++)),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        backgroundColor: Colors.white,
        indicatorColor: AppTheme.accent.withAlpha(65),
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home_rounded, color: AppTheme.primary), label: 'Feed'),
          NavigationDestination(icon: Icon(Icons.search_outlined), selectedIcon: Icon(Icons.search, color: AppTheme.primary), label: 'Search'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble, color: AppTheme.primary), label: 'UniBot'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person, color: AppTheme.primary), label: 'Profile'),
        ],
      ),
    );
  }
}

// ============== FEED ==============
class FeedScreen extends StatefulWidget {
  final User user;
  const FeedScreen({super.key, required this.user});

  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  late Future<List<Announcement>> _future;

  @override
  void initState() {
    super.initState();
    _future = ApiService.getAnnouncements();
  }

  Future<void> _refresh() async {
    final future = ApiService.getAnnouncements();
    setState(() {
      _future = future;
    });
    try {
      await future;
    } catch (_) {
      // The FutureBuilder displays loading errors.
    }
  }

  Future<void> _openAnnouncement(Announcement a) async {
    // Navigation must not be blocked by the optional view-count request.
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AnnouncementDetailScreen(announcementId: a.id),
      ),
    ).then((_) {
      if (mounted) _refresh();
    });
    try {
      await ApiService.recordView(a.id);
    } catch (_) {
      // A failed view counter should never prevent students from reading.
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Hi, ${widget.user.name.split(' ').first}!',
                style: const TextStyle(fontSize: 16)),
            Text(
              widget.user.isStudent
                  ? '${widget.user.program ?? ''} · ${widget.user.yearLevel ?? ''}'
                  : (widget.user.officeName ?? ''),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        actions: [
          IconButton(icon: const Icon(Icons.notifications_outlined), tooltip: 'Notifications',
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const InboxScreen()))),
          IconButton(onPressed: _refresh, tooltip: 'Refresh announcements', icon: const Icon(Icons.refresh)),
        ],
      ),
      body: FutureBuilder<List<Announcement>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return _ErrorView(
                message: snap.error.toString(), onRetry: _refresh);
          }
          final items = snap.data ?? [];
          if (items.isEmpty) {
            return const _EmptyState(
              icon: Icons.campaign_outlined,
              title: 'No announcements yet',
              message:
                  'Check back later — your university offices will post here.',
            );
          }
          return RefreshIndicator(
            onRefresh: _refresh,
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 980),
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 32),
                  itemCount: items.length + 1,
                  separatorBuilder: (_, __) => const SizedBox(height: 14),
                  itemBuilder: (_, i) {
                    if (i == 0) {
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(22),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [AppTheme.primary, AppTheme.primaryDark],
                              ),
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: const Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.campaign_rounded, color: AppTheme.accent, size: 32),
                                SizedBox(height: 12),
                                Text('YOUR CAMPUS, CONNECTED', style: TextStyle(color: AppTheme.accent, fontSize: 11, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
                                SizedBox(height: 8),
                                Text('University updates', style: TextStyle(
                                  color: Colors.white, fontSize: 23, fontWeight: FontWeight.w800)),
                                SizedBox(height: 6),
                                Text('Stay informed about events, academics and campus news.',
                                    style: TextStyle(color: Colors.white, height: 1.5)),
                              ],
                            ),
                          ),
                          const SizedBox(height: 24),
                          Row(
                            children: [
                              const Text('Latest announcements', style: TextStyle(
                                fontSize: 19, fontWeight: FontWeight.w800,
                                color: AppTheme.textPrimary)),
                              const Spacer(),
                              Text('${items.length} posts', style: const TextStyle(
                                color: AppTheme.textSecondary, fontSize: 12)),
                            ],
                          ),
                        ],
                      );
                    }
                    return AnnouncementCard(
                      announcement: items[i - 1],
                      onTap: () => _openAnnouncement(items[i - 1]),
                    );
                  },
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

// ============== SEARCH ==============
class SearchScreen extends StatefulWidget {
  final User user;
  const SearchScreen({super.key, required this.user});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _ctrl = TextEditingController();
  List<Announcement> _results = [];
  bool _loading = false;
  List<Category> _categories = [];
  String? _selectedCategory;

  @override
  void initState() {
    super.initState();
    ApiService.getCategories().then((c) {
      if (mounted) setState(() => _categories = c);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _search();
    });
  }

  Future<void> _search() async {
    setState(() => _loading = true);
    try {
      _results = await ApiService.getAnnouncements(
        search: _ctrl.text.trim(),
        category: _selectedCategory,
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Search')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                TextField(
                  controller: _ctrl,
                  decoration: InputDecoration(
                    hintText: 'Search announcements...',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _ctrl.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.clear),
                            onPressed: () {
                              _ctrl.clear();
                              _search();
                            },
                          )
                        : null,
                  ),
                  onSubmitted: (_) => _search(),
                  onChanged: (_) => setState(() {}),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  height: 38,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      _chip('All', null),
                      ..._categories.map((c) => _chip(c.name, c.id)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _results.isEmpty
                    ? const _EmptyState(
                        icon: Icons.search_off,
                        title: 'No results',
                        message: 'Try a different keyword or category filter.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        itemCount: _results.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 12),
                        itemBuilder: (_, i) => AnnouncementCard(
                          announcement: _results[i],
                          onTap: () {
                            final announcement = _results[i];
                            Navigator.of(context).push(MaterialPageRoute(
                              builder: (_) => AnnouncementDetailScreen(
                                announcementId: announcement.id),
                            ));
                            // Do not block the details page on analytics.
                            ApiService.recordView(announcement.id).catchError((_) {});
                          },
                        ),
                      ),
          ),
        ],
      ),
    );
  }

  Widget _chip(String label, String? categoryId) {
    final selected = _selectedCategory == categoryId;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: FilterChip(
        label: Text(label),
        selected: selected,
        onSelected: (_) {
          setState(() => _selectedCategory = categoryId);
          _search();
        },
        selectedColor: AppTheme.primary,
        labelStyle:
            TextStyle(color: selected ? Colors.white : AppTheme.textSecondary),
      ),
    );
  }
}

// ============== ANNOUNCEMENT CARD ==============
class AnnouncementCard extends StatelessWidget {
  final Announcement announcement;
  final VoidCallback onTap;

  const AnnouncementCard({super.key, required this.announcement, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final a = announcement;
    final categoryColor = _hex(a.category?.color ?? '#1C0ED7');
    return Card(
      margin: EdgeInsets.zero,
      elevation: 0,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: AppTheme.border),
      ),
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(children: [
                if (a.category != null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: categoryColor.withAlpha(24),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(a.category!.name, style: TextStyle(
                      color: categoryColor, fontWeight: FontWeight.w700, fontSize: 12)),
                  ),
                if (a.aiSummary != null) ...[
                  const SizedBox(width: 8),
                  const Icon(Icons.auto_awesome, size: 15, color: AppTheme.accent),
                  const Text(' AI summary', style: TextStyle(
                    color: AppTheme.primary, fontSize: 12, fontWeight: FontWeight.w600)),
                ],
                const Spacer(),
                const Icon(Icons.chevron_right_rounded, color: AppTheme.primary),
              ]),
              const SizedBox(height: 12),
              Text(a.title, maxLines: 2, overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 17, height: 1.35,
                      fontWeight: FontWeight.w800, color: AppTheme.textPrimary)),
              const SizedBox(height: 8),
              Text(a.aiSummary ?? a.content, maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 13, height: 1.55,
                    color: AppTheme.textSecondary)),
              const SizedBox(height: 16),
              const Divider(height: 1, color: AppTheme.border),
              const SizedBox(height: 12),
              Row(children: [
                const Icon(Icons.account_balance_outlined, size: 15, color: AppTheme.textSecondary),
                const SizedBox(width: 6),
                Expanded(child: Text(a.publishingOffice, maxLines: 1,
                  overflow: TextOverflow.ellipsis, style: const TextStyle(
                    fontSize: 12, color: AppTheme.textSecondary))),
                const SizedBox(width: 10),
                const Icon(Icons.visibility_outlined, size: 15, color: AppTheme.textSecondary),
                const SizedBox(width: 4),
                Text('${a.viewCount}', style: const TextStyle(fontSize: 12, color: AppTheme.textSecondary)),
                const SizedBox(width: 12),
                const Icon(Icons.chat_bubble_outline, size: 15, color: AppTheme.textSecondary),
                const SizedBox(width: 4),
                Text('${a.feedbackCount}', style: const TextStyle(fontSize: 12, color: AppTheme.textSecondary)),
              ]),
              const SizedBox(height: 12),
              const Row(children: [
                Text('Read announcement', style: TextStyle(
                  color: AppTheme.primary, fontSize: 13, fontWeight: FontWeight.w700)),
                SizedBox(width: 4),
                Icon(Icons.arrow_forward, size: 15, color: AppTheme.primary),
              ]),
            ],
          ),
        ),
      ),
    );
  }

  Color _hex(String hex) {
    final cleaned = hex.replaceAll('#', '');
    final normalized = cleaned.length == 6 ? 'FF$cleaned' : cleaned;
    return Color(int.tryParse(normalized, radix: 16) ?? 0xFF1C0ED7);
  }
}

// ============== SHARED WIDGETS ==============
class _EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  const _EmptyState(
      {required this.icon, required this.title, required this.message});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 56, color: AppTheme.textSecondary.withAlpha(102)),
            const SizedBox(height: 16),
            Text(title, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 6),
            Text(
              message,
              style: const TextStyle(color: AppTheme.textSecondary),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;
  const _ErrorView({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.error_outline, size: 48, color: Colors.red),
            const SizedBox(height: 16),
            Text('Something went wrong',
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            Text(
              message.replaceFirst('Exception: ', ''),
              textAlign: TextAlign.center,
              style:
                  const TextStyle(color: AppTheme.textSecondary, fontSize: 13),
            ),
            const SizedBox(height: 16),
            ElevatedButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      ),
    );
  }
}

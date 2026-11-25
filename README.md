# UniConnect

> AI-Assisted Cross-Platform University Announcement Management System with Intelligent Summarization, Personalized Notification, and Student Engagement Analytics

This repository contains two cooperating apps for a single university communication platform:

| App | Tech | Audience | Location |
|-----|------|----------|----------|
| **Web Admin Portal** | Next.js 16 + TypeScript + Prisma + Tailwind + shadcn/ui | University admins & office staff | `/` (this directory, Next.js app) |
| **Mobile Student App** | Flutter / Dart | Students | `/flutter_app/` |

Both apps share the **same backend API** (Next.js API routes under `src/app/api/*`).

---

## Architecture

```
┌──────────────────────────┐         ┌──────────────────────────┐
│   Web Admin (Next.js)    │         │   Mobile App (Flutter)   │
│  Post & manage memos     │         │  Student-facing features │
│  Analytics dashboard     │         │  AI summaries, FAQ bot   │
└────────────┬─────────────┘         └────────────┬─────────────┘
             │                                    │
             │      HTTP / REST (JSON)            │
             └──────────────┬─────────────────────┘
                            │
                ┌───────────▼─────────────┐
                │  Next.js API Routes     │
                │  (src/app/api/*)        │
                │  - Auth                 │
                │  - Announcements CRUD   │
                │  - AI summarization     │
                │  - FAQ chatbot          │
                │  - Feedback / analytics │
                └───────────┬─────────────┘
                            │
                ┌───────────▼─────────────┐
                │  Prisma + MySQL/MariaDB        │
                │  (prisma/schema.prisma) │
                └─────────────────────────┘
```

The AI features (summarization, categorization, keyword extraction, sentiment analysis, FAQ chatbot) are powered by `z-ai-web-dev-sdk` running **server-side only**, per the thesis scope: applying existing AI capabilities, not training new models.

---

## Modules Implemented

Per the UniConnect feature spec, all 7 modules are implemented:

1. **User Management** — Student/Admin/Office roles, registration, login, role-based access control.
2. **Announcement Management** — CRUD, official document upload, category assignment, audience targeting (program/year/department), scheduling.
3. **AI-Assisted Processing** — Automatic summarization, categorization, keyword extraction per announcement.
4. **Intelligent Notification** — Personalized feed (filtered by program/year/department), in-app notification records on publish.
5. **Document-Based FAQ Chatbot** — UniBot answers student questions using uploaded official documents as the source of truth, with explicit redirect when info is unavailable.
6. **Student Feedback Analytics** — Comments + reactions (like/love/confused), sentiment analysis on comments, trend charts, top-announcement rankings.
7. **Official Announcement Verification** — Each announcement shows publishing office + verified badge + linked source document.

---

## Getting Started — Web Admin

```bash
# From project root
bun install
bun run db:push        # synchronize MySQL/MariaDB tables
bun run dev            # starts on http://localhost:3000
```

### Updating an existing installation

Apply `prisma/upgrades/20261118-delivery.sql` once to an existing MySQL installation, then run `npx prisma generate` and restart the server. Fresh installations using the current schema already include these columns. Existing users sign in again. Passwords upgrade on successful sign-in. Sessions expire after seven days and sign-out revokes all sessions for that account.

Apply `prisma/upgrades/20261121-registration-proof.sql` if this installation predates COR uploads. Students take or choose a JPEG (up to 8 MB) of their enrollment Certificate of Registration under **Profile > Campus verification**. A new upload or replacement automatically verifies the account when text recognition finds the Certificate of Registration heading and the student ID registered to that account. An unreadable or mismatched submission leaves the previous status intact. This checks text on the photo and does not query a registrar enrollment roster. Students can read published posts for their audience before COR verification. Commenting and rating require verification. A campus ID can have one approved account. Existing approvals remain valid. COR photos are stored in the database and visible through the administrator review screen. The mobile browser may offer a camera or file chooser depending on its support. Native builds require the Flutter platform project files. For iOS builds, add `NSCameraUsageDescription` and `NSPhotoLibraryUsageDescription` to `ios/Runner/Info.plist` with the COR verification purpose.

Scheduled publication runs every 30 seconds on a continuously running Node server and catches up after restart. The Flutter feed's bell opens the in-app inbox. The analytics dashboard reports intended-audience reach for newly published posts and uses Manila calendar days for feedback. Historical audience sizes are unknown.

The Next server protects uploaded documents. Route legacy `/uploads/` requests through Next, including at a reverse proxy. Keep `UNICONNECT_UPLOAD_DIR` on a persistent private volume shared by all instances. New uploads default to `storage/uploads` under the project.

### First-time setup

Start MySQL in XAMPP before running the application. Configure `DATABASE_URL` in `.env` for your local MySQL/MariaDB account and database. The active local database is named `uniconnect`. SQL backups from the numeric ID migration and the original SQLite snapshots remain in `prisma/` for recovery. Numeric IDs replaced the previous CUIDs, so users need to sign in again.

Set `AUTH_SECRET` to a long, random secret in the server environment. Use the same secret across server instances and restarts. If it is absent, sessions expire when the server restarts.

For a new database, set `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD` (at least 8 characters) in your environment, then run `node scripts/create-initial-admin.cjs` to create the first super admin. Remove the password afterward. For an existing installation, run `node scripts/promote-initial-super-admin.cjs admin@example.com` with the email of the administrator who should become the first super admin. This works only when no super admin exists. Sign in as the super admin and use **Accounts** to create administrator or office accounts. Administrators retain their other portal access but cannot create accounts.

---

## Getting Started — Flutter Mobile App

### Prerequisites
- Flutter SDK ≥ 3.13
- Dart ≥ 3.0
- Android Studio / Xcode (for device/emulator)
- The Next.js backend running and reachable from the device

### Configure backend URL
From the Flutter directory, run `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000` for an Android emulator. Supply the backend's reachable LAN or HTTPS URL for a physical device.

### Run
```bash
cd flutter_app
flutter pub get
flutter run
```

### Log in
Use `student@uniconnect.edu` / `student123` (after seeding demo data via the web admin).

---

## API Reference

All endpoints are under `/api/*` and require `Authorization: Bearer <token>` (returned by login/register) unless noted.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Register a pending student |
| POST | `/api/auth/login` | Login, returns `{ token, user }` |
| GET | `/api/me` | Get current authenticated user |
| GET | `/api/announcements` | List announcements (students: personalized; admins: all) |
| POST | `/api/announcements` | Create announcement (admin/office) — triggers AI processing |
| GET | `/api/announcements/[id]` | Get announcement detail (records view for students) |
| PATCH | `/api/announcements/[id]` | Update announcement |
| DELETE | `/api/announcements/[id]` | Delete announcement |
| POST | `/api/announcements/[id]/view` | Mark as viewed |
| GET | `/api/announcements/[id]/feedback` | List feedback |
| POST | `/api/announcements/[id]/feedback` | Post comment or reaction |
| GET | `/api/categories` | List categories |
| POST | `/api/categories` | Create category (admin) |
| GET | `/api/documents` | List uploaded documents |
| POST | `/api/documents` | Upload document (multipart/form-data) |
| GET | `/api/faq?sessionId=` | List FAQ sessions |
| POST | `/api/faq` | Ask UniBot a question |
| GET | `/api/analytics` | Dashboard data (admin) |
| POST | `/api/seed` | Populate demo data (idempotent) |

---

## Project Structure

```
.
├── prisma/
│   └── schema.prisma              # Database schema (User, Announcement, Feedback, etc.)
├── src/
│   ├── app/
│   │   ├── page.tsx               # Web admin single-page app
│   │   ├── layout.tsx
│   │   └── api/                   # All backend API routes
│   │       ├── auth/{login,register}/route.ts
│   │       ├── announcements/route.ts
│   │       ├── announcements/[id]/{route,view,feedback}/route.ts
│   │       ├── categories/route.ts
│   │       ├── documents/route.ts
│   │       ├── faq/route.ts
│   │       ├── analytics/route.ts
│   │       ├── me/route.ts
│   │       └── seed/route.ts
│   ├── lib/
│   │   ├── ai.ts                  # AI service (summarize, sentiment, FAQ)
│   │   ├── auth.ts                # Password hashing + token helpers
│   │   └── db.ts                  # Prisma client
│   └── components/ui/             # shadcn/ui component library
└── flutter_app/                   # Student mobile app
    ├── lib/
    │   ├── main.dart
    │   ├── config.dart
    │   ├── models/models.dart
    │   ├── services/api_service.dart
    │   ├── theme/theme.dart
    │   └── screens/
    │       ├── login_screen.dart
    │       ├── main_navigation.dart
    │       ├── announcement_detail_screen.dart
    │       ├── faq_chat_screen.dart
    │       └── profile_screen.dart
    └── pubspec.yaml
```

---

## Notes for Thesis Defense

- **Scope justification**: This project applies existing AI capabilities (LLM via `z-ai-web-dev-sdk`) rather than training new models. The contribution is integration — bringing AI-assisted summarization, personalized notification, document-based chatbot, and engagement analytics into a single university communication platform.
- **Cross-platform**: Web admin (Next.js) for staff to post and manage; Flutter mobile app for students to consume and interact.
- **Personalized feed**: Students only see announcements targeted to their program / year level / department.
- **Verification**: Each announcement carries the publishing office and a verified badge so students can trust the source.

## Production Considerations (out of scope for thesis demo)

- Add real push notifications (Firebase Cloud Messaging) and SMS gateway (Twilio) — currently notifications are recorded in-app only.
- Add rate limiting & CSRF protection on auth endpoints.
- Run `flutter build apk` / `flutter build ipa` for store-ready mobile builds.


### Student language moderation

Student comments and UniBot questions are classified against a respectful communication policy using Groq's `openai/gpt-oss-safeguard-20b` by default. Set `GROQ_MODERATION_MODEL` to override the model and configure `GROQ_API_KEY` on the server. The submitted text is sent to Groq for classification. If the service is unavailable, the system falls back to a limited local word filter; this fallback does not understand context or catch every variation. Test English, Filipino, local language, and code-switched examples with campus reviewers before relying on the classifier.


### UniBot semantic reranking

Set `HF_RERANK_ENABLED=true` and configure `HF_TOKEN` and `HF_EMBEDDING_MODEL` to rerank keyword-matched, audience-visible announcements with Hugging Face embeddings. The question and candidate announcement text are sent to Hugging Face. If embeddings are unavailable or invalid, UniBot retains the keyword order. Both announcement and linked document passages use this retrieval flow. Evaluate retrieval quality and provider availability with representative student questions.


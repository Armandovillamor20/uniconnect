import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// GET analytics dashboard data (admin only)
export async function GET() {
  const user = await getAuthUser()
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

  const campusDay = (date: Date) => new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 10)
  const today = new Date(campusDay(new Date()) + 'T00:00:00+08:00')
  const start = new Date(today.getTime() - 13 * 86400000)
  const [
    totalAnnouncements,
    publishedAnnouncements,
    totalStudents,
    totalViews,
    totalFeedbacks,
    totalComments,
    totalReactions,
    recentAnnouncements,
    feedbackBySentiment,
    topAnnouncementsByViews,
    categoryDistribution,
    feedbackTrend,
    notificationCounts,
  ] = await Promise.all([
    db.announcement.count(),
    db.announcement.count({ where: { status: 'PUBLISHED' } }),
    db.user.count({ where: { role: 'STUDENT' } }),
    db.announcementView.count(),
    db.feedback.count(),
    db.feedback.count({ where: { type: 'COMMENT' } }),
    db.feedback.count({ where: { type: 'REACTION' } }),
    db.announcement.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { views: true, feedbacks: true } } },
    }),
    db.feedback.groupBy({
      by: ['sentiment'],
      where: { type: 'COMMENT' },
      _count: true,
    }),
    db.announcement.findMany({
      take: 5,
      orderBy: { views: { _count: 'desc' } },
      include: { _count: { select: { views: true, feedbacks: true } } },
    }),
    db.category.findMany({
      include: { _count: { select: { announcements: true } } },
    }),
    db.feedback.findMany({
      where: { createdAt: { gte: start } },
      select: { createdAt: true },
    }),
    db.notification.aggregate({
      where: { channel: 'IN_APP', status: { in: ['SENT', 'DELIVERED'] } },
      _count: { _all: true, readAt: true },
    }),
  ])

  // Group feedback trend by day for last 14 days
  const counts = new Map<string, number>()
  for (const item of feedbackTrend) {
    const date = campusDay(item.createdAt)
    counts.set(date, (counts.get(date) ?? 0) + 1)
  }
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = campusDay(new Date(start.getTime() + i * 86400000))
    return { date, count: counts.get(date) ?? 0 }
  })
  const reach = await Promise.all(topAnnouncementsByViews.map(async a => {
    if (a.audienceSize === null) return { ...a, intendedReaders: null }
    const intendedReaders = await db.announcementView.count({ where: { announcementId: a.id,
      user: { notifications: { some: { announcementId: a.id, channel: 'IN_APP' } } } } })
    return { ...a, intendedReaders }
  }))

  // Sample comments for trend analysis
  const recentComments = await db.feedback.findMany({
    where: { type: 'COMMENT' },
    take: 20,
    orderBy: { createdAt: 'desc' },
    include: { announcement: { select: { title: true } } },
  })

  return NextResponse.json({
    summary: {
      totalAnnouncements,
      publishedAnnouncements,
      totalStudents,
      totalViews,
      totalFeedbacks,
      totalComments,
      totalReactions,
      notificationOpens: {
        delivered: notificationCounts._count._all,
        opened: notificationCounts._count.readAt,
        percent: notificationCounts._count._all
          ? Math.round(notificationCounts._count.readAt * 1000 / notificationCounts._count._all) / 10
          : null,
      },
    },
    recentAnnouncements,
    feedbackBySentiment,
    topAnnouncementsByViews: reach,
    categoryDistribution,
    feedbackTrend: days,
    recentComments,
  })
}

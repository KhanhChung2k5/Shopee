import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Alert, Badge, Button, Card, Chip, EmptyState, Loading, Page, PageHeader, buttonClass, cx } from '../components/ui'
import { ApiError } from '../lib/api'
import { fetchNotifications, markNotificationRead, timeVi, type AppNotification } from '../lib/crm'
import { useAuth } from '../state/AuthContext'

/** Trung tâm thông báo của khách (p5-16/p5-19): chiến dịch, lời mời khảo sát. */
export default function NotificationsPage() {
  const { token, isAuthenticated, isReady } = useAuth()
  const [items, setItems] = useState<AppNotification[] | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'unread' | 'offer' | 'survey'>('all')
  const [markingAll, setMarkingAll] = useState(false)

  useEffect(() => {
    if (!token) return
    fetchNotifications(token)
      .then((d) => setItems(d.notifications))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được thông báo'))
  }, [token])

  if (!isReady) return <Page><Loading /></Page>
  if (!isAuthenticated) return <Navigate to="/dang-nhap" replace state={{ from: '/thong-bao' }} />

  const markRead = async (n: AppNotification) => {
    if (!token || n.status === 'read') return
    try {
      const updated = await markNotificationRead(token, n.id)
      setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, status: updated.status ?? 'read' } : x)) ?? null)
      window.dispatchEvent(new Event('notifications:changed'))
    } catch { /* keep it unread; the user can retry */ }
  }

  const needsAttention = (n: AppNotification) => n.status !== 'read' && !n.surveyAnswered && !n.surveyClosed
  const unread = items?.filter(needsAttention).length ?? 0
  const isSurveyItem = (n: AppNotification) => n.referenceType === 'survey' && !!n.referenceId
  const shown = items?.filter((n) => filter === 'all' || (filter === 'unread' ? needsAttention(n) : filter === 'survey' ? isSurveyItem(n) : !isSurveyItem(n)))

  /** Chưa có API đánh dấu hàng loạt: đánh dấu từng thông báo chưa đọc, cái nào lỗi thì giữ nguyên để bấm lại. */
  const markAllRead = async () => {
    if (!token || !items) return
    setMarkingAll(true)
    const targets = items.filter((n) => n.status !== 'read')
    const results = await Promise.allSettled(targets.map((n) => markNotificationRead(token, n.id)))
    const done = new Set(targets.filter((_, i) => results[i].status === 'fulfilled').map((n) => n.id))
    setItems((list) => list?.map((x) => (done.has(x.id) ? { ...x, status: 'read' } : x)) ?? null)
    if (done.size < targets.length) setError(`Có ${targets.length - done.size} thông báo chưa đánh dấu được, bấm lại để thử.`)
    window.dispatchEvent(new Event('notifications:changed'))
    setMarkingAll(false)
  }

  return (
    <Page narrow>
      <PageHeader
        breadcrumb={[{ label: 'Tài khoản', to: '/ho-so' }, { label: 'Thông báo' }]}
        title="Thông báo"
        subtitle={items ? (unread ? `${unread} thông báo chưa đọc` : 'Bạn đã đọc hết thông báo') : undefined}
        actions={items?.some((n) => n.status !== 'read')
          ? <Button variant="outline" size="sm" icon="done_all" disabled={markingAll} onClick={() => void markAllRead()}>{markingAll ? 'Đang đánh dấu…' : 'Đánh dấu tất cả đã đọc'}</Button>
          : undefined}
      />
      {items && items.length > 0 && (
        <div className="flex flex-wrap gap-space-xs" role="group" aria-label="Lọc thông báo">
          {([['all', 'Tất cả', items.length], ['unread', 'Chưa đọc', unread], ['offer', 'Ưu đãi', items.filter((n) => !isSurveyItem(n)).length], ['survey', 'Khảo sát', items.filter(isSurveyItem).length]] as const).map(([key, label, count]) => (
            <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>{label} ({count})</Chip>
          ))}
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {!items && !error && <Loading />}
      {items?.length === 0 && <Card><EmptyState icon="notifications" title="Chưa có thông báo" description="Ưu đãi và lời mời khảo sát dành cho bạn sẽ xuất hiện tại đây." /></Card>}
      {items && items.length > 0 && shown?.length === 0 && (
        <Card><EmptyState icon="done_all" title="Không có thông báo nào ở mục này" description="Chọn “Tất cả” để xem lại mọi thông báo." /></Card>
      )}
      <div className="space-y-space-sm">
        {shown?.map((n) => {
          const unreadItem = needsAttention(n)
          const isSurvey = n.referenceType === 'survey' && n.referenceId
          return (
            <Card key={n.id} className={cx('!p-space-md flex items-start gap-space-md', unreadItem && 'ring-1 ring-primary/40')}>
              <span className={cx('w-10 h-10 flex-shrink-0 rounded-full flex items-center justify-center', isSurvey ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-primary-fixed text-on-primary-fixed')}>
                <span className="material-symbols-outlined text-xl">{isSurvey ? 'rate_review' : 'campaign'}</span>
              </span>
              <div className="flex-1 min-w-0 space-y-space-xs">
                <div className="flex flex-wrap items-center gap-space-xs">
                  <Badge tone={isSurvey ? 'info' : 'primary'}>{isSurvey ? 'Khảo sát' : 'Ưu đãi'}</Badge>
                  {unreadItem && <Badge tone="danger">Mới</Badge>}
                  {n.surveyAnswered && <Badge tone="success">Đã trả lời</Badge>}
                  {n.surveyClosed && !n.surveyAnswered && <Badge>Đã kết thúc</Badge>}
                  <span className="font-label-md text-label-md text-on-surface-variant">{timeVi(n.sentAt)}</span>
                </div>
                <p className="font-body-lg text-body-lg text-on-surface whitespace-pre-line">{n.content}</p>
                {isSurvey && n.orderId && (
                  <p className="font-body-md text-body-md text-on-surface-variant">
                    Dành cho đơn <Link className="text-primary underline" to={`/don-hang/${n.orderId}`}>#{n.orderId.slice(0, 8).toUpperCase()}</Link>
                  </p>
                )}
                <div className="flex flex-wrap gap-space-xs">
                  {isSurvey && !n.surveyAnswered && !n.surveyClosed && <Link className={buttonClass('primary', 'sm')} to={`/khao-sat/${n.referenceId}${n.orderId ? `?order=${n.orderId}` : ''}`} onClick={() => void markRead(n)}>Làm khảo sát</Link>}
                  {unreadItem && <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => void markRead(n)}>Đánh dấu đã đọc</button>}
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </Page>
  )
}

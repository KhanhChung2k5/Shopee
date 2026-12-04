import { useEffect, useMemo, useState } from 'react'
import { age, type Customer, type CustomerStatus } from '../types/customer'
import { formatVnd } from '../../lib/catalog'
import { useAuth } from '../../state/AuthContext'
import { apiFetch, ApiError } from '../../lib/api'
import { a, statusPillClass } from '../adminUi'
import { buttonClass, cx } from '../../components/ui'
import { useDialog } from '../../state/DialogContext'
import CustomerCreateDialog from '../components/CustomerCreateDialog'
import CustomerDetailPanel from '../components/CustomerDetailPanel'
import CustomerEditDialog from '../components/CustomerEditDialog'
import { RecentViews, SearchBox, StatusFilter } from '../components/ListSearch'
import { matches, useRecentViews, useViewMode } from '../components/listSearchState'
import { ViewModeToggle } from '../components/ViewModeToggle'
import { Pager } from '../components/Pager'

const PAGE_SIZE = 20

const STATUS_LABEL: Record<CustomerStatus, string> = {
  active: 'Hoạt động',
  locked: 'Đã khoá',
  deleted: 'Đã xoá',
}

const STATUS_FILTERS = [
  ['all', 'Tất cả'],
  ['active', 'Hoạt động'],
  ['locked', 'Đã khoá'],
  ['deleted', 'Đã xoá'],
] as const

type SortKey = 'fullName' | 'age' | 'totalOrders' | 'ltv'

function useToast() {
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => setMessage(null), 2500)
    return () => clearTimeout(id)
  }, [message])
  return { message, show: setMessage }
}

export default function AdminCustomersPage() {
  const { token, user } = useAuth()
  // Restoring a soft-deleted account is CS-only (enforced by POST /api/customers/{id}/restore).
  const canRestore = user?.department === 'cs'
  const { confirm } = useDialog()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<CustomerStatus | 'all'>('all')
  const [sortKey, setSortKey] = useState<SortKey>('fullName')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [detailId, setDetailId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [detailVersion, setDetailVersion] = useState(0)
  const viewed = useRecentViews('customers')
  const [layout, setLayout] = useViewMode('customers')
  const openDetail = (c: Customer) => { setDetailId(c.id); viewed.push(c.id, c.fullName ?? c.email ?? 'Khách hàng') }
  const toast = useToast()

  const refresh = () => {
    if (!token) return
    apiFetch<Customer[]>('/customers', {}, token)
      .then((data) => {
        setCustomers(data)
        setLoadError(null)
      })
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : 'Không tải được danh sách khách hàng'))
  }

  useEffect(() => {
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const filtered = useMemo(() => {
    let list = customers.filter(
      (c) => (statusFilter === 'all' || c.status === statusFilter) && matches(query, c.fullName, c.email, c.phone),
    )
    list = [...list].sort((a, b) => {
      const va = sortKey === 'fullName' ? (a.fullName ?? '') : sortKey === 'age' ? (age(a.dob) ?? -1) : sortKey === 'totalOrders' ? a.totalOrders : a.ltv
      const vb = sortKey === 'fullName' ? (b.fullName ?? '') : sortKey === 'age' ? (age(b.dob) ?? -1) : sortKey === 'totalOrders' ? b.totalOrders : b.ltv
      const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number)
      return sortDir === 'asc' ? cmp : -cmp
    })
    return list
  }, [customers, query, statusFilter, sortKey, sortDir])
  // 20 khách mỗi trang; đổi bộ lọc / sắp xếp thì về trang 1.
  const [page, setPage] = useState(1)
  useEffect(() => { setPage(1) }, [query, statusFilter, sortKey, sortDir])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  /** Applies a status; returns whether the backend accepted it (it refuses e.g. a customer with an unfinished order). */
  const setStatus = async (id: string, status: CustomerStatus): Promise<boolean> => {
    try {
      await apiFetch(`/customers/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token)
      refresh()
      return true
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Cập nhật trạng thái thất bại')
      return false
    }
  }

  const toggleLock = async (id: string) => {
    const c = customers.find((x) => x.id === id)
    if (!c) return
    const next: CustomerStatus = c.status === 'locked' ? 'active' : 'locked'
    if (await setStatus(id, next)) toast.show(next === 'locked' ? `Đã khoá "${c.fullName}"` : `Đã mở khoá "${c.fullName}"`)
  }

  const softDelete = async (id: string) => {
    const c = customers.find((x) => x.id === id)
    if (!c) return
    if (!(await confirm({ title: 'Xoá khách hàng', message: <>Xoá <strong>{c.fullName}</strong>? Khách sẽ không đăng nhập được nữa. Lịch sử đơn hàng vẫn được giữ và có thể khôi phục tài khoản khi cần.</>, confirmLabel: 'Xoá', tone: 'danger' }))) return
    if (!(await setStatus(id, 'deleted'))) return
    setSelected((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
    toast.show(`Đã xoá "${c.fullName}"`)
  }

  const showTemporaryPassword = async (name: string, password: string) => {
    const copy = await confirm({
      title: 'Mật khẩu tạm',
      message: <>Mật khẩu của <strong>{name}</strong>: <code className="font-mono font-bold select-all">{password}</code>. Mật khẩu chỉ hiện một lần. Khách đăng nhập bằng email rồi đổi mật khẩu ở trang hồ sơ.</>,
      confirmLabel: 'Sao chép và đóng',
      cancelLabel: 'Đóng',
    })
    if (copy) await navigator.clipboard.writeText(password).catch(() => toast.show('Không sao chép được mật khẩu'))
  }

  const issueTemporaryPassword = async (c: Customer) => {
    const name = c.fullName ?? c.email ?? 'khách hàng'
    if (!(await confirm({ title: 'Cấp mật khẩu tạm', message: <>Cấp mật khẩu tạm cho <strong>{name}</strong>? Mật khẩu hiện tại sẽ không dùng được nữa.</>, confirmLabel: 'Cấp mật khẩu', tone: 'danger' }))) return
    try {
      const { temporaryPassword } = await apiFetch<{ temporaryPassword: string }>(`/customers/${c.id}/temporary-password`, { method: 'POST' }, token)
      await showTemporaryPassword(name, temporaryPassword)
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Không cấp được mật khẩu tạm')
    }
  }

  // CS set the password in the create form, so the customer can sign in straight away.
  const onCustomerCreated = (created: { id: string; fullName: string }) => {
    setCreating(false)
    refresh()
    toast.show(`Đã thêm "${created.fullName}". Khách đăng nhập được ngay bằng mật khẩu vừa đặt.`)
  }

  const restore = async (id: string) => {
    const c = customers.find((x) => x.id === id)
    if (!c) return
    if (!(await confirm({ title: 'Khôi phục khách hàng', message: <>Khôi phục <strong>{c.fullName}</strong>? Tài khoản trở lại trạng thái hoạt động và khách hàng đăng nhập được như trước.</>, confirmLabel: 'Khôi phục' }))) return
    try {
      await apiFetch(`/api/customers/${id}/restore`, { method: 'POST' }, token)
      toast.show(`Đã khôi phục "${c.fullName}"`)
      refresh()
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Khôi phục thất bại')
    }
  }

  // Bulk actions skip soft-deleted rows: the backend refuses to change them (only restore brings them back).
  const selectedNotDeleted = () => [...selected].filter((id) => customers.find((c) => c.id === id)?.status !== 'deleted')

  /** Applies one status to many customers; reports how many the backend refused instead of stopping at the first. */
  const bulkStatus = async (ids: string[], status: CustomerStatus, verb: string) => {
    const results = await Promise.allSettled(ids.map((id) => apiFetch(`/customers/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token)))
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    const done = ids.length - failed.length
    const reason = failed[0]?.reason instanceof ApiError ? ` (${failed[0].reason.message})` : ''
    toast.show(failed.length === 0 ? `Đã ${verb} ${done} khách hàng` : `Đã ${verb} ${done}/${ids.length} khách hàng; ${failed.length} khách không ${verb} được${reason}`)
    setSelected(new Set())
    refresh()
  }

  const bulkLock = async () => {
    await bulkStatus(selectedNotDeleted(), 'locked', 'khoá')
  }

  const bulkSoftDelete = async () => {
    const ids = selectedNotDeleted()
    if (!(await confirm({ title: 'Xoá nhiều khách hàng', message: <>Xoá <strong>{ids.length}</strong> khách hàng đã chọn? Lịch sử đơn hàng vẫn được giữ và có thể khôi phục tài khoản khi cần.</>, confirmLabel: 'Xoá', tone: 'danger' }))) return
    await bulkStatus(ids, 'deleted', 'xoá')
  }

  const toggleSelectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filtered.map((c) => c.id)))
    }
  }

  const toggleSelectOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
  }

  const sortArrow = (key: SortKey) => (sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '')

  const customerActions = (c: Customer) => (
    <div className="flex flex-wrap gap-1.5">
      <button className={buttonClass('primary', 'sm')} type="button" onClick={() => openDetail(c)}>Chi tiết</button>
      {c.status !== 'deleted' && (
        <button className={buttonClass('outline', 'sm')} type="button" onClick={() => setEditing(c)}>Sửa</button>
      )}
      {c.status === 'active' && (
        <button className={buttonClass('outline', 'sm')} type="button" onClick={() => void issueTemporaryPassword(c)}>Mật khẩu tạm</button>
      )}
      {c.status === 'deleted' ? (
        canRestore ? (
          <button className={buttonClass('outline', 'sm')} type="button" onClick={() => restore(c.id)}>Khôi phục</button>
        ) : (
          <span className="font-label-md text-label-md text-on-surface-variant">Chỉ CSKH được khôi phục</span>
        )
      ) : (
        <>
          <button className={buttonClass('outline', 'sm')} type="button" onClick={() => void toggleLock(c.id)}>
            {c.status === 'locked' ? 'Mở khoá' : 'Khoá'}
          </button>
          <button className={buttonClass('outline', 'sm')} type="button" onClick={() => softDelete(c.id)}>Xoá</button>
        </>
      )}
    </div>
  )

  const emptyCustomers = (
    <div className={a.empty}>
      <p>{customers.length === 0 ? 'Chưa có khách hàng nào đăng ký.' : 'Không có khách hàng nào khớp bộ lọc hiện tại.'}</p>
      {customers.length > 0 && (
        <button className={buttonClass('outline', 'sm')} type="button" onClick={clearFilters}>Xoá bộ lọc</button>
      )}
    </div>
  )

  return (
    <div>
      <div className={a.toolbar}>
        <h1 className="!mb-0">Khách hàng ({filtered.length}/{customers.length})</h1>
        <button type="button" className={buttonClass('primary')} onClick={() => setCreating(true)}>+ Thêm khách hàng</button>
      </div>

      {loadError && <p className="font-body-md text-body-md text-error mb-space-md">{loadError}</p>}

      <div className={a.toolbar}>
        <SearchBox page="customers" placeholder="Tìm theo tên, email hoặc SĐT..." value={query} onChange={setQuery} />
      </div>
      <StatusFilter options={STATUS_FILTERS} value={statusFilter} onChange={setStatusFilter}
        counts={{ all: customers.length, active: customers.filter((c) => c.status === 'active').length, locked: customers.filter((c) => c.status === 'locked').length, deleted: customers.filter((c) => c.status === 'deleted').length }} />
      <RecentViews items={viewed.items} onClear={viewed.clear} onOpen={(id) => { const c = customers.find((x) => x.id === id); if (c) openDetail(c); else setDetailId(id) }} />

      {selected.size > 0 && (
        <div className={a.bulkBar}>
          <span>{selected.size} đã chọn</span>
          <button className={buttonClass('outline', 'sm')} type="button" onClick={bulkLock}>Khoá đã chọn</button>
          <button className={buttonClass('outline', 'sm')} type="button" onClick={bulkSoftDelete}>Xoá đã chọn</button>
          <button className={buttonClass('outline', 'sm')} type="button" onClick={() => setSelected(new Set())}>Bỏ chọn</button>
        </div>
      )}

      <div className="mb-space-md flex flex-wrap items-center justify-end gap-space-sm">
        {layout === 'grid' && (
          <select
            aria-label="Sắp xếp"
            className="rounded-lg border border-line bg-surface-container-lowest px-space-sm py-1.5 font-label-md text-label-md text-on-surface"
            value={`${sortKey}:${sortDir}`}
            onChange={(event) => {
              const [key, dir] = event.target.value.split(':') as [SortKey, 'asc' | 'desc']
              setSortKey(key)
              setSortDir(dir)
            }}
          >
            <option value="fullName:asc">Tên A–Z</option>
            <option value="fullName:desc">Tên Z–A</option>
            <option value="age:desc">Tuổi cao nhất</option>
            <option value="age:asc">Tuổi thấp nhất</option>
            <option value="totalOrders:desc">Nhiều đơn nhất</option>
            <option value="totalOrders:asc">Ít đơn nhất</option>
            <option value="ltv:desc">LTV cao nhất</option>
            <option value="ltv:asc">LTV thấp nhất</option>
          </select>
        )}
        <ViewModeToggle value={layout} onChange={setLayout} />
      </div>

      {layout === 'list' ? (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th className="w-8">
                  <input type="checkbox" aria-label="Chọn tất cả" checked={filtered.length > 0 && selected.size === filtered.length} onChange={toggleSelectAll} />
                </th>
                <th className={a.sortable} onClick={() => toggleSort('fullName')}>Họ tên{sortArrow('fullName')}</th>
                <th>Email / SĐT</th>
                <th className={a.sortable} onClick={() => toggleSort('age')}>Tuổi{sortArrow('age')}</th>
                <th className={a.sortable} onClick={() => toggleSort('totalOrders')}>Đơn hàng{sortArrow('totalOrders')}</th>
                <th className={a.sortable} onClick={() => toggleSort('ltv')}>LTV dự báo{sortArrow('ltv')}</th>
                <th>Trạng thái</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8}>{emptyCustomers}</td></tr>
              ) : pageRows.map((c) => (
                <tr key={c.id} className={selected.has(c.id) ? 'is-selected' : ''}>
                  <td>
                    <input type="checkbox" aria-label={`Chọn ${c.fullName}`} checked={selected.has(c.id)} onChange={() => toggleSelectOne(c.id)} />
                  </td>
                  <td>{c.fullName ?? '—'}</td>
                  <td>
                    {c.email ?? '—'}
                    <br />
                    <span className="text-on-surface-variant">{c.phone ?? '—'}</span>
                  </td>
                  <td>{age(c.dob) ?? '—'}</td>
                  <td>{c.totalOrders}</td>
                  <td>{formatVnd(c.ltv)}</td>
                  <td><span className={statusPillClass(c.status)}>{STATUS_LABEL[c.status]}</span></td>
                  <td>{customerActions(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          {filtered.length > 0 && (
            <label className="mb-space-sm inline-flex items-center gap-space-xs font-body-md text-body-md text-on-surface cursor-pointer">
              <input type="checkbox" aria-label="Chọn tất cả" checked={selected.size === filtered.length} onChange={toggleSelectAll} />
              Chọn tất cả
            </label>
          )}
          {filtered.length === 0 ? (
            <div className={a.card}>{emptyCustomers}</div>
          ) : (
            <div className="grid grid-cols-3 gap-space-md">
              {pageRows.map((c) => (
                <article key={c.id} className={cx(a.card, 'flex flex-col gap-space-sm', selected.has(c.id) && 'ring-2 ring-primary')}>
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="flex min-w-0 items-start gap-space-xs">
                      <input type="checkbox" className="mt-1" aria-label={`Chọn ${c.fullName}`} checked={selected.has(c.id)} onChange={() => toggleSelectOne(c.id)} />
                      <div className="min-w-0">
                        <button type="button" className={`${a.linkButton} text-left`} onClick={() => openDetail(c)}>{c.fullName ?? '—'}</button>
                        <div className="truncate font-body-md text-body-md text-on-surface-variant">{c.email ?? '—'}</div>
                        <div className="font-label-md text-label-md text-on-surface-variant">{c.phone ?? '—'}</div>
                      </div>
                    </div>
                    <span className={statusPillClass(c.status)}>{STATUS_LABEL[c.status]}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-space-sm">
                    <div><dt className={a.statLabel}>Tuổi</dt><dd className="font-title-md text-title-md text-on-surface">{age(c.dob) ?? '—'}</dd></div>
                    <div><dt className={a.statLabel}>Đơn hàng</dt><dd className="font-title-md text-title-md text-on-surface">{c.totalOrders}</dd></div>
                    <div className="col-span-2"><dt className={a.statLabel}>LTV dự báo</dt><dd className="whitespace-nowrap font-title-md text-title-md text-on-surface">{formatVnd(c.ltv)}</dd></div>
                  </dl>
                  {customerActions(c)}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
      <Pager page={currentPage} totalPages={totalPages} onChange={setPage} />
      {filtered.length > PAGE_SIZE && (
        <p className="mt-1 text-center font-label-md text-label-md text-on-surface-variant">
          Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} trong {filtered.length} khách hàng · “Chọn tất cả” chọn cả {filtered.length} khách đang lọc
        </p>
      )}

      <p className="mt-space-md font-body-md text-body-md text-on-surface-variant">
        "Đơn hàng" là số đơn đã giao; "LTV dự báo" do CRM tính lại khi đơn được giao hoặc hoàn tiền (xem trang Hồ sơ & RFM).
        Không khóa hoặc xóa được khách còn đơn chưa hoàn tất hay yêu cầu hoàn tiền chưa xử lý xong.
        CSKH thêm khách thủ công tại đây; tài khoản mới nhận mật khẩu tạm để đăng nhập, rồi khách tự đổi ở trang hồ sơ.
      </p>

      {detailId && (
        <CustomerDetailPanel key={`${detailId}-${detailVersion}`} customerId={detailId} onClose={() => setDetailId(null)}
          onEdit={(c) => setEditing(c)} />
      )}
      {creating && (
        <CustomerCreateDialog onClose={() => setCreating(false)} onCreated={onCustomerCreated} />
      )}
      {editing && (
        <CustomerEditDialog customer={editing} onClose={() => setEditing(null)}
          onSaved={(message) => { setEditing(null); setDetailVersion((v) => v + 1); refresh(); toast.show(message) }} />
      )}
      {toast.message && <div className={a.toast} role="status">{toast.message}</div>}
    </div>
  )
}

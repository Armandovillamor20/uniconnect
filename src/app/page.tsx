'use client';

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Label as LabelChip } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from 'sonner'
import { memoTitle } from '@/lib/memo-title'
import { colleges } from '@/lib/colleges'
import {
  Megaphone, LayoutDashboard, FileText, Users, MessageSquare,
  Sparkles, Send, Trash2, Edit, Eye, LogOut, Plus, TrendingUp,
  Clock, Star, MessageCircle, AlertCircle, Upload, BookOpen,
  BarChart3, Menu, UserCog,
} from 'lucide-react'

// ============== Types ==============
interface User {
  id: number; email: string; name: string; role: string
  program?: string | null; yearLevel?: string | null
  department?: string | null; officeName?: string | null
  registrationProof?: { revision: string } | null
  isActive?: boolean
  verifiedStudentId?: string | null
  studentId?: string | null
}
interface Category { id: number; name: string; color: string }
interface AnnouncementFeedback {
  id: number
  type: string
  comment: string | null
  createdAt: string
  user: {
    name: string
    program: string | null
    yearLevel: string | null
  }
}
interface Announcement {
  id: number; title: string; content: string; aiSummary: string | null
  aiKeywords: string | null; aiCategorySuggestion: string | null
  targetPrograms: string | null; targetYearLevels: string | null
  targetDepartments: string | null
  status: string; scheduledAt: string | null; publishedAt: string | null
  publishingOffice: string; isVerified: boolean
  createdAt: string
  category?: Category | null
  document?: any
  _count?: { views: number; feedbacks: number; notifications: number }
  author?: { id: number; name: string; officeName: string | null }
  feedbacks?: any[]
}

// ============== API Helpers ==============
const API_BASE = ''
function authHeaders(token: string) {
  return { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
}
async function api(path: string, opts: RequestInit = {}, token?: string) {
  const headers: any = { 'Content-Type': 'application/json', ...(opts.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`
  // For FormData, drop the JSON content-type so the browser sets the boundary
  if (opts.body instanceof FormData) delete headers['Content-Type']
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

async function downloadDocument(doc: { fileUrl: string; fileName: string }, token: string) {
  try {
    const res = await fetch(doc.fileUrl, { headers: authHeaders(token) })
    if (!res.ok) throw new Error('Could not download document')
    const url = URL.createObjectURL(await res.blob())
    const link = document.createElement('a')
    link.href = url
    link.download = doc.fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } catch { toast.error('Could not download document') }
}

// ============== Main Page ==============
export default function Home() {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [mounted, setMounted] = useState(false)

  const [sessionNotice, setSessionNotice] = useState('')

  useEffect(() => {
    let active = true
    const restore = async () => {
      const savedToken = localStorage.getItem('uniconnect_token')
      if (!savedToken) {
        if (active) setMounted(true)
        return
      }
      try {
        const response = await fetch('/api/auth/me', { headers: authHeaders(savedToken) })
        if (response.status === 401 || response.status === 403) {
          if (active) {
            localStorage.removeItem('uniconnect_token')
            localStorage.removeItem('uniconnect_user')
            setSessionNotice('Your session has ended. Please sign in again.')
          }
          return
        }
        if (!response.ok) throw new Error('Session check failed')
        const result = await response.json()
        if (!['SUPER_ADMIN', 'ADMIN', 'OFFICE'].includes(result.user?.role)) {
          if (active) {
            localStorage.removeItem('uniconnect_token')
            localStorage.removeItem('uniconnect_user')
            setSessionNotice('Please sign in with an administrator or office account.')
          }
          return
        }
        if (active) { setToken(savedToken); setUser(result.user) }
      } catch {
        if (active) setSessionNotice('Could not check your session. Please check the server connection and sign in again.')
      } finally {
        if (active) setMounted(true)
      }
    }
    void restore()
    return () => { active = false }
  }, [])

  const handleLogin = (t: string, u: User) => {
    localStorage.setItem('uniconnect_token', t)
    localStorage.setItem('uniconnect_user', JSON.stringify(u))
    setToken(t)
    setUser(u)
  }

  const handleLogout = async () => {
    try { if (token) await api('/api/auth/logout', { method: 'POST' }, token) }
    catch { toast.error('Server sign-out failed. Try again.'); return }
    localStorage.removeItem('uniconnect_token')
    localStorage.removeItem('uniconnect_user')
    setToken(null)
    setUser(null)
  }

  if (!mounted) {
    return <div className="min-h-screen flex items-center justify-center">Loading UniConnect...</div>
  }

  if (!token || !user) {
    return <LoginScreen onLogin={handleLogin} notice={sessionNotice} />
  }

  return <AdminApp token={token} user={user} onLogout={handleLogout} />
}

// ============== Login Screen ==============
function LoginScreen({ onLogin, notice }: { onLogin: (t: string, u: User) => void; notice?: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const submit = async () => {
    setLoading(true)
    try {
      const r = await api('/api/auth/login', {
        method: 'POST', body: JSON.stringify({ email, password }),
      })
      if (!['SUPER_ADMIN', 'ADMIN', 'OFFICE'].includes(r.user.role)) throw new Error('Admin or office access required')
      onLogin(r.token, r.user)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f7ff] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-md space-y-5">
        <div className="rounded-3xl bg-gradient-to-br from-[#1c0ed7] to-[#100778] p-7 text-white shadow-xl shadow-blue-950/10 sm:p-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f7bc08] text-[#1c0ed7]"><Megaphone className="h-7 w-7" /></div>
          <p className="mt-6 text-xs font-bold tracking-[0.16em] text-[#f7bc08]">YOUR CAMPUS, CONNECTED</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">UniConnect</h1>
          <p className="mt-2 text-sm leading-6 text-white/85">Your space to share updates and keep your campus informed.</p>
        </div>
        <Card className="rounded-3xl border-[#e5e7f3] shadow-lg shadow-blue-950/5">
          <CardHeader className="px-6 pt-7">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1c0ed7]">Admin portal</p>
            <CardTitle className="text-2xl text-[#171b3b]">Welcome back</CardTitle>
            <CardDescription>Sign in with your administrator or office account.</CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-7">
            {notice && <p role="status" className="mb-4 rounded-lg bg-[#eeedff] p-3 text-sm text-[#1c0ed7]">{notice}</p>}
            <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); void submit() }}>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" required className="h-11 bg-[#f6f7ff]" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required className="h-11 bg-[#f6f7ff] pr-16" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#1c0ed7]" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                </div>
              </div>
              <Button type="submit" className="h-11 w-full bg-[#1c0ed7] hover:bg-[#160ba9]" disabled={loading}>{loading ? 'Please wait...' : 'Sign In'}</Button>
            </form>
          </CardContent>
        </Card>
        <p className="text-center text-xs font-medium text-slate-500">Stay informed. Stay connected.</p>
      </div>
    </div>
  )
}

// ============== Admin App Shell ==============
function AdminApp({ token, user, onLogout }: { token: string; user: User; onLogout: () => void }) {
  const [tab, setTab] = useState('dashboard')
  const [announcementStatus, setAnnouncementStatus] = useState('ALL')

  const [menuOpen, setMenuOpen] = useState(false)
  const canManageStudents = ['SUPER_ADMIN', 'ADMIN'].includes(user.role)
  const sections = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'categories', label: 'Categories', icon: BookOpen },
    ...(canManageStudents ? [{ id: 'students', label: 'Students', icon: Users }] : []),
    ...(user.role === 'SUPER_ADMIN' ? [{ id: 'accounts', label: 'Accounts', icon: UserCog }] : []),
  ]
  const navigation = (
    <nav aria-label="Admin sections" className="space-y-1 p-3">
      {sections.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" aria-current={tab === id ? 'page' : undefined}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-primary aria-[current=page]:bg-[#eeedff] aria-[current=page]:text-primary"
          onClick={() => {
            if (tab !== id) setAnnouncementStatus('ALL')
            setTab(id)
            setMenuOpen(false)
          }}>
          <Icon aria-hidden="true" className="size-4" />{label}
        </button>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f7ff]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#e5e7f3] bg-white/95 shadow-sm backdrop-blur">
        <div className="flex h-16 items-center px-4 sm:px-6 justify-between gap-3">
          <div className="flex items-center gap-3">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation"><Menu /></Button>
              </SheetTrigger>
              <SheetContent side="left" aria-describedby={undefined} className="w-64 gap-0 overflow-y-auto">
                <SheetTitle className="border-b p-4">UniConnect Admin</SheetTitle>
                {navigation}
              </SheetContent>
            </Sheet>
            <div className="w-10 h-10 rounded-xl bg-[#1c0ed7] flex items-center justify-center text-[#f7bc08]">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight">UniConnect</h1>
              <p className="text-[11px] text-slate-500 leading-tight">Admin Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-900">{user.name} {user.role === 'SUPER_ADMIN' && '(Super admin)'}</p>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-[#eeedff] text-[#1c0ed7] flex items-center justify-center font-semibold text-sm">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <Button variant="ghost" size="sm" onClick={onLogout}>
              <LogOut className="w-4 h-4" /> Logout
            </Button>
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-56 shrink-0 self-start overflow-y-auto border-r border-[#e5e7f3] bg-white pt-3 md:block">
          {navigation}
        </aside>
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 p-4 sm:p-6 lg:px-8">
          {tab === 'dashboard' && <DashboardTab user={user} token={token} onAnnouncementsClick={status => { setAnnouncementStatus(status); setTab('announcements') }} onStudentsClick={canManageStudents ? () => setTab('students') : undefined} />}
          {tab === 'announcements' && <AnnouncementsTab token={token} initialStatus={announcementStatus} />}
          {tab === 'documents' && <DocumentsTab token={token} />}
          {tab === 'analytics' && <AnalyticsTab token={token} />}
          {tab === 'categories' && <CategoriesTab token={token} />}
          {tab === 'students' && canManageStudents && <StudentsTab token={token} />}
          {tab === 'accounts' && user.role === 'SUPER_ADMIN' && <AccountsTab token={token} />}
        </main>
      </div>

      <footer className="mt-auto border-t border-[#e5e7f3] bg-white py-4 px-6 text-center text-xs text-slate-500">
        UniConnect · AI-Assisted University Announcement Management System · BSCS Thesis
      </footer>
    </div>
  )
}

function AccountsTab({ token }: { token: string }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('ADMIN')
  const [department, setDepartment] = useState('')
  const [officeName, setOfficeName] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      await api('/api/admin/accounts', { method: 'POST', body: JSON.stringify({ name, email, password, role, officeName, department: role === 'ADMIN' ? department : null }) }, token)
      toast.success('Account created successfully')
      setName(''); setEmail(''); setPassword(''); setOfficeName(''); setRole('ADMIN'); setDepartment('')
    } catch (error: any) { toast.error(error.message) }
    finally { setLoading(false) }
  }
  return <div className="max-w-xl space-y-6">
    <div><p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-[#1c0ed7]">Administration</p><h2 className="text-2xl font-bold text-slate-900">Accounts</h2><p className="mt-1 text-sm text-slate-500">Create an administrator or university office account.</p></div>
    <Card className="border-[#e5e7f3] shadow-sm"><CardHeader><CardTitle>Create account</CardTitle><CardDescription>Enter the details for the new staff member.</CardDescription></CardHeader><CardContent>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="account-name">Full name</Label><Input id="account-name" value={name} onChange={e => setName(e.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="account-email">Email</Label><Input id="account-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="account-password">Password</Label><Input id="account-password" type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="account-role">Account type</Label><Select value={role} onValueChange={setRole}><SelectTrigger id="account-role" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ADMIN">Administrator</SelectItem><SelectItem value="OFFICE">University Office</SelectItem></SelectContent></Select></div>
        {role === 'ADMIN' && <div className="space-y-2">
          <Label htmlFor="account-college">Designated college</Label>
          <Select required value={department} onValueChange={setDepartment}>
            <SelectTrigger id="account-college" className="w-full"><SelectValue placeholder="Choose a college" /></SelectTrigger>
            <SelectContent>{colleges.map(college => <SelectItem key={college} value={college}>{college}</SelectItem>)}</SelectContent>
          </Select>
        </div>}
        {role === 'OFFICE' && <div className="space-y-2"><Label htmlFor="account-office">Office name</Label><Input id="account-office" value={officeName} onChange={e => setOfficeName(e.target.value)} required /></div>}
        <Button type="submit" disabled={loading}>{loading ? 'Creating...' : 'Create account'}</Button>
      </form>
    </CardContent></Card>
  </div>
}

function StudentsTab({ token }: { token: string }) {
  const [students, setStudents] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<User | null>(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [photoReady, setPhotoReady] = useState(false)
  const [savingReview, setSavingReview] = useState(false)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    setError('')
    api('/api/admin/students', {}, token)
      .then(data => setStudents(data.students))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [token, refresh])

  useEffect(() => {
    const revision = selected?.registrationProof?.revision
    if (!selected || !revision) return
    const controller = new AbortController()
    let preview = ''
    fetch('/api/admin/students/' + selected.id + '/registration-proof?revision=' + encodeURIComponent(revision), {
      headers: authHeaders(token), signal: controller.signal,
    }).then(async res => {
      if (!res.ok) throw new Error('The photo is unavailable. Close the review and refresh the list.')
      const blob = await res.blob()
      if (controller.signal.aborted) return
      preview = URL.createObjectURL(blob)
      setPhotoUrl(preview)
    }).catch(error => { if (!controller.signal.aborted) setPhotoError(error.message) })
    return () => {
      controller.abort()
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [selected, token])

  function openReview(student: User) {
    setPhotoUrl('')
    setPhotoReady(false)
    setPhotoError('')
    setSelected(student)
  }

  const query = search.trim().toLowerCase()
  async function changeStatus(student: User) {
    const isActive = !student.isActive
    if (!isActive && !window.confirm(`Deactivate ${student.name} (${student.email})? This ends their sessions and blocks sign-in until an administrator reactivates the account.`)) return
    setUpdatingId(student.id)
    try {
      const result = await api('/api/admin/students/' + student.id, {
        method: 'PATCH', body: JSON.stringify({ isActive }),
      }, token)
      setStudents(previous => previous.map(account => account.id === student.id ? { ...account, isActive: result.isActive } : account))
      setRefresh(value => value + 1)
      toast.success(isActive ? 'Student account reactivated' : 'Student account deactivated')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Unable to update student status') }
    finally { setUpdatingId(null) }
  }
  async function review(student: User, approve: boolean) {
    setSavingReview(true)
    try {
      const result = await api('/api/admin/students', { method: 'PATCH', body: JSON.stringify({
        id: student.id, approve, revision: student.registrationProof?.revision,
      }) }, token)
      setStudents(previous => previous.map(s => s.id === student.id ? { ...s, verifiedStudentId: result.verifiedStudentId } : s))
      setSelected(null)
      toast.success(approve ? 'Student approved' : 'Approval revoked')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Review failed') }
    finally { setSavingReview(false) }
  }
  const filtered = students.filter(student => [student.name, student.email, student.studentId, student.department, student.program, student.yearLevel]
    .some(value => value?.toLowerCase().includes(query)))

  return <div className="space-y-6 max-w-6xl">
    <div><p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-[#1c0ed7]">People</p><h2 className="text-2xl font-bold text-slate-900">Students</h2><p className="mt-1 text-sm text-slate-500">Review each Certificate of Registration and approve the student after confirming their enrollment details.</p></div>
    <Card><CardContent className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><Input aria-label="Search students" placeholder="Search by name, ID, email or program" value={search} onChange={e => setSearch(e.target.value)} className="max-w-md" />{!loading && !error && <span className="text-xs text-slate-500">{filtered.length} of {students.length} students</span>}</div>
      {loading ? <p>Loading students...</p> : error ? <p role="alert" className="text-red-600">{error}</p> : filtered.length === 0 ? <p className="text-slate-500">{query ? 'No students match your search.' : 'No students have registered yet.'}</p> :
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm text-left">
          <thead><tr className="border-b text-slate-500"><th className="p-3">Name</th><th className="p-3">Student ID</th><th className="p-3">Email</th><th className="p-3">College</th><th className="p-3">Program</th><th className="p-3">Year</th><th>Campus verification</th><th className="p-2">Account status</th><th className="p-2">Actions</th></tr></thead>
          <tbody>{filtered.map(student => <tr key={student.id} className="border-b last:border-0"><td className="p-3">{student.name}</td><td className="p-3">{student.studentId || '—'}</td><td className="p-3">{student.email}</td><td className="p-3">{student.department || '—'}</td><td className="p-3">{student.program || '—'}</td><td className="p-3">{student.yearLevel || '—'}</td><td className="space-x-2">
            {student.registrationProof && !student.verifiedStudentId && <span className="text-sm font-medium text-amber-800">Pending review</span>}
            {student.verifiedStudentId && <span className="text-sm font-medium text-green-700">Campus verified</span>}
            {student.registrationProof && <Button variant="outline" size="sm" onClick={() => openReview(student)}>View COR</Button>}
            {student.verifiedStudentId && <Button variant="ghost" size="sm" disabled={savingReview} onClick={() => review(student, false)}>Revoke approval</Button>}
            {!student.registrationProof && !student.verifiedStudentId && <span className="text-sm text-slate-500">Awaiting COR</span>}
          </td><td className="p-2"><Badge variant={student.isActive ? 'secondary' : 'outline'}>{student.isActive ? 'Active' : 'Inactive'}</Badge></td>
          <td className="p-2"><Button variant="outline" size="sm" disabled={updatingId !== null} onClick={() => changeStatus(student)}>
            {updatingId === student.id ? 'Saving...' : student.isActive ? 'Deactivate' : 'Reactivate'}
          </Button></td></tr>)}</tbody>
        </table></div>}
    </CardContent></Card>
    <Button variant="outline" onClick={() => setRefresh(value => value + 1)}>Refresh students</Button>
    <Dialog open={selected !== null} onOpenChange={open => { if (!open && !savingReview) setSelected(null) }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review COR for {selected?.name}</DialogTitle>
          <p className="text-sm text-slate-600">{[selected?.studentId, selected?.email, selected?.program, selected?.yearLevel, selected?.department].filter(Boolean).join(' / ')}</p>
        </DialogHeader>
        {photoError ? <p role="alert">{photoError}</p> : photoUrl ? (
          /* A private image fetched with the admin bearer token. */
          <img src={photoUrl} className="w-full object-contain" alt="Submitted Certificate of Registration"
            onLoad={() => setPhotoReady(true)} onError={() => setPhotoError('Could not display this photo.')} />
        ) : <p role="status">Loading COR photo...</p>}
        {!selected?.verifiedStudentId && <DialogFooter>
          <Button disabled={!photoReady || !!photoError || savingReview} onClick={() => selected && review(selected, true)}>Approve student</Button>
        </DialogFooter>}
      </DialogContent>
    </Dialog>

  </div>
}

// ============== Dashboard Tab ==============
function DashboardTab({ user, token, onStudentsClick, onAnnouncementsClick }: { user: User; token: string; onStudentsClick?: () => void; onAnnouncementsClick: (status: string) => void }) {
  const [feedback, setFeedback] = useState<FeedbackFilter | null>(null)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/analytics', { headers: authHeaders(token) })
      .then((d) => setData(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [token])

  if (loading) return <div className="py-12 text-center text-slate-500">Loading dashboard...</div>
  if (error || !data) return <div role="alert" className="rounded-xl border bg-white p-6 text-sm text-red-700">Could not load dashboard: {error || 'No data available'}</div>

  const s = data.summary
  return (
    <div className="space-y-6 max-w-6xl">
      <div className="rounded-2xl bg-gradient-to-r from-[#1c0ed7] to-[#100778] p-6 text-white sm:p-8">
        {user.role === 'ADMIN' && user.department && <p className="mb-2 text-sm font-semibold text-[#ffdc72]">{user.department}</p>}
        <h2 className="text-2xl font-bold">{user.role === 'SUPER_ADMIN' ? 'Super Admin Dashboard' : user.role === 'ADMIN' ? 'Admin Dashboard' : 'Office Dashboard'}</h2>
        <p className="mt-2 text-sm text-white/80">Overview of university announcements and student engagement</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Megaphone} label="Total Announcements" onClick={() => onAnnouncementsClick('ALL')} value={s.totalAnnouncements} color="teal" />
        <StatCard icon={Send} label="Published" onClick={() => onAnnouncementsClick('PUBLISHED')} value={s.publishedAnnouncements} color="green" />
        {onStudentsClick ? <button type="button" onClick={onStudentsClick} className="text-left rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1c0ed7]" aria-label={`View all ${s.totalStudents} students`}><StatCard icon={Users} label="Students" value={s.totalStudents} color="purple" /></button> : <StatCard icon={Users} label="Students" value={s.totalStudents} color="purple" />}
        <StatCard icon={Eye} label="Total Views" value={s.totalViews} color="cyan" />
        <StatCard icon={MessageCircle} label="Comments" onClick={() => setFeedback('COMMENT')} value={s.totalComments} color="orange" />
        <StatCard icon={Star} label="Ratings" onClick={() => setFeedback('REACTION')} value={s.totalReactions} color="pink" />
        <StatCard icon={MessageSquare} label="Total Feedback" onClick={() => setFeedback('ALL')} value={s.totalFeedbacks} color="blue" />
        <StatCard icon={TrendingUp} label="Feedback per 100 views" value={s.totalViews > 0 ? `${Math.round((s.totalFeedbacks / s.totalViews) * 100)}` : '0'} color="amber" />
      </div>


      {feedback && <Dialog open onOpenChange={open => { if (!open) setFeedback(null) }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{{ COMMENT: 'Comments', REACTION: 'Ratings', ALL: 'Total Feedback' }[feedback]}</DialogTitle></DialogHeader>
          <FeedbackList token={token} filter={feedback} />
        </DialogContent>
      </Dialog>}

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Announcements</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="max-h-72">
              <div className="space-y-3">
                {data.recentAnnouncements.map((a: any) => (
                  <div key={a.id} className="flex items-start justify-between border-b pb-2 last:border-0">
                    <div className="space-y-1 flex-1">
                      <p className="text-sm font-medium text-slate-900 line-clamp-1">{a.title}</p>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span><Eye className="w-3 h-3 inline mr-1" />{a._count.views}</span>
                        <span><MessageCircle className="w-3 h-3 inline mr-1" />{a._count.feedbacks}</span>
                      </div>
                    </div>
                    <Badge variant={a.status === 'PUBLISHED' ? 'default' : 'secondary'} className="text-[10px]">
                      {a.status}
                    </Badge>
                  </div>
                ))}
                {data.recentAnnouncements.length === 0 && (
                  <p className="text-sm text-slate-500 text-center py-4">No announcements yet</p>
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Feedback Sentiment</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.feedbackBySentiment.map((f: any) => (
                <div key={f.sentiment || 'none'} className="flex items-center justify-between">
                  <Badge variant="outline" className={
                    f.sentiment === 'positive' ? 'bg-green-50 text-green-700 border-green-200' :
                    f.sentiment === 'negative' ? 'bg-red-50 text-red-700 border-red-200' :
                    'bg-slate-50 text-slate-700 border-slate-200'
                  }>
                    {f.sentiment || 'unanalyzed'}
                  </Badge>
                  <span className="text-sm font-medium text-slate-900">{f._count}</span>
                </div>
              ))}
              {data.feedbackBySentiment.length === 0 && (
                <p className="text-sm text-slate-500 text-center py-4">No feedback yet</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

type FeedbackFilter = 'ALL' | 'COMMENT' | 'REACTION'
function formatRating(value: string | null) {
  if (value && /^[1-5]$/.test(value)) return value + (value === '1' ? ' star' : ' stars')
  const legacyLabels: Record<string, string> = { like: 'Helpful', love: 'Love', confused: 'Confused' }
  return value ? legacyLabels[value] ?? value : 'Rating unavailable'
}
type FeedbackRow = { id: number; type: string; comment: string | null; reaction: string | null; createdAt: string; user: { name: string }; announcement: { title: string } }

function FeedbackList({ token, filter }: { token: string; filter: FeedbackFilter }) {
  const [items, setItems] = useState<FeedbackRow[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [before, setBefore] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (filter !== 'ALL') params.set('type', filter)
    if (before) params.set('before', String(before))
    api('/api/analytics/feedback?' + params, { signal: controller.signal }, token)
      .then(page => {
        if (controller.signal.aborted) return
        setItems(previous => before ? [...previous, ...page.items] : page.items)
        setNext(page.next)
      })
      .catch(err => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [attempt, before, filter, token])
  return <div className="max-h-[65vh] overflow-y-auto space-y-3">
    {items.map(item => <article key={item.id} className="border-b pb-3 text-sm">
      <p className="font-semibold">{item.announcement.title}</p>
      <p className="text-xs text-slate-600">{item.user.name} &middot; {new Date(item.createdAt).toLocaleString()}</p>
      <p className="mt-1 whitespace-pre-wrap break-words">{item.type === 'COMMENT' ? item.comment : formatRating(item.reaction)}</p>
    </article>)}
    {loading ? <p role="status">Loading feedback...</p> : error ? <div role="alert">{error} <Button variant="outline" onClick={() => { setError(''); setLoading(true); setAttempt(n => n + 1) }}>Retry</Button></div>
      : next ? <Button variant="outline" onClick={() => { setLoading(true); setBefore(next) }}>Load more</Button>
      : items.length === 0 && <p>No feedback to display.</p>}
  </div>
}

function StatCard({ icon: Icon, label, value, color, onClick }: any) {
  const colors: any = {
    teal: 'bg-[#eeedff] text-[#1c0ed7]',
    green: 'bg-green-50 text-green-700',
    purple: 'bg-purple-50 text-purple-700',
    cyan: 'bg-cyan-50 text-cyan-700',
    orange: 'bg-orange-50 text-orange-700',
    pink: 'bg-pink-50 text-pink-700',
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-50 text-amber-700',
  }
  const card = (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colors[color] || colors.teal}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-xl font-bold text-slate-900">{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
  return onClick ? <button type="button" onClick={onClick} className="rounded-xl text-left hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1c0ed7]">{card}</button> : card
}

// ============== Announcements Tab ==============
function AnnouncementsTab({ token, initialStatus }: { token: string; initialStatus: string }) {
  const [items, setItems] = useState<Announcement[]>([])
  const [offices, setOffices] = useState<string[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [documents, setDocuments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [a, c, d] = await Promise.all([
        api('/api/announcements', { headers: authHeaders(token) }),
        api('/api/categories'),
        api('/api/documents', { headers: authHeaders(token) }),
      ])
      setItems(a.announcements)
      setOffices(a.publishingOffices)
      setCategories(c.categories)
      setDocuments(d.documents)
    } catch (e: any) {
      setError(e.message)
      toast.error(e.message)
    } finally { setLoading(false) }
  }

   
  useEffect(() => {
    let active = true
    Promise.all([
      api('/api/announcements', { headers: authHeaders(token) }),
      api('/api/categories'),
      api('/api/documents', { headers: authHeaders(token) }),
    ]).then(([a, c, d]) => {
      if (active) { setItems(a.announcements); setOffices(a.publishingOffices); setCategories(c.categories); setDocuments(d.documents) }
    }).catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token])

  const filteredItems = items.filter(a => (statusFilter === 'ALL' || a.status === statusFilter) && `${a.title} ${a.publishingOffice}`.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Announcements</h2>
          <p className="text-sm text-slate-500">Create, schedule, and manage official university announcements</p>
        </div>
        <Button className="bg-[#1c0ed7] hover:bg-[#160ba9]" onClick={() => { setEditing(null); setShowForm(true) }}>
          <Plus className="w-4 h-4" /> New Announcement
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-[#e5e7f3] bg-white p-4 sm:flex-row">
        <Input aria-label="Search announcements" placeholder="Search by title or office" value={query} onChange={e => setQuery(e.target.value)} className="sm:max-w-sm" />
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger aria-label="Filter by status" className="w-full sm:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All statuses</SelectItem><SelectItem value="DRAFT">Draft</SelectItem><SelectItem value="PUBLISHED">Published</SelectItem><SelectItem value="SCHEDULED">Scheduled</SelectItem><SelectItem value="ARCHIVED">Archived</SelectItem></SelectContent></Select>
        {!loading && !error && <span className="self-center text-xs text-slate-500 sm:ml-auto">{filteredItems.length} of {items.length} announcements</span>}
      </div>
      {loading ? (
        <div className="text-center text-slate-500 py-12">Loading...</div>
      ) : error ? (
        <Card><CardContent className="space-y-3 py-10 text-center"><p role="alert" className="text-sm text-red-700">Could not load announcements: {error}</p><Button variant="outline" onClick={load}>Try again</Button></CardContent></Card>
      ) : filteredItems.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Megaphone className="w-10 h-10 mx-auto text-slate-300 mb-3" />
            <p className="text-slate-500">{items.length ? 'No announcements match these filters.' : 'No announcements yet. Create your first one.'}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((a) => (
            <AnnouncementRow key={a.id} a={a} token={token} onEdit={(an) => { setEditing(an); setShowForm(true) }} onChanged={load} />
          ))}
        </div>
      )}

      {showForm && (
        <AnnouncementForm
          token={token}
          categories={categories}
          documents={documents}
          editing={editing}
          offices={offices}
          onClose={() => { setShowForm(false); setEditing(null) }}
          onSaved={() => { setShowForm(false); setEditing(null); load() }}
        />
      )}
    </div>
  )
}

function AnnouncementRow({ a, token, onEdit, onChanged }: any) {
  const [showDetail, setShowDetail] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState<AnnouncementFeedback[] | null>(null)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState<string | null>(null)

  const loadComments = async () => {
    if (commentsLoading) return
    setCommentsLoading(true)
    setCommentsError(null)
    try {
      const result = await api(`/api/announcements/${a.id}/feedback`, {
        headers: authHeaders(token),
      })
      setComments(
        (result.feedbacks as AnnouncementFeedback[]).filter(
          (feedback) => feedback.type === 'COMMENT'
        )
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load comments'
      setCommentsError(message)
      toast.error(message)
    } finally {
      setCommentsLoading(false)
    }
  }

  const del = async () => {
    if (!confirm('Delete this announcement?')) return
    try {
      await api(`/api/announcements/${a.id}`, { method: 'DELETE', headers: authHeaders(token) })
      toast.success('Announcement deleted')
      onChanged()
    } catch (e: any) { toast.error(e.message) }
  }

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              {a.category && <Badge style={{ backgroundColor: a.category.color + '20', color: a.category.color, borderColor: a.category.color + '40' }}>{a.category.name}</Badge>}
              <Badge variant={a.status === 'PUBLISHED' ? 'default' : a.status === 'SCHEDULED' ? 'secondary' : 'outline'}>
                {a.status}
              </Badge>
              {a.aiSummary && (
                <Badge variant="outline" className="bg-[#eeedff] text-[#1c0ed7] border-[#d7d3ff]">
                  <Sparkles className="w-3 h-3 mr-1" /> AI Summarized
                </Badge>
              )}
            </div>
            <h3 className="font-semibold text-slate-900 line-clamp-1">{a.title}</h3>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-3">
              <span>{a.publishingOffice}</span>
              <span>·</span>
              <span><Clock className="w-3 h-3 inline mr-1" />{new Date(a.createdAt).toLocaleDateString()}</span>
              {a._count && (<>
                <span>·</span>
                <span><Eye className="w-3 h-3 inline mr-1" />{a._count.views}</span>
                <span><MessageCircle className="w-3 h-3 inline mr-1" />{a._count.feedbacks}</span>
              </>)}
            </p>
            {a.targetPrograms || a.targetYearLevels || a.targetDepartments ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {a.targetPrograms?.split(',').map((p: string) => <Badge key={p} variant="secondary" className="text-[10px]">{p.trim()}</Badge>)}
                {a.targetYearLevels?.split(',').map((p: string) => <Badge key={p} variant="secondary" className="text-[10px]">{p.trim()}</Badge>)}
                {a.targetDepartments?.split(',').map((p: string) => <Badge key={p} variant="secondary" className="text-[10px]">{p.trim()}</Badge>)}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant={showComments ? 'secondary' : 'ghost'}
              aria-expanded={showComments}
              aria-label={showComments ? 'Hide comments' : 'View comments'}
              onClick={() => {
                const next = !showComments
                setShowComments(next)
                if (next && comments === null && !commentsLoading) loadComments()
              }}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Comments</span>
            </Button>
            <Button
              size="sm"
              variant={showDetail ? 'secondary' : 'ghost'}
              aria-expanded={showDetail}
              aria-controls={`announcement-detail-${a.id}`}
              onClick={() => setShowDetail(!showDetail)}
            >
              <Eye className="w-4 h-4" />
              <span>{showDetail ? 'Hide announcement' : 'View announcement'}</span>
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onEdit(a)}><Edit className="w-4 h-4" /></Button>
            <Button size="sm" variant="ghost" onClick={del}><Trash2 className="w-4 h-4 text-red-600" /></Button>
          </div>
        </div>

        {showComments && (
          <div className="mt-4 border-t pt-4">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageCircle className="h-4 w-4" />
              Comments
            </h4>
            {commentsLoading ? (
              <p className="text-sm text-slate-500">Loading comments...</p>
            ) : commentsError ? (
              <div className="flex items-center gap-3">
                <p className="text-sm text-red-600">{commentsError}</p>
                <Button size="sm" variant="outline" onClick={loadComments}>Retry</Button>
              </div>
            ) : comments?.length ? (
              <div className="space-y-3">
                {comments.map((comment) => (
                  <div key={comment.id} className="rounded-lg border bg-slate-50 p-3">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{comment.user.name}</p>
                      <time className="text-xs text-slate-500" dateTime={comment.createdAt}>
                        {new Date(comment.createdAt).toLocaleString()}
                      </time>
                    </div>
                    {(comment.user.program || comment.user.yearLevel) && (
                      <p className="mb-2 text-xs text-slate-500">
                        {[comment.user.program, comment.user.yearLevel].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap text-sm text-slate-700">
                      {comment.comment || 'No comment text.'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No comments on this announcement yet.</p>
            )}
          </div>
        )}

        {showDetail && (
          <div id={`announcement-detail-${a.id}`} className="mt-4 pt-4 border-t space-y-3">
            <h4 className="font-semibold text-slate-900 break-words">{a.title}</h4>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Full Content</p>
              <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{a.content}</p>
            </div>
            {a.document && (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Attached document</p>
                <button onClick={() => downloadDocument(a.document, token)} className="text-sm text-[#1c0ed7] underline break-all">{a.document.fileName}</button>
              </div>
            )}
            {a.aiSummary && (
              <div className="rounded-md bg-[#eeedff] border border-[#d7d3ff] p-3">
                <p className="text-xs font-medium text-[#1c0ed7] mb-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> AI Student-Friendly Summary
                </p>
                <p className="text-sm text-slate-800">{a.aiSummary}</p>
              </div>
            )}
            {a.aiKeywords && (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">AI Keywords</p>
                <div className="flex flex-wrap gap-1">
                  {a.aiKeywords.split(',').map((k: string, i: number) => (
                    <Badge key={i} variant="outline" className="text-[10px]">{k.trim()}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function AnnouncementForm({ token, categories, documents, editing, offices, onClose, onSaved }: any) {
  const [title, setTitle] = useState(editing?.title || '')
  const [content, setContent] = useState(editing?.content || '')
  const [categoryId, setCategoryId] = useState(String(editing?.categoryId || ''))
  const [status, setStatus] = useState(editing?.status || 'DRAFT')
  const [targetPrograms, setTargetPrograms] = useState(editing?.targetPrograms || '')
  const [targetYearLevels, setTargetYearLevels] = useState(editing?.targetYearLevels || '')
  const [selectedColleges, setSelectedColleges] = useState<string[]>((editing?.targetDepartments || '').split(',').map((v: string) => v.trim()).filter(Boolean))
  const targetDepartments = selectedColleges.join(',')
  const [publishingOffice, setPublishingOffice] = useState<string>(editing?.publishingOffice?.trim() || '')
  const [documentId, setDocumentId] = useState(String(editing?.documentId || ''))
  const [availableDocuments, setAvailableDocuments] = useState<any[]>(documents)
  const [documentUploading, setDocumentUploading] = useState(false)
  const [scheduledAt, setScheduledAt] = useState(() => {
    if (!editing?.scheduledAt) return ''
    const date = new Date(editing.scheduledAt)
    if (Number.isNaN(date.getTime())) return ''
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  })
  const [generating, setGenerating] = useState(false)
  const [aiPreview, setAiPreview] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  // Track the in-progress draft id so Preview AI + Publish update the same record
  const [draftId, setDraftId] = useState<number | null>(editing?.id || null)

  const selectDocument = (document: any) => {
    const text = document.extractedText?.trim() || ''
    const nextTitle = memoTitle(text, document.fileName)
    if ((title.trim() && title !== nextTitle || content.trim() && text && content !== text) &&
        !window.confirm('Use the selected memo to replace the current announcement title and content?')) return false
    setDocumentId(String(document.id))
    setTitle(nextTitle)
    if (text) setContent(text)
    setAiPreview(null)
    return true
  }

  const selectFromLibrary = async (id: string) => {
    const memo = availableDocuments.find(item => String(item.id) === id)
    if (!memo) return
    if (memo.extractedText?.replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, '').trim()) {
      selectDocument(memo)
      return
    }
    setDocumentUploading(true)
    try {
      const result = await api('/api/documents/' + id, { method: 'POST' }, token)
      const updated = { ...memo, extractedText: result.extractedText }
      setAvailableDocuments(current => current.map(item => item.id === memo.id ? updated : item))
      selectDocument(updated)
      if (result.warning) toast.warning(result.warning)
    } catch (error) {
      toast.warning(error instanceof Error ? error.message : 'Could not read the memo.')
    } finally { setDocumentUploading(false) }
  }

  const uploadLinkedDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return

    setDocumentUploading(true)
    try {
      const formData = new FormData()
      files.forEach(file => formData.append('file', file))
      formData.append('extractedText', '')
      const result = await api('/api/documents', {
        method: 'POST',
        headers: authHeaders(token),
        body: formData,
      })
      const uploadedDocument = result.document
      setAvailableDocuments((current) => [
        uploadedDocument,
        ...current.filter((document) => document.id !== uploadedDocument.id),
      ])
      if (!selectDocument(uploadedDocument)) return
      if (result.extractionWarning) {
        toast.warning(result.extractionWarning, { duration: 10000 })
      } else {
        toast.success('Memo attached. Review the title and content before publishing.')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to upload document')
    } finally {
      setDocumentUploading(false)
      e.target.value = ''
    }
  }

  const generatePreview = async () => {
    if (!publishingOffice) { toast.error('Choose a publishing office'); return }
    if (!title || !content) { toast.error('Title and content required'); return }
    setGenerating(true)
    try {
      let r: any
      if (draftId) {
        // Update existing draft (regenerate AI)
        r = await api(`/api/announcements/${draftId}`, {
          method: 'PATCH',
          headers: authHeaders(token),
          body: JSON.stringify({
            title, content, categoryId: categoryId || null,
            targetPrograms: targetPrograms || null,
            targetYearLevels: targetYearLevels || null,
            targetDepartments: targetDepartments || null,
            status: 'DRAFT', publishingOffice,
            documentId: documentId || null,
            regenerateAI: true,
          }),
        })
      } else {
        // Create a new draft with AI processing
        r = await api('/api/announcements', {
          method: 'POST',
          headers: authHeaders(token),
          body: JSON.stringify({
            title, content, categoryId: categoryId || null,
            targetPrograms: targetPrograms || null,
            targetYearLevels: targetYearLevels || null,
            targetDepartments: targetDepartments || null,
            status: 'DRAFT', publishingOffice,
            documentId: documentId || null,
            generateAI: true,
          }),
        })
        setDraftId(r.announcement.id)
      }
      setAiPreview({
        summary: r.announcement.aiSummary,
        keywords: r.announcement.aiKeywords,
        suggestion: r.announcement.aiCategorySuggestion,
      })
      if (r.announcement.aiSummary) toast.success('AI processing complete!')
      else toast.error('Could not generate a summary. Check the AI configuration and try again.')
    } catch (e: any) { toast.error(e.message) }
    finally { setGenerating(false) }
  }

  const save = async (overrideStatus?: string) => {
    if (!publishingOffice) { toast.error('Choose a publishing office'); return }
    if (!title.trim() || !content.trim()) { toast.error('Enter a title and announcement content'); return }
    if ((overrideStatus || status) === 'SCHEDULED' && !scheduledAt) { toast.error('Choose a scheduled date and time'); return }
    setSaving(true)
    try {
      const finalStatus = overrideStatus || status
      if (draftId) {
        await api(`/api/announcements/${draftId}`, {
          method: 'PATCH',
          headers: authHeaders(token),
          body: JSON.stringify({
            title, content, categoryId: categoryId || null,
            targetPrograms: targetPrograms || null,
            targetYearLevels: targetYearLevels || null,
            targetDepartments: targetDepartments || null,
            status: finalStatus, publishingOffice,
            documentId: documentId || null,
            scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
          }),
        })
        toast.success(finalStatus === 'PUBLISHED' ? 'Announcement published!' : 'Announcement saved')
      } else {
        const r = await api('/api/announcements', {
          method: 'POST',
          headers: authHeaders(token),
          body: JSON.stringify({
            title, content, categoryId: categoryId || null,
            targetPrograms: targetPrograms || null,
            targetYearLevels: targetYearLevels || null,
            targetDepartments: targetDepartments || null,
            status: finalStatus, publishingOffice,
            documentId: documentId || null,
            scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
          }),
        })
        toast.success(finalStatus === 'PUBLISHED' ? 'Announcement published!' : 'Announcement saved')
      }
      onSaved()
    } catch (e: any) { toast.error(e.message) }
    finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) { if (draftId) onSaved(); else onClose() } }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-[calc(100%-2rem)] sm:max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="text-xl">{editing ? 'Edit announcement' : 'Create announcement'}</DialogTitle>
          <p className="text-sm text-slate-500">Start with a memo or write an announcement manually. Review the details before publishing.</p>
        </DialogHeader>

        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
            <div><h3 className="font-semibold text-slate-900">1. Start with a memo <span className="font-normal text-slate-500">(optional)</span></h3><p className="mt-1 text-xs leading-5 text-slate-500">Choose a file or upload a memo. Its subject or heading fills the title, and the extracted memo text fills the announcement content. Uploading adds the file to the library immediately.</p></div>
            <div className="space-y-2">
              <Label htmlFor="linked-document">Document library</Label>
              <Select disabled={documentUploading} value={documentId} onValueChange={selectFromLibrary}>
                <SelectTrigger id="linked-document" className="w-full min-w-0 [&>span]:truncate"><SelectValue placeholder="No document selected" /></SelectTrigger>
                <SelectContent>{availableDocuments.map(document => {
                  const linkedElsewhere = document.announcement && String(document.id) !== String(editing?.documentId)
                  const reason = document.available === false ? 'File unavailable' : linkedElsewhere ? 'Already attached' : ''
                  return <SelectItem key={document.id} value={String(document.id)} disabled={Boolean(reason)}>
                    {document.fileName}{reason && ' — ' + reason}
                  </SelectItem>
                })}</SelectContent>
              </Select>
              {documentId && <div className="flex flex-wrap gap-2 pt-1">
                <Button type="button" size="sm" variant="outline" onClick={() => setDocumentId('')}>Remove attachment</Button>
                {availableDocuments.find(document => String(document.id) === documentId)?.extractedText && <Button type="button" size="sm" variant="outline" onClick={() => {
                  if (content.trim() && !window.confirm('Replace the announcement content with the selected memo text?')) return
                  setContent(availableDocuments.find(document => String(document.id) === documentId).extractedText); setAiPreview(null)
                }}>Use document text as content</Button>}
              </div>}
            </div>
            <div className="space-y-2"><Label htmlFor="announcement-document-upload">Or upload a new file</Label>
              <Input id="announcement-document-upload" type="file" multiple accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" disabled={documentUploading} onChange={uploadLinkedDocument} className="h-auto min-h-10 py-2" />
              <p className="text-xs leading-5 text-slate-500">{documentUploading ? 'Reading memo...' : 'Select one document or up to 20 JPEG, PNG or WebP images. Multiple images become one PDF, in selection order. Maximum 10 MB per file and 50 MB total. Scans and photos use text recognition. Check names and dates before publishing.'}</p>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
            <div><h3 className="font-semibold text-slate-900">2. Review announcement details</h3><p className="mt-1 text-xs text-slate-500">A memo can fill these fields. Review and edit them before publishing.</p></div>
            <div className="space-y-2">
              <Label htmlFor="title">Title <span className="text-red-600">*</span></Label>
              <Input id="title" disabled={documentUploading} value={title} onChange={e => { setTitle(e.target.value); setAiPreview(null) }} placeholder="e.g. Enrollment schedule for second semester" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Announcement content <span className="text-red-600">*</span></Label>
              <Textarea id="content" disabled={documentUploading} value={content} onChange={e => { setContent(e.target.value); setAiPreview(null) }} rows={5} placeholder="Write or paste the full announcement here." />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="announcement-category">Category (optional)</Label>
                <Select value={categoryId} onValueChange={setCategoryId}><SelectTrigger id="announcement-category" className="w-full"><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent>{categories.map((c: Category) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="space-y-2"><Label htmlFor="publishing-office">Publishing office *</Label>
                <Select value={publishingOffice} onValueChange={setPublishingOffice}>
                  <SelectTrigger id="publishing-office" aria-required="true" className="w-full min-w-0 [&>span]:truncate"><SelectValue placeholder="Choose a publishing office" /></SelectTrigger>
                  <SelectContent>{Array.from(new Set<string>([...(offices ?? []), publishingOffice].filter(Boolean))).map(office =>
                    <SelectItem key={office} value={office}>{office}</SelectItem>
                  )}</SelectContent>
                </Select>
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
            <div><h3 className="font-semibold text-slate-900">3. Choose your audience</h3><p className="mt-1 text-xs leading-5 text-slate-500">Select the colleges that should receive this memo. Leave colleges blank for all colleges. A year level narrows the audience further.</p></div>
            <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Colleges</legend>
              {[...new Set([...colleges, ...selectedColleges])].map(college => <label key={college} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={selectedColleges.includes(college)} onChange={() => setSelectedColleges(previous => previous.includes(college) ? previous.filter(item => item !== college) : [...previous, college])} />
                {college}
              </label>)}
            </fieldset>
            <div className="space-y-2"><Label htmlFor="target-years">Year levels (optional)</Label><Input id="target-years" value={targetYearLevels} onChange={e => setTargetYearLevels(e.target.value)} placeholder="e.g. 1st Year, 2nd Year" /></div>
            {editing?.targetPrograms && <div className="space-y-2"><Label htmlFor="legacy-programs">Existing program restriction</Label><Input id="legacy-programs" value={targetPrograms} onChange={e => setTargetPrograms(e.target.value)} /><p className="text-xs text-slate-500">Clear this field to remove the previous program restriction.</p></div>}
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
            <div><h3 className="font-semibold text-slate-900">4. Review and save</h3><p className="mt-1 text-xs leading-5 text-slate-500">Select the desired status. Publishing makes the announcement visible to its audience.</p></div>
            <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="announcement-status">Status</Label>
              <Select value={status} onValueChange={setStatus}><SelectTrigger id="announcement-status" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="DRAFT">Draft</SelectItem><SelectItem value="PUBLISHED">Published</SelectItem><SelectItem value="SCHEDULED">Scheduled</SelectItem><SelectItem value="ARCHIVED">Archived</SelectItem></SelectContent></Select>
            </div>{status === 'SCHEDULED' && <div className="space-y-2"><Label htmlFor="schedule-time">Scheduled date and time</Label><Input id="schedule-time" type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} /></div>}</div>
            {status === 'SCHEDULED' && <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">The announcement will publish automatically at the selected time while the server is running.</p>}
            <div className="border-t pt-4"><Button type="button" variant="outline" onClick={generatePreview} disabled={generating || saving || documentUploading || !title.trim() || !content.trim() || (editing && editing.status !== 'DRAFT')}><Sparkles className="h-4 w-4" /> {generating ? 'Generating...' : 'Generate AI preview'}</Button>
              <p className="mt-2 text-xs leading-5 text-slate-500">{editing && editing.status !== 'DRAFT' ? 'AI preview is available for drafts only.' : 'Generating a preview saves the current details as a draft, even if you close this form.'}</p>
            </div>
            {aiPreview && <div className="space-y-2 rounded-xl border border-[#d7d3ff] bg-[#eeedff] p-4"><p className="flex items-center gap-2 text-sm font-semibold text-[#160ba9]"><Sparkles className="h-4 w-4" /> AI preview</p>{aiPreview.summary && <p className="text-sm leading-6 text-slate-800">{aiPreview.summary}</p>}{aiPreview.keywords && <p className="text-xs text-[#1c0ed7]">Keywords: {aiPreview.keywords}</p>}{aiPreview.suggestion && <p className="text-xs text-[#1c0ed7]">Suggested category: {aiPreview.suggestion}</p>}</div>}
          </section>
        </div>
        <DialogFooter className="gap-2 border-t pt-4">
          <Button variant="ghost" onClick={() => { if (draftId) onSaved(); else onClose() }} disabled={saving || documentUploading || generating}>Cancel</Button>
          <Button className="bg-[#1c0ed7] hover:bg-[#160ba9]" onClick={() => save()} disabled={saving || documentUploading || generating || !title.trim() || !content.trim()}>{saving ? 'Saving...' : status === 'PUBLISHED' ? 'Publish announcement' : status === 'SCHEDULED' ? 'Save as scheduled' : status === 'ARCHIVED' ? 'Save as archived' : 'Save draft'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============== Documents Tab ==============
function DocumentsTab({ token }: { token: string }) {
  const [docs, setDocs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [files, setFiles] = useState<File[]>([])
  const [fileInputKey, setFileInputKey] = useState(0)
  const [extractedText, setExtractedText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    api('/api/documents', { headers: authHeaders(token) })
      .then(r => { if (active) setDocs(r.documents) })
      .catch(e => { if (active) toast.error(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token])

  const upload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!files.length || uploading) return
    setUploading(true)
    try {
      const fd = new FormData()
      files.forEach(file => fd.append('file', file))
      fd.append('extractedText', extractedText)
      const result = await api('/api/documents', { method: 'POST', headers: authHeaders(token), body: fd })
      setDocs(current => [{ ...result.document, announcement: null }, ...current])
      setFiles([])
      setFileInputKey(current => current + 1)
      setExtractedText('')
      if (result.extractionWarning) toast.warning('Document uploaded without readable text. To add text, delete it and upload it again using the manual text field.', { duration: 12000 })
      else toast.success('Document uploaded')
    } catch (e: any) { toast.error(e.message) }
    finally { setUploading(false) }
  }

  const deleteDocument = async (document: any) => {
    const linkedMessage = document.announcement
      ? `\n\nThis file is linked to "${document.announcement.title}". The announcement will remain, but its attachment will be removed.`
      : ''
    if (!window.confirm(`Delete "${document.fileName}"? This cannot be undone.${linkedMessage}`)) return
    setDeletingId(document.id)
    try {
      const result = await api(`/api/documents/${encodeURIComponent(String(document.id))}`, {
        method: 'DELETE', headers: authHeaders(token),
      })
      setDocs(current => current.filter(item => item.id !== document.id))
      if (result.warning) toast.warning(result.warning)
      else toast.success('Document deleted')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete document')
    } finally { setDeletingId(null) }
  }

  const filteredDocs = docs.filter(d => d.fileName.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-[#1c0ed7]">Content management</p>
        <h2 className="text-2xl font-bold text-slate-900">Documents</h2>
        <p className="mt-1 text-sm text-slate-500">Upload and manage official files used by announcements and UniBot.</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <Card className="border-[#e5e7f3] shadow-sm">
          <CardHeader>
            <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-[#eeedff] text-[#1c0ed7]"><Upload className="h-5 w-5" /></div>
            <CardTitle className="text-lg">Upload a document</CardTitle>
            <CardDescription>Choose an official file to add to the library.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={upload} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="document-file">Document file</Label>
                <Input key={fileInputKey} id="document-file" type="file" multiple accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" onChange={e => setFiles(Array.from(e.target.files || []))} className="h-auto min-h-11 py-2" />
                <p className="text-xs leading-5 text-slate-500">Select one document or up to 20 images. Multiple images become one PDF, in selection order. Maximum 10 MB per file and 50 MB total.</p>
                {files.length > 1 && <ol className="list-inside list-decimal text-xs text-slate-600">{files.map((file, index) => <li key={`${file.name}-${index}`}>{file.name}</li>)}</ol>}
              </div>
              <div className="rounded-xl bg-[#f6f7ff] p-4 text-sm leading-6 text-slate-600">
                UniConnect attempts to extract text automatically for UniBot. Scanned PDFs and photos use text recognition.
              </div>
              <details className="group">
                <summary className="cursor-pointer text-sm font-semibold text-[#1c0ed7]">Add document text manually <span className="font-normal text-slate-500">(optional)</span></summary>
                <div className="mt-3 space-y-2">
                  <Label htmlFor="document-text">Document text</Label>
                  <Textarea id="document-text" rows={5} value={extractedText} onChange={e => setExtractedText(e.target.value)} placeholder="Paste the document text here" />
                  <p className="text-xs leading-5 text-slate-500">Text entered here is used instead of automatic extraction.</p>
                </div>
              </details>
              <Button type="submit" disabled={!files.length || uploading} className="w-full bg-[#1c0ed7] hover:bg-[#160ba9]">
                <Upload className="h-4 w-4" /> {uploading ? 'Uploading...' : 'Upload document'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-[#e5e7f3] shadow-sm">
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><CardTitle className="text-lg">Document library</CardTitle><CardDescription className="mt-1">View and manage your uploaded files.</CardDescription></div>
              {!loading && <Badge variant="secondary" className="bg-[#eeedff] text-[#1c0ed7]">{docs.length} {docs.length === 1 ? 'document' : 'documents'}</Badge>}
            </div>
            <Input value={search} onChange={e => setSearch(e.target.value)} aria-label="Search documents" placeholder="Search by file name" className="bg-[#f6f7ff]" />
          </CardHeader>
          <CardContent>
            {loading ? <p className="py-10 text-center text-sm text-slate-500">Loading documents...</p> : filteredDocs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
                <FileText className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                <p className="font-medium text-slate-700">{search.trim() ? 'No matching documents' : 'No documents yet'}</p>
                <p className="mt-1 text-sm text-slate-500">{search.trim() ? 'Try a different file name.' : 'Uploaded files will appear here.'}</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredDocs.map(d => (
                  <div key={d.id} className="flex flex-wrap items-start gap-3 py-4 first:pt-0 last:pb-0 sm:flex-nowrap">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eeedff] text-[#1c0ed7]"><FileText className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold text-slate-900">{d.fileName}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{d.fileType.toUpperCase()} ? {d.extractedText ? 'Text available for UniBot' : 'No text available for UniBot'}</p>
                      {d.announcement && <p className="mt-1 break-words text-xs text-slate-500">Linked to: {d.announcement.title}</p>}
                    </div>
                    <div className="ml-auto flex shrink-0 gap-1">
                      <Button size="sm" variant="outline" onClick={() => downloadDocument(d, token)} aria-label={`Download ${d.fileName}`}><Eye className="h-4 w-4" /> Download</Button>
                      <Button size="sm" variant="ghost" className="text-red-600 hover:text-red-700" aria-label={`Delete ${d.fileName}`} disabled={deletingId !== null} onClick={() => deleteDocument(d)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ============== Analytics Tab ==============
type MemoScore = {
  id: number; title: string; summary: string; version: string; reference: string
  stale: boolean; edits: number | null; words: number | null
  sourceWords: number; summaryWords: number
}
type SummaryScores = {items: MemoScore[]; edits: number; words: number; reviewed: number}
function lengthChange(source: number, summary: number) {
  const change = 100 * (source - summary) / source
  if (change === 0) return 'Same length'
  return Math.abs(change).toFixed(1) + (change > 0 ? '% shorter' : '% longer')
}

function SummaryLengthReduction({ items }: { items: MemoScore[] }) {
  const measured = items.filter(m => m.sourceWords > 0 && m.summaryWords > 0)
  const source = measured.reduce((n, m) => n + m.sourceWords, 0)
  const summary = measured.reduce((n, m) => n + m.summaryWords, 0)
  return <Card>
    <CardHeader><CardTitle className="text-base">Summary length reduction</CardTitle>
      <CardDescription>Automatically compares the saved announcement text with its AI summary.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3">
      {source > 0 ? <>
        <p className="text-xl font-bold">{lengthChange(source, summary)} overall</p>
        <p className="text-sm">{source.toLocaleString()} original words → {summary.toLocaleString()} summary words across {measured.length} {measured.length === 1 ? 'memo' : 'memos'}</p>
        <details><summary className="cursor-pointer text-sm font-medium">View results by memo</summary>
          <ul className="mt-2 divide-y">{measured.map(m => <li key={m.id} className="py-2 text-sm">
            <p className="font-medium">{m.title}</p>
            <p>{m.sourceWords} → {m.summaryWords} words · {lengthChange(m.sourceWords, m.summaryWords)}</p>
          </li>)}</ul>
        </details>
      </> : <p className="text-sm">No memos with countable source and summary text yet.</p>}
    </CardContent>
  </Card>
}
function SummaryWordErrorRate({ token }: { token: string }) {
  const [scores, setScores] = useState<SummaryScores | null>(null)
  const [selected, setSelected] = useState('')
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const path = '/api/analytics/summary-wer'
  useEffect(() => {
    const controller = new AbortController()
    api(path, {signal: controller.signal}, token).then(setScores).catch(e => {
      if (!controller.signal.aborted) setError(e.message)
    })
    return () => controller.abort()
  }, [token])
  const memo = scores?.items.find(m => String(m.id) === selected)
  const percentage = (edits: number, words: number) => (100 * edits / words).toFixed(1) + '%'
  async function save() {
    if (!memo) return
    setBusy(true)
    setError('')
    try {
      await api(path, {method: 'PUT', body: JSON.stringify({id: memo.id, version: memo.version, previous: memo.reference, reference})}, token)
      const updated: SummaryScores = await api(path, {}, token)
      setScores(updated)
      setReference(updated.items.find(m => m.id === memo.id)?.reference ?? '')
      toast.success('Summary review saved')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save review') }
    finally { setBusy(false) }
  }
  return <>
    {scores && <SummaryLengthReduction items={scores.items} />}
    <Card>
    <CardHeader><CardTitle className="text-base">Memo summary word error rate (WER)</CardTitle>
      <CardDescription>Word edits per 100 reference words across reviewed summaries. A valid paraphrase can still score as an error. Case and punctuation are ignored when comparing words.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!scores && !error && <p>Loading summary reviews…</p>}
      {scores && <>
        <p><strong>{scores.words ? percentage(scores.edits, scores.words) : 'No scored summaries yet'}</strong>
          {' · '}{scores.reviewed} of {scores.items.length} memo summaries reviewed</p>
        {scores.words > 0 && <p className="text-sm">{scores.edits} word edits across {scores.words} reference words</p>}
        {scores.items.length > 0 && <><Label htmlFor="wer-memo">Memo to review</Label>
          <select id="wer-memo" className="block w-full rounded-md border p-2" value={selected} disabled={busy}
            onChange={e => {setSelected(e.target.value); setReference(scores.items.find(m => String(m.id) === e.target.value)?.reference ?? ''); setError('')}}>
            <option value="">Choose a memo</option>{scores.items.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select></>}
      </>}
      {memo && <><p className="text-sm font-medium">AI-generated summary</p>
        <p className="whitespace-pre-wrap text-sm">{memo.summary}</p>
        <Label htmlFor="wer-reference">Human reference summary</Label>
        <Textarea id="wer-reference" value={reference} disabled={busy} maxLength={12000}
          placeholder="Enter an independently written summary of the source memo." onChange={e => setReference(e.target.value)} />
        {memo.stale && <p className="text-sm">This memo or its AI summary changed. Check the reference and save it again to include this memo in the rate.</p>}
        {memo.words != null && memo.edits != null && <p>Saved memo WER: {percentage(memo.edits, memo.words)} ({memo.edits} edits / {memo.words} reference words)</p>}
        <Button onClick={save} disabled={busy || !reference.trim()}>{busy ? 'Saving…' : 'Save reference and score'}</Button>
      </>}
    </CardContent>
  </Card></>
}

function AnalyticsTab({ token }: { token: string }) {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/analytics', { headers: authHeaders(token) })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [token])

  if (loading) return <div className="py-12 text-center text-slate-500">Loading analytics...</div>
  if (error || !data) return <div role="alert" className="rounded-xl border bg-white p-6 text-sm text-red-700">Could not load analytics: {error || 'No data available'}</div>

  const maxTrend = Math.max(1, ...data.feedbackTrend.map((d: any) => d.count))

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Student Engagement Analytics</h2>
        <p className="text-sm text-slate-500">Track views, ratings, comments, and feedback trends across announcements</p>
      </div>

      <SummaryWordErrorRate token={token} />

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Announcements by Views</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.topAnnouncementsByViews.map((a: any, i: number) => (
                <div key={a.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#e0deff] text-[#1c0ed7] text-xs font-bold flex items-center justify-center">{i + 1}</span>
                    <p className="text-sm text-slate-900 truncate">{a.title}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">{a._count.views} views</p>
                    {a.audienceSize != null && <p className="text-xs text-slate-600">{a.intendedReaders} of {a.audienceSize} intended students viewed</p>}
                  </div>
                </div>
              ))}
              {data.topAnnouncementsByViews.length === 0 && <p className="text-sm text-slate-500 text-center">No data</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Category Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.categoryDistribution.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                    <span className="text-sm text-slate-700">{c.name}</span>
                  </div>
                  <span className="text-sm font-medium text-slate-900">{c._count.announcements}</span>
                </div>
              ))}
              {data.categoryDistribution.length === 0 && <p className="text-sm text-slate-500 text-center">No data</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Feedback Trend (Last 14 Days)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-1 h-32">
            {data.feedbackTrend.map((d: any, i: number) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div
                  className="w-full bg-[#1c0ed7] rounded-t-sm transition-all"
                  style={{ height: `${(d.count / maxTrend) * 100}%`, minHeight: d.count > 0 ? '4px' : '0' }}
                  title={`${d.date}: ${d.count} feedback`}
                />
                <span className="text-[9px] text-slate-400">{d.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Comments & Sentiment</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="max-h-72">
            <div className="space-y-2">
              {data.recentComments.map((c: any) => (
                <div key={c.id} className="border-b pb-2 last:border-0">
                  <p className="text-sm text-slate-800">{c.comment}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className={
                      c.sentiment === 'positive' ? 'bg-green-50 text-green-700 border-green-200 text-[10px]' :
                      c.sentiment === 'negative' ? 'bg-red-50 text-red-700 border-red-200 text-[10px]' :
                      'bg-slate-50 text-slate-700 border-slate-200 text-[10px]'
                    }>{c.sentiment || 'neutral'}</Badge>
                    <span className="text-[10px] text-slate-500">{c.announcement?.title}</span>
                  </div>
                </div>
              ))}
              {data.recentComments.length === 0 && <p className="text-sm text-slate-500 text-center">No comments yet</p>}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  )
}

// ============== Categories Tab ==============
function CategoriesTab({ token }: { token: string }) {
  const [cats, setCats] = useState<Category[]>([])
  const [name, setName] = useState('')
  const [color, setColor] = useState('#1c0ed7')

  const load = async () => {
    try {
      const r = await api('/api/categories')
      setCats(r.categories)
    } catch (e: any) { toast.error(e.message) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [])

  const create = async () => {
    if (!name.trim()) return
    try {
      await api('/api/categories', { method: 'POST', headers: authHeaders(token), body: JSON.stringify({ name: name.trim(), color }) })
      setName(''); setColor('#1c0ed7'); load()
      toast.success('Category created')
    } catch (e: any) { toast.error(e.message) }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Categories</h2>
        <p className="text-sm text-slate-500">Organize announcements into categories for easier navigation</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Add New Category</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3 items-end">
          <div className="min-w-[12rem] space-y-2 flex-1">
            <Label htmlFor="category-name">Name</Label>
            <Input id="category-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Scholarship" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="category-color">Color</Label>
            <input id="category-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 rounded border" />
          </div>
          <Button className="bg-[#1c0ed7] hover:bg-[#160ba9]" onClick={create} disabled={!name.trim()}><Plus className="w-4 h-4" /> Add category</Button>
        </CardContent>
      </Card>

      <div><h3 className="mb-3 text-sm font-semibold text-slate-700">Existing categories</h3>{cats.length === 0 && <p className="rounded-xl border border-dashed bg-white p-6 text-sm text-slate-500">No categories yet.</p>}<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {cats.map((c) => (
          <Card key={c.id}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full" style={{ backgroundColor: c.color }} />
              <span className="font-medium text-slate-900">{c.name}</span>
            </CardContent>
          </Card>
        ))}
      </div></div>
    </div>
  )
}

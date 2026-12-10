import { useRef, useState } from 'react'
import { FaBoxOpen, FaEye, FaEyeSlash, FaLock, FaUser, FaWallet } from 'react-icons/fa6'

import type { AuthUser } from '@/domain/auth'
import { MIN_PASSWORD_LENGTH, validatePasswordConfirm } from '@/domain/auth'
import { login, register } from '@/services/auth'
import { restoreBackup } from '@/services/backup'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'

/**
 * ============================================================================
 *  MÀN HÌNH ĐĂNG NHẬP / ĐĂNG KÝ
 * ============================================================================
 *  Đây là cửa sổ đầu tiên người dùng gặp. Mỗi tài khoản có một kho dữ liệu
 *  riêng nên hai người dùng trên cùng máy không lẫn tiền của nhau.
 */

export interface AuthPageProps {
  onSuccess: (user: AuthUser) => void
}

type Mode = 'login' | 'register'

export function AuthPage({ onSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  /** Đang khôi phục bản sao lưu */
  const [restoring, setRestoring] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const switchMode = (next: Mode) => {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError('')

    if (mode === 'register') {
      const mismatch = validatePasswordConfirm(password, confirm)
      if (mismatch) {
        setError(mismatch)
        return
      }
    }

    setBusy(true)
    try {
      const result =
        mode === 'register'
          ? await register(email, password, displayName)
          : await login(email, password)

      if (!result.ok || !result.user) {
        setError(result.message)
        return
      }
      onSuccess(result.user)
    } finally {
      setBusy(false)
    }
  }

  /**
   * Khôi phục từ tệp sao lưu — đường vào DUY NHẤT khi chuyển sang máy mới
   * (lúc đó người dùng chưa có tài khoản nào trên máy này nên không vào được
   * màn hình Cài đặt). Tệp sao lưu chứa cả thông tin đăng nhập nên sau khi
   * khôi phục xong là vào thẳng ứng dụng, không cần gõ mật khẩu.
   */
  const handleRestore = async (file: File) => {
    if (restoring) return
    setRestoring(true)
    setError('')
    try {
      const text = await file.text()
      const result = await restoreBackup(text)
      if (!result.ok) {
        setError(result.message)
        return
      }
      if (result.account) {
        onSuccess(result.account)
        return
      }
      // Tệp không chứa thông tin đăng nhập — báo người dùng đăng nhập lại
      setError(
        result.message +
          ' Bản sao lưu này không chứa thông tin đăng nhập — hãy đăng nhập bằng email và mật khẩu của bạn.',
      )
    } catch {
      setError('Không khôi phục được bản sao lưu. Vui lòng thử lại.')
    } finally {
      setRestoring(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      {/* Nền trang trí */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand/12 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-money-in/10 blur-3xl" />

      <div className="relative w-full max-w-md">
        {/* Thương hiệu */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-[var(--shadow-pop)]">
            <FaWallet className="text-2xl" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Smart Spend</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Quản lý chi tiêu cá nhân thông minh — dự trù, cảnh báo, báo cáo.
          </p>
        </div>

        {/* Hộp thoại */}
        <div className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-pop)] sm:p-6">
          {/* Chuyển tab */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
            {([
              { key: 'login' as const, label: 'Đăng nhập' },
              { key: 'register' as const, label: 'Đăng ký' },
            ]).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => switchMode(tab.key)}
                className={
                  mode === tab.key
                    ? 'rounded-lg bg-surface px-3 py-2 text-sm font-bold text-brand shadow-sm transition'
                    : 'rounded-lg px-3 py-2 text-sm font-semibold text-ink-faint transition hover:text-ink-soft'
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <Field label="Tên hiển thị" hint="Không bắt buộc — dùng để chào bạn">
                <div className="relative">
                  <FaUser className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-ink-faint" />
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    maxLength={60}
                    className="h-12 pl-10"
                  />
                </div>
              </Field>
            ) : null}

            <Field label="Email">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                autoComplete="email"
                className="h-12"
              />
            </Field>

            <Field
              label="Mật khẩu"
              hint={mode === 'register' ? `Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự` : undefined}
            >
              <div className="relative">
                <FaLock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-ink-faint" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  className="h-12 pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="tap absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </Field>

            {mode === 'register' ? (
              <Field label="Xác nhận mật khẩu">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  className="h-12"
                />
              </Field>
            ) : null}

            {error ? (
              <p className="rounded-xl bg-money-out/10 px-3.5 py-2.5 text-xs font-semibold text-money-out">
                {error}
              </p>
            ) : null}

            <Button type="submit" fullWidth disabled={busy} className="h-12">
              {busy
                ? 'Đang xử lý…'
                : mode === 'register'
                  ? 'Tạo tài khoản'
                  : 'Đăng nhập'}
            </Button>
          </form>
        </div>

        {/* Khôi phục từ bản sao lưu — dùng khi chuyển sang máy khác */}
        <div className="mt-4 rounded-2xl border border-dashed border-line bg-surface/60 px-4 py-3.5">
          <p className="text-center text-[11px] font-semibold text-ink-soft">
            Chuyển từ máy khác? Khôi phục bản sao lưu cũ
          </p>
          <Button
            variant="outline"
            fullWidth
            disabled={restoring}
            onClick={() => fileRef.current?.click()}
            className="mt-2.5"
          >
            <FaBoxOpen />
            {restoring ? 'Đang khôi phục…' : 'Khôi phục từ bản sao lưu'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            aria-label="Khôi phục tệp sao lưu"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void handleRestore(file)
            }}
          />
          <p className="mt-2 text-center text-[10px] leading-relaxed text-ink-faint">
            Tệp sao lưu chứa cả thông tin đăng nhập — hãy giữ kín tệp, không chia
            sẻ cho người khác.
          </p>
        </div>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-ink-faint">
          Mật khẩu được mã hoá bằng PBKDF2-SHA256 trước khi lưu, không bao giờ lưu
          dạng rõ.
          <br />
          Dữ liệu chi tiêu của mỗi tài khoản được tách riêng hoàn toàn.
        </p>
      </div>
    </div>
  )
}

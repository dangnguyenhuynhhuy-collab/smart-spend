/**
 * Gộp class CSS có điều kiện — thay thế nhẹ cho thư viện `clsx`.
 * Ví dụ: cn('p-2', isActive && 'bg-brand', 'text-sm')
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

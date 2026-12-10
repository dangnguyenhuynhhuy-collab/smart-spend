import type { FinanceState } from '@/types'
import { buildXlsx } from '@/domain/xlsx'
import { buildExcelSheets, type ExcelPeriod } from '@/domain/excelReport'

/**
 * ============================================================================
 *  XUẤT EXCEL (.XLSX)
 * ============================================================================
 *  Phần dựng nội dung nằm ở `domain/excelReport.ts` + `domain/xlsx.ts`
 *  (hàm thuần khiết). File này chỉ lo phần tải tệp xuống máy người dùng.
 */

/** Tên tệp Excel, ví dụ: smart-spend-2026-12.xlsx */
export function excelFileName(period: ExcelPeriod): string {
  return `smart-spend-${period.value}.xlsx`
}

/**
 * Xuất báo cáo Excel theo kỳ.
 * @returns số giao dịch đã xuất + thông báo
 */
export function exportExcel(
  state: FinanceState,
  period: ExcelPeriod,
): { ok: boolean; message: string; fileName: string } {
  const fileName = excelFileName(period)

  try {
    const sheets = buildExcelSheets(state, period)
    const bytes = buildXlsx(sheets)

    // Sao chép sang ArrayBuffer thuần để tương thích kiểu BlobPart
    const buffer = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(buffer).set(bytes)

    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    // Huỷ URL sau khi trình duyệt đã bắt đầu tải — huỷ sớm quá sẽ hỏng tệp
    window.setTimeout(() => URL.revokeObjectURL(url), 4000)

    const count = sheets[1]?.rows.length ? sheets[1].rows.length - 1 : 0
    return {
      ok: true,
      message: `Đã xuất ${fileName} (${count} giao dịch).`,
      fileName,
    }
  } catch (error) {
    console.warn('[SmartSpend] Xuất Excel lỗi:', error)
    return {
      ok: false,
      message: 'Không xuất được tệp Excel. Vui lòng thử lại.',
      fileName,
    }
  }
}

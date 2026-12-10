/**
 * ============================================================================
 *  UNIT TEST CHO LỚP DOMAIN — Smart Spend
 * ============================================================================
 *  Chạy:  npx vite-node scripts/domain.test.ts
 *
 *  Kiểm thử trực tiếp các hàm thuần khiết trong src/domain/ và src/lib/,
 *  không cần DOM, không cần trình duyệt.
 */

import { suggestAllocation, distribute, allocationToBudgetMap } from '@/domain/salary'
import { computeMonthTotals, computeBudgetStatuses, totalBudgetOf } from '@/domain/budget'
import { buildBudgetAlerts } from '@/domain/alerts'
import { sortTransactions, buildMonthReport, aggregatePeriods } from '@/domain/report'
import { applyRecurringTemplates, generateRecurringTransactions } from '@/domain/recurring'
import { sanitizeImportedState, readImportPayload } from '@/domain/importState'
import { createSalt, hashPassword, normalizeEmail, safeEqual, sanitizeUser, validateEmail, validatePassword, validatePasswordConfirm, verifyPassword } from '@/domain/auth'
import { BACKUP_KIND, backupFileName, parseBackup, summarizeBackup } from '@/domain/backup'
import { buildXlsx, columnName, escapeXml, safeSheetName, sheetXml } from '@/domain/xlsx'
import { buildExcelSheets, inPeriod, periodLabel } from '@/domain/excelReport'
import { crc32, createZip } from '@/lib/zip'
import { evaluateExpression } from '@/lib/calculator'
import { BUILT_IN_CATEGORIES } from '@/constants/categories'
import { OVER_THRESHOLD_OPTIONS, OVER_THRESHOLD_RANGE, WARN_THRESHOLD_OPTIONS, WARN_THRESHOLD_RANGE } from '@/constants/rules'
import { BUILT_IN_RECURRINGS } from '@/constants/recurring'
import type { Budget, Category, RecurringTemplate, Transaction } from '@/types'

let passed = 0
let failed = 0

function check(label: string, condition: boolean, detail = '') {
  if (condition) {
    passed += 1
    console.log('  \u2713 ' + label)
  } else {
    failed += 1
    console.log('  \u2717 ' + label + (detail ? '  -> ' + detail : ''))
  }
}

function near(a: number, b: number, tolerance = 1) {
  return Math.abs(a - b) <= tolerance
}

const categories: Category[] = BUILT_IN_CATEGORIES
const THRESHOLDS = { warn: 0.8, over: 1 }

// ---------------------------------------------------------------- SALARY
console.log('\n[1] Gợi ý phân bổ lương (domain/salary.ts)')
{
  const salary = 30_000_000
  const allocation = suggestAllocation({
    salaryAmount: salary,
    savingsRate: 0.1,
    essentialRate: 0.3,
    categories,
    budgets: [],
    month: '2026-12',
  })

  check('Tiết kiệm = 10% lương (3.000.000)', allocation.savingsAmount === 3_000_000, String(allocation.savingsAmount))
  check('Chi tiêu cần thiết = 30% lương (9.000.000)', allocation.essentialAmount === 9_000_000, String(allocation.essentialAmount))
  check('Phần linh hoạt = 60% lương (18.000.000)', allocation.flexibleAmount === 18_000_000, String(allocation.flexibleAmount))
  check(
    'Tổng phân bổ đúng bằng lương (không mất không thêm tiền)',
    allocation.allocated === salary && allocation.leftover === 0,
    'allocated=' + allocation.allocated + ' leftover=' + allocation.leftover,
  )
  check(
    'Mọi dòng đều làm tròn về bội số 1.000',
    allocation.lines.every((l) => l.amount % 1000 === 0),
  )
  check(
    'Đủ 3 nhóm: tiết kiệm / cần thiết / linh hoạt',
    new Set(allocation.lines.map((l) => l.group)).size === 3,
  )
  check(
    'Có đúng 1 dòng tiết kiệm',
    allocation.lines.filter((l) => l.group === 'savings').length === 1,
  )

  // Mức 5% và 10% đều hợp lệ
  const low = suggestAllocation({ salaryAmount: salary, savingsRate: 0.05, essentialRate: 0.3, categories, budgets: [], month: '2026-12' })
  const high = suggestAllocation({ salaryAmount: salary, savingsRate: 0.1, essentialRate: 0.3, categories, budgets: [], month: '2026-12' })
  check('Mức 5% cho 1.500.000 tiết kiệm', low.savingsAmount === 1_500_000, String(low.savingsAmount))
  check('Mức 10% cho 3.000.000 tiết kiệm', high.savingsAmount === 3_000_000, String(high.savingsAmount))

  // Có dự trù sẵn thì phân bổ theo tỷ lệ dự trù
  const budgets: Budget[] = [
    { id: 'b1', month: '2026-12', categoryId: 'cat_food', amount: 6_000_000, createdAt: '', updatedAt: '' },
    { id: 'b2', month: '2026-12', categoryId: 'cat_transport', amount: 2_000_000, createdAt: '', updatedAt: '' },
    { id: 'b3', month: '2026-12', categoryId: 'cat_housing', amount: 1_000_000, createdAt: '', updatedAt: '' },
  ]
  const weighted = suggestAllocation({
    salaryAmount: salary,
    savingsRate: 0.1,
    essentialRate: 0.3,
    categories,
    budgets,
    month: '2026-12',
  })
  const food = weighted.lines.find((l) => l.categoryId === 'cat_food')
  const transport = weighted.lines.find((l) => l.categoryId === 'cat_transport')
  check(
    'Có dự trù sẵn thì ưu tiên theo tỷ lệ dự trù (Ăn uống > Di chuyển)',
    (food?.amount ?? 0) > (transport?.amount ?? 0),
    'food=' + food?.amount + ' transport=' + transport?.amount,
  )

  // Chia theo trọng số: tổng luôn khớp
  const parts = distribute(10_000_000, [1, 1, 1])
  check('distribute(10tr, [1,1,1]) giữ đúng tổng', parts.reduce((a, b) => a + b, 0) === 10_000_000, parts.join('/'))
  const parts2 = distribute(1_000_000, [3, 1])
  check('distribute theo trọng số 3:1', parts2[0] === 750_000 && parts2[1] === 250_000, parts2.join('/'))

  check('allocationToBudgetMap trả về đúng số hạng mục', allocationToBudgetMap(allocation).size === allocation.lines.length)
}

// ---------------------------------------------------------------- BUDGET
console.log('\n[2] Dự trù & cảnh báo (domain/budget.ts, domain/alerts.ts)')
{
  const transactions: Transaction[] = [
    { id: 't1', type: 'expense', categoryId: 'cat_food', walletId: 'w1', amount: 800_000, date: '2026-12-05', note: '', attachmentIds: [], createdAt: '' },
    { id: 't2', type: 'expense', categoryId: 'cat_fun', walletId: 'w1', amount: 900_000, date: '2026-12-06', note: '', attachmentIds: [], createdAt: '' },
    { id: 't3', type: 'expense', categoryId: 'cat_shopping', walletId: 'w1', amount: 1_200_000, date: '2026-12-07', note: '', attachmentIds: [], createdAt: '' },
    { id: 't4', type: 'income', categoryId: 'cat_salary', walletId: 'w1', amount: 20_000_000, date: '2026-12-05', note: '', attachmentIds: [], createdAt: '' },
    { id: 't5', type: 'expense', categoryId: 'cat_food', walletId: 'w1', amount: 5_000_000, date: '2026-11-20', note: '', attachmentIds: [], createdAt: '' },
  ]
  const budgets: Budget[] = [
    { id: 'b1', month: '2026-12', categoryId: 'cat_food', amount: 1_000_000, createdAt: '', updatedAt: '' },
    { id: 'b2', month: '2026-12', categoryId: 'cat_fun', amount: 1_000_000, createdAt: '', updatedAt: '' },
    { id: 'b3', month: '2026-12', categoryId: 'cat_shopping', amount: 1_000_000, createdAt: '', updatedAt: '' },
  ]

  const totals = computeMonthTotals(transactions, '2026-12')
  check('Tổng thu = 20.000.000', totals.income === 20_000_000, String(totals.income))
  check('Tổng chi = 2.900.000 (không tính tháng 11)', totals.expense === 2_900_000, String(totals.expense))
  check('Dư âm = 17.100.000', totals.net === 17_100_000, String(totals.net))
  check('Tỷ lệ tiết kiệm = 85,5%', near(totals.savingsRate * 100, 85.5, 0.01), String(totals.savingsRate))
  check('totalBudgetOf = 3.000.000', totalBudgetOf(budgets, '2026-12') === 3_000_000)

  const statuses = computeBudgetStatuses(transactions, budgets, categories, '2026-12', THRESHOLDS)
  const food = statuses.find((s) => s.categoryId === 'cat_food')!
  const fun = statuses.find((s) => s.categoryId === 'cat_fun')!
  const shopping = statuses.find((s) => s.categoryId === 'cat_shopping')!

  check('Ăn uống đạt 80% -> mức "warning"', food.level === 'warning', food.level + ' ratio=' + food.ratio)
  check('Giải trí đạt 90% -> mức "warning"', fun.level === 'warning', fun.level)
  check('Mua sắm đạt 120% -> mức "over"', shopping.level === 'over', shopping.level)
  check('Ăn uống còn lại 200.000', food.remaining === 200_000, String(food.remaining))
  check('Danh sách sắp theo mức cảnh báo trước', statuses[0].level !== 'safe', statuses[0].level)

  const alerts = buildBudgetAlerts(statuses, '2026-12', THRESHOLDS)
  check('Có 3 cảnh báo', alerts.length === 3, String(alerts.length))
  check(
    'Cảnh báo "vượt dự trù" nêu rõ số tiền vượt',
    alerts.some((a) => a.level === 'over' && a.message.includes('thêm')),
  )
  check(
    'Cảnh báo "sắp hết" nêu ngưỡng đã vượt',
    alerts.some((a) => a.level === 'warning' && a.message.includes('ngưỡng cảnh báo')),
  )

  // Ngưỡng tuỳ chỉnh
  const strict = computeBudgetStatuses(transactions, budgets, categories, '2026-12', { warn: 0.5, over: 0.75 })
  check(
    'Đổi ngưỡng (cảnh báo 50%, vượt 75%) thì Ăn uống 80% thành "over"',
    strict.find((s) => s.categoryId === 'cat_food')!.level === 'over',
  )
  const loose = computeBudgetStatuses(transactions, budgets, categories, '2026-12', { warn: 0.95, over: 1.1 })
  check(
    'Nới ngưỡng lên 95% thì Ăn uống 80% trở lại "safe"',
    loose.find((s) => s.categoryId === 'cat_food')!.level === 'safe',
  )
}

// ---------------------------------------------------------------- REPORT
console.log('\n[3] Báo cáo tháng / quý / năm (domain/report.ts)')
{
  const transactions: Transaction[] = [
    { id: 'a', type: 'expense', categoryId: 'cat_food', walletId: 'w1', amount: 100_000, date: '2026-01-10', note: 'Ăn sáng', attachmentIds: [], createdAt: '1' },
    { id: 'b', type: 'expense', categoryId: 'cat_fun', walletId: 'w1', amount: 300_000, date: '2026-01-20', note: 'Xem phim', attachmentIds: [], createdAt: '2' },
    { id: 'c', type: 'expense', categoryId: 'cat_food', walletId: 'w1', amount: 200_000, date: '2026-02-05', note: 'Ăn trưa', attachmentIds: [], createdAt: '3' },
    { id: 'd', type: 'income', categoryId: 'cat_salary', walletId: 'w1', amount: 10_000_000, date: '2026-01-05', note: 'Lương', attachmentIds: [], createdAt: '4' },
    { id: 'e', type: 'income', categoryId: 'cat_salary', walletId: 'w1', amount: 12_000_000, date: '2026-04-05', note: 'Lương', attachmentIds: [], createdAt: '5' },
  ]

  const byDateDesc = sortTransactions(transactions, { dimension: 'date', direction: 'desc' }, categories)
  check('Sắp theo ngày giảm dần: tháng 4 trước', byDateDesc[0].date === '2026-04-05', byDateDesc[0].date)
  const byDateAsc = sortTransactions(transactions, { dimension: 'date', direction: 'asc' }, categories)
  check('Sắp theo ngày tăng dần: tháng 1 trước', byDateAsc[0].date === '2026-01-05', byDateAsc[0].date)

  const byCategory = sortTransactions(transactions, { dimension: 'category', direction: 'asc' }, categories)
  check(
    'Sắp theo khoản chi: nhóm hạng mục gom lại liền nhau',
    byCategory[0].categoryId === byCategory[1].categoryId,
    byCategory.map((t) => t.categoryId).join(','),
  )
  const byCategoryDesc = sortTransactions(transactions, { dimension: 'category', direction: 'desc' }, categories)
  check(
    'Sắp theo khoản chi giảm dần: các giao dịch cùng hạng mục vẫn gom liền nhau',
    byCategoryDesc[0].categoryId === byCategoryDesc[1].categoryId,
    byCategoryDesc.map((t) => t.categoryId).join(','),
  )
  check(
    'Chiều tăng dần và giảm dần cho kết quả đảo chiều nhau',
    byCategory.map((t) => t.id).join(',') === byCategoryDesc.map((t) => t.id).reverse().join(','),
  )

  const report = buildMonthReport(transactions, [], categories, '2026-01', { dimension: 'category', direction: 'desc' })
  check('Báo cáo tháng: tổng chi = 400.000', report.totals.expense === 400_000, String(report.totals.expense))
  check('Báo cáo tháng: tổng thu = 10.000.000', report.totals.income === 10_000_000, String(report.totals.income))
  check('Báo cáo tháng: có 2 dòng theo hạng mục', report.rows.length === 2, String(report.rows.length))
  check('Báo cáo tháng: danh sách giao dịch đã sắp xếp', report.transactions.length === 3, String(report.transactions.length))

  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
  const quarters = aggregatePeriods(transactions, months, 'quarter')
  check('Gom theo quý tạo 4 kỳ', quarters.length === 4, String(quarters.length))
  check('Quý 1 gom đủ 3 tháng', quarters[0].months.length === 3, quarters[0].months.join(','))
  check('Quý 1 có thu = 10.000.000', quarters[0].income === 10_000_000, String(quarters[0].income))
  check('Quý 2 có thu = 12.000.000', quarters[1].income === 12_000_000, String(quarters[1].income))
  check('Quý 1 chi = 600.000', quarters[0].expense === 600_000, String(quarters[0].expense))

  const years = aggregatePeriods(transactions, months, 'year')
  check('Gom theo năm tạo 1 kỳ duy nhất', years.length === 1, String(years.length))
  check('Năm 2026 thu = 22.000.000', years[0].income === 22_000_000, String(years[0].income))
  check('Nhãn kỳ là "Năm 2026"', years[0].label === 'Năm 2026', years[0].label)
}

// ---------------------------------------------------------------- RECURRING
console.log('\n[4] Chi tiêu cố định (domain/recurring.ts)')
{
  const templates: RecurringTemplate[] = BUILT_IN_RECURRINGS.map((r) => ({ ...r }))
  const month = '2026-12'

  const result = applyRecurringTemplates(templates, month, [], [])
  check('Sinh dự trù cho các mẫu đang hoạt động', result.budgets.length > 0, String(result.budgets.length))
  check('Dự trù tháng đúng tháng đang xét', result.budgets.every((b) => b.month === month))

  const autoOnly = result.transactions.filter((t) => t.amount === 4_200_000)
  check('Mẫu bật "tự lặp" sinh giao dịch', autoOnly.length === 1, String(autoOnly.length))
  const gym = result.transactions.find((t) => t.note === 'Gói tập gym')
  check('Mẫu KHÔNG bật tự lặp thì không sinh giao dịch', gym === undefined)

  // Không sinh trùng
  const again = generateRecurringTransactions(templates, month, result.transactions)
  check('Không sinh trùng giao dịch ở lần 2', again.length === 0, String(again.length))

  // Ngày vượt số ngày trong tháng
  const longTemplate: RecurringTemplate[] = [
    { id: 'x', name: 'Thuê ngày 31', categoryId: 'cat_housing', walletId: 'w1', amount: 100, dayOfMonth: 31, active: true, autoPost: true, createdAt: '' },
  ]
  const feb = generateRecurringTransactions(longTemplate, '2026-02', [])
  check('Ngày 31 trong tháng 2 được chuyển về ngày hợp lệ', feb[0]?.date === '2026-02-28', feb[0]?.date)
}

// ---------------------------------------------------------------- CALCULATOR
console.log('\n[5] Bàn phím máy tính toán (lib/calculator.ts)')
{
  check('2+3×4 = 14 (đúng thứ tự ưu tiên)', evaluateExpression('2+3*4') === 14, String(evaluateExpression('2+3*4')))
  check('12000×250 = 3000000', evaluateExpression('12000*250') === 3_000_000, String(evaluateExpression('12000*250')))
  check('(2+3)×4 = 20 (dấu ngoặc)', evaluateExpression('(2+3)*4') === 20, String(evaluateExpression('(2+3)*4')))
  check('100-10-5 = 85 (trừ trái sang phải)', evaluateExpression('100-10-5') === 85, String(evaluateExpression('100-10-5')))
  check('100/4 = 25', evaluateExpression('100/4') === 25, String(evaluateExpression('100/4')))
  check('50% = 0.5', evaluateExpression('50%') === 0.5, String(evaluateExpression('50%')))
  check('200+10% = 220 (10% của 200)', evaluateExpression('200+10%') === 220, String(evaluateExpression('200+10%')))
  check('200−10% = 180 (10% của 200)', evaluateExpression('200-10%') === 180, String(evaluateExpression('200-10%')))
  check('200×10% = 20', evaluateExpression('200*10%') === 20, String(evaluateExpression('200*10%')))
  check('−5 là số âm', evaluateExpression('-5') === -5, String(evaluateExpression('-5')))
  check('Chia cho 0 -> null', evaluateExpression('5/0') === null, String(evaluateExpression('5/0')))
  check('Biểu thức hỏng -> null', evaluateExpression('12+*3') === null, String(evaluateExpression('12+*3')))
  check('Dấu ngoặc không cân -> null', evaluateExpression('(2+3') === null, String(evaluateExpression('(2+3')))
  check('Chuỗi rỗng -> null', evaluateExpression('  ') === null)
  check('Ký tự lạ -> null', evaluateExpression('abc') === null)
  check('Phân số thập phân 12.5+7.5 = 20', evaluateExpression('12.5+7.5') === 20, String(evaluateExpression('12.5+7.5')))
}

// ------------------------------------------------------- IMPORT / XUAT JSON
console.log('\n[6] Chuẩn hoá dữ liệu import (domain/importState.ts)')
{
  check('Tệp rỗng -> null', sanitizeImportedState(null) === null)
  check('Không phải object -> null', sanitizeImportedState('abc') === null)
  check('Thiếu mảng categories -> null', sanitizeImportedState({ transactions: [] }) === null)

  const base = sanitizeImportedState({ categories: [] })
  check('Chỉ có categories -> vẫn hợp lệ', base !== null)
  check('settings thiếu -> lấy mặc định', base !== null && base.settings.warnThreshold === 0.8, base && String(base.settings.warnThreshold))

  const nullSettings = sanitizeImportedState({ categories: [], settings: null })
  check('settings = null -> KHÔNG làm sập app', nullSettings !== null && nullSettings.settings.warnThreshold === 0.8)
  check('settings = null -> đủ 8 trường', nullSettings !== null && Object.keys(nullSettings.settings).length === 8)

  const bad = sanitizeImportedState({
    categories: [],
    settings: { warnThreshold: null, overThreshold: 'x', theme: 'neon' },
    transactions: [{ id: 't1', type: 'expense', categoryId: 'c', walletId: 'w', amount: 'abc', date: '2026-12-01', note: 'x' }],
    budgets: 'khong phai mang',
    recurrings: [{ id: 'r1', dayOfMonth: 99, amount: 100 }],
  })
  check('Số tiền sai kiểu -> 0', bad !== null && bad.transactions[0].amount === 0)
  check('Giao dịch thiếu attachmentIds -> mảng rỗng', bad !== null && Array.isArray(bad.transactions[0].attachmentIds))
  check('budgets sai kiểu -> mảng rỗng', bad !== null && bad.budgets.length === 0)
  check('Ngày mẫu vượt 31 -> 31', bad !== null && bad.recurrings[0].dayOfMonth === 31)
  check('Ngưỡng sai kiểu -> mặc định', bad !== null && bad.settings.warnThreshold === 0.8)
  check('Theme lạ -> sáng', bad !== null && bad.settings.theme === 'light')

  const broken = readImportPayload('{ khong phai json')
  check('JSON hỏng -> báo lỗi, không ném lỗi', broken.ok === false && broken.message.length > 0)
  const wrongShape = readImportPayload(JSON.stringify({ transactions: [] }))
  check('JSON thiếu categories -> báo lỗi', wrongShape.ok === false)
  const good = readImportPayload(JSON.stringify({ categories: [], settings: null, transactions: [{ id: 't', amount: 5 }] }))
  check('JSON hợp lệ (settings null) -> nhập được', good.ok === true && good.transactionCount === 1, good.message)
}
// ------------------------------------------------- NGUONG CANH BAO DUNG CHUNG
console.log('\n[7] Ngưỡng cảnh báo dùng chung cho Cảnh báo + Cài đặt (constants/rules.ts)')
{
  check('Tuỳ chọn ngưỡng sắp hết nằm trong khoảng thanh trượt',
    WARN_THRESHOLD_OPTIONS.every((v) => v >= WARN_THRESHOLD_RANGE.min && v <= WARN_THRESHOLD_RANGE.max))
  check('Hai đầu khoảng ngưỡng sắp hết đều có trong danh sách chọn',
    WARN_THRESHOLD_OPTIONS.includes(WARN_THRESHOLD_RANGE.min) && WARN_THRESHOLD_OPTIONS.includes(WARN_THRESHOLD_RANGE.max))
  check('Tuỳ chọn ngưỡng vượt nằm trong khoảng thanh trượt',
    OVER_THRESHOLD_OPTIONS.every((v) => v >= OVER_THRESHOLD_RANGE.min && v <= OVER_THRESHOLD_RANGE.max))
  check('Hai đầu khoảng ngưỡng vượt đều có trong danh sách chọn',
    OVER_THRESHOLD_OPTIONS.includes(OVER_THRESHOLD_RANGE.min) && OVER_THRESHOLD_OPTIONS.includes(OVER_THRESHOLD_RANGE.max))
  check('Danh sách chọn đủ phong phú (>5 mức mỗi loại)',
    WARN_THRESHOLD_OPTIONS.length > 5 && OVER_THRESHOLD_OPTIONS.length > 5)
}
// ------------------------------------------------------------- XAC THUC
console.log('\n[8] Xác thực email + mật khẩu (domain/auth.ts)')
{
  check('Email rỗng -> báo lỗi', validateEmail('') !== null)
  check('Email thiếu @ -> báo lỗi', validateEmail('abc') !== null)
  check('Email thiếu tên miền -> báo lỗi', validateEmail('a@b') !== null)
  check('Email hợp lệ -> hợp lệ', validateEmail('ban@example.com') === null)
  check('Mật khẩu quá ngắn -> báo lỗi', validatePassword('123') !== null)
  check('Mật khẩu đủ độ dài -> hợp lệ', validatePassword('matkhau123') === null)
  check('Xác nhận mật khẩu lệch -> báo lỗi', validatePasswordConfirm('a1234567', 'b1234567') !== null)
  check('Xác nhận mật khẩu khớp -> hợp lệ', validatePasswordConfirm('a1234567', 'a1234567') === null)
  check('Chuẩn hoá email viết thường', normalizeEmail('  BaN@Example.COM ') === 'ban@example.com')
  check('So sánh chuỗi bằng nhau', safeEqual('abc', 'abc'))
  check('So sánh chuỗi khác nhau', !safeEqual('abc', 'abd'))
  check('So sánh chuỗi khác độ dài', !safeEqual('abc', 'abcd'))
  check('Salt sinh ra khác nhau', createSalt() !== createSalt())
  check('sanitizeUser loại bỏ dữ liệu rác', sanitizeUser({ id: 'u1' }) === null)
  check('sanitizeUser chấp nhận dữ liệu hợp lệ', sanitizeUser({ id: 'u1', email: 'A@B.com' })?.email === 'a@b.com')
}
// -------------------------------------------------- SAO LUU / KHOI PHUC
console.log('\n[9] Doc tep sao luu (domain/backup.ts)')
{
  const valid = JSON.stringify({
    kind: BACKUP_KIND,
    version: 1,
    exportedAt: '2026-01-02T03:04:05.000Z',
    account: { id: 'usr_1', email: 'a@b.com', displayName: 'A', createdAt: 'x', salt: 's', hash: 'h' },
    token: 'tok_1',
    state: {
      version: 1,
      categories: [{ id: 'c1', name: 'An uong' }],
      transactions: [{ id: 't1', amount: 100 }],
      settings: { warnThreshold: 0.8 },
    },
    attachments: [
      { id: 'att_1', name: 'a.png', mime: 'image/png', size: 10, createdAt: 'x', dataBase64: 'AAA=' },
    ],
  })

  const ok = parseBackup(valid)
  check('Tep sao luu hop le -> doc duoc', ok.ok === true, ok.message)
  check('Tep sao luu hop le -> giu tai khoan', ok.payload?.account?.email === 'a@b.com')
  check('Tep sao luu hop le -> giu salt + hash', ok.payload?.account?.salt === 's' && ok.payload?.account?.hash === 'h')
  check('Tep sao luu hop le -> giu token', ok.payload?.token === 'tok_1')
  check('Tep sao luu hop le -> giu anh dinh kem', ok.payload?.attachments.length === 1)
  check('Tep sao luu hop le -> chuan hoa giao dich (attachmentIds rong)',
    ok.payload?.state.transactions[0]?.attachmentIds?.length === 0)

  const summary = ok.payload ? summarizeBackup(ok.payload) : null
  check('Tom tat -> so giao dich', summary?.transactions === 1)
  check('Tom tat -> so anh', summary?.images === 1)
  check('Tom tat -> co the dang nhap ngay', summary?.canLogin === true)

  check('JSON hong -> bao loi, khong nem loi', parseBackup('{{{').ok === false)
  check('Tep khong phai object -> bao loi', parseBackup('[]').ok === false)
  check('Tep cua ung dung khac -> bao loi', parseBackup(JSON.stringify({ kind: 'other' })).ok === false)
  check('Tep thieu danh muc -> bao loi', parseBackup(JSON.stringify({ kind: BACKUP_KIND, state: {} })).ok === false)
  check('Tep thieu giao dich -> van dung duoc', parseBackup(JSON.stringify({ kind: BACKUP_KIND, state: { categories: [] } })).ok === true)
  check('Anh khong hop le bi loai',
    parseBackup(JSON.stringify({ kind: BACKUP_KIND, state: { categories: [] }, attachments: [{ id: 'x' }, 'y'] })).payload?.attachments.length === 0)
  check('Tep khong co tai khoan -> account null',
    parseBackup(JSON.stringify({ kind: BACKUP_KIND, state: { categories: [] } })).payload?.account === null)
  check('Ten tep sao luu co ngay', backupFileName(new Date(2026, 0, 5)).endsWith('20260105.json'))
  check('Ten tep sao luu co duoi .json', backupFileName().endsWith('.json'))
}
// --------------------------------------------------- XUAT EXCEL (.XLSX)
console.log('\n[10] Zip + Xlsx + bao cao Excel (lib/zip.ts, domain/xlsx.ts, domain/excelReport.ts)')
{
  const enc = new TextEncoder()

  // --- CRC-32 ---
  check('crc32 co gia tri chuan cho chuoi "123456789"',
    crc32(enc.encode('123456789')) === 0xcbf43926, crc32(enc.encode('123456789')).toString(16))
  check('crc32 cua rong = 0', crc32(new Uint8Array(0)) === 0)

  // --- ZIP ---
  const zip = createZip([{ name: 'a.txt', data: enc.encode('xin chao') }], new Date(2026, 0, 5))
  check('Zip bat dau bang magic PK\\x03\\x04',
    zip[0] === 0x50 && zip[1] === 0x4b && zip[2] === 0x03 && zip[3] === 0x04)
  check('Zip ket thuc bang magic PK\\x05\\x06',
    zip[zip.length - 22] === 0x50 && zip[zip.length - 21] === 0x4b && zip[zip.length - 20] === 0x05 && zip[zip.length - 19] === 0x06)
  check('Zip chua ten file', new TextDecoder().decode(zip).includes('a.txt'))

  // --- XML / ten cot ---
  check('escapeXml thoat & < > "',
    escapeXml('a & b < c > d "e"') === 'a &amp; b &lt; c &gt; d &quot;e&quot;')
  check('Ten cot: 0 -> A', columnName(0) === 'A')
  check('Ten cot: 25 -> Z', columnName(25) === 'Z')
  check('Ten cot: 26 -> AA', columnName(26) === 'AA')
  check('Ten cot: 27 -> AB', columnName(27) === 'AB')
  check('Ten sheet bo ky tu cam', safeSheetName('a[b]:c*d?e/f\\g') === 'a b c d e f g')
  check('Ten sheet cat ngan 31 ky tu', safeSheetName('x'.repeat(50)).length === 31)

  // --- File xlsx ---
  const xlsx = buildXlsx([{ name: 'Test', rows: [['Tieu de', 'So'], ['A', 1234]] }])
  const xlsxText = new TextDecoder().decode(xlsx)
  check('Xlsx la file Zip hop le', xlsx[0] === 0x50 && xlsx[1] === 0x4b)
  check('Xlsx co [Content_Types].xml', xlsxText.includes('[Content_Types].xml'))
  check('Xlsx co workbook.xml', xlsxText.includes('xl/workbook.xml'))
  check('Xlsx co sheet1.xml', xlsxText.includes('xl/worksheets/sheet1.xml'))
  check('Xlsx co styles.xml', xlsxText.includes('xl/styles.xml'))
  check('Xlsx ghi so o (khong phai chuoi)', xlsxText.includes('<v>1234</v>'))
  check('Xlsx ghi chuoi co the escape', sheetXml({ name: 'S', rows: [['a & b']] }).includes('a &amp; b'))

  // --- Bao cao Excel ---
  const st = {
    version: 1,
    categories: [{ id: 'c1', name: 'Ăn uống', kind: 'expense', icon: 'FaEllipsis', color: '#f97316', isEssential: false, isDiscretionary: false, isSavings: false, isSalary: false, isBuiltIn: true, createdAt: '2026-01-01' }],
    wallets: [{ id: 'w1', name: 'Tiền mặt', type: 'cash', icon: 'FaWallet', color: '#f97316', openingBalance: 0, isBuiltIn: true, createdAt: '2026-01-01' }],
    budgets: [{ id: 'b1', month: '2026-12', categoryId: 'c1', amount: 1000, createdAt: '2026-12-01', updatedAt: '2026-12-01' }],
    transactions: [
      { id: 't1', type: 'expense', categoryId: 'c1', walletId: 'w1', amount: 400, date: '2026-12-05', note: 'A', attachmentIds: [], createdAt: '2026-12-05' },
      { id: 't2', type: 'income', categoryId: 'c1', walletId: 'w1', amount: 900, date: '2026-12-06', note: 'B', attachmentIds: [], createdAt: '2026-12-06' },
      { id: 't3', type: 'expense', categoryId: 'c1', walletId: 'w1', amount: 700, date: '2026-11-05', note: 'C', attachmentIds: [], createdAt: '2026-11-05' },
    ],
    recurrings: [],
    attachments: [],
    settings: { currency: 'VND', warnThreshold: 0.8, overThreshold: 1, defaultSavingsRate: 0.1, essentialRate: 0.3, showRuleHints: true, theme: 'light', decimals: 0 },
    seeded: true,
  } as never

  const sheets = buildExcelSheets(st, { kind: 'month', value: '2026-12' })
  check('Bao cao co 4 sheet', sheets.length === 4, String(sheets.length))
  check('Sheet giao dich chi lay dung thang 12/2026 (2 dong)', sheets[1].rows.length === 3, String(sheets[1].rows.length))
  check('Tong quan: thu = 900', sheets[0].rows[2][1] === 900, String(sheets[0].rows[2][1]))
  check('Tong quan: chi = 400', sheets[0].rows[3][1] === 400, String(sheets[0].rows[3][1]))
  check('Tong quan: con lai = 500', sheets[0].rows[4][1] === 500, String(sheets[0].rows[4][1]))
  check('Giao dich: sap xep giam dan theo ngay', sheets[1].rows[1][0] === '06/12/2026', String(sheets[1].rows[1][0]))
  check('Giao dich: thu co dau +', sheets[1].rows[1][5] === 900, String(sheets[1].rows[1][5]))
  check('Giao dich: chi co dau -', sheets[1].rows[2][5] === -400, String(sheets[1].rows[2][5]))
  check('Dung tru: thuc chi = 400', sheets[2].rows[1][3] === 400, String(sheets[2].rows[1][3]))
  check('Dung tru: con lai = 600', sheets[2].rows[1][4] === 600, String(sheets[2].rows[1][4]))
  check('Dung tru: ti le 40%', sheets[2].rows[1][5] === 40, String(sheets[2].rows[1][5]))
  check('Tong hop: dung du tru 1000', sheets[3].rows[1][1] === 1000, String(sheets[3].rows[1][1]))

  const yearSheets = buildExcelSheets(st, { kind: 'year', value: '2026' })
  check('Xuat ca nam lay ca 3 giao dich', yearSheets[1].rows.length === 4, String(yearSheets[1].rows.length))
  check('Nhan ky: Thang 12/2026', periodLabel({ kind: 'month', value: '2026-12' }) === 'Tháng 12/2026')
  check('Nhan ky: Nam 2026', periodLabel({ kind: 'year', value: '2026' }) === 'Năm 2026')
  check('inPeriod: thang khop', inPeriod('2026-12-15', { kind: 'month', value: '2026-12' }) === true)
  check('inPeriod: thang khac khop', inPeriod('2026-11-15', { kind: 'month', value: '2026-12' }) === false)
  check('inPeriod: nam khop', inPeriod('2026-11-15', { kind: 'year', value: '2026' }) === true)
}
// ---------------------------------------------------------------- TỔNG KẾT
console.log('\n' + '='.repeat(62))
console.log(`KẾT QUẢ: ${passed} đạt, ${failed} không đạt`)
console.log('='.repeat(62))
if (failed > 0) process.exit(1)

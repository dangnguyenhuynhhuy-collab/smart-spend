/**
 * ============================================================================
 *  BỘ ĐÁNH GIÁ BIỂU THỨC SỐ HỌC
 * ============================================================================
 *  Bàn phím máy tính toán cần tính đúng thứ tự ưu tiên: 2+3×4 = 14 chứ không
 *  phải 20. Bộ đánh giá dưới đây dùng phân tích cú pháp đệ quy (recursive
 *  descent) nên không cần thư viện ngoài.
 *
 *  Hỗ trợ: +, −, ×, ÷, số thập phân, dấu ngoặc và phần trăm.
 *
 *  Quy ước phần trăm (đúng như máy tính iOS/Android/Excel):
 *    50%          = 0,5
 *    200 + 10%    = 220   (10% của 200)
 *    200 − 10%    = 180
 *    200 × 10%    = 20
 */

export type Operator = '+' | '-' | '*' | '/'

type TokenType = 'number' | 'operator' | 'percent' | 'lparen' | 'rparen'

interface Token {
  type: TokenType
  value?: number
  op?: Operator
}

/**
 * Một toán hạng trong biểu thức.
 * `percentRaw` lưu giá trị gốc khi toán hạng có ký hiệu % (vd: "10%" -> 10),
 * nhờ vậy biểu thức "200 + 10%" hiểu được là 200 + 10% của 200.
 */
interface Operand {
  value: number
  percentRaw?: number
}

/** Chuẩn hoá ký tự hiển thị thành ký tự toán học */
export function normalizeExpression(input: string): string {
  return input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.')
}

function tokenize(input: string): Token[] | null {
  const s = normalizeExpression(input)
  const tokens: Token[] = []
  let i = 0

  while (i < s.length) {
    const ch = s[i]

    if (ch === ' ' || ch === "'") {
      i += 1
      continue
    }

    if (ch >= '0' && ch <= '9') {
      let raw = ''
      while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || s[i] === '.')) {
        raw += s[i]
        i += 1
      }
      const value = Number(raw)
      if (!Number.isFinite(value)) return null
      tokens.push({ type: 'number', value })
      continue
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'operator', op: ch as Operator })
      i += 1
      continue
    }

    if (ch === '%') {
      tokens.push({ type: 'percent' })
      i += 1
      continue
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' })
      i += 1
      continue
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' })
      i += 1
      continue
    }

    // Ký tự lạ -> biểu thức không hợp lệ
    return null
  }

  return tokens
}

/**
 * Tính giá trị biểu thức. Trả về null nếu biểu thức sai hoặc chia cho 0.
 */
export function evaluateExpression(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  const parsed = tokenize(trimmed)
  if (!parsed || parsed.length === 0) return null
  const tokens: Token[] = parsed

  let pos = 0

  /** Biểu thức: term (('+' | '-') term)* */
  function parseExpression(): Operand | null {
    let left = parseTerm()
    if (left === null) return null

    while (pos < tokens.length) {
      const token = tokens[pos]
      if (token.type !== 'operator' || (token.op !== '+' && token.op !== '-')) break
      pos += 1
      const right = parseTerm()
      if (right === null) return null

      if (right.percentRaw !== undefined) {
        // "200 + 10%" -> 200 + 10% của 200
        const delta: number = left.value * (right.percentRaw / 100)
        left = {
          value: token.op === '+' ? left.value + delta : left.value - delta,
        }
      } else {
        left = { value: token.op === '+' ? left.value + right.value : left.value - right.value }
      }
    }
    return left
  }

  /** Tích số: unary (('*' | '/') unary)* */
  function parseTerm(): Operand | null {
    let left = parseUnary()
    if (left === null) return null

    while (pos < tokens.length) {
      const token = tokens[pos]
      if (token.type !== 'operator' || (token.op !== '*' && token.op !== '/')) break
      pos += 1
      const right = parseUnary()
      if (right === null) return null

      if (token.op === '*') {
        left = { value: left.value * right.value }
      } else {
        if (right.value === 0) return null // chia cho 0
        left = { value: left.value / right.value }
      }
    }
    return left
  }

  /** Dấu một: ('+' | '-')* primary */
  function parseUnary(): Operand | null {
    const token = tokens[pos]
    if (token && token.type === 'operator' && (token.op === '+' || token.op === '-')) {
      pos += 1
      const operand = parseUnary()
      if (operand === null) return null
      return { value: token.op === '-' ? -operand.value : operand.value }
    }
    return parsePrimary()
  }

  /** primary: number | number% | '(' expression ')' */
  function parsePrimary(): Operand | null {
    const token = tokens[pos]
    if (!token) return null

    if (token.type === 'number') {
      pos += 1
      const raw = token.value ?? 0
      if (tokens[pos] && tokens[pos].type === 'percent') {
        pos += 1
        return { value: raw / 100, percentRaw: raw }
      }
      return { value: raw }
    }

    if (token.type === 'lparen') {
      pos += 1
      const operand = parseExpression()
      if (operand === null) return null
      if (!tokens[pos] || tokens[pos].type !== 'rparen') return null
      pos += 1
      return { value: operand.value }
    }

    return null
  }

  const result = parseExpression()
  if (result === null || pos !== tokens.length) return null
  if (!Number.isFinite(result.value)) return null
  return result.value
}

/** Định dạng biểu thức để hiển thị (dùng ký hiệu × ÷ −) */
export function formatExpression(input: string): string {
  return input.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−')
}

/**
 * Chuẩn hoá số tiền từ kết quả tính: làm tròn về số nguyên gần nhất.
 * Dùng cho các phép tính tiền nên không giữ phần thập phân.
 */
export function toMoney(value: number): number {
  return Math.round(value)
}

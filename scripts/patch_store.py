import io, sys

path = "/workspace/src/store/useAppStore.ts"
src = io.open(path, encoding="utf-8").read()

start = src.index("      importState: (raw) => {")
end = src.index("      },", start) + len("      },\n")

new = """      /**
       * Nhập dữ liệu từ tệp JSON.
       * Mọi trường đều được kiểm tra và chuẩn hoá trước khi đưa vào store —
       * tệp thiếu `settings` hoặc sai kiểu sẽ không làm sập ứng dụng.
       */
      importState: (raw) => {
        let parsed: unknown
        try {
          parsed = JSON.parse(raw)
        } catch {
          return { ok: false, message: 'Không đọc được tệp JSON.' }
        }

        const state = sanitizeImportedState(parsed)
        if (!state) {
          return { ok: false, message: 'Tệp dữ liệu không đúng định dạng.' }
        }

        set(state)
        return { ok: true, message: `Đã nhập ${state.transactions.length} giao dịch.` }
      },
"""

src = src[:start] + new + src[end:]
io.open(path, "w", encoding="utf-8").write(src)
print("DA PATCH importState")
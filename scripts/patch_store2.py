import io, sys

path = "/workspace/src/store/useAppStore.ts"
src = io.open(path, encoding="utf-8").read()

# 1) Xoá const DEFAULT_SETTINGS cục bộ, dùng bản dùng chung trong domain/importState
old_const = """const DEFAULT_SETTINGS: AppSettings = {
  currency: 'VND',
  warnThreshold: 0.8,
  overThreshold: 1,
  defaultSavingsRate: 0.1,
  essentialRate: 0.3,
  showRuleHints: true,
  theme: 'light',
  decimals: 0,
}"""
if old_const not in src:
    print("KHONG KHOP DEFAULT_SETTINGS")
    sys.exit(1)
src = src.replace(old_const, "/* Cài đặt mặc định dùng chung với lớp domain (xem domain/importState.ts) */", 1)

# 2) Import DEFAULT_SETTINGS từ domain
old_imp = "import { sanitizeImportedState } from '@/domain/importState'"
new_imp = "import { DEFAULT_SETTINGS, sanitizeImportedState } from '@/domain/importState'"
if old_imp not in src:
    print("KHONG KHOP import")
    sys.exit(1)
src = src.replace(old_imp, new_imp, 1)

io.open(path, "w", encoding="utf-8").write(src)
print("DA PATCH DEFAULT_SETTINGS")
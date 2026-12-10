import type { IconType } from 'react-icons'
import {
  FaArrowRightArrowLeft, FaArrowTrendDown, FaArrowTrendUp, FaArrowUp, FaArrowDown,
  FaBars, FaBell, FaBolt, FaBriefcase, FaBug, FaBullseye, FaCalculator, FaCalendar,
  FaCamera, FaChartColumn, FaChartLine, FaChartPie, FaCheck, FaChevronDown,
  FaChevronLeft, FaChevronRight, FaCircleCheck, FaCircleInfo, FaCircleXmark, FaClock,
  FaCloudArrowUp, FaCoins, FaCopy, FaCreditCard, FaDownload, FaEllipsis, FaEnvelope,
  FaGear, FaGift, FaHouse, FaLandmark, FaLightbulb, FaListUl, FaLocationDot,
  FaMagnifyingGlass, FaMobileScreen, FaMoneyBill, FaMoneyBillTrendUp, FaPaperclip,
  FaPen, FaPlane, FaPlus, FaRepeat, FaSackDollar, FaSliders, FaSort, FaGifts,
  FaStore, FaSun, FaMoon, FaTag, FaTrash, FaTriangleExclamation, FaUtensils, FaCar,
  FaBagShopping, FaHeartPulse, FaGamepad, FaPiggyBank, FaGraduationCap, FaUsers,
  FaWandMagicSparkles, FaWallet, FaXmark,
} from 'react-icons/fa6'

/**
 * Bảng tra cứu icon theo khoá chuỗi.
 * Dùng import tĩnh (không import động) để bundler tree-shake và để TypeScript
 * bắt lỗi khi khoá bị sai.
 */
const ICONS: Record<string, IconType> = {
  FaArrowRightArrowLeft, FaArrowTrendDown, FaArrowTrendUp, FaArrowUp, FaArrowDown,
  FaBars, FaBell, FaBolt, FaBriefcase, FaBug, FaBullseye, FaCalculator, FaCalendar,
  FaCamera, FaChartColumn, FaChartLine, FaChartPie, FaCheck, FaChevronDown,
  FaChevronLeft, FaChevronRight, FaCircleCheck, FaCircleInfo, FaCircleXmark, FaClock,
  FaCloudArrowUp, FaCoins, FaCopy, FaCreditCard, FaDownload, FaEllipsis, FaEnvelope,
  FaGear, FaGift, FaHouse, FaLandmark, FaLightbulb, FaListUl, FaLocationDot,
  FaMagnifyingGlass, FaMobileScreen, FaMoneyBill, FaMoneyBillTrendUp, FaPaperclip,
  FaPen, FaPlane, FaPlus, FaRepeat, FaSackDollar, FaSliders, FaSort, FaGifts,
  FaStore, FaSun, FaMoon, FaTag, FaTrash, FaTriangleExclamation, FaUtensils, FaCar,
  FaBagShopping, FaHeartPulse, FaGamepad, FaPiggyBank, FaGraduationCap, FaUsers,
  FaWandMagicSparkles, FaWallet, FaXmark,
}

export interface CategoryIconProps {
  name: string
  className?: string
}

/** Render icon theo khoá; nếu khoá lạ thì fallback về icon dấu ba chấm. */
export function CategoryIcon({ name, className }: CategoryIconProps) {
  const Icon = ICONS[name] ?? FaEllipsis
  return <Icon className={className} aria-hidden />
}

export { ICONS as ICON_MAP }

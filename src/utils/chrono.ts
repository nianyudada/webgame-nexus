/**
 * 年号纪年汉字化（2026-11-21）
 * 1→元年，2→二年，3→三年 …… 10→十年，11→十一年，20→二十年，21→二十一年……
 * 注意：仅"第一年"用"元年"，其余用普通汉字数字。
 */

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 数字转汉字（1-99 足够纪年使用；更大数用通用递归） */
export function numberToChinese(n: number): string {
  if (n <= 0) return '零';
  if (n < 10) return DIGITS[n];
  if (n < 20) return `十${n === 10 ? '' : DIGITS[n - 10]}`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${DIGITS[tens]}十${ones === 0 ? '' : DIGITS[ones]}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    if (rest === 0) return `${DIGITS[hundreds]}百`;
    if (rest < 10) return `${DIGITS[hundreds]}百零${DIGITS[rest]}`;
    return `${DIGITS[hundreds]}百${numberToChinese(rest)}`;
  }
  return String(n);
}

/** 纪年用：1→元年，其余→汉字数字 + 年 */
export function formatYear(year: number): string {
  return year === 1 ? '元年' : `${numberToChinese(year)}年`;
}

/** 年号 + 纪年，如"景衡元年" */
export function formatEraYear(eraName: string, year: number): string {
  return `${eraName}${formatYear(year)}`;
}

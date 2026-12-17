import type { Category, IngestPayload, MerchantRule } from './types';

export interface ParsedTransaction {
  skipped: false;
  amount_cents: number;
  merchant: string;
}

export interface SkippedTransaction {
  skipped: true;
  reason: string;
}

export type ParseResult = ParsedTransaction | SkippedTransaction;

interface BuiltinRule {
  category: Category;
  is_impulsive: 0 | 1;
  keywords: string[];
}

/**
 * 内置关键词规则（按优先级从高到低匹配）
 * 注意：交通规则优先于“充值”固定规则，以保证“岭南通充值”归类为 交通 + 必要
 */
const BUILTIN_RULES: BuiltinRule[] = [
  {
    category: '交通',
    is_impulsive: 0,
    keywords: [
      '岭南通',
      '广佛通',
      '羊城通',
      '深圳通',
      '一卡通',
      '交通卡',
      '公交',
      '地铁',
      '高铁',
      '12306',
      '铁路',
      '滴滴',
      '打车',
      '高德打车',
      '曹操出行',
      'T3出行',
      '哈啰',
      '青桔',
      '美团单车',
      '加油',
      '中石化',
      '中石油',
      '停车',
      '高速',
      'ETC',
    ],
  },
  {
    category: '餐饮',
    is_impulsive: 1,
    keywords: [
      '奶茶',
      '咖啡',
      '星巴克',
      'Starbucks',
      '瑞幸',
      'luckin',
      '霸王茶姬',
      '喜茶',
      '奈雪',
      '一点点',
      '茶百道',
      '古茗',
      '沪上阿姨',
      '蜜雪冰城',
      '库迪',
      'Manner',
      '甜品',
      '蛋糕',
      '烧烤',
      '夜宵',
      '零食',
      '炸鸡',
      '冰淇淋',
      '哈根达斯',
      '鲍师傅',
    ],
  },
  {
    category: '娱乐',
    is_impulsive: 1,
    keywords: [
      '泡泡玛特',
      'POP MART',
      'Steam',
      '任天堂',
      'Nintendo',
      'Switch',
      'PlayStation',
      'PSN',
      'Xbox',
      'App Store',
      '游戏',
      '米哈游',
      '网易游戏',
      '腾讯游戏',
      '盲盒',
      '电影',
      '影城',
      '影院',
      '剧本杀',
      'KTV',
      '演唱会',
      '音乐节',
    ],
  },
  {
    category: '购物',
    is_impulsive: 1,
    keywords: [
      '淘宝',
      '天猫',
      '京东',
      '拼多多',
      '抖音商城',
      '得物',
      '小红书',
      '名创优品',
      '优衣库',
      'ZARA',
      '潮玩',
      '手办',
      '美妆',
      '丝芙兰',
    ],
  },
  {
    category: '固定',
    is_impulsive: 0,
    keywords: [
      '水电',
      '水费',
      '电费',
      '燃气',
      '煤气',
      '物业',
      '房租',
      '宽带',
      '话费',
      '中国移动',
      '中国联通',
      '中国电信',
      '充值',
      '社保',
      '医保',
      '房贷',
    ],
  },
  {
    category: '餐饮',
    is_impulsive: 0,
    keywords: [
      '菜场',
      '菜市场',
      '生鲜',
      '钱大妈',
      '盒马',
      '叮咚买菜',
      '朴朴',
      '美团买菜',
      '超市',
      '便利店',
      '7-Eleven',
      '全家',
      '罗森',
      '美宜佳',
      '食堂',
      '早餐',
      '快餐',
      '沙县',
      '拉面',
      '米粉',
      '肠粉',
      '麦当劳',
      '肯德基',
    ],
  },
  {
    category: '其他',
    is_impulsive: 0,
    keywords: ['药房', '药店', '大参林', '海王星辰', '老百姓大药房', '医院', '诊所', '挂号', '体检'],
  },
];

const IGNORE_AMOUNT_LINE_RE = /(余额|优惠|立减|满减|抵扣|红包|返现|积分|手续费|原价|可用额度|账单分期)/;

const MERCHANT_LABEL_RE =
  /^(?:收款方(?:全称)?|商户全称|商户名称|交易对象|商品说明|商品|付款给|转账给|对方账户|对方)\s*[:：]?\s*(.*)$/;

const UI_NOISE_EXACT = new Set([
  '支付成功',
  '付款成功',
  '交易成功',
  '扣款成功',
  '充值成功',
  '已完成',
  '完成',
  '确定',
  '返回',
  '关闭',
  '账单详情',
  '交易详情',
  '付款方式',
  '支付方式',
  '当前状态',
  '支付时间',
  '付款时间',
  '交易时间',
  '创建时间',
  '交易单号',
  '商户单号',
  '订单编号',
  '账单分类',
  '收款方备注',
  '收款方',
  '商户全称',
  '商品说明',
  '商品',
  '更多服务',
  '查看详情',
  '联系商户',
  '对订单有疑惑',
  '对账单有疑问',
  '开发票',
  '电子发票',
  '微信支付',
  '支付宝',
  '零钱',
  '零钱通',
  '余额宝',
  '花呗',
  '账户余额',
  '亲属卡',
  '先用后付',
  '摇一摇',
  '去看看',
  '立即领取',
  '无',
]);

const UI_NOISE_PATTERNS: RegExp[] = [
  /^[¥￥$€\-+0-9.,\s]+$/, // 纯金额或数字
  /^\d{1,2}:\d{2}(?::\d{2})?$/, // 时间 10:22
  /^\d{4}[-/年]\d{1,2}[-/月]\d{1,2}/, // 日期
  /^(?:5G|4G|LTE|Wi-Fi|WIFI|中国移动|中国联通|中国电信|\d{1,3}%)$/i, // 状态栏
  /^(?:付款方式|支付方式|当前状态|支付时间|付款时间|交易时间|交易单号|商户单号|订单号|订单编号|创建时间|账单分类|备注|优惠|立减|余额|积分|已优惠|本次消费|本月已消费)/,
  /(?:储蓄卡|信用卡|借记卡|银行卡|余额宝|零钱通|花呗)\s*[（(]?\d{4}[）)]?/,
  /^(?:已省|立减|满减|支付有优惠|摇出|领取|点击查看|申请开票|赞赏|评价)/,
];

function cleanLine(line: string): string {
  return line
    .replace(/\u00A0/g, ' ')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDecimalToCents(raw: string): number | null {
  const normalized = raw.replace(/,/g, '').trim();
  const match = /^-?(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;
  const yuan = Number(match[1]);
  const fenStr = (match[2] ?? '').padEnd(2, '0');
  const fen = Number(fenStr);
  if (!Number.isFinite(yuan) || !Number.isFinite(fen)) return null;
  return yuan * 100 + fen;
}

/**
 * 从微信/支付宝 OCR 文本中确定性提取金额（单位：整数分）
 * 支持 -19.00 / ¥19.00 / ￥ 19.5 / ¥1,234.50 / 0.00 等常见格式
 */
export function extractAmountCents(text: string): number | null {
  const lines = text
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);

  // 1. 优先匹配带货币符号 ¥/￥ 的金额（忽略优惠/余额行）
  const currencyRe = /(?:^|[^0-9])-?\s*[¥￥]\s*(-?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|-?\d+(?:\.\d{1,2})?)/;
  for (const line of lines) {
    if (IGNORE_AMOUNT_LINE_RE.test(line)) continue;
    const m = currencyRe.exec(line);
    if (m) {
      const cents = parseDecimalToCents(m[1]);
      if (cents !== null) return cents;
    }
  }

  // 2. 匹配带负号的两位小数金额（微信/支付宝账单常见：-19.00 或 - 19.00）
  const negativeRe = /(?:^|[^\d])-+\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})(?:$|[^\d])/;
  for (const line of lines) {
    if (IGNORE_AMOUNT_LINE_RE.test(line)) continue;
    const m = negativeRe.exec(line);
    if (m) {
      const cents = parseDecimalToCents(m[1]);
      if (cents !== null) return cents;
    }
  }

  // 3. 匹配独立行的两位小数金额（如 19.00、0.00）
  const standaloneDecimalRe = /^(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s*元?$/;
  for (const line of lines) {
    if (IGNORE_AMOUNT_LINE_RE.test(line)) continue;
    const m = standaloneDecimalRe.exec(line);
    if (m) {
      const cents = parseDecimalToCents(m[1]);
      if (cents !== null) return cents;
    }
  }

  // 4. 兜底：全文匹配 -?\d+\.\d{2} 或 ¥\s*\d+(\.\d{1,2})?
  const fallbackLines = lines.filter((line) => !IGNORE_AMOUNT_LINE_RE.test(line));
  const fallbackText = fallbackLines.join('\n');
  const fallbackCurrency = /[¥￥]\s*(\d+(?:\.\d{1,2})?)/.exec(fallbackText);
  if (fallbackCurrency) {
    return parseDecimalToCents(fallbackCurrency[1]);
  }
  const fallbackDecimal = /(?:^|[^\d])-?(\d+\.\d{2})(?:$|[^\d])/.exec(fallbackText);
  if (fallbackDecimal) {
    return parseDecimalToCents(fallbackDecimal[1]);
  }

  return null;
}

function isNoiseLine(line: string): boolean {
  if (!line || line.length < 2) return true;
  if (UI_NOISE_EXACT.has(line)) return true;
  for (const re of UI_NOISE_PATTERNS) {
    if (re.test(line)) return true;
  }
  return false;
}

function sanitizeMerchant(raw: string): string {
  return raw
    .replace(/^[收款方商户名称全称交易对象商品说明付款给转账给:：\s]+/, (prefix) => {
      // 仅剥离前导冒号或明确标签前缀，防止误删商户名自身字符
      if (/^(?:收款方(?:全称)?|商户全称|商户名称|交易对象|商品说明|付款给|转账给)\s*[:：]?\s*$/.test(prefix)) {
        return '';
      }
      return prefix;
    })
    .replace(/[>›»]+$/g, '')
    .trim();
}

/**
 * 从微信/支付宝 OCR 文本中提取商户/收款方名称
 */
export function extractMerchant(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);

  // 1. 优先匹配显式标签（收款方 / 商户全称 / 商品说明 / 付款给 等）
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = MERCHANT_LABEL_RE.exec(line);
    if (m) {
      const inlineValue = sanitizeMerchant(m[1]);
      if (inlineValue && !isNoiseLine(inlineValue)) {
        return inlineValue;
      }
      // 标签与值分两行的情况
      const nextLine = lines[i + 1];
      if (nextLine) {
        const nextClean = sanitizeMerchant(nextLine);
        if (nextClean && !isNoiseLine(nextClean)) {
          return nextClean;
        }
      }
    }
  }

  // 2. 紧邻“支付成功 / 付款成功”或金额行上下的有效文本行
  const amountLineIdx = lines.findIndex(
    (line) => !IGNORE_AMOUNT_LINE_RE.test(line) && (/[¥￥]\s*\d/.test(line) || /^-?\d+(?:,\d{3})*\.\d{2}$/.test(line)),
  );
  if (amountLineIdx >= 0) {
    // 优先检查金额行上方（微信风格：商户名在金额上方）
    for (let offset = 1; offset <= 2; offset++) {
      const idx = amountLineIdx - offset;
      if (idx >= 0) {
        const candidate = sanitizeMerchant(lines[idx]);
        if (candidate && !isNoiseLine(candidate)) {
          return candidate;
        }
      }
    }
    // 再检查金额行下方（支付宝风格：商户名常在金额下方）
    for (let offset = 1; offset <= 2; offset++) {
      const idx = amountLineIdx + offset;
      if (idx < lines.length) {
        const candidate = sanitizeMerchant(lines[idx]);
        if (candidate && !isNoiseLine(candidate)) {
          return candidate;
        }
      }
    }
  }

  // 3. 兜底：取第一条非噪声候选行
  for (const line of lines) {
    const candidate = sanitizeMerchant(line);
    if (candidate && !isNoiseLine(candidate)) {
      return candidate;
    }
  }

  return '未知商户';
}

/**
 * 统一解析 Apple Pay / 微信 OCR / 支付宝 OCR 入参
 */
export function parseIngestPayload(payload: IngestPayload): ParseResult {
  // 1. 直接传入 amount（如 Apple Pay 自动化）
  if (typeof payload.amount === 'number' && Number.isFinite(payload.amount)) {
    const amountCents = Math.round(payload.amount * 100);
    if (amountCents <= 0) {
      return { skipped: true, reason: 'amount_non_positive' };
    }
    const merchant =
      payload.merchant && payload.merchant.trim()
        ? payload.merchant.trim()
        : payload.text
          ? extractMerchant(payload.text)
          : '未知商户';

    return {
      skipped: false,
      amount_cents: amountCents,
      merchant,
    };
  }

  // 2. OCR 文本解析路径
  const text = (payload.text ?? '').trim();
  if (!text) {
    throw new Error('缺少可解析的 text 或 amount 参数');
  }

  const amountCents = extractAmountCents(text);
  if (amountCents === null) {
    throw new Error('无法从文本中识别有效金额');
  }
  if (amountCents <= 0) {
    return { skipped: true, reason: 'amount_non_positive' };
  }

  const merchant =
    payload.merchant && payload.merchant.trim() ? payload.merchant.trim() : extractMerchant(text);

  return {
    skipped: false,
    amount_cents: amountCents,
    merchant,
  };
}

/**
 * 自动分类与冲动消费判定：
 * 1. 先查用户历史学习规则 (merchant_rules)
 * 2. 未命中则走内置关键词规则
 * 3. 默认 其他 + 必要(0)
 */
export function classifyTransaction(
  merchant: string,
  customRules: MerchantRule[] = [],
  rawText?: string,
): { category: Category; is_impulsive: 0 | 1 } {
  const normalizedMerchant = merchant.trim().toLowerCase();

  // 1a. 精确匹配用户规则
  const exact = customRules.find((r) => r.keyword.trim().toLowerCase() === normalizedMerchant);
  if (exact) {
    return { category: exact.category, is_impulsive: exact.is_impulsive };
  }

  // 1b. 子串包含匹配用户规则（优先最长关键词）
  const matchedCustom = customRules
    .filter((r) => {
      const kw = r.keyword.trim().toLowerCase();
      return kw.length > 0 && normalizedMerchant.includes(kw);
    })
    .sort((a, b) => b.keyword.length - a.keyword.length);

  if (matchedCustom.length > 0) {
    return {
      category: matchedCustom[0].category,
      is_impulsive: matchedCustom[0].is_impulsive,
    };
  }

  // 2. 内置关键词规则（先匹配 merchant，若 merchant 为“未知商户”则结合 rawText）
  const searchTarget =
    normalizedMerchant && normalizedMerchant !== '未知商户'
      ? normalizedMerchant
      : `${normalizedMerchant} ${(rawText ?? '').toLowerCase()}`;

  for (const rule of BUILTIN_RULES) {
    for (const kw of rule.keywords) {
      if (searchTarget.includes(kw.toLowerCase())) {
        return { category: rule.category, is_impulsive: rule.is_impulsive };
      }
    }
  }

  // 3. 默认兜底
  return { category: '其他', is_impulsive: 0 };
}

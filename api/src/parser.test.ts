import { describe, expect, it } from 'vitest';
import { calculateDailyRemainingCents, formatCentsToYuan } from './budget';
import {
  classifyTransaction,
  extractAmountCents,
  extractMerchant,
  parseIngestPayload,
} from './parser';
import type { MerchantRule } from './types';

describe('OCR 金额与商户解析', () => {
  it('解析微信支付成功页（瑞幸咖啡 ¥19.00）', () => {
    const wechatOcr = `
      10:22
      5G
      支付成功
      瑞幸咖啡
      ￥19.00
      付款方式 零钱
      完成
    `;

    const result = parseIngestPayload({
      source: 'wechat_ocr',
      text: wechatOcr,
    });

    expect(result.skipped).toBe(false);
    if (!result.skipped) {
      expect(result.amount_cents).toBe(1900);
      expect(result.merchant).toBe('瑞幸咖啡');

      const classified = classifyTransaction(result.merchant, [], wechatOcr);
      expect(classified).toEqual({ category: '餐饮', is_impulsive: 1 });
    }
  });

  it('解析微信账单详情页（忽略优惠行与余额行，提取实付负金额）', () => {
    const wechatDetailOcr = `
      账单详情
      喜茶(万菱汇店)
      -32.50
      当前状态 支付成功
      已优惠 ￥5.00
      零钱余额 ￥520.00
      支付时间 2026年12月17日 14:15:00
      商户全称 喜茶(万菱汇店)
    `;

    const result = parseIngestPayload({
      source: 'wechat_ocr',
      text: wechatDetailOcr,
    });

    expect(result.skipped).toBe(false);
    if (!result.skipped) {
      expect(result.amount_cents).toBe(3250);
      expect(result.merchant).toBe('喜茶(万菱汇店)');
      expect(classifyTransaction(result.merchant)).toEqual({
        category: '餐饮',
        is_impulsive: 1,
      });
    }
  });

  it('解析支付宝付款成功页（霸王茶姬）', () => {
    const alipayOcr = `
      完成
      付款成功
      ¥ 25.50
      霸王茶姬(天河城店)
      付款方式
      余额宝
      立减 ¥3.00
    `;

    const result = parseIngestPayload({
      source: 'alipay_ocr',
      text: alipayOcr,
    });

    expect(result.skipped).toBe(false);
    if (!result.skipped) {
      expect(result.amount_cents).toBe(2550);
      expect(result.merchant).toBe('霸王茶姬(天河城店)');
      expect(classifyTransaction(result.merchant)).toEqual({
        category: '餐饮',
        is_impulsive: 1,
      });
    }
  });

  it('解析岭南通充值并归类为 交通 + 必要消费', () => {
    const lingnantongOcr = `
      支付成功
      收款方：岭南通充值
      ￥100.00
      付款方式 招商银行储蓄卡(8888)
      完成
    `;

    const result = parseIngestPayload({
      source: 'wechat_ocr',
      text: lingnantongOcr,
    });

    expect(result.skipped).toBe(false);
    if (!result.skipped) {
      expect(result.amount_cents).toBe(10000);
      expect(result.merchant).toBe('岭南通充值');
      expect(classifyTransaction(result.merchant)).toEqual({
        category: '交通',
        is_impulsive: 0,
      });
    }
  });

  it('过滤 Apple Pay 0 元地铁进站记录（不入库）', () => {
    const applePayZero = parseIngestPayload({
      source: 'apple_pay',
      amount: 0,
      merchant: '广州地铁',
    });

    expect(applePayZero).toEqual({
      skipped: true,
      reason: 'amount_non_positive',
    });

    const applePayNegative = parseIngestPayload({
      source: 'apple_pay',
      amount: -1,
      merchant: '测试退款',
    });
    expect(applePayNegative.skipped).toBe(true);
  });

  it('过滤 OCR 文本中的 0.00 元进站记录', () => {
    const zeroOcr = `
      支付成功
      广州地铁进站
      ¥0.00
      完成
    `;

    const result = parseIngestPayload({
      source: 'alipay_ocr',
      text: zeroOcr,
    });

    expect(result).toEqual({
      skipped: true,
      reason: 'amount_non_positive',
    });
  });

  it('支持 Apple Pay 正常金额直传与分类', () => {
    const result = parseIngestPayload({
      source: 'apple_pay',
      amount: 68.9,
      merchant: '泡泡玛特门店',
    });

    expect(result).toEqual({
      skipped: false,
      amount_cents: 6890,
      merchant: '泡泡玛特门店',
    });

    if (!result.skipped) {
      expect(classifyTransaction(result.merchant)).toEqual({
        category: '娱乐',
        is_impulsive: 1,
      });
    }
  });

  it('支持千分位金额和无小数人民币符号', () => {
    expect(extractAmountCents('付款成功\n¥1,299.50\nApple Store')).toBe(129950);
    expect(extractAmountCents('支付成功\n¥15\n沙县小吃')).toBe(1500);
    expect(extractMerchant('支付成功\n收款方\n大参林药房\n¥45.00')).toBe('大参林药房');
  });

  it('无法识别金额时抛出明确错误', () => {
    expect(() =>
      parseIngestPayload({
        source: 'wechat_ocr',
        text: '支付成功\n已完成\n没有数字的文本',
      }),
    ).toThrow('无法从文本中识别有效金额');
  });
});

describe('商户自动分类与学习规则', () => {
  it('优先命中用户自定义 merchant_rules（覆盖内置规则）', () => {
    const customRules: MerchantRule[] = [
      { keyword: '瑞幸咖啡', category: '餐饮', is_impulsive: 0 },
    ];

    expect(classifyTransaction('瑞幸咖啡', customRules)).toEqual({
      category: '餐饮',
      is_impulsive: 0,
    });
  });

  it('内置规则正确区分冲动消费与必要消费', () => {
    expect(classifyTransaction('Steam Games')).toEqual({
      category: '娱乐',
      is_impulsive: 1,
    });
    expect(classifyTransaction('钱大妈生鲜')).toEqual({
      category: '餐饮',
      is_impulsive: 0,
    });
    expect(classifyTransaction('海王星辰大药房')).toEqual({
      category: '其他',
      is_impulsive: 0,
    });
    expect(classifyTransaction('南方电网电费')).toEqual({
      category: '固定',
      is_impulsive: 0,
    });
    expect(classifyTransaction('路边无名小店')).toEqual({
      category: '其他',
      is_impulsive: 0,
    });
  });
});

describe('预算与每日可花额度计算', () => {
  it('按剩余天数（含今天）精确计算整数分', () => {
    // 2026-12-17（12月共31天，含今天剩余 31 - 17 + 1 = 15 天）
    const now = new Date('2026-12-17T10:00:00+08:00');
    const { remainingDays, dailyRemainingCents } = calculateDailyRemainingCents(
      300000, // ¥3000.00
      150000, // 已花 ¥1500.00
      '2026-12',
      now,
    );

    expect(remainingDays).toBe(15);
    expect(dailyRemainingCents).toBe(10000); // ¥100.00/天
    expect(formatCentsToYuan(dailyRemainingCents)).toBe('100.00');
    expect(formatCentsToYuan(-1250)).toBe('-12.50');
  });
});

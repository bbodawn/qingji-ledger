import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import app from './index';
import type { Env, SummaryResponse } from './types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL = readFileSync(resolve(__dirname, '../schema.sql'), 'utf-8');

/**
 * 基于 Node 内置 node:sqlite 的轻量 D1 适配器，直接在真实 SQLite 中验证全部 SQL 与约束
 */
function createMockD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA_SQL);

  const makeStatement = (sql: string, params: unknown[] = []): D1PreparedStatement => {
    const stmt = {
      bind(...values: unknown[]) {
        return makeStatement(sql, values);
      },
      async first<T = Record<string, unknown>>() {
        const prepared = sqlite.prepare(sql);
        const row = prepared.get(...(params as never[])) as T | undefined;
        return row ?? null;
      },
      async all<T = Record<string, unknown>>() {
        const prepared = sqlite.prepare(sql);
        const results = prepared.all(...(params as never[])) as T[];
        return {
          results,
          success: true,
          meta: { changes: 0 },
        };
      },
      async run() {
        const prepared = sqlite.prepare(sql);
        const info = prepared.run(...(params as never[]));
        return {
          results: [],
          success: true,
          meta: { changes: Number(info.changes ?? 0) },
        };
      },
    };
    return stmt as unknown as D1PreparedStatement;
  };

  return {
    prepare(sql: string) {
      return makeStatement(sql);
    },
    async batch(statements: D1PreparedStatement[]) {
      const outputs = [];
      for (const s of statements) {
        outputs.push(await s.run());
      }
      return outputs;
    },
  } as unknown as D1Database;
}

describe('双视角鉴权、数据隔离与共同预算 API', () => {
  let env: Env;
  const KEY_ME = 'secret-me-123';
  const KEY_PARTNER = 'secret-partner-456';

  beforeEach(() => {
    env = {
      DB: createMockD1(),
      API_KEY_ME: KEY_ME,
      API_KEY_PARTNER: KEY_PARTNER,
    };
  });

  async function req(path: string, init: RequestInit = {}, apiKey?: string) {
    const headers = new Headers(init.headers);
    if (apiKey !== undefined) {
      headers.set('X-API-Key', apiKey);
    }
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return app.request(`http://localhost${path}`, { ...init, headers }, env);
  }

  it('双 API Key 正确识别身份，非法或缺失 Key 返回 401', async () => {
    const noKey = await req('/api/summary?month=2026-12');
    expect(noKey.status).toBe(401);

    const wrongKey = await req('/api/summary?month=2026-12', {}, 'wrong-key');
    expect(wrongKey.status).toBe(401);

    const meRes = await req('/api/summary?month=2026-12', {}, KEY_ME);
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as SummaryResponse;
    expect(meJson.current_user).toBe('me');

    const partnerRes = await req('/api/summary?month=2026-12', {}, KEY_PARTNER);
    expect(partnerRes.status).toBe(200);
    const partnerJson = (await partnerRes.json()) as SummaryResponse;
    expect(partnerJson.current_user).toBe('partner');
  });

  it('scope=mine 严格隔离各自账单，scope=all 合并账单并正确标注 is_mine', async () => {
    // me 记一笔 ¥19.00
    const r1 = await req(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          amount_cents: 1900,
          category: '餐饮',
          merchant: '瑞幸咖啡',
          is_impulsive: 1,
          occurred_at: '2026-12-17T10:00:00+08:00',
        }),
      },
      KEY_ME,
    );
    expect(r1.status).toBe(201);

    // partner 记一笔 ¥88.00
    const r2 = await req(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          amount_cents: 8800,
          category: '购物',
          merchant: '优衣库',
          is_impulsive: 1,
          occurred_at: '2026-12-17T11:00:00+08:00',
        }),
      },
      KEY_PARTNER,
    );
    expect(r2.status).toBe(201);

    // me 视角：scope=mine 只看到自己的 1 笔
    const meMine = (await (
      await req('/api/summary?month=2026-12&scope=mine', {}, KEY_ME)
    ).json()) as SummaryResponse;
    expect(meMine.transactions).toHaveLength(1);
    expect(meMine.total_spent_cents).toBe(1900);
    expect(meMine.transactions[0].user_id).toBe('me');
    expect(meMine.transactions[0].is_mine).toBe(true);

    // partner 视角：scope=mine 只看到自己的 1 笔
    const partnerMine = (await (
      await req('/api/summary?month=2026-12&scope=mine', {}, KEY_PARTNER)
    ).json()) as SummaryResponse;
    expect(partnerMine.transactions).toHaveLength(1);
    expect(partnerMine.total_spent_cents).toBe(8800);
    expect(partnerMine.transactions[0].user_id).toBe('partner');
    expect(partnerMine.transactions[0].is_mine).toBe(true);

    // me 视角：scope=all 看到 2 笔，总额 10700，is_mine 正确区分
    const meAll = (await (
      await req('/api/summary?month=2026-12&scope=all', {}, KEY_ME)
    ).json()) as SummaryResponse;
    expect(meAll.transactions).toHaveLength(2);
    expect(meAll.total_spent_cents).toBe(10700);
    const txByMerchant = new Map(meAll.transactions.map((t) => [t.merchant, t]));
    expect(txByMerchant.get('瑞幸咖啡')?.is_mine).toBe(true);
    expect(txByMerchant.get('优衣库')?.is_mine).toBe(false);
    expect(meAll.top_impulsive[0].merchant).toBe('优衣库');
    expect(meAll.top_impulsive[0].is_mine).toBe(false);
  });

  it('预算隔离：scope=all 默认取两人个人预算之和，单独设置后优先用共同预算', async () => {
    // 分别设置 me=2500 元，partner=3500 元
    await req(
      '/api/settings',
      { method: 'PUT', body: JSON.stringify({ scope: 'mine', monthly_budget_cents: 250000 }) },
      KEY_ME,
    );
    await req(
      '/api/settings',
      { method: 'PUT', body: JSON.stringify({ scope: 'mine', monthly_budget_cents: 350000 }) },
      KEY_PARTNER,
    );

    // 未设置共同预算时，scope=all 应自动取 250000 + 350000 = 600000
    const allDefault = (await (
      await req('/api/summary?month=2026-12&scope=all', {}, KEY_ME)
    ).json()) as SummaryResponse;
    expect(allDefault.monthly_budget_cents).toBe(600000);
    expect(allDefault.shared_budget_cents).toBeNull();

    // 单独设置共同预算为 5000 元
    const putAll = await req(
      '/api/settings',
      { method: 'PUT', body: JSON.stringify({ scope: 'all', monthly_budget_cents: 500000 }) },
      KEY_ME,
    );
    expect(putAll.status).toBe(200);

    const allCustom = (await (
      await req('/api/summary?month=2026-12&scope=all', {}, KEY_PARTNER)
    ).json()) as SummaryResponse;
    expect(allCustom.monthly_budget_cents).toBe(500000);
    expect(allCustom.shared_budget_cents).toBe(500000);
    expect(allCustom.personal_budget_cents).toBe(350000);
  });

  it('权限隔离：禁止修改或删除对方账单，且商户学习规则互不干扰', async () => {
    // me 通过 OCR 记一笔瑞幸咖啡（默认冲动）
    const ingestMe = await req(
      '/api/ingest/text',
      {
        method: 'POST',
        body: JSON.stringify({
          source: 'wechat_ocr',
          text: '支付成功\n瑞幸咖啡\n￥19.00\n完成',
        }),
      },
      KEY_ME,
    );
    expect(ingestMe.status).toBe(201);
    const ingestMeJson = (await ingestMe.json()) as {
      transaction: { id: string; is_impulsive: 0 | 1 };
    };
    const meTxId = ingestMeJson.transaction.id;
    expect(ingestMeJson.transaction.is_impulsive).toBe(1);

    // partner 尝试修改或删除 me 的账单 -> 必须 403
    const patchForbidden = await req(
      `/api/transactions/${meTxId}`,
      { method: 'PATCH', body: JSON.stringify({ is_impulsive: 0 }) },
      KEY_PARTNER,
    );
    expect(patchForbidden.status).toBe(403);

    const delForbidden = await req(`/api/transactions/${meTxId}`, { method: 'DELETE' }, KEY_PARTNER);
    expect(delForbidden.status).toBe(403);

    // me 把自己的瑞幸咖啡改为必要（触发 me 的规则学习）
    const patchMe = await req(
      `/api/transactions/${meTxId}`,
      { method: 'PATCH', body: JSON.stringify({ is_impulsive: 0 }) },
      KEY_ME,
    );
    expect(patchMe.status).toBe(200);

    // 再次 OCR 瑞幸咖啡：me 命中自己的学习规则（必要=0），partner 仍走默认规则（冲动=1）
    const meAgain = (await (
      await req(
        '/api/ingest/text',
        {
          method: 'POST',
          body: JSON.stringify({
            source: 'wechat_ocr',
            text: '支付成功\n瑞幸咖啡\n￥19.00\n完成',
          }),
        },
        KEY_ME,
      )
    ).json()) as { transaction: { is_impulsive: 0 | 1 } };
    expect(meAgain.transaction.is_impulsive).toBe(0);

    const partnerFirst = (await (
      await req(
        '/api/ingest/text',
        {
          method: 'POST',
          body: JSON.stringify({
            source: 'wechat_ocr',
            text: '支付成功\n瑞幸咖啡\n￥19.00\n完成',
          }),
        },
        KEY_PARTNER,
      )
    ).json()) as { transaction: { is_impulsive: 0 | 1 } };
    expect(partnerFirst.transaction.is_impulsive).toBe(1);
  });
});

# 轻记 · 消费刹车（iPhone 双人视角自动记账 PWA）

100% 免费部署在 Cloudflare 上的个人 / 伴侣双视角 iPhone 自动记账应用（React PWA + Cloudflare Workers + Hono + Cloudflare D1），主打**漫画手账质感**与**消费刹车**提醒，无需注册登录，基于双 `X-API-Key` 自动识别身份，支持一键切换 **「仅看我的 / 两人一起」** 双视角记账与复盘。

## 项目结构

```text
.
├── api/                     # Cloudflare Workers + Hono + D1 (SQLite)
│   ├── schema.sql           # D1 数据库表结构（支持 user_id 与 scope 双视角隔离）
│   ├── wrangler.toml        # Workers & D1 部署配置
│   └── src/
│       ├── index.ts         # 双 Key 鉴权、双视角 API 路由与独立规则学习
│       ├── parser.ts        # 微信/支付宝 OCR & Apple Pay 确定性解析 + 自动归类
│       ├── budget.ts        # 整数分预算与今日可花额度计算
│       ├── parser.test.ts   # OCR 解析与分类单元测试
│       └── api.test.ts      # 双视角鉴权、隔离与共同预算集成测试
└── web/                     # React 18 + Vite + Tailwind + vite-plugin-pwa
    ├── index.html           # Google Fonts + iPhone PWA 全屏适配
    ├── public/              # 手绘风图标 (SVG + PNG)
    └── src/                 # 三套漫画手账主题、双视角切换、我/TA 标识、交互式 SVG 饼图
```

---

## 一、本地开发与测试

```bash
# 1. 安装所有依赖
npm install

# 2. 运行后端单元测试（含 OCR 解析与双视角权限隔离测试）
npm run test:api

# 3. 本地初始化 D1 数据库并启动后端
cd api
copy .dev.vars.example .dev.vars   # 填写 API_KEY_ME 和 API_KEY_PARTNER
npm run db:migrate:local
npm run dev                        # 默认监听 http://127.0.0.1:8787

# 4. 新开终端启动前端 PWA（未配置 API 前自带双人本地演示数据，可直接体验切换）
cd web
npm run dev                        # 默认监听 http://localhost:5173
```

---

## 二、Cloudflare 100% 免费部署步骤

### 1. 登录 Cloudflare CLI

```bash
npx wrangler login
```

### 2. 创建 D1 数据库并初始化表结构

```bash
cd api
npx wrangler d1 create qingji-db
```

执行后终端会输出 `database_id`，请将其填入 `api/wrangler.toml` 中的 `database_id = "..."`，然后初始化远程表结构：

```bash
npx wrangler d1 execute qingji-db --remote --file=./schema.sql
```

### 3. 设置双人鉴权密钥并部署 Workers 后端

系统通过两个环境变量区分身份，无需登录注册：
- `API_KEY_ME` → 对应 `user_id = "me"`
- `API_KEY_PARTNER` → 对应 `user_id = "partner"`

```bash
# 设置“我”的密钥（建议 32 位以上随机字符串）
npx wrangler secret put API_KEY_ME

# 设置“TA”的密钥（另一串不同的随机字符串）
npx wrangler secret put API_KEY_PARTNER

# 部署后端 API
npx wrangler deploy
```

部署成功后，记下你的 Workers 地址，例如：`https://qingji-api.<你的子域>.workers.dev`。

可用以下命令快速验证健康检查：

```bash
curl https://qingji-api.<你的子域>.workers.dev/api/health
```

### 4. 部署前端到 Cloudflare Pages

方式 A（命令行一键部署）：

```bash
cd ../web
npm run build
npx wrangler pages deploy dist --project-name=qingji-web
```

方式 B（Git 自动部署）：
1. 将仓库推送到 GitHub。
2. 在 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
3. 构建配置：
   - **Root directory**：`web`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
   - （可选）环境变量：`VITE_API_BASE_URL` = `https://qingji-api.<你的子域>.workers.dev`

### 5. 在两台 iPhone 上添加到主屏幕

1. 用 iPhone **Safari** 打开你的 Pages 网址 → 底部「分享」→ **添加到主屏幕** → 命名「轻记」。
2. 从桌面全屏打开「轻记」，点击右上角 **⚙️ 设置**：
   - 填入相同的 Workers API 地址。
   - 你的手机填入 `API_KEY_ME`，伴侣的手机填入 `API_KEY_PARTNER`（仅存本机 `localStorage`）。
   - 在设置中可分别设定「个人月预算」与「两人共同月预算」（共同预算留空则默认取两人个人预算之和）。
3. 顶部胶囊随时切换 **「仅看我的」** / **「两人一起」**：在「两人一起」视角下，账单流与冲动 Top 3 会自动显示 `我` / `TA` 手写体标识，且仅本人可修改或删除自己的账单。

---

## 三、iPhone 快捷指令（Shortcuts）配置指南

> 两位用户各自在自己手机的快捷指令 Header 中填入各自的 Key（`API_KEY_ME` 或 `API_KEY_PARTNER`），后端会自动归属到对应人名下，并按各自个人预算计算通知中的“今日还可花”。

### 场景 ①：iPhone 15 Pro Max 操作按钮一键 OCR 自动记账（微信 / 支付宝）

1. 打开 iPhone **「快捷指令」** App，点击右上角 **+** 新建快捷指令，命名为 **`轻记截屏记账`**。
2. 依次添加以下 5 个动作：
   1. **截屏**（`Take Screenshot`）
   2. **从图像中提取文本**（`Extract Text from Image`），输入选择上一步的「截屏」。
   3. **获取 URL 内容**（`Get Contents of URL`）：
      - **URL**：`https://qingji-api.<你的子域>.workers.dev/api/ingest/text`
      - **方法**：`POST`
      - **请求头（Headers）**：
        - `X-API-Key`：`你的 API_KEY_ME 或 API_KEY_PARTNER`
        - `Content-Type`：`application/json`
      - **请求体（Request Body）**：选择 `JSON`，添加以下字段：
        - `text`（文本）：选择第 2 步的「来自图像的文本」
        - `source`（文本）：填 `wechat_ocr`（若专用于支付宝可填 `alipay_ocr`，两端正则通用）
   4. **获取词典值**（`Get Dictionary Value`）：
      - 键：`notify_text`
      - 词典：选择第 3 步的「URL 的内容」
   5. **显示通知**（`Show Notification`）：
      - 标题：`轻记 · 消费刹车`
      - 正文：选择第 4 步的「词典值」（例如：`已记账：瑞幸咖啡 ¥19.00 [冲动]，今日还可花 ¥61.00`）
3. **绑定到 iPhone 15 Pro Max 操作按钮**：
   - 打开 **设置 → 操作按钮（Action Button）** → 滑动到 **快捷指令** → 选择 **`轻记截屏记账`**。

### 场景 ②：Apple Pay 交易自动化（金额 > 0 自动记账，自动过滤 0 元地铁进站）

1. 打开 **「快捷指令」** App → 底部切到 **「自动化」** → 点击 **+** 创建个人自动化。
2. 选择触发条件：**「交易（Transaction）」** → 勾选常用银行卡 / 交通卡 → 选择 **「立即运行」**。
3. 新建空白自动化，依次添加以下动作：
   1. **如果（If）**：输入选择「快捷指令输入 → 交易 → 金额」，条件选 **「大于」** `0`（后端也会兜底过滤 `<= 0` 的 0 元进站记录）。
   2. 在 **如果** 分支内添加 **获取 URL 内容**：
      - **URL**：`https://qingji-api.<你的子域>.workers.dev/api/ingest/text`
      - **方法**：`POST`
      - **请求头**：`X-API-Key` = `你的 API_KEY_ME 或 API_KEY_PARTNER`，`Content-Type` = `application/json`
      - **请求体（JSON）**：
        - `source`（文本）：`apple_pay`
        - `amount`（数字）：选择「快捷指令输入 → 金额」
        - `merchant`（文本）：选择「快捷指令输入 → 商户」
   3. 添加 **获取词典值**：键填 `notify_text`，词典选上一步的「URL 的内容」。
   4. 添加 **显示通知**：标题 `轻记 · Apple Pay`，正文选上一步的 `notify_text`。
   5. 结束如果（End If）→ 点击 **完成**。

---

## 四、API 接口速查

| 方法与路径 | 说明 |
| --- | --- |
| `POST /api/ingest/text` | 供快捷指令调用：自动写入当前 Key 对应的 `user_id`，按本人个人预算计算 `notify_text` |
| `GET /api/summary?month=YYYY-MM&scope=mine\|all` | 获取本人或两人共同的月度预算、已花、今日可花、分类占比、冲动 Top 3 与带 `user_id` / `is_mine` 的账单列表 |
| `POST /api/transactions` | 前端手动补录账单（自动关联当前 `user_id`） |
| `PATCH /api/transactions/:id` | 修改本人账单的 `is_impulsive` / `category` / `merchant`，并按 `(user_id, keyword)` 独立学习 |
| `DELETE /api/transactions/:id` | 删除本人指定账单（跨用户操作返回 403） |
| `PUT /api/settings` | 支持 `scope: "mine" \| "all"`，分别保存个人月预算、两人共同月预算或个人默认主题 |

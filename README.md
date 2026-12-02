# 神秘礼物交易所 · 九宫格盲盒博弈

一个像素画风格(星露谷灵感)的双人在线礼物博弈游戏。A 准备 9 份礼物打乱进九宫格,B 通过逐轮翻牌与出价博弈,最后决定是否交换手牌。

网站带**访问码门禁** —— 每个访客必须输入有效访问码才能进入,适合售卖访问码盈利。每个访问码可使用 **2 次**,供 A、B 各用一次(一局游戏的双方)。

---

## 一、游戏玩法

1. **A(庄家)** 准备 9 份礼物(图标 + 名称 + 可选数值),提交后服务端随机打乱。
2. 礼物清单**公开**,但**礼物与格子的对应关系对双方保密**(包括 A 自己)。
3. **B(挑战者)** 先暗选一格作为自己的手牌,选定不可更改。
4. 每轮循环:
   - B 选一个未翻开的格子;
   - A 出价(任意金额或物品);
   - B **接受** → 游戏立即结束,以 A 的出价作为最终结果;
   - B **拒绝** → 该格翻开并丢弃,对应礼物从清单永久划掉。
5. 当只剩最后一张暗牌时,A 可询问 B 是否交换手牌。B 决定后两张牌同时揭开,B 获得手牌对应的礼物。

> 核心趣味:双方都不知道格子对应什么礼物,出价与拒绝都是心理博弈。

---

## 二、技术栈

| 层 | 技术 |
|---|---|
| 前端 | 原生 HTML / CSS / JavaScript,像素 SVG 图标,无构建步骤 |
| 实时通信 | Socket.IO(服务端持有真实映射,客户端拿不到) |
| 后端 | Node.js 18+ / Express |
| 访问码存储 | `data/codes.json`(JSON 文件) |

---

## 三、本地运行

```bash
# 1. 进入项目目录
cd ChooseOneGiftOrAuction

# 2. 安装依赖
npm install

# 3. 设置管理员密码(可选,默认 admin123)
export ADMIN_PASSWORD=your-strong-password      # macOS / Linux
# Windows PowerShell: $env:ADMIN_PASSWORD="your-strong-password"

# 4. 启动
npm start
```

打开:

- 游戏主页: <http://localhost:3000>
- 管理后台: <http://localhost:3000/admin.html>

**首次使用流程:**

1. 进入 `/admin.html`,输入管理员密码登录;
2. 生成若干个访问码,复制出售给玩家;
3. 玩家在首页输入访问码进入游戏。

---

## 四、部署到 Render(推荐)

### 1. 推送到 GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

> 建议在项目根目录放一个 `.gitignore`:
> ```
> node_modules/
> data/codes.json
> .env
> ```

### 2. 在 Render 创建 Web Service

1. 登录 [Render Dashboard](https://dashboard.render.com) → **New +** → **Web Service**;
2. 连接你的 GitHub 仓库;
3. 配置:
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: 免费层可跑通,但见下方「重要提醒」
4. 在 **Environment** 中添加环境变量:
   - `ADMIN_PASSWORD` = 你的强密码(**务必修改**,默认密码很危险)
5. 点击 **Create Web Service**,等待部署完成。

Render 会自动分配一个 `https://xxx.onrender.com` 域名并配置好 HTTPS —— 访问码输入、验证码校验、游戏通信全程走加密连接。

### 3. 绑定自定义域名(可选)

Service 设置 → **Custom Domains** → 添加你的域名并按提示配置 DNS 即可。

---

## 五、⚠️ 重要提醒:访问码持久化

**Render 免费层的文件系统是临时的(ephemeral)**。每次服务重启或冷启动后,`data/codes.json` 会被重置为初始状态 —— 你生成的访问码会全部丢失。

由于你要靠访问码盈利,这一点必须处理。三个方案:

| 方案 | 成本 | 说明 |
|---|---|---|
| **A. 升级到付费实例 + 挂载持久磁盘** | 约 $7+/月 | 最简单。在 Render 购买 Persistent Disk 并挂载到 `/data`(需同步改 `server.js` 里的 `DATA_DIR` 路径) |
| **B. 改用外部数据库** | 免费起 | 用 MongoDB Atlas / Supabase 免费层存访问码。改动 `server.js` 的读写层即可 |
| **C. 定期备份到 GitHub** | 免费 | 写个 cron 把 `codes.json` 推回仓库,重启时拉取恢复。可靠性一般,不推荐用于收费场景 |

**强烈建议至少采用 A 或 B**,否则玩家买到码后可能遇到重启失效。

此外,免费层服务闲置约 15 分钟会休眠,首次访问有 30~60 秒冷启动延迟。付费实例无此问题。

---

## 六、安全建议

1. **务必通过环境变量设置 `ADMIN_PASSWORD`**,不要使用默认值。
2. 每个访问码可验证 **2 次**(A、B 各一次),第 3 次会被拒绝;验证成功后刷新页面凭会话 token 继续访问,不重复消耗次数。管理后台会显示每个码的 `0/2`、`1/2`、`2/2` 状态。
3. 若需要限制同时在线人数或增加码的有效期,可在 `server.js` 的 `/api/verify` 中扩展字段。
4. 管理员入口是公开的 `/admin.html`,靠密码保护。如果部署在公网,建议再加一层 IP 白名单或反向代理鉴权。
5. **内置永久测试码**:默认 `GIFT-TEST2026`,不限次数、永不过期,仅用于本地调试;它写在代码里,公开仓库任何人都能用,**正式上线前务必通过环境变量 `TEST_CODE` 改成私有值,或设为 `TEST_CODE=""` 彻底禁用**。管理后台会把它置顶显示为"永久有效"。

---

## 七、目录结构

```
ChooseOneGiftOrAuction/
├── server.js                  # 后端:验证码 / 房间 / 游戏状态机
├── package.json
├── data/
│   └── codes.json             # 访问码持久化(首次运行自动生成)
├── public/
│   ├── index.html             # 游戏主页
│   ├── admin.html             # 管理后台
│   ├── css/style.css          # 像素风样式与动效
│   └── js/
│       ├── icons.js           # 12x12 像素图标生成器
│       ├── app.js             # 游戏前端逻辑
│       └── admin.js           # 后台逻辑
└── README.md
```

---

## 八、API 速查

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| POST | `/api/verify` | 校验访问码,返回会话 token 与剩余次数(每码最多 2 次) |
| POST | `/api/session` | 检查 token 有效性 |
| POST | `/api/admin/generate` | 生成访问码(需密码) |
| POST | `/api/admin/list` | 列出访问码及使用次数(需密码) |
| POST | `/api/admin/stats` | 统计信息(需密码) |

Socket.IO 事件:`auth`、`create-room`、`join-room`、`select-hand`、`pick-card`、`make-offer`、`offer-response`、`request-swap`、`swap-response`、`leave-room`。

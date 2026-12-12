# 小游戏榜单

网页收录 TapTap、Fortnite、Roblox 和 Steam，共 8 张榜单。交付数据覆盖 2026 年 12 月 5 日至 11 日，每天都有第 1 至第 10 名。双击 `index.html` 可离线浏览。部署后，网页每次加载时读取站点同目录下的 `data.json`。

## 部署到 GitHub Pages

1. 在 GitHub 创建一个空的公开仓库。在 PowerShell 中运行以下命令，将 URL 中的 `YOUR_ACCOUNT` 和 `YOUR_REPO` 替换为实际值。上传后，仓库根目录应直接包含 `index.html`、`data.json` 和 `.github/workflows/update-ranks.yml`。

   ```powershell
   Set-Location -LiteralPath 'D:\MyPages\RefleshCode'
   git init -b main
   git add .
   git commit -m "初始化游戏榜单与自动更新"
   git remote add origin https://github.com/YOUR_ACCOUNT/YOUR_REPO.git
   git push -u origin main
   ```

2. 进入仓库 **Settings → Pages → Build and deployment**，将 **Source** 设为 **GitHub Actions**。
3. 进入 **Actions → 更新游戏榜单与发布 Pages → Run workflow**，选择默认分支，勾选 `deploy_only` 并运行。它会校验仓库目前的 8 张榜单并发布静态站点。
4. 从成功运行的 `deploy` 作业或 **Settings → Pages** 打开站点。普通项目站的网址形如 `https://YOUR_ACCOUNT.github.io/YOUR_REPO/`。可在站点 URL 末尾加上 `data.json`，核对 `meta.lastRankDate` 和 TapTap 的 `dateRange`。
5. 手动测试采集时，再运行一次工作流，清除 `deploy_only` 选项。自然日默认自动确定。要回补某天，在 `rank_date` 填写已结束的 UTC 日期，格式为 `YYYY-MM-DD`。可填写当前七天窗口中的日期或更新的日期。

工作流使用仓库自带的 `GITHUB_TOKEN`。如果提交步骤报权限错误，检查 **Settings → Actions → General** 中的 Actions 策略，以及默认分支的规则是否允许工作流提交。若 Pages 的 `github-pages` 环境启用了部署审批，需按该环境的规则批准首次运行或后续发布。[GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 自动更新

- 每天预计在 **北京时间 13:37**（UTC 05:37）触发。国外榜单取上一个已结束的 UTC 自然日，TapTap 取上一个已结束的北京时间自然日。GitHub 可能因队列推迟实际执行。定时工作流运行于默认分支。[GitHub 定时触发说明](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
- 脚本复用窗口内完整快照，并用来源补齐缺失的日期。国外 7 张榜单同步滚动，必须覆盖同一段连续七天，且每天都有第 1 至第 10 名。来源暂时缺数据时，页面继续显示最近一次通过校验的国外窗口，工作流日志列出具体榜单和日期。此时通过校验的 TapTap 数据仍可单独更新。
- 校验通过且有变更时，工作流将新 `data.json` 和离线副本提交到默认分支。同一次运行会发布 GitHub Pages，页面重新加载后可读取最新数据。代码推送至默认分支时，也会从仓库已有数据部署。采集脚本异常、校验失败或推送失败会终止本次发布。
- Fortnite 使用官方类型榜名次，并从已核实的历史记录复用已知岛屿名称。附列游玩次数独立采集，接口仍受限时留空。Steam 和 Roblox 从公开第三方数据源计算榜单，沿用归档中的 23 款 Steam 游戏和 14 款 Roblox 游戏。

### TapTap 与日期补录

TapTap 社区讨论日榜来自本地提供的真实采集归档。目前已接入的公开来源中缺少与该日榜口径一致的持续接口。初始页面展示 2026 年 12 月 5 日至 11 日的归档。后续提供同口径数据后，TapTap 可按北京时间独立滚动，要求连续七天且每天都有第 1 至第 10 名。

- **提交单日快照**。将文件保存为 `data/manual/<boardId>/<YYYY-MM-DD>.json`。TapTap 的榜单 ID 为 `taptap-forum-daily`。其他榜单 ID 可在根目录 `data.json` 的 `boards[].id` 中查看。文件提交后，在 Actions 手动采集对应日期，或等待下一次定时采集补齐窗口。
- **配置公开 JSON 接口**。在 **Settings → Secrets and variables → Actions → Variables** 添加仓库变量 `RANK_API_URLS`，值为以榜单 ID 为键的 JSON 对象。URL 中可用 `{date}` 代表请求日期。以下仅演示配置格式，请用真实接口替换示例域名。

  ```json
  {
    "taptap-forum-daily": "https://example.com/taptap/community/{date}.json"
  }
  ```

文件和接口使用 `data.json` 中 `boards[].days[]` 的单日快照结构。每份快照需提供请求对应的 `rankDate`、可追溯的 `sourceUrl`、描述计算口径的 `sourceMethod` 和 `ranks` 数组。每行提供 `rank`、`name`，有稳定游戏 ID 时填入字符串 `gameId`。TapTap 的 `metricValue` 填写真正的入选帖数，须为正整数。补录或接口的排名须采用下方列出的原榜单口径。

## 初始归档与来源

| 地区 | 平台 | 榜单 | 数据日期 | 排名计算 |
| --- | --- | --- | --- | --- |
| 国内平台 | TapTap | 社区讨论日榜 | 2026-12-05 至 2026-12-11（北京时间） | 将每日浏览量前 300 条入选帖子按所属游戏汇总，共 830 条游戏排名 |
| 国外平台 | Fortnite | 派对与小游戏、模拟经营、恐怖 | 2026-12-05 至 2026-12-11（UTC） | 转录 Epic 对应类型榜 23:00 UTC 的官方快照，每榜每日 20 名 |
| 国外平台 | Roblox | 新增访问榜、在线峰值榜 | 2026-12-05 至 2026-12-11（UTC） | 由 Rolimon’s 公开历史计算 UTC 日新增访问或 24 个整点的在线人数最大值，每榜每日 14 名 |
| 国外平台 | Steam | 日峰值榜、日均榜 | 2026-12-05 至 2026-12-11（UTC） | 由 SteamCharts 小时观测计算 UTC 日峰值或日均在线人数，每榜每日 23 名 |

- TapTap 的 25 张官网榜单只提供 12 月 12 日快照，社区七日综合榜只提供一份区间汇总，因此本版保留满足七天完整前十要求的社区讨论日榜。日榜来自社区发现流样本，帖子按发布时间归入北京时间自然日，每日取浏览量前 300 条，再按入选帖数、累计浏览量、累计加权热度依次降序排列。[TapTap 社区](https://www.taptap.cn/forum)
- Fortnite 归档了 21 份官方榜单快照，共 420 条官方名次。附列的日游玩次数统计 UTC 自然日内开始游玩的会话，同一玩家可多次开始。[Epic 接口文档](https://api.fortnite.com/ecosystem/v1/docs) · [派对与小游戏排名示例](https://api.fortnite.com/ecosystem/v1/genres/party-mini-games/rankings?at=2026-12-11T23:00:00.000Z&size=20)
- Roblox 沿用从 Rolimon’s 公开游戏列表选出的固定游戏范围。日新增访问为相邻 UTC 00:00 的累计访问量差，包含重复访问。在线峰值为当天 24 个整点观测的最大值。同值按 Roblox 游戏 ID 升序排列。[Rolimon’s 游戏目录](https://www.rolimons.com/games) · [游戏历史示例](https://www.rolimons.com/game/107778070777162)
- Steam 在 2026 年 12 月 11 日 23:32（北京时间）从 SteamCharts 实时榜取前 23 个游戏条目，跳过软件 Wallpaper Engine 后固定样本。归档记录 3,864 条小时观测。日均排名使用未舍入数值，同值按 Steam 应用 ID 升序排列。[SteamCharts 样本页](https://steamcharts.com/top) · [单游戏图表 JSON](https://steamcharts.com/app/730/chart-data.json)

## 网页与 Excel

页面支持按地区、平台、榜单类型和日期筛选，也可显示前 10、前 25 或全部已归档名次。切换榜单时，日期控件使用该榜单的归档范围。第 1 名位于折线图顶部，点按游戏可查看历史名次、前日变化与对应指标。近 3 天或近 5 天以选中日期为结束日，自定义区间与日期联动。名次变化基于同榜前一个自然日和游戏标识，首日显示「首日无对比」。未进入已归档名次的日期在趋势图中留空。

条形图可对比各榜单的指标，包括游玩次数、访问次数、在线人数和入选帖数。

Excel 支持导出当前榜单或该日全部榜单的完整归档名次，包含平台地区、日期时区、指标与来源链接。同一日期按各榜单标注的时区统计。支持系统保存对话框的浏览器可选择路径，其余浏览器由下载管理保存。文件名包含数据日期、榜单和北京时间更新时间。

## 文件与复算

| 路径 | 职责 |
| --- | --- |
| `index.html`、`css/style.css` | 页面与响应式布局 |
| `js/data.js`、`js/app.js` | 数据读取、名次变化、筛选联动 |
| `js/charts.js`、`js/excel.js` | 折线图、条形图与 Excel 保存 |
| `data.json`、`data/ranks-data.js` | 网页读取的在线数据与对应的离线副本 |
| `data/raw/steam-hourly.json`、`data/raw/roblox-rolimons.json` | 固定样本及历史小时观测 |
| `data/raw/fortnite-islands.json` | 官方榜单快照及岛屿指标 |
| `data/raw/taptap-community.json` | TapTap 社区七天帖子计数归档 |
| `scripts/source-*.mjs` | 来源采集、解析和统计 |
| `scripts/archive-taptap.mjs` | 从提供的 TapTap 目录导入社区计数，校对逐日排名并生成复算归档 |
| `scripts/build-archived-ranks.mjs`、`scripts/validate-ranks.mjs` | 从归档复算排名、校验榜单及来源完整性 |
| `scripts/collect-ranks.mjs` | 按日期采集并更新七天榜单窗口 |
| `.github/workflows/update-ranks.yml` | 定时采集、提交数据和发布 GitHub Pages |

国外榜单按 UTC 划分自然日，TapTap 按北京时间划分。网页把带时区的 `meta.updatedAt` 转换成北京时间。`boards[]` 保存所属地区 `region`、平台、分类与指标定义。固定归档通过 `archived`、`dateRange` 与 `rankTimeZone` 声明适用日期和时区。`days[].ranks[]` 保存每日排名、游戏标识和指标，快照与条目保留来源链接。

脚本需 Node.js 22 或更高版本。以下命令可本地采集、校验和生成离线副本。采集日期留空时采用与定时任务相同的日期规则。

```powershell
node scripts/collect-ranks.mjs
node scripts/validate-ranks.mjs
node scripts/write-browser-data.mjs
```

可运行 `python -m http.server 8000`，打开 `http://localhost:8000/` 验证 HTTP 读取。双击 `index.html` 时，页面读取 `data/ranks-data.js`。站点产物包含网页、静态资源和这两份展示数据。

如需复核初始的 2026 年 12 月 5 日至 11 日榜单，在交付版副本运行 `node scripts/build-archived-ranks.mjs`。它会从原始归档复算各榜单并与交付数据比较。

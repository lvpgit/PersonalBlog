# PersonalBlog

一个面向开发者的个人技术博客，可以在同一站点发布技术文章、展示项目和维护在线简历。访客可以从项目详情查看相关开发记录，作者可以在浏览器里用 Markdown 写作和发布。

## 功能

- **全站搜索**　按 `Ctrl + K` 或 `⌘ + K` 搜索文章、专栏和项目。文章按相关性排序，结果高亮关键词并显示上下文。点开正文匹配项可跳到对应段落或代码行。
- **文章筛选**　可以组合使用分类、标签和关键词。标签旁显示当前分类和关键词下的公开文章数。从正文返回列表时，保留筛选条件、页码和滚动位置。
- **文章阅读**　支持按年份浏览归档，提供章节导航、代码高亮和阅读进度恢复。
- **阅读配色**　默认冷白，也可选暖白、护眼和深色。读者可在顶栏或文章阅读工具中切换配色，当前浏览器会记住选择。
- **搜索收录与分享**　公开页面在服务端生成摘要、规范链接和 Open Graph 分享卡片。文章和项目详情支持复制链接，在兼容设备上可直接调用系统分享。
- **RSS 订阅**　读者可在页脚复制订阅地址。`/rss.xml` 提供最新 20 篇公开文章的标题、摘要和原文链接。
- **技术专栏**　按阅读顺序编排文章，支持跨篇续读。目录只展示公开文章，会自动跳过草稿、已撤回和随项目隐藏的文章。
- **项目展示**　记录个人职责、技术栈、系统架构与成果指标，可关联代表文章。隐藏项目时，关联文章同步停止公开。
- **首页与关于我**　首页展示近期文章和代表项目。「关于我」集中展示个人介绍、教育、实习与工作经历，支持打印网页简历或下载作者提供的 PDF。
- **写作台**　支持 Markdown 单栏写作、分屏预览、自动保存、定时发布、图片管理和版本对比。文章可组合筛选、排序、批量导出为 Markdown，回收站支持批量恢复。
- **草稿保护**　无标题或离线时在本机暂存。联网后自动同步有标题的草稿。多端编辑冲突时，可对比差异、选择保留的版本或另存为新文章。
- **技术文章排版**　可插入 Mermaid 图表、行内或独立公式和五种提示块。读者可放大图表、查看和复制源码。
- **发布前预览与检查**　按电脑或手机布局预览未发布的文章，试用四种阅读配色。发布前检查摘要、图片、Mermaid 图表、数学公式和公开范围。点击问题可定位到 Markdown 原文。
- **数据概览**　作者可查看近 7 天或 30 天的浏览量、每日独立访客、日均访客、文章和项目排行、关于页浏览量与简历下载次数。文章管理列表另有单篇累计浏览量。

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 前端 | Nuxt 4、Vue 3、TypeScript |
| 正文排版 | markdown-it、highlight.js、Mermaid、KaTeX |
| 后端 | Java 21、Spring Boot 4、Spring Security、Spring Session、MyBatis-Plus、Actuator、Micrometer |
| 数据存储 | MySQL 8、Flyway、Redis 8、本地文件系统 |
| 测试 | Node.js Test Runner、JUnit、ArchUnit、H2、Playwright |

公开页面由 Nuxt 服务端渲染。浏览器通过同源的 `/api` 访问 Spring Boot，管理端使用会话认证。

## 快速开始

准备 Node.js 24、npm、JDK 21、Maven 3.9 和带 Compose 的 Docker。请先启动 Docker，并确保本机的 `3000`、`18086`、`18088`、`13316` 和 `16379` 端口可用。

### 1. 克隆并安装依赖

```bash
git clone https://github.com/lvpgit/PersonalBlog.git
cd PersonalBlog
npm ci
```

### 2. 启动数据库和后端

默认导入示例文章和项目。若想从空站开始，请在首次启动前运行 `node scripts/init-env.mjs`，将生成的 `.env` 中的 `BLOG_SEED_SAMPLES` 改为 `false`。已有数据不会被这个开关清除。

```bash
npm run backend
```

启动脚本会在缺少 `.env` 时自动创建该文件并生成随机密码，随后启动 MySQL 和 Redis 容器，使用 Maven 测试并打包后端，最后启动 Spring Boot。Flyway 会在启动时初始化新库或升级已有表结构。

### 3. 启动前端

保持后端运行，在项目根目录打开第二个终端。

```bash
npm run dev
```

- 博客首页位于 [http://127.0.0.1:3000](http://127.0.0.1:3000/)。
- 访问 [写作台](http://127.0.0.1:3000/admin)，使用 `.env` 中的 `BLOG_ADMIN_USERNAME` 和 `BLOG_ADMIN_PASSWORD` 首次登录。登录后可在「设置」中管理登录设备、查看近期活动和修改密码。
- 初始化完成后，[启动检查](http://127.0.0.1:18086/api/ready)返回 HTTP 204。运行 `npm run monitor` 可查看依赖状态与本次启动后的请求指标。

## 配置

配置模板见 [`.env.example`](.env.example)。从旧版本升级时，`npm run backend` 会向已有 `.env` 补充缺少的 Redis 配置，保留其他设置。请勿提交本机密码或上传文件。

| 配置项 | 说明 |
| --- | --- |
| `MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD` | 博客数据库名称和连接凭据 |
| `MYSQL_ROOT_PASSWORD`、`MYSQL_PORT` | MySQL 的 root 密码和本机映射端口，默认端口为 `13316` |
| `REDIS_PORT`、`REDIS_PASSWORD` | 会话、登录限流与当日访客去重共用的 Redis 端口和密码，默认端口为 `16379`，密码由初始化脚本随机生成 |
| `BLOG_ADMIN_USERNAME`、`BLOG_ADMIN_PASSWORD` | 仅在首次创建管理员账号时使用，之后以数据库中的账号为准 |
| `BLOG_SEED_SAMPLES` | 控制初始示例内容，默认模板设为 `true` |
| `BLOG_UPLOADS` | 图片和简历存储目录，默认为 `.data/uploads` |
| `BLOG_STATS_ENABLED` | 是否记录匿名访问和简历下载，默认 `false`。在正式环境设为 `true` 并重启后端后生效 |
| `BLOG_MANAGEMENT_PORT` | 本机监测端口，默认 `18088`。同机多实例需各用独立端口 |
| `BLOG_SLOW_REQUEST` | 慢请求日志阈值，默认 `1s`，也可写 `500ms` |
| `NUXT_API_BASE` | Nuxt 访问后端的地址，默认为 `http://127.0.0.1:18086` |
| `NUXT_PUBLIC_SITE_URL` | 正式站点地址，例如 `https://blog.example`。留空时链接使用当前访问地址 |
| `NUXT_PUBLIC_INDEXABLE` | 是否开放搜索引擎收录，默认为 `false` |

正式上线时，将 `NUXT_PUBLIC_SITE_URL` 设为自己的站点地址（含协议，不含路径），确认公开内容后再设置 `NUXT_PUBLIC_INDEXABLE=true` 并重启 Nuxt。开发模式或站点地址留空时，全站禁止收录。开放收录后，`/robots.txt` 会指向自动生成的 `/sitemap.xml`。写作台、404 页面和文章筛选结果仍保留禁止收录的标记。

### 访问统计

统计默认关闭。设置 `BLOG_STATS_ENABLED=true` 并重启后端，用 `npm run build` 和 `npm run preview` 启动前端后，可在[数据概览](http://127.0.0.1:3000/admin/stats)查看。Nuxt 开发模式、写作台和文章预览页均不上报浏览量。登录作者的浏览也不计入。

- **浏览量（PV）** 打开或刷新一个可见的公开页面记一次，切换筛选和跳转章节不重复计数。简历下载单列。
- **独立访客（UV）** 同一浏览器按北京时间每天记一次。日均值包含今天和已采集的零访客日，跳过没有采集的日期。换设备或清除存储可能重复计数，禁用本地存储时只记 PV。

浏览器首次上报使用随机编号，收到确认后只保留当天日期。Redis 去重标记在北京时间次日零点过期，MySQL 直接累加汇总值。统计不保存 IP、设备指纹、搜索词或访问来源。

### 管理文章与写作

在[文章管理](http://127.0.0.1:3000/admin)按 `/` 搜索，结合状态、项目、专栏和标签筛选。列表每页 20 篇，可按修改时间、发布日期或累计浏览量排序。「已定时」按预约时间从早到晚排列。

勾选本页文章后点「批量导出」，下载的 ZIP 每篇包含一个 Markdown 文件，保留图片链接。「已发布」和「已撤回」导出对应发布稿，其他列表优先导出草稿。要下载尚未保存的修改，可在编辑器右上角点「⋯ → 导出 Markdown」。

[编辑器](http://127.0.0.1:3000/admin/write/new)默认单栏。点击标题下方的信息行可填写项目、专栏、标签和摘要。宽屏可切到「分屏」对照实时预览，手机上可切换「编辑」和「预览」。进入专注写作后，按 `Esc` 退出。

### 保存与恢复草稿

填写标题并停笔 3 秒后，编辑器会自动保存草稿。未同步的修改暂存在当前浏览器，可从「文章管理 → 本机暂存」找回。同步成功后移除对应副本，退出登录时清空，超过 7 天的副本会在下次读取时清除。

从文章的「历史版本」可恢复最近 10 份旧稿。发布或放弃草稿后会清除该草稿的历史，发布记录单独保留。恢复旧稿和处理冲突都不会自动发布。

### 定时发布

在编辑器中选择「定时发布」，按北京时间设置发布时间并确认。新文章到期前仅作者可见，更新已发布文章时读者仍能阅读旧版。在「文章管理 → 已定时」查看预约，进入编辑器可以改期、取消或立即发布。

**手动或自动保存新的改动会取消预约。** 内容不变时保留预约。隐藏或删除草稿所属项目、撤回发布、移入回收站也会取消预约。重新公开项目或恢复文章后需重新设置时间。

后端启动时及之后约每 10 秒检查到期草稿。关闭浏览器不影响发布。本机预览时若电脑关机或后端停止，服务恢复后会补发。

### 文章回收站

在「文章管理」选择「⋯ → 移入回收站」，文章立即停止公开。草稿、发布稿和历史版本一起保留 30 天。进入「回收站」可查看清理时间、批量恢复文章或逐篇彻底删除。

恢复后草稿仍是草稿，原发布稿处于已撤回状态，需要在编辑器中重新发布。后端启动时及之后每小时清理到期文章。彻底删除或到期清理都会移除文章及其版本和图片引用，图片库中的文件仍会保留。

### 写作台会话与登录保护

Spring Session 将会话保存在 Redis。连接同一套 MySQL 和 Redis 的后端实例可以识别同一个登录 Cookie。会话空闲 8 小时后失效。

在[设置](http://127.0.0.1:3000/admin/settings)的「登录账号 → 登录设备」中可查看浏览器、系统、登录时间和最近活动时间。可以退出指定会话，或一次退出其他所有会话。当前浏览器会保持登录。修改密码会让所有会话失效。

切换到「近期活动」可查看近 30 天的登录成功、登录失败、触发限流、主动退出、改密和远程退出记录。设备信息指发起操作的浏览器和系统。记录从升级后开始写入 MySQL，不保存输入的账号、密码、IP、完整 User-Agent 或会话标识。

同一账号在最近 5 分钟内登录失败 5 次后，需等 60 秒再试。所有实例共享计数和剩余等待时间。第 5 次失败标为「登录失败 · 触发限流」。等待期间重试不会重复记录，也不会延长倒计时。登录成功会清零失败计数，历史记录仍然保留。

单独重启 Java 会保留有效会话和限流状态。本机 Compose 关闭了 Redis 持久化，重启 Redis 会清空会话、限流计数和当日去重标记，需重新登录。文章、草稿、近期活动和已汇总的统计仍保存在 MySQL 中。

### 后端运行监测

后端启动后，在项目根目录运行[监测命令](scripts/monitor.mjs)。第二条命令只统计文章详情接口，参数使用路由模板。

```bash
npm run monitor
npm run monitor -- "/api/articles/{id}"
```

输出包含 MySQL、Redis 状态，连接池使用量、空闲量、上限和等待数，以及请求次数、平均耗时、近期最大耗时和错误率。服务端错误率按 `5xx 次数 ÷ 总请求数` 计算，4xx 单独显示。计数只覆盖当前 Java 实例，重启后清零。慢请求和未处理异常可用响应头 `X-Request-Id` 在后端日志中定位。

[健康检查](http://127.0.0.1:18088/actuator/health)和[指标](http://127.0.0.1:18088/actuator/metrics)仅绑定 `127.0.0.1`，本机进程无需登录即可读取。部署时请勿将管理端口对外开放或交给站点反向代理。Linux 上可通过 SSH 登录服务器后运行同一命令。

### 上传限制

单个文件最大 5 MB，每次上传的请求总大小最大 6 MB。支持 JPG、PNG、GIF 图片，最长边不超过 32768 像素，总像素不超过 5000 万。PDF 简历至少需要一页，并且无需密码即可打开。

## 项目结构

```text
app/               Nuxt 页面、组件与前端逻辑
backend/           Spring Boot 应用、数据库迁移与后端测试
public/            站点图标、插图与字体许可
scripts/           初始化、预览与性能测试脚本
server/            Nuxt 同源接口代理、RSS、站点地图与抓取规则
shared/            页面和服务端共用的公开站点地址与收录配置
tests/             前端单元测试与浏览器测试
compose.yaml       本机 MySQL 和 Redis 服务
```

### 后端模块

后端按业务组织，仍打包成一个 `blog.jar`。各模块按需设置 `controller`、`service`、`mapper`、`entity` 和 `dto`。

| 模块 | 职责 |
| --- | --- |
| [auth](backend/src/main/java/io/github/lvpgit/blog/module/auth) | 作者账号、登录设备、近期活动、会话、访问权限和登录限流 |
| [article](backend/src/main/java/io/github/lvpgit/blog/module/article) | 文章、草稿、历史版本、搜索和专栏 |
| [project](backend/src/main/java/io/github/lvpgit/blog/module/project) | 项目展示、排序、可见性和代表文章 |
| [media](backend/src/main/java/io/github/lvpgit/blog/module/media) | 图片、PDF 简历、缩略图和文件访问权限 |
| [statistics](backend/src/main/java/io/github/lvpgit/blog/module/statistics) | 浏览量、下载量和访问趋势 |
| [system](backend/src/main/java/io/github/lvpgit/blog/module/system) | 站点设置、个人资料、首页数据和 RSS 数据 |

跨模块操作通过服务协调。删除项目时，站点服务校验版本、处理首页推荐，文章服务解除关联，项目服务删除项目。隐藏项目的发布稿会同时撤回。这些写入在同一事务中完成。[架构测试](backend/src/test/java/io/github/lvpgit/blog/ModuleArchitectureTest.java)检查模块循环依赖和 Mapper 的使用范围。

## 创建专栏

在[专栏管理](http://127.0.0.1:3000/admin/series)新建专栏，点击「编排目录」添加已有文章并排序，或点击「写文章」直接创作。每篇文章可选一个专栏，也可以同时关联项目。保存草稿不会改变公开目录。

有公开篇目后，读者可在导航栏打开[专栏](http://127.0.0.1:3000/series)。移出文章或删除专栏会保留原文、发布状态和文章链接。

再次进入专栏时，点「继续阅读」可回到上次的位置，读完一篇后会推荐下一篇未读文章。点目录中的篇名仍从文章开头进入。进度只保存在当前浏览器，可在目录下方清除。

## 构建与测试

所有命令均从项目根目录运行。预览或运行浏览器测试前，先执行 `npm run build`。

| 命令 | 用途 |
| --- | --- |
| `npm run typecheck` | 检查前端类型 |
| `npm test` | 运行前端单元测试 |
| `mvn -f backend/pom.xml test` | 运行后端测试，包括模块依赖检查 |
| `npm run test:monitor` | 在临时容器中验证监测端口隔离、健康检查、依赖故障恢复与 5xx 错误率 |
| `npm run test:sessions` | 用临时 MySQL、Redis 和两个 Java 实例验证共享会话、远程退出、登录限流和近期活动 |
| `npm run test:schedule` | 在临时 MySQL 和 Redis 中验证双实例并发取消、改期和到期只发布一次 |
| `npm run test:stats` | 用临时 MySQL、Redis 和两个后端实例验证访客去重、午夜过期及单篇浏览量 |
| `npm run build` | 构建 Nuxt 应用 |
| `npm run preview` | 在后端运行时预览已构建的前端，与开发模式共用 `3000` 端口 |
| `npm run test:e2e` | 使用已构建的前端和独立的 H2 测试库运行浏览器测试 |

常规 Java 和浏览器测试使用 H2 和进程内会话，无需连接 Redis。浏览器测试在 Windows 上默认使用 Edge，其他系统可先运行 `npx playwright install chromium`。测试服务使用 `3197` 和 `18087` 端口。

### 持续集成（CI）

向 `main` 推送代码、提交或更新目标为 `main` 的拉取请求时，[GitHub Actions 工作流](.github/workflows/ci.yml)会在 Ubuntu 上并行运行两组检查。也可在仓库的 **Actions → CI → Run workflow** 手动运行。

- **前端与浏览器**　检查 TypeScript 类型，运行单元测试并构建 Nuxt。随后用无头 Chromium 分别验证带示例数据的博客和空站。测试失败时，可在该次运行的产物中下载失败截图，保留 5 天。
- **后端与数据库**　运行 Maven 测试、架构检查和打包，再用临时 MySQL 和 Redis 验证双实例会话、登录限流、定时发布、访问统计、监测和故障恢复。

工作流使用测试数据和随机凭据，无需配置站点密码，也不会部署网站。要在本机复现空站测试，请先构建前端，再为这次 `npm run test:e2e` 设置环境变量 `BLOG_TEST_EMPTY=true`。

### 验证共享会话、登录限流与运行监测

启动 Docker，确保本机有 `mysql:8.0.46` 和 `redis:8.2.6` 镜像。可以先运行 `docker pull mysql:8.0.46` 和 `docker pull redis:8.2.6`。

```bash
mvn -f backend/pom.xml package
npm run test:sessions
npm run test:schedule
npm run test:stats
npm run test:monitor
```

[双实例测试](scripts/check-sessions.mjs)在随机本机端口创建隔离环境，验证跨实例登录、重启后保留设备信息、单独及批量退出和改密。测试还会让两个客户端并发申请最后一个登录名额，检查失败计数、冷却倒计时和成功清零。脚本使用临时账号，结束后自动移除测试容器。

[监测测试](scripts/check-monitor.mjs)仅暂停、恢复自己创建的 MySQL 和 Redis 容器，需要 Docker 支持 `pause`。测试会主动触发两次服务故障，成功恢复后自动清理测试容器。

### 本机压测

压测使用上述镜像，每次新建临时 MySQL 和 Redis，结束后自动移除。请先打包后端，尽量单独运行每项压测。

```bash
mvn -f backend/pom.xml package
npm run bench:api
npm run bench:studio

npm run build
npm run bench
npm run bench:browser
```

- [`bench:api`](scripts/bench-api.mjs) 直连 Java，无需构建前端。分别用 200 和 2,000 篇公开文章测试分页、最新、精选、文章详情、项目详情、标签筛选、双词搜索与无结果搜索。每个场景以 4 并发预热 12 次，再计时 100 次，输出 P50、P95 和每秒完成的请求数。P95 表示 95% 的请求在该时间内完成。
- [`bench:studio`](scripts/bench-api.mjs) 使用临时作者账号，按同样两种内容规模测试文章管理首页、组合筛选、项目和专栏计数。每个场景串行预热 12 次，再计时 100 次，同时输出未压缩的响应体字节数。
- `bench` 分别测量 8 篇和 200 篇文章时的整页 HTML 响应，另测 200 篇时的 Java 接口。按组输出吞吐量，按路径列出 P50、P95 耗时，并检查并发保存冲突。
- `bench:browser` 对比首次访问与重复访问的传输量、首次内容绘制（FCP）和最大内容绘制（LCP），各取三轮中位数。传输量含自动预取的资源。桌面使用本机网络，窄屏模拟下行 10 Mbps、上行 5 Mbps、延迟 40 ms，均使用本机 CPU。可通过 `PLAYWRIGHT_CHANNEL` 指定浏览器。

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
- **写作台**　支持 Markdown 单栏写作、分屏预览、自动保存、定时发布和版本对比。文章可组合筛选和排序，支持用 ZIP 批量导入、导出 Markdown 和配图。文章回收站支持批量恢复。
- **图片库**　查看引用位置和存储用量，复用重复上传的图片。未引用的原图可以移入回收站，缩略图和阅读缓存可单独清理。
- **草稿保护**　无标题或离线时在本机暂存。联网后自动同步有标题的草稿。多端编辑冲突时，可对比差异、选择保留的版本或另存为新文章。
- **技术文章排版**　可插入 Mermaid 图表、行内或独立公式和五种提示块。读者可放大图表、查看和复制源码。
- **站内链接**　检查公开文章中的链接，按文章、项目或专栏查看引用来源。撤回文章或隐藏项目时可预先查看影响范围。
- **发布前预览与检查**　按电脑或手机布局预览未发布的文章，试用四种阅读配色。发布前检查摘要、图片、Mermaid 图表、数学公式和公开范围。点击问题可定位到 Markdown 原文。
- **数据概览**　作者可按 7 天或 30 天查看全站、文章详情和项目详情的访问趋势及上期对比，了解每日访客、热门内容、关于页浏览量和简历下载次数。文章管理列表另有单篇累计浏览量。

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 前端 | Nuxt 4、Vue 3、TypeScript |
| 正文排版 | markdown-it、highlight.js、Mermaid、KaTeX |
| 后端 | Java 21、Spring Boot 4、Spring Security、Spring Session、MyBatis-Plus、Actuator、Micrometer |
| 数据存储 | MySQL 8、Flyway、Redis 8、本地文件系统 |
| 容器入口 | Docker Compose、[NGINX 非 root 镜像](https://github.com/nginx/docker-nginx-unprivileged) |
| 测试 | Node.js Test Runner、JUnit、ArchUnit、H2、Playwright |

公开页面由 Nuxt 服务端渲染。浏览器通过同源的 `/api` 访问 Spring Boot，管理端使用会话认证。

## 快速开始

```bash
git clone https://github.com/lvpgit/PersonalBlog.git
cd PersonalBlog
```

### 用 Docker 体验完整站点

准备带 Compose 的 Docker、Node.js 24 和 npm。在仓库根目录运行以下命令，宿主机无需安装 Java、Maven 或前端依赖。

```bash
npm run docker:up
```

打开[博客首页](http://localhost:3100/)或[写作台](http://localhost:3100/admin)。首次启动会生成独立的 `.env.docker`，用其中的 `BLOG_ADMIN_USERNAME` 和 `BLOG_ADMIN_PASSWORD` 登录。若希望从空站开始，先执行 `node scripts/init-env.mjs --docker`，在第一次启动前将 `BLOG_SEED_SAMPLES` 改为 `false`。

- 只有 Nginx 对本机开放端口。它把请求转给 Nuxt，由 Nuxt 渲染页面、处理写作台专用接口并将其余同源 `/api` 请求转给 Spring Boot。数据库、Redis 和监测端口均不对外开放。
- 首次启动会构建缺少的镜像，并等待五个服务就绪。之后直接运行 `npm run docker:up` 会复用镜像并应用配置变更。修改源码、[Nginx 配置](nginx/)或拉取新代码后，可运行 `npm run docker:up -- --build` 直接重建。需要保留上一版时，改用[版本发布与回滚](#版本发布与回滚)。
- 执行 `npm run docker:down` 停止并移除容器。MySQL 和上传文件分别保存在 `data` 和 `uploads` 命名卷中，再次启动时继续使用。Redis 不持久化，重建后需重新登录。
- 整套容器与下方开发环境分开存储数据，两边不会自动同步文章或图片。若在同一个浏览器登录两套写作台，请用 `localhost:3100` 访问容器版，用 `127.0.0.1:3000` 访问开发版，避免同名会话 Cookie 相互覆盖。

只安装了 Docker 和 Compose 时，可以复制 `.env.example` 为 `.env.docker`，分别为四个以 `_PASSWORD` 结尾的配置项填写不同的随机密码，随后执行以下命令。

```bash
docker compose --env-file .env.docker -f compose.docker.yaml up -d --wait
docker compose --env-file .env.docker -f compose.docker.yaml ps
```

Nginx 只缓存 `/_nuxt/` 下带指纹的脚本、样式和字体。用浏览器的网络面板连续请求同一资源，响应头 `X-Asset-Cache` 会从 `MISS` 变为 `HIT`。测试时可在面板中停用浏览器缓存。版本清单、页面、API、上传文件和 RSS 都不使用这层缓存。

### 本机开发与热更新

准备 Node.js 24、npm、JDK 21、Maven 3.9 和带 Compose 的 Docker。启动 Docker，并确保本机的 `3000`、`18086`、`18088`、`13316` 和 `16379` 端口可用。

#### 1. 安装前端依赖

```bash
npm ci
```

#### 2. 启动数据库和后端

默认导入示例文章和项目。若想从空站开始，请在首次启动前运行 `node scripts/init-env.mjs`，将生成的 `.env` 中的 `BLOG_SEED_SAMPLES` 改为 `false`。已有数据不会被这个开关清除。

```bash
npm run backend
```

启动脚本会在缺少 `.env` 时自动创建该文件并生成随机密码，随后启动 MySQL 和 Redis 容器，使用 Maven 测试并打包后端，最后启动 Spring Boot。Flyway 会在启动时初始化新库或升级已有表结构。

#### 3. 启动前端

保持后端运行，在项目根目录打开第二个终端。

```bash
npm run dev
```

- 博客首页位于 [http://127.0.0.1:3000](http://127.0.0.1:3000/)。
- 访问 [写作台](http://127.0.0.1:3000/admin)，使用 `.env` 中的 `BLOG_ADMIN_USERNAME` 和 `BLOG_ADMIN_PASSWORD` 首次登录。登录后可在「设置」中管理登录设备、查看近期活动和修改密码。
- 初始化完成后，[启动检查](http://127.0.0.1:18086/api/ready)返回 HTTP 204。运行 `npm run monitor` 可查看依赖状态与本次启动后的请求指标。

## Linux 生产环境

[生产配置](compose.production.yaml)复用五个服务，通过 [`!override`](https://docs.docker.com/reference/compose-file/merge/#replace-value) 替换预览端口，需要 [Docker Compose 2.24.4 或更高版本](https://docs.docker.com/desktop/features/vmm/performance-checks/compose-startup/)。项目名为 `personal-blog-production`，使用独立的数据库和上传卷。新库从空站开始，访问统计和搜索引擎收录默认关闭。

1. 运行 `npm run prod:init` 生成 `.env.production` 和四个随机密码。重复执行会保留已有文件。也可手动复制[生产模板](.env.production.example)，为每个 `_PASSWORD` 填写不同的随机值。请在没有导出同名开发变量的终端操作，[终端变量优先于配置文件](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/#ways-to-set-variables-with-interpolation)。
2. 设置 `BLOG_DOMAIN=blog.example.com`，替换为证书对应的域名，只填主机名。把 `BLOG_TLS_DIR` 设为仓库外的证书目录绝对路径，放入 [`fullchain.pem` 和 `privkey.pem`](https://nginx.org/en/docs/http/configuring_https_servers.html)。目录以只读方式挂载。普通 Linux Docker 环境可将目录和私钥的属组设为 `101`，权限分别设为 `750` 和 `640`，让镜像中的 Nginx 用户可以读取。若使用符号链接，链接目标也须位于挂载目录内。
3. 选择[预构建镜像部署](#预构建镜像部署)，或运行 `npm run prod:up -- --build` 在本机编译并启动。默认只监听 `127.0.0.1` 的 `80` 和 `443`。在服务器本机将下方域名换成自己的域名后检查，第一条应返回 `308` 并保留路径，第二条应返回 `204`。

```bash
curl -I --resolve blog.example.com:80:127.0.0.1 http://blog.example.com/articles
curl -i --resolve blog.example.com:443:127.0.0.1 https://blog.example.com/api/ready
```

准备对外提供服务时，将域名解析到服务器，设置 `BLOG_BIND_ADDRESS=0.0.0.0`，重新执行 `npm run prod:up`。首次用自己的域名登录 `/admin` 后请修改初始密码。文章规范地址、分享链接、RSS 和站点地图统一使用配置的 HTTPS 地址。确认内容后可将 `NUXT_PUBLIC_INDEXABLE` 设为 `true`，重新运行 `npm run prod:up` 开放收录。

- 自定义端口使用 `BLOG_HTTP_PORT` 和 `BLOG_HTTPS_PORT`。后者留空表示 `443`。没有安装 Node.js 时，可直接运行 `docker compose --env-file .env.production -f compose.docker.yaml -f compose.production.yaml up -d --wait --build`。
- Nginx 终止 TLS。写作台会话带有 `Secure`、`HttpOnly` 和 `SameSite=Lax`。[入口限流](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html)默认按直连 IP 每秒 20 次，允许额外突发 40 次，超额返回 `429`。可调整 `BLOG_REQUEST_RATE` 和 `BLOG_REQUEST_BURST`。`/_nuxt/` 和 `/api/ready` 不计入额度。若在前面增加 CDN 或负载均衡器，需先配置可信代理，避免所有访客共用同一额度。
- 证书由站点维护者申请和续期。替换后执行 `docker compose --env-file .env.production -f compose.docker.yaml -f compose.production.yaml exec nginx nginx -t`，检查通过再将末尾的 `-t` 换成 `-s reload` 执行。`npm run prod:down` 停止站点并保留数据卷。

### 预构建镜像部署

适用于 Linux x86-64 服务器。准备 Docker Compose、Node.js 24 和 npm，在原部署目录使用对应提交的 Compose 配置和管理脚本，保留 `.env.production`、证书和 `.local/`。服务器无需执行 `npm ci`、打包 Java 或编译 Nuxt。

发布前请核对 [GitHub Packages 的可见性](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility)。本仓库的三个 GHCR 镜像可公开拉取，包一旦公开就不能直接改回私有。工作流不更改包的可见性。

1. 在仓库打开 [Actions → CI](.github/workflows/ci.yml)，[手动运行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)时选择 `main` 并勾选发布生产镜像。三组测试全部通过后，工作流才会将后端、前端和生产版 Nginx [发布到 GHCR](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)。随后，GitHub 会在另一台临时主机上用只读权限下载清单、核对提交号并按摘要拉取镜像，启动 HTTPS 站点测试登录、文章发布和配图访问。整个流程不会连接部署服务器。
2. 确认“拉取已发布镜像并验收临时 HTTPS 站点”通过后，从该次运行的 [Artifacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts) 下载并解压 `blog-images-<提交号>-<尝试次数>`。核对提交号，把可信的 `blog-images.json` 放到服务器的 `.local/` 下。请随版本保留清单，便于换机恢复。
3. 公开镜像可直接拉取。若使用自己的私有包，请使用有读取权限的账号在服务器运行 `docker login ghcr.io -u 你的GitHub用户名`，按提示输入具备 `read:packages` 权限的[经典个人访问令牌](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)。不要将令牌写入项目文件。
4. 完成上面的生产配置后，在全新环境或五个服务均健康的原站执行以下命令。

```bash
npm run prod:deploy -- .local/blog-images.json
npm run prod:status
```

[发布脚本](scripts/release.mjs)默认只接受以 `ghcr.io/lvpgit/personalblog` 为前缀、分别以 `-backend`、`-frontend` 和 `-nginx` 结尾的三个包。使用自己的仓库时，在运行命令的终端设置 `BLOG_IMAGE_REPOSITORY=ghcr.io/账号/仓库名`，全部小写。脚本[按内容摘要拉取](https://docs.docker.com/reference/cli/docker/image/pull/)，核对每个镜像的服务名和完整提交号。拉取失败、版本混用或升级时数据库校验失败都会在替换旧站前停止。

首次部署要求项目没有容器或命名卷。已有数据的站点若执行过 `prod:down`，先用原有镜像运行 `npm run prod:up -- --no-build` 再升级。升级仍有短暂中断，可按下节回滚。只修改配置时也可用 `--no-build` 复用已部署镜像。

## 版本发布与回滚

升级与回滚适用于同一台主机上已经运行的容器站点。使用 Node.js 24 和 Docker Compose，在原部署目录操作，保留原有环境文件和项目名。使用源码构建时，先切换到待发布的代码。

| 操作 | 生产环境 | 容器预览 |
| --- | --- | --- |
| 查看当前版本与可回滚版本 | `npm run prod:status` | `npm run docker:status` |
| 部署预构建镜像 | `npm run prod:deploy -- .local/blog-images.json` | 仅生产 HTTPS 环境 |
| 发布当前目录的代码 | `npm run prod:release -- v0.54.0` | `npm run docker:release -- v0.54.0` |
| 回到上一个可用版本 | `npm run prod:rollback` | `npm run docker:rollback` |

预构建镜像使用完整 Git 提交号。源码发布的版本号由你指定，也可以使用 Git 短提交号。命令不会拉取代码或切换 Git 分支。建议在访问较少时发布，重建应用期间可能短暂中断访问。同一目录内，同一站点一次只能执行一项备份、恢复、发布或回滚操作。

1. [发布脚本](scripts/release.mjs)核对运行配置，拉取预构建镜像或用单独的标签构建后端、前端和 Nginx。此时原站继续服务。镜像准备失败或[数据库迁移校验](https://documentation.red-gate.com/flyway/reference/commands/validate)失败时停止，保留原版。
2. [只替换三个应用容器](https://docs.docker.com/reference/cli/docker/compose/up/)，等待它们就绪，再通过 Nginx 请求 `/api/ready`、首页和 `/api/feed`。检查失败会尝试恢复原镜像，命令仍以失败结束。页面内容或业务逻辑有误时，可主动回滚一次。
3. 回滚复用当前数据库、上传卷和 Redis。升级后新写的文章和上传的原图仍在。请保留 `.local/releases/` 和本机的回滚镜像。直接执行 `up -- --build` 会绕过版本记录，无法保证仍可回滚。

**如果切换被中断**，先执行对应的 `status`。若提示切换未完成，保留当时的配置和镜像，执行 `rollback` 恢复中断前的版本。进程被强制终止时可能残留 `.local/<项目名>.lock` 空目录。先确认没有同一项目的操作仍在运行，再移除对应的空锁目录并重试。

**涉及数据库迁移时单独升级。** 脚本会拒绝待执行、缺失或已改动的迁移，也会检查[数据库版本超前](https://documentation.red-gate.com/flyway/reference/configuration/flyway-namespace/flyway-ignore-migration-patterns-setting)的情况。先按下节备份，恢复到独立环境验证迁移和内容，再安排正式切换。应用回滚不会撤销数据库迁移或恢复已删除的数据。

## 整站备份与恢复

在仓库根目录使用 Node.js 24 和 Docker Compose。下列命令管理完整的容器站点。`npm run backend` 启动的本机开发站使用单独的数据库和宿主机上传目录，不在这些命令的操作范围内。

| 操作 | 生产环境 | 容器预览 |
| --- | --- | --- |
| 备份当前站点 | `npm run prod:backup` | `npm run docker:backup` |
| 使用预构建镜像恢复 | `npm run prod:restore -- <备份目录> --images .local/blog-images.json` | 仅生产 HTTPS 环境 |
| 从源码恢复 | `npm run prod:restore -- <备份目录>` | `npm run docker:restore -- <备份目录>` |

### 创建备份

选择访问较少的时段，在站点运行时执行备份。脚本会短暂停止后端，期间动态页面、上传和写作台不可用。它用 [mysqldump](https://dev.mysql.com/doc/refman/8.0/en/mysqldump.html) 导出应用数据库，并归档原图、回收站文件和 PDF。导出成功或报错后，脚本都会[启动原后端容器并等待就绪](https://docs.docker.com/reference/cli/docker/compose/up/)。如果手动中断命令或电脑断电，请用对应的 `prod:up` 或 `docker:up` 启动站点并检查 `/api/ready`。

默认写入 `.local/backups/` 下的独立目录。传入父目录可以改到其他磁盘，例如 `npm run prod:backup -- /mnt/backups`。请把命令输出的整个目录一起复制到另一台设备，包括 `database.sql.gz`、`uploads.tar.gz` 和 `manifest.json`。

**备份未经加密**，包含个人资料、账号密码哈希、草稿和历史版本。请限制访问并加密保存。SHA-256 校验用于发现损坏，恢复时只用自己信任的副本。环境配置文件、TLS 证书、Redis 会话和可以重新生成的缩略图不随备份迁移。

### 换机恢复

1. 在目标机器上使用备份时的代码版本。首次启动站点前运行 `npm run prod:init`，配置新环境的域名、证书目录和独立密码。容器预览版改用 `node scripts/init-env.mjs --docker`。
2. 根据部署方式选择表中的一条恢复命令，传入完整的备份目录。使用预构建镜像时，提供与备份版本对应的清单，并确认可以读取镜像仓库。脚本会先核对两份文件，再检查目标项目。**只允许恢复到没有容器和数据卷的新项目**。执行过 `down` 的站点仍可能保留数据卷，请勿为通过检查而删除原卷。
3. 恢复后仅 MySQL 运行。保持回环地址绑定，核对设置。使用预构建镜像时，执行 `npm run prod:up -- --no-build`。从源码恢复时，启动命令为 `npm run prod:up -- --build` 或 `npm run docker:up -- --build`。启动后到期的预约会继续发布。请用原站的写作台账号和密码重新登录，核对资料、文章、专栏、草稿和配图。
4. 核对通过后再切换对外访问。若导入中途失败，请保留原站和备份，排除错误后换用全新项目重试。

## 配置

配置模板见 [`.env.example`](.env.example)。从旧版本升级时，`npm run backend` 会向已有 `.env` 补充缺少的 Redis 配置，保留其他设置。请妥善保存 `.env`、`.env.docker` 和 `.env.production`，不要将它们、证书私钥或上传文件提交到 Git。

| 配置项 | 说明 |
| --- | --- |
| `BLOG_WEB_PORT` | 容器版 Nginx 绑定在 `127.0.0.1` 上的端口，默认 `3100` |
| `MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD` | 博客数据库名称和连接凭据 |
| `MYSQL_ROOT_PASSWORD`、`MYSQL_PORT` | MySQL 的 root 密码和本机映射端口，默认端口为 `13316` |
| `REDIS_PORT`、`REDIS_PASSWORD` | 会话、登录限流与当日访客去重共用的 Redis 端口和密码，默认端口为 `16379`，密码由初始化脚本随机生成 |
| `BLOG_ADMIN_USERNAME`、`BLOG_ADMIN_PASSWORD` | 仅在首次创建管理员账号时使用，之后以数据库中的账号为准 |
| `BLOG_SEED_SAMPLES` | 开发和容器预览默认导入示例内容，生产环境强制关闭 |
| `BLOG_UPLOADS` | 本机图片和简历目录，默认 `.data/uploads`。容器内固定使用 `/app/uploads` |
| `BLOG_STATS_ENABLED` | 是否记录匿名访问和简历下载，默认 `false`。在正式环境设为 `true` 并重启后端后生效 |
| `BLOG_MANAGEMENT_PORT` | 本机监测端口，默认 `18088`。完整容器版固定在后端容器内部使用 `18088` |
| `BLOG_SLOW_REQUEST` | 慢请求日志阈值，默认 `1s`，也可写 `500ms` |
| `NUXT_API_BASE` | Nuxt 访问后端的地址，默认为 `http://127.0.0.1:18086` |
| `NUXT_PUBLIC_SITE_URL` | 正式站点地址，例如 `https://blog.example`。留空时链接使用当前访问地址 |
| `NUXT_PUBLIC_INDEXABLE` | 是否开放搜索引擎收录，默认为 `false` |

生产容器会根据 `BLOG_DOMAIN` 和 HTTPS 端口生成 `NUXT_PUBLIC_SITE_URL`。自行部署 Nuxt 时请将它设为自己的站点地址（含协议，不含路径），确认公开内容后再设置 `NUXT_PUBLIC_INDEXABLE=true` 并重启 Nuxt。开发模式或站点地址留空时，全站禁止收录。开放收录后，`/robots.txt` 会指向自动生成的 `/sitemap.xml`。写作台、404 页面和文章筛选结果仍保留禁止收录的标记。

### 访问统计

统计默认关闭。设置 `BLOG_STATS_ENABLED=true` 并重启后端，用 `npm run build` 和 `npm run preview` 启动前端后，可在[数据概览](http://127.0.0.1:3000/admin/stats)查看。Nuxt 开发模式、写作台和文章预览页均不上报浏览量。登录作者的浏览也不计入。

- **浏览量（PV）** 打开或刷新一个可见的公开页面记一次，切换筛选和跳转章节不重复计数。简历下载单列。
- **独立访客（UV）** 同一浏览器按北京时间每天记一次。日均值包含今天和已采集的零访客日，跳过没有采集的日期。换设备或清除存储可能重复计数，禁用本地存储时只记 PV。
- **访问趋势** 全站同时显示 PV 和每日 UV。文章和项目只统计详情页，列表页计入全站。排行按本期浏览量列出当前公开的前五项，隐藏或撤回后保留历史汇总。
- **对比上期** 本期含今天，上期是紧邻本期之前的 7 天或 30 天。两期每天都有记录时，可勾选「对比上期」查看上期 PV 曲线。排行中的变化值为浏览次数之差。

浏览器首次上报使用随机编号，收到确认后只保留当天日期。Redis 去重标记在北京时间次日零点过期，MySQL 直接累加汇总值。统计不保存 IP、设备指纹、搜索词或访问来源。

### 管理文章与写作

在[文章管理](http://127.0.0.1:3000/admin)按 `/` 搜索，结合状态、项目、专栏和标签筛选。列表每页 20 篇，可按修改时间、发布日期或累计浏览量排序。「已定时」按预约时间从早到晚排列。

点击「导入 Markdown」选择一个 UTF-8 编码的 `.md`、`.markdown` 文件或图文 ZIP。可以直接使用本站导出的 ZIP，也可以把本地笔记和配图按原目录一起压缩。比如 `笔记.md` 中的 `![架构图](images/design.png)` 对应同级 `images/` 下的 `design.png`。

批量导入时，勾选文章，点标题预览正文或改名。确认后只上传所选文章引用的图片，同一批中内容相同的图片只上传一次。缺图时可以保留原链接稍后补图。每篇文章都创建为新草稿，同名原稿保持不变。

ZIP 文件和解压后的图文总量各不超过 200 MB，最多 2,000 个图文文件。单篇 Markdown 最大 4 MB，单张 JPG、PNG 或 GIF 最大 5 MB。单独导入 Markdown 时保留图片链接。

在列表的「更多操作」中可分别导出草稿和发布稿。勾选本页文章后点「批量导出」，可将列表所示版本打包为 ZIP。要下载尚未保存的修改，在编辑器右上角点「⋯ → 导出 Markdown」。

正文引用了站内图片时，选择「Markdown + 图片」可将文章与原图一起下载。解压后将 `images/` 和 `.md` 文件放在同一目录即可离线查看。重复引用的图片只保存一份，外站和本机图片保留原链接。选择「仅 Markdown」会保留所有原始地址。

[编辑器](http://127.0.0.1:3000/admin/write/new)默认单栏。点击标题下方的信息行可填写项目、专栏、标签和摘要。宽屏可切到「分屏」对照实时预览，手机上可切换「编辑」和「预览」。进入专注写作后，按 `Esc` 退出。

导入后要补图，点「发布检查 → 正文图片」。点行号定位原文，或点「替换」上传图片、从图库选图。每次只改选中的一处，保留图片说明与标题，返回编辑后可按 `Ctrl + Z` 撤销。站内原图缺失或已回收时，需先替换或恢复再发布。

在正文中按 `Ctrl + Shift + K`（macOS 用 `⌘ + Shift + K`）或点「插入站内链接」，可搜索公开文章、专栏和项目。选中的文字会成为链接文字，未选中时使用标题。手机上先展开「更多格式」。

发布或设置定时发布前，编辑器会检查这些链接。遇到目标已撤回、隐藏或不存在等情况，点击提示即可回到原文。选中普通 Markdown 链接的地址后再次打开站内搜索，可保留链接文字并更换地址。检查以当时的公开状态为准，外站链接和页内锚点不参与检查。

发布后可在[站内链接](http://127.0.0.1:3000/admin/links)中筛选「需修复」，点「定位原文」跳到编辑器。检查只看当前公开的正文，忽略外站、图片和代码示例。如果已有草稿，编辑器保留草稿的内容。修复并重新发布后，点「重新检查」即可核对结果。

### 管理项目、专栏和图片

- 在[项目管理](http://127.0.0.1:3000/admin/projects)按名称或技术栈搜索。筛选后拖动排序，只调整匹配的项目，其他项目保留原位。
- 在[专栏管理](http://127.0.0.1:3000/admin/series)点「编排目录」添加、移出或调整篇目。保存前可以撤销本次编排。
- 点项目或专栏的文章数，直接查看关联文章。同一篇的草稿和发布稿在同一分组内只计一次。若只把草稿移到了另一组，原分组仍能查到发布稿。
- [图片库](http://127.0.0.1:3000/admin/images)支持按用途和引用状态筛选，按上传时间、文件大小或引用数排序。打开图片后，用左右方向键按筛选顺序翻看，点引用位置可跳到相应内容。

在图片库打开[配图检查](http://127.0.0.1:3000/admin/images?view=check)，筛选「需修复」，点「定位修复」跳到正文，再点「检查并替换」上传或选用图库图片。巡检按当前公开的文章统计，保存草稿后仍会显示原发布稿的问题。更新发布后可重新检查。

图库原图按文件是否存在和回收状态核对，其他站内图片由浏览器加载。外站图片需手动点「检查外站图片」，内嵌图片标为「未检查」。

### 图片存储与回收

图库按文件内容查重。上传与已有图片完全相同的文件时，会沿用原地址和原名，并提示当前是否公开。**公开图片用于私有草稿后，原地址仍可公开访问。** 旧图库里已有的重复图片会各自保留，上传时优先复用仍可用的那张。若匹配的图片都在回收站，需先恢复。

在「图片库 → 未引用」打开图片详情，确认后可移入回收站。文章、草稿、历史版本、文章回收站、项目、头像和站点标志中的引用都会阻止回收。图片回收站会保留原图和地址，直到手动恢复或确认彻底删除。删除前请核对其他设备上尚未同步的内容。

图库顶部显示原图与缓存的占用空间，包含回收站中的原图。点「清理缓存」只删除可再生成的文件。多个后端实例需要共用数据库和上传目录，文件系统需支持原子重命名和跨进程文件锁。

文章配图、头像和项目封面会按显示大小选图。正文里的后续配图在接近屏幕时加载，点「放大查看」可读原图。GIF 保留动画，导出的 Markdown 和图文包仍使用原图。

缩放图和图库缩略图首次请求时生成，保存在上传目录的 `.variants-v1/` 中。这个子目录可以重新生成，备份时可跳过。原图和 PDF 需要保留。请让后端负责文件访问，以便隐藏项目或撤回文章后及时收回访问权限。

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
nginx/             容器入口、请求转发和静态资源缓存
public/            站点图标、插图与字体许可
scripts/           初始化、预览、发布回滚、备份恢复与性能测试脚本
server/            Nuxt 同源接口代理、RSS、站点地图与抓取规则
shared/            页面和服务端共用的公开站点地址与收录配置
tests/             前端单元测试与浏览器测试
Dockerfile         Nuxt 构建与运行镜像
backend/Dockerfile  Spring Boot 构建与运行镜像
compose.yaml        本机开发用的 MySQL 和 Redis
compose.docker.yaml 完整站点的五个服务与持久卷
compose.production.yaml 生产环境的 HTTPS 入口、域名与会话设置
```

### 后端模块

后端按业务组织，仍打包成一个 `blog.jar`。各模块按需设置 `controller`、`service`、`mapper`、`entity` 和 `dto`。

| 模块 | 职责 |
| --- | --- |
| [auth](backend/src/main/java/io/github/lvpgit/blog/module/auth) | 作者账号、登录设备、近期活动、会话、访问权限和登录限流 |
| [article](backend/src/main/java/io/github/lvpgit/blog/module/article) | 文章、草稿、历史版本、搜索和专栏 |
| [project](backend/src/main/java/io/github/lvpgit/blog/module/project) | 项目展示、排序、可见性和代表文章 |
| [media](backend/src/main/java/io/github/lvpgit/blog/module/media) | 图片、PDF 简历、按需缩放、缩略图和文件访问权限 |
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
| `npm test` | 运行单元测试，覆盖前端逻辑、容量统计和镜像清单检查 |
| `mvn -f backend/pom.xml test` | 运行后端测试，包括模块依赖检查 |
| `npm run test:docker` | 在独立的 Compose 项目中检查 Nginx 入口、静态资源缓存与文章发布，重建容器后核对内容和配图 |
| `npm run test:production` | 以临时证书验证 HTTPS、会话 Cookie、域名跳转、收录开关与请求限流 |
| `npm run test:backup` | 在临时站点模拟备份失败，销毁源站并在新卷恢复，核对账号、内容、权限和原图 |
| `npm run test:release` | 在临时 HTTPS 站点验证迁移拦截、应用升级、首页故障自动恢复和主动回滚 |
| `npm run test:images` | 用本机临时镜像仓库验证按摘要部署、混合版本拦截、换机恢复和离线回滚 |
| `npm run test:monitor` | 在临时容器中验证监测端口隔离、健康检查、依赖故障恢复与 5xx 错误率 |
| `npm run test:sessions` | 用临时 MySQL、Redis 和两个 Java 实例验证共享会话、远程退出、登录限流和近期活动 |
| `npm run test:schedule` | 在临时 MySQL 和 Redis 中验证双实例并发取消、改期和到期只发布一次 |
| `npm run test:stats` | 用临时 MySQL、Redis 和两个后端实例验证访客去重、午夜过期及单篇浏览量 |
| `npm run build` | 构建 Nuxt 应用 |
| `npm run preview` | 在后端运行时预览已构建的前端，与开发模式共用 `3000` 端口 |
| `npm run test:e2e` | 使用已构建的前端和独立的 H2 测试库运行浏览器测试 |

常规 Java 和浏览器测试使用 H2 和进程内会话，无需连接 Redis。浏览器测试在 Windows 上默认使用 Edge，其他系统可先运行 `npx playwright install chromium`。测试服务使用 `3197` 和 `18087` 端口。

### 持续集成（CI）

向 `main` 推送代码、提交或更新目标为 `main` 的拉取请求时，[GitHub Actions 工作流](.github/workflows/ci.yml)会在 Ubuntu 上并行运行三组检查。也可在仓库的 **Actions → CI → Run workflow** 手动运行。

- **前端与浏览器**　检查 TypeScript 类型，运行单元测试并构建 Nuxt。随后用无头 Chromium 分别验证带示例数据的博客和空站。测试失败时，可在该次运行的产物中下载失败截图，保留 5 天。
- **后端与数据库**　运行 Maven 测试、架构检查和打包，再用临时 MySQL 和 Redis 验证双实例会话、登录限流、定时发布、访问统计、监测和故障恢复。
- **容器构建与数据持久化**　使用 [Compose 配置](compose.docker.yaml) 构建并启动整站，核对唯一入口、静态资源缓存和 RSS 地址。登录空站后填写个人资料、创建专栏、上传配图并检查草稿权限。发布后以访客身份核对页面，重建五个容器后再次检查正文和原图字节。随后在独立环境验证 HTTPS、限流、备份恢复和版本切换。测试还会引入待执行的迁移和首页故障，检查发布能否及时停止、恢复后文章与原图是否完整。

要在本机单独验证容器，启动 Docker 后运行 `npm ci --ignore-scripts` 和 `npm run test:docker`。如果已运行过 `npm ci`，可直接执行测试。验证生产环境需使用 [Node.js 24.5 或更高版本](https://nodejs.org/api/tls.html#tlssetdefaultcacertificatescerts) 和 OpenSSL 3，分别执行 `npm run test:production`、`npm run test:backup` 和 `npm run test:release`。在使用 Linux x86-64 容器的 Docker 环境下，`npm run test:images` 还需 Buildx 及 `registry:3`，测试仓库只监听 Docker 引擎的回环地址。临时证书只在测试进程和测试容器中受信任。五项容器测试均使用随机项目名、端口和密码，结束后清理各自的容器、数据卷及应用镜像。

测试使用随机凭据，无需配置站点密码。普通推送和拉取请求不会发布生产镜像。只有在 `main` 手动勾选[预构建镜像部署](#预构建镜像部署)中的发布选项时，额外的发布任务才会使用 `GITHUB_TOKEN` 写入包仓库。要在本机复现空站测试，请先构建前端，再为这次 `npm run test:e2e` 设置环境变量 `BLOG_TEST_EMPTY=true`。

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

### 整站容量与升级压测

[容量脚本](scripts/bench-capacity.mjs)通过临时 HTTPS 站点测试从 Nginx 到 Nuxt、Spring Boot、MySQL 和 Redis 的完整请求链路。准备 Node.js 24.5+、项目依赖、OpenSSL 3，以及使用 [cgroup v2](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html) 的 Linux 容器和 Docker Compose。压测会持续占用两个逻辑核，建议单独运行。

```bash
npm run bench:capacity
npm run bench:capacity -- --gib=2 --cpus=0,2 --seconds=5
```

第一条依次测试 2 GiB 和 4 GiB，每档并发持续 30 秒。第二条为简短试跑，需确保指定的两个逻辑核可用。默认绑定 `0,1`，也可根据本机拓扑选两个不同物理核上的逻辑核。两档都给系统和 Docker 预留四分之一内存，其余按服务[分配上限并禁用容器交换空间](https://docs.docker.com/engine/containers/resource_constraints/)。

- 脚本创建随机项目、独立数据卷和一次性证书，生成 200 篇测试文章及一张约 128 KiB 的原图。先测默认单 IP 限流，再只在临时站提高阈值，模拟多个访客。不会压测现有站点。
- [访客与写作负载](scripts/capacity-load.mjs)按 10、30、50、50、30、10 并发连续请求首页、文章、搜索接口和图片。另以每秒 10 次请求模拟有间隔的阅读，并在间隔访问和 50 并发连续访问时保存草稿、发布修订。输出成功请求的耗时分位数和每秒完成量，另列返回码及内容校验错误。
- [资源采样](scripts/capacity-stats.mjs)每半秒读取一次容器计数，CPU 的 100% 表示占满一个逻辑核。`peakMiB` 按同一时段合计并[扣除非活跃文件缓存](https://docs.docker.com/reference/cli/docker/container/stats/)，`chargedMiB` 包含这部分缓存。结果写入 `.local/capacity/` 下的 JSON 文件。

升级演练会重新编译应用，每 250 毫秒从容器外请求首页，记录最长连续中断。编译步骤与站点共用两个逻辑核，构建进程单独计量，**不受五个服务的内存上限约束**。合计峰值可能超过目标预算，不含 Docker 守护进程和宿主系统。选型时请在目标主机上复测。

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

# PersonalBlog · 个人技术博客

[博客首页](http://127.0.0.1:3000/) · [写作台](http://127.0.0.1:3000/admin) · [项目管理](http://127.0.0.1:3000/admin/projects) · [个人资料](http://127.0.0.1:3000/admin/profile) · [开发计划](docs/个人博客规划.md)

前端使用 Nuxt 4、Vue 3、TypeScript，后端使用 Java 21、Spring Boot 4、Spring Security、MyBatis-Plus 和 MySQL 8。首页沿用[浅雾灰方案 A](docs/concepts/02a-pearl.png)。[桌面截图](docs/preview/desktop.png) · [手机截图](docs/preview/mobile.png) · [作者登录](docs/preview/login.png) · [新建项目](docs/preview/create-project.png)

## 在本机启动

需要 Node.js 24、npm、JDK 21、Maven 和已启动的 Docker Desktop 或 Docker Engine + Compose。所有命令都从项目根目录运行。首次安装前端依赖使用 `npm ci`。

1. 在第一个终端运行 `npm run backend`。它会保留现有 `.env`，首次运行时生成随机密码，启动独立的 MySQL 容器，测试并打包 Java 项目，然后启动 API。
2. 等后端启动后，在第二个终端运行 `npm run dev`。打开 [http://127.0.0.1:3000/](http://127.0.0.1:3000/)。
3. 用项目根目录 `.env` 中的 `BLOG_ADMIN_USERNAME` 和 `BLOG_ADMIN_PASSWORD` 登录写作台。需要改密码时，修改这两项后重启 Java 服务。`.env` 只供本机使用，请勿提交或分享。

| 组件 | 本机地址 | 说明 |
| --- | --- | --- |
| Nuxt | `127.0.0.1:3000` | 网页和同源 `/api/*` 请求 |
| Spring Boot | `127.0.0.1:18086` | 服务端会话、内容读写、图片 |
| MySQL | `127.0.0.1:13316` | Docker Compose 的 `mysql` 服务，数据存入独立命名卷 |

要查看构建版，用 `npm run build` 和 `npm run preview` 替代 `npm run dev`。Windows 上 Nuxt 构建目录含依赖联接，请在最终运行目录构建，避免直接搬动 `.output`。Java 编译完成且配置与数据库已就绪时，可以直接运行 `java -jar backend/target/blog.jar`。

两个前台终端均可按 Ctrl+C 停止。`docker compose stop mysql` 会停止本项目数据库并保留数据卷。若当前是 Codex 启动的后台预览，`.local/preview.pid` 与 `.local/api.pid` 分别记录前端和后端进程号。核对命令行是本项目的 `node scripts/preview.mjs` 与 `java -jar .local/blog.jar` 后再停止，避免端口冲突。

## 项目结构

站名集中在 [app/data/site.ts](app/data/site.ts)，默认显示「栈边」。调整站名时无需修改 Java 包名、数据库和 Docker 项目名。

- `app/` 包含读者页面、写作台和公共组件，`server/api/` 将同源请求转发给 Java 服务。
- [后端源码](backend/src/main/java/io/github/lvpgit/blog) 按职责划分。`controller` 处理 HTTP 请求、参数校验和响应，`service` 处理业务规则与事务，`mapper` 负责数据库读写。
- `entity` 定义持久化对象，`dto` 定义组合返回值，`config` 配置访问权限，`bootstrap` 初始化示例内容。

## 写作与保存

- 「个人资料」可维护姓名、职业方向、介绍、技能和公开联系方式。首页展示前四项技能，完整资料在「关于我」。首次保存会替换示例身份，空白联系方式会隐藏。
- 「项目管理」中只填名称就能建项目。可设置代表项目，补充技术栈、贡献、源码与演示地址。项目通过稳定 ID 关联文章，改名后地址保持不变。
- 写文章时，所属项目选填。也可在编辑器里新建并自动选中项目。正文支持 Markdown、预览、目录、代码高亮和图片。JPG、PNG、GIF 每张不超过 5 MB。
- 保存草稿快捷键为 Ctrl / ⌘ + S。编辑已发布文章时，读者仍看到上一次发布的正文。更新发布后新内容生效，原发布日期保持不变。每篇最多保留一个草稿和一个已发布版本。
- 匿名访问只能读取已发布文章，以及被已发布正文引用的上传图片。搜索快捷键为 Ctrl / ⌘ + K，可查标题、标签、摘要、正文和项目。已打开的其他浏览器刷新后可看到新内容。

## 数据和迁移

配置示例见 [.env.example](.env.example)。启动时按 [schema.sql](backend/src/main/resources/schema.sql) 建立缺失的表。`BLOG_SEED_SAMPLES=true` 会在全新库首次初始化时写入 [8 篇文章和 3 个项目](backend/src/main/resources/samples.json)。重启不会重复插入。空库如不需要示例，请在首次启动后端前设为 `false`。首次初始化后，更改 `.env` 中的 MySQL 密码不会重置已有库的账号。

如果要继续使用已有的 MySQL 数据卷，在本机 `.env` 中保留原来的 `MYSQL_DATABASE` 和登录配置，并将 `COMPOSE_PROJECT_NAME` 设为原来的 Compose 项目名。可先用 `docker compose ls` 核对。

旧预览版的 `stack-notes:preview:v1` 和 `stack-notes:portfolio:v1` 仍在原浏览器的网站存储中。新版不会读取、删除或自动发布这些资料。需要迁移时请先在原地址备份，确认要保留的内容后再录入。请勿在备份前清理原浏览器数据。

备份时需要同时保存 MySQL 数据和 `.data/uploads` 目录。上传文件以随机文件名保存，移除文章中的图片引用不会删除磁盘文件。账号由服务器环境配置，登录会话保存在当前 Java 进程中，重启后需要重新登录。当前仅开放本机访问。

## 开发与验证

| 工作 | 命令或位置 |
| --- | --- |
| 前端类型和工具函数 | `npm run typecheck`、`npm test` |
| Java 集成测试 | `mvn -f backend/pom.xml test` |
| 构建后端 | `mvn -f backend/pom.xml package` |
| 浏览器测试 | `npm run build` 后运行 `npm run test:e2e` |
| 接口和数据模型 | [接口约定](docs/后端接口.md)、[表结构](backend/src/main/resources/schema.sql) |
| 页面、主题与光带 | [首页](app/pages/index.vue)、[主题](app/assets/css/theme.css)、[光带](app/components/RibbonArt.vue) |
| Markdown | [正文组件](app/components/ArticleBody.vue)、[渲染配置](app/utils/markdown.ts) |

常规测试使用独立的 H2 内存库。Playwright 会在 18087 和 3197 端口启动测试服务，Windows 默认使用本机 Edge。其他系统可运行 `npx playwright install chromium` 安装测试浏览器。

标题字体为本地打包的 Noto Serif SC，见[字体许可](public/NotoSerifSC-OFL.txt)。

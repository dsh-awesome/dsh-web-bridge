# 网页桥接项目规则

遵循 [AGENTS.md](./AGENTS.md)。在浏览器中使用 DSH 桌面端的工作区和会话，仅适用于 DSH 桌面端。

## 基本信息

- 包名：`@dsh-awesome/dsh-web-bridge`。
- 入口：`sidebar.footer.action`（侧栏底部地球图标）、`settings.section` 与 `settings.section.icon`（“设置 → 网页桥接”，`order` 均为 26）。
- 存储：端口配置存于 `<profile>/dsh-web-bridge.json`（未保存或存为 `0` 表示自动选择）。

## 接口与协议

- HTTP 路由：`/api/dsh-web-bridge/port`（`GET` 读取、`POST` 修改并校验 `X-DSH-Web-Bridge: 1`）。仅在 `desktop` 配置、监听 `127.0.0.1`、端口为 `0` 且未设 TLS 与 `publicUrl` 时开放 `POST`，其余情况仅注册 `GET` 返回只读 `override`。
- 宿主配置补丁：`cordis.patch.yml` 整体替换宿主 `webserver` 配置以修改端口，改动时必须保留 `host`、`tls` 和压缩设置的原值；卸载插件会连带撤销该配置。
- 智能体与 MCP：工具 `web_bridge` 仅提供 `status` 与 `set_port`，返回地址仅含源地址和末尾斜杠，不返回登录密钥；外部 MCP 路径 `/api/dsh-web-bridge/mcp` 须带 DSH 登录凭据与 `X-DSH-Web-Bridge: 1`。

## 实现约束

- 端口选择：未设置或保存端口被占用时，从 `3080` 起顺延使用第一个空闲端口；设置页分别展示实际监听端口（取自 `webServer.port`）与已保存端口，修改重启后生效。
- 宿主 DOM 依赖（升级 DSH 必查）：`layout.css` 用 `:has()` 将侧栏底部改为两列网格，使地球图标排在“设置”行尾（间隔 8px、`aspect-ratio: 1`），属有意例外，保留注释；改动须连同同 slot 的其他插件（如 status-panel、multi-server）一起验证。

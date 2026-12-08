# Bootstrap

- 配置入口：`atom menu` 打开 Home；`atom config` 打开 Configure；`atom config gateway` 在已有配置时直接进入 Gateway，空 workspace 进入 Configure 并提示先配置；旧 `--config` flag 被拒绝。运行期 `W` 修改 workspace 不持久化。
- `cli.ts`：五模式参数、端口和模式适用性校验；`atom config` / `atom config gateway` 与 `atom gateway <action>` 子命令解析。
- `gateway-command.ts`：`atom gateway` 离线 install/upgrade/load/pack/uninstall 与 list（读取 config）；在线 list/start/stop/reload/check/logs；`load --id` 可指定实例 ID；官方 install/upgrade 通过 `--source` 或 `ATOM_GATEWAY_SOURCE_INDEX`；不初始化 Core。`list` 合并 config-only 与 supervisor 状态。
- `gateway-upgrade.ts`：指定实例 package ref 更新与在线 apply；apply 失败恢复旧配置。
- `gateway-actions.ts`：给 config-tui 注入 Fake Client 目录与模拟安装。`ATOM_GATEWAY_DEV=1` 时把 load/pack 请求转成 `GatewayCommand`。`describe(id)` 读取目录或 registry manifest 供 config-only 编辑。
- `buildAppCommand` 统一源码/编译入口的命令前缀，由首次配置子进程与菜单执行命令显示复用；Bun 源码使用 `bun run`，编译二进制与 Node 直接执行入口。
- `menu-actions.ts`：OpenTUI MenuApp 的 bootstrap 适配器（只读配置、workspace 规范化、Core/Gateway 状态、Session API、Backup、Gateway actions）。
- `menu-launch.ts`：`MenuLaunch` → `runApp` 参数映射，以及失败 launch 重开 MenuApp 的重试循环。
- `runtime-file.ts`：本机 Core/Gateway 实例发现文件、管理 token 和实例归属清理。
- `config.ts` / `env.ts`：用户配置、运行时 overlay 与环境变量；`readSandboxEnv` 提供不修改 `process.env` 的 sandbox `.env` 读取。Gateway 旧 `binary` 客户端配置会在加载时明确拒绝并提示改用 `package` / `directory`。
- `backup-format.ts` / `backup.ts`：`export` / `import` 子命令；`.atombak` 归档编解码、gzip、可选 scrypt + AES-256-GCM、`.env` merge 与原子写入。
- `first-run.ts`：默认交互模式首次安装流程；通过 shared `spawnProcess` 启动向导子进程。
- `agents.ts`：sandbox 初始化。

启动分流与资源关闭由 `src/main.ts` 持有。TUI/Gateway 控制模式不初始化 Core 服务。

`startup.integration.test.ts` 为隔离进程验收，使用 `fixtures/` 的假 Client 与 PTY 驱动；显式设置 `ATOM_RUN_STARTUP_VALIDATION=1` 运行。常规测试默认跳过这些较重的用例。验收结论见 docs/overview/startup-validation.md。

`gateway-package.e2e.test.ts` 为 M2 本地包闭环测试：临时 sandbox 中编译 `fixtures/gateway-client-e2e.ts`，执行 pack → install → configure → Gateway 启动 → fake Core/Client 消息往返。常规 `bun test` 会运行该测试。

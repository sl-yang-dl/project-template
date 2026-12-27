# 编码规范

> 状态：示例内容（示例业务：小型电商下单系统）。

所有 `src/` 下的代码必须遵循本规范。

## 基本原则

- 可读性优先，避免隐式行为与魔法值。
- 单一职责，模块间依赖方向清晰、不成环。
- 命名表达意图，注释解释「为什么」而非「是什么」。

## 语言与工具链

- 语言 / 版本：TypeScript 5.x，Node.js 20 LTS，ESM 模块。
- 依赖管理与锁文件：pnpm，提交 `pnpm-lock.yaml`；新增依赖需在 PR 描述中说明理由。
- 格式化 / Lint / 静态检查：Prettier（格式化）+ ESLint（`@typescript-eslint` 规则集）+ `tsc --noEmit` 类型检查。
- 常用命令：

```bash
pnpm install      # 安装依赖
pnpm dev          # 本地启动（watch 模式）
pnpm build        # 产物构建
pnpm lint         # ESLint + Prettier 检查
pnpm typecheck    # tsc --noEmit
pnpm test         # vitest 全量测试
```

## 目录与命名

- 目录组织方式：按架构分层 `src/routes`（接口层）、`src/modules/<domain>`（领域层）、`src/infra`（适配层）、`src/shared`（跨模块工具与类型）。
- 文件命名：`kebab-case.ts`；一个文件一个主要导出。领域实体用 `PascalCase`（`Order.ts`），用例函数用动宾短语（`create-order.ts`）。
- 命名约定：类 / 类型 `PascalCase`，函数与变量 `camelCase`，常量 `SCREAMING_SNAKE_CASE`，接口 `I` 前缀仅用于外部适配（`IOrderRepository`）。
- 允许 / 禁止的依赖方向：`routes → modules → infra → shared` 单向；禁止 `infra` 引用 `modules` 或 `routes`；禁止跨模块直接 import 他模块仓储，必须经由对方导出的用例函数。

## 代码风格

- 格式规则：2 空格缩进，单引号，语句末尾带分号，行宽 100，尾逗号 `all`（Prettier 默认即此配置，不再手工调整）。
- 错误处理与异常：领域错误统一抛 `DomainError(code, message)`，`code` 取值见 `system-architecture.md` 的错误码表；禁止用 `throw new Error('...')` 传递业务语义；禁止吞异常。
- 日志规范：pino；字段固定 `requestId`、`userId`、`action`；不记录密码、token 与完整请求体；`info` 仅用于关键业务动作，`error` 必须带 `err`。
- 配置、密钥与环境变量：一律从 `src/shared/config.ts` 读取并做启动期校验；不得硬编码任何密钥、连接串或外部地址。

## API / 接口约定

- 请求与响应格式：JSON；成功响应为资源对象本体，列表为 `{ items, nextCursor }`；金额字段单位为「分」的整数，字段名带 `Amount`。
- 错误码与错误信息：HTTP 状态与业务码分离，业务码见错误码表；响应体 `{ error: { code, message, details? } }`，`message` 面向人可读，`code` 供程序判断。
- 版本与兼容性策略：路径不带版本号，破坏性变更需在 PR 中标注并同步更新功能 `spec.md` 与前端调用方；新增字段视为兼容。

## 提交与评审

- 分支与提交信息格式：`feat/<feature>`、`fix/<topic>`；提交信息遵循 Conventional Commits（`feat: ...`、`fix: ...`、`docs: ...`）。
- 提交前必须执行的检查：`pnpm lint && pnpm typecheck && pnpm test`。
- 评审关注点：是否与 `design.md` 一致、是否覆盖对应 BR 编号、是否新增未登记的错误码、是否引入跨层依赖。

# 用户管理 — 技术设计（design）

> 状态：示例内容（示例业务：小型电商下单系统）。
> 依据：`spec.md`；约束：`docs/architecture/system-architecture.md`、`docs/standards/`、`docs/decisions/ADR-002-authentication.md`

## 设计目标与取舍

- 目标：账号规则集中在 `modules/user`，任何入口（HTTP、后续 CLI 或定时任务）复用同一套校验；锁定逻辑基于数据库字段而非内存，保证重启后仍生效。
- 备选方案与选择理由：
  - 锁定状态放 Redis 过期键 → 否决：架构约束不引入 Redis，且锁定需要可审计。
  - 失败计数放 JWT 或 cookie → 否决：可被客户端丢弃，绕过锁定。
  - 采用「计数与 `lockedUntil` 落库」，每次登录先判 `lockedUntil`，再判密码。
- 已知限制：锁定粒度为账号级，同一账号多端尝试会互相影响；不区分 IP，属于可接受的产品取舍。

## 结构

```text
src/modules/user/
├── register.ts        register(dto) -> { id, email, role }
├── login.ts           login(dto, clock) -> { accessToken, refreshToken, expiresIn }
├── get-profile.ts     getProfile(userId) -> { id, email, role }
├── password-policy.ts checkPassword(raw) / hashPassword(raw) / verifyPassword(raw, hash)
└── lock-policy.ts     isLocked(user, now) / registerFailure(user, now)
src/routes/user/
├── post-users.ts      POST /users
├── post-sessions.ts   POST /sessions
└── get-me.ts          GET /users/me
src/infra/user-repo.ts Prisma 实现，暴露 findByEmail / insert / updateLoginState / findById
```

## 接口设计

| 接口 | 输入 | 输出 | 错误码 | 权限 |
| --- | --- | --- | --- | --- |
| `POST /users` | `{ email, password }` | 201 `{ id, email, role }` | `EMAIL_TAKEN`、`WEAK_PASSWORD`、`INVALID_REQUEST` | 游客 |
| `POST /sessions` | `{ email, password }` | 200 `{ accessToken, refreshToken, expiresIn }` | `INVALID_CREDENTIALS`、`ACCOUNT_LOCKED`、`FORBIDDEN` | 游客 |
| `GET /users/me` | 无（取 token claim） | 200 `{ id, email, role }` | `UNAUTHORIZED`、`FORBIDDEN` | 已登录 |

## 数据与模型

- `users(id uuid pk, email text not null, password_hash text not null, role text not null default 'consumer', status text not null default 'active', failed_login_count int not null default 0, locked_until timestamptz null, created_at, updated_at)`
- 索引与约束：唯一索引 `lower(email)`；`role ∈ {consumer, operator}`；`status ∈ {active, disabled}`。
- 状态流转：`active ⇄ locked`（`locked` 由 `locked_until > now` 表示，非独立状态字段）→ `disabled`（仅人工）。

## 关键流程

**注册（UM-001）**

1. 校验字段与密码策略（`password-policy.checkPassword`）。
2. `email` trim + lowercase 后 `findByEmail`，命中 → `EMAIL_TAKEN`。
3. `hashPassword`（bcrypt cost=12）→ `insert`；唯一索引冲突（并发注册）同样映射为 `EMAIL_TAKEN`。
4. 写审计 `user.registered`，返回视图。

**登录（UM-002）**

1. `findByEmail(lower(email))`：不存在 → 立即执行一次 `verifyPassword` 以对齐耗时，返回 `INVALID_CREDENTIALS`。
2. `isLocked(user, now)` 为真 → `ACCOUNT_LOCKED` + `retryAfterSeconds`（**先于密码校验**，避免通过错误密码探测锁定状态变化）。
3. `verifyPassword` 失败 → `registerFailure`（计数 +1，达 5 置 `lockedUntil`），返回 `INVALID_CREDENTIALS` 或 `ACCOUNT_LOCKED`。
4. 成功 → 计数清零、签发令牌（access 15min / refresh 7d，refresh 落库可吊销）。
5. 审计 `user.login` / `user.locked`。

## 与需求 / 业务规则的对应

| 需求编号 | 设计落点 | 业务规则编号 |
| --- | --- | --- |
| UM-001 | `register.ts` + `password-policy.ts` + `users` 唯一索引 | BR-001、BR-002 |
| UM-002 | `login.ts` + `lock-policy.ts` + `updateLoginState` | BR-003、BR-004 |
| UM-003 | `get-profile.ts` + `GET /users/me` | BR-009 |

## 异常、安全与兼容

- 失败与重试：注册遇唯一冲突按 `EMAIL_TAKEN` 返回，不做自动重试；登录不重试。
- 认证授权（见 `docs/decisions/ADR-002-authentication.md`）：JWT claim 含 `sub`、`role`；`GET /users/me` 额外查库确认 `status = active`，覆盖令牌有效期内被禁用的 15 分钟窗口。
- 数据迁移与向后兼容：新增 `refresh_tokens` 表用于吊销；`users` 表字段只增不减。

## 测试策略

- 单元：`password-policy`（长度、字符集、边界 7/8/64/65）、`lock-policy`（4 次不锁、5 次锁、到期解锁，用可控时钟）。
- 集成：注册并发同邮箱（两请求并发只成功一个）、登录失败计数落库、锁定后正确密码拒绝、`GET /users/me` 禁用账号返回 `FORBIDDEN`。
- 端到端：注册 → 登录 → 访问 `/users/me`。

## 实施任务

见 `tasks.md`。

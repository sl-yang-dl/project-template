# 用户管理 — 实施任务（tasks）

> 状态：示例内容（示例业务：小型电商下单系统）。任务状态在实施阶段更新。
> 依据：`spec.md`（需求）、`design.md`（设计）

## 任务拆分原则

- 每个任务可独立提交、独立验证，并标注关联的需求编号。
- 实现与测试在同一任务内完成。

## 任务列表

| 编号 | 任务 | 关联需求 | 依赖 | 状态 |
| --- | --- | --- | --- | --- |
| T-UM-001 | 建表与仓储：`users`、`refresh_tokens` 表 + `user-repo` | UM-001 | 无 | 待开始 |
| T-UM-002 | 密码策略与哈希（`password-policy`） | UM-001 | T-UM-001 | 待开始 |
| T-UM-003 | 注册用例与 `POST /users` | UM-001 | T-UM-002 | 待开始 |
| T-UM-004 | 锁定策略（`lock-policy`） | UM-002 | T-UM-001 | 待开始 |
| T-UM-005 | 登录用例、令牌签发与 `POST /sessions` | UM-002 | T-UM-003、T-UM-004 | 待开始 |
| T-UM-006 | 鉴权中间件与 `GET /users/me` | UM-003 | T-UM-005 | 待开始 |

## 任务详情

### T-UM-001 建表与仓储
- 范围：`prisma/schema.prisma`、`prisma/migrations/`、`src/infra/user-repo.ts`
- 实现要点：`lower(email)` 唯一索引；`role`、`status` 用枚举约束；仓储只暴露 `findByEmail`、`insert`、`findById`、`updateLoginState`。
- 测试要点：唯一索引冲突抛出可识别的 `P2002`（集成）；`updateLoginState` 只更新计数字段。
- DoD：迁移可在空库执行；仓储方法均有集成测试。

### T-UM-002 密码策略与哈希
- 范围：`src/modules/user/password-policy.ts`
- 实现要点：长度 8～64，至少一字母一数字；bcrypt cost=12（异步）；`checkPassword` 返回具体失败原因供上层映射错误码。
- 测试要点：7/8/64/65 位边界、纯数字、纯字母、含符号；哈希结果不可逆（同一明文两次哈希不同）。
- DoD：分支覆盖率 ≥ 85%，对应 AC-UM-002。

### T-UM-003 注册用例与接口
- 范围：`src/modules/user/register.ts`、`src/routes/user/post-users.ts`
- 实现要点：小写化判重；并发唯一冲突映射 `EMAIL_TAKEN`；不返回密码哈希。
- 测试要点：AC-UM-001、AC-UM-002、AC-UM-006；并发注册集成用例。
- DoD：错误码与 `design.md` 接口表一致。

### T-UM-004 锁定策略
- 范围：`src/modules/user/lock-policy.ts`
- 实现要点：纯函数，时间由参数注入；阈值 5 次 / 15 分钟为命名常量。
- 测试要点：AC-UM-003、AC-UM-004（可控时钟推进到期）。
- DoD：不依赖真实时间，可稳定复现。

### T-UM-005 登录用例与令牌
- 范围：`src/modules/user/login.ts`、`src/routes/user/post-sessions.ts`、`src/infra/token.ts`
- 实现要点：不暴露账号存在性；锁定判断先于密码校验；refresh 令牌落库可吊销。
- 测试要点：AC-UM-003、AC-UM-004、AC-UM-005；账号不存在与密码错误的响应耗时与错误码一致。
- DoD：令牌不含密码或哈希相关内容。

### T-UM-006 鉴权中间件与 `/users/me`
- 范围：`src/routes/middleware/auth.ts`、`src/modules/user/get-profile.ts`、`src/routes/user/get-me.ts`
- 实现要点：解析并校验 token，查库确认 `status = active`；`request.user` 只含 `id`、`role`。
- 测试要点：AC-UM-005；过期令牌 → 401；禁用账号 → 403。
- DoD：其他功能模块可直接复用该中间件。

## 验收与交付

- [ ] `spec.md` 验收标准 AC-UM-001～006 逐条通过
- [ ] 相关 ADR 已补齐（ADR-002 已接受，无新增决策）
- [ ] 覆盖率达标：`src/modules/user/**` 分支 ≥ 85%

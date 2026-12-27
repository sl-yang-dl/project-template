# 系统架构

> 状态：示例内容（示例业务：小型电商下单系统）。

## 架构目标与约束

- 目标：
  - 单体优先：3 人团队维护，一个可执行进程 + 一个数据库，不做微服务。
  - 领域逻辑与传输层分离，领域层可脱离 HTTP 与数据库单测。
  - 状态机集中在一处实现，接口层不得自行判断状态合法性。
- 约束：
  - 语言与运行时见 `docs/standards/coding-standards.md`（Node 20 + TypeScript）。
  - 单实例部署，靠数据库唯一约束与事务保证一致性，不引入消息队列。
- 关键假设：日订单量 < 1000；商品目录服务故障时返回可售性未知并拒绝下单，而非降级放行。

## 总体结构

```text
HTTP (Fastify)  ──►  routes/ 接口层（校验、鉴权、错误码映射）
                       │
                       ▼
                    modules/
                    ├─ user/   注册、登录、锁定（领域规则 BR-001~004）
                    └─ order/  下单、查询、状态机（BR-005~011）
                       │
                       ▼
                    infra/  仓储（Prisma）、商品目录客户端、审计日志
                       │
                       ▼
                    PostgreSQL
```

依赖方向单向向下：`routes → modules → infra`，禁止反向引用与跨模块直接访问他模块仓储。

## 模块划分与职责

| 模块 | 职责 | 对外接口 | 依赖 |
| --- | --- | --- | --- |
| `routes/user` | 注册、登录、查询本人资料 | `POST /users`、`POST /sessions`、`GET /users/me` | user 模块 |
| `routes/order` | 创建订单、查询订单、状态变更 | `POST /orders`、`GET /orders`、`GET /orders/:id`、`POST /orders/:id/transitions` | order 模块 |
| `modules/user` | 账号领域规则、密码哈希、锁定策略 | `register`、`login`、`getProfile` | infra/userRepo |
| `modules/order` | 下单、幂等、金额计算、状态机 | `createOrder`、`listOrders`、`transition` | infra/orderRepo、infra/catalogClient、infra/auditLog |
| `infra` | 数据库访问、外部调用封装、审计落盘 | 仓储接口 | Prisma、商品目录服务 |

## 关键流程

**下单（POST /orders）**

1. 校验请求体与 `idempotencyKey`（缺失即 `INVALID_REQUEST`）。
2. 以 `(userId, idempotencyKey)` 查已有订单：命中则直接返回，结束（BR-006）。
3. 调商品目录取各 SKU 当前状态；任一不可售 → `SKU_UNAVAILABLE`，不落库（BR-007）。
4. 计算金额并生成订单行快照（BR-005）。
5. 单事务内写 orders + order_items + audit_logs；唯一约束冲突说明并发重试，按步骤 2 返回原订单。
6. 返回 201 与订单视图。

**状态变更（POST /orders/:id/transitions）**

1. 鉴权：顾客只能取消自己的待支付订单，运营可执行其余转换（BR-009）。
2. 读当前状态 → 状态机校验目标转换（BR-008），非法即 `INVALID_TRANSITION`。
3. 事务内更新 status 与对应时间戳 + 写审计（BR-011）。
4. 并发下用 `UPDATE ... WHERE status = <期望旧状态>` 做乐观校验，影响行数为 0 视为状态已变，重读后重判。

## 数据设计

- 存储选型：PostgreSQL 16，见 `docs/decisions/ADR-001-database.md`。
- 主要实体与关系：
  - `users(id, email, password_hash, role, status, failed_login_count, locked_until)`，唯一索引 `lower(email)`
  - `orders(id, user_id, status, total_amount, idempotency_key, created_at, paid_at, shipped_at, completed_at, canceled_at)`，唯一索引 `(user_id, idempotency_key)`
  - `order_items(id, order_id, sku_code, sku_name_snapshot, unit_price_snapshot, quantity)`
  - `audit_logs(id, actor_id, action, target_type, target_id, payload_json, created_at)`
- 数据一致性与事务边界：下单与状态变更各自单事务；金额以「分」为单位存整数，避免浮点误差。

## 横切关注点

- 认证与授权：JWT（15 分钟）+ 刷新令牌，见 `docs/decisions/ADR-002-authentication.md`；角色在 token claim 内，接口层统一校验。
- 日志、监控与告警：pino 结构化日志，请求带 `requestId`；审计单独落库，不与运行日志混用。
- 配置与密钥管理：环境变量注入，启动时校验必需项，缺失即拒绝启动。
- 错误码与异常处理：领域异常 → 统一错误码（`EMAIL_TAKEN` / `WEAK_PASSWORD` / `ACCOUNT_LOCKED` / `SKU_UNAVAILABLE` / `INVALID_TRANSITION` / `FORBIDDEN` / `INVALID_REQUEST`），HTTP 映射集中在错误中间件。

## 非功能性要求

- 性能 / 容量：P95 < 300ms（不含商品目录调用），单实例支撑 50 QPS。
- 可用性与容灾：单实例 + 每日备份；商品目录不可用时下单失败而非降级放行。
- 安全与合规：密码 bcrypt(cost=12)；登录接口按 IP 限流；审计日志保留 180 天。

## 对应源码位置

| 架构元素 | `src/` 路径 |
| --- | --- |
| HTTP 入口与路由 | `src/routes/` |
| 领域模块 | `src/modules/user/`、`src/modules/order/` |
| 仓储与外部适配 | `src/infra/` |
| 共享类型与错误码 | `src/shared/` |
| 数据库 schema | `prisma/schema.prisma` |

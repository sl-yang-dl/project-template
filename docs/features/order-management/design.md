# 订单管理 — 技术设计（design）

> 状态：示例内容（示例业务：小型电商下单系统）。
> 依据：`spec.md`；约束：`docs/architecture/system-architecture.md`、`docs/standards/`、`docs/decisions/ADR-001-database.md`

## 设计目标与取舍

- 目标：幂等与状态机是两个最易出错的点，各自收敛到单独的模块，接口层不得自行判断。
- 备选方案与选择理由：
  - 幂等实现用「先查再插」→ 不足：并发下两请求都能查到"无"，仍会重复。改为**唯一索引 `(user_id, idempotency_key)` 兜底**，捕获 `P2002` 后回查并返回原订单。
  - 状态机写成 if/else 散在路由里 → 否决：难以测试。改为**显式转换表** `TRANSITIONS`，集中一处。
  - 分布式锁 → 否决：单实例 + 乐观更新足够，引入锁组件与架构约束冲突。
- 已知限制：幂等键只保留 7 天（可通过定时任务清理），超期重试会被当作新订单；由客户端在 24 小时内完成重试的约定覆盖。

## 结构

```text
src/modules/order/
├── create-order.ts        createOrder(user, dto) -> OrderView
├── list-orders.ts         listOrders(user, { cursor, limit })
├── get-order.ts           getOrder(user, orderId)
├── transition.ts          transition(actor, orderId, { to, reason })
├── state-machine.ts       TRANSITIONS 转换表 + assertTransition(from, to)
└── money.ts               sumItems(items) -> totalAmount（分为单位）
src/routes/order/
├── post-orders.ts         POST /orders
├── get-orders.ts          GET /orders
├── get-order.ts           GET /orders/:id
└── post-transition.ts     POST /orders/:id/transitions
src/infra/
├── order-repo.ts          createWithItems / findByIdempotencyKey / findById / listByUser / updateStatus
├── catalog-client.ts      商品目录：getSkus(codes) -> [{ code, name, price, available }]
├── audit-log.ts           audit(actorId, action, target, payload)
└── jobs/cancel-expired.ts 每分钟扫描超时未支付订单
```

## 接口设计

| 接口 | 输入 | 输出 | 错误码 | 权限 |
| --- | --- | --- | --- | --- |
| `POST /orders` | `{ idempotencyKey, items[] }` | 201/200 订单视图 | `INVALID_REQUEST`、`SKU_UNAVAILABLE`、`FORBIDDEN` | consumer |
| `GET /orders` | `cursor`、`limit` | 200 `{ items, nextCursor }` | `INVALID_REQUEST`、`UNAUTHORIZED` | consumer、operator |
| `GET /orders/:id` | 路径参数 | 200 订单视图 | `NOT_FOUND`、`FORBIDDEN` | 本人或 operator |
| `POST /orders/:id/transitions` | `{ to, reason? }` | 200 订单视图 | `INVALID_TRANSITION`、`FORBIDDEN`、`NOT_FOUND` | 见 BR-009 |

## 数据与模型

- `orders(id uuid pk, user_id uuid fk, status text, total_amount int, idempotency_key text, created_at, paid_at, shipped_at, completed_at, canceled_at)`；唯一索引 `(user_id, idempotency_key)`；索引 `(user_id, created_at desc)`。
- `order_items(id, order_id fk on delete restrict, sku_code, sku_name_snapshot, unit_price_snapshot int, quantity int)`；`check (quantity between 1 and 99)`。
- 状态流转（允许的转换，集中定义在 `state-machine.ts`）：

```text
PENDING_PAYMENT → PAID | CANCELED
PAID            → SHIPPED | REFUNDED
SHIPPED         → COMPLETED
COMPLETED / CANCELED / REFUNDED → （终态，无出边）
禁止：PENDING_PAYMENT→SHIPPED、PAID→CANCELED、任何终态出边
```

## 关键流程

**下单（OM-001）**

1. 校验 `items` 数量与幂等键格式；运营账号直接 `FORBIDDEN`。
2. `findByIdempotencyKey(userId, key)` 命中 → 返回 200 原订单。
3. `catalogClient.getSkus(codes)`：任一 `available = false` 或调用失败 → `SKU_UNAVAILABLE`。
4. `money.sumItems` 计算总额并组装订单行快照。
5. 事务：`orders` + `order_items` + `audit_logs(order.created)`；捕获 `P2002` → 回查幂等键并返回原订单（并发安全）。
6. 返回 201。

**状态变更（OM-003）**

1. `findById` → 不存在 `NOT_FOUND`；按 BR-009 判权限。
2. `assertTransition(current, to)` → 不合法 `INVALID_TRANSITION`。
3. `updateStatus(orderId, from: current, to, timestamps)`，SQL 条件含 `status = current`；影响行数 0 → 重读后重判，仍不合法则 409。
4. 成功写 `audit_logs(order.transitioned, { from, to, reason })`；事务内提交。

**超时取消（后台）**

`cancel-expired` 每分钟执行：`UPDATE orders SET status='CANCELED', canceled_at=now() WHERE status='PENDING_PAYMENT' AND created_at < now() - interval '30 min'`，对每张受影响订单写审计（actor 为 `system`）。

## 与需求 / 业务规则的对应

| 需求编号 | 设计落点 | 业务规则编号 |
| --- | --- | --- |
| OM-001 | `create-order.ts`、`money.ts`、`order-repo.createWithItems`、唯一索引 | BR-005、BR-006、BR-007 |
| OM-002 | `list-orders.ts`、`get-order.ts`、`listByUser` 索引 | BR-009、BR-010 |
| OM-003 | `transition.ts`、`state-machine.ts`、`updateStatus` 乐观校验、`audit-log` | BR-008、BR-011 |

## 异常、安全与兼容

- 失败、重试与补偿：客户端可安全重试下单（幂等键）；状态变更不自动重试，由运营重试确认。
- 事务边界与一致性：下单与状态变更各自单事务；审计写入与状态变更同事务，避免"改了没记"。
- 数据迁移与向后兼容：新增状态需同时更新 `state-machine.ts`、`domain.md` 状态图与前端；状态枚举变更视为破坏性变更。

## 测试策略

- 单元：`money`（精度、数量边界）、`state-machine`（全部合法/非法转换矩阵，含终态）。
- 集成：AC-OM-002/003 幂等并发、AC-OM-004 不可售整单失败、AC-OM-005 越权、AC-OM-008 审计落库、AC-OM-009 超时取消（可控时钟）。
- 端到端：登录 → 下单 → 运营推进到已完成，全程可用同一订单查询到状态变化。

## 实施任务

见 `tasks.md`。

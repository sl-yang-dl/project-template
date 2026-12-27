# 订单管理 — 实施任务（tasks）

> 状态：示例内容（示例业务：小型电商下单系统）。任务状态在实施阶段更新。
> 依据：`spec.md`（需求）、`design.md`（设计）

## 任务拆分原则

- 每个任务可独立提交、独立验证，并标注关联的需求编号。
- 实现与测试在同一任务内完成。

## 任务列表

| 编号 | 任务 | 关联需求 | 依赖 | 状态 |
| --- | --- | --- | --- | --- |
| T-OM-001 | 建表与仓储：`orders`、`order_items` + `order-repo` | OM-001 | T-UM-001 | 待开始 |
| T-OM-002 | 金额计算与状态机（`money`、`state-machine`） | OM-001、OM-003 | T-OM-001 | 待开始 |
| T-OM-003 | 商品目录客户端与可售性校验 | OM-001 | T-OM-001 | 待开始 |
| T-OM-004 | 创建订单用例与 `POST /orders`（含幂等） | OM-001 | T-OM-002、T-OM-003 | 待开始 |
| T-OM-005 | 订单查询（列表 + 详情）与权限过滤 | OM-002 | T-OM-004、T-UM-006 | 待开始 |
| T-OM-006 | 状态变更用例与 `POST /orders/:id/transitions` | OM-003 | T-OM-002、T-OM-005 | 待开始 |
| T-OM-007 | 超时取消后台任务 | OM-003 | T-OM-006 | 待开始 |
| T-OM-008 | 端到端主流程用例 | OM-001～003 | 全部 | 待开始 |

## 任务详情

### T-OM-001 建表与仓储
- 范围：`prisma/schema.prisma`、`src/infra/order-repo.ts`
- 实现要点：`(user_id, idempotency_key)` 唯一索引；订单与订单行同事务写入；`updateStatus` 带 `status = 期望旧状态` 条件并返回影响行数。
- 测试要点：唯一索引冲突抛 `P2002`；`updateStatus` 在状态已变时返回 0 行。
- DoD：迁移可执行；仓储方法集成测试通过。

### T-OM-002 金额与状态机
- 范围：`src/modules/order/money.ts`、`state-machine.ts`
- 实现要点：金额为整数分；`TRANSITIONS` 显式表；`assertTransition` 抛 `INVALID_TRANSITION`。
- 测试要点：状态矩阵全覆盖（合法 7 条转换 + 全部非法组合）；终态无出边；数量 1/99/100 边界。
- DoD：分支覆盖率 ≥ 85%；对应 AC-OM-006、AC-OM-007。

### T-OM-003 商品目录客户端
- 范围：`src/infra/catalog-client.ts`
- 实现要点：批量取 SKU；超时 2s；不可用视为不可售。
- 测试要点：可售/不可售/超时/部分缺失四种情况（HTTP stub）。
- DoD：不依赖真实第三方服务。

### T-OM-004 创建订单
- 范围：`src/modules/order/create-order.ts`、`src/routes/order/post-orders.ts`
- 实现要点：先查幂等键、唯一冲突兜底回查；不可售整单失败；运营账号 `FORBIDDEN`。
- 测试要点：AC-OM-001～004；并发同幂等键集成用例。
- DoD：错误码与接口表一致。

### T-OM-005 订单查询
- 范围：`src/modules/order/list-orders.ts`、`get-order.ts`、对应路由
- 实现要点：游标分页（`created_at` + `id`）；越权 `FORBIDDEN` 且不返回字段。
- 测试要点：AC-OM-005；运营可查全部；limit 上限 50。
- DoD：列表查询命中 `(user_id, created_at desc)` 索引。

### T-OM-006 状态变更
- 范围：`src/modules/order/transition.ts`、`src/routes/order/post-transition.ts`
- 实现要点：权限判定、状态机校验、乐观更新重判、审计同事务。
- 测试要点：AC-OM-006～008；并发双请求只有一次成功。
- DoD：审计记录含 from/to/actor/reason。

### T-OM-007 超时取消任务
- 范围：`src/infra/jobs/cancel-expired.ts`
- 实现要点：每分钟一次；批量更新并逐单写审计（actor = system）；可注入时钟。
- 测试要点：AC-OM-009；29 分钟不取消、31 分钟取消；已支付订单不受影响。
- DoD：任务幂等，重复执行不重复取消已取消订单。

### T-OM-008 端到端主流程
- 范围：`test/e2e/order-flow.test.ts`
- 实现要点：注册 → 登录 → 下单 → 运营标记已支付 → 发货 → 完成，逐步断言状态。
- 测试要点：主流程一次跑通；中途越级转换被拒绝。
- DoD：AC-OM-001～009 全部有对应自动化用例。

## 验收与交付

- [ ] `spec.md` 验收标准 AC-OM-001～009 逐条通过
- [ ] `docs/project/domain.md` 状态图与 `state-machine.ts` 一致
- [ ] 覆盖率达标：`src/modules/order/**` 分支 ≥ 85%

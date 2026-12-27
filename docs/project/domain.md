# 业务领域与业务规则

> 状态：示例内容（示例业务：小型电商下单系统）。

## 领域边界

本系统的业务领域是**下单与履约**：从顾客发起一次下单意图，到订单被完成或取消的全过程。

边界之外（本系统只读或只记录结论）：

- **商品与定价**属于商品目录领域，本系统只在下单瞬间取快照。
- **资金流**属于支付领域，本系统只记录「运营确认收款」这一事实。
- **配送**属于物流领域，本系统只记录发货与完成的时间点。

## 核心概念 / 领域模型

| 概念 | 定义 | 关键属性 | 生命周期 |
| --- | --- | --- | --- |
| User | 系统账号，可为顾客或运营 | id、email（唯一）、passwordHash、role、status、failedLoginCount、lockedUntil | 注册 → 启用 ⇄ 锁定 → 禁用 |
| Order | 一次下单意图的履约单位 | id、userId、status、totalAmount、idempotencyKey、createdAt、paidAt、shippedAt、completedAt、canceledAt | 创建 → 待支付 → 已支付 → 已发货 → 已完成；待支付可取消 |
| OrderItem | 订单中的单个 SKU 行 | id、orderId、skuCode、skuNameSnapshot、unitPriceSnapshot、quantity | 随订单创建写入，之后不可改 |
| AuditLog | 关键动作留痕 | id、actorId、action、targetType、targetId、payload、createdAt | 追加写，不修改 |

关系：User 1—N Order；Order 1—N OrderItem；AuditLog 多态关联到 Order / User。

## 业务规则

> 编号便于在 spec / design / 测试中引用，例如 `BR-001`。

| 编号 | 规则描述 | 触发条件 | 违反时处理 |
| --- | --- | --- | --- |
| BR-001 | 同一邮箱只能注册一个账号，邮箱不区分大小写 | 注册 | 返回 `EMAIL_TAKEN`，不落库 |
| BR-002 | 密码长度 8～64，且至少含一个字母与一个数字；只存 bcrypt 哈希 | 注册、改密 | 返回 `WEAK_PASSWORD` |
| BR-003 | 连续 5 次密码错误后锁定账号 15 分钟，锁定期间正确密码也不放行 | 登录 | 返回 `ACCOUNT_LOCKED` 并带剩余秒数 |
| BR-004 | 登录成功后失败计数清零 | 登录成功 | — |
| BR-005 | 订单金额 = Σ(单价快照 × 数量)，下单时一次性确定，之后不重算 | 下单 | — |
| BR-006 | 下单必须带幂等键；同一用户同一幂等键只产生一张订单，重复请求返回原订单 | 下单 | 返回原订单，不新建 |
| BR-007 | 下单时 SKU 必须可售；不可售则整单失败，不允许部分成功 | 下单 | 返回 `SKU_UNAVAILABLE`，不落库 |
| BR-008 | 订单状态只允许按状态机转换，见下节；越级或回退一律拒绝 | 任意状态变更 | 返回 `INVALID_TRANSITION` 并留痕 |
| BR-009 | 顾客只能读写自己的订单；运营可读写全部订单，但不能代替顾客下单 | 读写订单 | 返回 `FORBIDDEN` |
| BR-010 | 订单一旦离开「待支付」，金额与订单行永久不可变 | 改单 | 无改单接口，仅有状态变更接口 |
| BR-011 | 状态变更必须记录操作者与时间，写入 AuditLog | 状态变更 | 缺少审计信息时拒绝变更 |

## 状态流转

```text
[创建] → 待支付(PENDING_PAYMENT)
             ├── 运营确认收款 → 已支付(PAID)
             │        ├── 运营标记发货 → 已发货(SHIPPED) → 运营标记完成 → 已完成(COMPLETED)
             │        └── 运营确认退款 → 已退款(REFUNDED)
             └── 顾客取消 / 超时 30 分钟未支付 → 已取消(CANCELED)

禁止：PENDING_PAYMENT → SHIPPED；PAID → CANCELED；COMPLETED / CANCELED / REFUNDED 为终态，不可再变
超时取消由后台任务每分钟扫描触发
```

## 不变量与约束

- 数据一致性：订单金额与订单行之和恒等（下单时校验，之后不可变）。
- 权限与合规：密码哈希与邮箱外的个人信息仅本人与运营可见；审计日志只追加。
- 其他：`idempotencyKey` 在单个用户范围内唯一；订单号对顾客可见，内部 id 不外泄。

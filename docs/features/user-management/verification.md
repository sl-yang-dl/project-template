# 用户管理 — 验证记录（verification）

> 状态：示例内容（示例业务：小型电商下单系统）。示例工程不含实现，故结果列均为「待验证」——本文件示范格式，不是实施记录。

## 验收结果

| AC | 验证方式 | 结果 | 备注 |
| --- | --- | --- | --- |
| AC-UM-001 | `register.test.ts`：同一邮箱大小写不同注册两次 | 待验证 | 断言 `EMAIL_TAKEN` 且库中一条 |
| AC-UM-002 | `password-policy.test.ts`：`1234567a` 与 `12345678` | 待验证 | 断言 `WEAK_PASSWORD` 且不落库 |
| AC-UM-003 | `login.test.ts`：连错 5 次后正确密码 | 待验证 | 断言 `ACCOUNT_LOCKED`、`retryAfterSeconds ≤ 900` |
| AC-UM-004 | `login.test.ts`：锁定到期后成功登录 | 待验证 | 断言 `failedLoginCount` 归零 |
| AC-UM-005 | `me.test.ts`：登录拿 token 访问 `GET /users/me` | 待验证 | 断言返回本人 email |
| AC-UM-006 | 全局断言：响应与日志扫描 | 待验证 | 不出现密码明文或哈希 |

## 偏差回流记录

| 偏差 | 现象 | 回流目标节点 | 状态 |
| --- | --- | --- | --- |
| - | - | - | - |

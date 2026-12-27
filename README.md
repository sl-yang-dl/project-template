# project-template

文档驱动的项目脚手架模板：`docs/` 回答"项目是什么、怎么设计、遵循什么规范、每个功能怎么做、为什么这样决策"，`src/` 存放实现代码。

## 目录结构

```
project/
├── README.md                            # 项目入口与目录说明
├── AGENTS.md                            # AI Agent / 协作者工作约定
├── docs/
│   ├── project/                         # 项目是什么
│   │   ├── overview.md                  # 项目概述
│   │   └── domain.md                    # 业务领域与业务规则
│   ├── architecture/                    # 系统怎么设计
│   │   └── system-architecture.md       # 系统架构
│   ├── standards/                       # 开发必须遵循什么规范
│   │   ├── coding-standards.md          # 编码规范
│   │   └── testing-standards.md         # 测试规范
│   ├── features/                        # 每个功能的独立定义
│   │   ├── user-management/
│   │   │   ├── spec.md                  # 功能需求
│   │   │   ├── design.md                # 功能技术设计
│   │   │   └── tasks.md                 # 实施任务
│   │   └── order-management/
│   │       ├── spec.md
│   │       ├── design.md
│   │       └── tasks.md
│   └── decisions/                       # 重要技术决策
│       ├── ADR-001-database.md
│       └── ADR-002-authentication.md
└── src/                                 # 源代码
```

## 使用方式

1. 先读 `docs/project/overview.md` 和 `docs/project/domain.md`，明确项目边界与业务规则。
2. 读 `docs/architecture/system-architecture.md` 与 `docs/standards/`，了解设计与约束。
3. 新增功能时，在 `docs/features/<feature-name>/` 下按 `spec.md → design.md → tasks.md` 顺序补齐文档。
4. 重要技术决策在 `docs/decisions/` 新增 ADR（编号递增）。
5. 实现代码写入 `src/`，并与对应功能文档保持一致。

> 当前所有文档为模板占位内容，标记为"待补充"，使用前请替换为项目实际内容。

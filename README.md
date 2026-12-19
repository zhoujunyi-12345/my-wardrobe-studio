# 衣间 · 我的衣柜

一个本地优先、AI 驱动的私人衣橱与穿搭决策桌面应用。它不只是记录“有什么衣服”，而是把 **衣物档案 → 洗护状态 → 场景/天气搭配 → 真实穿着记录 → 断舍离复盘 → 备份恢复** 串成完整闭环。

![我的衣柜](docs/screenshots/01-wardrobe.png)

## 课程要求对齐

《数智编程技术基础及应用》个人标志性成果指南明确要求“可安装桌面应用或 APK、本地数据库、核心 AI、三轮迭代、空状态和错误提示”。因此本项目最终形态是 **Electron 桌面应用**，而不是只交一个网页：

| 课程要求 | 本项目落实 |
|---|---|
| 可安装桌面应用 | Electron 桌面端，已生成 macOS ARM64 DMG 与 ZIP |
| 本地数据库、不少于 3 张表 | SQLite：`clothes`、`outfits`、`outfit_clothes`，另有 `ai_recommendations` 与 `settings` 支撑闭环 |
| 不少于 3 个功能模块 | 我的衣柜、穿搭搭配、洗衣待办、断舍离、备份恢复、设置与云备份 |
| AI 是核心流程 | DeepSeek 根据真实干净衣物库存生成 2–3 套造型、解释理由、允许保存为搭配；断开 AI 后核心差异化决策能力消失 |
| 多界面、空状态、错误提示 | 四个主页面 + AI/设置/表单/确认/导入预览弹窗，全部具备空、加载、成功、失败反馈 |
| 至少三轮迭代 | 见 [迭代记录](docs/迭代记录.md) 与本仓库真实 Git 提交 |
| 首次使用引导 | 空衣橱可一键载入 12 件示例衣物和 2 套搭配 |
| 失败场景 | AI 无密钥、鉴权失败、限额、超时、断网、无效 JSON、无效备份均有明确提示 |
| 文档 | [设计说明](docs/设计说明.md)、[AI 使用说明](docs/AI使用说明.md)、[测试与完成度](docs/测试清单.md)、[演示脚本](docs/演示视频脚本.md)、[安装与验证](docs/安装与验证记录.md) |

## 核心功能

### 我的衣柜

- 新增、编辑、删除衣物；字段包含名称、分类、颜色、价格、购买日期、穿着次数、上次穿着日期、是否待洗、备注与可选照片。
- 按关键词搜索，按分类与洗护状态筛选。
- 卡片直接展示穿着次数、单次穿着成本与洗护状态。
- “今天穿了”会真实更新穿着次数和上次穿着日期，并可顺手加入待洗。
- 删除被搭配引用的衣物前明确提示影响，关联记录保持数据库一致性。

### 洗衣待办

- 衣柜中标记待洗的衣物自动同步到待办页。
- 统计待洗、清洗中与干净可穿数量。
- 支持“标记待洗 → 开始清洗 → 洗完了”状态流转。
- 清洗完成后自动恢复为可穿，重新进入 AI 候选池。

### 穿搭搭配与 AI 智搭

- 手动多选真实衣物创建、编辑和删除搭配。
- 按场景、天气筛选已保存搭配。
- “随机一套”优先从符合筛选的已保存搭配中抽取，也可从干净衣物中现场组合。
- “AI 智搭”读取场景、天气、体感温度、风格偏好和补充要求，只把干净衣物清单交给 DeepSeek。
- 主进程校验模型返回：剔除虚构 ID、重复 ID、待洗衣物；若没有有效组合则返回清晰错误。
- 采纳 AI 提案后写入 `outfits`、`outfit_clothes`，并把 AI 日志关联到对应搭配。
- “今天穿这套”会同时更新整套衣物的穿着次数，可选择整套标记待洗。

### 断舍离

- 自动统计衣物总数、总花费、累计穿着次数和平均单次成本。
- 自动筛选超过 365 天未穿的衣物；从未穿过的衣物按购买日期判断。
- 可让 AI 结合闲置时间、价格、穿着次数和备注生成整理建议；建议引用的衣物 ID 同样经过本地校验。

### 备份、云备份与设置

- 导出完整 JSON 备份，包含衣物、搭配、关联、图片与 AI 日志。
- 导入前校验结构、字段、重复 ID 与多对多关联，展示预览后再由用户确认覆盖恢复。
- Supabase 是可选手动云备份：提供 4 张业务表、RLS 权限和事务型 RPC 脚本；不影响离线使用。
- DeepSeek Key 使用 Electron `safeStorage` 在本机加密保存，页面永远拿不到已保存的明文。
- 设置页提供连接测试、Supabase Email 登录、上云与云端恢复预览。

![穿搭搭配](docs/screenshots/02-outfits.png)

## 安装与运行

### 直接安装（macOS ARM64）

安装包位于：

```text
release/我的衣柜-1.0.0-arm64.dmg
release/我的衣柜-1.0.0-arm64.zip
```

打开 DMG，将“我的衣柜.app”拖入“应用程序”。当前为未公证的课程本地构建，首次打开若被 macOS 拦截，请右键应用选择“打开”，或在终端执行：

```bash
xattr -dr com.apple.quarantine "/Applications/我的衣柜.app"
```

DMG SHA-256：

```text
75507caf9110dbb7d46b3ffda732cc05c9397bab66aa26db792a24f344903c8d
```

### 源码环境

要求 Node.js 22.12+、pnpm 11+。

```bash
pnpm install
pnpm dev          # 开发模式
pnpm typecheck    # TypeScript 检查
pnpm test         # 自动化测试
pnpm build        # 构建 Electron 主进程、预加载与 React 页面
pnpm package      # 生成 macOS DMG 与 ZIP
```

`pnpm install` 完成后会自动检查并补齐 Electron 桌面运行时；官方地址不可用时，安装脚本会改用国内镜像重试。

## 配置 AI（DeepSeek）

1. 启动应用，点击左下角“设置与云备份”。
2. 进入“AI 顾问”，默认接口为 `https://api.deepseek.com`，模型为 `deepseek-chat`。
3. 填入自己的 DeepSeek API Key，点击“保存配置”，再点击“测试连接”。
4. 到“穿搭搭配”点击“AI 智搭”。

密钥不会出现在源码、备份或 Git 仓库中。AI 流程失败时保留已填写的表单，不会静默替换为假 AI 结果。

## 配置 Supabase 可选云备份

1. 在 Supabase 新建项目，打开 SQL Editor。
2. 完整执行 [`supabase/schema.sql`](supabase/schema.sql)。脚本会创建业务表、RLS 策略、云端备份元数据与两个 RPC。
3. 在 Authentication → Providers 中确认启用 Email 登录。
4. 在应用设置 → 云备份中填写 Project URL 与 **anon public key**，不要使用 `service_role` key。
5. 登录或注册后，可上传当前衣橱或在预览后恢复云端数据。

云端恢复与本地备份使用同一套校验流程，且先进入预览，不会按键即覆盖数据。

## 数据与安全

- 本地数据库：`app.getPath('userData')/wardrobe.sqlite`。
- SQLite 开启 `foreign_keys`、WAL 与 busy timeout。
- 删除衣物时，`outfit_clothes` 关联自动级联删除，AI 日志的已采纳搭配使用 `SET NULL`。
- 导入文件限制 50MB；校验通过后在一个 SQLite 事务中完成全量替换。
- Supabase 全部业务表启用 RLS，`auth.uid()` 隔离用户；RPC 使用 `security invoker`。
- 渲染进程启用 `contextIsolation`，禁用 `nodeIntegration`，只通过白名单 IPC 操作本地能力。
- 页面设置了 CSP，只允许自身脚本、本地/内嵌图片和必要的 Supabase 连接。

## 自动化测试

```bash
pnpm test
```

覆盖：

- 衣物 CRUD、洗护状态、穿着记录与整套穿着。
- 多对多搭配、删除关联与 JSON 导出/新库恢复。
- 超过一年未穿规则、成本统计和随机搭配排除待洗衣物。
- AI 返回校验：剔除虚构/待洗 ID；无有效结果时报错。
- 模拟 DeepSeek 接口：干净库存上下文、采纳关联、401、断网与断舍离建议校验。
- 备份结构、关联完整性与 AI 日志校验。

## 项目结构

```text
src/
  main/       Electron 主进程、SQLite、DeepSeek、Supabase RPC、文件对话框
  preload/    contextBridge 白名单 API
  renderer/   React 页面、组件、状态与暖色杂志感设计系统
  shared/     类型、领域规则、AI/备份校验
supabase/     RLS 与云备份 SQL
tests/        Vitest 自动化测试
docs/         设计、AI 说明、测试、迭代、演示脚本与作品截图
scripts/      品牌图标生成脚本
release/      已生成的 macOS 安装包与分发压缩包
```

## 已知边界

- 当前安装包为 macOS ARM64，未进行 Apple Developer 公证；Windows/Linux 已配置构建目标但需在对应系统上打包验证。
- 应用面向个人单机使用；Supabase 是手动云备份，不是实时多端同步。
- DeepSeek 建议依赖网络与个人 API 额度；没有 API Key 时应用其余功能仍可完整使用。
- 真实 DeepSeek 与真实 Supabase 项目需由使用者填入个人凭据后验收；仓库已用模拟接口验证 AI 协议与错误路径。
- 演示视频需要本人录制并出声讲解，脚本见 [`docs/演示视频脚本.md`](docs/演示视频脚本.md)。

## 课程文档索引

- [设计说明（八项设计）](docs/设计说明.md)
- [AI 使用说明](docs/AI使用说明.md)
- [测试清单与完成度对照表](docs/测试清单.md)
- [三轮迭代记录](docs/迭代记录.md)
- [安装与验证记录](docs/安装与验证记录.md)
- [3 分钟演示视频脚本](docs/演示视频脚本.md)
- [Word 作品说明文档](docs/我的衣柜-作品说明文档.docx)
- [PDF 作品说明文档](docs/我的衣柜-作品说明文档.pdf)


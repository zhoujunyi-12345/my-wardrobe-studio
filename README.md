# 衣间 · 我的衣柜

一个本地优先、AI 驱动的私人衣橱与穿搭决策桌面应用。它不只是记录“有什么衣服”，而是把 **衣物档案 → 洗护状态 → 场景/天气搭配 → 真实穿着记录 → 断舍离复盘 → 备份恢复** 串成完整闭环。

![我的衣柜](docs/screenshots/01-wardrobe.png)

## 课程要求对齐

《数智编程技术基础及应用》个人标志性成果指南明确要求“可安装桌面应用或 APK、本地数据库、核心 AI、三轮迭代、空状态和错误提示”。因此本项目最终形态是 **Electron 桌面应用**，而不是只交一个网页：

| 课程要求 | 本项目落实 |
|---|---|
| 可安装应用 | Electron 桌面端 + Capacitor Android/iOS 工程；已生成 macOS ARM64 DMG，并提供 Windows、Linux、Android、iOS 原生 CI 构建 |
| 本地数据库、不少于 3 张表 | SQLite：`clothes`、`outfits`、`outfit_clothes`，另有 `ai_recommendations` 与 `settings` 支撑闭环 |
| 不少于 3 个功能模块 | 我的衣柜、穿搭搭配、洗衣待办、断舍离、备份恢复、设置与云备份 |
| AI 是核心流程 | DeepSeek 根据真实干净衣物库存生成 2–3 套造型、解释理由、允许保存为搭配；断开 AI 后核心差异化决策能力消失 |
| 多界面、空状态、错误提示 | 四个主页面 + AI/设置/表单/确认/导入预览弹窗，全部具备空、加载、成功、失败反馈 |
| 至少三轮迭代 | 见 [迭代记录](docs/迭代记录.md) 与本仓库真实 Git 提交 |
| 首次使用引导 | 空衣橱可一键载入 12 件示例衣物和 2 套搭配 |
| 失败场景 | AI 无密钥、鉴权失败、限额、超时、断网、无效 JSON、无效备份均有明确提示 |
| 文档 | [设计说明](docs/设计说明.md)、[AI 使用说明](docs/AI使用说明.md)、[测试与完成度](docs/测试清单.md)、[演示脚本](docs/演示视频脚本.md)、[安装与验证](docs/安装与验证记录.md) |
| 演示视频 | [2 分 50 秒原速配音成片](submission/我的衣柜-演示视频.mp4)，含安装开头、完整主线与失败场景 |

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
c6d2c00f2a512bf3d313c35c1547702c8a88d15b62f0b3548ce41db06e141033
```

### 全平台安装包

项目已经提供以下目标与 GitHub Actions 原生构建流程：

| 平台 | 产物 | 当前状态与本地文件 |
|---|---|---|
| Windows 10/11 x64 | `.exe` NSIS | 原生构建成功：[安装包](release/all-platforms/windows-x64/我的衣柜-1.0.0-x64.exe) |
| macOS Intel | `.dmg`、`.zip` | 原生构建成功：[DMG](release/all-platforms/macos-x64/我的衣柜-1.0.0-x64.dmg) |
| macOS Apple Silicon | `.dmg`、`.zip` | 本机运行验证 + CI 成功：[DMG](release/all-platforms/macos-arm64/我的衣柜-1.0.0-arm64.dmg) |
| Linux x64 | `.AppImage` | 原生构建成功：[AppImage](release/all-platforms/linux-x64/我的衣柜-1.0.0-x86_64.AppImage) |
| Android 8+ | 可安装 `.apk` | 原生构建成功：[APK](release/all-platforms/android/我的衣柜-1.0.0-Android.apk)；当前为调试签名兜底 |
| iPhone iOS 16+ | `.ipa` / TestFlight | 模拟器包构建成功：[ZIP](release/all-platforms/ios/我的衣柜-1.0.0-iOS-Simulator.zip)；真机仍缺 Apple 签名 |

[成功构建记录](https://github.com/zhoujunyi-12345/my-wardrobe-studio/actions/runs/50504787305) 已在 GitHub Actions 中留档；6 个安装包已发布到 [GitHub Release v1.0.0](https://github.com/zhoujunyi-12345/my-wardrobe-studio/releases/tag/v1.0.0)，可直接下载。完整命令、签名与 Secrets 说明见 [多平台构建与签名](docs/多平台构建与签名.md)。

### 源码环境

要求 Node.js 22.12+、pnpm 11+。

```bash
pnpm install
pnpm dev          # 开发模式
pnpm typecheck    # TypeScript 检查
pnpm test         # 自动化测试
pnpm build        # 构建 Electron 主进程、预加载与 React 页面
pnpm package      # 生成 macOS DMG 与 ZIP

pnpm build:mobile # 构建 Android/iOS Web 资源
pnpm mobile:sync  # 同步 Capacitor 原生工程
pnpm mobile:android
pnpm mobile:ios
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

- 已在本机验证的实体安装包仍是 macOS ARM64。Windows、Linux、Intel Mac 和 Android 需要在 GitHub Actions 原生环境生成并验收。
- 没有付费 Apple Developer Program 账户时，iOS 只能构建模拟器版本；真实 iPhone、TestFlight 与 App Store 必须提供 Apple 签名凭据。
- Android release 签名需要单独生成并备份 keystore；未配置 Secrets 时 CI 会使用调试密钥生成可安装的兜底 APK。
- 应用面向个人单机使用；Supabase 是手动云备份，不是实时多端同步。
- DeepSeek 建议依赖网络与个人 API 额度；没有 API Key 时应用其余功能仍可完整使用。
- DeepSeek 已于 2026-12-20 用真实 API Key 完成连接与穿搭生成验收；Supabase 真实项目属于可选云备份，仍需个人凭据后验收。
- 最终演示视频已由本人配音并上传到仓库：[`submission/我的衣柜-演示视频.mp4`](submission/我的衣柜-演示视频.mp4)。

## 课程文档索引

- [设计说明（八项设计）](docs/设计说明.md)
- [AI 使用说明](docs/AI使用说明.md)
- [AI 使用说明 Word](docs/AI使用说明.docx) / [PDF](docs/AI使用说明.pdf)
- [测试清单与完成度对照表](docs/测试清单.md)
- [三轮迭代记录](docs/迭代记录.md)
- [安装与验证记录](docs/安装与验证记录.md)
- [多平台构建与签名](docs/多平台构建与签名.md)
- [3 分钟演示视频脚本](docs/演示视频脚本.md)
- [项目讲解速记（数据表、IPC、AI 校验、备份事务与常见追问）](docs/项目讲解速记.md)
- [按老师文档逐条对照检查](docs/提交前对照检查-按老师文档.md)
- [统一封面电子版 Word](submission/电子版/周俊屹-我的衣柜-作品说明文档.docx)
- [统一封面电子版 PDF](submission/电子版/周俊屹-我的衣柜-作品说明文档.pdf)
- [A4 打印版 PDF](submission/打印版/周俊屹-我的衣柜-作品说明文档-打印版.pdf)


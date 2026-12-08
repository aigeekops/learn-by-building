# 动手学 · AI Engineering 学习工作台

从动手学的「项目实践」或课程地图进入文档问答 RAG、库存补货 Agent、采购单结构化抽取和 FSDL 模型发布实验。每个主项目都有起步代码、参考实现、公开样本和留出评测。点击「发送请求」或「启动终端」会启动浏览器里的 ARM64 Linux。[在线工作台](https://aigeekops.github.io/learn-by-building/ai-engineering/)

## 从起步代码到一份上线复盘

1. 进入项目的「开发」，发一个样本请求。打开起步代码逐项补齐任务，写入 Linux 后再发请求。也可直接在终端编辑。
2. 在「评测」跑公开集和留出集。失败条目展示实际 HTTP 响应、差异字段和请求 ID。需要使用自己的模型时，先「接入模型」并重跑。
3. 在「部署」发布通过留出集的构件，运行预发布冒烟。开发和预发布使用两个独立端口与两份 SQLite 账本。可下载含 Dockerfile 的单项目 ZIP。
4. 在「排查」切故障构件，从请求 ID 找 Trace。记录坏结果与恢复后的复跑结果，再用「面试复盘」按问题整理证据。

| 项目 | 交付 | 排障任务 |
| --- | --- | --- |
| RAG | 按资料版本检索、核验引用并在资料不足时拒答 | 上线后新版索引漏数据，健康检查仍通过 |
| Agent | 查库存与报价，草稿可查、可确认、可取消 | 回执丢失按原键核对，报价超时停止重试 |
| 结构化抽取 | 解析采购单、核对字段证据、重算明细金额 | 模型改写字段、漏行或返回坏 JSON，留下复核结果 |

默认使用离线模型样本。工作台支持浏览器直连 Chat Completions 兼容 API。遇到跨域限制，可以在本机生成的工作台目录运行 `python3 -B studio_gateway.py`，从它打印的本机地址进入。具体环境变量和独立项目命令见[项目实训说明](web/practicum/STUDIO.md)。

## 动手学配套课与发布实验

RAG 和 Agent 项目可以跳到 Learn by Building 的 Agentic RAG、循环与停止。抽取项目配套「测试与质量」，用来设计遗漏输入和金额校验用例。每个项目的「部署」都可以打开 [FSDL 模型发布实验](dist/index.html#/studio/fsdl/build)。

在同一个 Linux 终端分别训练 1 轮、100 轮，然后读取两份回执。两次用相同的合成图片和数据划分，验证准确率可相同，损失门禁的结果不同。达标候选启动本机 HTTP 服务，重放留出请求、无效输入、损坏构件与回滚。[动手学 FSDL 配套课](https://aigeekops.github.io/learn-by-building/?application=fsdl&lesson=fsdl-project-serve) · [可独立执行的源码](web/practicum/lbb_fsdl.py)

20 课的作业、编程先修、求职、试用期及跳槽评审从「课程与职业路线」进入。原有版本化工单助手从「工单助手专题」进入。

## 使用按课上机与作业验收

1. 在「跟做示范」中先预测结果，再打开本课终端运行示范命令。
2. 切换到「独立任务」。用任务内的命令查看材料和规格。右侧可编辑任务文件。编辑后点击「写入 Linux」，也可用命令行编辑。
3. 点击「核验产物」。验证器读取 Linux 中已写入的文件，把未通过的行为与证据列在终端下方。修订后可重跑。
4. 在课文的「复盘与迁移」记录判断、复现命令和局限。三个阶段的评审页有交付要求与同伴评审提示。

[直接运行 Unkernel 终端](dist/terminal.html)。真实 ARM64 Linux 提供可连续工作的 Shell、Python 和 SQLite。便携版在本地文件地址下也可运行。首次启动需载入内核与 Python，运行浏览器需支持该版 Unkernel 的 WebAssembly 功能。通过课内「打开本课终端」进入会带上该课练习。

## 证据和进度

编写工程函数的 8 课验证真实输入及失败路径。另 12 课读取独立案例结果文件，核对分母、决策值、数据集和字段。上传报告不需要服务端。页面分别显示产物核验和开放作业的复盘记录，团队交付与技术判断在同伴评审环节复核。

浏览器保存进度、答题、代码草稿、核验摘要与复盘。将验收单和工程文件一起交给同伴。学习记录支持导出验收单和导入、导出 JSON 备份。停止 Linux 环境时会保存编辑器支持的作业文件，运行产生的其他临时文件留在当前会话内。

## 从本机命令行复现

从 [Python 工程包](dist/practicum.zip) 解压进入代码目录，使用包含 SQLite 的 Python 3.9 或更新版。

```sh
python3 -B study.py list
python3 -B study.py demo foundations-code
python3 -B study.py brief foundations-code
python3 -B study.py check foundations-code
```

第一个示范正常运行。课内核验会指出起步代码未满足的验收项。修改 `learner.py` 或 `starter.py` 后重跑。分析作业可用 `study.py init <lesson>` 创建交付模板。完整项目和评估用法见[工程说明](web/practicum/README.md)。

## 开发与来源

```sh
python3 scripts/package-course.py
node --test test/workbench.test.cjs
python3 -B test/practicum_checks.py
python3 -B test/project_checks.py
python3 -B test/studio_checks.py
python3 -B web/practicum/test_workbench.py --impl reference
```

在仓库根目录运行 `python3 scripts/build_static.py`，会一起构建课程与实训。要单独开发实训，可以在 `ai-engineering` 目录运行上述打包命令，再运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`。安装 esbuild 后，打包脚本可用 `--offline /绝对路径/工作台.zip` 重建可直接解压打开的实训便携版。

课程使用 Eberly Center 的目标、教学与评量对齐方法。招聘样本固定在 AI Engineering Field Guide 提交 `ef9e0b8`。辅助图解的阅读交互参考 Well-Kept Secrets。政策、工单与运营记录为可复跑的教学样本。[课程设计](https://www.cmu.edu/teaching/assessment/basics/alignment.html) · [招聘数据](https://github.com/alexeygrigorev/ai-engineering-field-guide/tree/ef9e0b85e6a73e149879cc1994407401d51e7842) · [阅读参考](https://well-kept-secrets.vercel.app/) · [运行时](dist/runtime/PYTHON-RUNTIME.md)

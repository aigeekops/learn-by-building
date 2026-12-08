# Python 实训 · 版本化知识库工单助手

你负责一家虚构软件服务的支持台。个人版退款期限曾从 7 个自然日改为 14 个自然日。团队版的规则又不同。面对一句“最迟多久内申请退款”，程序要找对产品、版本、事项和出处。资料不足时，可以生成一份本机工单草稿，遇到网络重试还能复用原草稿。

贯穿项目的核心交付是三个 Python 函数、一份逐题评估记录，以及一条可重放的失败案例。通常可分三次各 30–45 分钟练习。建议先只打开 `starter.py`、`common.py` 和此说明。

## 二十节课的上机入口

```sh
python3 -B study.py list
python3 -B study.py demo foundations-code
python3 -B study.py brief foundations-code
python3 -B study.py check foundations-code
```

`demo` 会运行示范并打印中间值。用 `brief` 读取独立任务；计算报告可用 `init` 创建模板。把同一课名交给 `check` 后，会得到具体失败项。基础函数、事务、模型适配器、检索指标和发布决策在 `learner.py`。BM25、引用与拒答、工单草稿在 `starter.py`。独立案例放在 `submission/`，计算规则与字段在课程内可查。

核验记录绑定本次产物 SHA-256。它用来反馈实现是否满足课内约定。压力测试、真实项目的取舍和职业决策还要用开放作业与同伴评审验证。

## 准备环境

在解压后的 `practicum` 目录中运行命令，使当前目录能看到 `evaluate.py` 和 `data/`。浏览器 Linux 终端与本机终端的命令相同。准备 CPython 3.9 或更新版本、标准库 `sqlite3` 模块及 SQLite 3.24.0 或以上；Linux aarch64 可采用 CPython 3.11–3.13。评估只读发布样本。工单演示需要可写数据库路径，完整测试还会在系统临时目录创建短期数据库并运行两个线程。

```bash
python3 -c "import sys, sqlite3; print(sys.version.split()[0], sqlite3.sqlite_version)"
python3 -B evaluate.py --impl baseline --split dev --k 3
python3 -B test_workbench.py --impl starter
```

所有命令都能以非交互方式执行，`-B` 可以避免生成字节码缓存。Windows 安装了 Python Launcher 时，可以将 `python3` 换成 `py -3`。包内有 12 段自拟政策，两版各 6 段。每条记录包含版本、对象、事项、正文、原文中的政策结论和唯一出处 ID。读取过程会核对发布样本指纹。

## 第一次运行前，先猜三件事

1. 在 v2 问个人套餐退款，旧政策和新政策都有“个人”“退款”。只按共有词排序，两份政策同分时会选谁？
2. v2 团队版日志能保留多久？知识库只写了个人版日志。命中“日志保留”时，引用哪一段才算回答了这个问题？
3. 申请号 `ask-004` 返回前连接断开，调用方又提交一次。数据库应该留下几行？两次返回的草稿编号应有什么关系？

初始测试共有 **13 项，6 项通过，5 项断言失败，2 项重复写入报错**。这些结果来自三个函数当前转交给基线的行为。保留 `baseline.py` 作为对照，只在 `starter.py` 实现下列任务，按类运行测试可以缩短反馈时间。

## 任务一 · 让版本影响候选集

`retrieve(question, version, passages, k)` 返回 `Hit(passage, score)` 列表。先筛选匹配的政策版本，再对候选文档的标题和正文一起分词。用 `common.tokenize` 检查“日志保留，ＣＳＶ 2”如何得到 `日志、志保、保留、csv、2`。相同的查询词只计一次，同一词在文档内的出现次数单独计算。

每个查询词独立计分后求和，采用以下 BM25 公式。N 是当前版本的文档数，df 是包含该词的文档数，tf 是它在这篇文档中的出现次数。L 和 avgL 都以词元数计，分别表示该文档长度和该版本平均文档长度。

```text
k1 = 1.2
b = 0.75
idf = ln(1 + (N - df + 0.5) / (df + 0.5))
term_score = idf × tf × (k1 + 1) / (tf + k1 × (1 − b + b × L / avgL))
```

过滤零分结果，按得分降序、出处 ID 升序排，最后取前 k 项。空问题、没有匹配的版本、空语料或 k≤0 都返回空列表。用三份短文 `red blue`、`red red red red`、`green blue blue` 手算查询 `red` 的首位和得分，再运行这组用例。[Lucene 的 BM25 参数和逆文档频率](https://lucene.apache.org/core/9_12_1/core/org/apache/lucene/search/similarities/BM25Similarity.html)

```bash
python3 -B test_workbench.py --impl starter RetrievalTests
```

## 任务二 · 为每个回答找到直接证据

`answer(question, version, hits)` 只能从传入的候选中作答。`common.parse_intent` 使用一个公开的小词表，能确定唯一的“对象、事项”时返回两者。逐条检查候选的版本、对象、事项，确认政策结论非空且逐字出现在正文中。找到唯一结论后返回 `Answer(claim, source)`。不同候选引用了相同结论时，采用排名靠前的出处。

无法解析、证据缺失或候选结论互相冲突时返回 `Answer()`。把第一名资料手工换成别的套餐，观察剩余候选能否挽回结果。再只留下错误证据，观察是否转成拒答。

```bash
python3 -B test_workbench.py --impl starter EvidenceTests
python3 -B evaluate.py --impl starter --ask "个人套餐付款后，最迟多久内申请退款？" --version v2
python3 -B evaluate.py --impl starter --ask "团队版操作日志保留多久？" --version v2
```

第一问的依据是 `personal-refund@v2`，应输出 14 个自然日。第二问虽然能找到 `personal-retention@v2`，支持对象不同，输出应为“资料不足，请补充证据”。

## 任务三 · 让重复提交得到原草稿

`create_draft(conn, request_key, payload)` 将草稿写入 SQLite。本练习只在本机建草稿。表的 `request_key` 上已有唯一约束。调用 `common.validate_draft` 校验输入并得到稳定序列化的内容，字典键顺序不会导致同一载荷出现两种表示。

在同一事务内插入或处理冲突，按请求键读回原行。第一次生成 `Draft(id, True)`。同一键和相同内容返回 `Draft(同一个 id, False)`。同键携带不同内容时抛出 `common.KeyConflict`，原行仍应完整。测试会关闭连接再重试，也会让两个连接同时提交同一个键。先查询、稍后写入之间，另一个写入可能先完成。[SQLite 的 ON CONFLICT 语义](https://www.sqlite.org/lang_upsert.html)

```bash
python3 -B test_workbench.py --impl starter DraftTests
python3 -B evaluate.py --impl starter --ask "团队版操作日志保留多久？" --version v2 --draft-db tickets.sqlite --request-id ask-004
python3 -B evaluate.py --impl starter --ask "团队版操作日志保留多久？" --version v2 --draft-db tickets.sqlite --request-id ask-004
```

使用全新数据库并完成实现时，两次最后一行依次显示 `工单草稿 #1 已创建` 和 `工单草稿 #1 重用已有草稿`。已有数据库会采用它实际分配的编号。保持请求键、把版本改成另一份也缺证据的 v1，会报告内容冲突并以 2 退出。

## 冻结实现，复核效果

完成三个任务后先跑开发集。对每道错题检查问题、请求版本、候选出处与分数、最终回答和人工标注。冻结实现和 k 后再打开 holdout 评估。可答题的对象与事项组合按组分开，例如个人版退款进入开发集，团队版退款进入保留集。两套题各含 6 道可答题与 4 道资料不足题。不要用测试集改规则；已经用来调整实现的保留题，下一轮应移入开发范围并另备新题。

```bash
python3 -B test_workbench.py --impl starter
python3 -B evaluate.py --impl starter --split dev --k 3
python3 -B evaluate.py --impl starter --split holdout --k 3
python3 -B test_workbench.py --impl reference
python3 -B evaluate.py --impl reference --split holdout --k 3
```

| 运行结果，k=3 | 检索命中 Hit@3 | 有据答对 | 正确拒答 |
| --- | --- | --- | --- |
| baseline · dev | 6/6 | 3/6 | 0/4 |
| baseline · holdout | 6/6 | 3/6 | 0/4 |
| reference · dev | 6/6 | 6/6 | 4/4 |
| reference · holdout | 6/6 | 6/6 | 4/4 |

Hit@3 的分母是 6 道可答题，前三有任一标注出处即命中。“有据答对”同样除以 6，要求结论与标注一致、出处在候选里、版本正确、结论可在该段正文核对。可答题上的误拒也算错。“正确拒答”只看 4 道无充分证据题，要求回答与引用同时为空。只会拒答的系统会得到 0/6、0/6、4/4。

这些数值来自小型、手工标注的抽取式实验。词表外表达、跨段综合、跨语种检索和自由生成都需要另行评测。程序只能检查送入回答器的候选中是否有冲突。公开 holdout 和样本指纹便于复算；真实评估还需要由独立人员保管更多未见问题。可以另写测试文件，用新问题复核你的实现，同时保留原始标签和分母。

| 文件 | 用途 |
| --- | --- |
| `starter.py`、`baseline.py`、`reference.py` | 待实现的三个函数、固定基线、完整参考解 |
| `common.py` | 数据类、分词、意图词表、样本指纹与草稿表 |
| `evaluate.py`、`test_workbench.py` | 单问题与逐题评估入口、13 项契约测试 |
| `data/policies.json` | 带出处 ID、版本、结论与原文的合成知识库 |
| `data/dev.json`、`data/holdout.json` | 独立标注的开发题和保留题，包含 claim、sources、unsupported |

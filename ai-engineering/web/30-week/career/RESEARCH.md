# 选题研究台 · 实验手册

[学习工作台](../design/learning-workbench/workbench.html#agent-1) · [七周实战](../docs/16-Agent全栈七周实战.md) · [作品集评分](../docs/09-学习评估与验收标准.md)

## 第一次运行

在资料包根目录先执行下面三条命令。只需 Python 3.9 或更高版本。第一条打印两次工具轨迹，第二条比较三组检索结果，第三条跑十二道题。全部用合成材料。

```bash
python3 career/editorial.py
python3 career/benchmark.py
python3 career/field_test.py --repeat 5
```

要使用浏览器和 HTTP 服务，在 macOS 或 Linux 用 Python 3.12 创建独立环境。Windows 可用 py -3.12 创建环境，再使用 .venv\Scripts\python.exe 运行模块。设置一个仅供本地练习的审核口令。例子里使用 desk-local。

```bash
cd career
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
export LBB_STAFF_KEY=desk-local
python -m uvicorn api:app --host 127.0.0.1 --port 8000
```

打开 http://127.0.0.1:8000/studio 使用研究台，接口文档在 /docs。默认离线。浏览器端使用原生 JavaScript，服务端用 FastAPI。只在本机使用，任务按编号读取，没有多用户隔离。原文、问题和轨迹写入 career/workshop.sqlite3，请使用可公开的材料。审核口令仅由本人输入，不在浏览器保存。可用 LBB_DATABASE 选择新的练习数据库。

## 第一个完整实验

1. 提交默认的「栖木 2.0 新增了什么功能」。看检索候选和读取原文。逐字核对「暂时仅支持中文」，保留编号并输入本地审核口令确认。重启服务，填回编号，按编号恢复。预期只有一次通过事件。
2. 选择「海外销量多少」。检索没有可用资料，应提示补证，不能通过。选择「市场份额是多少」，检查错误进入待审的案例。排名说明支持不了市场份额结论，人工退回。
3. 打开材料编辑区。把一条新材料写成唯一 id、title、text 和 source 四个字段。source 写能回查的文件、段落或来源网址。修改同一任务的资料应得到 409，换新编号后可重新研究。程序不抓取网址，不会发布。
4. 浏览器里关注 POST /research 保存快照，POST /research/{编号}/run 逐步推送工具事件，GET /research/{编号} 查已保存结果，POST /research/{编号}/review 记录审核决定。查看响应和数据库而非只看提示。
5. 给浏览器输入另一种说法，记录工具序列、引用、是否需要人工介入。将导出的 JSON 与自己的代码提交放在一起，公开之前检查是否含敏感资料。

## 可复跑的验收

以下命令在装好依赖的 career 目录运行。最后一条用 Node.js 22 或更高版本。

```bash
python -m unittest discover -s . -v
python -m unittest test_editorial.ResearchTests.test_resume_after_interruption
node --test ../design/learning-workbench/tests/agent-stream.test.cjs
```

| 观察点 | 先看代码 | 改一处，再验收 |
| --- | --- | --- |
| 任务快照 | api.py 的 Research 和 editorial.py 的 create | 新增采集日期，换日期后同号提交应冲突 |
| 断流与重放 | [事件读取](studio/stream.js)和 [客户端](studio/studio.js) | 把中文拆成单个字节，重复第一帧，再跳过一帧，核对错误 |
| 检索 | [检索对照](benchmark.py)与 [工具执行](editorial.py) | 先看候选，后看排名。换独立资料尝试同义句 |
| 模型 | [适配器](model.py)和 step | 让模拟模型伪造引文，核对 blocked 和未审批 |
| 并发 | claim、run、review | 两个执行者抢同一个编号，只有当前令牌可以提交 |
| 评测 | [评测入口](field_test.py) | 比较原始基线与新版本的逐题变化，保留退步 |
| 独立开发 | [给评审的测试](test_editorial.py) | 请评审在课程样例以外增加问题和需求 |

## 模型与工具

默认 choose 用规则选动作，模拟检索、读原文、拟选题或要求补证。显式开启模型后，服务通过 /chat/completions 请求 JSON 动作。每轮携带主题和历史观察，最多五轮。模型仅提议，执行器限制可读来源与草稿原句。工具和参数校验在服务端，审核通过仍只保存本地结果。

真实调用会把主题、候选标题和读过的原文发给配置的服务，可能收费。只使用获准材料。设置 LBB_MODEL_URL、LBB_CHAT_MODEL 和需要时的 LBB_MODEL_KEY。共用的售后服务还要配置 LBB_EMBED_MODEL。参照[模型配置](README.md)后，在同一终端显式开启。

```bash
LBB_LIVE=1 python -m uvicorn api:app --host 127.0.0.1 --port 8000
```

研究台当前用 BM25，模型参与工具决策。向量检索示例在 support.py。MCP、独立队列、向量数据库、组织权限和框架对照是学员扩展。外部调用中断可重试，已发生但未记账的请求仍可能产生重复费用。120 秒的本地执行租约防止常见重复执行，租约失效后重新取得令牌，旧执行者无法覆盖新结果。

## 数据库与部署

在另一个终端进入 career，查看任务。默认只有单机串行写入，事务与 HTTP 调用分离。模拟崩溃时保留数据库，恢复后按原编号继续，不要重交新编号。

```bash
python3 -m sqlite3 workshop.sqlite3
```

Python 3.12 的交互界面可执行下面的语句。比较同一任务审核前后的事件数。

```sql
SELECT id, state, json_array_length(events) AS steps FROM research;
```

迁移练习中，在 PostgreSQL 为任务建主键，将事件拆成独立表。在一个事务中锁定目标任务，确认允许转换，再插入事件并更新任务状态。试着用两个连接执行相反审批。Redis 只存可丢弃的查询结果，使用组织、权限、文档版本和问题组成键，资料撤回后要失效。默认服务未连接这些外部组件。

```sql
CREATE TABLE tasks (
  id TEXT PRIMARY KEY, state TEXT NOT NULL, payload JSONB NOT NULL
);
CREATE TABLE events (
  task_id TEXT REFERENCES tasks(id), seq INTEGER,
  body JSONB NOT NULL, PRIMARY KEY(task_id, seq)
);
```

可选容器实验需要 Docker Compose。在 career 目录设置 LBB_STAFF_KEY 并停止占用 8000 端口的旧进程。容器仅绑定本机，默认离线，独立命名卷与上面的数据库分开。

```bash
docker compose up --build -d
docker compose ps
docker compose restart
docker compose down
```

在重启前保存一条任务，重启后按编号核对，最后一条命令停止服务并保留卷。健康检查只测试样例接口，请独立增加数据库可写和依赖就绪检查。

## 独立考核

评审另备一个 JSON 文件，包含 sources 和 cases 两个数组。结构分别参考[示例资料](editorial.json)和[示例问题](topics.json)。每题的 want 写材料编号加 @1，缺依据写 null。先冻结数据，再对同一文件运行基线与改动。包含新主题、同义说法、近似干扰和找不到依据的情况。

```bash
python field_test.py --dataset /path/to/holdout.json --repeat 5
```

默认已知样例 12 道中 11 道符合期望，保留「市场份额」作为诊断题。评测只核对工具终态和目标编号，语义支持需人工核实。时延覆盖本机串行执行和 SQLite 写入，包含冷启动，分数按每道题第一次结果计算。禁止用演示样例成绩代替独立测试或生产效果。

评审临时改变一条业务规则，例如原资料被撤回后，已生成的待审选题需要重新取证。先复现旧版本失败，再提交实现、测试、运行记录、系统图和回退办法。解释哪部分源自课程。拒绝无权限写入、无重复决定和可追溯引用是建议的基础检查，另按课程评分表逐项评审。

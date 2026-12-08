# 版本化工单助手

这是可在本机或网页 Unkernel 中开发的完整小项目。服务使用 Python 3.9+、SQLite 与标准库。解压后进入工程目录。

## 拉起开发工具

在第一个终端启动服务。

```sh
python3 -B ticketserver.py
```

第二个终端发一条请求。

```sh
python3 -B project_tools.py probe
python3 -B project_tools.py verify api
```

也可用 HTTP 客户端直接访问 `GET http://127.0.0.1:8765/health`。请将 `{"question":"个人版的退款期限是多少？","version":"v2"}` 作为 JSON 发给 `POST /ask`。响应头携带请求 ID 和构件 ID。用 `GET /trace?request_id=<ID>` 追踪输入、检索候选、模型尝试和出处。所有数据为虚构政策和工单。

## 从第一个请求到交付

| 阶段 | 改动 | 检测 |
| --- | --- | --- |
| API 契约 | 实现 `project_app.py` 的 `prepare_request` | `python3 -B project_tools.py verify api`；省略版本走 v2，错误类型和未知版本得到 422 |
| 版本检索 | 在候选进入 Top K 前过滤版本并实现 BM25 | `python3 -B project_tools.py verify version-rag`；核对三道题和轨迹里的候选版本 |
| 输出契约 | 实现 `validate_reply`，核对结构、版本、引用、原文和冲突 | `python3 -B project_tools.py verify model-contract`；模拟非法输出、无效引用和瞬时超时 |
| 工具写入 | 实现 `submit_draft`，使同键同载荷取回同一草稿，同键异参报 409 | `python3 -B project_tools.py verify retry-draft`；模拟回执丢失并实测两路并发 |
| 持续检测 | 调整 `project_policy.json`，冻结候选并跑留出集 | `python3 -B project_tools.py eval` 和 `verify regression`；看命中、有据答对、缺证拒答和回退题 |
| 延迟与降级 | 实现 `limit_attempt`，按请求时间预算控制重试 | `python3 -B project_tools.py verify latency`；定位阶段耗时，`load` 发 12 次请求 |
| 预发布 | 核验工作区代码再固化构件，启用预发布服务 | `prepare-stage`、`deploy`、`verify release` |
| 事故回滚 | 注入演练版本，按引用和版本定位，然后切回稳定版 | `inject`、观察故障、`rollback`、`verify incident` |

后两段首先运行 `python3 -B project_tools.py prepare-stage`，然后从第三个终端启动 `python3 -B ticketserver.py --port 8766 --mode stage`。开发服务读 `project_app.py`，保存修改后下次请求即使用更新的文件。预发布服务只读已经固化的构件及活动指针。开发和预发布使用各自数据库。

## 文件和扩展接口

- `ticketserver.py` 管 HTTP、请求追踪及本地模型夹具。
- `project_app.py` 是学员编辑的业务层。初始版本能启动，保留练习需要的缺陷。 `project_complete.py` 是供对照阅读的参考实现。
- `project_tools.py` 的核验会直接请求运行中的 HTTP 服务，发布命令还会比对实际构件 SHA-256。
- `data/policies.json`、`dev.json`、`holdout.json` 提供原文和评估样本。调参使用开发集，冻结后再跑留出集。
- `fixture_model` 提供可控制的返回值、超时和证据。接真实模型时沿用这层接口及核验，服务端新建上游 transport，并用同一组题确认质量后再发布。
- 测试标头只用于课程环境。它们能触发延迟、返回异常与草稿回执丢失，便于从真实 HTTP 响应复现和调试。

## 把项目改成自己的应用

保存代码后可从网页导出当前工程。换一套数据依然可以用原来的接口和运行命令。

```sh
python3 -B ticketserver.py --policies data/custom-kb.json
```

复用 `data/custom-kb.json` 的七个字段。先核对 `/health` 的段落数，再跑 `python3 -B project_tools.py probe`，自定义示例会从独有的出处返回 21 天。更换领域时同步调整 `common.py` 里的对象和事项词表，并为新数据建立自己的可答、缺证与异常输入集。用原来的固定语料跑课内核验，用自己的语料测真实需求。

完整课程包内还带有独立作业和职业阶段评审。

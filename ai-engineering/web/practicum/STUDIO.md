# AI Engineering 项目实训

## 从起步代码开始

`studio_rag.py`、`studio_agent.py` 和 `studio_extract.py` 分别是三个项目的业务模块。浏览器导出的单项目包包含相应业务模块、独立评测、参考实现和 Dockerfile。开发服务每次请求读取新文件，浏览器编辑器保存会写入当前 Linux。

1. 用默认样本请求看第一条失败输出和 Trace。
2. 依次完成项目里的开发任务。先跑公开集定位失败，再跑留出集。留出集通过后发布当前代码与模型配置。
3. 到预发布运行 Smoke，再切出故障版。比较业务结果、请求 ID、Trace 和分版本指标。切回上一构件后复查 Smoke。
4. 导出代码。三个项目目录中的 `studio_solution_*.py` 可以先读后对照，要直接运行参考实现时将参考源覆盖对应业务模块。

## 本机开发与预发布

以 RAG 为例，从工程包目录开两个终端。单项目包将以下命令中的项目名改成 `{PROJECT}`。Python 3.9+，只使用标准库。

```sh
python3 -B studio_server.py --mode dev --port 8865 --project rag
python3 -B studio_server.py --mode stage --port 8866 --project rag
```

```sh
python3 -B studio_tools.py eval --project rag --split public
python3 -B studio_tools.py eval --project rag --split holdout
python3 -B studio_tools.py deploy --project rag
python3 -B studio_tools.py smoke --project rag --port 8866
python3 -B studio_tools.py incident --project rag
python3 -B studio_tools.py smoke --project rag --port 8866
python3 -B studio_tools.py rollback --project rag
python3 -B studio_tools.py smoke --project rag --port 8866
```

评测向开发端口发送真实 HTTP 请求，逐例比较状态码、业务字段、Trace 和账本行为。评测回执与代码及目录数据摘要、模型连接标识、评测集摘要绑定。默认模型样本用来做重复回归。接入真实模型后重新评测。故障演练在预发布切换真实服务的活动构件。预发布有独立的 SQLite 草稿库。浏览器里的构件和 Trace 随当前 Linux 会话保存，源码可导出。

## 使用真实模型

在启动本机开发或预发布进程前设置同一套环境变量。Base URL 填服务商提供的 API 根路径，通常以 `/v1` 结尾，也可填完整的 `/chat/completions`。模型 ID 使用服务商的实际名称。

```sh
export AI_LAB_BASE_URL='https://api.openai.com/v1'
export AI_LAB_MODEL='your-model-id'
# 在终端安全读入密钥，随后让子进程继承。仅鉴权服务需要这项。
printf 'API key: '
stty -echo
IFS= read -r AI_LAB_API_KEY
stty echo
printf '\n'
export AI_LAB_API_KEY
```

默认给模型传 `max_completion_tokens`。兼容端点要求 `max_tokens` 时设 `AI_LAB_TOKEN_FIELD=max_tokens`。工作台的「接入模型」支持网页直连，或通过便携包目录下的 `studio_gateway.py` 用本机网关连接。模型返回用量时评测记录 token 数。

## 运行独立服务

从工作台下载的单项目包有 Dockerfile。先评测自己的变更，然后在解压目录执行下列命令。容器以非 root 用户运行，以下映射只在本机回环地址可用。模型环境变量可以通过同名 `-e` 参数继承。数据为课程中的模拟目录和草稿。

```sh
docker build -t ai-lab-{PROJECT}:local .
docker run --rm -p 127.0.0.1:8080:8080 ai-lab-{PROJECT}:local
curl -fsS http://127.0.0.1:8080/{PROJECT}/health
python3 -B studio_tools.py smoke --project {PROJECT} --port 8080
```

没有 Docker 时直接运行 `python3 -B studio_server.py --mode service --project {PROJECT} --port 8080`。检查 `/{PROJECT}/metrics` 的分构件请求数和 p95，按返回的 `X-Request-Id` 查询 `/{PROJECT}/trace?request_id=...`。Agent 可以凭同一 intent 查询 `/agent/draft`。确认和取消草稿的 POST 接口均要求 `confirmed: true`。草稿仅作用于本项目的 SQLite 文件。

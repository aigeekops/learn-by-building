# 第 1 周实践 · 跑通第一次回复检查

[30 周目录](README.md) · [本周原理](w01-theory.md)

用一条本地回复检查 `read_reply`。先跟清楚输入、判断和返回值，再换成服务给出空回复的情况。

## 先运行

把这段 Python 复制到 `week01.py`，保存后按[目录里的运行方法](README.md)执行。

```python
def read_reply(reply):
    if reply["status"] != 200:
        return "请求失败"

    messages = reply["choices"]
    if len(messages) == 0:
        return "回复为空"
    return messages[0]


messages = ["你好"]
reply = {"status": 200, "choices": messages}
print(read_reply(reply))
```

第一次运行会显示下面的结果。

```text
你好
```

## 改一处再运行

把 `messages = ["你好"]` 改成 `messages = []`，保存再运行。改之前先猜哪行会变。

```text
回复为空
```

从最后三行开始读。`reply` 装进状态和候选列表，`read_reply(reply)` 把它传给函数。候选为空时，`len(messages)` 得 0，于是 `return` 把「回复为空」交给外面的 `print`。保持空列表，再把状态改为 503，检查程序先走到哪一条 `return`。

## 完成时核对

先写预期再跑，留下三条输入和各自的输出。

| 状态 | 候选回复 | 预期输出 |
| --- | --- | --- |
| `200` | `["你好"]` | 你好 |
| `200` | `[]` | 回复为空 |
| `503` | `[]` | 请求失败 |

再试一条新输入，状态 503 且候选里还有「你好」。程序仍应显示「请求失败」。能指出哪条 `return` 让后续检查停止，就完成了这一练习。

对「什么样的输入值得专门测」拿不准时，可以看配套课件怎样用一条边界输入发现前两条测试漏掉的问题。回到本例，比较状态 503 的两条输入各证明了什么。 [CS50P 配套 · 单元测试和边界用例](https://aigeekops.github.io/learn-by-building/#learn/lesson/cs50p/authored/cs50p-tests/explain)

## 混在一起的三份回复

让同一个函数依次处理三份字典。第一份状态 200、候选 `["你好", "第二条"]`。第二份状态 200、候选空列表。第三份状态 503、候选 `["仍有文字"]`。运行前，在纸上圈出每份走到的 `return`，运行后再用三个 `assert` 核对。第三份的候选特意留了文字，用它检验错误状态是否真的先被处理。

<details>
<summary>核对三条分支</summary>

结果依次为「你好」「回复为空」「请求失败」。用第二份解释为何先判断列表是否为空，用第三份解释为何 HTTP 状态判断放在读取候选之前。打开项目测试时，分别找出与这两条输入对应的测试。

</details>

## 从两种结构取出同一句摘要

令 `summary = "入门 · 2 周 · 每周最多 4 小时 · 逐项附出处"`。继续用刚才的状态检查和空列表检查。到了最后一行，先取 `first = messages[0]`。本练习约定两种合法候选：遇到字符串返回 `first`，遇到字典返回 `first["message"]["content"]`。先预测每个输入会不会走到这行。

| 状态 | choices 的值 | 预期 |
| --- | --- | --- |
| 200 | `[summary]` | 取第一个字符串，输出摘要 |
| 200 | `[{"message": {"content": summary}}]` | 进入 message，输出同一句摘要 |
| 200 | `[]` | 停在候选检查，返回「回复为空」 |
| 503 | `[{"message": {"content": summary}}]` | 停在状态检查，返回「请求失败」 |

用四个断言核对这四行，再在周实验切换「候选的结构」观察完整回执。第 16 周的流式响应会分批交付，此处读取的是一次性返回的候选。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

项目把请求、数据校验和回复读取做成可测试的客户端。先挑一条空回复测试，对照它准备的数据和最终的错误提示。

准备 Python 3.12 和 uv。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [查看 GitHub 代码](https://github.com/aigeekops/building-ai-systems-from-scratch-map/tree/c9fae2a538b5b67b9373430ea14dbd51b5440bfb/labs/01-python-starter)

```bash
git checkout --detach c9fae2a538b5b67b9373430ea14dbd51b5440bfb
cd labs/01-python-starter
uv sync --locked --extra dev
uv run --no-sync pytest -q
uv run --no-sync ruff check .
uv run --no-sync mypy src
```

pytest 全绿，测试注入 dummy key、不依赖真实 API key；ruff 与 mypy 通过；未配置 key 时启动报 ValidationError。

</details>

留好这张输入与输出表。第 2 周也从一组可核对的输入开始，用同一条计算规则处理多行数据。第 16 周做流式服务时，再把错误分成首包前超时和中途断流。

[继续第 2 周](w02-theory.md)

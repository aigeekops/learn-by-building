# 第 22 周实践 · 按顺序看握手、发现与调用

[30 周目录](README.md) · [本周原理](w22-theory.md)

读取七日原表前，先用函数模拟收发消息。练习关注初始化、发现和调用。配套项目另有标准消息和实际进程间通信。

## 先运行

把这段 Python 复制到 `week22.py`，保存后按[目录里的运行方法](README.md)执行。

```python
tool_name = "read_section"
itinerary = "抵京／故宫／北海／天坛／休整／颐和园／返程"
executions = []


def read_section():
    executions.append("plan")
    return itinerary


def server(method, name):
    if method == "initialize":
        return "连接就绪"
    if method == "tools/list":
        return "read_section"
    if method != "tools/call":
        return "未知方法"
    if name != "read_section":
        return "找不到该工具"
    return read_section()


def request(method, name):
    before = len(executions)
    result = server(method, name)
    return result, len(executions) - before


methods = ["initialize", "tools/list", "tools/call"]
for request_id, method in enumerate(methods, start=1):
    result, calls = request(method, tool_name)
    print(f"{request_id} {method} -> {result}")


assert request("tools/call", "read_section") == (itinerary, 1)
assert request("tools/typo", "read_section") == ("未知方法", 0)
assert request("tools/call", "unknown") == ("找不到该工具", 0)
```

第一次运行会显示下面的结果。

```text
1 initialize -> 连接就绪
2 tools/list -> read_section
3 tools/call -> 抵京／故宫／北海／天坛／休整／颐和园／返程
```

## 改一处再运行

把 `tool_name = "read_section"` 改成 `tool_name = "unknown"`，保存再运行。改之前先猜哪行会变。

```text
1 initialize -> 连接就绪
2 tools/list -> read_section
3 tools/call -> 找不到该工具
```

只有第三步使用选中的名称。第二步列表仍有 `read_section`，可以用它核对第三步的调用。

返回值的第二项记录本条请求的工具执行次数。把第 3 条方法改成 `tools/typo`、工具名恢复成 `read_section`，编号仍为 3，工具执行数应为 0。这段针对原表模拟方法分派。下方的 stdio 记录会演示完整的初始化通知和参数。

## 完成时核对

把消息按请求编号写成一张表，分别标成连接、发现、调用。把 `read_section` 和 `unknown` 两轮的第三条并排记下。对照读出的七日原表，圈出周一和周二，再核对新的路线还覆盖了哪些日子。 [七日原表与修订](../design/learning-workbench/beijing-sources.html#plan)

## 把通知和四个请求分开标记

回放项目第 22 周的 stdio 记录。给每行标上方法名、有没有 ID、应该等哪条响应。再给脚本写两个断言。初始化通知的记录没有响应。参数写错的调用收到对应编号与错误。用本周短例子对比一次合法工具名和一次误写的名字，说明短例子演示的匹配与配套项目增添的字段校验。

<details>
<summary>核对配套记录的四组编号</summary>

编号 1 协商，编号 2 列表，编号 3 正常调用，编号 4 的调用返回参数错误。通知位于编号 1 和编号 2 之间。它的作用可以从随后列表请求成功反推，也能直接从服务端状态变化查证。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

跑项目里的最小服务端和客户端。定位初始化及工具列表响应，再保留一次正常调用和一次错误参数响应。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/10-mini-agent-runtime/docs/week22.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/10-mini-agent-runtime
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 22
```

最小 MCP server/client 可被调用；能力发现与错误路径有记录。

</details>

第 23 周把发现、查资料、验证的流程用在代码仓库。先用一个测试把问题缩小到一行。

[继续第 23 周](w23-theory.md)

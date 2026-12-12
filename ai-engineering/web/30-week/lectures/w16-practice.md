# 第 16 周实践 · 用服务端写出状态决定是否重试

[30 周目录](README.md) · [本周原理](w16-theory.md)

一家五口的七日草稿把周一排成故宫。第一个模型 POST 带原有 6 条消息，在流 1 返回调用提议。运行时用独立的景区 GET 查询故宫在 2027-10-18 的开放规则，拿到 closed、规则和出处。第二个模型 POST 在流 3 携带原 6 条消息、助手调用及 tool 回执，共 8 条。练习从这个时刻开始，把服务端已写、客户端已显示、景区已查分别计数。

## 先运行

把这段 Python 复制到 `week16.py`，按[目录里的运行方法](README.md)执行。

```python
tool_runs = 1       # 已收到景区开放规则回执
written = 0         # 服务端已写出的草稿文本段数
displayed = 0       # 浏览器已实际显示的段数
retries_left = 1
remaining_ms = 300
receipt_ready = True  # 日期、开放规则和原调用 ID 已保存

assert 0 <= displayed <= written
print(f"景区工具执行 {tool_runs} 次，服务端已写 {written} 段，浏览器已显示 {displayed} 段")
if written == 0 and retries_left > 0 and remaining_ms > 0 and receipt_ready:
    print("retry：复用 call_hours_1 的回执，只重试第二轮生成，新 POST 使用新流")
else:
    print(f"error：结束本次流，屏幕保留已显示的 {displayed} 段")
```

第一次运行会显示下面的结果。

```text
景区工具执行 1 次，服务端已写 0 段，浏览器已显示 0 段
retry：复用 call_hours_1 的回执，只重试第二轮生成，新 POST 使用新流
```

## 改一处再运行

只把 `written = 0` 改成 `written = 1`。这里模拟服务端完成一个文本事件的写出，而浏览器尚未显示文字。

```text
景区工具执行 1 次，服务端已写 1 段，浏览器已显示 0 段
error：结束本次流，屏幕保留已显示的 0 段
```

两次屏幕都是空白。第二次若自动从头重放，已经写出的文本仍有可能抵达浏览器，形成重复开头。再令 `displayed = 1`，此时应保留这一段并显示中断。

## 完成时核对

恢复 `written = displayed = 0`，分别把剩余毫秒和剩余次数设为 0，两次都应结束。记录这四种情况的工具执行数、服务器写出数、浏览器显示数、终止事件。这里时间预算属于整次任务，重试沿用同一截止时刻。

再把 `receipt_ready` 改为 `False`，应同样拒绝重放。若决定重试，继续携带原调用和工具回执重新 POST；原流 3 已经占用，在此无并发示例中另开流 5。

成功路径要等第二轮的内容、`finish_reason=stop` 和流结束标记。模型先写「故宫周一通常闭馆。」，再写「把故宫调到周二，再核对全家的午休。」回执支持普通周一闭馆。换日后还要把每天的上午主活动和 13:00–15:00 回东四午休放回七日表检查。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

跑本地流式服务。对比首包前超时与已发送后断流的日志、调用次数和实际收到的片段。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根景区工具执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/08-llm-serving/docs/week16.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/08-llm-serving
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 16
```

按以下自查点复跑本地实验，并在报告中区分实测、模拟和引用的公开数据。

</details>

下一周把家人说过的日期、同行者、住处和午休写成可校验的结构化记录，再把两段模型草稿对回出处。

[继续第 17 周](w17-theory.md)

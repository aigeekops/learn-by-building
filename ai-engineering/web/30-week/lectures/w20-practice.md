# 第 20 周实践 · 家人中途加了要求，助手从哪一步继续？

[30 周目录](README.md) · [本周原理](w20-theory.md)

现在有闭馆回执和换日草案，原表仍待核对。家人说希望少排队，来回的走路也要算。用两轮输入观察助手何时可以改路线，以及哪项读取已经做过。

## 先运行

把这段 Python 复制到 `week20.py`，按[目录里的运行方法](README.md)执行。

```python
preferences = {"version": 1, "rest": "13:00–15:00"}
confirmed = True
family_reply = {"queue": 15, "continuous": 20, "daily": 60}
forecast_queue = 15
opening_receipt = {"id": "call_hours_1", "status": "closed"}

print("家人插话：尽量少排队，来回走路也要算。")
print("助手追问：等多久换地方？多久坐一会儿？一天大概走多少？")

if confirmed:
    preferences = {**preferences, **family_reply, "version": 2}
    print("家人确认第二版，午休仍为", preferences["rest"])
    routes = {"周二故宫": (10, 55, (20, 15), 10), "周五颐和园": (10, 65, (20, 15), 10)}
    for place, (outbound, old_visit, short_visit, inbound) in routes.items():
        old_walk = outbound + old_visit + inbound
        segments = (outbound, *short_visit, inbound)
        new_walk = sum(segments)
        fits = (forecast_queue <= preferences["queue"] and
                max(segments) <= preferences["continuous"] and new_walk <= preferences["daily"])
        outcome = f"{old_walk} → {new_walk} 分钟，暂用短线" if fits else "改在东四休整"
        print(place, outcome)
    print('下一步提议 read_section("plan")，本步读取原表 0 次')
else:
    print("等待确认，暂留第一版；当前暂停交付")

print("沿用闭馆回执", opening_receipt["id"], "新增查询 0 次")
```

默认运行的完整输出如下。

```text
家人插话：尽量少排队，来回走路也要算。
助手追问：等多久换地方？多久坐一会儿？一天大概走多少？
家人确认第二版，午休仍为 13:00–15:00
周二故宫 75 → 55 分钟，暂用短线
周五颐和园 85 → 55 分钟，暂用短线
下一步提议 read_section("plan")，本步读取原表 0 次
沿用闭馆回执 call_hours_1 新增查询 0 次
```

把四段步行画到一条线上。去程衔接、园内两段、返程衔接之间都安排坐休。15 分钟是练习给的排队预测。

## 改一处再运行

把 `forecast_queue` 改成 16，两个上午都走休整分支。复原为 15，再把 `confirmed` 改成 `False`，此时应该在追问后等待。

## 完成时核对

用 15 和 16 分钟核对等待边界。再将园内分段改为 `(21, 14)`。全天仍是 55 分钟，最长连续步行已经越界。三次都观察复用的闭馆回执和原表的读取次数。 [家庭确认](../design/learning-workbench/beijing-sources.html#family)

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

复跑 5 条回归用例。选一条正常查询，从提议读到最终回答，记录调用和 token 数量。在失败用例里标出被拦住的那一步。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/10-mini-agent-runtime/docs/week20.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/10-mini-agent-runtime
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 20
```

5 条回归用例可复跑；工具调用有 Trace；危险操作被拦截；其中一条用例记录单次任务的模型调用次数与 token 消耗。

</details>

下一周把工具、角色和费用写在同一个地方，让程序统一检查。

[继续第 21 周](w21-theory.md)

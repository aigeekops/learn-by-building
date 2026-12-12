# 第 25 周实践 · 在相同的回复序列上比较一次与两次尝试

[30 周目录](README.md) · [本周原理](w25-theory.md)

两种运行规则共享同一个 replies 列表。用最多尝试次数控制可以读到列表里的第几条。

## 先运行

把这段 Python 复制到 `week25.py`，保存后按[目录里的运行方法](README.md)执行。

```python
max_attempts = 1
replies = [{"ok": "true"}, {"ok": True}]
outcome = "失败"

for attempt, reply in enumerate(replies[:max_attempts], start=1):
    valid = type(reply["ok"]) is bool
    if valid:
        print(f"第 {attempt} 次，校验通过")
        outcome = "完成"
        break
    print(f"第 {attempt} 次，ok 需要布尔值")

print("结果", outcome)
```

第一次运行会显示下面的结果。

```text
第 1 次，ok 需要布尔值
结果 失败
```

## 改一处再运行

把 `max_attempts = 1` 改成 `max_attempts = 2`，保存再运行。改之前先猜哪行会变。

```text
第 1 次，ok 需要布尔值
第 2 次，校验通过
结果 完成
```

第一条回复完全相同。多一次尝试让这个固定例子通过，也多用一次模型调用。复跑整批时要同时记录两项。

## 完成时核对

把第一条也改为 `True`，确认允许重试时仍然在第一次完成。把本例的通过状态、失败字段和尝试次数并排记下。到项目里只改运行规则，复用第 20 周的五条用例做两轮对照，把记录带到第 27 周计算通过率。

## 同时算通过数和尝试数

给两套规则分别跑三条回复序列。第一条第一次就是真布尔值。第二条先是字符串、后来是真布尔值。第三条连续两次是字符串。每条都写下第一处差异、最终结果、模型尝试次数。把你写的表与仓库的同类 Trace 对照，标出哪一项靠多花一次调用才改善。

<details>
<summary>核对两套规则的代价</summary>

一次上限时，通过 1/3，总共尝试 3 次。两次上限时，通过 2/3，总共尝试 5 次。只有第二条改善。第三条也多消耗一次，但最后仍失败。汇报时两列一起保留，便于判断重试是否值得。

七日行程的补丁实验固定尝试规则，修改闭馆规则的行号换算，再用同三条验收用例复测，结果从 2/3 到 3/3。两张表各写清改动、固定条件和分母，再决定该加一次校验反馈，还是先修代码。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

用课程的固定回归集对照两套 Harness。挑一个改善的用例和一个仍失败的用例，分别定位两版 Trace 的分岔。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/11-coding-agent/docs/week25.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/11-coding-agent
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 25
```

同一模型换两套 Harness 的成功率对比；失败分布可解释（复用 W20 用例）。

</details>

当任务超过一条直线，步骤之间有依赖，下一周就要决定哪些可以同时做，哪些得等。

[继续第 26 周](w26-theory.md)

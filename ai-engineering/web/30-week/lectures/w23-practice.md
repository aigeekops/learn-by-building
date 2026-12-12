# 第 23 周实践 · 用一个 0 找到显示条件的问题

[30 周目录](README.md) · [本周原理](w23-theory.md)

当 use_none_check 关闭时，显示使用假值回退。打开后明确检查 None。三条预期结果保持一致。

## 先运行

把这段 Python 复制到 `week23.py`，保存后按[目录里的运行方法](README.md)执行。

```python
use_none_check = False


def display(count):
    if use_none_check:
        return "待统计" if count is None else str(count)
    return str(count or "待统计")


cases = [(0, "0"), (None, "待统计"), (3, "3")]
passed = 0
for value, expected in cases:
    actual = display(value)
    passed += actual == expected
    print(f"{value!r} -> {actual}，应为 {expected}")

print(f"通过 {passed}/{len(cases)}")
```

第一次运行会显示下面的结果。

```text
0 -> 待统计，应为 0
None -> 待统计，应为 待统计
3 -> 3，应为 3
通过 2/3
```

## 改一处再运行

把 `use_none_check = False` 改成 `use_none_check = True`，保存再运行。改之前先猜哪行会变。

```text
0 -> 0，应为 0
None -> 待统计，应为 待统计
3 -> 3，应为 3
通过 3/3
```

旧条件把 0 当成了假。改后，只有缺少数据时显示「待统计」。对照同一份测试可以看见修复消除了哪一条错误。

## 完成时核对

保存 0、缺值、3 三组输入的预期和两轮结果，圈出唯一变化的一格。短报告里指出哪条条件导致 0 被当成缺值，并用通过数核对另外两条情况。下一周再看执行这些检查的程序可以访问哪些文件。

## 固定验收条件，再请助手给补丁

两次运行保留相同的 0、`None`、3，再加一个原先正确的正数 5。第一轮保留旧判断，第二轮启用显式的 `None` 判断。把每条的预期、实际和分支写成报告。接着在配套项目读一遍零值 Issue，先在测试记录里定位错误，再审查它给的 diff。

<details>
<summary>核对是哪个输入变了</summary>

增加 5 后，旧实现通过三条，显式判断通过四条。只有 0 的结果应改变。写一段复查说明时，可以指出旧条件为什么把这次输入看成了缺值，以及其余三条结果为什么保持。

把故宫行程里的失败报告并排放好。数组下标 0 打印成“文件第 0 行”，预期为第 1 行，修复是展示时用 `index + 1`。本例统计了 0 项，预期就是“0”，修复是只让 `None` 显示占位。把原输入分别交回修复版，核对正确通过的用例。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

用项目自带的示例仓库复跑一次只读分析。检查报告中有定位证据、建议 diff、测试结果和访问记录。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/11-coding-agent/docs/week23.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/11-coding-agent
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 23
```

完成一个真实 Issue；有 diff 与 Trace；越权路径被拒绝。

</details>

如果下一步要允许助手实际执行检查，先给它一个有范围、有限时的工作区。

[继续第 24 周](w24-theory.md)

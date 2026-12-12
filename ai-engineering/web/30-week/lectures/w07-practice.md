# 第 7 周实践 · 追踪两次相加与归一化

[30 周目录](README.md) · [本周原理](w07-theory.md)

把注意力、前馈的支路结果先给定，专心观察数据从哪一步传到下一步。

## 先运行

把这段 Python 复制到 `week07.py`，保存后按[目录里的运行方法](README.md)执行。

```python
from math import sqrt


def add_residual(base, branch):
    if len(base) != len(branch):
        raise ValueError("维度不一致")
    return [a + b for a, b in zip(base, branch)]


def normalize(values):
    mean = sum(values) / len(values)
    variance = sum((x - mean) ** 2 for x in values) / len(values)
    return [(x - mean) / sqrt(variance + 0.00001) for x in values]


inputs = [2, 4]
attention = [1, 0]
feedforward = [0, 1]

first_sum = add_residual(inputs, attention)
middle = normalize(first_sum)
print("第一次相加", first_sum)
print("归一化后", [round(x, 2) for x in middle])

try:
    second_sum = add_residual(middle, feedforward)
except ValueError as error:
    print("第二次相加失败", error)
else:
    print("第二次相加", [round(x, 2) for x in second_sum])
    print("输出", [round(x, 2) for x in normalize(second_sum)])
```

第一次运行会显示下面的结果。

```text
第一次相加 [3, 4]
归一化后 [-1.0, 1.0]
第二次相加 [-1.0, 2.0]
输出 [-1.0, 1.0]
```

## 改一处再运行

把 `feedforward = [0, 1]` 改成 `feedforward = [0]`，保存再运行。改之前先猜哪行会变。

```text
第一次相加 [3, 4]
归一化后 [-1.0, 1.0]
第二次相加失败 维度不一致
```

第二次相加发生在 middle 和 feedforward 之间。仅改后者时，第一轮的打印保持原样。用 len 检查长度，可以避免 zip 在短的一侧结束时丢掉别的格子。

## 完成时核对

把 `inputs → first_sum → middle → second_sum` 抄成一条线，在两次相加处标出另一边来自哪里。恢复 `feedforward = [0, 1]`，对照第二次相加约为 `[-1, 2]`。再试长度不匹配的支路，指出输出在哪一步停止。

## 让第二条支路把方向转过来

保留 `inputs = [2, 4]` 和 `attention = [1, 0]`，把 `feedforward` 改成 `[0, -3]`。提前写下两次相加分别使用的旧向量，再观察这次输出的正负号。额外直接调用一次 `normalize([5, 5])`，检查两个相同值有没有引发除以零。

<details>
<summary>核对两次归一化</summary>

第一次相加得到 `[3, 4]`，中间状态约为 `[-1, 1]`。第二次相加约为 `[-1, -2]`，第一个数反而更大，输出约为 `[1, -1]`。归一化两个 5 时，每项减去均值后都是 0，分母通过很小的 `epsilon` 保持为正，结果为两个 0。

</details>

## 只验最后一行能抓住接线错误吗？

恢复 `feedforward = [0,1]`。先运行正确接线，再把 `add_residual(middle, feedforward)` 的第一个参数临时换成 `inputs`。两次最终输出按两位小数都约为 `[-1,1]`，第二次相加却分别约为 `[-1,2]` 和 `[2,5]`。在相加后添加 `assert [round(v,2) for v in second_sum] == [-1,2]`，核对错误接线触发断言，恢复正确接线后通过。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

在项目的 Decoder Block 中打印两次残差前后的形状。用项目保存的样例核对中间张量，再跑因果性测试。

准备 Python 3.12。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。复跑「我想」的 Decoder Block，并核对 results/decoder_block.json。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/98240fa79cb794751aab3076423a98edd395c55c/labs/05-mini-transformer/docs/decoder_block.md)

```bash
git checkout --detach 98240fa79cb794751aab3076423a98edd395c55c
cd labs/05-mini-transformer
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install .
python -m unittest discover -s tests -t . -v
python examples/decoder_demo.py
```

对照两次残差与 LayerNorm 的位置，复跑 Decoder Block 的中间形状、输出与因果性测试。

</details>

下一周回头看模型的输入。文字来到这些模块之前，要先被切成可以编号的片段。

[继续第 8 周](w08-theory.md)

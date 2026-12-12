# 第 5 周实践 · 看隐藏单元怎样算出 XOR

[30 周目录](README.md) · [本周原理](w05-theory.md)

用手设好的两个隐藏单元做一次前向计算。`first` 和 `second` 对应原理页的两个中间值，`prediction` 是它们加权后的和。逐行打印预测，最后用第 3 周的均方误差量化差距。

## 先运行

把这段 Python 复制到 `week05.py`，保存后按[目录里的运行方法](README.md)执行。

```python
def relu(value):
    return max(0, value)


second_weight = 2
examples = [(0, 0, 0), (0, 1, 1), (1, 0, 1), (1, 1, 0)]
errors = []
for a, b, target in examples:
    first = relu(a + b)
    second = relu(a + b - 1)
    prediction = first - second_weight * second
    errors.append((prediction - target) ** 2)
    print(f"{a},{b} -> {prediction}")

print(f"损失 {sum(errors) / len(errors):.2f}")
```

第一次运行会显示下面的结果。

```text
0,0 -> 0
0,1 -> 1
1,0 -> 1
1,1 -> 0
损失 0.00
```

## 改一处再运行

把 `second_weight = 2` 改成 `second_weight = 1`，保存再运行。改之前先猜哪行会变。

```text
0,0 -> 0
0,1 -> 1
1,0 -> 1
1,1 -> 1
损失 0.25
```

第二个单元只在 (1,1) 时为 1。这个权重只影响那条记录。一条错 1，其余三条错 0，平方再平均得到 0.25。

## 用梯度修一次刚才的改动

保留 `second_weight = 1`，从 `(1, 1)` 这一行往回走。预测是 1、标签是 0、误差是 1。第二个隐藏值也是 1，所以权重每增加一点，预测就往下移动同样的量。其余三行的第二个隐藏值是 0，因此它们对这个权重的梯度贡献为 0。

按第 4 周的顺序，把平方误差对预测的变化率 2，乘上预测对 `second_weight` 的变化率 −1，再除以四条记录，得到均方误差的梯度 `−0.5`。用第 3 周的更新公式，取学习率 1，新权重就是 `1 − 1 × (−0.5) = 1.5`。

把 `second_weight` 改到 `1.5` 再跑一次。`(1, 1)` 的预测应为 `0.5`，另外三行的预测值不变。精确的损失是 `0.5² ÷ 4 = 0.0625`，程序按两位小数显示 `0.06`。这一步只调整了最后一层的一项权重，完整训练会再求出隐藏层权重的梯度。

## 完成时核对

留下三轮对照，记录四条预测、权重和损失。找出 `(1, 1)` 从正确到出错、再被拉回一半的那一行。能用两个隐藏值解释为什么其他三条预测保持原值，并从误差推得梯度 `−0.5`，就走完了前向、损失和更新这三步。最后恢复权重 2，核对损失回到 0。

## 改权重之前，先确认这条支路在工作

把 `second = relu(a + b - 1)` 里的门槛改成 3，分别让 `second_weight` 等于 1、2、5。记录两开时的第二个隐藏值和预测。再将门槛恢复成 1，比较调同一个权重能不能修复这一行。

<details>
<summary>核对误差为什么没有带来变化</summary>

门槛为 3 时，第二个隐藏值总是 0，两开时的预测一直为 2，平均损失为 1。恢复门槛 1 后，隐藏值变成 1，输出权重从 1 改为 2 就能把预测从 1 拉回 0。用这个对照解释为什么排查训练要保留中间值。

</details>

## 把四种输出放回七日行程

输入两位分别表示缺少家人确认、缺少景区规则，1 表示缺。先填两列，对照 XOR 和两份材料都齐备时的输出。00、01、10、11 的 XOR 目标依次为 0、1、1、0，两份齐备的目标依次为 1、0、0、0。请用 11 说明为何两个依据都缺时，还是会得到 XOR 的 0。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

课程项目从同一份初值分别用标量版和矩阵版训练 XOR。对照每版的四个预测、损失曲线和同机耗时。Softmax 实验则核对一行分数变成概率后总和为 1。

准备 Python 3.12。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。训练和 Softmax 的输出写入 results/，计时脚本记录同机两版的中位耗时。 [查看 GitHub 代码](https://github.com/aigeekops/building-ai-systems-from-scratch-map/tree/4882b6ffb729fb417777b92696d272881ff39d95/labs/04-mini-mlp)

```bash
git checkout --detach 4882b6ffb729fb417777b92696d272881ff39d95
cd labs/04-mini-mlp
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install .
python -m unittest discover -s tests -t . -v
python examples/xor.py
python examples/benchmark.py
```

同初值下两版 XOR 的曲线和预测一致。对照同机训练耗时，并验证极端分数的 Softmax 行和仍为 1。

</details>

第 6 周依然要把几个数加权相加。试着留意这次权重从哪里来，当前 token 查找的内容变化时，取回的结果也会变。

[继续第 6 周](w06-theory.md)

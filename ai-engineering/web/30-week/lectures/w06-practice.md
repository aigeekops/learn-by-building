# 第 6 周实践 · 遮住后一个位置，重算注意力

[30 周目录](README.md) · [本周原理](w06-theory.md)

下面用了第 2 周的点积。除以键维度的平方根后，再把能看的位置换成指数分数。遮住的位置用 0。

## 先运行

把这段 Python 复制到 `week06.py`，保存后按[目录里的运行方法](README.md)执行。

```python
from math import exp, sqrt

mask_future = True
query = [1, 0]
keys = [[1, 0], [0, 1]]
values = [10, 40]
position = 0

factors = []
for index, key in enumerate(keys):
    score = sum(q * k for q, k in zip(query, key)) / sqrt(len(key))
    if mask_future and index > position:
        factors.append(0)
    else:
        factors.append(exp(score))

weights = [factor / sum(factors) for factor in factors]
result = sum(weight * value for weight, value in zip(weights, values))
print(f"权重 {weights[0]:.2f}, {weights[1]:.2f}")
print(f"取回的值 {result:.2f}")
```

第一次运行会显示下面的结果。

```text
权重 1.00, 0.00
取回的值 10.00
```

## 改一处再运行

把 `mask_future = True` 改成 `mask_future = False`，保存再运行。改之前先猜哪行会变。

```text
权重 0.67, 0.33
取回的值 19.91
```

第一次的 10 完全来自第一个位置。第二次把第二个位置也计入分母，两个权重都改变，40 也对结果有了贡献。

## 完成时核对

留下两轮的分数计算、注意力权重和取回值。恢复掩码，把第二个值从 40 改为 400，再跑一次。权重仍是 `[1.00, 0.00]`，输出仍是 10。这就核对了一个前缀不变的例子。进入第 7 周时，注意力模块的输出会接到第一次残差相加。

## 让未来位置变得更显眼

把练习中的第二个键从 `[0, 1]` 改成 `[2, 0]`，值从 40 改成 400。固定 `position = 0`，分别开和关因果掩码。记录 Q 与两个 K 的点积、归一化后的两项权重、最终输出。再给自己的实现写一条断言，要求掩码打开时，无论怎样改将来位置的 K、V，第一个位置的输出始终是 10。

<details>
<summary>核对掩码保护的那一格</summary>

点积是 1 和 2。开掩码后权重仍是 1、0，输出是 10。关掩码后，第二个位置的权重约 0.67，输出变成约 271.21。若打开掩码后输出也变了，回到计算权重的那一行，检查被遮住的项是否真的从分母移除。

</details>

## 预算词在第二个位置

到周实验选择「预算位置」，这次查询位于索引 1，令 Q=[1,1]。索引 0 的「4 小时」有 K=[1,1]、V=[4,0]，索引 1 的「两周」有 K=[1,−1]、V=[0,4]。再画出索引 2 的未来位置。开启因果掩码，先猜只把未来 V 从 [40,0] 改成 [400,0] 会不会改变第一个输出分量。

验收时圈出可读的索引 0、1。两项点积为 2、0；三项权重约为 [0.8044,0.1956,0]。两次输出都约为 [3.2177,0.7823]。关闭掩码再做同一改动，应看见未来项取得非零权重并改变输出。在 GPU 镜头对照：四条有效线程负责这两个可见键的四个乘积。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

复跑项目中的单头与多头测试，先找到查询和键相乘后每行有几列，再看前缀不变性测试怎样比较同一前缀。

准备 Python 3.12。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。安装 NumPy 并运行「我想」算例。结果写到 results/attention.json。 [查看 GitHub 代码](https://github.com/aigeekops/building-ai-systems-from-scratch-map/tree/9f39d0e673ac7760c922b1065d304a13f10f7da8/labs/05-mini-transformer)

```bash
git checkout --detach 9f39d0e673ac7760c922b1065d304a13f10f7da8
cd labs/05-mini-transformer
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install .
python -m unittest discover -s tests -t . -v
python examples/i_want.py
```

复现第 2 周算例的权重和输出，核对单头与多头形状，并用前缀不变性单测验证因果掩码。

</details>

第 7 周把注意力装进一整个 Transformer 模块，再看它的输出如何接给下一层。

[继续第 7 周](w07-theory.md)

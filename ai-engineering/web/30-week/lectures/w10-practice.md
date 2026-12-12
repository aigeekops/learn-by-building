# 第 10 周实践 · 给输入翻倍，比较 RMSNorm 的结果

[30 周目录](README.md) · [本周原理](w10-theory.md)

程序先打印原数，再打印均方根和处理后的数。本例只算 RMSNorm 的尺度部分。

## 先运行

把这段 Python 复制到 `week10.py`，保存后按[目录里的运行方法](README.md)执行。

```python
from math import sqrt

scale = 1
values = [3 * scale, 4 * scale]
mean_square = sum(x ** 2 for x in values) / len(values)
rms = sqrt(mean_square)
epsilon = 0.00001
denominator = sqrt(mean_square + epsilon)
normalized = [x / denominator for x in values]

print("输入", values)
print(f"均方根 {rms:.2f}")
print(f"实际分母 {denominator:.6f}（ε={epsilon:.5f}）")
print("处理后", [round(x, 2) for x in normalized])
```

第一次运行会显示下面的结果。

```text
输入 [3, 4]
均方根 3.54
实际分母 3.535535（ε=0.00001）
处理后 [0.85, 1.13]
```

## 改一处再运行

把 `scale = 1` 改成 `scale = 2`，保存再运行。改之前先猜哪行会变。

```text
输入 [6, 8]
均方根 7.07
实际分母 7.071069（ε=0.00001）
处理后 [0.85, 1.13]
```

第二轮的均方根约是两倍。分子和分母同时放大，输出到两位小数保持一致。真实模型还会比较受改动影响的损失和资源。

## 完成时核对

把输入、均方根和输出并排记下，用原理页的公式验算 `[3, 4]`。再假设 8 个专家每个 100 万参数、每个 token 选 2 个，写出专家总量 800 万和单 token 激活量 200 万，注明共享层另计。第 11 周会用同样的对照方法，只改变训练数据的处理方式。

## 用恒定向量把两种归一化区分开

把练习中的输入改成 `[4, 4]`。另写一个 `normalize_centered`，先减均值，再除以 `sqrt(variance + epsilon)`。比较第 7 周的写法和本周写法对 `[3, 4]`、`[4, 4]` 各自得到什么。把直观差异记成一条断言，提交输入、两个结果和你检验的性质。

<details>
<summary>核对恒定输入</summary>

第 7 周的例子得到 `[0, 0]`，本周得到约 `[1, 1]`。对 `[3, 4]`，前者约为 `[-1, 1]`，后者约为 `[0.85, 1.13]`。让断言检查前者去掉了均值、后者保留两个正值，计算时给小数留出误差。

</details>

## 全零输入到底除以多少？

把 `values` 改为 `[0,0]`。在分母取平方根之前先代入：均方是 0，加上 ε=0.00001，实际分母约为 0.003162。两个 0 除以这个正数，输出仍为 [0,0]。再到周实验输入 [4,4]：RMSNorm 的输出约为 [1,1]，LayerNorm 两项先减去均值 4，输出为 [0,0]。留下实际分母和这两组输出，说明稳定项在哪一步参与计算。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

复跑项目里的部件对照，保存同数据和步数下的 loss 与参数量。记录显存估算用了哪种精度和哪些存储项。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。这份练习需要 NumPy。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/06-mini-gpt/docs/week10.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/06-mini-gpt
python3 -m pip install -r requirements-gpt.txt
python3 -m unittest discover -s tests -t . -v
python3 examples/continue_gpt.py 10
```

换成 RoPE 或 RMSNorm 的前后对照；loss、参数量与激活参数可复跑；显存只做估算并写清假设（不做本机实测对照）。

</details>

能公平对照模型，前提是输入数据一样。第 11 周先把训练和检查用的数据分好。

[继续第 11 周](w11-theory.md)

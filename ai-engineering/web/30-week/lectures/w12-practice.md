# 第 12 周实践 · 手算一次 LoRA 的两段变换

[30 周目录](README.md) · [本周原理](w12-theory.md)

已知这个输入的基础输出是 [10, 20]。先按第 2 周的点积算中间值，再将展开的改动加到基础输出上。

## 先运行

把这段 Python 复制到 `week12.py`，保存后按[目录里的运行方法](README.md)执行。

```python
inputs = [1, 2, 3]
base = [10, 20]
compress = [1, 0, 1]
expand = [1, 2]
middle = sum(x * weight for x, weight in zip(inputs, compress))
delta = [weight * middle for weight in expand]
output = [old + change for old, change in zip(base, delta)]

print("中间值", middle)
print("改动", delta)
print("最后的输出", output)
```

第一次运行会显示下面的结果。

```text
中间值 4
改动 [4, 8]
最后的输出 [14, 28]
```

## 改一处再运行

把 `expand = [1, 2]` 改成 `expand = [0, 2]`，保存再运行。改之前先猜哪行会变。

```text
中间值 4
改动 [0, 8]
最后的输出 [10, 28]
```

先缩小的结果与第二个输出都保持原值。看看哪一行负责展开，哪一行把改动加回基础输出。

## 完成时核对

在 3 → 1 → 2 的两条箭头下面分别写 3 个和 2 个可训练权重。把算好的改动量与冻结的两项基础输出分列记录。再算输入和输出均为 4096、中间为 8 时需要多少可训练参数，核对总数为 65,536。

## 往旁路增加一个中间数

保留原来的压缩和展开，在同一输入上再加一个中间数。第二个压缩向量取 `[0, 1, 0]`，展开方向取 `[-1, 0.5]`。先算两条旁路各自产生的增量，再自己改代码把它们都加到基础输出上。用断言验证基础输出始终为 `[10, 20]`，最后单独数两条旁路一共有多少可训练数。

<details>
<summary>核对两条增量</summary>

第一条仍是 `[4, 8]`。第二条先得到 2，再得到 `[-2, 1]`。总增量为 `[2, 9]`，输出为 `[12, 29]`。两条压缩各 3 项、展开各 2 项，一共 10 项。

用周实验的同一输入 `[1,2,3]` 填写两行。rank 1 的基础输出、增量、最终输出依次为 `[10,20]`、`[4,8]`、`[14,28]`；rank 2 依次为 `[10,20]`、`[2,9]`、`[12,29]`。旁路可训练项分别为 5、10，原矩阵都有 6 项。写下在哪个秩下旁路已经超过原矩阵，再到课程项目分别记录可训练项和冻结项。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

用课程报告比较冻结全精度与冻结 NF4 基座的 LoRA。记录哪些参数能训练、前后损失及实验是在 CPU 上怎样复跑的。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。这份练习需要 NumPy。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/07-mini-llm-lab/docs/week12.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/07-mini-llm-lab
python3 -m pip install -r ../06-mini-gpt/requirements-gpt.txt
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 12
```

按以下自查点复跑本地实验，并在报告中区分实测、模拟和引用的公开数据。

</details>

有时一道题有两个看起来可用的回答。下一周用成对偏好来告诉模型更想看到哪一种。

[继续第 13 周](w13-theory.md)

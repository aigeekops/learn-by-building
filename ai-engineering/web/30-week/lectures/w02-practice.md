# 第 2 周实践 · 让两条记录用同一套权重算分

[30 周目录](README.md) · [本周原理](w02-theory.md)

把两行输入和同一组权重交给程序。`for` 第一次把 `[1, 3]` 赋给 `row`，第二次换成 `[4, 0]`。每次用 `row[0]` 和 `row[1]` 取这一行的两列。

## 先运行

把这段 Python 复制到 `week02.py`，保存后按[目录里的运行方法](README.md)执行。

```python
rows = [[1, 3], [4, 0]]
weights = [2, 1]

for row in rows:
    first = row[0] * weights[0]
    second = row[1] * weights[1]
    print(first + second)
```

第一次运行会显示下面的结果。

```text
5
8
```

## 改一处再运行

把 `weights = [2, 1]` 改成 `weights = [2, 0]`，保存再运行。改之前先猜哪行会变。

```text
2
8
```

两轮的行顺序相同，所以第一行是 A，第二行是 B。第二列权重归零，只有 A 失去了第二列的 3 分。把这种逐行计算搬进 NumPy 时，可以先用这两个结果检查矩阵的行列有没有放反。

## 完成时核对

先写下两行手算过程和两组程序结果，说明第二项权重归零后为什么只有 A 变了。恢复权重 `[2, 1]`，再添加一行 `[0, 2]`。运行前先猜第三行，应得到 2 分，前两行仍是 5 和 8。行数可以增加，每行的列数要继续和权重的项数对齐。

## 两列调换以后

先加入记录 C `[0, 4]`。保持权重 `[2, 1]`，记下三个分数。再把每条记录的两列都调换，权重也调成 `[1, 2]`，对照两次分数。最后故意只调输入，恢复 `[2, 1]`，看哪两条记录的先后次序变了。

<details>
<summary>核对三个向量</summary>

原次序和两边都调换时，分数都应为 `[5, 8, 4]`。最后一次变成 `[7, 4, 8]`，B 从最高变为最低，C 从最低变为最高。数组形状从始至终都合法，能发现错位的是分数对照和列的含义。

</details>

## 两份候选同得 4 分

保留开头两条记录，把权重设为 `[1,1]`。先给 A 写出 `1+3`，再给 B 写出 `4+0`。程序应按输入顺序输出两个 4。把同分结果带回行程草案，记下先翻哪份材料，再打开开放规则核对是否适用 10 月 18 日。若还保留了 C `[0,4]`，它也应并列，可用周实验复核三项。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

打开含实测输出的 Notebook。先找一行输入和一列权重，手算一个元素，再逐格运行。随后看广播（同一行偏置如何加给多行）、指数溢出的例子以及梯度核对。

下载固定版本的 Notebook。命令在 numpy-math.ipynb 所在目录运行，使用 Python 3.12。 [打开 Notebook](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/c9fae2a538b5b67b9373430ea14dbd51b5440bfb/labs/02-numpy-math/README.md) · [下载 .ipynb · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/releases/download/w02-numpy-v1/numpy-math.ipynb)

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install numpy==2.2.6 ipykernel==6.30.1 nbconvert==7.16.6
python -m nbconvert --to notebook --execute numpy-math.ipynb --output numpy-math.executed.ipynb
```

注意力、前馈投影、词表损失和梯度都与手算一致。能复现广播错位、过小步长与指数溢出。Notebook 从空内核可重跑。

</details>

把「输入 × 权重」这一步带到第 3 周。下一课只留一项输入 1，加上目标 3，就可以追踪预测偏低时权重怎样改变。

[继续第 3 周](../articles/08-梯度下降-手算一次更新.md)

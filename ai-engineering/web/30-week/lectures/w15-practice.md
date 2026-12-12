# 第 15 周实践 · 数一数缓存前后处理了几个位置

[30 周目录](README.md) · [本周原理](w15-theory.md)

first_length 是原提示的长度。后面的循环模拟追加两个位置，分别计算每步新做 K/V 的位置数。

## 先运行

把这段 Python 复制到 `week15.py`，保存后按[目录里的运行方法](README.md)执行。

```python
use_cache = True
first_length = 3
new_positions = 2
work = [first_length]

for step in range(1, new_positions + 1):
    if use_cache:
        work.append(1)
    else:
        work.append(first_length + step)

print("本轮计算的位置数", work)
print("位置数合计", sum(work))
```

第一次运行会显示下面的结果。

```text
本轮计算的位置数 [3, 1, 1]
位置数合计 5
```

## 改一处再运行

把 `use_cache = True` 改成 `use_cache = False`，保存再运行。改之前先猜哪行会变。

```text
本轮计算的位置数 [3, 4, 5]
位置数合计 12
```

本程序比较的是位置数。对模型还要检查缓存和重算给出的候选分数能否对齐，再查看测得的时延、吞吐与显存。

## 完成时核对

保留两组位置计数 `3、4、5` 和 `3、1、1`，说明两组第一项为何相同。再画 A、B、C 的时间线，圈出 C 能加入的第一轮。前一张表记录缓存计算，后一张图记录请求如何排队。第 16 周从用户的等待时间继续看。

## 从三字提示改成四字提示

取 `first_length = 4`、`new_positions = 3`，分别跑缓存和重算。写下两列位置序列和总计算量。再把上面的内存估算写成一个接收「层数、KV 头数、头宽、token 数、字节数」的函数，核对 4 个 KV 头和 8 个 KV 头的两条结果。

<details>
<summary>核对两个计量单位</summary>

缓存版位置数是 `[4, 1, 1, 1]`，合计 7。重算是 `[4, 5, 6, 7]`，合计 22。末轮 Q 要读取 7 项 K、V。批量 1、16 层、4 个 KV 头、头宽 64、每值 2 B 时，这 7 个位置占 `7 × 16 × 4 × 64 × 2 × 2 = 114688 B`，即 112 KiB；头数加倍为 224 KiB。另将缓存长度改成 1024，才分别是 16 MiB 和 32 MiB。

周实验的数值核验另取一个便于手算的标量头。第 i 个位置的 K、V 都取 i（从 1 编号），最后一个 Q 取 1。对 1 到 7 的键做 softmax，再按比例加权值，两种投影方式都得到约 6.424412。提交这对输出、各轮投影数与字节估算的条件。回到模型项目，对同一前缀分别运行缓存和重算，并比较下一位置的候选分数。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

项目有本机的缓存、调度对照和公开 GPU 记录。先核对候选分数，再在表中写明哪些是本机数、哪些来自公开记录。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。这份练习需要 NumPy。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/07-mini-llm-lab/docs/week15.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/07-mini-llm-lab
python3 -m pip install -r ../06-mini-gpt/requirements-gpt.txt
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 15
```

按以下自查点复跑本地实验，并在报告中区分实测、模拟和引用的公开数据。

</details>

模型有结果以后，要一段段送到用户手上。第 16 周比较两个不同时间发生的超时。

[继续第 16 周](w16-theory.md)

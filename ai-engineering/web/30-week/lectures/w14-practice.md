# 第 14 周实践 · 把两个四位编号放进一个字节

[30 周目录](README.md) · [本周原理](w14-theory.md)

把高位编号乘 16，再把低位编号加上去。拆出高位用整除，剩下的余数就是低位。

## 先运行

把这段 Python 复制到 `week14.py`，保存后按[目录里的运行方法](README.md)执行。

```python
levels = (3, 12)
first_high = True
high, low = levels if first_high else levels[::-1]
packed = high * 16 + low
nibbles = (packed // 16, packed % 16)
restored = nibbles if first_high else nibbles[::-1]

print(f"一个字节 {packed:08b}，十进制 {packed}")
print("拆出的编号", restored)
```

第一次运行会显示下面的结果。

```text
一个字节 00111100，十进制 60
拆出的编号 (3, 12)
```

## 改一处再运行

把 `levels = (3, 12)` 改成 `levels = (15, 0)`，保存再运行。改之前先猜哪行会变。

```text
一个字节 11110000，十进制 240
拆出的编号 (15, 0)
```

每四位保存一个编号。拆回正确编号后，还要查同一张表才能得到对应的近似权重。

## 完成时核对

用 (0, 15) 验证高位和低位顺序，预期打包得到 00001111，拆出的顺序仍为 (0, 15)。

## 刻度缩小时，先检查范围

先恢复 `levels = (3, 12)`，只切换 `first_high`。课堂先放高位得到 `0x3C`（60），配套 `pack_nf4()` 先放低位得到 `0xC3`（195）。用 `assert restored == levels` 在两次运行都检查编号。如果把 0.31 按 0.2 的均匀刻度选成编号 2，重建为 0.40，误差为 0.09。这项误差在挑刻度时已经产生，两个编号打包和拆开仍可逐项一致。

原样跑打包。再写一个只用于本题的均匀量化器，令有符号编号范围是 −7 到 7。对 `[0.31, -0.47, 1.60]` 先除以刻度、四舍五入并限制到范围内，最后乘回刻度。刻度 0.2 和 0.1 分别跑一次，记下三个原数、编号、重建数和绝对误差。

<details>
<summary>核对中间两项和饱和点</summary>

刻度 0.2 时，编号为 `[2, -2, 7]`，重建约 `[0.40, -0.40, 1.40]`。刻度 0.1 时，编号为 `[3, -5, 7]`，重建约 `[0.30, -0.50, 0.70]`。前两项更接近，最后一项的误差从 0.20 增到 0.90。用这个结果解释刻度和表示范围的取舍。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

用项目保存、重新加载 4 位 Mini GPT。固定输入、并发与测量机器，记录文件大小、输出差异、延迟和吞吐。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。这份练习需要 NumPy。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/07-mini-llm-lab/docs/week14.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/07-mini-llm-lab
python3 -m pip install -r ../06-mini-gpt/requirements-gpt.txt
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 14
```

按以下自查点复跑本地实验，并在报告中区分实测、模拟和引用的公开数据。

</details>

第 15 周从权重转向生成时的中间结果，会算出缓存究竟省掉了哪些重复工作。

[继续第 15 周](w15-theory.md)

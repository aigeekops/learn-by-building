# 第 11 周实践 · 检查训练与检验有没有共用文本

[30 周目录](README.md) · [本周原理](w11-theory.md)

用列表的前两项训练，其余检查。先把它当作划分演示，实际项目会固定种子并记录分组。

## 先运行

把这段 Python 复制到 `week11.py`，保存后按[目录里的运行方法](README.md)执行。

```python
remove_duplicates = True
normalize_keys = True
documents = ["Python 入门", "向量检索", " python  入门 ", "来源核对"]

chosen = []
seen = set()
for text in documents:
    key = " ".join(text.lower().split()) if normalize_keys else text
    if remove_duplicates and key in seen:
        continue
    seen.add(key)
    chosen.append((text, key))

train = chosen[:2]
check = chosen[2:]
overlap = {key for _, key in train} & {key for _, key in check}

print(f"训练 {len(train)} 条，检验 {len(check)} 条")
print("两边重复", len(overlap))
```

第一次运行会显示下面的结果。

```text
训练 2 条，检验 1 条
两边重复 0
```

## 改一处再运行

把 `remove_duplicates = True` 改成 `remove_duplicates = False`，保存再运行。改之前先猜哪行会变。

```text
训练 2 条，检验 2 条
两边重复 1
```

关掉去重后，新增的检验资料与一条训练资料具有相同的比较键。保存两边的数据数量和交集，比只保存最终损失更容易发现这个问题。

## 完成时核对

在同一张表上写出去重开、关时各集合的条数与交集。程序只打印交集大小，你再用原始四行指出交集里是哪条文本。保存项目实际用的来源、划分规则和种子，后面比较微调效果时可重用同一份检验数据。

## 两种比较键得到的交集都可能为零

把 `remove_duplicates` 恢复为 `True`。保留第 1 条「Python 入门」和第 3 条「 python  入门 」的原始大小写及空格。先把 `normalize_keys` 设为 `False`，再恢复为 `True`，记录两次比较键与训练、检验的记录编号。周实验用 ␣ 标出所有空格。

<details>
<summary>核对交集和样本数</summary>

按原字符串比较，训练为 1、2，检验为 3、4，交集为 0。统一小写、去首尾空白并把内部连续空白合成一个空格后，第 1、3 条的键都是 `python 入门`。保留第 1 条，训练为 1、2，检验只剩 4，交集仍为 0。再把第三条改成「用 Python 起步」，两键会不同。对照两道题的来源、任务要求和参考答案，再决定是否应放在同一组。将这次判断、比较规则与项目的划分种子一并保存。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

按项目程序生成数据统计、去重报告和训练日志。在报告上填来源比例、训练 token 数量、步数与预算。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。这份练习需要 NumPy。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/06-mini-gpt/docs/week11.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/06-mini-gpt
python3 -m pip install -r requirements-gpt.txt
python3 -m unittest discover -s tests -t . -v
python3 examples/continue_gpt.py 11
```

数据统计与去重报告；训练脚本一键复跑；loss 监控与训练预算有记录。

</details>

前面训练模型时更新了很多参数。第 12 周会保留一个基础模型，只学一小块用来改任务表现的参数。

[继续第 12 周](w12-theory.md)

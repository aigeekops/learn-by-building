# 第 18 周实践 · 给故宫开放规则做一次出处核验

[30 周目录](README.md) · [本周原理](w18-theory.md)

打开周实验的「七日行程」，或把下面的 Python 保存为 `week18.py`。先预测按点积排第一的文件，再检查它的正文能否回答「故宫普通周一开放吗」。

## 先运行

```python
from math import hypot

metric = "dot"
has_source = True
query = (1, 0)
documents = {
    "七日草稿": ((4, 3), "草稿先写周一故宫、周二北海。"),
    "故宫开放规则": ((2, 0), "故宫通常周一闭馆，法定节假日除外。" if has_source else None),
}

def score(vector):
    product = sum(a * b for a, b in zip(query, vector))
    if metric == "cosine":
        return product / (hypot(*query) * hypot(*vector))
    return product

winner = max(documents, key=lambda key: score(documents[key][0]))
vector, body = documents[winner]
print(f"先查 {winner}，得分 {score(vector):.2f}")
print("读到", body or "仅有标题")
if winner == "故宫开放规则" and body:
    print("故宫普通周一闭馆 [#hours]")
else:
    print("缺少故宫开放规则原文")
```

默认输出如下。

```text
先查 七日草稿，得分 4.00
读到 草稿先写周一故宫、周二北海。
缺少故宫开放规则原文
```

## 让排名和原文各变一次

1. 把 `metric` 改成 `"cosine"`。第一名变成故宫开放规则，得分 1.00。核对第二行是否保留了法定节假日例外，再看最后一行引用。 [课堂原文](../design/learning-workbench/beijing-sources.html#hours)
2. 保留余弦，把 `has_source` 改成 `False`。第一名与分数不动，后两行改为「读到 仅有标题」「缺少故宫开放规则原文」。
3. 在工作台把 B 的向量长度从 2 改为 1。切换两种打分，看 B 的点积降到 1、余弦仍为 1。把候选文件、支持句和结论分成三列记下来。

## 迁移练习 · 查讲义出处

切到讲义检索的迁移练习。即使 `w02-practice.md` 排了第一，也要取得原文，查到加权算分的程序，再说它支持哪项练习。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

在项目文档里找一条答得出来、一条缺证据的查询。保留索引结果与引用，逐项核对回答中的事实在哪里。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/09-enterprise-rag/docs/week18.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/09-enterprise-rag
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 18
```

手算二维向量的 L2 范数和夹角的余弦值。找一组候选向量展示原始点积与余弦相似度的排序差异，并说明非零向量归一化后，点积等于归一化前向量的余弦相似度。回答带引用，检索命中与失败案例各保留一组。

</details>

只看两个例子还不知道整体检索表现。下一周先规定「该找到哪些」，再统计找到的比例。

[继续第 19 周](w19-theory.md)

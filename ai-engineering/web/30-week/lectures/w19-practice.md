# 第 19 周实践 · 用三份材料验收七日行程的检索

[30 周目录](README.md) · [本周原理](w19-theory.md)

周实验先选「七日行程 · 三份相关材料」。读前两份是 2/3，读前三份是 3/3。再切到「混入异地景点页」。下面的 Python 从这个有干扰的状态开始，把代码保存成 `week19.py` 就能重做实验。

## 先运行

```python
rerank = False
pool = 4
top_k = 3
candidates = ["家庭要求", "开放规则", "异地景点", "七日草稿"]
relevant = {"家庭要求", "开放规则", "七日草稿"}
scores = {"家庭要求": 1.0, "开放规则": 0.9, "七日草稿": 0.8, "异地景点": 0.1}

available = candidates[:pool]
ranked = sorted(available, key=scores.get, reverse=True) if rerank else available
top = ranked[:top_k]
hits = relevant.intersection(top)
print("候选", "、".join(available))
print("取到", "、".join(top))
print(f"读 {len(top)} 份，命中 {len(hits)}/{len(relevant)}，Recall@{top_k} {len(hits)/len(relevant):.2f}")
print("缺少", "、".join(sorted(relevant - hits)) or "无")
```

默认输出如下。

```text
候选 家庭要求、开放规则、异地景点、七日草稿
取到 家庭要求、开放规则、异地景点
读 3 份，命中 2/3，Recall@3 0.67
缺少 七日草稿
```

## 固定读取份数，对比三种结果

把 `rerank` 改成 `True`，仍从四份里读三份。七日草稿进入第三位，命中 3/3。再把 `pool` 改为 3，让七日草稿落在候选池之外。虽然还开着重排，仍只命中 2/3。最后恢复四份候选，关闭重排，改为读四份；这次得到了三份相关材料，也读了一份异地景点。

验收时请交两行，第一行写候选，第二行写实际取得的材料。圈出「候选里有、但没排进来」和「候选里就没有」各是哪次；仅凭最后的 2/3 无法区分。

## 迁移练习 · 讲义检索

在工作台换成「迁移 · 四份相关讲义」。依次读三、四份，核对从 3/4 到 4/4 多用了几份上下文。再选混入无关资料，固定读三份，检查重排前后的 2/4 和 3/4。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

把项目固定评测集复跑一遍，记录重排前后每个问题的命中清单。合并检查时同时记录 K 和相关标注。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/09-enterprise-rag/docs/week19.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/09-enterprise-rag
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 19
```

评测集固定；Recall 与相关性报告可复跑；Reranker 前后有对比。

</details>

第 20 周让模型提出「查哪份资料」，再由程序决定能否调用工具并记录结果。

[继续第 20 周](w20-theory.md)

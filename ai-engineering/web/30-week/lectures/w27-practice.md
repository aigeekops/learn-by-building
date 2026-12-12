# 第 27 周实践 · 让两版在同一批用例上逐项对照

[30 周目录](README.md) · [本周原理](w27-theory.md)

本周「周实验」先跑家庭行程的四项回归。闭馆规则引用第 1 行，缺开放依据时暂停，13:00 整回到住处算准时，选择「只看」时写入 0 次。保留行号修复，再让「只看」发生一次写入。比较两份 3/4 报告，找出修好的用例和退步的用例。

下方可编辑 Python 使用另一套五条通用用例做迁移练习。周实验的「固定评测集」也可以切到这五条或原来的两周排课案例。True 表示用例符合预期，包括正确拒绝一次无权限请求。

## 先运行

把这段 Python 复制到 `week27.py`，保存后按[目录里的运行方法](README.md)执行。

```python
fix_empty = True
cases = [
    ("正常查询", True, True),
    ("空资料", False, fix_empty),
    ("权限检查", True, True),
    ("预算检查", True, True),
    ("工具超时", False, False),
]

old_count = sum(old for _, old, _ in cases)
new_count = sum(new for _, _, new in cases)
changed = [name for name, old, new in cases if old != new]
total = len(cases)

print(f"改前 {old_count}/{total}，改后 {new_count}/{total}")
print(f"变化 {(new_count - old_count) / total * 100:.0f} 个百分点")
print("结果有变的用例", changed)
```

第一次运行会显示下面的结果。

```text
改前 3/5，改后 4/5
变化 20 个百分点
结果有变的用例 ['空资料']
```

## 改一处再运行

把 `fix_empty = True` 改成 `fix_empty = False`，保存再运行。改之前先猜哪行会变。

```text
改前 3/5，改后 3/5
变化 0 个百分点
结果有变的用例 []
```

一次变好对应一条可回看的用例。总数和其他用例的结果相同，所以 20 个百分点可以定位到「空资料」的那一条。

## 完成时核对

写下两版各通过几条、总数多少、哪一条发生变化。从持续失败的用例里挑一条，标出要查的 Trace 步骤。把规则、版本和评测成本一起记下，留到第 28 周为不同类型的失败打标签。

## 制造一次一升一降的回归报告

先跑现有五条。保留「空资料」的修复，把「权限检查」改为旧版通过、新版失败，再跑一次。输出一张逐例表，分别列出改善、退步和保持。总通过率相同时，也要让报告指明该回去看哪条 Trace。

<details>
<summary>核对同一个 3/5</summary>

这次改前和改后都是 3/5，变化 0 个百分点。「空资料」改善，「权限检查」退步。如果你的代码只输出百分比，补一条测试要求两个名字都出现在变化列表。

在周实验中还可以切到「迁移练习 · 两周学习计划」。旧版只有引用行号失败，三项通过。修好引用，再加入拒绝保存后仍写入的错误，结果也是 3/4。报告须同时指出引用改善、拒绝保存退步，并定位哪个输入产生了不应有的写入。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

以第 20 周用例做基线，使用课程项目扩充评测集。保存两版逐例结果，给随机运行记录范围。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/12-agent-evaluation/docs/week27.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/12-agent-evaluation
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 27
```

算出 5 条用例中一条结果翻转会使通过率变化 20 个百分点，说明样本数怎样影响单条用例的分量。用同一批用例对照两版，报告通过数、用例总数和逐例变化。评测有随机性时，在相同设置下重复运行并报告通过率范围。回归基线可复跑，失败样例能定位到步骤，并记录模型版本、硬件与单次评测成本。

</details>

第 28 周关注评分标准本身，先问一条答复怎样算正确，再检查资料访问是否遵守约定。

[继续第 28 周](w28-theory.md)

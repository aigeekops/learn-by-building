# 第 13 周实践 · 把偏好分差变成一次损失

[30 周目录](README.md) · [本周原理](w13-theory.md)

这里先把两个模型的分差给定，缩放系数取 1。math 模块里的 exp 和 log1p 分别计算指数与「加 1 后的对数」。

## 先运行

把这段 Python 复制到 `week13.py`，保存后按[目录里的运行方法](README.md)执行。

```python
from math import exp, log1p

policy_gap = 0.75
reference_gap = 0.25
margin = policy_gap - reference_gap
loss = log1p(exp(-margin))

print(f"相对分差 {margin:.2f}")
print(f"偏好损失 {loss:.3f}")
```

第一次运行会显示下面的结果。

```text
相对分差 0.50
偏好损失 0.474
```

## 改一处再运行

把 `policy_gap = 0.75` 改成 `policy_gap = -0.25`，保存再运行。改之前先猜哪行会变。

```text
相对分差 -0.50
偏好损失 0.974
```

同一个参考分差只减一次。相对分差变负后，指数里的负号使这个量变大，损失也跟着变大。

## 完成时核对

在原有对照表里记下被选中的回答、模型分差、参考分差和损失。从默认值开始，若互换两条回答的角色，两种分差都要反号。先预测损失，再试 `policy_gap = -0.75` 和 `reference_gap = -0.25`，应得到 0.974。另取回报 `[3, 1]`，减去平均值 2 得到组内相对回报 `+1、−1`，注明它们来自同组打分。

## 固定当前模型，只换参考分差

让 `policy_gap` 保持 0.75，参考分差依次用 0.25、0.75、1.25。自己写个小循环打印相对分差和损失。检查「当前模型均偏向被选中项」这件事，在三组里为什么对应不同损失。

<details>
<summary>核对损失的次序</summary>

相对分差依次是 0.50、0、−0.50，损失约为 0.474、0.693、0.974。最后交换第一组的两条答案，当前和参考的分差都取反，损失应当与第三组相同。

</details>

## 继续做课程项目

周实验里评审一直选甲。甲说「入门练习把两项乘积相加」，乙只列课程名称。保持训练分差不动，先看[第 2 周实践](w02-practice.md)的标题，再实际找到代码中的 `print(first + second)`。标题只能确认课名，代码能支持具体活动。将偏好标签、三次损失与核对到的这一行分别记录，带进项目比较偏好信号和可验证结果。

<details>
<summary>查看项目与验收</summary>

复跑简化 DPO 和组内优势实验。保留一条偏好与可核验结果不一致的记录，核对这两个训练信号各选择了哪条答案。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。这份练习需要 NumPy。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/07-mini-llm-lab/docs/week13.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/07-mini-llm-lab
python3 -m pip install -r ../06-mini-gpt/requirements-gpt.txt
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 13
```

按以下自查点复跑本地实验，并在报告中区分实测、模拟和引用的公开数据。

</details>

模型学好之后，每次生成多少步、权重和中间数据占多大，就是下一组问题。

[继续第 14 周](w14-theory.md)

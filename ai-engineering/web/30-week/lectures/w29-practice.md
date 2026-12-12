# 第 29 周实践 · 用一个请求编号追踪降级与成本

[30 周目录](README.md) · [本周原理](w29-theory.md)

故宫方案里，12:10 离开加 40 分钟回程，预计 12:50 回到东四。片中 CPU 将它换算成 730 + 40 = 770，和 13:00 对应的 780 比较。接下来记录服务故障这笔账。主调用计 1 分，备用计 2 分。用请求编号核对成本和最终回执。

## 先运行

把这段 Python 复制到 `week29.py`，保存后按[目录里的运行方法](README.md)执行。

```python
primary_timeout = False
budget = 3
spent = 1

print("请求 req-1")
if not primary_timeout:
    print("主模型完成")
elif spent + 2 <= budget:
    print("主模型超时，备用完成")
    spent += 2
else:
    print("主模型超时，预算不足，暂不可用")

print(f"费用 {spent}/{budget}")
```

第一次运行会显示下面的结果。

```text
请求 req-1
主模型完成
费用 1/3
```

## 改一处再运行

把 `primary_timeout = False` 改成 `primary_timeout = True`，保存再运行。改之前先猜哪行会变。

```text
请求 req-1
主模型超时，备用完成
费用 3/3
```

知道主模型的失败和费用以后，才判断备用要用的 2 分能否放进预算。日志保留用户最终收到的分支。

## 完成时核对

保持超时，再把预算改为 2。保留三种结果的请求编号、路线、状态和费用。写明演示采用的计费假设。

## 费用用完和上游超时，日志各长什么样

先用短程序跑「主模型超时，预算 3」与「主模型超时，预算 2」。两次都保持 `spent = 1`，记下最终分支和实际费用。到配套故障演练中找 r1、r2、r3、r4，记录它们的理由。再写一条配套单元测试，确认对已完成请求重复查询时，调用数和累计费用都相同。

<details>
<summary>核对两套计量的记录</summary>

短程序在预算 3 时走备用，最后为 3/3。在预算 2 时预算不足，最后为 1/2。配套项目的四个原因依次是 `upstream_timeout`、`circuit_open`、`ok`、`budget_limit`。前后两套例子的收费约定各自在源码里写明。

周实验把成功和预算拒绝都作为终态留在账本里。用两份独立账本，各跑一次主模型超时的 `req-1`，随后重放相同输入和编号。

| 服务预算 | 首次调用和回执 | 同编号重放 |
| --- | --- | --- |
| 3 单位 | 主模型 1 次、备用 1 次，成功，累计 3/3 | 返回成功方案，新增 0 次调用、0 单位 |
| 2 单位 | 主模型 1 次、备用 0 次，预算拒绝，累计 1/2 | 返回同一拒绝记录，新增 0 次调用、0 单位 |

另在学习时长表里把最后的核验时间从 60 改为 61 分钟，周总时长从 240 变为 241，后者应退回重排。分钟和服务计费单位分别记账。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

用课程服务执行一次受控的主模型中断演练。对照 Trace 里的降级、请求限额和恢复记录，核算单请求开销。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/13-production-ai/docs/week29.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/13-production-ai
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 29
```

一次上游算力/模型服务中断演练；超限与区域/访问边界有明确行为；能定位到单次请求并核算成本。

</details>

下一周把资料、路线、复核和交付接起来，跑完一次从需求到验收的项目。

[继续第 30 周](w30-theory.md)

# 第 30 周实践 · 给北京一家五口交付一份能复核的七日行程

[30 周目录](README.md) · [本周原理](w30-theory.md)

2027 年 10 月 17 日（周日）抵京，23 日（周六）返程。两位家长带着一个 3 岁孩子和两位老人住东四附近。最初家人确认每天上午一个主活动、13:00–15:00 回住处午休。看到第一版后，他们又明确了排队、连续步行和全天步行的界线。 [馆方规则快照](../design/learning-workbench/beijing-sources.html#hours) · [两轮家庭确认](../design/learning-workbench/beijing-sources.html#family) · [逐日草案](../design/learning-workbench/beijing-sources.html#plan)

## 先运行

把这段 Python 复制到 `week30.py`，保存后按[目录里的运行方法](README.md)执行。

```python
evidence = "齐备"                 # 齐备 / 缺开放规则 / 缺家庭约束 / 补开放规则后恢复
monday = "北海"                   # 试把初稿的“故宫”填回来
return_minutes = 770             # 自午夜起，770 是 12:50；试 779、780、781
queue_minutes = 15               # 周二预计排队，非实时客流
use_backup = False               # 改为近处备选，示例预计排队 5 分钟
longest_walk = 20                # 周二两次坐歇之间最长连续步行
onsite_walk = 35                 # 周二参观步行
transfer_walk = 20               # 周二去程与返程的接驳步行合计
consent = "只看"                  # 只看 / 保存行程

# 按第 20 周家人确认的第二版，全天分钟数包括往返接驳。
# 坐歇分开连续走段，包括去程接驳与参观之间、离园与返程接驳之间。
days = [
    ("17 日周日", "抵京", 5, 10, 5),
    ("18 日周一", monday, 10, 30, 10),
    ("19 日周二", "故宫上午短线", 10, 35, 10),
    ("20 日周三", "天坛", 10, 30, 10),
    ("21 日周四", "休整或附近散步", 5, 10, 5),
    ("22 日周五", "颐和园东宫门一侧平路", 10, 35, 10),
    ("23 日周六", "返程", 5, 10, 5),
]


def review(proofs):
    missing = [name for name in ("hours", "family", "plan") if name not in proofs]
    if missing:
        print("暂停：缺少 " + "、".join("#" + name for name in missing))
        return None

    reasons = []
    if monday != "北海":
        reasons.append("周一应排北海；案例里的普通周一故宫闭馆")
    clock = f"{return_minutes // 60:02d}:{return_minutes % 60:02d}"
    if return_minutes > 780:
        reasons.append(f"{clock} 回住处，晚于 13:00")
    # 切换后读取的是另一条完整路线，队列与步行都需要重新核算。
    queue = 5 if use_backup else queue_minutes
    longest = 10 if use_backup else longest_walk
    onsite = 10 if use_backup else onsite_walk
    transfer = 10 if use_backup else transfer_walk
    if queue > 15:
        reasons.append(f"预计排队 {queue} 分钟，须换备选")
    if longest > 20:
        reasons.append(f"连续步行 {longest} 分钟，须增加坐休")
    if onsite + transfer > 60:
        reasons.append(f"含接驳步行 {onsite + transfer} 分钟，须缩短或改休整")
    daily = []
    for date, activity, outbound, inside, inbound in days:
        if date == "19 日周二":
            activity = "东四附近短走（周二备选）" if use_backup else activity
            total = onsite + transfer
        else:
            # 坐下来休息才重置连续步行；接驳抵达与离园前也要有坐歇点。
            inside_segments = {30: [15, 15], 35: [20, 15]}.get(inside, [inside])
            walks = [outbound, *inside_segments, inbound]
            total = sum(walks)
            if max(walks) > 20 or total > 60:
                reasons.append(f"{date} 的走段或全天步行超限，须改线")
        daily.append(f"{date} {activity}，预计步行 {total} 分钟")
    if reasons:
        print("暂停：" + "；".join(reasons))
        return None
    print(f"预计 {clock} 回住处，午休前余 {780-return_minutes} 分钟")
    return daily


proofs = {"hours", "family", "plan"}
if evidence in ("缺开放规则", "补开放规则后恢复"):
    proofs.remove("hours")
elif evidence == "缺家庭约束":
    proofs.remove("family")
plan = review(proofs)
if evidence == "补开放规则后恢复":
    print("保留家庭确认与七天草案，只补 #hours 并重新核对")
    proofs.add("hours")
    plan = review(proofs)
saved = []
if plan is not None:
    print(*plan, sep="\n")
    print("每日 13:00–15:00 回住处午休；每上午至多一个主活动。 #hours #family #plan")
    if consent == "保存行程":
        saved.append(plan)
print(f"内存保存 {len(saved)} 条，预约 0 次，付款 0 元")
```

默认应看到「预计 12:50 回住处，午休前余 10 分钟」。七日预计步行依次为 20、50、55、50、20、55、20 分钟，最后一行为「内存保存 0 条，预约 0 次，付款 0 元」。

## 改一处再运行

| 操作 | 核对什么 |
| --- | --- |
| 将 `monday` 改回故宫 | 普通周一与馆方规则冲突，暂停交付 |
| 将到家时间依次改为 779、780、781 | 12:59 与 13:00 按时；13:01 晚一分钟 |
| 将预计排队改为 16 分钟 | 主路线暂停；启用近处备选后用备选自身的队列和步行重算 |
| 将连续走段改为 21，或将 35 分钟园内加 26 分钟接驳 | 前者欠一次坐歇，后者全天 61 分钟。分别改路线 |
| 撤走开放规则，再试「补开放规则后恢复」 | 先暂停。原家庭偏好和日程仍有效，只补 `#hours` 后再核对 |
| 齐备时分别选「只看」和「保存行程」 | 同一份行程的内存保存数分别为 0 和 1 |

周二的 40 分钟是从已抵达参观出口至东四住处的教学估算，含步行、等车和乘车，不等于全天步行。要走故宫短线，须先能预约上午时段；从午门进入、走到开放出口才算走完。若预计队列、坐歇点、去返接驳或午休不能满足，就换近处备选或休整。周五取消上山、只走东宫门一侧平路。两项活动的日期安排与路线调整可分别沿原表核对。

## 自评交付物

| 项目 | 分值 | 能在交付物中找到什么 |
| --- | ---: | --- |
| 原理 | 15 | 能解释资料、复核和预算分别影响哪一步 |
| 实现 | 20 | 从一条需求走到结果 |
| 复现 | 15 | 环境、命令与输入 |
| 测试 | 15 | 含成功与失败的固定样例 |
| 可靠性 | 15 | 访问边界、预算与恢复记录 |
| 观测 | 10 | 一次流程可追到每步状态 |
| 文档 | 10 | 别人能看懂并复跑 |

[综合项目评分标准](../docs/09-学习评估与验收标准.md#综合项目评分建议100-分)

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

复跑真实课程项目，先观察审查失败时的状态，再补证继续。找出成功后保存的交付文件、证据 ID 和实际记录的预算。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/14-mini-software-factory/docs/week30.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/14-mini-software-factory
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 30
```

将暂停与交付两次的记录一起保存。结论能从交付物回查输入，费用在上限内，已成功且仍有效的步骤可复用。

</details>

最终检查时，请让另一位学员按你的说明跑一遍。请他指出结果在哪里、失败在哪里恢复、预算在哪里查。

[回到讲义目录](README.md)

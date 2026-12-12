# 第 17 周原理 · 把家人的话交给行程程序

[30 周目录](README.md) · [上周实践](w16-practice.md) · [本周实践](w17-practice.md)

「想带家里人 10 月去北京玩一周，帮我排排行程吧。」程序最初还不知道有几个人。助手先问同行者，再问日期、住处和作息。这才知道两位家长、一个 3 岁孩子和两位老人将在东四附近住七天。把对话转换为机器能读的记录时，每个字段都需要找得到出处。

## 原话怎样落到十个字段

| 家人提供的信息 | 落到记录里的值 |
| --- | --- |
| 2027 年 10 月 17 日（周日）到 23 日（周六） | start_date、end_date |
| 我和爱人、一个 3 岁孩子、两位老人 | travelers=5，parents=2，children_ages=[3]，seniors=2 |
| 住东四附近 | base="东四附近" |
| 13:00–15:00 回住处午休 | rest_start="13:00"，rest_end="15:00" |
| 每日上午一个主要活动 | morning_limit=1 |

```json
{"start_date": "2027-10-17", "end_date": "2027-10-23", "travelers": 5, "parents": 2, "children_ages": [3], "seniors": 2, "base": "东四附近", "rest_start": "13:00", "rest_end": "15:00", "morning_limit": 1}
```

## 一条记录过三次检查

**JSON 语法**决定能否读出完整对象。少了结束花括号，连字段都读不全。**字段结构**管缺项、额外项与类型。把年龄列表写成单个数字，或把人数 5 写成字符串，解析成功仍要停。**业务校验**比较具体值和家庭原话。记录写着 16:00 才结束午休，字段类型正确，家人确认的却是 15:00。

第 16 周的 GET 回执说明故宫普通周一闭馆，随后生成「把故宫调到周二，再核对全家的午休。」结构验证通过只说明这些家庭输入记录正确；建议仍需放回周一故宫、周二北海的草稿，检查两天如何对调、其余五天如何保留。 [家庭约定](../design/learning-workbench/beijing-sources.html#family) · [七日草稿](../design/learning-workbench/beijing-sources.html#plan)

<details>
<summary>如果把 morning_limit 改成 2，在哪一步被拦下？</summary>

JSON 和整数类型都通过。业务核对发现家人只同意上午一个主活动，要求修正 morning_limit。

</details>

[修改人数、年龄或作息并执行验证](w17-practice.md)

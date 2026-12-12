# 第 17 周实践 · 把一家人的要求写成可以核对的十个字段

[30 周目录](README.md) · [本周原理](w17-theory.md)

家人第一句只给出十月、北京和一周。助手问「都有谁一起去？」，家人才说明有两位家长、3 岁孩子和两位老人。下一次追问才确认日历、住处、上午的活动数和午休时间。跟着这五条对话，把当前已知情况写下来。

## 先运行

把这段 Python 复制到 `week17.py`，按[目录里的运行方法](README.md)执行。标准记录由这次家庭对话整理得到。修改的是另一份副本。

```python
import json
from copy import deepcopy

expected = {
    "start_date": "2027-10-17", "end_date": "2027-10-23",
    "travelers": 5, "parents": 2, "children_ages": [3], "seniors": 2,
    "base": "东四附近", "rest_start": "13:00", "rest_end": "15:00",
    "morning_limit": 1,
}
record = deepcopy(expected)


def is_integer(value):
    return type(value) is int or (type(value) is float and value.is_integer())


def validate(raw):
    try:
        row = json.loads(raw)
    except json.JSONDecodeError:
        return "JSON 解析失败"
    if type(row) is not dict or row.keys() != expected.keys():
        return "字段类型或结构失败"
    for key, wanted in expected.items():
        value = row[key]
        if isinstance(wanted, list):
            if type(value) is not list or not all(is_integer(age) for age in value):
                return "字段类型或结构失败"
        elif type(wanted) is int:
            if not is_integer(value):
                return "字段类型或结构失败"
        elif type(value) is not str:
            return "字段类型或结构失败"
    changed = [key for key in expected if row[key] != expected[key]]
    if changed:
        return "业务失败：请核对 " + "、".join(changed)
    return "草稿通过"


raw = json.dumps(record, ensure_ascii=False)
print(raw)
print(validate(raw))
```

默认运行的完整输出如下。

```text
{"start_date": "2027-10-17", "end_date": "2027-10-23", "travelers": 5, "parents": 2, "children_ages": [3], "seniors": 2, "base": "东四附近", "rest_start": "13:00", "rest_end": "15:00", "morning_limit": 1}
草稿通过
```

## 每次只改一处

先试 `print(validate(raw[:-1]))`，少了末尾花括号，得到「JSON 解析失败」。恢复程序，在 `raw = json.dumps(...)` 之前插入下列一项。

| 修改 | 对照点 |
| --- | --- |
| `record["travelers"] = "5"` | 人数的类型应为整数 |
| `record["children_ages"] = [True]` | 布尔值不能当作孩子年龄 |
| `record["children_ages"][0] = 4` | 整数类型通过，年龄与家人所说的 3 岁不符 |
| `record["rest_end"] = "16:00"` | 时间字符串有效，午休结束时刻却被改写 |
| `record["morning_limit"] = 2` | 家人只确认每日上午一个主要活动 |

把第一行 JSON 复制到工作台本周实验。第 16 周的第一段「故宫周一通常闭馆。」已有规则回执支持；第二段「把故宫调到周二，再核对全家的午休。」是换日建议。分别核对开放规则、家人要求和原来的七日草稿，看哪些来自工具、哪些来自家人、哪些仍需调整。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

使用固定用例比较约束、校验与降级，记录解析失败率和增加的时间。区分得到的真实后端结果和回放样例。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/08-llm-serving/docs/week17.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/08-llm-serving
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 17
```

解析失败率前后对比；非法 JSON 有重试与降级路径；记录不同后端对 schema 与约束解码的支持差异。

</details>

下一周把七日草稿与故宫开放规则分别当作候选，检查找回的原文能支持哪句话。

[继续第 18 周](w18-theory.md)

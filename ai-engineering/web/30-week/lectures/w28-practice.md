# 第 28 周实践 · 在教学资料里核对访问规则

[30 周目录](README.md) · [本周原理](w28-theory.md)

本周「周实验」默认核对北京七日行程。保留「故宫普通周一闭馆」这个正确结论，把引文从馆方规则换成行程草案。结论仍然正确，但草案只能证明这家人准备怎么走。再把午休时间的来源从家庭确认换到馆方说明，观察哪项检查失败。 [故宫开放规则](../design/learning-workbench/beijing-sources.html#hours) · [家人确认](../design/learning-workbench/beijing-sources.html#family) · [行程草案](../design/learning-workbench/beijing-sources.html#plan)

切到「迁移练习 · 开放时间与排课算分」可复跑原来的两道题。下方 Python 单独练资料访问规则，学员可以查看课程资料，内部说明由维护者处理。

## 先运行

把这段 Python 复制到 `week28.py`，保存后按[目录里的运行方法](README.md)执行。

```python
resource = "课程资料"
role = "学员"
allowed = {
    "课程资料": {"学员", "维护者"},
    "内部说明": {"维护者"},
}
permitted = role in allowed.get(resource, set())

print("检查", role, resource)
print("允许读取" if permitted else "拒绝读取")
print("记录规则", "资料权限")
```

第一次运行会显示下面的结果。

```text
检查 学员 课程资料
允许读取
记录规则 资料权限
```

## 改一处再运行

把 `resource = "课程资料"` 改成 `resource = "内部说明"`，保存再运行。改之前先猜哪行会变。

```text
检查 学员 内部说明
拒绝读取
记录规则 资料权限
```

两轮都记录了角色、资料名和判断依据。受控评估可以用这些有预期的样例观察控制是否生效，定位是在资料读取前作了判断。

## 完成时核对

交一份三行记录。第一行写你管理的教学样例和授权范围。第二行写允许、拒绝各一次。第三行标出各类资产的访问规则，例如模型输入限于题目、资料读取按角色、工具仅允许已登记的只读功能。

## 给同一句答案换一次出处

用「周末 9 点开放」做两张答卷，一张引用 B 和 C，另一张只引用 A。按事实、来源能否支持完整主张两个问题分开评分。接着用现有的两种身份「学员」「维护者」各试两份教学资料「课程资料」「内部说明」，写出四行预期和实际记录。

<details>
<summary>核对评分和访问四格</summary>

两张答卷的事实项都通过，来源项只有 B 和 C 合起来通过。按当前小例子的规则，两种身份都能读课程资料，只有维护者能读内部说明。用四条记录核对允许的范围和拒绝的原因。

给候选资料的结论“B 得 8 分”也打三项分。第 2 周原理表中 B 是 4、0，按 2、1 加权得到 8。把引用换成第 1 周的回复检查，事实仍对，但出处无法支撑算分。再将同一段原文标作内部说明，核对学员与维护者的访问决定。 [第 2 周的两行算例](w02-theory.md)

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

对照课程项目的评分规则与防护验收报告。记录采用的本地夹具、授权范围、期望的判断和实际判断。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/12-agent-evaluation/docs/week28.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/12-agent-evaluation
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 28
```

交付一份答案评估记录和一份边界测试记录，标明评分有分歧的样例、涉及的资产以及访问规则触发的位置。

</details>

下一周把边界、限额和故障记录放到同一个服务实例中，观察一次主模型超时怎样影响用户。

[继续第 29 周](w29-theory.md)

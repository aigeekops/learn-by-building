# 第 21 周实践 · 只换请求角色，核对拒绝发生在哪里

[30 周目录](README.md) · [本周原理](w21-theory.md)

第 20 周提出读取七日原表。把允许读取 `plan` 的身份和单次开销登记好，再看加入家人、访客和零额度会怎样。

## 先运行

把这段 Python 复制到 `week21.py`，保存后按[目录里的运行方法](README.md)执行。

```python
role = "family"
registry = {"read_section": {"roles": {"family"}, "cost": 1}}
tool = registry["read_section"]
budget = 2

if role not in tool["roles"]:
    print(f"拒绝，角色 {role} 无权读取")
elif budget < tool["cost"]:
    print("拒绝，预算不足")
else:
    budget -= tool["cost"]
    print("读取 #plan：七日原表")

print("剩余预算", budget)
```

第一次运行会显示下面的结果。

```text
读取 #plan：七日原表
剩余预算 1
```

## 改一处再运行

把 `role = "family"` 改成 `role = "guest"`，保存再运行。改之前先猜哪行会变。

```text
拒绝，角色 guest 无权读取
剩余预算 2
```

请求先经过角色检查，再比较预算。被角色规则挡住时，后面的减法不会发生。

## 完成时核对

用 `family` 且预算为 0 再跑一次，核对原因变成预算不足。保留三行对照，每行写角色、预算前后值、触发的规则、是否读到原表。预算为 2 的拒绝情形应仍剩 2，借此确认拒绝发生在执行前。

## 让两条拒绝的原因容易辨认

用原练习依次试 `family + 1`、`family + 0`、`guest + 1`。把这几次调用改成返回状态字、剩余预算和是否读出原表。再打开配套项目，找一条参数类型错误的记录。指出是谁拒绝了调用，同时核对模型调用数。

<details>
<summary>核对角色和预算</summary>

第一条读取资料，余额 0。第二条提示预算不足，余额仍是 0。第三条提示角色无权，余额仍是 1。仓库的参数错误应出现 `invalid_arguments`，这一步已经有 `model_proposal`，还没有对应的成功 `observation`。

第 22 周跟着获准的这条请求，读取原表并得到带编号的工具回执。给成功回执记一次读取，再给两条拒绝各记零次。保存行程需另外确认。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

看一次项目的成功 Trace 和失败 Trace。定位工具注册、权限检查和预算扣减，并找出系统保存了哪些任务状态。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/10-mini-agent-runtime/docs/week21.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/10-mini-agent-runtime
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 21
```

工具注册、权限与预算生效；一次失败能定位到具体步骤。

</details>

如果工具由别的程序提供，客户端还需要一套发现工具再调用它的通用格式。

[继续第 22 周](w22-theory.md)

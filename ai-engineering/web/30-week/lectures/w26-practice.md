# 第 26 周实践 · 从保存的进度继续核对和交付

[30 周目录](README.md) · [本周原理](w26-theory.md)

done 是检查点里的已完成任务。程序依次查看任务和依赖，只有条件都满足时才标完成。

## 先运行

把这段 Python 复制到 `week26.py`，保存后按[目录里的运行方法](README.md)执行。

```python
review_ok = False
done = {"查资料", "选路线"}
tasks = [
    ("查资料", set()),
    ("选路线", set()),
    ("复核", {"查资料", "选路线"}),
    ("交付", {"复核"}),
]

for task, dependencies in tasks:
    if task in done:
        print("复用", task)
        continue
    if not dependencies.issubset(done):
        print("等待", task)
        continue
    if task == "复核" and not review_ok:
        print("暂停，复核失败")
        break
    done.add(task)
    print("完成", task)
```

第一次运行会显示下面的结果。

```text
复用 查资料
复用 选路线
暂停，复核失败
```

## 改一处再运行

把 `review_ok = False` 改成 `review_ok = True`，保存再运行。改之前先猜哪行会变。

```text
复用 查资料
复用 选路线
完成 复核
完成 交付
```

两次运行都有同一个检查点。补好复核证据以后，工作从复核接上，最后交付。任务图还帮助判断前两项可以在第一轮并行。

## 完成时核对

保存任务图和两轮输出，圈出可以并行的步骤和恢复时实际运行的步骤。再假设之前的资料失效，在图上标出要重新查资料、复核、交付的三个位置，说明仍可复用哪一个结果。第 30 周把这张图用作交付记录的索引。

## 写入目标不同以后，再画并行批次

先复跑配套项目中的第 26 周示例，画出首次运行的批次。再用教学任务的副本，把 index 的模拟写入目标改为单独的文件，其他依赖和线程数保持一样。预测前两轮如何变化，再核对复核第一次失败后，恢复时实际重跑了哪些任务。

<details>
<summary>核对批次和恢复位置</summary>

原批次先是 data 和 instructions，然后是 index，再到 check。三个无依赖任务写入目标彼此独立时，两个工作线程会先安排 data 和 index，然后运行 instructions。首次 check 失败后，先前成功的三项都已保存。下一次只需重跑 check。

在家庭行程的检查点试两次恢复。第一次补回相同版本的故宫规则，只补缺失的证据并复核涉及的日期。第二次假设馆方把周一改成特殊开放日，原来的换日依据过期，重新查周一和周二。若家人的需求升为第二版，仍须检查先前的步行结果是否对应新要求。记录每次复用的回执和重做的检查。

</details>

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

复跑课程编排器的并行和恢复测试。保留一次执行时的顺序与一次失败后重新运行的任务列表。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/14-mini-software-factory/docs/week26.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/14-mini-software-factory
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 26
```

多步骤任务可跑；并行冲突有处理；失败后可恢复。

</details>

下一周给这些任务加固定的检查题，分清一条回归和整体趋势。

[继续第 27 周](w27-theory.md)

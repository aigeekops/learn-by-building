# 第 9 周实践 · 错开一格标签，再续写一个字

[30 周目录](README.md) · [本周原理](w09-theory.md)

先把输入和标签打印出来。这个小例子根据当前字查频数，方便直接看懂哪一格对应哪一格。

## 先运行

把这段 Python 复制到 `week09.py`，保存后按[目录里的运行方法](README.md)执行。

```python
from collections import Counter

text = "甲乙甲乙甲丙"
prompt = "甲"
across = False
parts = text.split("|")
if across:
    parts = ["".join(parts)]
inputs = "".join(part[:-1] for part in parts)
targets = "".join(part[1:] for part in parts)
print("输入", inputs)
print("标签", targets)

counts = {}
for current, target in zip(inputs, targets):
    counts.setdefault(current, Counter())[target] += 1

choices = counts.get(prompt)
if choices:
    next_token, count = choices.most_common(1)[0]
    print(f"下一个字 {next_token}，频率 {count / sum(choices.values()):.2f}")
else:
    print("当前前缀没有样本")
```

第一次运行会显示下面的结果。

```text
输入 甲乙甲乙甲
标签 乙甲乙甲丙
下一个字 乙，频率 0.67
```

## 改一处再运行

把 `prompt = "甲"` 改成 `prompt = "乙"`，保存再运行。改之前先猜哪行会变。

```text
输入 甲乙甲乙甲
标签 乙甲乙甲丙
下一个字 甲，频率 1.00
```

训练对始终相同。换开头后，只换查的那一行统计。两个「乙」后面都是「甲」，所以频率为 1。

## 完成时核对

圈出两次「甲→乙」和一次「甲→丙」。先说出最常见的续写和第 5 格各自是什么，再在纸上把第 5 格的输入前缀 `甲乙甲乙甲` 与标签 `丙` 配成一条样本。换新语料时，选一个出现过且后面还有字的字符做提示。

## 两段前缀的末尾同样是甲

把语料改成「雨甲乙晴甲丙雨甲乙」，先用现有代码查「甲」后面的字。再把统计窗口改为两个字符，分别查「雨甲」和「晴甲」。对照表要同时记分母，避免把只出现一次的前缀和出现两次的前缀当成同样多的证据。

<details>
<summary>核对三份条件计数</summary>

只看「甲」，有两次接「乙」，一次接「丙」，所以预测「乙」的样例频率为 2/3。看「雨甲」时两次都接「乙」，看「晴甲」时一次接「丙」。写窗口循环时，最后不足三个字符的切片不能拿来当「两个输入字符再加一个标签」。

</details>

## 三个独立片段会产生几对标签？

取三个检索短语「查故宫」「查北海」「查故宫」。本次每字一个 token，每段单独成样本，无额外结束符。每段内分别取 `zip(part[:-1], part[1:])`，共有 6 对。从「查」到「故」的频率为 2/3，从末尾的「宫」出发没有后续标签。先把三段连起来再取窗口，共有 8 对，多出的两对是「宫→查」和「海→查」。

在代码中设 `text = "查故宫|查北海|查故宫"`、`prompt = "宫"`，分别运行 `across = False` 与 `True`。独立取窗应报告「当前前缀没有样本」，拼接取窗会报告「下一个字 查，频率 1.00」。到周实验提交两张窗口表，说明何时允许跨片段取标签。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

项目训练的是字符级 Transformer。先运行标签对齐测试，再对照固定种子的损失曲线和生成记录，把自己生成的第一步标出来。

用 Python 3.12 和 CPU 复跑。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。对照 docs/reference/mini-gpt 的曲线和逐字生成记录。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/f170e96b7bad114ee737b0498dadc51a37de9982/labs/06-mini-gpt/docs/mini_gpt.md)

```bash
git checkout --detach f170e96b7bad114ee737b0498dadc51a37de9982
cd labs/06-mini-gpt
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-gpt.txt
python -m unittest tests.test_mini_gpt -v
python examples/train_mini_gpt.py
```

固定种子复跑字符级训练曲线与续写。单测核对每个输入位置的下一字符标签。

</details>

下一周检查模型内部的几个替换件。先比较一个很容易观察的问题，输入整体翻倍后内部数值会怎样。

[继续第 10 周](w10-theory.md)

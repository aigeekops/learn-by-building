# 第 8 周实践 · 亲手做一次 BPE 合并

[30 周目录](README.md) · [本周原理](w08-theory.md)

程序先数相邻对，再按照获胜的一对重走一遍列表。i 一次走两格，就表示刚才把两个片段装进了一个。

## 先运行

把这段 Python 复制到 `week08.py`，保存后按[目录里的运行方法](README.md)执行。

```python
from collections import Counter

text = "红茶红茶"
training_text = text
pairs = Counter(zip(training_text, training_text[1:]))
chosen, count = pairs.most_common(1)[0]

tokens = list(text)
merged = []
i = 0
while i < len(tokens):
    if tuple(tokens[i:i + 2]) == chosen:
        merged.append("".join(chosen))
        i += 2
    else:
        merged.append(tokens[i])
        i += 1

print("获胜的一对", "+".join(chosen), count)
print("合并结果", "/".join(merged))
print("解码", "".join(merged))
```

第一次运行会显示下面的结果。

```text
获胜的一对 红+茶 2
合并结果 红茶/红茶
解码 红茶红茶
```

## 改一处再运行

把 `text = "红茶红茶"` 改成 `text = "茶红茶红"`，保存再运行。改之前先猜哪行会变。

```text
获胜的一对 茶+红 2
合并结果 茶红/茶红
解码 茶红茶红
```

字符只是换了顺序，最高频的相邻组合就换了。语料决定先记录哪个合并规则。得到新片段后再拼回字符串，顺序没有丢。

## 完成时核对

手数两种语料的三个相邻对。两次运行都核对「解码」与输入完全相同。再选至少两个字的新文本试一次。

## 手算一轮重叠的合并

把 `text` 改成「红红红」。写下原始相邻对数、实际合并次数和合并后的两个符号。再实现一小段检查，把同样的规则用于「红红红红」，确认合并后解码仍能还原原文。最后在「红红红」第一次合并后的结果上重数相邻对。

<details>
<summary>核对游标消耗了几项</summary>

输入三个「红」时，原始相邻对有两处，只能合并一处，得到「红红 / 红」。输入四个时，原始相邻对有三处，可以合并两处，得到「红红 / 红红」。三个「红」的第二轮候选只有「红红 + 红」，次数是 1。

</details>

## 学好一条规则，再给新句子编码

把待编码的 `text` 改成 `"茶红茶红"`，把 `training_text` 单独固定为 `"红茶红茶"`。原语料里「红＋茶」出现两次，学好的规则只在新句子中间命中一次，得到 `茶 / 红茶 / 红`。保留同一句待编码文本，只把 `training_text` 改回 `text`。这次规则变为「茶＋红」，得到 `茶红 / 茶红`。

把两轮的训练语料、获胜规则、token 序列及解码原文写成两行。两轮都能还原「茶红茶红」，规则和序列两列才区分了实际经过的步骤。首页把「上海直飞，成都直飞」里的两对「直＋飞」合并成 token，用的也是已冻结的规则。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

在项目里查看逐轮统计、合并记录与编码编号，按相同规则解码。把空串和边界标记加入核对表。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。运行单测与练习，对照 docs/reference/bpe.json。 [查看 GitHub 代码](https://github.com/aigeekops/building-ai-systems-from-scratch-map/tree/216248922d2044aca6cdbd1f9997599278416a5c/labs/06-mini-gpt)

```bash
git checkout --detach 216248922d2044aca6cdbd1f9997599278416a5c
cd labs/06-mini-gpt
python3 -m unittest discover -s tests -t . -v
python3 examples/train_bpe.py
```

复跑逐轮字符对统计与合并，编码再解码可还原原文。单测覆盖未知字符和边界标记。

</details>

把有顺序的 token 列表带到第 9 周。下一课用每个字一个 token，把列表错开一格，就能一眼看到每个位置对应的答案。

[继续第 9 周](w09-theory.md)

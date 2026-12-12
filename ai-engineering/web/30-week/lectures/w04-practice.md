# 第 4 周实践 · 给三条路径各记一笔梯度

[30 周目录](README.md) · [本周原理](w04-theory.md)

这段代码用两条路核对同一个梯度。`contributions` 记录计算图三条路径，`estimate` 则把 `s` 调高和调低 0.01，各重新走一次 `loss`，用两次结果估计变化率。

## 先运行

把这段 Python 复制到 `week04.py`，保存后按[目录里的运行方法](README.md)执行。

```python
def loss(s):
    return s * s + s


s = 3
contributions = [s, s, 1]
gradient = sum(contributions)

step = 0.01
estimate = (loss(s + step) - loss(s - step)) / (2 * step)
print(f"前向结果 {loss(s)}")
print(f"三条贡献 {contributions}，合计 {gradient}")
print(f"两边试算得到 {estimate:.2f}")
```

第一次运行会显示下面的结果。

```text
前向结果 12
三条贡献 [3, 3, 1]，合计 7
两边试算得到 7.00
```

## 改一处再运行

把 `s = 3` 改成 `s = 4`，保存再运行。改之前先猜哪行会变。

```text
前向结果 20
三条贡献 [4, 4, 1]，合计 9
两边试算得到 9.00
```

第三行用两次前向结果验证梯度。s 等于 3 时，较大的输入得到 12.0701，较小的输入得到 11.9301。差值除以两输入间隔 0.02，得到 7。

## 完成时核对

画出乘法和加法，各标上两条输入。恢复 `s = 3` 后，临时从 `contributions` 删除最后一个 1。预测第二行合计会变成 6，第三行仍然是 7.00，再运行验证。指出漏的是直接从 `s` 通往加号的那条线。把这条故意漏算的记录与正确结果一起留存，作为检查计算图的办法。

## 给漏掉的一条支路写测试

把 `loss(s)` 改成 `s * s + 2 * s`。分别取 `s = 3` 和 `s = -2`，在现有数字差分之外，手写每条路的贡献。写一个断言，要求两者的差小于 `1e-6`。再把累加结果临时改成最后一条贡献，看看断言有没有抓住这个错误。

<details>
<summary>核对两次反向</summary>

当 `s = 3`，三条路径贡献是 3、3、2，合计 8。当 `s = -2`，三条贡献是 −2、−2、2，合计 −2。只保留最后一项会把两次都写成 2。前向公式始终一样，所以要在梯度上设断言。

</details>

## 找一个会放过错误的测试点

保持 `L=s*s+2*s`，在周实验选「只记最后一条」。先取 `s=0`：漏掉的两条贡献都等于 0，记录和中心差分同为 2。换成 `s=3`：记录仍为 2，中心差分为 8，差值 6 来自两条各为 3 的路径。提交两个点的记录，并标出你会把哪一个留作回归测试。

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

项目用 Value 保存当前数值、来源与反向规则。先找乘法的反向函数，再读共享节点的梯度测试，最后跑完整 XOR 训练。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。运行测试和 XOR 训练。 [查看 GitHub 代码](https://github.com/aigeekops/building-ai-systems-from-scratch-map/tree/9c116b1461ac7690275207facd70d30b99021a0e/labs/03-mini-autograd)

```bash
git checkout --detach 9c116b1461ac7690275207facd70d30b99021a0e
cd labs/03-mini-autograd
python3 -m unittest discover -s tests -t . -v
python3 examples/xor.py
```

数值微分对拍通过；同一计算图连续两次运行结果逐字节一致。

</details>

第 5 周用计算图的思路读一个两层网络。先手设权重走完四条输入，再弄清完整训练时哪些权重会由这样的梯度更新。

[继续第 5 周](w05-theory.md)

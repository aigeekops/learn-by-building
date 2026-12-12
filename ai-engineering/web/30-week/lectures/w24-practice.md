# 第 24 周实践 · 检查工作区和时间上限

[30 周目录](README.md) · [本周原理](w24-theory.md)

打开本周「周实验」，默认读取故宫开放规则的课堂快照。先选「周一闭馆」，再试「全年无休」和拼错路径，分别记录 stdout、stderr、退出码。切到「迁移练习 · 后台进程与管道」，可继续原来的 A/B 实验。

若本机装有 ripgrep，从资料包根目录复跑和主片相同的只读命令。 [查看开放快照与馆方原文](../design/learning-workbench/beijing-sources.html#hours)

```bash
rg -n -m 1 '周一闭馆' design/learning-workbench/labs/beijing-opening.txt
echo $?
```

应得到 `1:故宫通常周一闭馆，法定节假日除外。` 和退出码 0。stdout 连同末尾换行共 54 字节，stderr 为空。只把搜索词换成「全年无休」，退出码变为 1；把文件名换成不存在的 `beijing-opening-missing.txt`，退出码变为 2，stderr 给出文件错误。两个反例的 stdout 都为空，但只有前一个实际查过原文。

下方 Python 是工作区权限的迁移练习。work_area 是分配给课程任务的区域，对照区域、动作、用时三个输入，观察它打印的判定和原因。

## 先运行

把这段 Python 复制到 `week24.py`，保存后按[目录里的运行方法](README.md)执行。

```python
work_area = "练习区"
requested_area = "练习区"
action = "预览说明"
duration = 2
time_limit = 3

if requested_area != work_area:
    print("拒绝，工作区不匹配")
elif action != "预览说明":
    print("拒绝，动作未授权")
elif duration > time_limit:
    print("停止，超过时间上限")
else:
    print("允许预览")

print(f"记录 {requested_area} / {action}")
```

第一次运行会显示下面的结果。

```text
允许预览
记录 练习区 / 预览说明
```

## 改一处再运行

把 `requested_area = "练习区"` 改成 `requested_area = "另一个课题区"`，保存再运行。改之前先猜哪行会变。

```text
拒绝，工作区不匹配
记录 另一个课题区 / 预览说明
```

区域改变后，许可没有自动跟过去。这个例子用给定的步数来观察判断；项目中的超时由执行器监控实际经过的时间。

## 完成时核对

恢复练习区，再把 `duration` 改成 4，核对时间上限的日志。给三次结果分别标出是否允许、触发的判断、有没有得出可用结果。下一周会用同样的失败原因决定能否继续一次尝试。

## 先查到入口，再对照执行器的参数

用本机终端执行 `command -v python3`，再执行 `python3 -c 'import sys; print(sys.executable)'`。第一条记录当前 Shell 找到的入口，第二条由运行起来的解释器报告自己的路径。若两条路径有差异，先看 `type -a python3`，并检查入口是否是链接、包装脚本或版本选择器。把你实际看到的值记下来。

打开配套项目的 `execute()`，圈出参数列表的第一项、脚本路径和 `cwd`。接着做下面两项本地实验，在记录里分开写「启动的是谁」「直接子进程何时结束」「哪次读到了 EOF」。三项分别有证据，取消实验才有办法排查。

## 本地实验一 · 拿到真正的退出状态

在 Linux 或 macOS 的终端准备 Python 3。浏览器里改数值的练习已经告诉你规则怎样判定。现在让操作系统启动程序，观察执行器真正能拿到什么。

先自己写一个 `run_command(argv, cwd, timeout)`。它在指定目录启动参数列表里的程序，等它结束，返回 `(退出码, 标准输出, 标准错误)`。时限到了，让调用方收到 `TimeoutExpired`。用一个临时目录存放内容为 `A` 的 `card.txt`。测试程序读这个相对路径，在标准错误中写入 `bad record`，然后以 7 退出。你预期三个返回值分别是什么？

<details>
<summary>写完再对照一个可运行的实现</summary>

把下面整段复制到本地终端运行。参数列表的第一项是正在使用的 Python 解释器。`capture_output=True` 接住两个输出流，`check=False` 让非零退出的结果也能交给调用方检查。

```sh
python3 - <<'PY'
from pathlib import Path
import subprocess
import sys
import tempfile

def run_command(argv, cwd, timeout):
    result = subprocess.run(
        argv, cwd=cwd, timeout=timeout, capture_output=True,
        text=True, check=False,
    )
    return result.returncode, result.stdout, result.stderr

with tempfile.TemporaryDirectory() as work:
    Path(work, 'card.txt').write_text('A', encoding='utf-8')
    check = """from pathlib import Path
import sys
print(Path('card.txt').read_text(encoding='utf-8'))
print('bad record', file=sys.stderr)
sys.exit(7)
"""
    result = run_command([sys.executable, '-c', check], work, 3)
    print(result)
    assert result == (7, 'A\n', 'bad record\n')
PY
```

只把 `sys.exit(7)` 改成 `sys.exit(0)`，预测哪一项会变，再修改断言验算。诊断文字可以出现在一次正常退出里。课程项目的 `execute()` 用退出码判定这个工具是否成功，并另行处理 `TimeoutExpired`。读它的返回语句，找出它把哪些信息交回了 Agent，哪些信息还留在 `CompletedProcess` 里。 [项目执行器源码](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/11-coding-agent/coding_agent.py#L46-L61)

</details>

## 本地实验二 · 停止启动器以后，谁还在运行

执行器启动 A，A 再启动后台工作者 B。B 有一条独立的问答通道：收到一个问号就回一个感叹号。只停 A 后再询问 B，可以独立观察它还能不能工作。同时检查 stdout 的 EOF。两轮只改变 B 是否继承 stdout。

在支持 POSIX 进程组的本机终端运行。启动时先读出 B 的进程号，随后 B 在单独的通道回应探测，stdout 不再写入正文。因而再次就绪时读取空字节就能确认 stdout 的 EOF。

```sh
python3 - <<'PY'
import os
from select import select
import signal
import socket
import subprocess
import sys

worker_code = '''
import socket, sys
with socket.socket(fileno=int(sys.argv[1])) as peer:
    while peer.recv(1) == b"?":
        peer.sendall(b"!")
'''
launcher_code = '''
import subprocess, sys
fd, worker_code, mode = sys.argv[1:]
target = None if mode == "inherit" else subprocess.DEVNULL
worker = subprocess.Popen([sys.executable, "-c", worker_code, fd],
                          pass_fds=(int(fd),), stdout=target)
print(worker.pid, flush=True)
worker.wait()
'''

def observe(mode):
    client, peer = socket.socketpair()
    with client, peer:
        client.settimeout(3)
        fd = peer.fileno()
        with subprocess.Popen([sys.executable, "-c", launcher_code, str(fd),
                               worker_code, mode], pass_fds=(fd,),
                              stdout=subprocess.PIPE, start_new_session=True) as launcher:
            peer.close()
            output = launcher.stdout
            try:
                if not select([output], [], [], 3)[0]:
                    raise TimeoutError("启动器没有给出 B 的进程号")
                worker_pid = int(output.readline())
                assert os.getpgid(worker_pid) == launcher.pid
                launcher.terminate()
                status = launcher.wait(timeout=3)
                client.sendall(b"?")
                answered = client.recv(1) == b"!"
                readable = bool(select([output], [], [], 0.15)[0])
                eof = readable and output.read(1) == b""
                print(mode, "A 退出", status, "B 回应", answered, "stdout EOF", eof)
                assert status == -signal.SIGTERM and answered
                assert eof == (mode == "independent")
            finally:
                try:
                    os.killpg(launcher.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass
            if not select([output], [], [], 3)[0]:
                raise TimeoutError("清理后仍等不到 stdout 结束")
            assert output.read(1) == b""

for mode in ("inherit", "independent"):
    observe(mode)
PY
```

| B 的标准输出 | A 的终态 | A 退出后询问 B | 此时 stdout EOF |
| --- | --- | --- | --- |
| 继承原管道 | 已回收，−15 | 收到回应 | 否，B 仍持有写端 |
| 单独指向空设备 | 已回收，−15 | 收到回应 | 是，原管道最后一个写端随 A 关闭 |

在这组 POSIX 实验中，−15 表示 A 被 SIGTERM 终止。每轮都在新建的进程组中运行，最后清理 B。请指出哪行记录能证明 B 在 A 退出后仍有响应，再找出哪行只能证明 stdout 已经读尽。

**单独交一次作业。** 回到你写的 `run_command`，给这组固定的教学程序补上超时清理。为任务建立独立进程组，到时向组内成员发终止信号，取回直接子进程的退出状态和剩余输出，再报告超时。自行写三个用例，分别覆盖正常返回、退出码 7、带后台子进程的超时。留下改前和改后的事件顺序，说明哪些记录能证明程序失败，哪些记录能证明输出已结束。Python 的 `Popen.communicate(timeout=...)` 在等待超时时会抛出异常，清理由调用方负责。 [Python 子进程的超时与清理](https://docs.python.org/3/library/subprocess.html#subprocess.Popen.communicate)

第三个用例还需要一项独立证据。例如，让 B 独占一个临时文件锁，取得锁后才通知测试程序开始计时。先确认另一进程此时拿不到这把锁，再让任务超时，检查另一进程能否重新取得同一把锁。把这个结果和日志的 EOF 分别记录，就能检验执行器是否释放了任务实际占用的资源。 [Linux 文件锁](https://man7.org/linux/man-pages/man2/flock.2.html)

## 继续做课程项目

<details>
<summary>查看项目与验收</summary>

在自有教学目录跑项目的允许操作和超时检查，保存工作区标识和处理结果。

准备 Python 3.9 或更新版本。克隆 GitHub 仓库后，下面的命令从仓库根目录执行。 [练习说明 · GitHub](https://github.com/aigeekops/building-ai-systems-from-scratch-map/blob/791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436/labs/11-coding-agent/docs/week24.md)

```bash
git checkout --detach 791ba5bb0a0acb45e2d3c2ce93cfd51a2580e436
cd labs/11-coding-agent
python3 -m unittest discover -s tests -t . -v
python3 examples/run.py 24
```

验收时检查允许的动作有结果，非授权工作区收到明确的拒绝，超时记录可对应到单次任务。

</details>

有时模型答错一次，运行层可以给它一次修改机会。下一周比较这种规则对同一批任务的影响。

[继续第 25 周](w25-theory.md)

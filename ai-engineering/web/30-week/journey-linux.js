/* The Linux path explains the contracts that can yield the recorded macOS result. */
const linuxJourneyLesson = {
  title: "一次讲义查找怎样穿过 Linux，带回第 36 行",
  evidenceScope: "原始参数、管道、输出和退出码来自 macOS 上的三次查找。Linux 内核的路径解析、页缓存、调度和系统调用过程按机制演示。",
  steps: [
    {
      id: "dispatch", evidence: "机制示意", actor: "会话", next: "执行器",
      title: "模型提出查找，执行器决定能否读",
      explanation: "模型交回文件名和关键词。执行器选用只读查找工具，核对任务的工作目录与允许访问的路径。文件的内容和行号还没有进入会话。",
      object: "一次只读查找请求", before: "讲义路径＋关键词", after: "获准在资料包根目录查找",
      inspect: "配套实录在 macOS 记录了参数、管道输出和退出状态。接下来的 Linux 内核步骤是机制示意。实际打开文件时，内核还会检查进程的访问权限。"
    },
    {
      id: "argv", evidence: "实录核对", actor: "执行器", next: "启动器",
      title: "先定程序入口，再把每个参数分开",
      explanation: "记录程序找到 rg 的可执行路径，把路径和各项参数作为数组交给 Popen。含空格的「## 从你敲的命令」占一个元素。直接传 argv 时不需要 Shell 再拆词。",
      object: "启动参数数组", before: "程序名 rg", after: "rg │ -n │ -m │ 1 │ -F │ -- │ 模式 │ 文件",
      inspect: "在实录的 argv 中数元素。-n 要求输出行号，-m 1 让这个文件在首个匹配行后停止，-F 按字面匹配，-- 结束选项解析。"
    },
    {
      id: "pipes", evidence: "机制示意", actor: "启动器", next: "内核",
      title: "留好两条回程，分开接正文与报错",
      explanation: "启动器要求捕获 stdout 和 stderr。Linux 可以为它们各建一个内核管道，每条各有读端与写端。即使报错流只有零字节，它也有自己的一对端点。",
      object: "两对管道端点", before: "启动器还没有输出通道", after: "正文读端 ⇄ 正文写端　报错读端 ⇄ 报错写端",
      inspect: "看原记录里的两项 pipes 标志。它们说明两个输出流均接到管道。描述符编号由当时进程的打开状态决定。"
    },
    {
      id: "spawn", evidence: "机制示意", actor: "启动器", next: "子进程",
      title: "创建子进程，安排它从哪里开始工作",
      explanation: "父进程保留自己，给这次查找启动一个子进程。子进程以资料包根目录为工作目录，后面传入的相对路径从这个目录解析。Python 与平台会按条件选择实际的启动实现。",
      object: "进程与工作目录", before: "只有父进程在准备任务", after: "父进程＋一个可等待的子进程 PID",
      inspect: "实录的 parent 和 pid 可以分别核对。一个新 PID 能说明存在独立进程，单凭这两个数无法区分 fork/exec 与 posix_spawn 等启动路径。"
    },
    {
      id: "stdio", evidence: "机制示意", actor: "子进程", next: "rg",
      title: "接好 fd 1 和 fd 2，装入 rg 程序",
      explanation: "启动配置让子进程的 fd 1 通往正文管道、fd 2 通往报错管道，并关闭多余端点。在 Linux 的 exec 装入环节，调用进程保留 PID，切换到 rg 的程序映像，按传入的 argv 开始运行。",
      object: "子进程描述符表", before: "子进程启动配置", after: "fd 1 → 正文写端　fd 2 → 报错写端",
      inspect: "父进程留下两个读端，关闭自己多余的写端。若它留着正文写端，即使 rg 已退出，读端也可能一直等不到正文结束。"
    },
    {
      id: "path", evidence: "机制示意", actor: "rg", next: "VFS",
      title: "沿工作目录找到文件，取得读取句柄",
      explanation: "rg 提交相对路径。Linux 虚拟文件系统从工作目录查找 lectures，再在其中查找 w24-theory.md，沿途检查目录搜索权限。只读打开成功后，进程拿到一个文件描述符。",
      object: "相对路径", before: "lectures/w24-theory.md", after: "rg 持有讲义的只读 fd",
      inspect: "把文件名拼错，实录得到 exit 2 和一段 stderr。对照同一文件中找不到标题的情形，那次文件打开成功，rg 返回 exit 1。"
    },
    {
      id: "cache", evidence: "机制示意", actor: "文件系统", next: "内存",
      title: "文件已打开，这一页数据在内存里吗？",
      explanation: "普通文件的缓冲读取可以命中页缓存。所需页尚未就绪时，本地文件系统可能提交块 I/O 并等待设备。若程序选择文件映射，访问尚无页表映射的地址会触发缺页处理。",
      object: "包含标题的文件页", before: "文件偏移对应的一页", after: "缓存已就绪 → 可读　数据未就绪 → 等待",
      inspect: "映射页已经驻留时，补上页表映射可以只发生次缺页。发生缺页也可能无需读盘。本机查找记录没有采集页缓存状态、rg 的读取方式或块设备事件。"
    },
    {
      id: "scan", evidence: "机制示意", actor: "内存", next: "CPU",
      title: "扫描文件字节，数到标题前的第 35 个换行",
      explanation: "CPU 执行查找程序的指令，加载数据、比较固定模式。这个标题之前共有 35 个换行符。把第一行记作 1，它所在的行号就是 35 加 1。程序可能分块或并行比较字节。",
      object: "换行字节与匹配位置", before: "标题前有 35 个 LF（0A）", after: "35 + 1 → 文件第 36 行",
      inspect: "用原始 Markdown 数标题前的换行，可以独立核对行号。每次处理多少字节、用了多少时钟周期，取决于实现和机器，这次输出没有给出这些计数。"
    },
    {
      id: "emit", evidence: "机制示意", actor: "rg", next: "管道",
      title: "把行号和原文编码成 58 字节，写入正文管道",
      explanation: "rg 在标题前加上 ASCII 行号与冒号，最后补一个换行。正文从 fd 1 流进管道。若父进程正阻塞等数据，管道变为可读后，内核可以唤醒它，等调度器安排运行。",
      object: "stdout 的 UTF-8 字节", before: "「36:」3 B ＋ 标题 54 B ＋ LF 1 B", after: "正文管道可读 58 B",
      inspect: "在实录切换命中与无匹配两种情形，比较 outBytes。58 是合计字节数，一次工具结果不能推断底层调用了几次 write 或 read。"
    },
    {
      id: "drain", evidence: "机制示意", actor: "管道", next: "执行器",
      title: "读到正文，再确认两个流何时结束",
      explanation: "父进程通过 communicate() 收取两个输出流。管道暂时没有字节时，只要还有写端，阻塞读取就要等。最后一个写端关闭，已缓冲字节也被读完后，再读才会得到 0，即 EOF。",
      object: "读端的返回值", before: "成功记录共读到 58 B 正文", after: "写端全关且缓冲排空 → EOF",
      inspect: "切换到第 24 周的后台进程实验。启动器可以先退出，后台进程继承的写端仍会推迟 EOF。检查 stdout 与 stderr 时要分别跟踪各自的写端。"
    },
    {
      id: "reap", evidence: "机制示意", actor: "内核", next: "父进程",
      title: "收取直接子进程的状态",
      explanation: "rg 结束后内核保留退出信息，父进程可以等待并回收这个直接子进程。输出流结束和子进程退出是两个条件，先后次序可以不同。成功记录同时拿到了正文和返回码 0。",
      object: "直接子进程的退出状态", before: "子进程 PID，状态待取", after: "命中 0　无匹配 1　文件错误 2",
      inspect: "并排检查三次运行的 returncode、stdout 和 stderr。返回码表达 rg 自己的结果约定，这三个含义不能直接套用到其他工具。"
    },
    {
      id: "cancel", evidence: "对照实验", actor: "执行器", next: "任务进程组",
      title: "换个条件：如果这时点了取消",
      explanation: "这是同一等待过程的对照分支。若任务另起了后台进程，只终止启动器可能留下工作者和管道写端。在受控练习中，可让任务拥有独立进程组，向组内发 SIGTERM 请求退出，再按时限检查、收尾输出并回收直接子进程。",
      object: "取消范围", before: "等待启动器＋后台工作的输出", after: "终止组内任务 → 核对写端与退出状态",
      inspect: "把后台输出重定向后，日志可能提早结束，后台工作仍在进行。分别检查已知工作进程是否存活、读端是否到 EOF、直接子进程是否已回收。正常命中实录没有触发取消。"
    },
    {
      id: "receipt", evidence: "实录核对", actor: "执行器", next: "模型会话",
      title: "把可核验的原文交回原来的工具调用",
      explanation: "回到成功路径。执行器把这次调用与退出状态、正文、报错关联起来，再交给会话。模型此时才有依据说出文件和行号，后续自测还能据此比较第 35 行与第 36 行。",
      object: "成功运行的实录", before: "stdout 58 B　stderr 0 B　exit 0", after: "lectures/w24-theory.md:36",
      inspect: "打开 macOS 原始记录查看完整标题，在讲义里核对同一行。这里有实证的是输入、输出和退出码，中间的 Linux 分镜用来解释它们可能如何形成。"
    }
  ],
  sources: [
    ["本机三次查找实录", "linux-path-preview.html#proof"],
    ["运行管道与取消实验", "index.html#week-24-practice"],
    ["Python 子进程与 communicate()", "https://docs.python.org/3/library/subprocess.html#subprocess.Popen.communicate"],
    ["POSIX 子进程启动与文件动作", "https://man7.org/linux/man-pages/man3/posix_spawn.3.html"],
    ["Linux 程序映像装入", "https://man7.org/linux/man-pages/man2/execve.2.html"],
    ["Linux 路径解析", "https://man7.org/linux/man-pages/man7/path_resolution.7.html"],
    ["Linux 虚拟文件系统", "https://docs.kernel.org/filesystems/vfs.html"],
    ["Linux 页缓存与内存管理", "https://docs.kernel.org/admin-guide/mm/concepts.html"],
    ["Linux 主缺页与次缺页计数", "https://man7.org/linux/man-pages/man2/getrusage.2.html"],
    ["Linux 管道的读写与 EOF", "https://man7.org/linux/man-pages/man7/pipe.7.html"],
    ["Linux 等待与回收子进程", "https://man7.org/linux/man-pages/man2/waitpid.2.html"],
    ["ripgrep 搜索指南", "https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md"]
  ]
};

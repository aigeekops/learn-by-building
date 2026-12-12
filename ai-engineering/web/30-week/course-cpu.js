/* An illustrative Linux x86-64 routine on an Intel Core-style out-of-order CPU.
   Virtual addresses, physical registers, cache outcomes and predictions are examples. */
const cpuCourseLesson = {
  title: "预计 12:50 回到东四，赶得上全家的午休吗？",
  steps: [
    {
      id: "fetch", actor: "午休回程检查程序", next: "取指前端",
      title: "从参观出口返回住处，需要哪两个数？",
      explanation: "以午夜为零点，12:10 是第 730 分钟。本例假设周二已经到参观出口，返东四住处全程预计 40 分钟。程序把两数相加，再和家人要求的最晚到家时刻 13:00 比较。",
      object: "程序计数器 RIP", before: "RIP = 0x401000\n[RDI] = 730，[RDI+4] = 40",
      after: "MOV EAX,[RDI] → MOV ECX,[RDI+4]\nADD EAX,ECX → CMP EAX,780 → JA 晚于午休",
      inspect: "假定代码已装入可执行页，输入是范围很小的 32 位无符号整数。编译器可以生成不同指令，这里的地址与流水线轨迹用于读图。"
    },
    {
      id: "itlb", actor: "指令地址转换", next: "物理代码页",
      title: "取指前先知道这段地址对应哪个物理页",
      explanation: "用 4 KiB 页讲解，低 12 位是页内偏移。指令 TLB 可以直接给出缓存在这里的翻译与权限。本例让第一次翻译未命中，由硬件查页表，取得有效、允许用户执行的映射。",
      object: "代码页翻译", before: "虚拟 0x401000 = 页号 0x401 + 页内偏移 0x000",
      after: "假设页表给出物理页框 0x123\n对应物理地址 0x123000",
      inspect: "TLB 未命中可以通过查页表解决。遇到无效映射或权限等问题才可能触发页故障。页号换了，页内偏移保留。"
    },
    {
      id: "l1i", actor: "L1 指令缓存", next: "取指与分支预测",
      title: "取到指令字节，先猜后面该接哪段代码",
      explanation: "选择微操作缓存未命中、L1 指令缓存命中的示例。前端取到程序字节，预测器先沿预计能准时到家的方向取后续指令。真实比较需要等待两次数据加载。",
      object: "代码字节与预测方向", before: "0x401000 起始字节　8B 07　8B 4F 04",
      after: "前两条指令长度为 2 B 和 3 B\n遇到 JA 时暂预测「不跳转」",
      inspect: "代码页翻译、缓存查找和预测在实际实现中可以重叠。若预测错误，后面比较得出方向时要丢弃错误路径上的推测工作。"
    },
    {
      id: "decode", actor: "x86 解码器", next: "微操作队列",
      title: "字节边界切准，才能分出两次读数和一次加法",
      explanation: "以 Intel Core 风格的乱序核说明。解码器识别变长 x86 指令，并交给执行引擎内部操作。用加载和整数加法表示本例的数据依赖，具体微操作数、融合与解码路径取决于微架构。",
      object: "三条有依赖关系的指令", before: "8B 07 ｜ 8B 4F 04 ｜ 01 C8",
      after: "MOV EAX,[RDI]　加载第一个数\nMOV ECX,[RDI+4]　加载第二个数\nADD EAX,ECX　读取两份加载结果",
      inspect: "从 0x401000 起按 2、3、2 字节数，ADD 位于 0x401005。代码字节 01 C8 指定加法，数据中的 DA 是 730 的低字节。"
    },
    {
      id: "rename", actor: "寄存器重命名", next: "乱序调度器",
      title: "同一个 EAX，读旧版本，写新版本",
      explanation: "MOV 和 ADD 都写 EAX，但 ADD 还需要 MOV 产生的旧值。重命名为不同结果分配不同物理位置。调度器能先推进已经就绪的加载，只有两份输入都就绪，这次加法才可执行。",
      object: "寄存器版本 · 示意编号", before: "第一次加载 → P7（EAX）\n第二次加载 → P9（ECX）",
      after: "ADD 读取 P7、P9\n结果分配到 P12（新的 EAX）",
      inspect: "P7、P9、P12 是图中的示意编号，程序只能指定 EAX、ECX。若读 40 的地址先准备好，第二次加载可以先推进。"
    },
    {
      id: "load-store", actor: "地址生成与数据 TLB", next: "加载／存储队列",
      title: "两个 32 位操作数，落在同一条缓存行里",
      explanation: "把 RDI 设为 0x602040。一条加载从这里读 4 B，另一条从 RDI+4 读 4 B。数据 TLB 翻译数据页。加载队列跟踪未完成的读取，并检查与较早存储的依赖。本例没有可转发的同址旧写入。",
      object: "数据地址与两个加载槽位", before: "0x602040 和 0x602044\n同一 4 KiB 页的偏移 0x040 和 0x044",
      after: "一条 64 B 缓存行内占用 8 B\nDA 02 00 00 ｜ 28 00 00 00",
      inspect: "小端序下，DA 在最低地址，02 紧随其后。因此第一个数是 0x000002DA，即 730。内核页缓存保存文件数据，这一幕的硬件数据缓存保存内存行。"
    },
    {
      id: "cache-path", actor: "L1 数据缓存", next: "执行单元",
      title: "缓存命中和访问内存，最后应交回同样的数",
      explanation: "沿一条普通可缓存、无其他核心持有已修改副本的示例路径看。L1D 命中可以提供数据。若未命中，继续查 L2，再到共享末级缓存 LLC。这些层级都没有时，内存控制器才向 DRAM 请求。",
      object: "一条 64 B 缓存行的来源", before: "L1D 命中 → 直接取输入\nL1D 未命中 → L2 → LLC → 必要时访问 DRAM",
      after: "所需的 8 B 到达，两次加载完成\nP7=730，P9=40",
      inspect: "热缓存和需要访问 DRAM 的路径最终都交回 730 与 40，延迟与一致性流量可能不同。"
    },
    {
      id: "alu-carry", actor: "整数 ALU", next: "加法结果",
      title: "730 加 40，进位怎样传到更高的字节？",
      explanation: "730 写为 0x02DA，40 写为 0x0028。图中放大低八位，手工模拟进位。真实整数加法器可以用并行逻辑得到相同结果。",
      object: "32 位加法的低八位", before: "730 = 0x02DA，低八位 1101 1010\n40 = 0x0028，低八位 0010 1000",
      after: "A+8=0x12，写 2 进 1；D+2+1=0x10，写 0 进 1\n高字节 02+1=03 → 0x0302=770",
      inspect: "这次 ADD 的辅助进位标志 AF 为 1，因为第 3 位向第 4 位进位。32 位结果没有最高位溢出的无符号进位。后面的 CMP 会重新设置比较标志。"
    },
    {
      id: "clock-edge", actor: "组合逻辑", next: "时序存储",
      title: "把结果的一位留到下一拍",
      explanation: "把 0x0302 的第 1 位单独放大（从位 0 起数），这一位为 1。以满足建立和保持时间的正沿触发 D 触发器说明保存一位结果的原理；真实核心还可能采用旁路、锁存等实现。",
      object: "结果位 1 的教学时序", before: "CLK=0，D=1，设原 Q=0\n组合网络已让这一位稳定",
      after: "CLK 由 0 升到 1\n经过传播延迟 Q=1，此后保持到下一次有效采样",
      inspect: "边沿之后改动 D，Q 会维持上次捕获的值。这里展示一个存储位的原理，没有测量该处理器的周期数或片上波形。"
    },
    {
      id: "retire", actor: "比较与分支单元", next: "按序退休",
      title: "13:00 刚到算准时，超过一分钟才走晚归分支",
      explanation: "CMP EAX,780 按预计到家分钟数减 780 设置标志。无符号严格大于用 JA，需要 CF=0 且 ZF=0。770 小于 780，示例能提前 10 分钟到家。对照把回程加长：781 则晚 1 分钟。",
      object: "预计到家时间与午休边界", before: "770−780 发生无符号借位，CF=1、ZF=0\nJA 的条件是 CF=0 且 ZF=0",
      after: "779：CF=1，不跳；780：ZF=1、CF=0，不跳\n781：ZF=0、CF=0，跳到晚归分支",
      inspect: "CMP EAX,780 可编为 3D 0C 03 00 00，短跳 JA 的操作码为 77。若误写成 JAE，就会错拒 13:00 整到家的方案。"
    },
    {
      id: "store-output", actor: "存储缓冲区与程序", next: "Linux 输出",
      title: "内存里的 0x0302，如何成为回执行上的 770？",
      explanation: "准时分支用 MOV [RSI],EAX 记下预计到家分钟数 770。存储可以先在缓冲区中等待；指令退休与结果对其他核心可见可能在不同时间发生。随后程序格式化整数，通过本任务的输出管道送出。",
      object: "内存数值 → 输出字节", before: "[RSI] 的四个小端字节为 02 03 00 00",
      after: "十进制文本「770」加换行\n输出字节 37 37 30 0A，共 4 B",
      inspect: "770 分钟换回钟表时间是 12:50。40 分钟是教学假设；实际出口、住址、步行、等车和路况不同，必须重算。"
    }
  ],
  sources: [
    ["Intel 指令手册 · MOV、ADD、CMP、Jcc 与分页", "https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html"],
    ["Intel 优化手册 · 前端、调度、缓存和退休", "https://www.intel.com/content/www/us/en/developer/articles/technical/intel64-and-ia32-architectures-optimization.html"],
    ["Linux 内核 · 页表、TLB 和页故障", "https://docs.kernel.org/mm/page_tables.html"],
    ["TI 器件资料 · 上升沿触发 D 触发器", "https://www.ti.com/product/SN74HC74"],
    ["Linux write(2) · 将字节写到文件描述符", "https://man7.org/linux/man-pages/man2/write.2.html"]
  ]
};

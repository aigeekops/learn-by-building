/* A scalar teaching kernel and a separate tensor-core example. No device trace is implied. */
const gpuCourseLesson = {
  title: "「午休」怎样读到「3 岁孩子」？跟一次 GPU 注意力计算",
  evidenceScope: "采用 NVIDIA CUDA 的执行模型。两维向量和线程排布是可手算的教学示意，页面没有采集真实芯片的指令、延迟或缓存轨迹。",
  steps: [
    {
      id: "submit", actor: "CPU", next: "GPU 工作队列",
      title: "CPU 发出计算任务，把向量留在设备端",
      explanation: "从一家人对话里取两处线索，分别放在索引 0「3 岁孩子」与索引 1「午休」。在第二个位置放一个教学查询 q=[1,1]，计算它从这两处各取回多少信息。本例假定 q、两行 K 和两行 V 已在设备内存。CPU 通过 CUDA stream 提交 kernel、形状和设备地址。缺少输入时，需要先安排拷贝或前序计算。",
      object: "这一次 kernel 的输入", before: "q=[1,1]　K(3 岁孩子)=[1,1]　K(午休)=[1,−1]",
      after: "stream A 入队一个 kernel，输入地址已就绪",
      visual: {kind:"flow", rows:[
        ["索引 0 · 3 岁孩子","可读 · K=[1,1]"],
        ["索引 1 · 午休","当前查询 q=[1,1] · 可读 K=[1,−1]"],
        ["索引 2 · 未来","因果掩码遮住 · 权重 0"]
      ], caption:"先猜前两项谁的点积大。这个教学 kernel 只接收两行可见的 K、V，图中保留未来位置以核对可读范围。"},
      inspect: "提交通常对主机异步。CPU 返回到调用方时，GPU 可能尚未开始。已驻留的模型权重也无需为这次请求整份重传。"
    },
    {
      id: "dispatch", actor: "GPU 调度器", next: "流式多处理器 SM",
      title: "把一个线程块放到有资源的 SM 上",
      explanation: "为看清四个乘积，教学 kernel 只启动一个含 32 个线程的块。这个块在一个 SM 上执行，32 个线程组成一个 warp。更大的 grid 有许多块，调度受各 SM 的线程、寄存器与共享内存余量约束。",
      object: "grid → block → warp", before: "grid 1 块 × block 32 线程", after: "某个 SM 上 1 个 warp，lane 编号 0–31",
      inspect: "单块小例只展示映射规则。增加 grid 中的块数，可以给其他 SM 提供工作。一个块的线程在同一 SM 上协作。"
    },
    {
      id: "coalesce", actor: "warp 的加载指令", next: "设备内存层次",
      title: "四个相邻 lane 读四个相邻的键分量",
      explanation: "把两行 FP32 的 K 连续存放。lane 0–3 分别请求一个 4 字节元素。内存系统可以把同一 warp 对相邻地址的请求合并成较少的内存事务。请求可能从缓存满足，未命中时才继续访问更远的层级。",
      object: "K 的四个 FP32 地址", before: "A、A+4、A+8、A+12", after: "依次取回 1、1、1、−1",
      inspect: "改为每个 lane 跨很远取数，比较需要覆盖的内存段。16 字节是有效数据量，实际传输量受地址对齐、事务粒度和缓存影响。设备的全局地址空间可以经过 L2 访问显存。"
    },
    {
      id: "tile", actor: "线程块", next: "共享内存与寄存器",
      title: "需要合作的数据放进块内，当前操作数放进寄存器",
      explanation: "为演示复用，让前两条 lane 把 q 的两个分量放入块内共享内存。同块线程到达屏障后再读取它。随后 lane 0–3 各将自己的 q 分量和 k 分量装入寄存器，供下一条乘法指令使用。",
      object: "共享的 q 与私有的操作数", before: "共享区 q=[1,1]", after: "lane 3 的寄存器里是 q₁=1、k₁=−1",
      inspect: "所选示例的块屏障必须由整块共同到达。生产 kernel 也可能直接用寄存器、warp 内交换或专用加载机制复用数据。"
    },
    {
      id: "issue", actor: "warp 调度器", next: "执行管线",
      title: "同一次发射，有效 lane 才更新计算结果",
      explanation: "SM 的 warp 调度器从就绪的 warp 中选取可发射的指令。教学例这一段只需四个乘积，令 lane 0–3 有效，其余 lane 暂无乘积要写。lane 拥有各自的寄存器，同一条指令可以作用在不同数据上。",
      object: "一条算术指令的有效掩码", before: "32 个 lane 中只有 0、1、2、3 有效", after: "四对操作数分别进入运算",
      inspect: "lane 0、1 计算「3 岁孩子」两个分量的乘积，lane 2、3 计算「午休」两个分量的乘积。回看位置图，有效 lane 有 4 条，可见位置有 2 个。"
    },
    {
      id: "fma", actor: "FP32 算术管线", next: "lane 的寄存器",
      title: "四个 FP32 乘积怎样产生 2 和 0",
      explanation: "沿普通浮点管线做标量乘加。用零作累加初值，FMA 计算 a×b+0。lane 0–3 分别得到 1、1、1、−1，再让同一行的两个 lane 交换部分结果并相加，得到 q 与两个键的点积。",
      object: "两行 QK 点积", before: "3 岁孩子 1×1、1×1　午休 1×1、1×(−1)", after: "3 岁孩子 1+1=2　午休 1−1=0",
      inspect: "这一幕选用 CUDA core 的普通浮点运算路径说明乘加。四个乘积的符号、各自归属哪一行，都能独立手算。实际编译器会自行选择合适指令。"
    },
    {
      id: "mma", actor: "协作线程", next: "Tensor Core",
      title: "把问题换成大矩阵，另一条乘加路径才有意义",
      explanation: "上一幕的小例已经算出点积。另看生产模型中的矩阵乘法，Q 与 K 往往按块装入寄存器片段。支持的架构可让线程协作发出 MMA 指令，在 Tensor Core 上做矩阵乘加并累积 C。",
      object: "矩阵块乘加的对照", before: "输入块 A[M,K] 与 B[K,N]，已有累加块 C", after: "累加块 D = A×B + C",
      inspect: "例如支持相应形状和精度的架构可执行 m16n8k16 的 warp 级 MMA。实际库会按形状、数据类型和设备选 kernel。本页的二维示例没有测得 Tensor Core 指令。"
    },
    {
      id: "reduce", actor: "计算 lane", next: "归约结果",
      title: "先缩放，再共同找出本行的最大值",
      explanation: "键的维度是 2，两项点积都除以 √2。为了稳定地计算 softmax，先在这行分数中求最大值，再让每项减去同一个最大值。相对差距得以保留，较大的指数输入变成 0。",
      object: "一行缩放后的分数", before: "[2,0] ÷ √2 = [√2,0]", after: "减最大值 √2 → [0,−√2]",
      inspect: "本例两个位置都允许被看见。因果掩码若遮住一个位置，应在 softmax 之前处理其分数；它与上一幕控制执行 lane 的掩码用途不同。"
    },
    {
      id: "softmax", actor: "执行 lane", next: "本行的注意力权重",
      title: "把两份指数加起来，用同一个和做分母",
      explanation: "对减过最大值的两项取指数，得到 1 和约 0.2431167。参与这一行的线程归约求和，取回相同分母，分别做归一化。在「午休」这一行，第一份权重给「3 岁孩子」，第二份给当前位置。",
      object: "两个可见位置的权重", before: "分母 1 + 0.2431167 ≈ 1.2431167", after: "3 岁孩子 80.44%　午休 19.56%",
      inspect: "把 q 的第二维从 1 改成 −1，两项点积便交换位置，两项权重也对调。这些数字表示示例中两个位置的混合比例。每天 13:00–15:00 回东四住处午休，是家人明确确认的条件。"
    },
    {
      id: "weighted", actor: "累加寄存器", next: "上下文向量",
      title: "把权重乘回 V，输出两项新数值",
      explanation: "给「3 岁孩子」的值向量 V=[4,0]，给「午休」的 V=[0,4]。第一个输出分量累加两份 V 的第一项，第二个分量同理。输入和权重保持更多小数位，最后才对显示结果取近似。",
      object: "这个查询位置的输出", before: "0.8044297×[4,0] + 0.1955703×[0,4]", after: "输出约 [3.2177,0.7823]",
      inspect: "两个值向量各自的分量和都为 4，权重之和为 1，所以输出分量和也应为 4。这里的 4 是教学向量的数值。实际融合 kernel 可以分块边算边累积，避免将完整注意力分数矩阵写到显存再读回。"
    },
    {
      id: "cache", actor: "下一次解码", next: "设备上的 KV 缓存",
      title: "生成下一个 token 时，旧的两个位置还能用",
      explanation: "前两个位置的 K 和 V 留在设备上。每种各有 2 个位置、2 个 FP32 分量，所以一共 32 字节。追加第三个位置自己的 K、V 后得到 48 字节，新查询可以对三个允许的位置计算注意力。",
      object: "单层单头 KV 的简化账本", before: "2 个位置 × K/V 两份 × 2 维 × 4 B = 32 B", after: "再追加 16 B，共 48 B",
      inspect: "缓存省下了重算旧 K、V 的工作，后续查询仍可能要读取它们。长前缀解码可能受到内存带宽限制。具体瓶颈还取决于批量、精度和 kernel。"
    },
    {
      id: "complete", actor: "GPU stream", next: "设备上的下一层",
      title: "等有依赖的一步就绪，结果才向前流",
      explanation: "同一 stream 中的后续操作按顺序执行，其他 stream 可用事件等待结果。这个上下文向量通常留在设备上，接着参与当前位置的输出投影与残差计算。",
      object: "从设备内的单头输出到下一层输入", before: "单头输出 [3.2177,0.7823] 就绪", after: "输出投影和残差将生成下一层输入",
      inspect: "若主机确实需要某个设备结果，应在搬运与依赖满足后读取。第 16 周再看模型服务怎样发出工具提议，并查回 10 月 18 日适用的开放规则。"
    }
  ],
  sources: [
    ["NVIDIA CUDA 编程指南 · 执行模型、内存与异步操作", "https://docs.nvidia.com/cuda/archive/12.5.0/cuda-c-programming-guide/index.html"],
    ["NVIDIA CUDA 最佳实践 · 合并访问与共享内存", "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html"],
    ["NVIDIA PTX 指令集 · 线程、浮点乘加与 MMA", "https://docs.nvidia.com/cuda/parallel-thread-execution/index.html"],
    ["NVIDIA 矩阵乘法性能指南 · 分块与 Tensor Core", "https://docs.nvidia.com/deeplearning/performance/dl-performance-matrix-multiplication/index.html"],
    ["NVIDIA 推理优化 · KV 缓存与带宽", "https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/"],
    ["FlashAttention 原论文 · 分块与片上归约", "https://arxiv.org/abs/2205.14135"]
  ]
};

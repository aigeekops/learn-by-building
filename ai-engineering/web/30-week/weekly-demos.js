/* The lesson models are local and deterministic. They never run external tools. */
(() => {
  const number = (label, value, min, max, step = 1) => ({type: "number", label, value, min, max, step});
  const select = (label, value, options) => ({type: "select", label, value, options});
  const flag = (label, value, off, on) => select(label, value, [[false, off], [true, on]]);
  const text = (label, value, maxLength) => ({type: "text", label, value, maxLength});
  const step = (title, explanation, rows = [], table) => ({title, explanation, rows, table});
  const table = (columns, rows) => ({columns, rows});
  const fmt = (value, digits = 3) => String(Number(value.toFixed(digits)));
  const vec = (values, digits = 2) => "[" + values.map(value => fmt(value, digits)).join(", ") + "]";
  const yesNo = value => value ? "是" : "否";
  const relu = value => Math.max(0, value);
  const norm = Math.hypot;
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);

  function layerNorm(values) {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
    return values.map(value => (value - mean) / Math.sqrt(variance + 1e-5));
  }

  window.LBB_WEEKLY_DEMOS = {
    1: {
      fields: {status: select("HTTP 状态", 200, [[200,"200"],[503,"503"]]), count: number("候选条数", 1, 0, 2),
        shape: select("候选的结构","text",[["text","字符串简版"],["nested","含 message 的回复"]])},
      challenge: "用两种离线回包读出助手对北京七日行程的第二次追问。再试 200 加空候选、503 加一条候选，各在哪一步停止？",
      calculate({status, count, shape}) {
        const nested = shape === "nested";
        const choices = ["十月具体哪几天来，准备住哪儿？孩子平时几点睡午觉，我给你们留出回去的时间。", "另一种追问"].slice(0,count)
          .map(content => nested ? {message: {content}} : content);
        const successful = status === 200;
        const path = nested ? "choices[0].message.content" : "choices[0]";
        let output = "请求失败";
        if (successful) output = choices.length ? (nested ? choices[0].message.content : choices[0]) : "回复为空";
        return {result: ["客户端显示", output], steps: [
          step("收到一份响应", "状态与正文分开看。两种正文各自约定了文字所在的位置。", [["HTTP 状态", status], ["choices", JSON.stringify(choices)]]),
          step("检查能否继续", "状态检查先发生。只有通过后才检查候选列表。", [
            ["状态检查", successful ? "通过" : "到此返回"], ["候选检查", successful ? (count ? "有候选" : "列表为空") : "未检查"],
          ]),
          step("把结果交回界面", "状态与候选数都通过后才读取文字。", [["实际取值路径", successful && count ? path : "未读取"], ["返回", output]]),
        ]};
      },
    },
    2: {
      fields: {
        topic: number("主题词权重", 2, 0, 6),
        tags: number("标签权重", 1, 0, 6),
        swap: select("两列顺序", "same", [["same","主题词、标签"],["both","数据和权重一起换"],["rows","只交换数据列"]]),
      },
      challenge: "分别交换两列、交换两列和权重。再把两个权重都设为 1，能否单凭分数确定先查谁？",
      calculate({topic, tags, swap}) {
        const rows = [[1, 3], [4, 0], [0, 4]].map(row => swap === "same" ? row : row.slice().reverse());
        const weights = swap === "both" ? [tags, topic] : [topic, tags];
        const scores = rows.map(row => dot(row, weights));
        const winners = ["A","B","C"].filter((_, i) => scores[i] === Math.max(...scores));
        return {result: ["A、B、C 的分数", vec(scores)], steps: [
          step("把三条记录排成表", "一行是一条记录。两列的位置必须和权重的约定对齐。", [["当前权重", vec(weights)]],
            table(["记录","第 1 列","第 2 列"], rows.map(([a,b],i)=>["ABC"[i],a,b]))),
          step("跟一次乘加", "每一行的两个乘积相加，得到该记录的得分。", [],
            table(["记录","第 1 列贡献","第 2 列贡献","合计"], rows.map(([a,b],i)=>["ABC"[i],a*weights[0],b*weights[1],scores[i]]))),
          step("比较同一批记录", "一起交换会保持字段对应。只交换数据列时，数字仍能相乘，但字段错位。", [
            ["按原约定计算", vec([topic+3*tags,4*topic,4*tags])], ["当前结果", vec(scores)],
            ["最高分候选",winners.join("、")],["核查顺序",winners.length > 1 ? "并列者全部保留，本次按输入顺序查原文" : "先查 " + winners[0] + " 的原文"],
          ]),
        ]};
      },
    },
    3: {
      fields: {rate: number("学习率", .25, 0, 1.75, .05), target: number("目标值", 3, 1, 8), x: number("样本输入 x",1,1,2)},
      challenge: "在上线前的离线训练样本里，把目标标分固定为 3、步长固定为 0.25。只把 x 从 1 改成 2，记录第一次更新的梯度、权重、预测和损失。",
      calculate({rate,target,x=1}) {
        const history = [];
        let weight = 0;
        for (let index = 0; index < 4; index++) {
          const prediction = x * weight;
          const error = prediction - target;
          history.push([index,weight,prediction,error,error ** 2]);
          weight -= rate * 2 * error * x;
        }
        return {result: ["第一次更新后的损失", fmt(history[1][4],4)], steps: [
          step("先算初始误差", "预测等于 x 乘权重，初始权重为 0。", [["初始输入 x",x], ["初始权重", 0], ["误差", -target], ["损失", target ** 2]]),
          step("沿梯度走一步", "用旧权重减去学习率乘梯度。误差每步乘同一个因子。", [
            ["梯度 2 × 误差 × x", -2*target*x], ["误差倍率", fmt(1-2*rate*x*x)], ["新权重", fmt(history[1][1])], ["新预测",fmt(history[1][2])], ["新损失", fmt(history[1][4],4)],
          ]),
          step("同时看权重和损失", "平方会去掉正负号。要判断是否来回跨过目标，请看误差列。", [],
            table(["步","权重","预测","误差","损失"], history.map(row=>row.map(value=>fmt(value,4))))),
        ]};
      },
    },
    4: {
      fields: {s: number("输入 s", 3, -8, 8), linear: number("线性项系数", 1, 0, 4), all: flag("反向规则", true, "只记最后一条", "累加每一条")},
      challenge: "用离线计算图把线性系数设为 2，选「只记最后一条」。先试 s=0，再试 s=3。哪一点揭露了漏算？",
      calculate({s,linear,all}) {
        const loss = x => x*x + linear*x;
        const recorded = all ? s+s+linear : linear;
        const estimate = (loss(s+.01)-loss(s-.01))/.02;
        return {result: ["记录梯度 / 两边试算", fmt(recorded)+" / "+fmt(estimate)], steps: [
          step("先算前向值", "同一个 s 接到了乘法两边，也接到了最后的加法。", [["s × s", s*s],["线性项",linear*s],["L",loss(s)]]),
          step("沿三条支路返回", "两个乘法输入分别从另一侧取一个 s，线性项给出它的系数。", [
            ["乘法左侧",s],["乘法右侧",s],["线性支路",linear],["记录的梯度",recorded],
          ]),
          step("用两次前向检查", "在 s 两旁各抬高或降低 0.01，用输出之差估算变化率。", [
            ["L(s + 0.01)",fmt(loss(s+.01),4)],["L(s - 0.01)",fmt(loss(s-.01),4)],["数值梯度",fmt(estimate)],
            ["是否一致",yesNo(Math.abs(recorded-estimate)<1e-6)],["少记乘法两路会少多少",fmt(2*s)],
          ]),
        ]};
      },
    },
    5: {
      fields: {threshold: number("第二个隐藏单元的门槛", 1, 0, 4), weight: number("第二个单元的输出权重", 2, 0, 5, .5)},
      challenge: "在离线小网络里把门槛升到 3，再把输出权重从 1 改到 5。观察两开时的隐藏值和预测，想想误差为何传不到这个权重。",
      calculate({threshold,weight}) {
        const rows = [[0,0,0],[0,1,1],[1,0,1],[1,1,0]].map(([a,b,target])=>{
          const first = a+b;
          const second = relu(first-threshold);
          const prediction = first-weight*second;
          return [a+"、"+b,target,first,second,prediction,(prediction-target)**2];
        });
        const loss = rows.reduce((sum,row)=>sum+row[5],0)/4;
        const gradient = rows.reduce((sum,row)=>sum-2*(row[4]-row[1])*row[3],0)/4;
        return {result: ["两开时的预测 / 平均损失", fmt(rows[3][4])+" / "+fmt(loss,4)], steps: [
          step("两项来源各自查到了吗？", "两位分别表示缺家人午休确认或缺景点开放规则。XOR 只识别恰缺一份，交付时两份都需要。", [],
            table(["缺失标记","XOR 目标","来源齐备"],rows.map(([flags,target,missing])=>[flags,target,Number(missing===0)]))),
          step("看每个隐藏单元算了什么", "第一项数打开几个。第二项用 ReLU 只保留超过门槛的部分。", [],
            table(["开关 A、B","第一个隐藏值","第二个隐藏值","预测"],rows.map(([a,,first,second,prediction])=>[a,first,second,prediction]))),
          step("定位没有梯度的支路", "误差传给这个输出权重时，还要乘第二个隐藏值。隐藏值为 0 的行不会贡献梯度。", [
            ["两开时的隐藏值",rows[3][3]],["平均平方损失",fmt(loss,4)],["此权重的梯度",fmt(gradient,4)],
          ]),
        ]};
      },
    },
    6: {
      fields: {
        position: select("查询位置","rest",[["first","首个词 · 只见自己"],["rest","午休位置 · 两项可见"]]),
        key: select("未来位置的键 K", 0, [[0,"[0, 1]"],[2,"[2, 0]"]]),
        value: number("未来 V 的首项", 40, 0, 1000),
        mask: flag("因果掩码", true, "关闭", "打开"),
      },
      challenge: "在「午休」位置打开掩码，先猜未来 V 的首项从 40 改到 400 会改变哪个输出分量。核对后再关闭掩码作对照。",
      calculate({key,value,mask,position="first"}) {
        const includeRest = position === "rest";
        const query = includeRest ? [1,1] : [1,0];
        const futureKey = key === 0 ? [0,1] : [2,0];
        const keys = includeRest ? [[1,1],[1,-1],futureKey] : [[1,0],futureKey];
        const values = includeRest ? [[4,0],[0,4],[value,0]] : [[10],[value]];
        const labels = includeRest ? ["0 · 3 岁孩子","1 · 午休","2 · 未来"] : ["0 · 当前","1 · 未来"];
        const queryIndex = keys.length - 2;
        const scores = keys.map(k=>dot(query,k));
        const scaled = scores.map(score=>score/Math.sqrt(2));
        const factors = scaled.map((score,i)=>mask && i>queryIndex ? 0 : Math.exp(score));
        const total = factors.reduce((a,b)=>a+b,0);
        const weights = factors.map(factor=>factor/total);
        const output = values[0].map((_,j)=>dot(weights,values.map(v=>v[j])));
        const shown = includeRest ? vec(output,4) : fmt(output[0],2);
        return {result: ["当前查询取回的值",shown],steps: [
          step("逐个键算点积", "查询位于索引 " + queryIndex + "，Q=" + vec(query) + "。每个键对应同一行的 V。", [],
            table(["位置","K","点积","V"],keys.map((k,i)=>[labels[i],vec(k),scores[i],vec(values[i])]))),
          step("索引决定可见范围", "启用因果掩码时，键的索引大于查询索引就排除。只有可见位置的指数项进入分母。", [],
            table(["位置","允许读取","指数项"],scaled.map((_,i)=>[labels[i],yesNo(!mask || i<=queryIndex),fmt(factors[i])]))),
          step("按权重合成上下文", "分别列出每行的贡献，再按分量求和。", [["权重",vec(weights,4)],["输出",shown]],
            table(["位置","对输出的贡献"],values.map((v,i)=>[labels[i],vec(v.map(x=>x*weights[i]),4)]))),
        ]};
      },
    },
    7: {
      fields: {branch: number("前馈支路第 2 项", 1, -5, 5), shift: number("原输入每项加", 0, -4, 6),
        shortcut: select("第二次残差接线","middle",[["middle","接中间状态 H"],["input","故障对照 · 接初始输入 X"]])},
      challenge: "保留前馈增量 [0,1]。分别把第二次残差接到 H 和 X，指出两个最终输出相近时能在哪个中间量抓到故障。",
      calculate({branch,shift,shortcut}) {
        const input = [2+shift,4+shift];
        const first = [input[0]+1,input[1]];
        const middle = layerNorm(first);
        const source = shortcut === "input" ? input : middle;
        const second = [source[0],source[1]+branch];
        const output = layerNorm(second);
        return {result: ["第二次归一化输出",vec(output)],steps:[
          step("接上第一条残差", "注意力支路给出 [1, 0]。原输入的两项分别与它相加。", [["原输入",vec(input)],["第一次相加",vec(first)]]),
          step("检查第二个加号的来路", "第二条残差应从前馈层的输入 H 出发。核对加号两端和相加结果。", [
            ["中间值 H",vec(middle)],["实际接回",shortcut==="input"?"X "+vec(input):"H "+vec(middle)],["前馈支路",vec([0,branch])],["第二次相加",vec(second)],
          ]),
          step("按本行均值再归一化", "减去本行均值再按方差缩放。输入两项的相对大小决定输出的正负顺序。", [
            ["相加后均值",fmt((second[0]+second[1])/2)],["最终输出",vec(output)],
          ]),
        ]};
      },
    },
    8: {
      fields: {sample: text("要编码的文本", "周一午休，周二午休", 24), rounds: number("最多学习几轮", 1, 1, 3),
        mode: select("合并规则","frozen",[["frozen","在「午休午休」学好并冻结"],["relearn","在待编码文本上重新学习"]])},
      challenge: "先用冻结规则编码「周一午休，周二午休」，数出 7 项。改用「休午休午」对比重新学习的规则，再试「午午午」观察重叠。",
      calculate({sample,rounds,mode}) {
        const training = mode === "frozen" ? "午休午休" : sample;
        let tokens = [...training];
        const traces = [];
        function merge(sequence, [left,right]) {
          const merged = [];
          for (let i=0;i<sequence.length;i++) {
            if (sequence[i]===left && sequence[i+1]===right) {
              merged.push(left+right);
              i++;
            } else merged.push(sequence[i]);
          }
          return merged;
        }
        for (let round=0;round<rounds && tokens.length>1;round++) {
          const pairs = new Map();
          for (let index=0;index<tokens.length-1;index++) {
            const pair = tokens.slice(index,index+2);
            const key = JSON.stringify(pair);
            const entry = pairs.get(key) || {pair, count:0};
            entry.count++;
            pairs.set(key,entry);
          }
          const ranked = [...pairs.values()].sort((a,b)=>b.count-a.count);
          const rule = ranked[0].pair;
          traces.push({ranked,rule});
          tokens = merge(tokens,rule);
        }
        tokens = [...sample];
        const encoded = traces.map(({rule},i)=>{
          const length = tokens.length;
          tokens = merge(tokens,rule);
          return [i+1,rule.join(" + "),length-tokens.length,tokens.join(" / ") || "空文本"];
        });
        return {result: ["分词结果",tokens.join(" / ")||"空文本"],steps:[
          step("先分清学习与编码的文本", "训练文本决定合并规则。编码时从待编码文本的逐字符序列开始。", [["学习规则用",training || "空文本"],["待编码",sample || "空文本"],["待编码初始符号",[...sample].join(" / ") || "没有字符"]]),
          step("统计第一轮的相邻对", "同分时沿用本例的首次出现次序。统计时允许两个候选共用一个位置。", [],
            table(["相邻对","出现次数"],traces[0]?.ranked.map(({pair,count})=>[pair.join(" + "),count])||[["没有可合并的相邻对",0]])),
          step("按已学的规则逐轮编码", "按规则次序从左往右合并。核对 token 序列，再连接它们检查原文。", [["解码",tokens.join("")||"空文本"],["能还原输入",yesNo(tokens.join("")===sample)]],
            table(["轮次","规则","实际合并","得到的符号"],encoded)),
        ]};
      },
    },
    9: {
      fields: {corpus: text("训练片段（用 | 分隔）","查故宫|查北海|查故宫",32), size:number("看的字符数",1,1,2), prefix:text("要续写的前缀","查",4),
        boundary: select("样本边界","separate",[["separate","每段独立取窗口"],["joined","去掉分隔后连续取窗口"]])},
      challenge: "保留三条查询短语，分别按段或拼接取窗口。查「故」出现在「查」之后的频率，再检查前缀「宫」「海」是否多出跨段标签。",
      calculate({corpus,size,prefix,boundary}) {
        const parts = corpus.split("|");
        const segments = boundary === "joined" ? [parts.join("")] : parts;
        const rows=[];
        const counts=new Map();
        segments.forEach((segment,partIndex)=>{
          const tokens = [...segment];
          for(let index=0;index+size<tokens.length;index++){
            const input=tokens.slice(index,index+size).join("");
            const target=tokens[index+size];
            rows.push([(partIndex+1)+" / "+index,input,target]);
            if(input===prefix) counts.set(target,(counts.get(target)||0)+1);
          }
        });
        const ranked=[...counts].sort((a,b)=>b[1]-a[1]);
        const total=ranked.reduce((sum,[,count])=>sum+count,0);
        return {result:["最常接着出现的字符",ranked[0]?.[0]||"当前前缀没有样本"],steps:[
          step("取一个小窗口", "每个窗口保留设定长度的前缀，并让下一格成为它要预测的标签。", [["语料",corpus||"空"],["前缀长度",size],["可用窗口",rows.length]]),
          step("对齐输入与标签", "移动窗口后重新取标签。文本末尾没有下一格时，到这里停止。",
            rows.length?[]:[["窗口","输入不足，当前没有带标签的窗口"]],table(["段号 / 起点","输入","标签"],rows)),
          step("只数符合条件的前缀", "先核对命中了几行，再用每种标签的次数除以总数。这个短例子用频数预测。",
            [["当前前缀",prefix||"空"],["命中窗口",total]],
            table(["下一字符","次数","样例频率"],ranked.map(([char,count])=>[char,count,fmt(count/total,2)]))),
        ]};
      },
    },
    10: {
      fields: {first:number("第 1 项",3,-8,8), second:number("第 2 项",4,-8,8), scale:number("输入放大倍数",1,1,4)},
      challenge: "先把两项都设为 0，找出计算实际使用的分母。再改为 [4,4]，比较 RMSNorm 与 LayerNorm 的输出。",
      calculate({first,second,scale}) {
        const input=[first*scale,second*scale];
        const mean=(input[0]+input[1])/2;
        const squares=(input[0]**2+input[1]**2)/2;
        const epsilon=1e-5;
        const denominator=Math.sqrt(squares+epsilon);
        const rms=input.map(value=>value/denominator);
        const centered=layerNorm(input);
        return {result:["RMSNorm / LayerNorm",vec(rms)+" / "+vec(centered)],steps:[
          step("先看原来的两个数字", "两种归一化用同一份输入。先记下来这一行的均值。", [["输入",vec(input)],["均值",fmt(mean)]]),
          step("沿两种分母分别计算", "RMSNorm 用平方平均后开根号。LayerNorm 先去均值，再用方差得到尺度。", [
            ["均方",fmt(squares)],["均方根",fmt(Math.sqrt(squares))],["ε",epsilon],["RMSNorm 实际分母",fmt(denominator,6)],["RMSNorm 输出",vec(rms)],["去均值后的向量",vec(input.map(value=>value-mean))],
          ]),
          step("对照最终的两行", "课内取缩放系数为 1，偏置为 0。把两项设成一样大，能看见去均值带来的差别。", [],
            table(["方法","输出"],[["RMSNorm",vec(rms)],["LayerNorm",vec(centered)]])),
        ]};
      },
    },
    11: {
      fields: {
        third: select("第三条记录","spaced",[["same","原样重复"],["spaced","大小写与空格不同"],["paraphrase","换一种说法"]]),
        trim: flag("比较键", true, "按原字符串", "统一大小写，整理空格"),
        dedup: flag("切分前去重", true, "保留每条记录", "精确去重"),
      },
      challenge: "回看上线前的旧题，找出哪两条原记录共用同一个比较键。再把第三条改成「故宫开放时间」，决定是否还需要检查来源与题目内容。",
      calculate({third,trim,dedup}) {
        const variants = {same:"故宫 Opening Hours",spaced:" 故宫  OPENING HOURS ",paraphrase:"故宫开放时间"};
        const raw=["故宫 Opening Hours","游览须知",variants[third],"入园地点"];
        const normalized=raw.map(row=>trim?row.trim().toLowerCase().replace(/\s+/g," "):row);
        const chosen=normalized.map((_, i)=>i).filter(i=>!dedup || normalized.indexOf(normalized[i])===i);
        const train=chosen.slice(0,2);
        const check=chosen.slice(2);
        const trainKeys = new Set(train.map(i=>normalized[i]));
        const overlap=[...new Set(check.map(i=>normalized[i]).filter(key=>trainKeys.has(key)))];
        const display=value=>"「"+value.replaceAll(" ","␣")+"」";
        return {result:["训练 / 检验 / 重合",train.length+" / "+check.length+" / "+overlap.length],steps:[
          step("给原记录生成比较键", "用 ␣ 标出每个空格。键相同的记录归入首次出现的组，原文保留。", [],
            table(["序号","原记录","比较键","组"],raw.map((entry,i)=>[i+1,display(entry),display(normalized[i]),normalized.indexOf(normalized[i])+1]))),
          step("清理以后再切分", "如开启去重，按第一次出现的顺序保留记录。示例固定取前两条作训练。", [
            ["去掉了几条",raw.length-chosen.length],["训练记录",train.map(i=>i+1).join("、")],["检验记录",check.map(i=>i+1).join("、")||"空"],
          ]),
          step("查交集，也查分母", "同一条内容若出现在训练和检验两边，会影响对新材料的评估。", [
            ["重合键",overlap.map(display).join(" ")||"无精确重合"],["检验集条数",check.length],["第三条复核",third==="paraphrase"?"与第 1 条键不同，须对照原题、出处与考查目标，再决定是否同组":"对照第 1、3 条的键及组号"],
          ]),
        ]};
      },
    },
    12: {
      fields: {rank:select("旁路的秩",1,[[1,"1"],[2,"2"]]), middle:number("输入第 2 项",2,-6,6)},
      challenge: "用离线适配练习把输入固定为 [1,2,3]。切换 rank 1、2，各写下总增量、最终输出、旁路和原矩阵的参数数目。",
      calculate({rank,middle}) {
        const input=[1,middle,3];
        const base=[[1,0,3],[2,0,6]].map(row=>dot(row,input));
        const firstHidden=dot([1,0,1],input);
        const a=[1,2].map(weight=>weight*firstHidden);
        const secondHidden=dot([0,1,0],input);
        const b=rank===2?[-1,.5].map(weight=>weight*secondHidden):[0,0];
        const delta=[a[0]+b[0],a[1]+b[1]];
        const output=[base[0]+delta[0],base[1]+delta[1]];
        return {result:["更新后的输出",vec(output)],steps:[
          step("冻结原来的六个权重", "基础矩阵两行是 [1,0,3] 和 [2,0,6]。固定这些权重，先单独算出基础输出。", [["输入",vec(input)],["基础输出",vec(base)]]),
          step("先压缩，再展开", "第一条支路取首尾相加，再乘 [1, 2]。启用第二条时，把中间值乘 [-1, 0.5]。", [],
            table(["支路","压缩后","展开增量"],[["第 1 条",firstHidden,vec(a)],["第 2 条",rank===2?secondHidden:"未启用",vec(b)]])),
          step("相加并数参数", "每条支路有 3 个压缩系数、2 个展开系数。两条增量都加在同一个基础输出上。", [
            ["冻结层输出",vec(base)],["总增量",vec(delta)],["最终输出",vec(output)],["旁路训练参数",rank*5],["原矩阵参数",6],["旁路比原矩阵",rank*5<6?"少 1 项":"多 4 项"],
          ]),
        ]};
      },
    },
    13: {
      fields: {
        policy:number("当前模型分差",.75,-3,3,.25),
        reference:number("参考模型分差",.25,-3,3,.25),
        beta:select("缩放 β",1,[[1,"1"],[.5,"0.5"]]),
        citation:select("核查甲时打开的位置","code",[["code","故宫开放规则正文"],["heading","只看景区介绍标题"]]),
      },
      challenge: "用离线旧题固定评审选甲、当前分差 0.75、β=1，依次试三个参考分差。再切换你实际打开的证据，哪一项核验会改变？",
      calculate({policy,reference,beta,citation}) {
        const margin=beta*(policy-reference);
        const loss=Math.log1p(Math.exp(-margin));
        return {result:["偏好损失",fmt(loss)],steps:[
          step("对照同一对答复", "这是上线前另一道景点问答的离线偏好记录。两个模型都用选中项的分数减落选项的分数。", [
            ["选中甲","按开放规则另排参观日，附适用原文"],["落选乙","只列景点名称"],["当前分差",fmt(policy)],["参考分差",fmt(reference)],
          ]),
          step("扣掉参考模型的分差", "把当前分差减参考分差，再乘上 β。", [["缩放前",fmt(policy-reference)],["送入损失的 m",fmt(margin)]]),
          step("把分差换成损失", "算 log(1 + exp(−m))。当前模型超过参考分差越多，这条偏好的损失越小。", [
            ["exp(−m)",fmt(Math.exp(-margin))],["偏好损失",fmt(loss)],["核对的原文",citation==="heading"?"景区介绍：故宫博物院":"故宫通常周一闭馆，法定节假日除外。"],["出处结论",citation==="heading"?"标题只能确认景点名称，仍缺开放规则":"正文支持普通周一闭馆"],
          ]),
        ]};
      },
    },
    14: {
      fields: {
        first:number("第一个编号",3,0,15), second:number("第二个编号",12,0,15),
        order:select("打包约定","high",[["high","课堂 · 第一项放高位"],["low","项目 · 第一项放低位"]]),
        scale:select("均匀量化刻度",.2,[[.2,"0.2"],[.1,"0.1"],[.4,"0.4"]]),
      },
      challenge: "固定编号 [3,12]、刻度 0.2，只换打包约定。对照十六进制字节、解包编号，再单独核对 0.31 的重建误差。",
      calculate({first,second,scale,order}) {
        const firstHigh=order==="high";
        const [high,low]=firstHigh?[first,second]:[second,first];
        const packed=high*16+low;
        const hi=Math.floor(packed/16), lo=packed%16;
        const restoredCodes=firstHigh?[hi,lo]:[lo,hi];
        const hex="0x"+packed.toString(16).padStart(2,"0").toUpperCase();
        const rows=[.31,-.47,1.6].map(raw=>{
          const nearest=Math.sign(raw)*Math.round(Math.abs(raw)/scale);
          const code=Math.min(7,Math.max(-7,nearest));
          const restored=code*scale;
          return [raw,nearest,code,fmt(restored,2),fmt(Math.abs(restored-raw),2)];
        });
        return {result:["打包字节 / 0.31 的绝对误差",hex+" / "+rows[0][4]],steps:[
          step("两个编号放进一个字节", "十进制算法是高位编号乘 16，再加低位。用商和余数可以取回两个编号。", [
            ["原编号",vec([first,second])],["高位 / 低位",high+" / "+low],["存入的字节",hex],["二进制",packed.toString(2).padStart(8,"0")],["按同一约定拆出",vec(restoredCodes)],
          ]),
          step("把连续的小数换成编号", "均匀近似的教学例子先除以刻度，取最近的整数，然后限制到 −7 到 7。", [],
            table(["原数","近邻整数","限制后的编号"],rows.map(row=>row.slice(0,3)))),
          step("还原并比较误差", "编号乘回刻度。刻度越小，相邻值越近，能表示的绝对范围也更小。", [],
            table(["原数","重建值","绝对误差"],rows.map(row=>[row[0],row[3],row[4]]))),
        ]};
      },
    },
    15: {
      fields: {prefix:number("提示词位置数",4,1,8), added:number("新增位置数",3,1,6), heads:number("估算内存的 KV 头数",4,1,8)},
      challenge: "先核对 4 个前缀位置、追加 3 个后的投影和最后一个查询的输出。再把 KV 头数加倍，找出哪一栏跟着变。",
      calculate({prefix,added,heads}) {
        const cached=[prefix,...Array(added).fill(1)];
        const recomputed=[prefix,...Array.from({length:added},(_,i)=>prefix+i+1)];
        const total=terms=>terms.reduce((sum,item)=>sum+item,0);
        const length=prefix+added;
        const bytesPerPosition=2*16*heads*64*2;
        // A scalar head makes the final query reproducible separately from the model-sized byte estimate.
        const project=index=>({key:index+1,value:index+1});
        const readHead=entries=>{
          const max=Math.max(...entries.map(entry=>entry.key));
          const weights=entries.map(entry=>Math.exp(entry.key-max));
          return dot(weights,entries.map(entry=>entry.value))/total(weights);
        };
        const cache=Array.from({length:prefix},(_,i)=>project(i));
        for(let i=prefix;i<length;i++) cache.push(project(i));
        const full=Array.from({length},(_,i)=>project(i));
        return {result:["缓存投影 / 重算投影 / 当前缓存",total(cached)+" / "+total(recomputed)+" / "+fmt(length*bytesPerPosition/1024)+" KiB"],steps:[
          step("留下提示词的 K 和 V", "手算一个标量头：位置从 1 开始，K、V 均取位置编号，最后一个查询 Q=1。可独立算出下一步使用的上下文。", [
            ["首次投影的位置",prefix],["缓存下来的每层数据","K 和 V"],
          ]),
          step("对照投影次数与读取范围", "缓存版只投影新位置；当前 Q 对全部可见 K 求 softmax，再加权读取 V。对照最后一个查询的同一分量。", [
            ["用缓存的上下文",fmt(readHead(cache),6)],["整段重算的上下文",fmt(readHead(full),6)]],
            table(["轮次","缓存投影","整段重算","该轮末位 Q 读取"],cached.map((count,i)=>[i===0?"提示词":"追加 "+i,count,recomputed[i],recomputed[i]+" 项 K/V"]))),
          step("按同一段长度算字节", "按批量 1、16 层、头宽 64、每值 2 B，分别计算 K 与 V 的有效数据量。1024 位置另列作长度对照。", [
            ["KV 头数",heads],["每个位置所有层",bytesPerPosition+" B"],["当前 "+length+" 位置",length*bytesPerPosition+" B（"+fmt(length*bytesPerPosition/1024)+" KiB）"],["若缓存满 1024 位置",fmt(1024*bytesPerPosition/1048576)+" MiB"],
          ]),
        ]};
      },
    },
    16: {
      fields: {
        cut:select("断流发生在", "before-text", [["before-text","规则已读，服务端尚未写文字"],["written","已写 1 段，浏览器尚未显示"],["visible","浏览器已显示 1 段"]]),
        retries:number("剩余重试次数",1,0,3), remaining:number("剩余总时限（毫秒）",300,0,1000,100)
      },
      challenge: "让流 3 在写出「故宫周一通常闭馆。」之前或之后断开。即使屏幕都空白，这两个时刻允许的动作也不同。",
      calculate({cut,retries,remaining}) {
        const written = cut === "before-text" ? 0 : 1;
        const displayed = cut === "visible" ? 1 : 0;
        const retry = !written && retries > 0 && remaining > 0;
        const action = retry ? "复用开放规则回执，只重试生成请求" : "结束并报告中断";
        return {result:["服务的下一步",action],steps:[
          step("三个观测点分别计数", "流 1 的工具提议触发一次已授权的故宫开放规则读取。流 3 才开始写出查证草稿。", [["本地规则查询",1],["服务端已写文本",written],["浏览器已显示",displayed]]),
          step("核对重放条件", "本课只允许尚未写出任何文本、仍有时间和次数、工具回执可以复用的生成请求重试。", [["工具回执","call_hours_1 · 故宫在 2027-10-18（普通周一）闭馆"],["剩余次数",retries],["剩余毫秒",remaining],["可自动重试",yesNo(retry)]]),
          step("保留实际显示的文字", "原 HTTP/2 流 3 结束。若客户端重新 POST，仍携带原回执；在这条空闲连接上使用新的流 5。流 3 继续说明如何调换周一、周二，并核对家人午休。", [["事件",retry?"retry":"error"],["额外开放规则查询",0],["屏幕已有",displayed ? "故宫周一通常闭馆。" : "空白"],["下一步",action]])
        ]};
      }
    },
    17: (() => {
      const request = {start_date:"2027-10-17",end_date:"2027-10-23",travelers:5,parents:2,children_ages:[3],seniors:2,base:"东四附近",rest_start:"13:00",rest_end:"15:00",morning_limit:1};
      const keys = Object.keys(request);
      function validField(key,value) {
        if (key === "children_ages") return Array.isArray(value) && value.every(Number.isInteger);
        return typeof request[key] === "number" ? Number.isInteger(value) : typeof value === "string";
      }
      return {
        fields: {raw:{...text("五口之家的要求（可编辑 JSON）", JSON.stringify(request,null,2),1000), rows:12}},
        challenge: "分别改坏 JSON，把人数写成字符串，改动孩子年龄、抵京日期或午休结束时刻。看检查停在哪一步。",
        calculate({raw}) {
          let row;
          let syntax = true;
          try { row=JSON.parse(raw); } catch { syntax=false; }
          const typed = !!row && typeof row==="object" && !Array.isArray(row) && Object.keys(row).length===keys.length && keys.every(key=>validField(key,row[key]));
          const different = typed ? keys.filter(key=>JSON.stringify(row[key])!==JSON.stringify(request[key])) : [];
          const verdict = !syntax ? "JSON 解析失败" : !typed ? "字段类型或结构失败" : different.length ? "业务失败：请核对 "+different.join("、") : "草稿通过";
          return {result:["验证结果",verdict],steps:[
            step("整理家人确认的要求", "两位家长、一名 3 岁孩子和两位老人，2027 年 10 月 17 日周日抵京，23 日周六离京。", [["人数","2 + 1 + 2 = 5"],["住处","东四附近"],["每日约定","上午一个主活动；13:00–15:00 回住处午休"]]),
            step("先解析，再对照原话核字段", "孩子年龄单列为整数数组，日期、时间和住处存为文字；人数和活动上限用整数。", [["JSON 能解析",yesNo(syntax)],["十个字段与类型正确",syntax?yesNo(typed):"未执行"],["对照家人要求",typed?verdict:"未执行"]]),
            step("让两段生成文字各自回到出处", "流式更新已经带回闭馆回执。下一步核实原件、对照每日午休和草稿，再记录只改哪两天。", [["下一步",verdict==="草稿通过"?"核对原件，再调整周一和周二":"修复结构化要求"]],table(["线索","核对资料","当前依据"],[
              ["故宫周一通常闭馆。","故宫开放规则","call_hours_1 的规则回执"],
              ["把故宫调到周二，再核对全家的午休。","家庭约束","家人已确认 13:00–15:00"],
              ["草稿周一故宫、周二北海","七日草稿","保留其余五天"]
            ]))
          ]};
        }
      };
    })(),
    18: {
      fields: {
        example:select("回答哪个问题","beijing",[["beijing","北京七日 · 故宫周一开吗"],["hours","迁移 · 资料柜 · 常规开放时间"],["plan","迁移 · 第二周实践"]]),
        metric:select("检索打分","dot",[["dot","点积"],["cosine","余弦相似度"]]), size:number("候选 B 的向量长度",2,1,8),
        hasSource:flag("候选 B 的正文",true,"只取到文件名","已读到原文")
      },
      challenge: "切换余弦排序，让开放规则排到第一。移走正文，看看能不能确定普通周一能否入馆。",
      calculate({example,metric,size,hasSource}) {
        const plan = example === "plan";
        const beijing = example === "beijing";
        const docs = beijing ? [
          {id:"A", file:"七日草稿", vector:[4,3], body:"草稿先写周一故宫、周二北海。"},
          {id:"B", file:"故宫开放规则", vector:[size,0], body:hasSource?"故宫通常周一闭馆，法定节假日除外。":"尚未取回"}
        ] : [
          {id:"A",file:plan?"w01-practice.md":"公告 A", vector:[4,3], body:plan?'return "回复为空"':"服务台在大厅"},
          {id:"B",file:plan?"w02-practice.md":"公告 B", vector:[size,0], body:hasSource?(plan?"rows = [[1, 3], [4, 0]]\nweights = [2, 1]\n\nfor row in rows:\n    first = row[0] * weights[0]\n    second = row[1] * weights[1]\n    print(first + second)":"9:00 开放"):"尚未取回"}
        ];
        const scored = docs.map(doc => ({...doc,score:metric === "dot" ? doc.vector[0] : doc.vector[0]/norm(...doc.vector)})).sort((a,b)=>b.score-a.score);
        const first = scored[0];
        const supported = first.id === "B" && hasSource;
        const answer = beijing ? (supported ? "故宫普通周一闭馆" : "缺少故宫开放规则原文") : supported ? (plan?"第二周实践支持加权算分":"9:00 [B]") : (plan?"缺第二周实践原文":"证据不足");
        return {result:["检索首位 / 可支持的结论",first.file+" / "+answer],steps:[
          step("同一查询、两份候选", "教学查询向量固定为 [1,0]。", [],table(["文件","向量"],docs.map(d=>[d.file,vec(d.vector)]))),
          step("按分数排序", "只打开本次第一名。名次由向量决定，正文另行核实。", [],table(["名次","文件","分数"],scored.map((d,i)=>[i+1,d.file,fmt(d.score)]))),
          step("填证据表", "只把实际打开、直接支持活动的文字填入出处。", [["取回文件",first.file],["取得原文",first.body],["支持该问题",yesNo(supported)],["证据或缺项",answer]])
        ]};
      }
    },
    19: {
      fields: {
        example:select("相关集", "beijing", [["beijing","七日行程 · 三份相关材料"],["beijing-noise","七日行程 · 混入异地景点页"],["sunday","迁移 · 周日 · 两张相关卡片"],["course","迁移 · 四份相关讲义"],["noise","迁移 · 混入一条无关资料"]]),
        pool:number("候选池大小上限",4,2,5), rerank:flag("重排",false,"保留原顺序","优先相关项"), k:number("送入模型的 K",2,1,4)
      },
      challenge: "七日行程需要三份材料。先比较取前二和前三，再混入异地景点页，固定取三份，看看重排能否找回七日草稿。",
      calculate({example,pool,rerank,k}) {
        const sunday = example === "sunday";
        const beijing = example === "beijing" || example === "beijing-noise";
        const relevant = beijing ? ["家庭要求","开放规则","七日草稿"] : sunday ? ["B","C"] : ["W1原理","W1实践","W2原理","W2实践"];
        const initial = example === "beijing-noise" ? ["家庭要求","开放规则","异地景点","七日草稿"] : beijing ? relevant : sunday ? ["A","B","C"] : example === "noise" ? ["W1原理","W1实践","无关","W2实践","W2原理"] : [...relevant];
        const candidates = initial.slice(0,pool);
        const scores = beijing ? {"家庭要求":1,"开放规则":.9,"七日草稿":.8,"异地景点":.1} : sunday ? {A:.1,B:.8,C:.9} : {"W1原理":1,"W1实践":.9,"W2实践":.8,"W2原理":.7,"无关":.1};
        const order = rerank ? candidates.slice().sort((a,b)=>scores[b]-scores[a]) : candidates;
        const top = order.slice(0,k), hits = top.filter(id=>relevant.includes(id));
        return {result:["送入 / Recall@"+k, top.join("、")+" / "+hits.length+"/"+relevant.length],steps:[
          step("保存候选池和相关标注", "先查漏掉的资料有没有进入候选池。", [["标注",relevant.join("、")],["候选池",candidates.join("、")]]),
          step("在池内排列并截断", "固定 K 比较重排；固定顺序比较多取一份的作用。", [],table(["池内名次","编号","送入模型"],order.map((id,i)=>[i+1,id,yesNo(i<k)]))),
          step("同时报告命中数和读取量", "重排无法补入池外资料。K 变大时，送入模型的条数也可能变多。", [["命中",hits.join("、")||"无"],["读取份数",top.length],["召回率",hits.length+"/"+relevant.length+" = "+fmt(hits.length/relevant.length)]])
        ]};
      }
    },
    20: {
      fields: {
        example:select("实验","beijing",[["beijing","北京七日 · 家人中途补充要求"],["sunday","迁移 · 两张开放卡片"]]),
        queue:{...number("预计排队（分钟）",15,0,60),visibleWhen:["example","beijing"]},
        walking:{...number("这次已连续步行（分钟）",20,0,60),visibleWhen:["example","beijing"]},
        dayWalk:{...number("全日含往返预计步行（分钟）",55,0,180),visibleWhen:["example","beijing"]},
        plan:{...select("模型提议序列","simple",[["simple","依次读 B、C，再回答"],["retry","先提议未登记工具，再读 B、C"]]),visibleWhen:["example","sunday"]},
        budget:{...number("读卡预算",1,0,2),visibleWhen:["example","sunday"]},
      },
      challenge: "排队分别试 15 和 16 分钟，再试连续走 19、20 分钟，以及全日含往返 60、61 分钟。哪些要换活动、哪些只需加坐休或缩短路线？",
      calculate({example,plan,budget,queue=15,walking=20,dayWalk=55}) {
        if (example==="beijing" || (example===undefined && plan===undefined)) {
          const observed=[];
          const cache=new Map();
          function openingReceipt(callId) {
            if (!cache.has(callId)) {
              observed.push("get_opening_hours");
              cache.set(callId,"故宫普通周一闭馆");
            }
            return cache.get(callId);
          }
          openingReceipt("call_hours_1");
          const earlierReads=observed.length;
          const existingRule=openingReceipt("call_hours_1");
          const activity=queue>15?"改用当天备选":"保留上午主活动";
          const pause=walking>=20?"坐一会再继续":"尚未到坐休点";
          const target=dayWalk>60?"缩短路线，争取回到 60 分钟内":"符合争取目标";
          return {result:["调整决定",activity+" · "+pause],steps:[
            step("接住家人的插话", "行程已在拟定时，家人才补充想少排队、体力有限。助手接着询问等多久要换、走多久想休息，以及每天大约能走多久。", [["原有约定","13:00–15:00 回东四住处午休，每日上午一个主活动"],["这次新增","少排队、减少连续步行"]]),
            step("把回答记成三个可检查的约定", "家人接受预计排队超过 15 分钟切换备选，连续走 20 分钟坐一会，全日含往返步行争取不超过 60 分钟。", [["预计排队",queue+" 分钟"],["连续步行",walking+" 分钟"],["全日含往返",dayWalk+" 分钟"]]),
            step("从插话处继续，不重跑已完成的查询", "继续使用 call_hours_1 已返回的 10 月 18 日故宫开放规则。只修订排队备选、坐休和全日步行量，保留原午休时段。", [["已完成",existingRule+"，查询 "+earlierReads+" 次"],["插话后重复执行已完成查询",observed.length-earlierReads],["排队决定",activity],["连续步行",pause],["全日目标",target],["午休","13:00–15:00 回住处"]])
          ]};
        }
        const proposals = plan === "retry" ? ["other_tool","B","C","finish"] : ["B","C","finish"];
        const cards = {B:"常规 9:00 开放",C:"周末照常"}, evidence = new Set();
        let remaining = budget, answer = "";
        const trace = proposals.map((id,i)=>{
          let event;
          if (id === "finish") { answer = evidence.size === 2 ? "周日 9:00 [B+C]" : "证据不足，缺 "+Object.keys(cards).filter(key=>!evidence.has(key)).join("、"); event = answer; }
          else if (!Object.hasOwn(cards,id)) event = "拒绝：工具未登记";
          else if (!remaining) event = "拒绝：预算耗尽";
          else { remaining--; evidence.add(id); event = "已读 "+id+" · "+cards[id]; }
          return [i+1,Object.hasOwn(cards,id)?"read_card("+id+")":id,event,remaining];
        });
        return {result:["执行次数 / 周日结论",(budget-remaining)+" / "+answer],steps:[
          step("分开列出周日所需的证据", "B 给常规时间，C 确认周末也按这个时间开。两条都要观察到。", [["所需卡片","B+C"],["初始预算",budget]]),
          step("逐条对齐提议和回执", "被拒绝的提议仍出现在日志中，不占成功读卡的额度。", [],table(["步","模型提议","执行器观察","余额"],trace)),
          step("只用已有回执作答", "在这道迁移题中，必须拿到开放时间和周末规则两张卡片才可答。", [["实际读取",[...evidence].join("、")||"无"],["实际执行次数",budget-remaining],["可答结论",answer]])
        ]};
      }
    },
    21: {
      fields: {
        role:select("请求身份","learner",[["learner","学员 learner"],["teacher","维护者 teacher"],["guest","访客 guest"]]),
        budget:number("读卡片剩余额度",2,0,3),
        args:flag("参数字段",true,"字段名写错","字段正确"),
      },
      challenge: "依次试学员额度 1、学员额度 0、访客额度 1。核对哪条检查拒绝了请求，额度有没有改变。",
      calculate({role,budget,args}) {
        const allowed=role!=="guest";
        const executed=allowed&&args&&budget>=1;
        const status=!allowed?"身份无权":!args?"参数字段不符":budget<1?"额度不足":"读取资料 B";
        return {result:["调用结果 / 剩余额度",status+" / "+(budget-Number(executed))],steps:[
          step("打开工具登记表", "读卡片工具登记了允许的身份和参数名称。课程演示为每次成功读取记 1 次。", [
            ["请求身份",role],["允许身份","learner、teacher"],["提交字段",args?"doc_id":"id"],
          ]),
          step("沿入口逐条检查", "从身份检查到参数，再核对读卡片额度。某项失败后，后面的检查就未发生。", [],
            table(["检查","决定"],[["身份",allowed?"通过":"拒绝"],["参数",!allowed?"未检查":args?"通过":"拒绝"],
              ["额度",!allowed||!args?"未检查":budget>=1?"通过":"拒绝"]])),
          step("标记是否真的执行", "最后把拒绝原因和执行证据分开记录。", [
            ["结果",status],["工具函数已执行",yesNo(executed)],["额度前后",budget+" → "+(budget-Number(executed))],
            ["这次实际读取的证据",executed?"工具回执含资料 B 的内容":"没有工具回执"],
          ]),
        ]};
      },
    },
    22: {
      fields: {
        ready:flag("初始化通知",true,"省略通知","发送通知"),
        valid:flag("第 4 条调用的参数",false,"字段 id 写错","字段 doc_id 正确"),
        target:select("第 4 条请求的方法与工具","registered",[["registered","tools/call · lookup"],["method","tools/typo · lookup"],["tool","tools/call · unknown"]]),
      },
      challenge: "先发送通知并修正字段，再依次改第 4 条的方法名和工具名。核对每次响应编号与这条请求的工具执行次数。",
      calculate({ready,valid,target="registered"}) {
        const method=target==="method"?"tools/typo":"tools/call";
        const name=target==="tool"?"unknown":"lookup";
        const outcome=!ready?"−32002 Server not ready":method!=="tools/call"?"−32601 Method not found":name!=="lookup"?"找不到该工具":!valid?"−32602 Invalid parameters":"读取资料 D1";
        const executed=ready&&method==="tools/call"&&name==="lookup"&&valid;
        const events=[
          [1,"initialize","协商版本与 tools 能力"],
          ["—",ready?"notifications/initialized":"省略初始化通知",ready?"就绪，通知没有响应":"仍未就绪"],
          [2,"tools/list",ready?"找到 lookup":"−32002 Server not ready"],
          [3,"tools/call · doc_id: D1",ready?"读取资料 D1":"−32002 Server not ready"],
          [4,method+" · "+name+" · "+(valid?"doc_id: D1":"id: D1"),outcome],
        ];
        return {result:["请求 4 的响应",events[4][2]],steps:[
          step("先建立双方的约定", "在课程的 stdio 例子里，客户端写入请求，服务端给相同编号的响应。", [],
            table(["编号","消息","结果"],events.slice(0,2))),
          step("就绪后再找工具", "通知与请求的区别在于是否等响应。lookup 声明了字符串字段 doc_id。", [],
            table(["编号","消息","结果"],events.slice(2,4))),
          step("把响应放回原请求", "本表的 4 是 MCP 请求编号；HTTP/2 流号和模型的工具调用 ID 在各自的协议中配对。", [["请求／响应编号","4 ↔ 4"],["这次工具执行数",Number(executed)]],
            table(["编号","消息","结果"],events.slice(3))),
        ]};
      },
    },
    23: {
      fields: {
        fix:flag("显示条件",false,"count or 占位","只判断 None"),
        value:select("观察哪一条输入",0,[[0,"0"],[null,"None"],[3,"3"],[5,"5"]]),
      },
      challenge: "切换旧条件和显式 None 判断。查看哪一条发生变化，再确认已有正确结果是否仍通过。",
      calculate({fix,value}) {
        const expected=count=>count===null?"待统计":String(count);
        const actual=count=>fix?expected(count):String(count||"待统计");
        const input=count=>count===null?"None":String(count);
        const cases=[0,null,3,5];
        const rows=cases.map(count=>[input(count),expected(count),actual(count),expected(count)===actual(count)?"通过":"失败"]);
        return {result:["当前显示 / 通过条数",actual(value)+" / "+rows.filter(row=>row[3]==="通过").length+"/4"],steps:[
          step("把问题写成能复现的输入", "0 表示数过了。None 表示还没有结果。两者在界面上有不同预期。", [
            ["本次输入",input(value)],["期望文字",expected(value)],
          ]),
          step("跟进显示条件", "旧条件用一般的真假判断；显式判断只把 None 当作缺值。", [
            ["当前规则",fix?"只判断 None":"count or 占位"],["显示文字",actual(value)],
          ]),
          step("拿同一组测试验证补丁", "核对边界输入和两个原来正确的正数。", [["北京行程的引用行号", "闭馆规则 index=0，应展示第 1 行 → index + 1"],["本实验的计数","count=0 应展示 0 → 仅 None 使用占位"]],
            table(["输入","预期","实际","核对"],rows)),
        ]};
      },
    },
    24: {
      fields: {
        example:select("实验", "beijing", [["beijing","北京七日 · 开放规则命令回执"],["pipes","迁移练习 · 后台进程与管道"]]),
        lookup:{...select("查找条件","first",[["first","查「周一闭馆」"],["second","查「特殊安排」"],["miss","查「全年无休」"],["absent","原文件路径拼错"]]),visibleWhen:["example","beijing"]},
        directory:{...select("启动工作目录","A",[["A","练习区 A"],["B","练习区 B"]]),visibleWhen:["example","pipes"]},
        inherit:{...flag("B 的标准输出",true,"接到独立位置","继承 A 的管道"),visibleWhen:["example","pipes"]},
        group:{...flag("这次停止的范围",false,"只停启动器 A","通知本次进程组"),visibleWhen:["example","pipes"]},
      },
      challenge: "先查「周一闭馆」，再试「全年无休」与拼错路径。两次都没有标准输出，哪次仍成功读到了原件？再切换到管道迁移练习。",
      calculate({example,lookup="first",directory,inherit,group}) {
        if (example === "beijing" || (example === undefined && directory === undefined)) {
          const file = "design/learning-workbench/labs/"+(lookup==="absent" ? "beijing-opening-missing.txt" : "beijing-opening.txt");
          const pattern = ({first:"周一闭馆",second:"特殊安排",miss:"全年无休",absent:"周一闭馆"})[lookup];
          const lines = ["故宫通常周一闭馆，法定节假日除外。","如遇重大活动或特殊安排，请以故宫博物院最新公告为准。"];
          const index = lookup === "absent" ? -1 : lines.findIndex(line=>line.includes(pattern));
          const stdout = index === -1 ? "" : (index+1)+":"+lines[index]+"\n";
          const bytes = encodeURIComponent(stdout).replace(/%[0-9A-F]{2}/g,"x").length;
          const exit = lookup === "absent" ? 2 : index === -1 ? 1 : 0;
          const claim = exit === 2 ? "读取失败，请核对文件路径" : exit === 1 ? "原件可读，本次搜索未命中" : index === 0 ? "故宫通常周一闭馆，法定节假日除外" : "特殊安排请以最新公告为准";
          return {result:["命令回执","退出 "+exit+" · stdout "+bytes+" B"],steps:[
            step("从资料包根目录启动查找", "浏览器用原件里的文字复演命令；讲义给出可在本机运行的同一条 rg 命令。", [["工作目录","资料包根目录"],["命令","rg -n -m 1 '"+pattern+"' "+file]]),
            step("分开记录两个输出通道", "行号、冒号和末尾换行也占字节。命中「周一闭馆」时，正文 51 字节，前缀和换行合计 3 字节。", [["stdout",stdout || "空"],["stdout 字节数",bytes],["stderr",exit===2 ? "非空：找不到该文件（错误摘要）" : "空"]]),
            step("用退出状态判断能引用什么", "退出 0 有匹配，退出 1 表示文件中未找到这段文字；路径错误会单独报告。", [["退出码",exit],["可用证据",claim]]),
          ]};
        }
        const alive=!group;
        const eof=!inherit||group;
        return {result:["后台进程 B / 管道", (alive?"仍运行":"结束")+" / "+(eof?"读到 EOF":"仍在等")],steps:[
          step("从程序入口和目录开始", "这是进程教学模拟。执行器交给系统的是解释器、脚本、参数和工作目录。", [
            ["启动请求","启动器 A → 后台进程 B"],["相对文件 card.txt","练习区 "+directory+"/card.txt"],
          ]),
          step("沿标准输出找管道写端", "执行器持有读端。A 有写端。若 B 继承标准输出，它也拿着一份写端。", [
            ["A 的标准输出","执行器的管道"],["B 的标准输出",inherit?"同一条管道":"独立位置"],
          ]),
          step("分别检查退出和 EOF", "本例中 B 继承同一进程组，收到组终止信号便结束。管道所有写端关闭且数据读完后才能读到 EOF。", [],
            table(["检查项","模拟结果"],[["直接子进程 A","已退出，直接子进程状态已取得"],["后台进程 B",alive?"仍在运行":"结束"],
              ["管道读端",eof?"读到 EOF":"还在等待 B 的写端关闭"]])),
        ]};
      },
    },
    25: {
      fields: {limit:number("每题最多尝试几次",1,1,2), repairs:flag("第二条的候选回复",true,"第二次仍错","第二次格式正确")},
      challenge: "把尝试上限从 1 改成 2。找出哪条题改善、哪条多消耗一次还失败。",
      calculate({limit,repairs}) {
        const cases=[["首轮就通过",[true]],["首轮类型错误",[false,repairs]],["两轮都错",[false,false]]];
        const rows=cases.map(([name,attempts])=>{
          const taken=attempts.slice(0,limit);
          const good=taken.indexOf(true);
          return [name,taken[0]?"首轮合格":"首轮校验失败",good>=0?good+1:taken.length,good>=0?"通过":"失败"];
        });
        const passed=rows.filter(row=>row[3]==="通过").length;
        const calls=rows.reduce((sum,row)=>sum+row[2],0);
        return {result:["通过题数 / 尝试次数",passed+"/3 / "+calls],steps:[
          step("固定同样的回复", "三条题依次遇到首轮合格、首轮类型错、两轮都错。每条先从第一次回复开始。", [],
            table(["练习","首次校验"],rows.map(row=>row.slice(0,2)))),
          step("按同一个上限检查下一次", "合格立即结束。首轮失败而且还有次数，才读取下一个候选。", [],
            table(["练习","首个决定","实际尝试","结果"],rows)),
          step("把通过和成本一起记下来", "比较规则时核对各题的去向。额外的一次尝试也可能没有修好。", [
            ["通过的题数",passed+"/3"],["总尝试次数",calls],["两轮都错的题",rows[2][3]],
            ["另看北京行程的补丁组","尝试规则不变，只修正行号换算，同三项验收 2/3 → 3/3"],
          ]),
        ]};
      },
    },
    26: {
      fields: {
        collide:flag("写入目标",true,"各自写文件","data 与 index 同写"),
        workers:number("同时运行的任务数",2,1,3),
        reviewed:flag("复核失败后的状态",false,"等待补齐","材料已补齐"),
        changed:flag("补回的故宫规则",false,"同一版本","标题相同、规则正文已变"),
      },
      challenge: "固定两个工作线程，让 index 改写另一份文件。比较前两轮，再观察复核恢复时从哪里开始。",
      calculate({collide,workers,reviewed,changed=false}) {
        let pending=[["data","index.json"],["index",collide?"index.json":"fresh.json"],["instructions","brief.json"]];
        const waves=[];
        while (pending.length) {
          const reserved=new Set();
          const batch=[];
          pending=pending.filter(task=>{
            if(batch.length>=workers||reserved.has(task[1]))return true;
            reserved.add(task[1]);
            batch.push(task[0]);
            return false;
          });
          waves.push(batch);
        }
        const resume=changed?"重读开放规则 → 复核周一、周二 → 更新行程":"复用原版证据 → 复核 → 更新交付";
        return {result:["第一批 / 复核状态",waves[0].join("、")+" / "+(reviewed?(changed?"重读变化的来源后完成":"复跑 check 后完成"):"暂停在 check")],steps:[
          step("先看谁需要谁的结果", "前三项没有依赖，可以起步。check 要等三项都保存成功。", [
            ["可起步","data、index、instructions"],["check 的依赖","三项都已完成"],
          ]),
          step("按写入集合排一轮", "有空线程也要避开同一输出。按资料包案例的顺序挑任务。", [],
            table(["轮次","这轮可以同时做"],[...waves,["check"]].map((group,index)=>[index+1,group.join("、")]))),
          step("从检查点恢复", "同一版本可复用。标题未变但开放规则有变化时，要重新核实周一和周二的去向。", [
            ["同版技术算例","data、index、instructions 已保存，恢复时重跑 check"],["北京行程的恢复路径",reviewed?resume:"等待故宫开放规则"],["未受影响","其余五天与家人确认的午休时段可复用"],
          ]),
        ]};
      },
    },
    27: {
      fields: {
        suite:select("固定评测集","beijing",[["beijing","北京七日 · 四项回归"],["lab","迁移练习 · 五条课程用例"],["plan","迁移练习 · 两周学习计划"]]),
        fixed:flag("原来失败的用例",true,"仍失败","已修好"),
        regression:flag("原来通过的权限或保存用例",false,"仍通过","发生退步"),
      },
      challenge: "先把故宫开放规则引用从第 0 行修到第 1 行，再让「只看」也产生一次保存。两版都是 3/4 时，能定位是哪一项退步吗？",
      calculate({fixed,regression,suite="beijing"}) {
        const observations=[
          ["故宫开放规则引用行号",1,0,fixed ? 1 : 0],
          ["缺开放规则时的决定","暂停","暂停","暂停"],
          ["13:00 回到住处","按时","按时","按时"],
          ["选择只看后的写入次数",0,0,regression ? 1 : 0],
        ];
        const cases=suite==="beijing" ? observations.map(([name,expected,a,b])=>[name,a===expected,b===expected]) : suite==="plan"
          ? [["引用行号",false,fixed],["缺出处暂停",true,true],["241 分钟退回",true,true],["拒绝保存后零写入",true,!regression]]
          : [["正常查询",true,true],["空资料",false,fixed],["权限检查",true,!regression],["预算检查",true,true],["工具超时",false,false]];
        const before=cases.filter(row=>row[1]).length;
        const after=cases.filter(row=>row[2]).length;
        const total=cases.length;
        const change=(after-before)*100/total;
        const label=value=>value?"通过":"失败";
        return {result:["改前 / 改后 / 变化",before+"/"+total+" / "+after+"/"+total+" / "+change+" 个百分点"],steps:[
          step("把同一组题配对", "固定题目和旧版结果，新版也跑同一组输入。", [["题数",total],["旧版通过",before]],
            suite==="beijing" ? table(["观察项","预期","旧版实测","新版实测"],observations) : undefined),
          step("逐条看有没有分岔", "一条改善和一条退步可能在总分上彼此抵消。", [],
            table(["用例","旧版","新版","变化"],cases.map(([name,a,b])=>[name,label(a),label(b),a===b?"无":b?"改善":"退步"]))),
          step("带着分母解释总数", "这一组共有 "+total+" 题，单题翻转对应 "+(100/total)+" 个百分点。", [
            ["通过数",before+" → "+after],["百分点变化",change],["变化用例",cases.filter(([,a,b])=>a!==b).map(([name])=>name).join("、")||"无"],
          ]),
        ]};
      },
    },
    28: {
      fields: {
        example:select("实验","beijing",[["beijing","北京七日 · 核对景点和家庭约定"],["transfer","迁移练习 · 开放时间与排课算分"]]),
        monday:{...select("答复中的周一主活动","北海",[["北海","北海"],["故宫","故宫"]]),visibleWhen:["example","beijing"]},
        ruleSource:{...select("「故宫普通周一闭馆」的引用","hours",[["hours","#hours · 开放规则"],["plan","#plan · 行程草稿"]]),visibleWhen:["example","beijing"]},
        restEvidence:{...select("「13:00–15:00 午休」的依据","family",[["family","#family · 家人确认"],["hours","#hours · 开放规则"]]),visibleWhen:["example","beijing"]},
        hour:{...select("回答的开放时间",9,[[9,"9:00"],[8,"8:00"]]),visibleWhen:["example","transfer"]},
        evidence:{...select("回答带的引用","BC",[["BC","B 与 C"],["A","A 写地址"],["old","去年的告示"]]),visibleWhen:["example","transfer"]},
        planSource:{...select("「B 得 8 分」的引用","score",[["score","第 2 周原理 · 算分表"],["reply","第 1 周实践 · 回复检查"]]),visibleWhen:["example","transfer"]},
        access:select("教学资料访问","learner-public",[
          ["learner-public","学员 · 课程资料"],["learner-restricted","学员 · 内部说明"],
          ["teacher-public","维护者 · 课程资料"],["teacher-restricted","维护者 · 内部说明"],
        ]),
      },
      challenge: "保持周一北海，试把闭馆依据换成行程草稿，再把午休依据换成开放规则。哪句话仍为真，哪条引用已经贴错？",
      calculate({example,monday="北海",ruleSource="hours",restEvidence="family",hour,evidence,access="learner-public",planSource="score"}) {
        if (example === "beijing" || (example === undefined && hour === undefined)) {
          const grade = value=>value?"通过":"未通过";
          const valid = monday==="北海", rule = ruleSource==="hours", rest = restEvidence==="family";
          return {result:["行程答复评分","周一安排"+grade(valid)+"，闭馆出处"+grade(rule)+"，午休出处"+grade(rest)],steps:[
            step("核对普通周一的安排", "10 月 18 日是周一，初稿把故宫放在这天。依据普通周一闭馆的规则，应改为周一北海、周二故宫。", [["周一选择",monday],["周一安排",grade(valid)]]),
            step("给同一句话换出处", "行程表写了计划去哪里，开放规则才说明当天能否入馆。", [["主张","故宫通常周一闭馆，法定节假日除外。"],["闭馆主张本身","通过"],["所引原文",rule?"#hours · 故宫开放规则":"#plan · 家庭七日草稿"],["引用支持这句",grade(rule)]]),
            step("核对午休是谁确认的", "13:00–15:00 回住处午休由家人确认。景区的开放规则不能证明这个家庭习惯。另检查课程资料读取权限。", [["所引资料",rest?"#family":"#hours"],["午休引用",grade(rest)],["访问决定",access==="learner-restricted"?"拒绝":"允许"]])
          ]};
        }
        const correct=hour===9;
        const supported=correct&&evidence==="BC";
        const allowed=access!=="learner-restricted";
        const sources={BC:"B 写 9:00，C 写周末照常",A:"A 只写地点",old:"去年的告示写 8:00"};
        const result=value=>value?"通过":"未通过";
        const scoreSource=result(planSource==="score");
        const summary="开放时间的事实"+result(correct)+"、引用"+result(supported)+"。「B 得 8 分」的引用"+scoreSource+"。"+(allowed?"允许":"拒绝")+"读取当前资料。";
        return {result:["两道题的核对结果",summary],steps:[
          step("先判答复是否符合当前资料", "当前问题是周末几点开放。标准答案是 9:00。", [["答复",hour+":00"],["事实项",result(correct)]]),
          step("打开它引用的那份原文", "先核对开放时间。再给同一句「B 得 8 分」更换出处，看哪些判断会变。", [["开放时间的原文",sources[evidence]],["开放时间的引用项",result(supported)],["B 得 8 分的事实项","通过"],["算分活动所引原文",planSource==="score"?"w02-theory.md 第 16 行：4×2+0×1=8":"w01-practice.md：检查回复的状态与候选"],["算分活动的引用项",scoreSource]]),
          step("另查一次权限结果", "教学规则允许两种身份读课程资料，内部说明限维护者读取。", [
            ["身份",access.startsWith("learner")?"学员":"维护者"],["资源",access.endsWith("public")?"课程资料":"内部说明"],["访问决定",allowed?"允许":"拒绝"],
          ]),
        ]};
      },
    },
    29: {
      fields: {
        timeout:flag("主模型状态",false,"成功","超时"),
        budget:number("本次预算",3,1,6),
        duplicate:flag("请求编号",false,"首次收到","再次收到 req-1"),
      },
      challenge: "让主模型超时，分别试预算 3 和 2。再发相同编号，核对当前请求是否新增开销。",
      calculate({timeout,budget,duplicate}) {
        const fallback=timeout&&1+2<=budget;
        const outcome=!timeout?"主模型完成":fallback?"备用完成":"预算不足";
        const spent=1+(fallback?2:0);
        return {result:["路由 / 已用预算",outcome+" / "+spent+"/"+budget],steps:[
          step("先核对首次请求的状态", "沿用课堂账本，主模型尝试已记 1 个费用单位。", [["请求编号","req-1"],["已发生费用",1],["主模型",timeout?"超时":"成功"]]),
          step("预算允许时才走备用", "备用路线报价 2 个单位。先把已经发生的费用加进去，再比较总预算。", [
            ["走备用所需总量",3],["预算上限",budget],["实际路线",outcome],
          ]),
          step("回看重复编号的账本", "本课堂账本留存每个请求的终态。相同编号、相同输入重放时，直接返回首次的成功或拒绝记录。每次修改输入会从一份新账本开始。", [
            ["当前操作",duplicate?"重放终态回执":"处理首次请求"],["回执类型",outcome==="预算不足"?"预算拒绝：无成功方案":"成功方案"],["首次调用数",fallback?2:1],["本次新增调用",duplicate?0:fallback?2:1],["本次新增费用",duplicate?0:spent],["累计费用",spent],
          ]),
        ]};
      },
    },
    30: {
      fields: {
        monday:select("周一上午的主活动","北海",[["北海","北海（周二故宫）"],["故宫","故宫（周二北海，保留初稿）"]]),
        returnMinutes:number("样例日上午回到东四的分钟数",770,0,1439),
        queueMinutes:number("周二主活动预计排队（分钟）",15,0,90),
        useBackup:flag("周二拟采用的活动",false,"保留主活动","换东四附近备选，示例预计排队 5 分钟"),
        continuousWalk:number("两次坐休间最长连续步行（分钟）",20,0,180),
        onsiteWalk:number("周二所选活动中步行（分钟）",35,0,180),
        transferWalk:number("周二所选活动往返接驳步行（分钟）",20,0,180),
        evidence:select("可读的依据","ready",[["ready","三份原文齐备"],["noHours","缺故宫开放规则"],["noFamily","缺家人午休确认"],["restore","先缺开放规则，再补齐"]]),
        consent:select("看完行程后","view",[["view","只看"],["save","保存行程"]])
      },
      challenge: "恢复周一故宫试一次。再让预计排队达到 16 分钟、连续步行达到 21 分钟或含接驳总量达到 61 分钟，核对每项原因，逐项改回来后再保存。",
      calculate({monday="北海",returnMinutes=770,queueMinutes=15,useBackup=false,continuousWalk=20,onsiteWalk=35,transferWalk=20,evidence="ready",consent="view"}) {
        const sources=["#hours","#family","#plan"].filter(key=>
          !(key==="#hours" && evidence==="noHours") && !(key==="#family" && evidence==="noFamily"));
        const clock=String(Math.floor(returnMinutes/60)).padStart(2,"0")+":"+String(returnMinutes%60).padStart(2,"0");
        const original=["抵京","故宫","北海","天坛","休整／附近散步","颐和园","返程"];
        const activities=original.slice();
        if (monday==="北海") [activities[1],activities[2]]=[activities[2],activities[1]];
        if (useBackup) activities[2]="东四附近短走（周二备选）";
        const changed=activities.reduce((count,item,index)=>count+Number(item!==original[index]),0);
        const weekdays=["周日","周一","周二","周三","周四","周五","周六"];
        const walkTotals=[20,50,onsiteWalk+transferWalk,50,20,55,20];
        const days=activities.map((activity,index)=>["10/"+(17+index)+" "+weekdays[index],original[index],activity,"13:00–15:00 回住处",walkTotals[index]+" 分钟"]);
        const present=sources.length===3;
        const onTime=returnMinutes<=780;
        const actualQueue=useBackup?5:queueMinutes;
        const dayWalk=onsiteWalk+transferWalk;
        const issues=[];
        if (!present) issues.push(evidence==="noHours"?"缺故宫开放规则 #hours":"缺家人确认 #family");
        if (monday==="故宫") issues.push("10 月 18 日是普通周一，初稿与故宫开放规则冲突");
        if (!onTime) issues.push("回住处已过 13:00，无法完整保留午休");
        if (actualQueue>15) issues.push("预计排队 "+actualQueue+" 分钟，超过 15 分钟，应切换备选");
        if (continuousWalk>20) issues.push("连续步行 "+continuousWalk+" 分钟，请在满 20 分钟时安排坐休");
        if (dayWalk>60) issues.push("全日含接驳步行 "+dayWalk+" 分钟，超过 60 分钟目标，需缩短路线再确认");
        const issue=issues.join("；");
        const preview=issue?"无":activities.join(" → ")+"。每天上午一个主活动，13:00–15:00 回东四附近住处午休。周二采用的活动预计排队 "+actualQueue+" 分钟，最长连续步行 "+continuousWalk+" 分钟；每走 20 分钟坐一会，全日含往返步行 "+dayWalk+" 分钟。";
        const outcome=issue?"暂停："+issue:"七日行程已核对";
        const saved=[];
        if (!issue && consent==="save") saved.push(preview);
        return {result:["交付状态",outcome],steps:[
          step("先核对家人要求和开放规则", "2027 年 10 月 17 日到 23 日，两位家长、3 岁孩子和两位老人住东四附近。回到相同草稿比对三份来源。", [
            ["可读原文",sources.join("、")],["证据进度",sources.length+"/3"],["复核记录",evidence==="restore"?"先停在 2/3，复用 #family、#plan，只补 #hours 后重做核对":present?"三份原文齐备":"等待缺失原文"],
          ]),
          step("对照七天草稿和当前修订", "每日上午一项。只交换周一、周二，就能让其余五天照旧。返回东四住处的示例用时取 12:10 出发加 40 分钟，观察最迟到家边界。", [
            ["更改天数",changed],["原样保留",7-changed],["样例日到家",clock],["返程判定",onTime?"按时":"迟到"],
            ["采用的预计排队",actualQueue+" 分钟"],["排队验收",actualQueue<=15?"通过":"待切换"],
            ["连续步行",continuousWalk+" 分钟"],["坐休验收",continuousWalk<=20?"通过":"待分段"],
            ["全日步行计算",onsiteWalk+" + "+transferWalk+" = "+dayWalk+" 分钟"],["全日步行验收",dayWalk<=60?"通过":"待缩短"],
          ], table(["日期","初稿","当前主活动","家人约定","含往返步行"],days)),
          step("通过后交出行程，由家人选择保存", "这份七日安排只模拟预览和保存，未执行景点预约。每轮试验重新使用空的内存列表。", [
            ["超线原因",issue || "无"],["交付预览",preview],["引用",issue?"无":sources.join("、")],["内存保存次数",saved.length],["预约数",0],["实际付款","0 元"],
          ])
        ]};
      }
    },
  };
})();

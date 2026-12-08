window.AIEW_RETRIEVAL = {
  docs: [
    {
      id: "venv-create",
      title: "为项目创建虚拟环境",
      text: "进入项目目录。在 macOS 或 Linux 上执行 python3 -m venv .venv，在 Windows 上可以执行 py -m venv .venv。最后一个参数指定新环境的目录。使用这个环境的解释器安装包，默认会把它们放在项目自己的环境里。",
      terms: ["创建虚拟环境", "虚拟环境", "venv", "环境隔离"],
      url: "https://packaging.python.org/en/latest/guides/installing-using-pip-and-virtual-environments/#create-a-new-virtual-environment"
    },
    {
      id: "venv-activate",
      title: "在当前终端激活环境",
      text: "在 macOS 或 Linux 的 bash、zsh 里，进入项目目录并执行 source .venv/bin/activate。这个脚本把环境的命令目录放到当前会话的 PATH 前面。执行 deactivate 即可退出。其他 shell 和 Windows 有各自的激活命令。",
      terms: ["激活脚本", "激活环境", "activate", "deactivate", "bash", "zsh"],
      url: "https://docs.python.org/3/library/venv.html#how-venvs-work"
    },
    {
      id: "pip-interpreter",
      title: "让 pip 跟随指定解释器",
      text: "python -m pip 会让命令开头的那个 Python 运行 pip。安装了多个 Python 时，直接写出目标解释器的路径。例如在已有 .venv 的 macOS 或 Linux 项目中，.venv/bin/python -m pip --version 可查看这一环境所用的 pip。",
      terms: ["指定解释器", "多个 python", "python -m pip", "pip --version"],
      url: "https://pip.pypa.io/en/stable/user_guide/#running-pip"
    },
    {
      id: "pip-check",
      title: "检查已安装包的依赖冲突",
      text: "在目标环境执行 python -m pip check。它检查已安装包声明的依赖是否齐全、版本是否兼容。依赖满足时退出码为 0，发现缺包或版本不符时返回 1，并列出涉及的包。把这条命令放在安装步骤之后，就能让持续集成记录检查结果。",
      terms: ["依赖冲突", "依赖兼容", "缺包", "pip check"],
      url: "https://pip.pypa.io/en/stable/cli/pip_check/"
    },
    {
      id: "pip-outdated",
      title: "列出可更新的包",
      text: "执行 python -m pip list --outdated，可以比较本地安装版本和当前配置的软件包索引提供的较新版本。结果会列出过时包，供维护者决定升级哪些依赖。执行这次查询后，环境里仍然是原来安装的版本。",
      terms: ["过时包", "可更新的包", "pip list", "--outdated"],
      url: "https://pip.pypa.io/en/stable/cli/pip_list/"
    },
    {
      id: "pip-freeze",
      title: "导出当前环境的版本清单",
      text: "python -m pip freeze 会按 requirements 文件格式输出已安装的包。可将输出写入 installed.txt，留作这次实验的版本记录。默认会省略某些打包工具，需要完整快照时可加 --all。清单反映的是运行命令时的安装状态。",
      terms: ["版本清单", "导出版本", "环境快照", "pip freeze", "--all"],
      url: "https://pip.pypa.io/en/stable/cli/pip_freeze/"
    },
    {
      id: "pip-requirements",
      title: "从依赖文件批量安装",
      text: "把需要的包和版本约束逐行写入 requirements.txt，再执行 python -m pip install -r requirements.txt。-r 后面是要读取的文件路径。团队成员拿到同一份清单后，可以在自己的目标环境里安装其中列出的要求。",
      terms: ["批量安装", "依赖文件", "requirements.txt", "install -r"],
      url: "https://packaging.python.org/en/latest/guides/installing-using-pip-and-virtual-environments/#using-a-requirements-file"
    },
    {
      id: "pip-editable",
      title: "以可编辑模式安装本地项目",
      text: "在支持可编辑安装的项目根目录执行 python -m pip install -e .。开发时，修改普通 Python 源码后，新启动的解释器就能读到改动。如果改了项目版本或命令入口等元数据，需要重新安装。包含扩展模块的项目还可能需要重新编译。",
      terms: ["可编辑安装", "可编辑模式", "install -e", "editable"],
      url: "https://pip.pypa.io/en/stable/topics/local-project-installs/#editable-installs"
    },
    {
      id: "pip-show",
      title: "查看已安装包的位置",
      text: "执行 python -m pip show requests 可以查看当前环境中 requests 的信息。Version 显示安装版本，Location 给出安装目录。如果想进一步列出这个包安装的文件，可以给 show 加上 --files。",
      terms: ["安装目录", "安装位置", "包的位置", "pip show", "location", "--files"],
      url: "https://pip.pypa.io/en/stable/cli/pip_show/"
    }
  ],
  queries: [
    { id: "q-create", text: "怎样用 venv 为项目创建虚拟环境？", gold: ["venv-create"] },
    { id: "q-activate", text: "macOS 的 bash 应执行哪条激活脚本命令？", gold: ["venv-activate"] },
    { id: "q-interpreter", text: "装了多个 Python，如何让 pip 使用指定解释器？", gold: ["pip-interpreter"] },
    { id: "q-check", text: "pip check 遇到依赖冲突会返回什么退出码？", gold: ["pip-check"] },
    { id: "q-outdated", text: "想列出过时包，应给 pip list 加哪个选项？", gold: ["pip-outdated"] },
    { id: "q-freeze", text: "怎样用 pip freeze 导出环境的版本清单？", gold: ["pip-freeze"] },
    { id: "q-requirements", text: "如何从 requirements.txt 读取依赖并批量安装？", gold: ["pip-requirements"] },
    { id: "q-editable", text: "当前目录的可编辑安装命令怎么写？", gold: ["pip-editable"] },
    { id: "q-show", text: "怎样用 pip show 查看一个包的安装目录？", gold: ["pip-show"] },
    { id: "q-isolation-paraphrase", text: "我维护两个项目，怎样让它们各用各的包？", gold: ["venv-create"] },
    { id: "q-deps-paraphrase", text: "装好以后，怎么查库之间会不会打架？", gold: ["pip-check"] },
    { id: "q-edit-paraphrase", text: "本地开发时，我想边改边用，该怎么做？", gold: ["pip-editable"] },
    { id: "q-private", text: "我们单位内网镜像的网址是多少？", gold: [] },
    { id: "q-support", text: "客服承诺几小时内回复工单？", gold: [] }
  ],
  synonyms: [
    ["虚拟环境", "各用各的包", "独立的运行环境"],
    ["依赖冲突", "库之间会不会打架", "包版本互相打架"],
    ["可编辑安装", "边改边用", "开发模式安装"]
  ]
};

# 课程实验的 Python 运行时

`python-root.tar.gz` 装入 Unkernel 的 ARM64 Linux 根文件系统，提供原生 CPython 3.12.16 和 SQLite 3.53.4。课程脚本以普通 `.py` 文件运行。压缩包共 6,608,089 字节，解包后的普通文件共 23,033,051 字节。

## 验证下载

在两个下载文件所在目录运行以下命令。实测输出为 `python-root.tar.gz: OK`。[下载运行时](./python-root.tar.gz) · [下载 SHA-256 清单](./python-root.tar.gz.sha256)

```sh
shasum -a 256 -c python-root.tar.gz.sha256
```

## 在浏览器内核中运行

示例假定当前页面可通过 `./runtime/` 读取这些同源静态文件，浏览器已具备所用 Unkernel SDK 的运行条件。首次进入实验需要加载 SDK、内核和运行时文件。装入内核后，Python 导入模块、运行测试和写入 SQLite 均可离线进行。

```js
import { createKernel } from './runtime/sdk.mjs';

const vm = await createKernel({ cpus: 1, memoryMiB: 256 });
try {
  const response = await fetch('./runtime/python-root.tar.gz');
  if (!response.ok) throw new Error(`Python 运行时下载失败，HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  await vm.mount('/mnt/python-assets', { 'python-root.tar.gz': bytes }, { readOnly: true });

  const unpack = await vm.exec('tar', ['-xzf', '/mnt/python-assets/python-root.tar.gz', '-C', '/']);
  if (unpack.exitCode !== 0) throw new Error(unpack.stderr);

  const result = await vm.exec('/usr/bin/python3', [
    '-B', '-c',
    'import sqlite3; db = sqlite3.connect(":memory:"); print(db.execute("select sqlite_version()").fetchone()[0])'
  ]);
  if (result.exitCode !== 0) throw new Error(result.stderr);
  console.log(result.stdout.trim()); // 3.53.4
} finally {
  vm.stop();
}
```

一个内核只需解包一次。将课程目录挂到 `/mnt/workspace` 后，每次调用 `vm.exec` 都可以传入以下命令中的可执行文件及其参数。代码文件可从只读挂载点运行，SQLite 文件应写入可写的 `/tmp` 或课程提供的持久化目录。`-B` 会跳过写入 Python 字节码缓存。

```sh
/usr/bin/python3 -B /mnt/workspace/test_workbench.py --impl reference
/usr/bin/python3 -B /mnt/workspace/evaluate.py --impl reference --split holdout
/usr/bin/python3 -B /mnt/workspace/evaluate.py --impl baseline --split holdout
```

## 来源与许可

四个原生软件包均来自 Alpine Linux v3.23 的 `main/aarch64` 仓库。表中源码链接指向每个 APK 自身记录的 Alpine 打包提交。

| 组件与版本 | 来源 | 许可 |
| --- | --- | --- |
| CPython 3.12.16-r0 | [官方 APK](https://dl-cdn.alpinelinux.org/alpine/v3.23/main/aarch64/python3-3.12.16-r0.apk) · [Alpine 构建配方](https://gitlab.alpinelinux.org/alpine/aports/-/blob/2ed0b6528f61b45078aecaed0140299ec38c97ef/main/python3/APKBUILD) | [PSF 及内含第三方许可](https://docs.python.org/release/3.12.16/license.html) |
| musl 1.2.5-r24 | [官方 APK](https://dl-cdn.alpinelinux.org/alpine/v3.23/main/aarch64/musl-1.2.5-r24.apk) · [Alpine 构建配方](https://gitlab.alpinelinux.org/alpine/aports/-/blob/fd05fc094264bce4fb76efc6c7f61ba4abfcb609/main/musl/APKBUILD) | MIT 及上游保留声明，见 [原始发布包内的 COPYRIGHT](https://distfiles.alpinelinux.org/distfiles/v3.23/musl-1.2.5.tar.gz) |
| SQLite 3.53.4-r0 | [官方 APK](https://dl-cdn.alpinelinux.org/alpine/v3.23/main/aarch64/sqlite-libs-3.53.4-r0.apk) · [Alpine 构建配方](https://gitlab.alpinelinux.org/alpine/aports/-/blob/b45fc81206707171f23602615ce5619166014323/main/sqlite/APKBUILD) | [上游公有领域声明](https://github.com/sqlite/sqlite/blob/version-3.53.4/LICENSE.md) |
| zlib 1.4-r0 | [官方 APK](https://dl-cdn.alpinelinux.org/alpine/v3.23/main/aarch64/zlib-1.4-r0.apk) · [Alpine 构建配方](https://gitlab.alpinelinux.org/alpine/aports/-/blob/0436c6d655a04cbfd7987202a970f5aa7870a901/main/zlib/APKBUILD) | [zlib License](https://github.com/madler/zlib/blob/v1.4/LICENSE) |

运行时内的 `/usr/share/licenses/aiew-python/` 包含每个组件的许可原文、CPython 的第三方许可，以及列出所有固定输入 URL 和 SHA-256 的 `SOURCES.txt`。标准库精选了课程所用的模块，涵盖 JSON、SQLite、线程、哈希、临时文件、命令行解析和单元测试。开箱场景是运行纯标准库课程，精简包省去了 pip、TLS、Tk 和 Python 自身的测试套件。

## 从固定输入重建

从课程项目根目录运行。构建脚本使用 Python 3.9 或更高版本的标准库，可在非 ARM64 主机上打包。第一次将四个 APK 和四份上游许可输入下载到指定缓存，各文件都必须通过脚本中的 SHA-256 校验。保留该缓存后，复建不依赖镜像继续保留旧版本。

```sh
python3 scripts/build-python-runtime.py --cache .cache/python-runtime
python3 scripts/build-python-runtime.py --offline --cache .cache/python-runtime --output /tmp/aiew-python-root.tar.gz
shasum -a 256 /tmp/aiew-python-root.tar.gz
```

构建器固定目录顺序、权限、所有者、时间戳以及 ZIP 和 tar 元数据。发布包在 Python 3.9.6、zlib 1.2.12 上用相同缓存构建两次，SHA-256 均为 `73e8bf5b4385394932099dc8fd45e632487c34472b9fa2d2478f2c1eb7d75b43`。复核压缩流的字节一致性时可使用相同的 zlib 版本。

## 真实内核验收记录

用同版 Unkernel 0.3.0 的 Node 入口、1 个虚拟 CPU、256 MiB 内存启动 Linux。来宾 `uname -m` 返回 `aarch64`。在来宾中打开并重新连接同一份 SQLite 数据库，读到已提交的 42。线程池正确完成任务，标准库给出了 `abc` 的已知 SHA-256。

实际课程参考实现通过了全部 13 个测试，包括多线程同时重试后，SQLite 只保留一条工单的断言。在 10 道留出题中，参考实现的 Hit@3 为 6/6，有据答对为 6/6，正确拒答为 4/4。课程基线在相同输入下分别为 6/6、3/6、0/4。前两个指标使用 6 道可回答题作为分母，拒答指标使用另外 4 道题。

# 复测指南 / Reproduction

测试时只取本候选包。保留其相对目录结构，测试输出另置一个受控目录。日常运行无需下列开发环境。测试不访问外部服务，浏览器自动化的首次依赖安装可能联网。

## 不安装开发工具

双击 tests/index.html 验证 40 项核心断言，预期 40 / 40。再参照 start.html 验证示例。测试页和 Node 运行相同用例，不能重复加总。核对来源时应实际查看 demo.json，而非只信任界面。

## 可选自动测试

在解压根目录执行。Windows 可将 python3 替换为 py -3。在 Linux 验证使用 Node.js 24.24.0、Python 3.12.16、Playwright 1.62.0、Chromium 158.0.8127.0。其他系统请如实记录自身版本。

```bash
node tests/core.test.js
python3 -B tests/reference.py
python3 -m pip install -r tests/requirements.txt
python3 -m playwright install chromium
python3 -B tests/browser.py
```

安装了现成 Chromium 的测试者可将环境变量 MGW_CHROMIUM 设为可执行文件绝对路径，跳过浏览器下载步骤。PowerShell 示例为 `$env:MGW_CHROMIUM = "C:\path\chrome.exe"`。建议在独立虚拟环境安装测试依赖。浏览器测试用临时目录，自动删除其中的合成导出。没有人为独立测试的含义。

1. 核心测试应为 40 项，通过状态以命令实际输出为准。
2. Python 参考程序独立实现两步细化，枚举 65,536 个 4×4 二值掩膜，以 Node 生成的完整位图为对照。预期 disagreements 为 0，nonempty_reduced_to_empty 为 69。该有限域不覆盖全部尺寸或图像质量问题。
3. Playwright 离线测试 15 组交互。测试含无匹配、取样上限、图层、下载、错误文件、错误摘要、修改量测、意见回载、空关系、YOLO、合成存档差异和窄屏布局。
4. 将示例导出的 MGW-sources.json 放在工作目录以外，运行下式。校验器用 Python 标准库独立回查标注和所列显式边。可验证来源索引、选中来源、三阈值输出和意见文件。它不验证未声明的边、存档掩膜内容、量测算法正确性或授权。

```bash
python3 -B tools/verify_trace.py /path/to/MGW-sources.json examples
```

5. 如需重建合成数据，在副本中运行 `node tools/build_examples.cjs`。此命令覆盖 examples 的固定文件与 src/demo.js。PNG 压缩字节可能因 zlib 不同而改变。重建后重新建立对应的测试与意见记录。

## 非开发者独立测试

请由未参与实现的人在另一台电脑上从压缩包开始。记录系统、浏览器、版本、压缩包校验值、任务、是否需要协助、实际结果、失败步骤与日期。测试成功条件是启动、统一检索、比较、两档复算、定位、保存与复载均按示例完成。若软件需要开发者帮助或有偏差，也应保留原始记录。在实际填写并核实前，不能报告用户验证完成。

## English

Open tests/index.html or run the commands above. The browser tests use only synthetic inputs. The Python oracle exhaustively compares the 4 × 4 domain to the JavaScript implementation. A separate standard-library verifier resolves exported pointers, row labels, file digests and declared parent links. These checks do not establish historical authenticity, expert approval or independent human usability.

## 文件清单

运行 `python3 -B tools/check_package.py` 确认解压后的目录与 SHA256SUMS 一致。多出的报告、真实标注或图像也会触发提示。清单只检查一致性，不是签名或授权证明。建议把研究输入、导出以及虚拟环境放到软件目录之外。

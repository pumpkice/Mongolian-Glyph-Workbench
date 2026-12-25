# Mongolian Glyph Workbench

Offline inspection of linked Mongolian glyph annotations, ink masks, skeletons and archived bitmaps. Version 1.4.0-rc.1 is a standalone browser application with a Simplified Chinese interface. The application and generated test fixtures are available under the [MIT License](LICENSE.txt).

## Run locally

Extract the complete release or clone the repository. Open `index.html` in a Chromium browser. No compilation, account, database or package installation is needed for interactive use. If local file restrictions prevent loading, run `python3 -m http.server 8765 --bind 127.0.0.1` from the software directory only and open http://127.0.0.1:8765/. Keep your data outside that directory. The reference environment is Debian 13 with Chromium 158.

## Five-minute walkthrough

1. The startup data are **geometric tests only**. Their labels exercise the search function and have no linguistic meaning. Search for U+182A or b. Four test regions match. Use 按页取样 to select one per page.
2. Select A01 and choose 骨架 (skeleton). At threshold 140 expect 406 skeleton pixels. At 120 expect 357. Expand the source trace to find the original polygon and links.
3. To compare a saved bitmap, choose 导入本地标注与图像 and select demo.json, A.png, B.png, atlas.json and shape0.json together from examples. Select 骨架差异 at 140. A01 has two changed locations and an unchanged count. The example generator moves a single pixel deliberately.
4. For your own work, import a Label Studio JSON export with the image basenames referenced by data.image, or a YOLO segmentation text file, a matching image and classes.txt. Imports replace the current batch. Save reviews before switching. The archive files are optional and must refer to the same regions.
5. Inspect 原图 (crop), 轮廓 (outline), 墨迹 (ink), 负形 (inverse), 骨架 (skeleton) or 叠加 (overlay). A negative mask includes the exterior background. Only an explicit counter relation identifies a separately annotated counter.
6. Under 批量核对与导出 export the filtered index or select 三阈值复算 for thresholds 120, 140 and 160, up to 100 hits. Keep review JSON separate from annotations. The review loader checks source identity and measurements against the current input.

## Verification

Open `tests/index.html` for the 40 core checks. For the full optional test suite, use Node.js 24, Python 3.12 and Playwright with Chromium. From the root directory run

```sh
node tests/core.test.js
python3 -B tests/reference.py
python3 -m pip install -r tests/requirements.txt
python3 -m playwright install chromium
python3 -B tests/browser.py
python3 -B tools/check_package.py
```

To verify exported pointers run `python3 tools/verify_trace.py path/to/export.json path/to/inputs`. The input folder must contain the original basenames. The checks verify recorded links and labels, not the scholarly interpretation. The software does not infer missing words or transcribe a scan. See [formats](docs/FORMATS.md), [test notes](docs/TESTING.md) and [release scope](docs/RELEASE.md). Work on the code and tests used AI assistance.

## 中文说明

**蒙古文字形研究工作台 V1.4 独立复核版，MIT 许可**

完整解压到普通文件夹，双击根目录 `index.html`。浏览器会在本地打开两页合成几何示例，不需要账号、网络、Python、Node.js、数据库或字体文件。不要从压缩包预览窗口直接运行。首次使用可先打开 `docs/start.html`。

## 先做一次可核对的操作

1. 启动后显示 6 个部件。输入 `b`、`182A`、`U+182A` 或 `ᠪ`，均应找到 4 个。输入仅表示检索意图。合成形状与真实字母没有对应关系。
2. 点击“按页取样”，复核 A01 和 B01。切换“轮廓”“墨迹”“负形”“叠加”观察尺度。点击 A01 标题或比较栏下方的样本编号切换当前对象。
3. 选“骨架”，灰度阈值设为 140。A01 应为 10,338 个墨迹像素、406 个骨架像素和 3 个端点。把阈值改成 120，骨架应变成 357 个像素。阈值是复核参数。
4. 在“原始标注追溯”展开原始记录，核对 `demo.json` 的 `/0/annotations/0/result/5`。这个部件显式关联词框 A-W1、列框 A-C1 与字腔 A01-H。选 B02 时，上级应显示未关联。
5. 写入意见，点“记录本次复核”，再点“导出复核 JSON”。恢复相同输入后点“载入复核记录”，切回原部件和阈值查看意见。不要用“导入本地标注与图像”读取复核 JSON。
6. 测试存档差异时，同时选中 examples 下的 demo.json、A.png、B.png、atlas.json、shape0.json。保持阈值 140，点“骨架差异”。A01 的两份骨架各 406 个像素，差异为 2 个像素。示例故意移动一个前景点。

## 从你自己的数据开始

通过“导入本地标注与图像”一次选择同批所需文件，本批替换上一批。不同文件夹的原图和标签可先复制到同一个空文件夹。请勿向软件目录中加入研究数据。请保留每次导出的源文件和原始文件名。详见 [输入格式](docs/FORMATS.md)、[验证与第三方复测](docs/TESTING.md)、[发布前检查](docs/RELEASE.md)。

* Label Studio 采用 JSON 原始导出和 `data.image` 指向的同名图像，不会从地址下载。仅选择 JSON 仍可查来源。
* YOLO 采用多边形 TXT、classes.txt 和同名图像。每批只能有一套类别映射。examples 下的 C.txt、C.png、classes.txt 可单独测试。
* 检索后展开“批量核对与导出”。“导出筛选索引”写入每个部件的原始位置。“三阈值复算”对至多 100 个部件分别使用 120、140、160。没有数据的指标用 null 记录。
* 若本机策略阻止 file 模式，安装 Python 3 后，进入解压后的根目录运行下面的命令之一，再打开 http://127.0.0.1:8765/ 。只在软件目录启动，不要在含研究资料的目录启动。使用完按 Ctrl+C 关闭。

```powershell
py -3 -m http.server 8765 --bind 127.0.0.1
```

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

## 版本范围

根据原工作台 V1.4 的四个研究任务拆分重写，独立版可以复算骨架并核对预存图层。它不会读取云端数据库，也没有印刷候选排序、训练、自动识别或在线多人校核。软件不推断未标注的词位、缺少的上下级关系、刻写顺序或演化年代。以部件为计数单位，保留同一 grapheme_id 的多部件。程序没有修复自交轮廓的功能。研究判断需查看原图、标注依据及复核记录。


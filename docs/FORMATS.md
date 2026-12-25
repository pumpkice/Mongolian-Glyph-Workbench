# 输入约定、算法与导出

## 读取范围

- Label Studio 的原始 JSON 为任务数组或单一任务。图像字段为 data.image。只按剥离路径和查询参数后的 basename 在本次选中文件中查找。每个未取消的 annotations[i].result 分开处理。predictions 不入库，多个标注版本按各自实例保留。接口以 UTF-8 和无旋转图片为前提。图像支持 PNG、JPEG 和 WebP。保留原始方向，避免有 EXIF 旋转的图片。
- 字素部件采用 polygonlabels，标签为单一 1800–18AF 区段的 U+XXXX 编码。矩形或多边形的 Page、Column、Word 和 Counter 均可登记，兼容“整词-Word”等命名。坐标为百分数，显式旋转、点数小于 3 或大于 8192、越界及未闭合多边形会提示并排除。这里只做输入检查，不排除全部几何病态或自交。
- 同一标注内，若同一 ID 同时有唯一 Counter 和字素编码，则按字腔保留并报告冲突。其他多重几何 ID 隔离。textarea/grapheme_id 用作多部件组。仅接受从子级到父级的 relation，direction 为 right 或缺省，依次为 Counter→Grapheme→Word→Column→Page。多个不同上级时不选任何一个。缺少显式关系时不按距离补全。字腔只在轮廓图标记，不直接从墨迹图中扣除。
- YOLO 输入是一套 classes.txt，每行一个类别，序号从 0 开始。分割 TXT 每行先写类别序号，再写至少三对归一化 x y。词、列与页可用四参数中心框。兼容 U=1804 和 U=1805 的旧类别拼写。TXT 的定位行号从 1 开始并保留空行。YOLO-L0001 为本地生成的行定位标识，不能等同于原系统区域 ID。此格式没有显式词级关系。导出与图像通过同名主干匹配，图像实际尺寸由解码器提供。单批不允许重名文件与重复标注内容。
- 查询对 b 等项目约定别名、裸十六进制、U+ 形式或单个区段字符做精确编码匹配。其他文本按区域 ID、词 ID 或组号进行不区分大小写的子串查询。要把一个别名当成编号查询，使用 id:b。保留多码点原样，不支持变体选择符序列检索或自动判断词位。
- 可选存档由 atlas.json 与 shapeN.json 组成。索引 i 为图谱数组下标，分片 N 为 floor(i/100)。记录依次为宽、高、按行高位优先的 Base64 墨迹、骨架、未使用的距离层、局部原多边形、预存字腔。页、ID、编码必须唯一匹配，外框尺寸相同且同序顶点每轴偏差不超过 0.006 px，方可比较。容差用于兼容保留两位小数的顶点。匹配未验证存档原图来源。存档只读，不能用本次计算覆盖。

## 像素与骨架

原始比例坐标先还原至像素平面，以最小值向下取整、最大值向上取整截取半开外框。以像素中心、奇偶填充和左闭右开区间生成多边形掩膜。图像在白底上解码后，用 299R + 587G + 114B ≤ 1000T 选取前景，默认 T=140。细化采用 Zhang–Suen 双子迭代，同步删除每一小步的候选点，外侧补零，不做修枝或补洞。八邻域中恰有一个前景邻点为端点，至少三个为分叉像素，孤点不计为端点。等数量骨架仍可异位。XOR 是两张位图逐点不同的位置总数。算法见 https://doi.org/10.1145/357994.358023 。

外框居中，仅做等比缩放。默认每例独立适配，统一比例以同一显示倍率绘制。比例不表示印本实际尺寸。扫描灰度、JPEG 解码和边界规则会影响结果。全白、极小墨迹、拓扑异常、邻接笔画和自交轮廓应单独复核。2 × 2 实心块可细化为空。没有骨架的局部不能据此判定缺字。

单文件 80 MiB，单批解码总计不超过 1.1 亿像素。单区域若面积超过 100 万像素、长边超过 5000 px，或面积乘短边大于 1.3 亿，则暂停细化。建议按页分批处理。使用图像时先核对原图编号、尺寸与内容。对同名、同尺寸错图，首次导入不能自动判真。

## 追溯与记录

导出保留 SHA-256 校验值、文件名、页码、原始标注地址、标注与任务 ID、已登记关系及位置。JSON Pointer 按 RFC 6901 采用零基下标。索引文件使用 MGW-index-1。选中来源使用 MGW-evidence-1。MGW-sweep-1 按部件和 120/140/160 分别保存。MGW-review-1 另附状态与意见，按标注校验值、原始指针、图像校验值、类别表校验值和阈值区分。重载需使用相同文件名、内容、版本、可选存档和量测值。记录是会话快照，没有多用户签名或历史版本合并。请将每轮导出单独归档。校验值只能核对文件版本，不能证明来源许可或人工结论。

## English data contract

Supply original Label Studio tasks and same-basename scans together, or a YOLO segmentation TXT with its image and classes.txt. The import replaces the entire session. Word and column links must be explicit. The unit is an annotated component. An optional atlas.json and shapeN.json pair enables a read-only bitmap comparison. Exported pointers are zero-based for JSON and one-based for text. A digest binds a trace to the loaded bytes. Queries support single code points, selected project aliases and fragment IDs. This tool does not implement Mongolian shaping or OCR.

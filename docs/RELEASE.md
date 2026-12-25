# Release scope

Version 1.4.0-rc.1 contains the standalone client, documentation, inspection utilities, automated tests and generated geometric fixtures. The application uses local files. The distribution excludes site infrastructure, service credentials, databases and deployment history.

The MIT license applies to this software distribution. Scans, annotation exports, historical bitmaps, article plates and research records are outside the distribution. The test inputs are deliberately synthetic. They can demonstrate software behaviour but cannot reproduce measurements from historical documents.

The files in src implement the browser application. To regenerate test fixtures, run `node tools/build_examples.cjs` at the repository root in a clean working copy. This command rewrites example files. Keep downloaded verification outputs and research files outside the repository.

# 版本范围

独立版仅含客户端、文档、工具、测试和合成几何示例。原始扫描、真实标注、历史图层和论文图版不随软件发布。示例只验证程序行为。复算研究结果需要另行取得相符的研究输入。

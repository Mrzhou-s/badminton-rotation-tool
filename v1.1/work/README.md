# 羽毛球多人轮转助手 1.1 开发记录

本目录独立于 1.0。交付文件在 `../outputs`。不要运行旧工程的构建脚本来生成 1.1。`baseline.json` 记录升级开始时对原版 24 个文件的核对值。

## 入口和源文件

- `engine.js` 提供轮转、实际计时、关系矩阵、限制判断及预排。`ratings.js` 处理三种分级、报名接龙、CSV 及个人编辑。
- `shell.html`、`compat.js`、`offline-forms.cjs` 负责静态外壳、早期启动诊断和无需脚本的备用表单。表单中的轮次由引擎在构建时算出，编号表与 CSS 位置使用同一份数据。
- `home.js`、`setup.js` 负责首页、活动创建和模板。`view.js`、`pages.js`、`dialogs.js`、`actions.js`、`exports.js`、`app.js` 负责完整界面和操作。样式分为基础、简化、兼容三份。
- `lan/Panel.cs`、`lan/Serve.cs` 为可选 Windows 同网工具，`lan/Verify.cs` 仅供回环验证。主程序使用当前 HTML 作为嵌入式资源，HTML 改动后必须重建程序。

## 生成和检查

1. 在本目录用 Node.js 运行 `node build.js`。构建依赖固定在 `tools/pack`，可按其锁文件恢复。构建生成完整 HTML，并检查语法和离线资源。
2. `node simulate.cjs`、`node stress.cjs`、`node extended.cjs` 为规则、压力和评级用例。测试结果输出到对应 JSON。
3. 浏览器脚本依赖 `playwright-core` 及本机 Edge。`node verify.cjs`、`node features.cjs edge`、`node layout.cjs`、`node lite-test.cjs edge`、`node recovery.cjs` 检查主流程、兼容表单与异常启动。预览图按 `node screen.cjs` 再 `node guide.cjs` 的顺序生成。
4. WebKit 用 Playwright 1.64.0 对应的 WebKit 2370。测试可用 `node features.cjs webkit` 和 `node lite-test.cjs webkit`。重测前将 Playwright 的浏览器目录指向已安装该引擎的缓存。本次临时测试引擎已清理。测试 WebKit 不代表使用过真实 iPhone。
5. `legacy.cjs` 是补充对照测试，实际用过隔离的 Chromium 69.0.3494.0 与 `tools/legacy` 中固定的 puppeteer-core。该旧内核只用于本机回环页面。若需复测，将匹配的旧测试引擎放在 `tools/legacy/ct/chrome-win32/chrome.exe`，本次另存的旧浏览器及压缩包已清理。原压缩包 SHA-256 为 `CFBF2EA4C9978BA89D35A051388B527B0A655640BAE59531F29A80CD30B5A626`。结果见 `legacy.json`。
6. Windows 下运行 `& ./lan/build.ps1`，依赖 .NET Framework 编译器和 `tools/qr` 的 QRCoder 1.6.0。随后 `node lan-test.cjs edge` 只绑定本机回环地址，解码窗口二维码，检查响应内容、停止行为、下载和实际浏览器操作。二维码校验依赖 Python、Pillow 和 `tools/decoder` 中的 zxingcpp。
7. `python -X utf8 package.py` 打包两个独立 ZIP，核对旧版文件、各份 HTML、测试结果和图片。`node package-test.cjs` 用实际解压的手机包逐一启动内置模板。`release-results.json` 只存输出文件清单和散列。开发工具、浏览器、测试用例和用户提供的图片都不进入手机包。

# 羽毛球多人转排场工具 · BRT

在手机上粘贴报名接龙，给 4～20 人安排 1～6 片场地。支持双打、单打和单双同时开场。房主负责排场，球友打开观赛链接就能看到轮到谁、在哪片场打。

**[打开 1.2 在线版](https://mrzhou-s.github.io/badminton-rotation-tool/BRT-v1.2.html)**　·　[下载离线 HTML](https://github.com/Mrzhou-s/badminton-rotation-tool/releases/download/v1.2/BRT-v1.2.html)　·　[微信入口二维码](v1.2/outputs/BRT-v1.2-微信入口.png)　·　[使用说明](v1.2/outputs/使用说明.md)

<table>
<tr><td><img src="v1.2/outputs/首页.png" alt="粘贴名单和选择玩法"></td><td><img src="v1.2/outputs/现场.png" alt="房主控制比赛"></td><td><img src="v1.2/outputs/观赛.png" alt="球友查看实时对阵"></td></tr>
</table>

## 球馆里怎么用

1. 选择「6 人转 · 混双＋男双」「4 人转 · 单打」等模板，贴上名单，点「生成对阵」。想先试用可以选「用编号」。
2. 想让大家同步看比赛，在现场点「开房观赛 → 创建房间」，把邀请链接发到群里。球友可用手机流量直接打开链接，也可以在首页点「加入房间」粘贴房间码。
3. 房主点「开始比赛」，通过「记比分」保存比分或结束本场。球友的页面会随之更新，显示对阵、计时、最近完赛、轮休和下场建议。
4. 结束活动时，在「邀请球友」里结束共享。换手机、换浏览器或切换版本前，在「我的活动」里备份全部资料。

排场、模板和统计可离线使用。房间依赖互联网、浏览器加密能力及公共消息中继。开房时请让房主页面保持前台。锁屏、微信切后台或网络限制可能暂停同步。房间码相当于观赛邀请，请只发给参加活动的球友。

## 版本

| 目录 | 主要内容 |
| --- | --- |
| [v1.2](v1.2/) | 跨网观赛、房间邀请、只读实时看板，沿用 1.1 备份格式 |
| [v1.1](v1.1/) | 空白名单首页、常用和自存模板、中羽小数等级、闪动与运动员评级、简易版 |
| [v1.0](v1.0/) | 原始离线版，多场轮转、休息、预排和统计 |

每个版本目录里的 `BRT-v版本号.html` 可直接打开。`work/` 包含开发源码，`outputs/` 收录该版资料。历史版保留原始生成文件用于校验。

## 本地构建

使用 Node.js 运行以下命令。所有运行资源都会内嵌在一个 HTML 中。

```sh
cd v1.2/work
npm ci --prefix tools/pack --ignore-scripts
node build.js
node simulate.cjs
node extended.cjs
node stress.cjs
```

浏览器测试需要可被 Node 解析的 `playwright-core` 和 Microsoft Edge。`node rooms-test.cjs` 使用虚拟球员和两个外部中继做真实收发。可传入已部署的 HTTPS 页面网址进行复测。自建站点时，在 `build.js` 修改 `site` 为自己的 HTTPS 文件地址后再构建。

## 许可与参与

本项目公开源码，欢迎提交改进。按 [PolyForm Noncommercial 1.0.0](LICENSE) 许可，可为非商业目的使用、修改、分发。商业使用需另行取得授权。分发时请附带许可文本或其网址，第三方组件遵循各自的许可。

二维码由 qrcode-generator 生成，构建使用 Babel，相关 MIT 许可见 [组件声明](v1.2/work/notices.txt)。1.1 可选的 Windows 同网工具使用 QRCoder 1.6.0，详见 [组件许可](v1.1/work/lan/QRCoder-LICENSE.txt)。

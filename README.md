# 羽毛球多人转排场工具 · BRT

4～20 人、1～6 片场地，单打、双打可以同时开。手机或电脑打开即可排场。现场可离线使用，联网开房后球友能一起看赛程、帮忙记分和调整规则。

**[打开 1.3 在线版](https://mrzhou-s.github.io/badminton-rotation-tool/BRT-v1.3.html)**　·　[下载离线 HTML](https://github.com/Mrzhou-s/badminton-rotation-tool/releases/download/v1.3/BRT-v1.3.html)　·　[微信入口二维码](v1.3/outputs/BRT-v1.3-微信入口.png)　·　[使用说明](v1.3/outputs/使用说明.md)　·　[测试与限制](v1.3/outputs/测试与限制.md)

<table>
<tr><td><img src="v1.3/outputs/当前对阵.png" alt="只看当前一轮"></td><td><img src="v1.3/outputs/全部对阵.png" alt="全部赛程和下一场"></td><td><img src="v1.3/outputs/球友房间.png" alt="球友一起操作"></td></tr>
</table>

## 球馆里怎么用

1. 选「6 人转 · 混双＋男双」「4 人转 · 单打」等模板，粘贴接龙名单，点「生成对阵」。也可以先用编号试排。
2. 在「赛程」看当前对阵。想提前规划可一次生成 1～30 轮，切换到「全部对阵」查看预排、完赛和下一场。
3. 在「现场 → 共享房间 → 创建房间」生成邀请。大家各自用手机流量打开邀请链接，或在首页选择「加入房间」粘贴房间码。
4. 开场后可随时记比分。打完点「标记完赛」，自动结算场次、时长和轮休。忘记开计时也可由房主补记完赛。

## 谁来记分

<img src="v1.3/outputs/开放协作.png" width="355" alt="默认只读，房主一键授权">

房主可以随时收回权限。只想让场边的朋友录分，点「仅记比分」。想让大家开场、调整待上场球员或标记完赛，选「比赛管理」。点「一键开放协作」即可共同管理，球友还能直接调整活动设置和预排赛程。多人同时修改同一比分或同一份设置时，旧表单会提示重新核对。

**请只邀请信任的球友。** 权限面向持有邀请的所有人。房主刷新后恢复只读。开房依赖互联网、浏览器加密能力及公共消息中继，房主页面需要保持在线。锁屏、微信切后台或网络限制可能暂停同步。活动保存在房主浏览器，换设备或清理记录前请先备份。

## 版本

**1.2.1 更新**　点「球员」里的名字或铅笔可以移除一人，页底可清空名单。名单允许暂时为空，补齐 4 人后再排场。右上角「我的活动」支持删除单条历史、清空历史或单独删除当前活动。删除前请先备份。原 1.2 在线二维码和邀请仍可使用。[升级与备份说明](v1.2.1/outputs/使用说明.md) · [测试结果](v1.2.1/outputs/测试与限制.md)

| 目录 | 主要内容 |
| --- | --- |
| [v1.3](v1.3/) | 当前与全部对阵、完赛标记、授权协作、多人记分和设置冲突提示 |
| [v1.2.1](v1.2.1/) | 整理名单时可移除到零人，清理历史和当前活动，支持空名单备份与恢复 |
| [v1.2](v1.2/) | 跨网观赛、房间邀请、只读实时看板，沿用 1.1 备份格式 |
| [v1.1](v1.1/) | 空白名单首页、常用和自存模板、中羽小数等级、闪动与运动员评级、简易版 |
| [v1.0](v1.0/) | 原始离线版，多场轮转、休息、预排和统计 |

每个版本目录里的 `BRT-v版本号.html` 可直接打开。`work/` 包含开发源码，`outputs/` 收录该版资料。历史版保留原始生成文件用于校验。

## 本地构建

使用 Node.js 运行以下命令。所有运行资源都会内嵌在一个 HTML 中。

```sh
cd v1.3/work
npm ci --prefix tools/pack --ignore-scripts
node build.js
node simulate.cjs
node extended.cjs
node stress.cjs
node permissions-test.cjs
```

浏览器测试使用 Microsoft Edge 和 `playwright-core`（本次使用 1.56.1）。可在 `work/` 执行 `npm install --no-save --no-package-lock playwright-core@1.56.1`。

`node collaboration-test.cjs` 与 `node agenda-test.cjs` 默认在独立浏览器环境中模拟消息转发。加上 `--public` 通过公网中继测试，还可传入正式页面的 HTTPS 地址。`node rooms-test.cjs` 使用虚拟球员和两个外部中继做真实收发。可传入已部署的 HTTPS 页面网址进行复测。自建站点时，在 `build.js` 修改 `site` 为自己的 HTTPS 文件地址后再构建。

## 许可与参与

本项目公开源码，欢迎提交改进。按 [PolyForm Noncommercial 1.0.0](LICENSE) 许可，可为非商业目的使用、修改、分发。商业使用需另行取得授权。分发时请附带许可文本或其网址，第三方组件遵循各自的许可。

二维码由 qrcode-generator 生成，构建使用 Babel，相关 MIT 许可见 [组件声明](v1.3/work/notices.txt)。1.1 可选的 Windows 同网工具使用 QRCoder 1.6.0，详见 [组件许可](v1.1/work/lan/QRCoder-LICENSE.txt)。

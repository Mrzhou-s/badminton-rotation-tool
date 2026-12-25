# 羽毛球多人转排场工具 · BRT

4～20 人，1～6 片场地。单打、双打可以同时开。独自排场可离线使用，和球友一起操作时可以各用各的移动网络。

**[打开 1.4 在线版](https://mrzhou-s.github.io/badminton-rotation-tool/BRT-v1.4.html)**　·　[下载单文件 HTML](https://github.com/Mrzhou-s/badminton-rotation-tool/releases/download/v1.4/BRT-v1.4.html)　·　[微信入口二维码](v1.4/outputs/BRT-v1.4-微信入口.png)　·　[图文使用说明](v1.4/outputs/使用说明.md)　·　[测试与限制](v1.4/outputs/测试与限制.md)

<table>
<tr><td><img src="v1.4/outputs/房间模式.png" alt="建房时选择管理方式"></td><td><img src="v1.4/outputs/自主报名.png" alt="球友自主报名"></td><td><img src="v1.4/outputs/球友共管.png" alt="进房后直接管理球局"></td></tr>
</table>

## 这场球谁来管

| 用法 | 谁来报名 | 谁能排场和记分 |
| --- | --- | --- |
| **球友共管** | 每个人打开邀请就能报名，也能帮朋友补录 | 所有进房的人都有本场管理权限，可改设置、换人、开赛、轮休、记分和完赛 |
| **主办方管理** | 房主统一导入或添加名单 | 大家默认只读。仅房主可以授予或收回记分、比赛管理、共同管理权限 |

**朋友约球**　首页选好玩法，名单可以留空。点「创建房间 → 球友共管 → 创建房间」，把邀请链接发到群里。进房点「我要报名」，如果已经有人替你填了，点「球员 → 自己的昵称 → 这是我」。之后用「我的状态」选择候场、休息或暂离，正在打时也可以选「打完休息一局」。

**组织活动**　先粘贴接龙名单，选「6 人转 · 混双＋男双」「4 人转 · 单打」等模板，点「生成对阵」。在「现场 → 共享房间」选「主办方管理」。想让场边的球友录分，选「仅记比分」。需要帮忙调规则就点「一键开放协作」。

**找下一场**　打开「赛程」，切换「当前对阵」和「全部对阵」。统一轮次可以一次预排 1～30 轮。打完点「标记完赛」，比分可选。忘了计时可在当前轮补记完赛。

<img src="v1.4/outputs/当前对阵.png" width="270" alt="当前对阵"> <img src="v1.4/outputs/全部对阵.png" width="270" alt="全部对阵与下一场">

**请只邀请信任的人。** 共管房的链接持有人可以查看本场评级、编辑所有人的资料及比赛数据。标记本人只方便操作，不校验身份。主办方模式下，房主刷新后权限恢复只读，球友共管则保留共管。房间最长 12 小时，依赖互联网、浏览器加密能力和第三方消息中继。房主的浏览器负责保存比赛和同步变更，请尽量保持在前台。无需在个人电脑上运行服务器。

## 版本

1.2、1.2.1、1.3 的在线二维码会转入 1.4，并保留邀请信息。旧版单文件仍可从对应目录下载。换浏览器或设备前请先备份。

| 目录 | 主要内容 |
| --- | --- |
| [v1.4](v1.4/) | 主办方管理与球友共管、空房报名、本人状态、预约轮休、多人同步 |
| [v1.3](v1.3/) | 当前与全部对阵、完赛标记、授权协作、多人记分和设置冲突提示 |
| [v1.2.1](v1.2.1/) | 整理名单时可移除到零人，清理历史和当前活动，支持空名单备份与恢复 |
| [v1.2](v1.2/) | 跨网观赛、房间邀请、只读实时看板，沿用 1.1 备份格式 |
| [v1.1](v1.1/) | 空白名单首页、常用和自存模板、中羽小数等级、闪动与运动员评级、简易版 |
| [v1.0](v1.0/) | 原始离线版，多场轮转、休息、预排和统计 |

每个版本目录里的 `BRT-v版本号.html` 可直接打开。`work/` 包含开发源码，`outputs/` 收录该版资料。历史版保留原始生成文件用于校验。

## 本地构建

使用 Node.js 运行以下命令。所有运行资源都会内嵌在一个 HTML 中。

```sh
cd v1.4/work
npm ci --prefix tools/pack --ignore-scripts
node build.js
node simulate.cjs
node extended.cjs
node stress.cjs
node permissions-test.cjs
```

浏览器测试使用 Microsoft Edge 和 `playwright-core`（本次使用 1.56.1）。可在 `work/` 执行 `npm install --no-save --no-package-lock playwright-core@1.56.1`。

下面的测试默认在本机用独立浏览器模拟房主和球友，最后一项只允许在本地模拟 20 人同时报名。

```sh
node friends-test.cjs
node roster-room-test.cjs
node collaboration-test.cjs
node agenda-test.cjs
node roster-room-test.cjs --crowd
```

前四项可追加 `--public` 及部署后的 HTTPS 地址，使用真实中继复测。`node rooms-test.cjs` 和 `node wire-test.cjs` 会联网。`node upgrade-test.cjs` 验证旧入口升级。如要自建站点，在 `build.js` 将 `site` 改成自己的 HTTPS 文件地址并重新构建，确保邀请指向自己的站点。

## 开发结构

- `engine.js` 负责排场、计时、休息和预排。`operations.js` 统一处理名单、出勤、规则、开赛、比分、完赛和撤销。
- `rooms.js` 负责建房、进房和模式选择。`collaboration.js` 处理主办方授权，`friends.js` 让共管端复用现场、球员、赛程、统计和设置五个页面。
- `room-wire.js` 传送加密消息。由房主页面校验和执行操作，球友端接收结果。仓库和静态站点不保存活动资料或房主凭据。

## 许可与参与

本项目公开源码，欢迎提交改进。按 [PolyForm Noncommercial 1.0.0](LICENSE) 许可，可为非商业目的使用、修改、分发。商业使用需另行取得授权。分发时请附带许可文本或其网址，第三方组件遵循各自的许可。

二维码由 qrcode-generator 生成，构建使用 Babel，相关 MIT 许可见 [组件声明](v1.4/work/notices.txt)。1.1 可选的 Windows 同网工具使用 QRCoder 1.6.0，详见 [组件许可](v1.1/work/lan/QRCoder-LICENSE.txt)。

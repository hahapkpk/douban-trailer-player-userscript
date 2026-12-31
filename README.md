# 豆瓣电影预告片播放器优化（Tampermonkey 用户脚本）

针对豆瓣电影预告片播放页 `https://movie.douban.com/trailer/*` 的播放器与预告片列表增强。

## 安装 / 更新

- 安装地址：https://raw.githubusercontent.com/hahapkpk/douban-trailer-player-userscript/main/douban-trailer-player.user.js
- 脚本头部里的 `@downloadURL` / `@updateURL` 指向同一地址，装一次后 Tampermonkey 会自动检查更新。
- 依赖：Tampermonkey（或兼容的用户脚本管理器）；`@grant GM_addStyle`、`GM_setClipboard`。

## 功能（v7.3）

**广告屏蔽**
- 屏蔽豆瓣预告片页的广告位（`dale_movie_*` 槽位）：清空并锁死 `window.DoubanAdSlots` / `DoubanAdRequest`，删除已插入的广告节点并持续观察新增；CSS 兜底隐藏
- 媒体兜底：任何非主播放器的 `<video>/<audio>` 一旦开播立即静音 + 暂停（防止广告等其它声音混进来）

**常驻控制条（播放器下方，不遮挡画面，非全屏时取代 video.js 自带控制条）**
- 播放 / 暂停按钮（▶ / ⏸，`ended` 后点它从头重播）
- 时间显示 `当前 / 总时长`（mm:ss，未就绪显示 `--:--`）
- 可拖动进度条（拖动中显示预览时间、不被 `timeupdate` 拉回）
- 静音按钮 + 音量滑块（与 `M` / `+` / `-` 及音量记忆联动；静音时拖滑块自动解除静音）
- 全屏按钮（进 / 出）
- 上述之外：倍速按钮、画中画、复制直链、`?` 帮助、连续播放开关、⌨️ 快捷键提示都在同一条控制条里

**播放器**
- 布局优化：16:9 播放器、列表横向滚动、标题可见、当前项 `sellect` 高亮
- 双击画面 / `F` 全屏（只切一次）
- 控制栏自动隐藏（video.js 的 user-active/inactive）
- **长按 2x 加速**：按住 `Shift` 或按住画面 ≥350ms → 2x，松开还原用户倍速
- **倍速控制 + 记忆**：`[` / `]` 调档（0.5x–3x），`0` 重置 1.0x；`#db-rate-btn` 按钮显示当前倍速并点击循环
- **音量 / 静音记忆**：`+` / `-` 调音量（静音时自动解除静音）；音量与静音状态跨页面记住
- 自动播放策略回退：有声自动播放被浏览器拦截时自动静音播放并提示，首次交互后恢复有声
- **画中画**：`I` 或「画中画」按钮（浏览器不支持时不显示按钮）
- **复制直链**：`C` 或「复制直链」按钮，复制当前预告片 mp4 直链
- 顶部居中 HUD 提示（倍速 / 音量 / 到头提示等）

**列表 / 连播**
- 连续播放开关（首次默认关），状态会被记住
- 播完且连播开 → 屏幕中央「连续播放 · N 秒后播放：{下一个标题}」浮层，3 秒倒计时，可 `Esc` / 点取消；切后台计时暂停
- 已经是第一个 / 最后一个预告片时用居中 HUD 提示
- 页面加载后自动把当前播放项水平居中到列表视口

**帮助**
- `?`（Shift + /）或「? 帮助」按钮 / ⌨️ 图标 → 快捷键帮助面板（× / `Esc` / 点遮罩关闭）
- ⌨️ hover 提示与帮助面板共用同一份快捷键数据

## 快捷键

| 键 | 功能 |
|---|---|
| 空格 / K | 播放 / 暂停 |
| F / 双击画面 | 全屏 |
| 按住 Shift / 长按画面 | 2x 加速（松开还原） |
| M | 静音 / 取消静音 |
| ← / → | 快退 / 快进 5 秒 |
| J / L | 快退 / 快进 10 秒 |
| + / - | 音量 + / - 10% |
| [ / ] | 倍速 - / + 一档 |
| 0 | 倍速重置 1.0x |
| N / P | 下一个 / 上一个预告片 |
| I | 画中画 |
| C | 复制视频直链 |
| ? | 打开 / 关闭帮助面板 |
| Esc | 关闭浮层 / 取消连播倒计时 |

## 本地记忆（localStorage，键前缀 `dbtrailer.`）

| key | 说明 |
|---|---|
| `dbtrailer.rate` | 倍速（全局） |
| `dbtrailer.volume` | 音量 0–1（全局） |
| `dbtrailer.muted` | 静音 `'0'` / `'1'`（全局） |
| `dbtrailer.autonext` | 连续播放开关 `'0'` / `'1'`（全局） |

## 选装说明

- 只匹配 `https://movie.douban.com/trailer/*`（预告片页）。
- 单文件、无构建、无外部依赖，直接由 Tampermonkey 加载。

## Changelog

### 7.3

- 新增豆瓣播放页广告位屏蔽：锁空 `DoubanAdSlots` / `DoubanAdRequest`（`@grant unsafeWindow`）、清理 `dale_movie_*` 广告节点 + MutationObserver、CSS 隐藏、捕获阶段 `play` 监听把非主播放器媒体静音 + 暂停
- 界面统一：非全屏隐藏 video.js 自带控制条（只留 `#db-control-bar`），全屏时恢复 video.js 自带条；去掉 ⌨️ 图标/悬浮提示，`? 帮助` 按钮与 `?` 键打开完整快捷键面板
- 第二行整理成「左：连续播放 / 右：倍速、画中画、复制直链、? 帮助」单行右对齐；深色控制条重绘（圆角、hover/active 过渡、主色播放键、分隔线、等宽数字时间）
- 窄屏 ≤768px 适配（进度条独占一行、按钮 40px、音量 84px）

### 7.2

- 新增播放器下方常驻控制条 `#db-control-bar`：播放/暂停按钮、时间显示、可拖动进度条、静音按钮 + 音量滑块、全屏按钮
- 原有按钮（倍速、画中画、复制直链、`? 帮助`）与连续播放开关、⌨️ 提示合并进同一条控制条；深色样式与播放器协调，窄屏自动换行、触控目标放大
- 控制条与键盘快捷键 / localStorage 记忆（`dbtrailer.volume` / `dbtrailer.muted`）双向同步
- 连播倒计时浮层改为点透，不再遮挡控制条；倒计时中点击播放/按空格重播会取消倒计时
- 修复：进度条拖动时时间文本被 `timeupdate` 覆盖（拖动中显示预览时间）

### 7.1

- 新增：长按 2x 加速（Shift / 画面长按）、倍速控制+记忆、音量/静音记忆、连续播放记忆+3 秒倒计时浮层、自动滚动到当前项、画中画、`?` 帮助面板、`C` 复制直链
- 修正：静音状态下按 `+` / `-` 先解除静音；`N`/`P` 到头改用居中 HUD 提示
- 头部：新增 `@homepageURL` / `@supportURL` / `@downloadURL` / `@updateURL` / `@license MIT`；新增 `@grant GM_setClipboard`

### 7.0

- 修复：暂停后 100ms 被自动 `play()` 顶回；播完/连播时新旧两路声音叠加
- 修复：双击全屏两次 toggle；`fixVideoTitles` 自激循环 + DOM/console 刷屏；`window.onerror` 覆盖页面处理器
- 修复：`duration` NaN 导致 seek 变成 NaN；`showScriptStatus` 计时器互踩；全屏 `:fullscreen` 兜底样式
- 清理：死代码（`getVideoUrl` / `createCustomControlBar` 等）与未用 grant

## License

MIT

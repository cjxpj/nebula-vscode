# VSCode插件

检测本机 VS Code / Insiders / Cursor / Windsurf / VSCodium / Trae / Trae CN 的扩展目录与已装版本，并在管理面板「设置 → VSCode插件」页下载本库 `vscode/*.vsix` 安装包。

- 版本：1.0.24
- 地址：`github.com/cjxpj/nebula-vscode`

## 引入

```n
$引入 VSCode插件$
```

带 `管理面板/页面/` 目录，`nebula.ini` 声明 `自启动 = true`，新库首次进入库管理列表时默认开启自启动，由库管理后台引入后 `[广播函数]服务器启动` 把 `vscode_plugin_info` / `vscode_plugin_download` 登记到面板事件总线；面板 WS 对未知接口类型统一转发事件总线。

## 面板页面

页面写在 `管理面板/页面/index.html`，由管理面板扫描 `管理面板/页面/` 自动加入左侧「设置 → VSCode插件」。页面只做检测与下载：读取各编辑器的用户扩展目录（`~/.vscode/extensions`、`~/.trae-cn/extensions` 等）里是否已有 `n-language-*`，点「下载插件」保存 `.vsix` 后在编辑器里「从 VSIX 安装」，不直接写扩展目录。

## 安装包

扩展源码放在本库 `vscode-nebula/` 目录，安装包放在本库 `vscode/` 目录，有多个时取修改时间最新的一个。打包在本库仓库根执行 `node vscode-nebula/tools/package.js`（主仓的 `build/vscode.ps1` 也会调用它），会自动替换该目录里的 vsix、清理旧版本并提升本库版本（同时更新本文件的版本行）。

扩展启动与手动执行「Nebula: 检查插件更新」时会读取 `github.com/cjxpj/nebula-vscode` 仓库 `vscode/` 目录下的最新 vsix，发现新版本时提示下载并安装。

## 目录

| 路径 | 说明 |
| --- | --- |
| `入口.n` | 面板事件登记与扩展目录 / 安装包扫描辅助函数 |
| `注册管理面板.n` | 面板事件处理函数（`信息` / `下载`） |
| `管理面板/页面/` | 面板「VSCode插件」页与菜单配置 |
| `管理面板/文档/` | 库说明文档（面板库管理「查看文档」按库现读） |
| `vscode/*.vsix` | VS Code 扩展安装包 |
| `vscode-nebula/` | VS Code 扩展源码（扩展清单、语法、测试与打包脚本） |
| `vscode-nebula/tools/package.js` | 扩展打包脚本：生成 `vscode/*.vsix` 并提升本库版本 |

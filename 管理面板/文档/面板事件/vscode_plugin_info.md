# vscode_plugin_info

面板事件：检测各编辑器的扩展目录与已装版本，读取库内最新安装包信息，返回 `插件信息`。

- 检测本机 VS Code / Insiders / Cursor / Windsurf / VSCodium / Trae / Trae CN 七个目标的扩展目录、`exists`（扩展目录是否已存在）、`installed` / `version`（扩展目录里 `n-language-*` 的版本）。
- 返回安装包 `version` / `file` / `size`。

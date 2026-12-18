# vscode_plugin_download

面板事件：读取库内最新 vsix 并以 base64 返回 `插件下载`，缺包时返回 `错误`。

- 返回最新 vsix 的文件名与 base64 正文，前端转成 Blob 下载。
- 由用户在编辑器里用「从 VSIX 安装」导入，面板不直接写扩展目录。

# 参与开发 / Contributing

先 [Fork](https://github.com/vincentcrc/cata-create-web/fork)，在自己的分支上改动。一次提交聚焦一个可验证的行为。界面改动请同步中英文，并检查手机和桌面布局。

Fork the project and work on a branch in your copy. Keep each change focused. Update both languages for UI changes and check mobile and desktop layouts.

## 本地检查 / Local checks

使用 Node.js 24、npm、Python 3.9+、Chrome 和 FFprobe。先停止本机 4640 端口上的预览。测试使用模拟提供方和本机样片，无需真实账号或密钥。

Use Node.js 24, npm, Python 3.9+, Chrome and FFprobe. Stop any preview on port 4640 before browser tests. Provider tests use fixtures and require no real keys.

```sh
npm run setup
npm run build
npm test
python3 -B -m unittest discover -s connect
python3 -B -m unittest discover -s mcp
```

- [画布与流程](web/tests/workflow.spec.ts)包含拖放、连线和撤销测试。修改项目结构时，请保留旧版备份的导入能力。
- [模型接入](docs/PROVIDERS.md)需在明确确认后才提交付费请求。使用模拟响应覆盖拒绝、取消和错误处理。
- [社区版测试](web/tests/community.spec.ts)覆盖免登录创作、刷新后的保存状态和本机下载包。请保留独立运行的能力。
- 提交问题时用虚构素材复现，说明浏览器、操作步骤、预期和实际结果。不要上传真实项目、凭证或包含私人信息的截图。

Use synthetic assets in reports. Include your browser, reproduction steps, expected behavior and actual result. Preserve backup compatibility, explicit approval for paid calls and the ability to create without an account. Never upload personal projects or keys.

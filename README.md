# RimAiVinci Portraits

RimAiVinci（边缘智绘）云端立绘库的静态文件仓库。

这个仓库只存放**公开可读的静态内容**，不存放任何密钥：

```
index.json              列表索引，客户端优先读取
index/part-000.json     超过 2000 条后自动分片
entries/<id>.json       单条详情（提示词与生成参数）
thumbs/<id>.jpg         256x256 缩略图
previews/<id>.jpg       512x512 预览图
```

文件由 Supabase Edge Function `portrait-upload` 写入，索引由
`.github/workflows/update-index.yml` 每小时从数据库重新生成。
删除或隐藏条目由 `cleanup-orphaned.yml` 处理。

## 目录约定

- `entries/`、`thumbs/`、`previews/` 里的文件名固定为条目 UUID。
- 原始 1024 图**不进入本仓库**，只在玩家本机保存。
- 缩略图与预览图是 JPEG，Unity 的 `Texture2D.LoadImage` 可直接读取。

## 访问方式

客户端按延迟探测以下镜像，命中即用：

- `https://raw.githubusercontent.com/Maiya0126/RimAiVinci-Portraits/main/`
- `https://Maiya0126.github.io/RimAiVinci-Portraits/`
- `https://ghproxy.net/https://raw.githubusercontent.com/...`
- `https://raw.gitmirror.com/...`
- `https://cdn.jsdelivr.net/gh/Maiya0126/RimAiVinci-Portraits@main/`

## 内容授权

条目内容由玩家上传，上传者需保证拥有分享权。转载内容必须注明来源。
下架申请请在 RimAiVinci 主仓库提交 Issue。

`scripts/` 下的构建脚本以 MIT 许可发布，玩家上传的内容不适用该许可。

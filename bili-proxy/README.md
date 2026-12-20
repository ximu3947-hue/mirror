# bili-proxy（B站实时搜索中转）

Mirror 是纯静态页面，浏览器不能直接跨域读 B站搜索接口，所以需要一个很小的中转服务。

## 部署到 Cloudflare Workers（免费）

1. 打开 https://dash.cloudflare.com/ → Workers & Pages → Create → Create Worker。
2. 名字随便填，例如 `mirror-bili-search`，点 Deploy。
3. 点 Edit code，把本目录 `worker.js` 的全部代码粘进去，再点 Deploy。
4. 复制生成的 `https://mirror-bili-search.你的子域.workers.dev` 地址。
5. 打开 Mirror → 阿B一起看 → 右上角 ⚙ → 实时 B站搜索中转地址，粘贴保存。

没填中转地址时，搜索会自动使用 Mirror 内置的 287 条视频库。

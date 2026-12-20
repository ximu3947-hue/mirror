// Cloudflare Worker：B站视频搜索中转（极速版）
// 部署后把 Worker 地址填到 Mirror → 阿B一起看 → ⚙ 设置 → 实时 B站搜索中转地址
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const H = { "User-Agent": UA, "Referer": "https://www.bilibili.com/", "Accept": "application/json" };
const MAX_ITEMS = 8;

function cors(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "public, max-age=180"
    }
  });
}
function cleanTitle(t) {
  return String(t || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}
function fmtViews(n) {
  n = Number(n) || 0;
  return n >= 10000 ? (n / 10000).toFixed(1).replace(/\.0$/, "") + "万" : String(n);
}
// 用更轻的 pagelist 接口拿 cid（比 view 接口快很多，也不容易被风控）
async function getCid(bvid) {
  try {
    const r = await fetch("https://api.bilibili.com/x/player/pagelist?bvid=" + encodeURIComponent(bvid), {
      headers: H, signal: AbortSignal.timeout(6000)
    });
    const j = await r.json();
    const d = j && j.data;
    if (Array.isArray(d) && d[0] && d[0].cid) return d[0].cid;
    return "";
  } catch (e) { return ""; }
}
export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
    const url = new URL(request.url);
    const keyword = String(url.searchParams.get("keyword") || "").trim();
    if (!keyword) return cors({ code: -1, message: "keyword required", data: [] }, 400);
    const cacheKey = new Request(url.origin + url.pathname + "?keyword=" + encodeURIComponent(keyword), { method: "GET" });
    let cache = null;
    try { cache = caches.default; const hit = await cache.match(cacheKey); if (hit) return hit; } catch (e) {}
    try {
      const searchUrl = "https://api.bilibili.com/x/web-interface/search/all/v2?keyword=" + encodeURIComponent(keyword);
      const r = await fetch(searchUrl, { headers: H, signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      const blocks = (j && j.data && Array.isArray(j.data.result)) ? j.data.result : [];
      const vb = blocks.find(x => x.result_type === "video");
      const raw = (vb && Array.isArray(vb.data)) ? vb.data.slice(0, MAX_ITEMS) : [];
      const items = await Promise.all(raw.map(async it => {
        const bv = it.bvid || "";
        if (!bv) return null;
        const cid = await getCid(bv);
        if (!cid) return null;
        let pic = String(it.pic || "");
        if (pic.startsWith("//")) pic = "https:" + pic;
        pic = pic.replace(/^http:\/\//, "https://");
        return {
          bvid: bv,
          aid: it.aid || "",
          cid,
          title: cleanTitle(it.title),
          author: it.author || "B站UP主",
          cat: "B站",
          duration: String(it.duration || "").replace(/:(\d)(?=$|:)/g, ":0$1"),
          views: fmtViews(it.play),
          pic
        };
      }));
      const res = cors({ code: 0, data: items.filter(Boolean) });
      if (cache) { try { ctx.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {} }
      return res;
    } catch (e) {
      return cors({ code: -2, message: "搜索失败，请稍后再试", data: [] }, 502);
    }
  }
};
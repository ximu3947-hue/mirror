// Cloudflare Worker：B站视频搜索中转
// 部署后把你的 Worker 地址填到 Mirror → 阿B一起看 → ⚙ 设置 → 实时 B站搜索中转地址
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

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
async function getCid(bvid) {
  try {
    const r = await fetch("https://api.bilibili.com/x/web-interface/view?bvid=" + encodeURIComponent(bvid), {
      headers: { "User-Agent": UA, "Referer": "https://www.bilibili.com/", "Accept": "application/json" }
    });
    const j = await r.json();
    const d = j && j.data;
    if (!d) return "";
    return d.cid || (d.pages && d.pages[0] && d.pages[0].cid) || "";
  } catch (e) { return ""; }
}
export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
    const url = new URL(request.url);
    const keyword = String(url.searchParams.get("keyword") || "").trim();
    if (!keyword) return cors({ code: -1, message: "keyword required", data: [] }, 400);
    try {
      const searchUrl = "https://api.bilibili.com/x/web-interface/search/all/v2?keyword=" + encodeURIComponent(keyword);
      const r = await fetch(searchUrl, {
        headers: { "User-Agent": UA, "Referer": "https://www.bilibili.com/", "Accept": "application/json" }
      });
      const j = await r.json();
      const blocks = (j && j.data && Array.isArray(j.data.result)) ? j.data.result : [];
      const vb = blocks.find(x => x.result_type === "video");
      const raw = (vb && Array.isArray(vb.data)) ? vb.data.slice(0, 12) : [];
      const items = await Promise.all(raw.map(async it => {
        const bv = it.bvid || "";
        const cid = await getCid(bv);
        if (!bv || !cid) return null;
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
      return cors({ code: 0, data: items.filter(Boolean) });
    } catch (e) {
      return cors({ code: -2, message: "搜索失败，请稍后再试", data: [] }, 502);
    }
  }
};

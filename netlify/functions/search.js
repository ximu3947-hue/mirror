// Mirror · B站实时搜索中转（Netlify Function）
// 用法：/.netlify/functions/search?keyword=关键词
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=120",
};

function stripTags(s) {
  return String(s || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function fmtDuration(sec) {
  sec = parseInt(sec, 10) || 0;
  const m = Math.floor(sec / 60), s = sec % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

async function biliJson(url, ms = 7000) {
  const r = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Referer": "https://www.bilibili.com/",
      "Accept": "application/json, text/plain, */*",
    },
    signal: AbortSignal.timeout(ms),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error("HTTP " + r.status + " " + txt.slice(0, 40));
  return JSON.parse(txt);
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: corsHeaders, body: "" };
  const kw = String((event.queryStringParameters && event.queryStringParameters.keyword) || "").trim();
  if (!kw) return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ code: 0, data: [] }) };
  try {
    const search = await biliJson("https://api.bilibili.com/x/web-interface/search/all/v2?keyword=" + encodeURIComponent(kw));
    const blocks = (search.data && search.data.result) || [];
    const videoBlock = blocks.find((b) => b.result_type === "video") || {};
    const list = (videoBlock.data || []).slice(0, 8);
    const items = await Promise.all(list.map(async (v) => {
      const bvid = v.bvid;
      let cid = 0, aid = v.aid || 0;
      try {
        const pg = await biliJson("https://api.bilibili.com/x/player/pagelist?bvid=" + encodeURIComponent(bvid), 6000);
        const p0 = pg.data && pg.data[0];
        if (p0) cid = p0.cid || 0;
      } catch (e) {}
      const pic = String(v.pic || "").replace(/^\/\//, "https://");
      return {
        bvid,
        aid,
        cid,
        title: stripTags(v.title),
        author: v.author || "",
        cat: "B站",
        duration: fmtDuration(v.duration),
        views: v.play || 0,
        pic,
      };
    }));
    const data = items.filter((x) => x.bvid && x.cid);
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ code: 0, data }) };
  } catch (e) {
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ code: 0, data: [], error: String(e && e.message || e).slice(0, 120) }) };
  }
};

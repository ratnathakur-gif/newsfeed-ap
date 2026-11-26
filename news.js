// Vercel serverless function. GDELT is the live-news source; publisher metadata
// is fetched opportunistically for a short description. Missing descriptions are
// explicitly left blank rather than fabricated.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=180, stale-while-revalidate=300");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const topics = String(req.query.topics || "India news").split(",").map(x => x.trim()).filter(Boolean).slice(0, 8);
  const region = String(req.query.region || "India").trim().slice(0, 40);
  const keywords = String(req.query.keywords || "").slice(0, 180).split(",").map(x => x.trim()).filter(Boolean).slice(0, 6);

  const topicTerms = {
    "Business & economy": "(business OR economy OR inflation OR trade OR GDP OR industry)",
    "Technology & AI": '("artificial intelligence" OR technology OR semiconductor OR software)',
    "India news": '(India OR Indian)',
    "World affairs": '("international relations" OR geopolitics OR conflict OR diplomacy)',
    "Politics & policy": '(government OR policy OR legislation OR election)',
    "Markets & investing": '("stock market" OR investment OR shares OR bonds OR interest rates)',
    "Insurance & banking": '(insurance OR banking OR RBI OR lender)',
    "Science & health": '(science OR health OR medical OR vaccine OR research)',
    "Climate & energy": '(climate OR energy OR renewable OR emissions)',
    "Cybersecurity": '(cybersecurity OR "data breach" OR ransomware OR cyberattack)'
  };
  const selected = topics.map(t => topicTerms[t] || `("${t.replace(/["\\]/g, "")}")`);
  if (region === "India") selected.push("(India OR Indian)");
  else if (region !== "Global") selected.push(`("${region.replace(/["\\]/g, "")}")`);
  if (keywords.length) selected.push("(" + keywords.map(k => `"${k.replace(/["\\]/g, "")}"`).join(" OR ") + ")");
  const query = selected.length ? "(" + selected.join(" OR ") + ")" : "(news)";
  const endpoint = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  endpoint.searchParams.set("query", query);
  endpoint.searchParams.set("mode", "ArtList");
  endpoint.searchParams.set("format", "json");
  endpoint.searchParams.set("maxrecords", "35");
  endpoint.searchParams.set("sort", "HybridRel");

  try {
    const upstream = await fetch(endpoint.toString(), { headers: { "User-Agent": "SignalNewsDashboard/2.0" } });
    if (!upstream.ok) throw new Error(`News provider returned HTTP ${upstream.status}`);
    const payload = await upstream.json();
    const articles = (payload.articles || []).map(a => ({
      title: a.title || "", url: a.url || "", domain: a.domain || "",
      seendate: a.seendate || "", sourcecountry: a.sourcecountry || "",
      language: a.language || "", description: ""
    })).filter(a => a.title && /^https?:\/\//i.test(a.url));

    // Try to retrieve publisher-provided description metadata for a small subset.
    // This is not an AI-generated summary; the UI identifies it as publisher text.
    await Promise.all(articles.slice(0, 18).map(async article => {
      try {
        const u = new URL(article.url);
        if (!["http:", "https:"].includes(u.protocol)) return;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const r = await fetch(u.toString(), {
          signal: controller.signal,
          headers: { "User-Agent": "Mozilla/5.0 (compatible; SignalNews/2.0)", "Accept": "text/html" }
        });
        clearTimeout(timeout);
        if (!r.ok) return;
        const html = (await r.text()).slice(0, 180000);
        const candidates = [
          /<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:description|description)["'][^>]*>/i,
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i
        ];
        for (const pattern of candidates) {
          const match = html.match(pattern);
          if (match && match[1]) {
            article.description = match[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim().slice(0, 650);
            break;
          }
        }
      } catch (_) { /* Publisher may block automated requests; keep description empty. */ }
    }));

    return res.status(200).json({ articles, fetchedAt: new Date().toISOString(), provider: "GDELT" });
  } catch (error) {
    return res.status(502).json({ error: "The live news provider is temporarily unavailable. Please retry shortly.", detail: error.message });
  }
}

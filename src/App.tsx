import { useEffect, useMemo, useState } from "react";
import { EChart } from "./components/EChart";
import type { EChartsOption } from "echarts";
import { catalogCache, catalogCacheKey, clearCatalogRequest, fetchCatalog, getFallback, humanize, sourceMetadata, sourceTaxonomy, sources } from "./services/catalog";
import type { FetchOptions, Product, Source } from "./services/catalog";

const money = (n: number) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    trend: <><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></>,
    star: <path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3z"/>,
    box: <><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function App() {
  const [source, setSource] = useState<Source>("dummy");
  const [search, setSearch] = useState("phone");
  const [submitted, setSubmitted] = useState("phone");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("All categories");
  const [tag, setTag] = useState("All tags");
  const [sort, setSort] = useState("relevance");
  const [limit, setLimit] = useState(30);
  const [minRating, setMinRating] = useState(0);
  const [retryKey, setRetryKey] = useState(0);
  const [latency, setLatency] = useState<number | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(8);

  useEffect(() => {
    let active = true;
<<<<<<< HEAD
    setLoading(true); setError(""); setCacheHit(false); setIsFallback(false);
=======
    setLoading(true);
    setError("");
    setCacheHit(false);
    setIsFallback(false);
>>>>>>> 93853dd (Add BI dashboard marketplace analytics app)
    const started = performance.now();
    const options: FetchOptions = { category, limit };
    const cacheKey = catalogCacheKey(source, submitted, category, limit);
    const cached = catalogCache.get(cacheKey);
<<<<<<< HEAD
    if (cached) {
      setProducts(cached); setLatency(Math.round(performance.now() - started)); setCacheHit(true); setLoading(false);
      return () => { active = false; };
    }
    fetchCatalog(source, submitted, options).then((items) => {
      if (!active) return;
      catalogCache.set(cacheKey, items); setProducts(items); setLatency(Math.round(performance.now() - started));
      if (!items.length) setError(`No products found for “${submitted}”. Try another search or category.`);
    }).catch((caught: unknown) => {
      if (!active) return;
      setProducts(getFallback(source, submitted)); setIsFallback(true); setLatency(Math.round(performance.now() - started));
      setError(`${caught instanceof Error ? caught.message : "The live source is unavailable"}. Showing an offline snapshot.`);
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [source, submitted, category, limit, retryKey]);

  useEffect(() => setTablePage(1), [source, submitted, category, tag, minRating, sort, tablePageSize, limit]);

  const categoryOptions = useMemo(() => ["All categories", ...[...new Set([...sourceTaxonomy[source].categories, ...products.map((p) => p.category)])].sort((a,b) => a.localeCompare(b))], [products, source]);
  const tagOptions = useMemo(() => ["All tags", ...[...new Set([...sourceTaxonomy[source].tags, ...products.flatMap((p) => p.tags ?? [])])].filter(Boolean).sort((a,b) => a.localeCompare(b)).slice(0,40)], [products, source]);

  const visibleProducts = useMemo(() => {
    const filtered = products.filter((p) => (category === "All categories" || p.category === category) && (tag === "All tags" || (p.tags ?? []).includes(tag)) && p.rating >= minRating);
    if (sort === "price-low") return [...filtered].sort((a,b) => a.price-b.price);
    if (sort === "price-high") return [...filtered].sort((a,b) => b.price-a.price);
    if (sort === "rating") return [...filtered].sort((a,b) => b.rating-a.rating);
    if (sort === "reviews") return [...filtered].sort((a,b) => b.reviews-a.reviews);
    if (sort === "quality") return [...filtered].sort((a,b) => (b.qualityScore ?? 0)-(a.qualityScore ?? 0));
    const terms = submitted.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 1);
    const relevance = (p: Product) => {
      const name = p.name.toLowerCase(); const haystack = `${name} ${p.brand} ${p.category} ${(p.tags ?? []).join(" ")}`.toLowerCase(); let score = (p.qualityScore ?? 0)*0.02;
      for (const term of terms) { if (name === term) score += 40; else if (name.startsWith(term)) score += 28; else if (name.includes(term)) score += 18; else if (haystack.includes(term)) score += 6; }
      return score;
    };
    return [...filtered].sort((a,b) => relevance(b)-relevance(a) || (b.qualityScore ?? 0)-(a.qualityScore ?? 0) || b.reviews-a.reviews);
  }, [products, category, tag, minRating, sort, submitted]);

  const metrics = useMemo(() => {
    const count = visibleProducts.length;
    const average = (key: keyof Product) => count ? visibleProducts.reduce((sum,p) => sum+Number(p[key]),0)/count : 0;
    const sortedPrices = visibleProducts.map((p) => p.price).sort((a,b) => a-b);
    const middle = Math.floor(sortedPrices.length/2);
    const medianPrice = sortedPrices.length ? (sortedPrices.length%2 ? sortedPrices[middle] : (sortedPrices[middle-1]+sortedPrices[middle])/2) : 0;
    return { count, rating:average("rating"), price:average("price"), medianPrice, reviews:visibleProducts.reduce((sum,p)=>sum+p.reviews,0), completeness:count?visibleProducts.reduce((sum,p)=>sum+(p.completeness??0),0)/count:0, quality:count?visibleProducts.reduce((sum,p)=>sum+(p.qualityScore??0),0)/count:0, categoryCount:new Set(visibleProducts.map(p=>p.category)).size };
  }, [visibleProducts]);

  const categoryData = useMemo(() => {
    const map = new Map<string,number>(); visibleProducts.forEach((p) => { const label=humanize(p.category); map.set(label,(map.get(label)??0)+1); });
    return [...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);
  }, [visibleProducts]);
  const topProducts = useMemo(() => [...visibleProducts].sort((a,b)=>b.price-a.price).slice(0,8), [visibleProducts]);

  const barOption: EChartsOption = { tooltip:{trigger:"axis",axisPointer:{type:"shadow"}}, grid:{left:8,right:16,top:18,bottom:35,containLabel:true}, xAxis:{type:"value",axisLabel:{formatter:(v:number)=>sourceMetadata[source].currency=== "USD" ? `$${v}` : `${v}`}}, yAxis:{type:"category",inverse:true,data:topProducts.map(p=>p.name.length>26?`${p.name.slice(0,26)}…`:p.name)}, series:[{type:"bar",data:topProducts.map(p=>p.price),barWidth:13,itemStyle:{borderRadius:[0,5,5,0],color:"#2563eb"},label:{show:true,position:"right",formatter:(p)=>sourceMetadata[source].currency=== "USD"?money(Number(p.value)):Number(p.value).toLocaleString()}}]};
  const pieOption: EChartsOption = { tooltip:{trigger:"item",formatter:"{b}: {c} ({d}%)"}, legend:{bottom:0,left:"center",icon:"circle",itemWidth:8,itemHeight:8}, series:[{name:"Categories",type:"pie",radius:["48%","72%"],center:["50%","43%"],label:{show:false},data:categoryData.map(([name,value],i)=>({name,value,itemStyle:{color:["#2563eb","#7c5cff","#24a87a","#f59e0b","#ef6a7a","#94a3b8"][i]}}))}]};
  const ratingOption: EChartsOption = { tooltip:{trigger:"axis"}, grid:{left:8,right:12,top:12,bottom:25,containLabel:true}, xAxis:{type:"category",data:[...visibleProducts].slice(0,12).map((_,i)=>`#${i+1}`)}, yAxis:{type:"value",min:0,max:source=== "openfood"?10:5}, series:[{type:"line",smooth:true,symbol:"circle",symbolSize:7,data:[...visibleProducts].slice(0,12).map(p=>p.rating),lineStyle:{width:3,color:"#7c5cff"},itemStyle:{color:"#7c5cff"},areaStyle:{color:{type:"linear",x:0,y:0,x2:0,y2:1,colorStops:[{offset:0,color:"rgba(124,92,255,.22)"},{offset:1,color:"rgba(124,92,255,.02)"}]}}}]};

  function submit(e: React.FormEvent) { e.preventDefault(); setSubmitted(search.trim() || "phone"); }
  function refreshCatalogData() { const key=catalogCacheKey(source,submitted,category,limit); catalogCache.delete(key); clearCatalogRequest(key); setRetryKey(v=>v+1); }
  function exportVisibleRecords() { const headers=["name","brand","category","tags","measure","value","rating","stock","reviews","discount","source"]; const rows=visibleProducts.map(p=>[p.name,p.brand,p.category,(p.tags??[]).join(" | "),p.measureLabel??sourceMetadata[source].measureLabel,p.price,p.rating,p.stock,p.reviews,p.discount,p.source??source]); const csv=[headers,...rows].map(row=>row.map(value=>`"${String(value??"").replaceAll('"','""')}"`).join(",")).join("\n"); const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})); const anchor=document.createElement("a"); anchor.href=url; anchor.download=`${source}-${submitted.replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-catalog.csv`; anchor.click(); window.setTimeout(()=>URL.revokeObjectURL(url),1000); }

  return (
    <main className="dashboard">
      <header className="topbar"><div className="brand"><div className="brand-mark">B</div><span>BI<span>dash</span></span></div><div className={`live ${isFallback?"fallback":""}`}><i/> {loading?"Loading data":isFallback?"Offline snapshot":cacheHit?"Cached data":"Live data"}</div></header>
      <section className="toolbar"><form className="search" onSubmit={submit}><Icon name="search"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search a product or category" aria-label="Search products"/><button type="submit">Search</button></form><div className="source-picker"><span>Data source</span><div className="source-options">{(Object.keys(sources) as Source[]).map(key=><button key={key} type="button" className={source===key?"active":""} onClick={()=>{setSource(key);setCategory("All categories");setTag("All tags");}} title={sources[key].hint}><b>{sources[key].short}</b><span>{sources[key].label}</span></button>)}</div></div></section>
      <div className="content">
        <div className="heading"><div><p>Marketplace intelligence</p><h1>{submitted[0]?.toUpperCase()+submitted.slice(1)} performance</h1></div><span className="source-badge">{sources[source].label}</span></div>
        <section className="filterbar" aria-label="Catalog controls"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="All categories">All categories</option>{categoryOptions.filter(v=>v!=="All categories").map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label><label>Tag<select value={tag} onChange={e=>setTag(e.target.value)}><option value="All tags">All tags</option>{tagOptions.filter(v=>v!=="All tags").map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label><label>Sort<select value={sort} onChange={e=>setSort(e.target.value)}><option value="relevance">Relevance</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="rating">Highest rating</option><option value="reviews">Most reviews</option><option value="quality">Highest quality</option></select></label><label>Minimum rating<select value={minRating} onChange={e=>setMinRating(Number(e.target.value))}><option value={0}>Any rating</option><option value={3}>3+</option><option value={4}>4+</option><option value={4.5}>4.5+</option></select></label><label>Results<select value={limit} onChange={e=>setLimit(Number(e.target.value))}><option value={10}>10</option><option value={30}>30</option><option value={50}>50</option><option value={100}>100</option></select></label><button type="button" onClick={()=>{setCategory("All categories");setTag("All tags");setSort("relevance");setMinRating(0);setLimit(30);}}>Reset</button><button type="button" className="export" onClick={exportVisibleRecords} disabled={loading||visibleProducts.length===0}>Export CSV</button><button type="button" className="refresh" onClick={refreshCatalogData} disabled={loading}>↻ Refresh</button></section>
        <div className="response-meta" aria-live="polite"><span className={loading?"pending":cacheHit?"cached":"ready"}>{loading?"Requesting live data…":cacheHit?"Cache hit":"Live response"}</span>{latency!==null&&<span>{latency} ms</span>}</div>
        {error&&<div className="notice"><span>!</span>{error}<button type="button" onClick={refreshCatalogData}>Retry</button></div>}
        <section className="analysis-strip"><div><span>Data completeness</span><strong>{loading?"—":`${Math.round(metrics.completeness)}%`}</strong></div><div><span>Quality score</span><strong>{loading?"—":`${Math.round(metrics.quality)}%`}</strong></div><div><span>Median measure</span><strong>{loading?"—":sourceMetadata[source].currency=== "USD"?money(metrics.medianPrice):metrics.medianPrice.toLocaleString()}</strong></div><div><span>Categories</span><strong>{loading?"—":metrics.categoryCount}</strong></div></section>
        <section className="kpis"><article><div className="kpi-icon blue"><Icon name="grid"/></div><div><p>Matching products</p><strong>{loading?"—":metrics.count}</strong><small>from selected source</small></div></article><article><div className="kpi-icon violet"><Icon name="trend"/></div><div><p>{sourceMetadata[source].measureLabel}</p><strong>{loading?"—":sourceMetadata[source].currency=== "USD"?money(metrics.price):metrics.price.toLocaleString()}</strong><small>{sourceMetadata[source].currency=== "USD"?"source average":"normalized measure"}</small></div></article><article><div className="kpi-icon green"><Icon name="star"/></div><div><p>{source=== "openfood"?"Quality score":"Average rating"}</p><strong>{loading?"—":metrics.rating.toFixed(1)}{source!== "openfood"&&<em>/5</em>}</strong><small>customer score</small></div></article><article><div className="kpi-icon orange"><Icon name="box"/></div><div><p>{source=== "openfood"?"Scan activity":"Review volume"}</p><strong>{loading?"—":metrics.reviews.toLocaleString()}</strong><small>total signals</small></div></article></section>
        <section className="grid"><article className="panel price-panel"><div className="panel-head"><div><p>Value comparison</p><h2>Highest {sourceMetadata[source].measureLabel.toLowerCase()}</h2></div><span>{topProducts.length} items</span></div>{loading?<div className="loading"><i/>Loading products…</div>:<EChart option={barOption} label="Product value comparison"/>}</article><article className="panel category-panel"><div className="panel-head"><div><p>Distribution</p><h2>By category</h2></div></div>{loading?<div className="loading"><i/>Loading products…</div>:<EChart option={pieOption} label="Category distribution"/>}</article><article className="panel rating-panel"><div className="panel-head"><div><p>Quality trend</p><h2>{source=== "openfood"?"Nutrition score":"Rating signal"}</h2></div></div>{loading?<div className="loading"><i/>Loading products…</div>:<EChart option={ratingOption} label="Product rating trend"/>}</article><article className="panel inventory-panel"><div className="panel-head"><div><p>Catalog</p><h2>Product details</h2></div><span>{visibleProducts.length} records</span></div><div className="table-wrap"><table><thead><tr><th>Record</th><th>Category</th><th>{sourceMetadata[source].measureLabel}</th><th>{source=== "openfood"?"Score":"Rating"}</th><th>Signals</th></tr></thead><tbody>{loading?<tr><td colSpan={5}>Loading live products…</td></tr>:visibleProducts.length===0?<tr><td colSpan={5}><div className="empty-state">No matching records. Try resetting filters or searching another term.</div></td></tr>:visibleProducts.slice((tablePage-1)*tablePageSize,tablePage*tablePageSize).map(p=><tr key={`${p.id}-${p.name}`}><td><div className="product"><div className="thumb">{p.image?<img src={p.image} alt=""/>:p.name.slice(0,1)}</div><div><strong>{p.name}</strong><small>{p.brand}</small></div></div></td><td><span className="category">{humanize(p.category)}</span></td><td>{p.currency=== "USD"?money(p.price):p.price.toLocaleString()}</td><td><span className="rating">★ {p.rating.toFixed(1)}</span></td><td>{p.reviews.toLocaleString()}</td></tr>)}</tbody></table></div>{!loading&&visibleProducts.length>0&&<div className="table-footer"><label>Rows<select value={tablePageSize} onChange={e=>setTablePageSize(Number(e.target.value))}><option value={8}>8</option><option value={16}>16</option><option value={24}>24</option></select></label><span>{Math.min((tablePage-1)*tablePageSize+1,visibleProducts.length)}–{Math.min(tablePage*tablePageSize,visibleProducts.length)} of {visibleProducts.length}</span><button type="button" onClick={()=>setTablePage(p=>Math.max(1,p-1))} disabled={tablePage===1}>Previous</button><button type="button" onClick={()=>setTablePage(p=>Math.min(Math.ceil(visibleProducts.length/tablePageSize),p+1))} disabled={tablePage*tablePageSize>=visibleProducts.length}>Next</button></div>}</article></section>
=======

    if (cached) {
      setProducts(cached);
      setLatency(Math.round(performance.now() - started));
      setCacheHit(true);
      setLoading(false);
      return () => { active = false; };
    }

    fetchCatalog(source, submitted, options).then((items) => {
      if (!active) return;
      catalogCache.set(cacheKey, items);
      setProducts(items);
      setLatency(Math.round(performance.now() - started));
      if (!items.length) setError(`No products found for “${submitted}”. Try another search or category.`);
    }).catch((caught: unknown) => {
      if (!active) return;
      setProducts(getFallback(source, submitted));
      setIsFallback(true);
      setLatency(Math.round(performance.now() - started));
      setError(`${caught instanceof Error ? caught.message : "The live source is unavailable"}. Showing an offline snapshot.`);
    }).finally(() => active && setLoading(false));

    return () => { active = false; };
  }, [source, submitted, category, limit, retryKey]);
  useEffect(() => setTablePage(1), [source, submitted, category, tag, minRating, sort, tablePageSize, limit]);

  const categoryOptions = useMemo(() => {
    const values = [...new Set([...sourceTaxonomy[source].categories, ...products.map((p) => p.category).filter(Boolean)])];
    return ["All categories", ...values.sort((a, b) => a.localeCompare(b))];
  }, [products, source]);

  const tagOptions = useMemo(() => {
    const values = [...new Set([...sourceTaxonomy[source].tags, ...products.flatMap((p) => p.tags ?? [])])];
    return ["All tags", ...values.filter(Boolean).sort((a, b) => a.localeCompare(b)).slice(0, 40)];
  }, [products, source]);

  const visibleProducts = useMemo(() => {
    const filtered = products.filter((p) =>
      (category === "All categories" || p.category === category) &&
      (tag === "All tags" || (p.tags ?? []).includes(tag)) &&
      p.rating >= minRating
    );
    if (sort === "price-low") return [...filtered].sort((a, b) => a.price - b.price);
    if (sort === "price-high") return [...filtered].sort((a, b) => b.price - a.price);
    if (sort === "rating") return [...filtered].sort((a, b) => b.rating - a.rating);
    if (sort === "reviews") return [...filtered].sort((a, b) => b.reviews - a.reviews);
    if (sort === "quality") return [...filtered].sort((a, b) => (b.qualityScore ?? 0) - (a.qualityScore ?? 0));

    const terms = submitted.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 1);
    const relevance = (p: Product) => {
      const name = p.name.toLowerCase();
      const haystack = `${name} ${p.brand} ${p.category} ${(p.tags ?? []).join(" ")}`.toLowerCase();
      let score = (p.qualityScore ?? 0) * 0.02;
      if (terms.length === 0) return score;
      for (const term of terms) {
        if (name === term) score += 40;
        else if (name.startsWith(term)) score += 28;
        else if (name.includes(term)) score += 18;
        else if (haystack.includes(term)) score += 6;
      }
      return score;
    };
    return [...filtered].sort((a, b) => relevance(b) - relevance(a) || (b.qualityScore ?? 0) - (a.qualityScore ?? 0) || b.reviews - a.reviews);
  }, [products, category, tag, minRating, sort]);

  const metrics = useMemo(() => {
    const count = visibleProducts.length;
    const average = (key: keyof Product) => count ? visibleProducts.reduce((sum, p) => sum + Number(p[key]), 0) / count : 0;
    const rating = average("rating");
    const price = average("price");
    const reviews = visibleProducts.reduce((sum, p) => sum + p.reviews, 0);
    const stock = visibleProducts.reduce((sum, p) => sum + p.stock, 0);
    const sortedPrices = visibleProducts.map((p) => p.price).filter((value) => value >= 0).sort((a, b) => a - b);
    const middle = Math.floor(sortedPrices.length / 2);
    const medianPrice = sortedPrices.length ? (sortedPrices.length % 2 ? sortedPrices[middle] : (sortedPrices[middle - 1] + sortedPrices[middle]) / 2) : 0;
    const completeness = count ? visibleProducts.reduce((sum, p) => sum + (p.completeness ?? 0), 0) / count : 0;
    const quality = count ? visibleProducts.reduce((sum, p) => sum + (p.qualityScore ?? 0), 0) / count : 0;
    const categoryCount = new Set(visibleProducts.map((p) => p.category)).size;
    return { count, rating, price, medianPrice, reviews, stock, completeness, quality, categoryCount };
  }, [visibleProducts]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    visibleProducts.forEach((p) => {
      const label = humanize(p.category);
      map.set(label, (map.get(label) ?? 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [visibleProducts]);

  const topProducts = useMemo(() => [...visibleProducts].sort((a, b) => b.price - a.price).slice(0, 8), [visibleProducts]);

  const barOption: EChartsOption = {
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    grid: { left: 8, right: 16, top: 18, bottom: 35, containLabel: true },
    xAxis: { type: "value", splitLine: { lineStyle: { color: "#edf0f4" } }, axisLabel: { color: "#8b95a5", formatter: (v: number) => sourceMetadata[source].currency === "USD" ? `$${v}` : `${v}` } },
    yAxis: { type: "category", inverse: true, data: topProducts.map((p) => p.name.length > 26 ? `${p.name.slice(0, 26)}…` : p.name), axisLabel: { color: "#667085", width: 150, overflow: "truncate" } },
    series: [{ type: "bar", data: topProducts.map((p) => p.price), barWidth: 13, itemStyle: { borderRadius: [0, 5, 5, 0], color: "#2563eb" }, label: { show: true, position: "right", formatter: (p) => sourceMetadata[source].currency === "USD" ? money(Number(p.value)) : Number(p.value).toLocaleString(), color: "#667085", fontSize: 11 } }],
  };

  const pieOption: EChartsOption = {
    tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
    legend: { bottom: 0, left: "center", icon: "circle", itemWidth: 8, itemHeight: 8, textStyle: { color: "#667085", fontSize: 11 } },
    series: [{ name: "Categories", type: "pie", radius: ["48%", "72%"], center: ["50%", "43%"], avoidLabelOverlap: true, itemStyle: { borderRadius: 4, borderColor: "#fff", borderWidth: 3 }, label: { show: false }, data: categoryData.map(([name, value], i) => ({ name, value, itemStyle: { color: ["#2563eb", "#7c5cff", "#24a87a", "#f59e0b", "#ef6a7a", "#94a3b8"][i] } })) }],
  };

  const ratingOption: EChartsOption = {
    tooltip: { trigger: "axis" },
    grid: { left: 8, right: 12, top: 12, bottom: 25, containLabel: true },
    xAxis: { type: "category", boundaryGap: false, data: [...visibleProducts].slice(0, 12).map((_, i) => `#${i + 1}`), axisLine: { lineStyle: { color: "#e4e7ec" } }, axisLabel: { color: "#98a2b3" } },
    yAxis: { type: "value", min: 0, max: source === "openfood" ? 10 : 5, splitLine: { lineStyle: { color: "#edf0f4" } }, axisLabel: { color: "#98a2b3" } },
    series: [{ type: "line", smooth: true, symbol: "circle", symbolSize: 7, data: [...visibleProducts].slice(0, 12).map((p) => p.rating), lineStyle: { width: 3, color: "#7c5cff" }, itemStyle: { color: "#7c5cff" }, areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(124,92,255,.22)" }, { offset: 1, color: "rgba(124,92,255,.02)" }] } } }],
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(search.trim() || "phone");
  }

  function refreshCatalogData() {
    const key = catalogCacheKey(source, submitted, category, limit);
    catalogCache.delete(key);
    clearCatalogRequest(key);
    setRetryKey((value) => value + 1);
  }

  function exportVisibleRecords() {
    const headers = ["name", "brand", "category", "tags", "measure", "value", "rating", "stock", "reviews", "discount", "source"];
    const rows = visibleProducts.map((p) => [p.name, p.brand, p.category, (p.tags ?? []).join(" | "), p.measureLabel ?? sourceMetadata[source].measureLabel, p.price, p.rating, p.stock, p.reviews, p.discount, p.source ?? source]);
    const csv = [headers, ...rows].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${source}-${submitted.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-catalog.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="dashboard">
      <header className="topbar">
        <div className="brand"><div className="brand-mark">B</div><span>BI<span>dash</span></span></div>
        <div className={`live ${isFallback ? "fallback" : ""}`}><i /> {loading ? "Loading data" : isFallback ? "Offline snapshot" : cacheHit ? "Cached data" : "Live data"}</div>
      </header>

      <section className="toolbar">
        <form className="search" onSubmit={submit}>
          <Icon name="search" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a product or category" aria-label="Search products" />
          <button type="submit">Search</button>
        </form>
        <div className="source-picker">
          <span>Data source</span>
          <div className="source-options">
            {(Object.keys(sources) as Source[]).map((key) => (
              <button key={key} type="button" className={source === key ? "active" : ""} onClick={() => { setSource(key); setCategory("All categories"); setTag("All tags"); }} title={sources[key].hint}>
                <b>{sources[key].short}</b><span>{sources[key].label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="content">
        <div className="heading">
          <div><p>Marketplace intelligence</p><h1>{submitted[0]?.toUpperCase() + submitted.slice(1)} performance</h1></div>
          <span className="source-badge">{sources[source].label}</span>
        </div>

        <section className="filterbar" aria-label="Catalog controls">
          <label>Category<select value={category} onChange={(e) => setCategory(e.target.value)}><option value="All categories">All categories</option>{categoryOptions.filter((value) => value !== "All categories").map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
          <label>Tag<select value={tag} onChange={(e) => setTag(e.target.value)}><option value="All tags">All tags</option>{tagOptions.filter((value) => value !== "All tags").map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label>
          <label>Sort<select value={sort} onChange={(e) => setSort(e.target.value)}><option value="relevance">Relevance</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="rating">Highest rating</option><option value="reviews">Most reviews</option><option value="quality">Highest quality</option></select></label>
          <label>Minimum rating<select value={minRating} onChange={(e) => setMinRating(Number(e.target.value))}><option value={0}>Any rating</option><option value={3}>3+</option><option value={4}>4+</option><option value={4.5}>4.5+</option></select></label>
          <label>Results<select value={limit} onChange={(e) => setLimit(Number(e.target.value))}><option value={10}>10</option><option value={30}>30</option><option value={50}>50</option><option value={100}>100</option></select></label>
          <button type="button" className="reset" onClick={() => { setCategory("All categories"); setTag("All tags"); setSort("relevance"); setMinRating(0); setLimit(30); }}>Reset</button>
          <button type="button" className="export" onClick={exportVisibleRecords} disabled={loading || visibleProducts.length === 0}>Export CSV</button>
          <button type="button" className="refresh" onClick={refreshCatalogData} disabled={loading}>↻ Refresh</button>
        </section>

        <div className="response-meta" aria-live="polite">
          <span className={loading ? "pending" : cacheHit ? "cached" : "ready"}>{loading ? "Requesting live data…" : cacheHit ? "Cache hit" : "Live response"}</span>
          {latency !== null && <span>{latency} ms</span>}
        </div>

        {error && <div className="notice"><span>!</span>{error}<button type="button" onClick={refreshCatalogData}>Retry</button></div>}

        <section className="analysis-strip" aria-label="Data quality summary">
          <div><span>Data completeness</span><strong>{loading ? "—" : `${Math.round(metrics.completeness)}%`}</strong></div>
          <div><span>Quality score</span><strong>{loading ? "—" : `${Math.round(metrics.quality)}%`}</strong></div>
          <div><span>Median measure</span><strong>{loading ? "—" : sourceMetadata[source].currency === "USD" ? money(metrics.medianPrice) : metrics.medianPrice.toLocaleString()}</strong></div>
          <div><span>Categories</span><strong>{loading ? "—" : metrics.categoryCount}</strong></div>
        </section>

        <section className="kpis">
          <article><div className="kpi-icon blue"><Icon name="grid" /></div><div><p>Matching products</p><strong>{loading ? "—" : metrics.count}</strong><small>from selected source</small></div></article>
          <article><div className="kpi-icon violet"><Icon name="trend" /></div><div><p>{sourceMetadata[source].measureLabel}</p><strong>{loading ? "—" : sourceMetadata[source].currency === "USD" ? money(metrics.price) : metrics.price.toLocaleString()}</strong><small>{sourceMetadata[source].currency === "USD" ? "source average" : "normalized measure"}</small></div></article>
          <article><div className="kpi-icon green"><Icon name="star" /></div><div><p>{source === "openfood" ? "Quality score" : "Average rating"}</p><strong>{loading ? "—" : metrics.rating.toFixed(1)}{source !== "openfood" && <em>/5</em>}</strong><small>customer score</small></div></article>
          <article><div className="kpi-icon orange"><Icon name="box" /></div><div><p>{source === "openfood" ? "Scan activity" : "Review volume"}</p><strong>{loading ? "—" : metrics.reviews.toLocaleString()}</strong><small>total signals</small></div></article>
        </section>

        <section className="grid">
          <article className="panel price-panel"><div className="panel-head"><div><p>Value comparison</p><h2>Highest {sourceMetadata[source].measureLabel.toLowerCase()}</h2></div><span>{topProducts.length} items</span></div>{loading ? <div className="loading"><i />Loading products…</div> : <EChart option={barOption} label="Product price comparison" />}</article>
          <article className="panel category-panel"><div className="panel-head"><div><p>Distribution</p><h2>By category</h2></div></div>{loading ? <div className="loading"><i />Loading products…</div> : <EChart option={pieOption} label="Category distribution" />}</article>
          <article className="panel rating-panel"><div className="panel-head"><div><p>Quality trend</p><h2>{source === "openfood" ? "Nutrition score" : "Rating signal"}</h2></div></div>{loading ? <div className="loading"><i />Loading products…</div> : <EChart option={ratingOption} label="Product rating trend" />}</article>
          <article className="panel inventory-panel"><div className="panel-head"><div><p>Catalog</p><h2>Product details</h2></div><span>{visibleProducts.length} records</span></div>
            <div className="table-wrap"><table><thead><tr><th>Record</th><th>Category</th><th>{sourceMetadata[source].measureLabel}</th><th>{source === "openfood" ? "Score" : "Rating"}</th><th>Signals</th></tr></thead><tbody>
              {loading ? <tr><td colSpan={5}>Loading live products…</td></tr> : visibleProducts.length === 0 ? <tr><td colSpan={5}><div className="empty-state">No matching records. Try resetting filters or searching another term.</div></td></tr> : visibleProducts.slice((tablePage - 1) * tablePageSize, tablePage * tablePageSize).map((p) => <tr key={`${p.id}-${p.name}`}><td><div className="product"><div className="thumb">{p.image ? <img src={p.image} alt="" /> : p.name.slice(0, 1)}</div><div><strong>{p.name}</strong><small>{p.brand}</small></div></div></td><td><span className="category">{humanize(p.category)}</span></td><td>{p.currency === "USD" ? money(p.price) : p.price.toLocaleString()}</td><td><span className="rating">★ {p.rating.toFixed(1)}</span></td><td>{p.reviews.toLocaleString()}</td></tr>)}
            </tbody></table></div>
            {!loading && visibleProducts.length > 0 && <div className="table-footer"><label>Rows<select value={tablePageSize} onChange={(e) => setTablePageSize(Number(e.target.value))}><option value={8}>8</option><option value={16}>16</option><option value={24}>24</option></select></label><span>{Math.min((tablePage - 1) * tablePageSize + 1, visibleProducts.length)}–{Math.min(tablePage * tablePageSize, visibleProducts.length)} of {visibleProducts.length}</span><button type="button" onClick={() => setTablePage((page) => Math.max(1, page - 1))} disabled={tablePage === 1}>Previous</button><button type="button" onClick={() => setTablePage((page) => Math.min(Math.ceil(visibleProducts.length / tablePageSize), page + 1))} disabled={tablePage * tablePageSize >= visibleProducts.length}>Next</button></div>}
          </article>
        </section>
>>>>>>> 93853dd (Add BI dashboard marketplace analytics app)
      </div>
    </main>
  );
}

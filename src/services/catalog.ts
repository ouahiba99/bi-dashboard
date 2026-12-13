import { z } from "zod";

export type Source = "dummy" | "fake" | "mercadolibre" | "platzi" | "openlibrary" | "openfood" | "coingecko" | "makeup";
<<<<<<< HEAD
export type Product = { id:number; name:string; brand:string; category:string; tags?:string[]; price:number; rating:number; stock:number; reviews:number; discount:number; image?:string; source?:Source; measureLabel?:string; currency?:"USD"|"NONE"; completeness?:number; qualityScore?:number };
export type FetchOptions = { category:string; limit:number };

const productSchema = z.object({ id:z.number().finite().nonnegative(), name:z.string().trim().min(1), brand:z.string().trim().min(1), category:z.string().trim().min(1), tags:z.array(z.string()).optional(), price:z.number().finite().nonnegative(), rating:z.number().finite().min(0).max(10), stock:z.number().finite().nonnegative(), reviews:z.number().finite().nonnegative(), discount:z.number().finite().min(0).max(100), image:z.string().optional(), source:z.enum(["dummy","fake","mercadolibre","platzi","openlibrary","openfood","coingecko","makeup"]), measureLabel:z.string(), currency:z.enum(["USD","NONE"]), completeness:z.number().min(0).max(100), qualityScore:z.number().min(0).max(100) });

export const sources = {
  dummy:{label:"DummyJSON",short:"DJ",hint:"Marketplace catalog"}, fake:{label:"Fake Store",short:"FS",hint:"Retail products"}, mercadolibre:{label:"Mercado Libre",short:"ML",hint:"Latin American marketplace"}, platzi:{label:"Platzi Store",short:"PS",hint:"Demo marketplace catalog"}, openlibrary:{label:"Open Library",short:"OL",hint:"Books marketplace catalog"}, openfood:{label:"Open Food Facts",short:"OFF",hint:"Food catalog"}, coingecko:{label:"CoinGecko",short:"CG",hint:"Crypto asset marketplace"}, makeup:{label:"Makeup API",short:"MU",hint:"Beauty product catalog"}
} as const;

export const sourceTaxonomy:Record<Source,{categories:string[];tags:string[]}> = {
  dummy:{categories:["smartphones","laptops","fragrances","skin-care","groceries","home-decoration","furniture","tops","womens-dresses","womens-shoes","mens-shirts","mens-shoes","mens-watches","womens-watches","womens-bags","womens-jewellery","sunglasses","vehicle","motorcycle","beauty","tablets","mobile-accessories","kitchen-accessories","sports-accessories"],tags:["apple","samsung","laptop","phone","beauty","food","fashion","furniture","electronics","accessories"]},
  fake:{categories:["electronics","jewelery","men's clothing","women's clothing"],tags:["men","women","clothing","electronics","jewelry","jewelry","accessories","bags","shirts","jackets"]},
  mercadolibre:{categories:["Smartphones","Computers","Electronics","Fashion","Home","Sports","Vehicles","Books","Toys"],tags:["new","used","free-shipping","seller","official-store","discounted"]},
  platzi:{categories:["Clothes","Electronics","Furniture","Shoes","Miscellaneous"],tags:["clothes","electronics","furniture","shoes","sale"]},
  openlibrary:{categories:["Fiction","Science fiction","Fantasy","Biography","History","Computer programming","Romance","Mystery","Poetry","Philosophy","Self-help"],tags:["classic","children","nonfiction","education","science","biography","history","novel","poetry","technology"]},
  openfood:{categories:["Beverages","Breakfast cereals","Bread","Cheeses","Chocolate","Dairy","Desserts","Fruits","Pasta","Snacks","Soups","Vegetables"],tags:["organic","vegan","vegetarian","gluten-free","dairy-free","fair-trade","no-added-sugar","high-protein","nut-free"]},
  coingecko:{categories:["Layer 1","DeFi","Meme","Stablecoins","NFT","Exchange","Gaming","Privacy"],tags:["crypto","token","coin","blockchain","defi","stablecoin","meme","nft"]},
  makeup:{categories:["Lipstick","Foundation","Mascara","Blush","Eyeshadow","Bronzer","Eyeliner"],tags:["maybelline","l'oreal","revlon","nyx","organic","natural","vegan","gluten-free","cruelty-free"]}
};

export const sourceMetadata:Record<Source,{measureLabel:string;currency:"USD"|"NONE";healthLabel:string}> = {
  dummy:{measureLabel:"Price",currency:"USD",healthLabel:"Marketplace"}, fake:{measureLabel:"Price",currency:"USD",healthLabel:"Retail"}, mercadolibre:{measureLabel:"Price",currency:"USD",healthLabel:"Marketplace"}, platzi:{measureLabel:"Price",currency:"USD",healthLabel:"Demo marketplace"}, openlibrary:{measureLabel:"Publication year",currency:"NONE",healthLabel:"Library"}, openfood:{measureLabel:"Package quantity",currency:"NONE",healthLabel:"Food catalog"}, coingecko:{measureLabel:"Market price",currency:"USD",healthLabel:"Crypto market"}, makeup:{measureLabel:"Price",currency:"USD",healthLabel:"Beauty catalog"}
};

export function humanize(value:string){return value.replace(/^(en|fr|es):/,"").replace(/[_-]+/g," ").replace(/\b\w/g,(letter)=>letter.toUpperCase()).trim();}

class CatalogCache { private entries=new Map<string,{value:Product[];expiresAt:number}>(); get(key:string){const entry=this.entries.get(key);if(!entry)return;if(entry.expiresAt<Date.now()){this.entries.delete(key);return;}return entry.value;} set(key:string,value:Product[],ttlMs=300000){this.entries.set(key,{value,expiresAt:Date.now()+ttlMs});} delete(key:string){this.entries.delete(key);} }
export const catalogCache=new CatalogCache();

async function fetchWithTimeout(url:string,timeoutMs=8000):Promise<Response>{const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),timeoutMs);try{const res=await fetch(url,{signal:controller.signal});if(!res.ok)throw new Error(`Request failed (${res.status})`);return res;}catch(error){if(error instanceof DOMException&&error.name=== "AbortError")throw new Error("The source took too long to respond");throw error;}finally{window.clearTimeout(timer);}}

function mercadoCategory(domainId:string|undefined,title:string){const text=`${domainId??""} ${title}`.toLowerCase();if(/phone|iphone|smartphone|celular|mobile/.test(text))return "Smartphones";if(/computer|notebook|laptop|tablet/.test(text))return "Computers";if(/tv|camera|headphone|speaker|electronics|console/.test(text))return "Electronics";if(/shirt|shoe|fashion|clothing|dress|bag|watch|jewel/.test(text))return "Fashion";if(/furniture|home|garden|kitchen|appliance/.test(text))return "Home";if(/sport|fitness|bicycle/.test(text))return "Sports";if(/car|motor|vehicle|tire/.test(text))return "Vehicles";if(/book|literature/.test(text))return "Books";if(/toy|game/.test(text))return "Toys";return "Electronics";}

export function normalizeCatalog(source:Source,records:Product[]):Product[]{const metadata=sourceMetadata[source];const deduplicated=new Map<string,Product>();for(const record of records){const name=String(record.name??"").trim();if(!name)continue;const key=`${name.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}|${String(record.brand??"").toLowerCase().trim()}|${String(record.category??"").toLowerCase().trim()}`;const safe=(value:unknown,fallback=0)=>{const number=Number(value);return Number.isFinite(number)&&number>=0?number:fallback};const category=String(record.category||"Other").trim()||"Other";const brand=String(record.brand||"Unknown brand").trim()||"Unknown brand";const tags=[...new Set((record.tags??[]).map(tag=>String(tag).trim().toLowerCase()).filter(Boolean))];const normalized:Product={id:Number.isFinite(record.id)?record.id:0,name,brand,category,tags,price:safe(record.price),rating:Math.min(10,safe(record.rating)),stock:safe(record.stock),reviews:safe(record.reviews),discount:Math.min(100,safe(record.discount)),image:record.image,source,measureLabel:metadata.measureLabel,currency:metadata.currency,completeness:0,qualityScore:0};const fields=[name,brand!=="Unknown brand",category!=="Other",normalized.price>0,normalized.rating>0,normalized.stock>0,normalized.reviews>0,Boolean(normalized.image),tags.length>0];normalized.completeness=Math.round(fields.filter(Boolean).length/fields.length*100);normalized.qualityScore=Math.round(normalized.completeness*0.8+(tags.length?10:0)+(normalized.image?10:0));if(productSchema.safeParse(normalized).success&&!deduplicated.has(key))deduplicated.set(key,normalized);}return [...deduplicated.values()].slice(0,100);}

const adapters:Record<Source,(query:string,options:FetchOptions)=>Promise<Product[]>> = {
  dummy:async(query,options)=>{const category=options.category!=="All categories"?`/category/${encodeURIComponent(options.category)}`:"/search";const params=category=== "/search"?`?q=${encodeURIComponent(query)}&limit=${options.limit}&sortBy=rating&order=desc`:`?limit=${options.limit}&sortBy=rating&order=desc`;const data=await(await fetchWithTimeout(`https://dummyjson.com/products${category}${params}`)).json();return(data.products??[]).map((p:any)=>({id:p.id,name:p.title,brand:p.brand||"Unbranded",category:p.category,tags:[...new Set([p.category,p.brand,...(p.tags??[])].filter(Boolean).map((tag:string)=>tag.toLowerCase()))],price:Number(p.price)||0,rating:Number(p.rating)||0,stock:Number(p.stock)||0,reviews:Number(p.reviews?.length??p.reviews)||0,discount:Number(p.discountPercentage)||0,image:p.thumbnail}))},
  fake:async(query,options)=>{const category=options.category!=="All categories"?`/category/${encodeURIComponent(options.category)}`:"";const data=await(await fetchWithTimeout(`https://fakestoreapi.com/products${category}`)).json();const needle=query.trim().toLowerCase();return(data as any[]).filter(p=>!needle||`${p.title} ${p.category} ${p.description}`.toLowerCase().includes(needle)).slice(0,options.limit).map(p=>({id:p.id,name:p.title,brand:p.category,category:p.category,tags:[p.category,p.category.startsWith("women")?"women":p.category.startsWith("men")?"men":p.category,p.category.includes("jewel")?"jewelry":""].filter(Boolean),price:Number(p.price)||0,rating:Number(p.rating?.rate)||0,stock:p.rating?.count?Math.round(p.rating.count/8):0,reviews:Number(p.rating?.count)||0,discount:0,image:p.image}))},
  mercadolibre:async(query,options)=>{const data=await(await fetchWithTimeout(`https://api.mercadolibre.com/sites/MLB/search?q=${encodeURIComponent(query)}&limit=${options.limit}`)).json();return(data.results??[]).map((p:any)=>({id:Number(String(p.id).replace(/\D/g,"").slice(-8))||p.id?.length,name:p.title,brand:p.seller?.nickname||p.domain_id?.replace("MLB-","")||"Marketplace seller",category:mercadoCategory(p.domain_id,p.title),tags:[...new Set([p.category_id,p.domain_id?.replace(/^MLB-/,""),p.attributes?.[0]?.value_name,p.condition,p.shipping?.free_shipping?"free-shipping":null].filter(Boolean).map((tag:string)=>tag.toLowerCase().replace(/[_-]+/g," ").trim()))],price:Number(p.price)||0,rating:p.seller?.seller_reputation?.level_id?4:0,stock:Number(p.available_quantity)||0,reviews:Number(p.sold_quantity)||0,discount:Number(p.original_price&&p.price?((p.original_price-p.price)/p.original_price)*100:0),image:p.thumbnail})).filter((p:Product)=>options.category=== "All categories"||p.category===options.category)},
  platzi:async(query,options)=>{const data=await(await fetchWithTimeout(`https://api.escuelajs.co/api/v1/products?offset=0&limit=200`)).json();const needle=query.trim().toLowerCase();return(data as any[]).filter(p=>(!needle||`${p.title} ${p.category?.name} ${p.description}`.toLowerCase().includes(needle))&&(options.category=== "All categories"||p.category?.name===options.category)).map(p=>({id:Number(p.id)||0,name:p.title||"Unnamed product",brand:p.category?.name||"Marketplace seller",category:p.category?.name||"Miscellaneous",tags:[p.category?.name,"marketplace","escuelajs"].filter(Boolean).map((tag:string)=>tag.toLowerCase()),price:Number(p.price)||0,rating:4.2,stock:20,reviews:0,discount:0,image:p.images?.find((image:string)=>/^https?:/.test(image))||p.category?.image})).slice(0,options.limit)},
  coingecko:async(query,options)=>{const categoryMap:Record<string,string>={"Layer 1":"layer-1","DeFi":"decentralized-finance-defi","Meme":"meme-token","Stablecoins":"stablecoins","NFT":"non-fungible-tokens-nft","Exchange":"exchange-based-tokens","Gaming":"gaming","Privacy":"privacy-coins"};const category=categoryMap[options.category]?`&category=${categoryMap[options.category]}`:"";const data=await(await fetchWithTimeout(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false${category}`)).json();const needle=query.trim().toLowerCase();return(data as any[]).filter(p=>!needle||`${p.name} ${p.symbol}`.toLowerCase().includes(needle)).map(p=>({id:String(p.id).split("").reduce((sum,char)=>sum+char.charCodeAt(0),0),name:p.name,brand:p.symbol?.toUpperCase()||"Crypto",category:options.category=== "All categories"?"Crypto Assets":options.category,tags:[p.symbol?.toLowerCase(),"crypto","token","blockchain"].filter(Boolean),price:Number(p.current_price)||0,rating:p.market_cap_rank<=10?5:p.market_cap_rank<=50?4.5:p.market_cap_rank<=100?4:p.market_cap_rank<=500?3.5:3,stock:Math.round((Number(p.circulating_supply)||0)/1000000),reviews:Number(p.market_cap)||0,discount:Number(p.atl_change_percentage)>0?Math.min(50,Math.round(Number(p.atl_change_percentage)/10)):0,image:p.image})).slice(0,options.limit)},
  makeup:async(query,options)=>{const map:Record<string,string>={Lipstick:"lipstick",Foundation:"foundation",Mascara:"mascara",Blush:"blush",Eyeshadow:"eyeshadow",Bronzer:"bronzer",Eyeliner:"eyeliner"};const category=options.category!== "All categories"&&map[options.category]?`&product_type=${encodeURIComponent(map[options.category])}`:"";const data=await(await fetchWithTimeout(`https://makeup-api.herokuapp.com/api/v1/products.json?${category.replace(/^&/,"")}`)).json();const needle=query.trim().toLowerCase();return(data as any[]).filter(p=>!needle||`${p.name} ${p.brand} ${p.product_type}`.toLowerCase().includes(needle)).slice(0,options.limit).map((p,i)=>({id:Number(p.id)||i+1,name:p.name||"Unnamed beauty product",brand:p.brand||"Unknown brand",category:humanize(p.product_type||"Beauty"),tags:[p.brand,p.category,p.product_type,...(p.tag_list??[])].filter(Boolean).map((tag:string)=>String(tag).toLowerCase()),price:Number(p.price)||0,rating:Number(p.rating)||4.2,stock:p.stock?Number(p.stock):25,reviews:0,discount:0,image:p.image_link}))},
  openlibrary:async(query,options)=>{const subject=options.category!== "All categories"?`&subject=${encodeURIComponent(options.category)}`:"";const data=await(await fetchWithTimeout(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${options.limit}${subject}&fields=key,title,author_name,first_publish_year,ratings_average,ratings_count,cover_i,subject`)).json();const terms=query.toLowerCase().split(/[^a-z0-9]+/).filter(term=>term.length>1);return(data.docs??[]).filter((p:any)=>{if(!terms.length)return true;const haystack=`${p.title??""} ${p.author_name?.join(" ")??""} ${p.subject?.join(" ")??""}`.toLowerCase();return terms.every((term:string)=>haystack.includes(term));}).map((p:any,i:number)=>({id:i+1,name:p.title||"Untitled",brand:p.author_name?.[0]||"Unknown author",category:options.category!=="All categories"?options.category:humanize(p.subject?.[0]||"Books"),tags:(p.subject??[]).slice(0,8).map((tag:string)=>tag.replace(/_/g," ").toLowerCase()),price:p.first_publish_year?Number(p.first_publish_year):0,rating:Number(p.ratings_average)||0,stock:p.ratings_count?Math.round(Number(p.ratings_count)/10):0,reviews:Number(p.ratings_count)||0,discount:0,image:p.cover_i?`https://covers.openlibrary.org/b/id/${p.cover_i}-M.jpg`:undefined})).slice(0,options.limit)},
  openfood:async(query,options)=>{const category=options.category!== "All categories"?`&tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(options.category)}`:"";const data=await(await fetchWithTimeout(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${options.limit}${category}`)).json();return(data.products??[]).map((p:any,i:number)=>{const grade=String(p.nutriscore_grade||"unknown");const score=({a:9.2,b:8.1,c:7,d:5.8,e:4.2} as Record<string,number>)[grade]??6.5;return{id:p.code?Number(String(p.code).replace(/\D/g,"").slice(-8))||i:i,name:p.product_name||p.generic_name||"Unnamed product",brand:p.brands||"Unknown brand",category:options.category!=="All categories"?options.category:humanize((p.categories_tags??[]).filter((tag:string)=>/^en:/i.test(tag)).at(-1)||p.categories_tags?.[0]||p.categories||"Food"),tags:[...new Set([...(p.categories_tags??[]),...(p.labels_tags??[])].slice(0,12).map((tag:string)=>tag.replace(/^en:/,"").replace(/[_-]+/g," ").toLowerCase()))],price:Number(p.product_quantity)||0,rating:score,stock:p.nova_groups?Number(p.nova_groups):0,reviews:Number(p.unique_scans_n)||0,discount:p.ecoscore_grade?({a:20,b:15,c:10,d:5,e:0} as Record<string,number>)[String(p.ecoscore_grade)[0]]??0:0,image:p.image_small_url}})}
};

export function catalogCacheKey(source:Source,query:string,category:string,limit:number){return `${source}|${query.trim().toLowerCase()}|${category}|${limit}`;}
const inFlightRequests=new Map<string,Promise<Product[]>>();
export function fetchCatalog(source:Source,query:string,options:FetchOptions){const key=catalogCacheKey(source,query,options.category,options.limit);const existing=inFlightRequests.get(key);if(existing)return existing;const request=adapters[source](query,options).then(records=>normalizeCatalog(source,records)).finally(()=>{if(inFlightRequests.get(key)===request)inFlightRequests.delete(key)});inFlightRequests.set(key,request);return request;}
export function clearCatalogRequest(key:string){inFlightRequests.delete(key);}

export function getFallback(source:Source,query:string):Product[]{const fallbacks:Record<Source,Product[]>={dummy:[{id:1,name:"iPhone 15 Pro",brand:"Apple",category:"smartphones",price:999,rating:4.7,stock:42,reviews:128,discount:8},{id:2,name:"Galaxy S24 Ultra",brand:"Samsung",category:"smartphones",price:1199,rating:4.6,stock:35,reviews:96,discount:5}],fake:[{id:1,name:"Fjallraven — Foldsack Backpack",brand:"men's clothing",category:"men's clothing",price:109.95,rating:3.9,stock:150,reviews:1200,discount:0},{id:2,name:"Slim Fit Cotton T-Shirt",brand:"men's clothing",category:"men's clothing",price:22.3,rating:4.1,stock:175,reviews:1400,discount:0}],mercadolibre:[{id:1,name:"Apple iPhone 15",brand:"Apple seller",category:"Smartphones",price:899,rating:4.8,stock:24,reviews:340,discount:7},{id:2,name:"Samsung Galaxy S24",brand:"Samsung seller",category:"Smartphones",price:799,rating:4.7,stock:31,reviews:220,discount:10}],platzi:[{id:1,name:"Classic Cotton Shirt",brand:"Clothes",category:"Clothes",price:42,rating:4.2,stock:55,reviews:126,discount:0},{id:2,name:"Wireless Headphones",brand:"Electronics",category:"Electronics",price:120,rating:4.6,stock:68,reviews:360,discount:0}],openlibrary:[{id:1,name:"Clean Code",brand:"Robert C. Martin",category:"Computer Programming",price:2008,rating:4.6,stock:280,reviews:2800,discount:0},{id:2,name:"Design Patterns",brand:"Erich Gamma",category:"Software Engineering",price:1994,rating:4.5,stock:190,reviews:1900,discount:0}],openfood:[{id:1,name:"Organic cereal",brand:"Natural Foods",category:"Breakfast Cereals",price:500,rating:8.9,stock:1,reviews:412,discount:20},{id:2,name:"Vegetable soup",brand:"Fresh Pantry",category:"Soups",price:400,rating:7.6,stock:2,reviews:286,discount:15}],coingecko:[{id:1,name:"Bitcoin",brand:"BTC",category:"Crypto Assets",price:97000,rating:5,stock:19800000,reviews:1900000000000,discount:0},{id:2,name:"Ethereum",brand:"ETH",category:"Crypto Assets",price:3400,rating:4.5,stock:120000000,reviews:400000000000,discount:0}],makeup:[{id:1,name:"Matte Lipstick",brand:"Maybelline",category:"Lipstick",price:8.99,rating:4.6,stock:25,reviews:0,discount:0},{id:2,name:"Fit Me Foundation",brand:"Maybelline",category:"Foundation",price:7.99,rating:4.5,stock:25,reviews:0,discount:0}]};const normalized=fallbacks[source].map(p=>({...p,tags:[...new Set([p.category,p.brand,...(p.tags??[])].filter(Boolean).map(tag=>String(tag).toLowerCase()))]}));const needle=query.trim().toLowerCase();if(!needle)return normalizeCatalog(source,normalized);const matched=normalized.filter(p=>`${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(needle));return normalizeCatalog(source,matched.length?matched:normalized);}
=======

export type Product = {
  id: number;
  name: string;
  brand: string;
  category: string;
  tags?: string[];
  price: number;
  rating: number;
  stock: number;
  reviews: number;
  discount: number;
  image?: string;
  source?: Source;
  measureLabel?: string;
  currency?: "USD" | "NONE";
  completeness?: number;
  qualityScore?: number;
};

const productSchema = z.object({
  id: z.number().finite().nonnegative(),
  name: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  category: z.string().trim().min(1),
  tags: z.array(z.string()).optional(),
  price: z.number().finite().nonnegative(),
  rating: z.number().finite().min(0).max(10),
  stock: z.number().finite().nonnegative(),
  reviews: z.number().finite().nonnegative(),
  discount: z.number().finite().min(0).max(100),
  image: z.string().optional(),
  source: z.enum(["dummy", "fake", "mercadolibre", "platzi", "openlibrary", "openfood", "coingecko", "makeup"]),
  measureLabel: z.string(),
  currency: z.enum(["USD", "NONE"]),
  completeness: z.number().min(0).max(100),
  qualityScore: z.number().min(0).max(100),
});

export type FetchOptions = { category: string; limit: number };

export const sources = {
  dummy: { label: "DummyJSON", short: "DJ", hint: "Marketplace catalog" },
  fake: { label: "Fake Store", short: "FS", hint: "Retail products" },
  mercadolibre: { label: "Mercado Libre", short: "ML", hint: "Latin American marketplace" },
  platzi: { label: "Platzi Store", short: "PS", hint: "Demo marketplace catalog" },
  openlibrary: { label: "Open Library", short: "OL", hint: "Books marketplace catalog" },
  openfood: { label: "Open Food Facts", short: "OFF", hint: "Food catalog" },
  coingecko: { label: "CoinGecko", short: "CG", hint: "Crypto asset marketplace" },
  makeup: { label: "Makeup API", short: "MU", hint: "Beauty product catalog" },
} as const;

export const sourceTaxonomy: Record<Source, { categories: string[]; tags: string[] }> = {
  dummy: { categories: ["smartphones", "laptops", "fragrances", "skincare", "groceries", "home-decoration", "furniture", "tops", "womens-dresses", "womens-shoes", "mens-shirts", "mens-shoes", "mens-watches", "womens-watches", "womens-bags", "womens-jewellery", "sunglasses", "automotive", "motorcycle", "lighting"], tags: ["apple", "samsung", "laptop", "phone", "beauty", "food", "fashion", "furniture", "electronics", "accessories"] },
  fake: { categories: ["electronics", "jewelery", "men's clothing", "women's clothing"], tags: ["men", "women", "clothing", "electronics", "jewelry", "jewelery", "accessories", "bags", "shirts", "jackets"] },
  mercadolibre: { categories: ["Smartphones", "Computers", "Electronics", "Fashion", "Home", "Sports", "Vehicles", "Books", "Toys"], tags: ["new", "used", "free-shipping", "seller", "official-store", "discounted"] },
  platzi: { categories: ["Clothes", "Electronics", "Furniture", "Shoes", "Miscellaneous"], tags: ["clothes", "electronics", "furniture", "shoes", "sale"] },
  openlibrary: { categories: ["Fiction", "Science fiction", "Fantasy", "Biography", "History", "Computer programming", "Romance", "Mystery", "Poetry", "Philosophy", "Self-help"], tags: ["classic", "children", "nonfiction", "education", "science", "biography", "history", "novel", "poetry", "technology"] },
  openfood: { categories: ["Beverages", "Breakfast cereals", "Bread", "Cheeses", "Chocolate", "Dairy", "Desserts", "Fruits", "Pasta", "Snacks", "Soups", "Vegetables"], tags: ["organic", "vegan", "vegetarian", "gluten-free", "dairy-free", "fair-trade", "no-added-sugar", "high-protein", "nut-free"] },
  coingecko: { categories: ["Layer 1", "DeFi", "Meme", "Stablecoins", "NFT", "Exchange", "Gaming", "Privacy"], tags: ["crypto", "token", "coin", "blockchain", "defi", "stablecoin", "meme", "nft"] },
  makeup: { categories: ["Lipstick", "Foundation", "Eyeliners", "Mascara", "Blush", "Eyeshadow", "Bronzer", "Eyeliner"], tags: ["maybelline", "l'oreal", "revlon", "nyx", "organic", "natural", "vegan", "gluten-free", "cruelty-free"] },
};

export const sourceMetadata: Record<Source, { measureLabel: string; currency: "USD" | "NONE"; healthLabel: string }> = {
  dummy: { measureLabel: "Price", currency: "USD", healthLabel: "Marketplace" },
  fake: { measureLabel: "Price", currency: "USD", healthLabel: "Retail" },
  mercadolibre: { measureLabel: "Price", currency: "USD", healthLabel: "Marketplace" },
  platzi: { measureLabel: "Price", currency: "USD", healthLabel: "Demo marketplace" },
  openlibrary: { measureLabel: "Publication year", currency: "NONE", healthLabel: "Library" },
  openfood: { measureLabel: "Package quantity", currency: "NONE", healthLabel: "Food catalog" },
  coingecko: { measureLabel: "Market price", currency: "USD", healthLabel: "Crypto market" },
  makeup: { measureLabel: "Price", currency: "USD", healthLabel: "Beauty catalog" },
};

export function humanize(value: string) {
  return value.replace(/^(en|fr|es):/, "").replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).trim();
}

class CatalogCache {
  private entries = new Map<string, { value: Product[]; expiresAt: number }>();
  get(key: string): Product[] | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) { this.entries.delete(key); return undefined; }
    return entry.value;
  }
  set(key: string, value: Product[], ttlMs = 5 * 60 * 1000) {
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
  delete(key: string) { this.entries.delete(key); }
}
export const catalogCache = new CatalogCache();

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("The source took too long to respond");
    throw error;
  } finally { window.clearTimeout(timer); }
}

function mercadoCategory(domainId: string | undefined, title: string) {
  const text = `${domainId ?? ""} ${title}`.toLowerCase();
  if (/phone|iphone|smartphone|celular|mobile/.test(text)) return "Smartphones";
  if (/computer|notebook|laptop|tablet/.test(text)) return "Computers";
  if (/tv|camera|headphone|speaker|electronics|console/.test(text)) return "Electronics";
  if (/shirt|shoe|fashion|clothing|dress|bag|watch|jewel/.test(text)) return "Fashion";
  if (/furniture|home|garden|kitchen|appliance/.test(text)) return "Home";
  if (/sport|fitness|bicycle/.test(text)) return "Sports";
  if (/car|motor|vehicle|tire/.test(text)) return "Vehicles";
  if (/book|literature/.test(text)) return "Books";
  if (/toy|game/.test(text)) return "Toys";
  return "Electronics";
}

export function normalizeCatalog(source: Source, records: Product[]): Product[] {
  const metadata = sourceMetadata[source];
  const deduplicated = new Map<string, Product>();

  for (const record of records) {
    const name = String(record.name ?? "").trim();
    if (!name) continue;

    const nameKey = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const key = `${nameKey}|${String(record.brand ?? "").toLowerCase().trim()}|${String(record.category ?? "").toLowerCase().trim()}`;
    const safeNumber = (value: unknown, fallback = 0) => {
      const number = Number(value);
      return Number.isFinite(number) && number >= 0 ? number : fallback;
    };

    const category = String(record.category || "Other").trim() || "Other";
    const brand = String(record.brand || "Unknown brand").trim() || "Unknown brand";
    const tags = [...new Set((record.tags ?? []).map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))];
    const normalized: Product = {
      id: Number.isFinite(record.id) ? record.id : 0,
      name,
      brand,
      category,
      tags,
      price: safeNumber(record.price),
      rating: Math.min(10, safeNumber(record.rating)),
      stock: safeNumber(record.stock),
      reviews: safeNumber(record.reviews),
      discount: Math.min(100, safeNumber(record.discount)),
      image: record.image,
      source,
      measureLabel: metadata.measureLabel,
      currency: metadata.currency,
      completeness: 0,
      qualityScore: 0,
    };

    const completenessFields = [name, brand !== "Unknown brand", category !== "Other", normalized.price > 0, normalized.rating > 0, normalized.stock > 0, normalized.reviews > 0, Boolean(normalized.image), tags.length > 0];
    normalized.completeness = Math.round((completenessFields.filter(Boolean).length / completenessFields.length) * 100);
    normalized.qualityScore = Math.round(normalized.completeness * 0.8 + (tags.length ? 10 : 0) + (normalized.image ? 10 : 0));

    const result = productSchema.safeParse(normalized);
    if (!result.success) continue;

    if (!deduplicated.has(key)) deduplicated.set(key, normalized);
  }

  return [...deduplicated.values()].slice(0, 100);
}

const adapters: Record<Source, (query: string, options: FetchOptions) => Promise<Product[]>> = {
  dummy: async (query, options) => {
    const category = options.category !== "All categories" ? `/category/${encodeURIComponent(options.category)}` : "/search";
    const params = category === "/search" ? `?q=${encodeURIComponent(query)}&limit=${options.limit}&sortBy=rating&order=desc` : `?limit=${options.limit}&sortBy=rating&order=desc`;
    const data = await (await fetchWithTimeout(`https://dummyjson.com/products${category}${params}`)).json();
    return (data.products ?? []).map((p: any) => ({ id: p.id, name: p.title, brand: p.brand || "Unbranded", category: p.category, tags: [...new Set([p.category, p.brand, ...(p.tags ?? [])].filter(Boolean).map((tag: string) => tag.toLowerCase()))], price: Number(p.price) || 0, rating: Number(p.rating) || 0, stock: Number(p.stock) || 0, reviews: Number(p.reviews?.length ?? p.reviews) || 0, discount: Number(p.discountPercentage) || 0, image: p.thumbnail }));
  },
  fake: async (query, options) => {
    const category = options.category !== "All categories" ? `/category/${encodeURIComponent(options.category)}` : "";
    const data = await (await fetchWithTimeout(`https://fakestoreapi.com/products${category}`)).json();
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => !needle || `${p.title} ${p.category} ${p.description}`.toLowerCase().includes(needle)).slice(0, options.limit).map((p) => ({ id: p.id, name: p.title, brand: p.category, category: p.category, tags: [p.category, p.category.includes("men") ? "men" : p.category.includes("women") ? "women" : p.category, p.category.includes("jewel") ? "jewelry" : ""].filter(Boolean), price: Number(p.price) || 0, rating: Number(p.rating?.rate) || 0, stock: p.rating?.count ? Math.round(p.rating.count / 8) : 0, reviews: Number(p.rating?.count) || 0, discount: 0, image: p.image }));
  },
  mercadolibre: async (query, options) => {
    const data = await (await fetchWithTimeout(`https://api.mercadolibre.com/sites/MLB/search?q=${encodeURIComponent(query)}&limit=${options.limit}`)).json();
    return (data.results ?? []).map((p: any) => ({ id: Number(String(p.id).replace(/\D/g, "").slice(-8)) || p.id?.length, name: p.title, brand: p.seller?.nickname || p.domain_id?.replace("MLB-", "") || "Marketplace seller", category: mercadoCategory(p.domain_id, p.title), tags: [...new Set([p.category_id, p.domain_id?.replace(/^MLB-/, ""), p.attributes?.[0]?.value_name, p.condition, p.shipping?.free_shipping ? "free-shipping" : null].filter(Boolean).map((tag: string) => tag.toLowerCase().replace(/[_-]+/g, " ").trim()))], price: Number(p.price) || 0, rating: p.seller?.seller_reputation?.level_id ? 4 : 0, stock: Number(p.available_quantity) || 0, reviews: Number(p.sold_quantity) || 0, discount: Number(p.original_price && p.price ? ((p.original_price - p.price) / p.original_price) * 100 : 0), image: p.thumbnail })).filter((p: Product) => options.category === "All categories" || p.category === options.category);
  },
  platzi: async (query, options) => {
    const data = await (await fetchWithTimeout(`https://api.escuelajs.co/api/v1/products?offset=0&limit=${options.limit}`)).json();
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => (!needle || `${p.title} ${p.category?.name} ${p.description}`.toLowerCase().includes(needle)) && (options.category === "All categories" || p.category?.name === options.category)).map((p) => ({ id: Number(p.id) || 0, name: p.title || "Unnamed product", brand: p.category?.name || "Marketplace seller", category: p.category?.name || "Miscellaneous", tags: [p.category?.name, "marketplace", "escuelajs"].filter(Boolean).map((tag: string) => tag.toLowerCase()), price: Number(p.price) || 0, rating: 4.2, stock: 20, reviews: 0, discount: 0, image: p.images?.find((image: string) => /^https?:/.test(image)) || p.category?.image }));
  },
  coingecko: async (query, options) => {
    const categoryMap: Record<string, string> = { "Layer 1": "layer-1", "DeFi": "decentralized-finance-defi", "Meme": "meme-token", "Stablecoins": "stablecoins", "NFT": "non-fungible-tokens-nft", "Exchange": "exchange-based-tokens", "Gaming": "gaming", "Privacy": "privacy-coins" };
    const category = categoryMap[options.category] ? `&category=${categoryMap[options.category]}` : "";
    const data = await (await fetchWithTimeout(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${options.limit}&page=1&sparkline=false${category}`)).json();
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => !needle || `${p.name} ${p.symbol}`.toLowerCase().includes(needle)).map((p) => ({ id: String(p.id).split("").reduce((sum, char) => sum + char.charCodeAt(0), 0), name: p.name, brand: p.symbol?.toUpperCase() || "Crypto", category: options.category === "All categories" ? "Crypto Assets" : options.category, tags: [p.symbol?.toLowerCase(), "crypto", "token", "blockchain"].filter(Boolean), price: Number(p.current_price) || 0, rating: p.market_cap_rank <= 10 ? 5 : p.market_cap_rank <= 50 ? 4.5 : p.market_cap_rank <= 100 ? 4 : p.market_cap_rank <= 500 ? 3.5 : 3, stock: Math.round((Number(p.circulating_supply) || 0) / 1_000_000), reviews: Number(p.market_cap) || 0, discount: Number(p.atl_change_percentage) > 0 ? Math.min(50, Math.round(Number(p.atl_change_percentage) / 10)) : 0, image: p.image }));
  },
  makeup: async (query, options) => {
    const makeupCategoryMap: Record<string, string> = { Lipstick: "lipstick", Foundation: "foundation", Eyeliners: "eyeliner", Mascara: "mascara", Blush: "blush", Eyeshadow: "eyeshadow", Bronzer: "bronzer", Eyeliner: "eyeliner" };
    const category = options.category !== "All categories" && makeupCategoryMap[options.category] ? `&product_type=${encodeURIComponent(makeupCategoryMap[options.category])}` : "";
    const data = await (await fetchWithTimeout(`https://makeup-api.herokuapp.com/api/v1/products.json?${category.replace(/^&/, "")}`)).json();
    const needle = query.trim().toLowerCase();
    return (data as any[]).filter((p) => !needle || `${p.name} ${p.brand} ${p.product_type}`.toLowerCase().includes(needle)).slice(0, options.limit).map((p, i) => ({ id: Number(p.id) || i + 1, name: p.name || "Unnamed beauty product", brand: p.brand || "Unknown brand", category: humanize(p.product_type || "Beauty"), tags: [p.brand, p.category, p.product_type, ...(p.tag_list ?? [])].filter(Boolean).map((tag: string) => String(tag).toLowerCase()), price: Number(p.price) || Number(p.price_sign ? p.price_sign : 0) || 0, rating: Number(p.rating) || 4.2, stock: p.stock ? Number(p.stock) : 25, reviews: 0, discount: p.price && p.price_sign ? 0 : 0, image: p.image_link }));
  },
  openlibrary: async (query, options) => {
    const subject = options.category !== "All categories" ? `&subject=${encodeURIComponent(options.category)}` : "";
    const data = await (await fetchWithTimeout(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${options.limit}${subject}&fields=key,title,author_name,first_publish_year,ratings_average,ratings_count,cover_i,subject`)).json();
    const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 1);
    return (data.docs ?? [])
      .filter((p: any) => {
        if (!terms.length) return true;
        const haystack = `${p.title ?? ""} ${p.author_name?.join(" ") ?? ""} ${p.subject?.join(" ") ?? ""}`.toLowerCase();
        return terms.every((term: string) => haystack.includes(term));
      })
      .map((p: any, i: number) => ({ id: i + 1, name: p.title || "Untitled", brand: p.author_name?.[0] || "Unknown author", category: humanize(p.subject?.[0] || "Books"), tags: (p.subject ?? []).slice(0, 8).map((tag: string) => tag.replace(/_/g, " ").toLowerCase()), price: p.first_publish_year ? Number(p.first_publish_year) : 0, rating: Number(p.ratings_average) || 0, stock: p.ratings_count ? Math.round(Number(p.ratings_count) / 10) : 0, reviews: Number(p.ratings_count) || 0, discount: 0, image: p.cover_i ? `https://covers.openlibrary.org/b/id/${p.cover_i}-M.jpg` : undefined }))
      .slice(0, options.limit);
  },
  openfood: async (query, options) => {
    const category = options.category !== "All categories" ? `&tagtype_0=categories&tag_contains_0=contains&tag_0=${encodeURIComponent(options.category)}` : "";
    const data = await (await fetchWithTimeout(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${options.limit}${category}`)).json();
    return (data.products ?? []).map((p: any, i: number) => { const grade = String(p.nutriscore_grade || "unknown"); const gradeScore = ({ a: 9.2, b: 8.1, c: 7, d: 5.8, e: 4.2 } as Record<string, number>)[grade] ?? 6.5; return { id: p.code ? Number(String(p.code).replace(/\D/g, "").slice(-8)) || i : i, name: p.product_name || p.generic_name || "Unnamed product", brand: p.brands || "Unknown brand", category: humanize((p.categories_tags ?? []).filter((tag: string) => /^en:/i.test(tag)).at(-1) || p.categories_tags?.[0] || p.categories || "Food"), tags: [...new Set([...(p.categories_tags ?? []), ...(p.labels_tags ?? [])].slice(0, 12).map((tag: string) => tag.replace(/^en:/, "").replace(/[_-]+/g, " ").toLowerCase()))], price: Number(p.product_quantity) || 0, rating: gradeScore, stock: p.nova_groups ? Number(p.nova_groups) : 0, reviews: Number(p.unique_scans_n) || 0, discount: p.ecoscore_grade ? ({ a: 20, b: 15, c: 10, d: 5, e: 0 } as Record<string, number>)[String(p.ecoscore_grade)[0]] ?? 0 : 0, image: p.image_small_url }; });
  },
};

export function catalogCacheKey(source: Source, query: string, category: string, limit: number) { return `${source}|${query.trim().toLowerCase()}|${category}|${limit}`; }

const inFlightRequests = new Map<string, Promise<Product[]>>();

export function fetchCatalog(source: Source, query: string, options: FetchOptions) {
  const key = catalogCacheKey(source, query, options.category, options.limit);
  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const request = adapters[source](query, options).then((records) => normalizeCatalog(source, records)).finally(() => {
    if (inFlightRequests.get(key) === request) inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, request);
  return request;
}

export function clearCatalogRequest(key: string) {
  inFlightRequests.delete(key);
}

export function getFallback(source: Source, query: string): Product[] {
  const fallbacks: Record<Source, Product[]> = {
    dummy: [{ id: 1, name: "iPhone 15 Pro", brand: "Apple", category: "smartphones", price: 999, rating: 4.7, stock: 42, reviews: 128, discount: 8 }, { id: 2, name: "Galaxy S24 Ultra", brand: "Samsung", category: "smartphones", price: 1199, rating: 4.6, stock: 35, reviews: 96, discount: 5 }],
    fake: [{ id: 1, name: "Fjallraven — Foldsack Backpack", brand: "men's clothing", category: "men's clothing", price: 109.95, rating: 3.9, stock: 150, reviews: 1200, discount: 0 }, { id: 2, name: "Slim Fit Cotton T-Shirt", brand: "men's clothing", category: "men's clothing", price: 22.3, rating: 4.1, stock: 175, reviews: 1400, discount: 0 }],
    mercadolibre: [{ id: 1, name: "Apple iPhone 15", brand: "Apple seller", category: "Smartphones", price: 899, rating: 4.8, stock: 24, reviews: 340, discount: 7 }, { id: 2, name: "Samsung Galaxy S24", brand: "Samsung seller", category: "Smartphones", price: 799, rating: 4.7, stock: 31, reviews: 220, discount: 10 }],
    platzi: [{ id: 1, name: "Classic Cotton Shirt", brand: "Clothes", category: "Clothes", price: 42, rating: 4.2, stock: 55, reviews: 126, discount: 0 }, { id: 2, name: "Wireless Headphones", brand: "Electronics", category: "Electronics", price: 120, rating: 4.6, stock: 68, reviews: 360, discount: 0 }],
    openlibrary: [{ id: 1, name: "Clean Code", brand: "Robert C. Martin", category: "Computer Programming", price: 2008, rating: 4.6, stock: 280, reviews: 2800, discount: 0 }, { id: 2, name: "Design Patterns", brand: "Erich Gamma", category: "Software Engineering", price: 1994, rating: 4.5, stock: 190, reviews: 1900, discount: 0 }],
    openfood: [{ id: 1, name: "Organic cereal", brand: "Natural Foods", category: "Breakfast Cereals", price: 500, rating: 8.9, stock: 1, reviews: 412, discount: 20 }, { id: 2, name: "Vegetable soup", brand: "Fresh Pantry", category: "Soups", price: 400, rating: 7.6, stock: 2, reviews: 286, discount: 15 }],
    coingecko: [{ id: 1, name: "Bitcoin", brand: "BTC", category: "Crypto Assets", price: 97000, rating: 5, stock: 19_800_000 / 1_000_000, reviews: 1_900_000_000_000, discount: 0 }, { id: 2, name: "Ethereum", brand: "ETH", category: "Crypto Assets", price: 3400, rating: 4.5, stock: 120_000_000 / 1_000_000, reviews: 400_000_000_000, discount: 0 }],
    makeup: [{ id: 1, name: "Matte Lipstick", brand: "Maybelline", category: "Lipstick", price: 8.99, rating: 4.6, stock: 25, reviews: 0, discount: 0 }, { id: 2, name: "Fit Me Foundation", brand: "Maybelline", category: "Foundation", price: 7.99, rating: 4.5, stock: 25, reviews: 0, discount: 0 }],
  };
  const normalized = fallbacks[source].map((p) => ({ ...p, tags: [...new Set([p.category, p.brand, ...(p.tags ?? [])].filter(Boolean).map((tag) => String(tag).toLowerCase()))] }));
  const needle = query.trim().toLowerCase();
  if (!needle) return normalized;
  const matched = normalized.filter((p) => `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(needle));
  const selected = matched.length ? matched : normalized;
  return normalizeCatalog(source, selected);
}
>>>>>>> 93853dd (Add BI dashboard marketplace analytics app)

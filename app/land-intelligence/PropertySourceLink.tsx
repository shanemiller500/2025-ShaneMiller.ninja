"use client";
import { useState } from "react";
import { ExternalLink, Landmark } from "lucide-react";
import Image from "next/image";

// Provider-owned assets, not a third-party logo API. HUD's image is linked by hudhomestore.gov.
const BRANDS = [
  { host: "zillow.com", name: "Zillow", image: "https://www.zillow.com/favicon.ico", tone: "zillow" },
  { host: "realtor.com", name: "Realtor.com", image: "https://www.realtor.com/favicon.ico", tone: "realtor" },
  { host: "redfin.com", name: "Redfin", image: "https://www.redfin.com/favicon.ico", tone: "redfin" },
  { host: "hudhomestore.gov", name: "HUD Home Store", image: "https://res.cloudinary.com/yardi/image/upload/q_auto,f_auto,c_limit,w_576/hhs/themes/hudhomestore/images/hud-logo.png", tone: "hud" },
] as const;

export function SourceBrandMark({ url }: { url: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const hostname = new URL(url).hostname;
  const brand = BRANDS.find((item) => hostname === item.host || hostname === `www.${item.host}`);
  return <span className="li-source-logo" aria-hidden="true">{brand ? !imageFailed ? <Image src={brand.image} alt="" width={32} height={32} unoptimized onError={() => setImageFailed(true)} referrerPolicy="no-referrer" /> : <span className="li-source-wordmark">{brand.name}</span> : <Landmark className="h-5 w-5" />}</span>;
}

export function PropertySourceLink({ label, url }: { label: string; url: string }) {
  const hostname = new URL(url).hostname;
  const brand = BRANDS.find((item) => hostname === item.host || hostname === `www.${item.host}`);
  return <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={`li-source-card ${brand ? `li-source-${brand.tone}` : ""}`}>
    <SourceBrandMark url={url} />
    <span className="li-source-copy"><strong>{brand?.name ?? "Official county source"}</strong><span>{label.replace(/^(Zillow|Realtor\.com|Redfin|HUD Home Store):\s*/i, "")}</span><small>{hostname} - Opens in a new tab</small></span>
    <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
  </a>;
}

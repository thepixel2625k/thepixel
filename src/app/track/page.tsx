"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, PackageCheck } from "lucide-react";

const stages = ["Order Received","Order Confirmed","Payment Verified","Processing","Ready for Pickup","Dispatched","Out for Delivery","Delivered"];

type TrackResponse = {
  error?: string;
  order?: {
    id: string;
    order_status: string;
  };
};

export default function TrackPage() {
  const [orderId,setOrderId]=useState("");
  const [mobile,setMobile]=useState("");
  const [result,setResult]=useState<TrackResponse | null>(null);
  const [error,setError]=useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setResult(null);
    const response=await fetch("/api/track",{method:"POST",headers:{ "Content-Type":"application/json"},body:JSON.stringify({orderId,mobile})});
    const data = await response.json() as TrackResponse;
    if(!response.ok){setError(data.error||"No matching order found.");return;}
    setResult(data);
  }
  const status=result?.order?.order_status || "";
  const stageIndex=stages.indexOf(status);
  return <main className="track-page"><header className="nav"><Link className="brand" href="/">thepixel<span>.</span></Link><Link href="/" className="text-button">Back home</Link></header><section className="track-card"><span className="eyebrow">Track your order</span><h1>Follow every<br/><em>little step.</em></h1><form onSubmit={submit}><input placeholder="Order ID" value={orderId} onChange={e=>setOrderId(e.target.value)} required /><input placeholder="Registered mobile number" value={mobile} onChange={e=>setMobile(e.target.value)} required /><button>Track order <ArrowRight size={16}/></button></form>{error&&<p className="track-error">{error}</p>}{result?.order&&<div className="track-result"><div className="track-heading"><PackageCheck/><div><strong>{result.order.order_status}</strong><small>{result.order.id}</small></div></div><div className="progress">{stages.map((stage,index)=><div key={stage} className={index<=stageIndex?"done":""}><span>{index+1}</span><small>{stage}</small></div>)}</div></div>}</section></main>;
}

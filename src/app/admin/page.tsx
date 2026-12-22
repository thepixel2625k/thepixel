"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type Order = {
  id: string;
  name?: string;
  mobile?: string;
  quantity?: number;
  delivery_method?: string;
  photograph_count?: number;
  payment_status?: string;
  order_status?: string;
};

export default function AdminPage() {
  const [orders,setOrders]=useState<Order[]>([]);
  const [settings,setSettings]=useState<Record<string,string>>({});
  const [query,setQuery]=useState("");
  useEffect(()=>{fetch("/api/orders").then(r=>r.json()).then((data: Order[])=>setOrders(data)).catch(()=>{});fetch("/api/settings").then(r=>r.json()).then(setSettings).catch(()=>{});},[]);
  async function save() { await fetch("/api/settings",{method:"PUT",headers:{ "Content-Type":"application/json"},body:JSON.stringify(settings)}); }
  async function update(id:string,body:Record<string,string>) {
    await fetch(`/api/orders/${id}`,{method:"PATCH",headers:{ "Content-Type":"application/json"},body:JSON.stringify(body)});
    setOrders(current=>current.map(o=>o.id===id ? {
      ...o,
      ...(body.status ? { order_status: body.status } : {}),
      ...(body.paymentStatus ? { payment_status: body.paymentStatus } : {}),
    } : o));
  }
  const filtered=orders.filter(o=>!query||o.id.toLowerCase().includes(query.toLowerCase())||o.name?.toLowerCase().includes(query.toLowerCase())||o.mobile?.includes(query));
  return <main className="admin-page"><header className="nav"><Link className="brand" href="/">thepixel<span>.</span></Link><strong>Admin Dashboard</strong></header><section className="admin-grid"><aside><h3>Overview</h3><div className="stat-grid"><div><strong>{orders.length}</strong><span>Total orders</span></div><div><strong>{orders.filter(o=>o.payment_status==="Pending").length}</strong><span>Pending payments</span></div><div><strong>{orders.reduce((sum,o)=>sum+Number(o.quantity||0),0)}</strong><span>Magnets ordered</span></div></div><h3>Business settings</h3>{Object.entries({regularPrice:"Regular price per magnet",offerPrice1:"Offer price · Buy 1",offerPrice2:"Offer price · Buy 2",offerPrice3:"Offer price · Buy 3",maxQuantity:"Maximum quantity",upiId:"UPI ID",businessPhone:"Business phone",pickupAddress:"Pickup address",pickupInstructions:"Pickup instructions",localDeliveryCharge:"Local delivery charge"}).map(([key,label])=> <label key={key}>{label}<input value={settings[key]||""} onChange={e=>setSettings({...settings,[key]:e.target.value})}/></label>) }<button className="save-button" onClick={save}>Save settings</button></aside><div className="orders-panel"><div className="orders-toolbar"><h3>Orders</h3><input placeholder="Search order, name or mobile" value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="orders-list">{filtered.map(order=><article key={order.id}><div><strong>{order.id}</strong><span>{order.name} · {order.mobile}</span></div><div><span>{order.quantity} magnets</span><span>{order.delivery_method}</span><span>{order.photograph_count} photos</span></div><select value={order.order_status||"Order Received"} onChange={e=>update(order.id,{status:e.target.value})}><option>Order Received</option><option>Order Confirmed</option><option>Payment Verified</option><option>Processing</option><option>Ready for Pickup</option><option>Dispatched</option><option>Out for Delivery</option><option>Delivered</option><option>Cancelled</option></select><select value={order.payment_status||"Pending"} onChange={e=>update(order.id,{paymentStatus:e.target.value})}><option>Pending</option><option>Submitted</option><option>Verified</option><option>Failed</option></select></article>)}</div></div></section></main>;
}

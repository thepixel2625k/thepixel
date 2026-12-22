import { notFound } from "next/navigation";
import Link from "next/link";

const policies: Record<string,{title:string;em:string;body:string[]}>={
  privacy:{title:"Privacy",em:"Policy.",body:["The Pixel collects customer name, mobile number, email address, delivery address and photographs only to process and fulfil orders.","Photographs are stored privately and are not made public.","Customer information is used for order communication and support. It is not sold or shared for unrelated marketing.","To request deletion or correction of order information, contact thepixel2625k@gmail.com."]},
  terms:{title:"Terms",em:"& Conditions.",body:["Orders are subject to confirmation and availability.","Personalized products should be reviewed for spelling and photograph quality before submission.","Delivery timings and courier charges are confirmed separately for applicable delivery methods.","UPI payment does not guarantee acceptance until the transaction is verified by The Pixel."]},
  cancellation:{title:"Cancellation",em:"& Refund.",body:["Please contact The Pixel promptly if you need to cancel or modify an order.","Personalized magnets may not be eligible for cancellation after production begins.","Refund eligibility for verified payments is reviewed individually by The Pixel.","Contact thepixel2625k@gmail.com or +91 6289961301 for cancellation requests."]},
};

export function generateStaticParams(){return [{policy:"privacy"},{policy:"terms"},{policy:"cancellation"}];}

export default async function PolicyPage({params}:{params:Promise<{policy:string}>}) {
  const {policy}=await params;
  const content=policies[policy];
  if(!content) notFound();
  return <main><header className="nav"><Link className="brand" href="/">thepixel<span>.</span></Link><Link href="/" className="text-button">Back home</Link></header><article className="policy-page"><h1>{content.title} <em>{content.em}</em></h1><section>{content.body.map(text=><p key={text}>{text}</p>)}</section></article></main>;
}

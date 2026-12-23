"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Script from "next/script";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import Link from "next/link";
import {
  ArrowRight, Camera, Check, Copy, Heart, Minus,
  Phone, Plus, ShieldCheck, ShoppingBag, Truck, Upload, X,
} from "lucide-react";
import { calculateOfferAmount, type OfferPrices } from "@/lib/pricing";

type Photo = { id: string; file: File; url: string };
type Review = {
  account?: string;
  name?: string;
  feedback: string;
  rating: number;
  created_at?: string;
};

type GoogleIdApi = {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
  }) => void;
  renderButton: (
    element: HTMLElement,
    options: {
      theme?: string;
      size?: string;
      text?: string;
      shape?: string;
    }
  ) => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdApi;
      };
    };
  }
}

const deliveryNames = {
  pickup: "Self Pickup",
  local: "Nearby / Adjoining Areas",
  agency: "Delivery Agency",
};

const seedReviews: Review[] = [
  { account: "riya_m", feedback: "The magnets are beautiful and the photographs came out perfectly. A lovely gift for my family.", rating: 5 },
  { account: "aarav.s", feedback: "Very neat finishing and fast service. The magnets look wonderful on our refrigerator.", rating: 5 },
  { account: "priya_d", feedback: "I ordered these for a special occasion and everyone loved them. The quality is excellent.", rating: 5 },
  { account: "soham_k", feedback: "Easy ordering, great packaging and beautiful results. I will definitely order again.", rating: 5 },
  { account: "megha.r", feedback: "The colours are vibrant and the magnets feel premium. A perfect way to keep memories close.", rating: 5 },
];

export default function Home() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [delivery, setDelivery] = useState<"pickup" | "local" | "agency">("pickup");
  const [localConfirmed, setLocalConfirmed] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [qr, setQr] = useState("");
  const [toast, setToast] = useState("");
  const [processing, setProcessing] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [customer, setCustomer] = useState({
    name: "", mobile: "", email: "", address: "",
  });
  const [transactionRef, setTransactionRef] = useState("");
  const [reviews, setReviews] = useState<Review[]>(seedReviews);
  const [feedback, setFeedback] = useState("");
  const [feedbackName, setFeedbackName] = useState("");
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackPopup, setFeedbackPopup] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleClientIdChecked, setGoogleClientIdChecked] = useState(false);
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [googleCredential, setGoogleCredential] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setSettings).catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/feedback")
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load reviews.");
        const data = await response.json() as {
          feedback: Array<{ name: string; rating: number; feedback: string; created_at: string }>;
        };
        setReviews([
          ...data.feedback.map((review) => ({
            name: review.name,
            feedback: review.feedback,
            rating: review.rating,
            created_at: review.created_at,
          })),
          ...seedReviews,
        ]);
      })
      .catch(() => notify("Unable to load customer reviews."));
  }, []);

  useEffect(() => {
    fetch("/api/google/client-id")
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load Google sign-in.");
        const data = await response.json() as { clientId?: string };
        setGoogleClientId(data.clientId || "");
      })
      .catch(() => setGoogleClientId(""))
      .finally(() => setGoogleClientIdChecked(true));
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleScriptReady) return;
    const googleId = window.google?.accounts?.id;
    const button = document.getElementById("google-signin");
    if (!googleId || !button) return;

    googleId.initialize({
      client_id: googleClientId,
      callback: ({ credential }) => {
        if (credential) setGoogleCredential(credential);
      },
    });
    button.replaceChildren();
    googleId.renderButton(button, {
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "pill",
    });
  }, [googleClientId, googleScriptReady]);

  const regularPrice = Number(settings.regularPrice || 0);
  const maxQuantity = Number(settings.maxQuantity || 100);
  const offerAmounts: OfferPrices = {
    1: Number(settings.offerPrice1 || 70),
    2: Number(settings.offerPrice2 || 130),
    3: Number(settings.offerPrice3 || 180),
  };
  const productAmount = calculateOfferAmount(quantity, offerAmounts);
  const unitPrice = quantity > 0 ? productAmount / quantity : regularPrice;
  const deliveryAmount =
    delivery === "local" ? Number(settings.localDeliveryCharge || 0) : 0;
  const finalAmount = productAmount + deliveryAmount;
  const offerTiers = [
    { quantity: 1, original: 90, price: offerAmounts[1], badge: "" },
    { quantity: 2, original: 150, price: offerAmounts[2], badge: "Best value" },
    { quantity: 3, original: 200, price: offerAmounts[3], badge: "Most popular" },
  ];

  useEffect(() => {
    if (!settings.upiId) return;
    const params = new URLSearchParams({
      pa: settings.upiId,
      pn: settings.businessName || "The Pixel",
      cu: "INR",
    });
    if (finalAmount > 0) params.set("am", finalAmount.toFixed(2));
    QRCode.toDataURL(`upi://pay?${params.toString()}`, {
      width: 240, margin: 1, color: { dark: "#2f2925", light: "#fffaf4" },
    }).then(setQr).catch(() => setQr(""));
  }, [settings, finalAmount]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  }

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const additions = Array.from(files).filter((file) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        notify("Please upload JPG, PNG or WEBP photographs.");
        return false;
      }
      if (file.size > 10 * 1024 * 1024) {
        notify("A photograph exceeds the 10 MB limit.");
        return false;
      }
      return true;
    });
    setPhotos((current) => [
      ...current,
      ...additions.map((file) => ({
        id: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
      })),
    ]);
    if (additions.length) notify("Photograph uploaded successfully!");
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      const photo = current.find((item) => item.id === id);
      if (photo) URL.revokeObjectURL(photo.url);
      return current.filter((item) => item.id !== id);
    });
    notify("Photograph removed.");
  }

  async function submitOrder() {
    if (!customer.name || !customer.mobile || !customer.email || !customer.address) {
      notify("Please complete all required customer details.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(customer.mobile.replace(/\D/g, "").slice(-10))) {
      notify("Please enter a valid mobile number.");
      return;
    }
    if (photos.length === 0) {
      notify("Please upload at least one photograph.");
      return;
    }
    if (delivery === "local" && !localConfirmed) {
      notify("Please confirm local delivery availability.");
      return;
    }
    setProcessing(true);
    notify("Processing Your Order...");
    const form = new FormData();
    Object.entries(customer).forEach(([key, value]) => form.set(key, value));
    form.set("quantity", String(quantity));
    form.set("deliveryMethod", delivery);
    form.set("localConfirmed", String(localConfirmed));
    form.set("instructions", instructions);
    form.set("transactionRef", transactionRef);
    form.set("idempotencyKey", orderId);
    photos.forEach((photo) => form.append("photographs", photo.file));
    try {
      const response = await fetch("/api/orders", { method: "POST", body: form });
      const responseText = await response.text();
      let data: { orderId?: string; error?: string };
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("The server returned an invalid response. Please try again.");
      }
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      if (!data.orderId) throw new Error("The server did not return an order ID.");
      setOrderId(data.orderId);
      document.getElementById("confirmation")?.scrollIntoView({ behavior: "smooth" });
      notify("Your order has been received successfully!");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setProcessing(false);
    }
  }

  function downloadReceipt() {
    if (!orderId) return;
    const pdf = new jsPDF();
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.text("THE PIXEL", 20, 24);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "normal");
    pdf.text(`Order ID: ${orderId}`, 20, 38);
    pdf.text(`Customer: ${customer.name}`, 20, 48);
    pdf.text(`Mobile: ${customer.mobile}`, 20, 58);
    pdf.text(`Email: ${customer.email}`, 20, 68);
    pdf.text(`Quantity: ${quantity}`, 20, 78);
    pdf.text(`Photographs: ${photos.length}`, 20, 88);
    pdf.text(`Product amount: INR ${productAmount.toFixed(2)}`, 20, 98);
    pdf.text(`Delivery: ${deliveryNames[delivery]}`, 20, 108);
    pdf.text(`Final amount: INR ${finalAmount.toFixed(2)}`, 20, 118);
    pdf.text(`UPI ID: ${settings.upiId || "roysnehasis2625@oksbi"}`, 20, 128);
    pdf.text("Phone: +91 6289961301", 20, 138);
    pdf.text("Email: thepixel2625k@gmail.com", 20, 148);
    pdf.save(`${orderId}-receipt.pdf`);
  }

  function copyText(text: string, message: string) {
    navigator.clipboard.writeText(text).then(() => notify(message));
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!feedback.trim()) {
      notify("Please write your feedback.");
      return;
    }
    if (feedbackRating < 1) {
      notify("Please select a rating out of 5.");
      return;
    }
    if (!googleClientId && !feedbackName.trim()) {
      notify("Please enter your name.");
      return;
    }
    if (googleClientId && !googleCredential) {
      notify("Please sign in with Google before submitting.");
      return;
    }

    setFeedbackSubmitting(true);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback,
          rating: feedbackRating,
          name: feedbackName,
          credential: googleCredential,
        }),
      });
      const data = await response.json() as {
        feedback?: Review;
        error?: string;
      };
      if (!response.ok || !data.feedback) {
        throw new Error(data.error || "Unable to submit feedback.");
      }
      const submittedReview = data.feedback;
      setReviews((current) => [submittedReview, ...current]);
      setFeedback("");
      setFeedbackName("");
      setFeedbackRating(0);
      setGoogleCredential("");
      setFeedbackPopup(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to submit feedback.");
    } finally {
      setFeedbackSubmitting(false);
    }
  }

  return (
    <main>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setGoogleScriptReady(true)}
      />
      {toast && <div className="toast">{toast}</div>}
      {feedbackPopup && (
        <div className="feedback-popup-backdrop">
          <div className="feedback-popup" role="dialog" aria-modal="true" aria-labelledby="feedback-popup-title">
            <button aria-label="Close thank you message" onClick={() => setFeedbackPopup(false)}><X size={18} /></button>
            <div><Check size={30} /></div>
            <h2 id="feedback-popup-title">Thank You.</h2>
            <p>Your feedback has been added to our customer stories.</p>
            <button onClick={() => setFeedbackPopup(false)}>Close</button>
          </div>
        </div>
      )}
      <header className="nav">
        <a className="brand" href="#top">thepixel<span>.</span></a>
        <nav>
          <a href="#products">Products</a>
          <a href="#customize">Customize</a>
          <a href="#how">How it works</a>
          <a href="#contact">Contact</a>
        </nav>
        <a className="nav-cta" href="#customize"><ShoppingBag size={17} /> Create yours</a>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><Heart size={14} fill="currentColor" /> Made for your moments</div>
          <h1>Keep Your<br />Moments <em>Close.</em></h1>
          <p>Your favourite photographs, transformed into beautiful personalized fridge magnets. Make memories visible, every single day.</p>
          <div className="hero-actions">
            <a className="primary-button" href="#customize">Create Your Magnets <ArrowRight size={18} /></a>
            <a className="text-button" href="#how">See how it works</a>
          </div>
          <div className="proof"><span><Check size={14} /> 50 × 50 mm</span><span><Check size={14} /> Customized for you</span></div>
        </div>
        <div className="hero-art">
          <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
          <div className="hero-magnet magnet-a" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1519741497674-611481863552?w=500')" }}><span></span></div>
          <div className="hero-magnet magnet-b" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=500')" }}><span></span></div>
          <div className="hero-magnet magnet-c" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=500')" }}><span></span></div>
          <div className="hero-note">Made with love <Heart size={16} fill="#c96f5d" /></div>
        </div>
      </section>

      <section className="products-section" id="products">
        <div className="section-heading">
          <div><span>Our favourite keepsake</span><h2>Little magnets,<br /><em>big memories.</em></h2></div>
          <p>Premium 50 × 50 mm photo magnets, finished beautifully and made to keep your happiest moments close.</p>
        </div>
        <div className="product-grid">
          <article className="product-card featured">
            <div className="product-image" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1511895426328-dc8714191300?w=900')" }}>
              <span>Most loved</span>
            </div>
            <div className="product-info"><div><h3>Personalized Photo Magnet</h3><p>50 × 50 mm · Gloss finish</p></div><a href="#customize">Customize <ArrowRight size={16} /></a></div>
          </article>
          <article className="promise-card"><Camera size={28} /><h3>Your photo, beautifully preserved</h3><p>Every magnet is crafted to showcase the people and moments that matter most.</p><div className="promise-line"><ShieldCheck size={18} /> Secure photo storage</div></article>
        </div>
      </section>

      <section className="customize-section" id="customize">
        <div className="customize-intro"><span>01 · Choose your photos</span><h2>Create your<br /><em>magnet set.</em></h2></div>
        <div className="offer-pricing">
          <div className="offer-heading">
            <div><span>Christmas & Year End Offer</span><h3>Choose your discounted set</h3></div>
            <p>Offer valid till 31st December 2026</p>
          </div>
          <div className="offer-grid">
            {offerTiers.map((tier) => (
              <article className="offer-card" key={tier.quantity}>
                {tier.badge && <span className="offer-badge">{tier.badge}</span>}
                <p>Buy {tier.quantity}</p>
                <div className="offer-original">Rs. {tier.original}</div>
                <strong>Rs. {tier.price}</strong>
                <button onClick={() => setQuantity(tier.quantity)}>Choose {tier.quantity}</button>
              </article>
            ))}
          </div>
          <div className="bulk-contact">
            <div>
              <strong>Planning an event or occasion?</strong>
              <p>For weddings, birthdays, corporate events or any occasion in bulk quantities, contact us to place your order.</p>
            </div>
            <a href="tel:+916289961301">Call +91 6289961301</a>
            <a href="https://wa.me/916289961301" target="_blank">WhatsApp us</a>
          </div>
        </div>
        <div className="customize-layout">
          <div className="studio">
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(event) => addPhotos(event.target.files)} />
            <button className="upload-zone" onClick={() => fileInput.current?.click()}>
              <span className="upload-icon"><Upload size={22} /></span>
              <strong>Upload your photographs</strong>
              <small>JPG, PNG or WEBP · Maximum 10 MB each</small>
            </button>
            {photos.length > 0 && (
              <div className="photo-strip">
                {photos.map((photo) => (
                  <div className="photo-thumb" key={photo.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt="Uploaded photograph" />
                    <button onClick={() => removePhoto(photo.id)} aria-label="Remove photograph"><X size={13} /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="preview-label"><span>Live preview</span><span>{photos.length} photograph{photos.length === 1 ? "" : "s"} · 50 × 50 mm</span></div>
            <div className="magnet-preview">
              {photos.slice(0, 5).map((photo, index) => (
                <div className="preview-magnet" key={photo.id} style={{ ["--i" as string]: index }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt={`Magnet preview ${index + 1}`} />
                </div>
              ))}
              {photos.length === 0 && <div className="empty-preview"><Camera size={30} /><span>Your photos will appear here</span></div>}
            </div>
            <textarea className="instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Optional customization instructions..." />
          </div>

          <aside className="order-panel">
            <div className="panel-heading"><span>02 · Your order</span><ShoppingBag size={18} /></div>
            <label>Quantity</label>
            <div className="quantity">
              <button onClick={() => setQuantity((q) => Math.max(1, q - 1))}><Minus size={15} /></button>
              <input value={quantity} min={1} max={maxQuantity} type="number" onChange={(e) => setQuantity(Math.max(1, Math.min(maxQuantity, Number(e.target.value) || 1)))} />
              <button onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}><Plus size={15} /></button>
            </div>
            <div className="price-row"><span>Unit price</span><strong>{unitPrice ? `₹${unitPrice.toFixed(2)}` : "Price to be confirmed."}</strong></div>
            <div className="price-row"><span>Product amount</span><strong>{unitPrice ? `₹${productAmount.toFixed(2)}` : "—"}</strong></div>

            <div className="customer-fields">
              <input placeholder="Full name *" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
              <input placeholder="Mobile number *" inputMode="tel" value={customer.mobile} onChange={(e) => setCustomer({ ...customer, mobile: e.target.value })} />
              <input placeholder="Email address *" type="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} />
              <textarea placeholder="Complete delivery address *" value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} />
            </div>

            <label>Delivery method</label>
            <div className="delivery-options">
              {(["pickup", "local", "agency"] as const).map((method) => (
                <button key={method} className={delivery === method ? "active" : ""} onClick={() => setDelivery(method)}>
                  <span className="radio">{delivery === method && <span />}</span>
                  <span><strong>{deliveryNames[method]}</strong><small>{method === "pickup" ? "No delivery charge" : method === "local" ? "Subject to confirmation" : "Courier charges confirmed separately"}</small></span>
                </button>
              ))}
            </div>
            {delivery === "pickup" && <div className="delivery-notice"><strong>Pickup details</strong><p>{settings.pickupAddress}<br />{settings.pickupInstructions}</p></div>}
            {delivery === "local" && (
              <div className="local-confirm">
                <a href="tel:+916289961301"><Phone size={15} /> +91 6289961301</a>
                <label><input type="checkbox" checked={localConfirmed} onChange={(e) => setLocalConfirmed(e.target.checked)} /> I have contacted The Pixel and confirmed local delivery availability and charges.</label>
              </div>
            )}
            {delivery === "agency" && <div className="delivery-notice">Shipping charges will be communicated separately before dispatch.</div>}

            <div className="upi-box">
              <div><span>UPI ID</span><strong>{settings.upiId || "roysnehasis2625@oksbi"}</strong></div>
              <button onClick={() => copyText(settings.upiId || "roysnehasis2625@oksbi", "UPI ID copied successfully!")}><Copy size={15} /></button>
              {qr && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="UPI QR code" />
              )}
            </div>
            <input className="transaction" placeholder="UPI transaction reference (optional)" value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} />
            <div className="total"><span>Final amount</span><strong>{unitPrice ? `₹${finalAmount.toFixed(2)}` : "Price to be confirmed."}</strong></div>
            <button className="place-button" disabled={processing} onClick={submitOrder}>{processing ? "Processing Your Order..." : "Place Your Order"}</button>
          </aside>
        </div>
      </section>

      {orderId && (
        <section className="confirmation" id="confirmation">
          <div className="confirmation-icon"><Check size={30} /></div>
          <span>Order received</span>
          <h2>Your order has been<br /><em>successfully placed.</em></h2>
          <p className="thank-you">Thank You.</p>
          <p>Order ID: <button onClick={() => copyText(orderId, "Order ID copied successfully!")}>{orderId} <Copy size={13} /></button></p>
          <div className="confirmation-actions"><button onClick={downloadReceipt}>Download receipt</button><Link href="/track">Track my order</Link><a href="#top">Continue shopping</a></div>
        </section>
      )}

      <section className="how-section" id="how">
        <div className="section-heading"><div><span>Simple from start to finish</span><h2>How it <em>works.</em></h2></div></div>
        <div className="steps">
          {[
            { Icon: Upload, title: "Upload", text: "Choose all the photographs you want to turn into magnets." },
            { Icon: ShoppingBag, title: "Customize", text: "Select quantity, delivery and share your instructions." },
            { Icon: Truck, title: "Receive", text: "Pay securely and track every step to your door or pickup." },
          ].map(({ Icon, title, text }, index) => (
            <article key={title}><span>0{index + 1}</span><Icon size={24} /><h3>{title}</h3><p>{text}</p></article>
          ))}
        </div>
      </section>

      <section className="reviews-section" id="reviews">
        <div className="section-heading">
          <div><span>Customer stories</span><h2>What they <em>say.</em></h2></div>
          <p>Thoughts from customers who turned their favourite moments into keepsakes.</p>
        </div>
        <div className="feedback-box">
          <div className="feedback-copy">
            <span>Share your experience</span>
            <h3>Your feedback matters</h3>
            <p>Tell us about your The Pixel experience and help us make every keepsake even better.</p>
          </div>
          <form onSubmit={submitFeedback}>
            <label>Rate your experience out of 5</label>
            <div className="feedback-rating">
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  type="button"
                  key={rating}
                  className={feedbackRating >= rating ? "active" : ""}
                  aria-label={`${rating} out of 5 stars`}
                  onClick={() => setFeedbackRating(rating)}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              placeholder="Write your feedback..."
              maxLength={1000}
              required
            />
            {!googleClientIdChecked && <p className="feedback-sign-in-status">Checking Google sign-in...</p>}
            {googleClientIdChecked && googleClientId && (
              <div className="google-sign-in">
                <div id="google-signin"></div>
                {googleCredential && <p>Signed in with Google. Your account name will be shown.</p>}
              </div>
            )}
            {googleClientIdChecked && !googleClientId && (
              <input
                value={feedbackName}
                onChange={(event) => setFeedbackName(event.target.value)}
                placeholder="Your name"
                maxLength={100}
                required
              />
            )}
            <button className="feedback-submit" disabled={feedbackSubmitting}>
              {feedbackSubmitting ? "Submitting..." : "Submit feedback"}
            </button>
          </form>
        </div>
        <div className="review-viewport">
          <div className="review-track">
            {[0, 1].map((set) => (
              <div className="review-group" key={set} aria-hidden={set === 1}>
                {reviews.map((review, index) => (
                  <article className="review-card" key={`${set}-${review.name || review.account}-${review.created_at || index}`}>
                    <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, star) => (
                        <span key={star}>{star < review.rating ? "★" : "☆"}</span>
                      ))}
                    </div>
                    <p>“{review.feedback}”</p>
                    <strong>{review.name || `@${review.account}`}</strong>
                  </article>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="contact-section" id="contact">
        <div><span>Talk to us</span><h2>We’re here for<br /><em>your moments.</em></h2></div>
        <div className="contact-links"><a href="mailto:thepixel2625k@gmail.com">thepixel2625k@gmail.com</a><a href="https://wa.me/916289961301" target="_blank" rel="noopener noreferrer">+91 6289961301</a><a href="https://wa.me/916289961301" target="_blank" rel="noopener noreferrer">WhatsApp us</a></div>
      </section>

      <footer><a className="brand" href="#top">thepixel<span>.</span></a><p>Personalized Photo Fridge Magnets</p><div><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/cancellation">Cancellation & Refund</Link></div></footer>
    </main>
  );
}

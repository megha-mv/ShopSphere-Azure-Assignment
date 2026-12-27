import { useEffect, useMemo, useState } from "react";

type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  stock: number;
};
type Order = {
  id: string;
  total: number;
  status: string;
  createdAt: string;
  items: { name: string; quantity: number }[];
};
const API =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://localhost:4000" : "");

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"shop" | "orders">("shop");

  async function load() {
    const [p, o] = await Promise.all([
      fetch(`${API}/api/products`),
      fetch(`${API}/api/orders`),
    ]);
    if (!p.ok || !o.ok)
      throw new Error("API unavailable. Start the backend on port 4000.");
    setProducts(await p.json());
    setOrders(await o.json());
  }
  useEffect(() => {
    load().catch((e) => setMessage(e.message));
  }, []);
  useEffect(() => {
    if (tab !== "orders") return;
    const timer = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, [tab]);

  const cartItems = useMemo(
    () => Object.entries(cart).filter(([, q]) => q > 0),
    [cart],
  );
  const total = cartItems.reduce(
    (sum, [id, q]) => sum + (products.find((p) => p.id === id)?.price || 0) * q,
    0,
  );

  function add(id: string) {
    setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
    setMessage("Added to cart.");
  }
  async function checkout() {
    try {
      const response = await fetch(`${API}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cartItems.map(([productId, quantity]) => ({
            productId,
            quantity,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Checkout failed");
      setCart({});
      setMessage(`Order ${data.id} placed. It will complete asynchronously.`);
      await load();
      setTab("orders");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Checkout failed");
    }
  }

  return (
    <main className="shell">
      <header>
        <div>
          <span className="eyebrow">AZURE CLOUD APPLICATION DEMO</span>
          <h1>
            ShopSphere<span>.</span>
          </h1>
          <p>Simple shopping. Asynchronous order processing.</p>
        </div>
        <div className="header-actions">
          <button
            className={tab === "shop" ? "active" : ""}
            onClick={() => setTab("shop")}
          >
            Shop
          </button>
          <button
            className={tab === "orders" ? "active" : ""}
            onClick={() => {
              setTab("orders");
              load();
            }}
          >
            Orders ({orders.length})
          </button>
        </div>
      </header>
      {message && (
        <div className="notice" role="status">
          {message}
          <button onClick={() => setMessage("")}>×</button>
        </div>
      )}
      {tab === "shop" ? (
        <>
          <section className="intro">
            <div>
              <span className="pill">DEMO STORE</span>
              <h2>
                Useful things,
                <br />
                thoughtfully selected.
              </h2>
              <p>
                Place a test order and watch its status update in the
                background.
              </p>
            </div>
            <div className="cart">
              <span>YOUR CART</span>
              <strong>₹{total.toLocaleString("en-IN")}</strong>
              <small>{cartItems.reduce((s, [, q]) => s + q, 0)} item(s)</small>
              <button disabled={!cartItems.length} onClick={checkout}>
                Place order →
              </button>
            </div>
          </section>
          <section className="products">
            <div className="section-title">
              <h2>Featured products</h2>
              <span>{products.length} products</span>
            </div>
            <div className="grid">
              {products.map((p) => (
                <article className="product" key={p.id}>
                  <img src={p.imageUrl} alt={p.name} />
                  <div className="product-body">
                    <h3>{p.name}</h3>
                    <p>{p.description}</p>
                    <div className="product-bottom">
                      <strong>₹{p.price.toLocaleString("en-IN")}</strong>
                      <button onClick={() => add(p.id)}>Add to cart +</button>
                    </div>
                    <small>
                      {p.stock} in stock · {cart[p.id] || 0} in cart
                    </small>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="orders">
          <div className="section-title">
            <h2>Recent orders</h2>
            <button onClick={() => load()}>Refresh ↻</button>
          </div>
          {orders.length === 0 ? (
            <p>No orders yet. Place an order from the Shop tab.</p>
          ) : (
            orders.map((o) => (
              <article className="order" key={o.id}>
                <div>
                  <strong>{o.id}</strong>
                  <p>
                    {o.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}
                  </p>
                  <small>{new Date(o.createdAt).toLocaleString()}</small>
                </div>
                <div className="order-right">
                  <strong>₹{o.total.toLocaleString("en-IN")}</strong>
                  <span
                    className={
                      o.status === "Completed" ? "status done" : "status"
                    }
                  >
                    {o.status}
                  </span>
                </div>
              </article>
            ))
          )}
        </section>
      )}
      <footer>
        <span>ShopSphere · Assignment demonstration</span>
        <span>React · Express · Azure-ready</span>
      </footer>
    </main>
  );
}

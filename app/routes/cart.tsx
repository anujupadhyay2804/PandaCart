import type { Route } from "./+types/cart";
import { redirect, data, Form, Link, useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";

const categoryEmoji: Record<string, string> = {
  fruits: "🥬",
  dairy: "🥛",
  bakery: "🍞",
  meat: "🥩",
  snacks: "🍿",
  pantry: "🫘",
  frozen: "🧊",
  household: "🧹",
};

const DELIVERY_FEE = 2.99;
const FREE_DELIVERY_THRESHOLD = 30;

export async function loader({ context }: Route.LoaderArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
  const store = context.cloudflare.env.STORE_DO.get(storeId);
  const cartItems = await store.getCart(session.user_id!);

  return data({ cartItems, session });
}

export async function action({ request, context }: Route.ActionArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  const formData = await request.formData();
  const intent = formData.get("intent");

  const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
  const store = context.cloudflare.env.STORE_DO.get(storeId);

  if (intent === "update-quantity") {
    const productId = formData.get("productId") as string;
    const quantity = Number(formData.get("quantity"));
    await store.updateCartItem(session.user_id!, productId, quantity);
  }

  if (intent === "remove-item") {
    const productId = formData.get("productId") as string;
    await store.removeFromCart(session.user_id!, productId);
  }

  if (intent === "clear-cart") {
    await store.clearCart(session.user_id!);
  }

  return data({ ok: true });
}

function CartItem({ item }: { item: any }) {
  const fetcher = useFetcher();

  const isUpdating = fetcher.state !== "idle";
  const optimisticQuantity =
    fetcher.formData && fetcher.formData.get("intent") === "update-quantity"
      ? Number(fetcher.formData.get("quantity"))
      : item.quantity;

  const emoji = categoryEmoji[item.category_id] || "🛒";
  const lineTotal = item.price * optimisticQuantity;

  return (
    <div
      className={`flex items-center gap-4 py-4 ${isUpdating ? "opacity-60" : ""}`}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-50 text-2xl overflow-hidden shrink-0">
        {item.image_url ? (
          <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
        ) : (
          emoji
        )}
      </div>

      <div className="flex-1 min-w-0">
        <h3 className="font-medium text-gray-900 truncate">{item.name}</h3>
        {item.unit && (
          <p className="text-sm text-gray-500">{item.unit}</p>
        )}
        <p className="text-sm font-semibold text-emerald-700">
          ${item.price.toFixed(2)}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="update-quantity" />
          <input type="hidden" name="productId" value={item.product_id} />
          <input
            type="hidden"
            name="quantity"
            value={Math.max(1, optimisticQuantity - 1)}
          />
          <Button
            type="submit"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full border-emerald-200 text-emerald-700 hover:bg-emerald-50"
            disabled={optimisticQuantity <= 1}
          >
            -
          </Button>
        </fetcher.Form>

        <span className="w-8 text-center font-semibold text-gray-900">
          {optimisticQuantity}
        </span>

        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="update-quantity" />
          <input type="hidden" name="productId" value={item.product_id} />
          <input
            type="hidden"
            name="quantity"
            value={optimisticQuantity + 1}
          />
          <Button
            type="submit"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full border-emerald-200 text-emerald-700 hover:bg-emerald-50"
          >
            +
          </Button>
        </fetcher.Form>
      </div>

      <div className="text-right min-w-[4.5rem]">
        <p className="font-semibold text-gray-900">${lineTotal.toFixed(2)}</p>
      </div>

      <fetcher.Form method="post">
        <input type="hidden" name="intent" value="remove-item" />
        <input type="hidden" name="productId" value={item.product_id} />
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-gray-400 hover:text-red-500 hover:bg-red-50"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            <line x1="10" x2="10" y1="11" y2="17" />
            <line x1="14" x2="14" y1="11" y2="17" />
          </svg>
        </Button>
      </fetcher.Form>
    </div>
  );
}

export default function Cart({ loaderData }: Route.ComponentProps) {
  const { cartItems } = loaderData;

  const subtotal = cartItems.reduce(
    (sum: number, item: any) => sum + item.price * item.quantity,
    0
  );
  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const total = subtotal + deliveryFee;
  const itemCount = cartItems.reduce(
    (sum: number, item: any) => sum + item.quantity,
    0
  );

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link
            to="/"
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-600 transition hover:bg-gray-100"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
          <img src="/logo.png" alt="PandaCart" className="h-14" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {cartItems.length === 0 ? (
          /* Empty Cart State */
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-4 text-6xl">🛒</div>
            <h2 className="mb-2 text-xl font-semibold text-gray-900">
              Your cart is empty
            </h2>
            <p className="mb-6 text-gray-500">
              Looks like you haven't added anything yet.
            </p>
            <Link to="/">
              <Button className="bg-emerald-600 hover:bg-emerald-700">
                Start Shopping
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {/* Cart Title */}
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">
                Shopping Cart{" "}
                <span className="text-base font-normal text-gray-500">
                  ({itemCount} {itemCount === 1 ? "item" : "items"})
                </span>
              </h2>
              <Form method="post">
                <input type="hidden" name="intent" value="clear-cart" />
                <Button
                  type="submit"
                  variant="ghost"
                  size="sm"
                  className="text-sm text-gray-400 hover:text-red-500"
                >
                  Clear All
                </Button>
              </Form>
            </div>

            {/* Cart Items */}
            <Card className="mb-6">
              <CardContent className="divide-y px-4 py-0">
                {cartItems.map((item: any) => (
                  <CartItem key={item.product_id} item={item} />
                ))}
              </CardContent>
            </Card>

            {/* Cart Summary */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Subtotal</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Delivery Fee</span>
                  {deliveryFee === 0 ? (
                    <span className="font-medium text-emerald-600">Free</span>
                  ) : (
                    <span>${deliveryFee.toFixed(2)}</span>
                  )}
                </div>
                {deliveryFee > 0 && (
                  <p className="text-xs text-gray-400">
                    Free delivery on orders over ${FREE_DELIVERY_THRESHOLD.toFixed(2)}
                  </p>
                )}
                <Separator />
                <div className="flex justify-between text-base font-bold text-gray-900">
                  <span>Total</span>
                  <span>${total.toFixed(2)}</span>
                </div>

                <Link to="/checkout" className="block pt-2">
                  <Button className="w-full bg-emerald-600 py-6 text-base font-semibold hover:bg-emerald-700">
                    Proceed to Checkout
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}

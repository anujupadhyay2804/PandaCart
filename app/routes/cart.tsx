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

[155 more lines in file. Use offset=151 to continue.]
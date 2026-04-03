import type { Route } from "./+types/checkout";
import { redirect, data, Form, Link, useActionData, useNavigation } from "react-router";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Separator } from "~/components/ui/separator";
import { Textarea } from "~/components/ui/textarea";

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

  if (cartItems.length === 0) return redirect("/");

  // Get profile for pre-filling
  const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
  const auth = context.cloudflare.env.AUTH_DO.get(authId);
  const profile = await auth.getProfile(session.user_id!);

  return data({ cartItems, session, profile });
}

export async function action({ request, context }: Route.ActionArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "place-order") {
    const deliveryAddress = formData.get("address") as string;
    const phone = formData.get("phone") as string;
    const customerName = formData.get("name") as string;
    const landmark = formData.get("landmark") as string;

    const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
    const store = context.cloudflare.env.STORE_DO.get(storeId);
    const order = await store.createOrder(session.user_id!, deliveryAddress, phone, customerName, landmark);

    return data({ success: true, orderId: order?.id, total: order?.total });
  }

  return data({ success: false });
}

function OrderSuccessScreen({
  orderId,
  total,
}: {
  orderId: string;
  total: number;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100">
          <svg
            className="h-12 w-12 text-emerald-600 animate-[scale-in_0.3s_ease-out]"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Order Placed!
        </h1>
        <p className="mb-1 text-gray-500">
          Thank you for shopping with PandaCart
        </p>
        <p className="mb-6 text-sm text-gray-400">
          Order ID:{" "}
          <span className="font-mono font-medium text-gray-600">
            {orderId}
          </span>
        </p>

        <Card className="mb-6">
          <CardContent className="py-4">
            <p className="text-sm text-gray-500">Total Amount</p>
            <p className="text-3xl font-bold text-emerald-700">
              ${total.toFixed(2)}
            </p>
            <p className="text-sm text-emerald-600 mt-1 font-medium">
              💵 Cash on Delivery
            </p>
          </CardContent>
        </Card>

        <Link to="/">
          <Button className="w-full bg-emerald-600 py-6 text-base font-semibold hover:bg-emerald-700">
            Continue Shopping
          </Button>
        </Link>
      </div>
    </div>
  );
}

export default function Checkout({ loaderData }: Route.ComponentProps) {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const { cartItems, session, profile } = loaderData;

  const subtotal = cartItems.reduce(
    (sum: number, item: any) => sum + item.price * item.quantity,
    0
  );
  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  if (actionData?.success && actionData?.orderId) {
    return (
      <OrderSuccessScreen
        orderId={actionData.orderId}
        total={actionData.total ?? total}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link
            to="/cart"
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

      <main className="mx-auto max-w-5xl px-4 py-6">
        <h2 className="mb-6 text-xl font-bold text-gray-900">Checkout</h2>

        <Form method="post">
          <input type="hidden" name="intent" value="place-order" />

          <div className="grid gap-6 lg:grid-cols-5">
            {/* Left Column - Delivery Details */}
            <div className="lg:col-span-3">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Delivery Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      name="name"
                      placeholder="Enter your full name"
                      defaultValue={profile?.name as string ?? session?.name ?? ""}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="address">Delivery Address</Label>
                    <Textarea
                      id="address"
                      name="address"
                      placeholder="Enter your full delivery address"
                      defaultValue={profile?.address as string ?? ""}
                      rows={3}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="landmark">Landmark</Label>
                    <Input
                      id="landmark"
                      name="landmark"
                      placeholder="Nearby landmark (optional)"
                      defaultValue={profile?.landmark as string ?? ""}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      placeholder="Enter your phone number"
                      defaultValue={profile?.phone as string ?? ""}
                      required
                    />
                  </div>

                  {/* Payment Method - COD Only */}
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center text-xl">
                        💵
                      </div>
                      <div>
                        <p className="font-medium text-emerald-800">Cash on Delivery</p>
                        <p className="text-xs text-emerald-600">Pay when your order arrives</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column - Order Summary */}
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Order Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Items List */}
                  <div className="space-y-3">
                    {cartItems.map((item: any) => {
                      const emoji = categoryEmoji[item.category_id] || "🛒";
                      return (
                        <div
                          key={item.product_id}
                          className="flex items-center gap-3"
                        >
                          <div className="h-10 w-10 rounded overflow-hidden bg-emerald-50 flex items-center justify-center shrink-0">
                            {item.image_url ? (
                              <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-lg">{emoji}</span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              Qty: {item.quantity}
                            </p>
                          </div>
                          <p className="text-sm font-semibold text-gray-900">
                            ${(item.price * item.quantity).toFixed(2)}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <Separator />

                  {/* Totals */}
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm text-gray-600">
                      <span>Subtotal</span>
                      <span>${subtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-600">
                      <span>Delivery Fee</span>
                      {deliveryFee === 0 ? (
                        <span className="font-medium text-emerald-600">
                          Free
                        </span>
                      ) : (
                        <span>${deliveryFee.toFixed(2)}</span>
                      )}
                    </div>
                    <Separator />
                    <div className="flex justify-between text-base font-bold text-gray-900">
                      <span>Total</span>
                      <span>${total.toFixed(2)}</span>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 py-6 text-base font-semibold hover:bg-emerald-700"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-2">
                        <svg
                          className="h-4 w-4 animate-spin"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                          />
                        </svg>
                        Placing Order...
                      </span>
                    ) : (
                      `Place Order - $${total.toFixed(2)}`
                    )}
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </Form>
      </main>
    </div>
  );
}

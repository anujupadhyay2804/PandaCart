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

[205 more lines in file. Use offset=151 to continue.]
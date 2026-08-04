import type { Route } from "./+types/home";
import { redirect, data, useFetcher, useSearchParams, Link } from "react-router";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Badge } from "~/components/ui/badge";
import { Separator } from "~/components/ui/separator";
import { useState, useEffect, useRef } from "react";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "PandaCart - Fresh Groceries" },
    { name: "description", content: "Shop from our wide selection of fresh produce, dairy, bakery and more. Fast delivery to your door." },
    { property: "og:title", content: "PandaCart - Fresh Groceries" },
    { property: "og:description", content: "Fresh groceries delivered fast to your door." },
  ];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  // Redirect new customers to profile setup
  if (session.role === "customer" && !session.profile_complete) {
    return redirect("/profile");
  }

  const url = new URL(request.url);
  const categoryFilter = url.searchParams.get("category");
  const searchQuery = url.searchParams.get("search");

  const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
  const store = context.cloudflare.env.STORE_DO.get(storeId);

  const categories = await store.getCategories();
  let products;
  if (searchQuery) {
    products = await store.searchProducts(searchQuery);
  } else {
    products = await store.getProducts(categoryFilter || undefined);
  }
  const cartCount = await store.getCartCount(session.user_id!);

  return data({ categories, products, cartCount, session, categoryFilter, searchQuery });
}

export async function action({ request, context }: Route.ActionArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "add-to-cart") {
    const productId = formData.get("productId") as string;
    const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
    const store = context.cloudflare.env.STORE_DO.get(storeId);
    await store.addToCart(session.user_id!, productId);
    return data({ ok: true });
  }

  if (intent === "logout") {
    const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
    const auth = context.cloudflare.env.AUTH_DO.get(authId);
    const token = request.headers.get("Cookie")?.match(/pandacart_session=([^;]*)/)?.[1];
    if (token) await auth.logout(token);
    return redirect("/login", {
      headers: { "Set-Cookie": "pandacart_session=; Path=/; Max-Age=0" },
    });
  }

  return data({ ok: false });
}

const categoryStyles: Record<string, { bg: string; border: string; emoji: string }> = {
  fruits: { bg: "bg-green-50", border: "border-green-200", emoji: "🍎" },
  vegetables: { bg: "bg-green-50", border: "border-green-200", emoji: "🥦" },
  dairy: { bg: "bg-blue-50", border: "border-blue-200", emoji: "🥛" },
  bakery: { bg: "bg-amber-50", border: "border-amber-200", emoji: "🍞" },
  meat: { bg: "bg-red-50", border: "border-red-200", emoji: "🥩" },
  snacks: { bg: "bg-purple-50", border: "border-purple-200", emoji: "🍿" },
  pantry: { bg: "bg-orange-50", border: "border-orange-200", emoji: "🥫" },
  frozen: { bg: "bg-cyan-50", border: "border-cyan-200", emoji: "🧊" },
  household: { bg: "bg-slate-50", border: "border-slate-200", emoji: "🧹" },
  beverages: { bg: "bg-yellow-50", border: "border-yellow-200", emoji: "🥤" },
};

function getCategoryStyle(categorySlug: string) {
  return categoryStyles[categorySlug?.toLowerCase()] || { bg: "bg-gray-50", border: "border-gray-200", emoji: "📦" };
}

function AddToCartButton({ productId }: { productId: string }) {
  const fetcher = useFetcher();
  const isAdding = fetcher.state !== "idle";
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) {
      setJustAdded(true);
      const timer = setTimeout(() => setJustAdded(false), 1500);
      return () => clearTimeout(timer);
    }
  }, [fetcher.state, fetcher.data]);

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="add-to-cart" />
      <input type="hidden" name="productId" value={productId} />
      <Button
        type="submit"
        disabled={isAdding}
        className={`w-full transition-all duration-300 ${
          justAdded
            ? "bg-green-500 hover:bg-green-600 scale-105"
            : "bg-green-600 hover:bg-green-700"
        }`}
        size="sm"
      >
        {isAdding ? (
          <span className="flex items-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Adding...
          </span>
        ) : justAdded ? (
          <span className="flex items-center gap-1">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            Added!
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
            </svg>
            Add to Cart
          </span>
        )}
      </Button>
    </fetcher.Form>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { categories, products, cartCount, session, categoryFilter, searchQuery } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchQuery || "");

[311 more lines in file. Use offset=151 to continue.]
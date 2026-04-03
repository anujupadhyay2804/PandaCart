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
  const logoutFetcher = useFetcher();
  const searchFormRef = useRef<HTMLFormElement>(null);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchInput.trim()) {
      params.set("search", searchInput.trim());
    }
    setSearchParams(params);
  }

  function handleCategoryClick(slug: string) {
    setSearchInput("");
    if (categoryFilter === slug) {
      setSearchParams({});
    } else {
      setSearchParams({ category: slug });
    }
  }

  function handleClearFilters() {
    setSearchInput("");
    setSearchParams({});
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header / Navbar */}
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            {/* Logo */}
            <Link to="/" className="shrink-0">
              <img src="/logo.png" alt="PandaCart" className="h-14" />
            </Link>

            {/* Search Bar */}
            <form
              ref={searchFormRef}
              onSubmit={handleSearch}
              className="flex-1 max-w-xl"
            >
              <div className="relative">
                <svg
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <Input
                  type="search"
                  placeholder="Search groceries..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-10 pr-4 w-full bg-gray-50 border-gray-200 focus:bg-white"
                />
              </div>
            </form>

            {/* Right side: Cart + User */}
            <div className="flex items-center gap-3 shrink-0">
              {/* Cart */}
              <Link
                to="/cart"
                className="relative p-2 text-gray-600 hover:text-green-700 transition-colors"
                aria-label="Shopping cart"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
                </svg>
                {cartCount > 0 && (
                  <Badge className="absolute -top-1 -right-1 bg-red-500 text-white text-xs min-w-[20px] h-5 flex items-center justify-center rounded-full px-1.5 border-2 border-white">
                    {cartCount}
                  </Badge>
                )}
              </Link>

              {/* User greeting + Logout */}
              <div className="hidden sm:flex items-center gap-2">
                <span className="text-sm text-gray-600">
                  Hi, <span className="font-medium text-gray-800">{session.name || "User"}</span>
                </span>
                {session.role === "admin" && (
                  <Link to="/admin">
                    <Button variant="outline" size="sm" className="text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50">
                      Admin
                    </Button>
                  </Link>
                )}
                <Link to="/profile">
                  <Button variant="ghost" size="sm" className="text-gray-500 hover:text-emerald-600 text-xs">
                    Profile
                  </Button>
                </Link>
                <a href="mailto:anujupadhyay2804@gmail.com">
                  <Button variant="ghost" size="sm" className="text-gray-500 hover:text-emerald-600 text-xs">
                    Support
                  </Button>
                </a>
                <logoutFetcher.Form method="post">
                  <input type="hidden" name="intent" value="logout" />
                  <Button variant="ghost" size="sm" type="submit" className="text-gray-500 hover:text-red-600 text-xs">
                    Logout
                  </Button>
                </logoutFetcher.Form>
              </div>

              {/* Mobile logout */}
              <logoutFetcher.Form method="post" className="sm:hidden">
                <input type="hidden" name="intent" value="logout" />
                <Button variant="ghost" size="sm" type="submit" className="text-gray-500 hover:text-red-600 p-2">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </Button>
              </logoutFetcher.Form>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Banner */}
        <section className="bg-gradient-to-r from-green-600 via-green-500 to-emerald-500 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="max-w-2xl">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
                Fresh Groceries, Delivered Fast
              </h1>
              <p className="mt-4 text-lg sm:text-xl text-green-50 leading-relaxed">
                Shop from our wide selection of fresh produce, dairy, bakery and more
              </p>
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Active Filters */}
          {(categoryFilter || searchQuery) && (
            <div className="flex items-center gap-2 mb-6 flex-wrap">
              <span className="text-sm text-gray-500">Showing results for:</span>
              {searchQuery && (
                <Badge variant="secondary" className="flex items-center gap-1 px-3 py-1">
                  Search: "{searchQuery}"
                  <button onClick={handleClearFilters} className="ml-1 hover:text-red-500">
                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </Badge>
              )}
              {categoryFilter && (
                <Badge variant="secondary" className="flex items-center gap-1 px-3 py-1">
                  {getCategoryStyle(categoryFilter).emoji} {categoryFilter}
                  <button onClick={handleClearFilters} className="ml-1 hover:text-red-500">
                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </Badge>
              )}
              <Button variant="ghost" size="sm" onClick={handleClearFilters} className="text-xs text-gray-500">
                Clear all
              </Button>
            </div>
          )}

          {/* Category Section */}
          <section className="mb-8">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">Shop by Category</h2>
            <div className="flex gap-3 overflow-x-auto pb-3 scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
              {categories.map((cat: any) => {
                const style = getCategoryStyle(cat.id);
                const isActive = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleCategoryClick(cat.id)}
                    className={`flex flex-col items-center gap-2 px-5 py-4 rounded-xl border-2 transition-all duration-200 shrink-0 min-w-[100px] hover:shadow-md ${
                      isActive
                        ? "border-green-500 bg-green-50 shadow-md ring-2 ring-green-200"
                        : `${style.bg} ${style.border} hover:border-green-300`
                    }`}
                  >
                    <span className="text-3xl">{cat.emoji || style.emoji}</span>
                    <span className={`text-sm font-medium ${isActive ? "text-green-700" : "text-gray-700"}`}>
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <Separator className="mb-8" />

          {/* Products Grid */}
          <section>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-800">
                {categoryFilter
                  ? `${getCategoryStyle(categoryFilter).emoji} ${categoryFilter.charAt(0).toUpperCase() + categoryFilter.slice(1)}`
                  : searchQuery
                  ? "Search Results"
                  : "All Products"}
              </h2>
              <span className="text-sm text-gray-500">{products.length} items</span>
            </div>

            {products.length === 0 ? (
              <div className="text-center py-16">
                <span className="text-5xl block mb-4">🔍</span>
                <h3 className="text-lg font-medium text-gray-700 mb-2">No products found</h3>
                <p className="text-gray-500 mb-4">Try a different search or browse categories above.</p>
                <Button variant="outline" onClick={handleClearFilters}>
                  View All Products
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {products.map((product: any) => {
                  const style = getCategoryStyle(product.category_id);
                  return (
                    <Card
                      key={product.id}
                      className="group overflow-hidden hover:shadow-lg transition-all duration-300 border border-gray-100"
                    >
                      {/* Product image */}
                      <div
                        className={`relative ${style.bg} border-b ${style.border} flex items-center justify-center aspect-square overflow-hidden`}
                      >
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = "none";
                              (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
                            }}
                          />
                        ) : null}
                        <span className={`text-4xl sm:text-5xl group-hover:scale-110 transition-transform duration-300 ${product.image_url ? "hidden" : ""}`}>
                          {style.emoji}
                        </span>
                      </div>

                      <CardContent className="p-3 sm:p-4 flex flex-col gap-2">
                        <div className="min-h-[60px]">
                          <h3 className="font-semibold text-gray-800 text-sm sm:text-base leading-tight line-clamp-1">
                            {product.name}
                          </h3>
                          <p className="text-xs sm:text-sm text-gray-500 mt-1 line-clamp-2">
                            {product.description}
                          </p>
                        </div>

                        <div className="flex items-baseline gap-1 mt-auto">
                          <span className="text-lg font-bold text-green-700">
                            ${typeof product.price === "number" ? product.price.toFixed(2) : product.price}
                          </span>
                          {product.unit && (
                            <span className="text-xs text-gray-400">/ {product.unit}</span>
                          )}
                        </div>

                        <AddToCartButton productId={product.id} />
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <img src="/logo.png" alt="PandaCart" className="h-12" />
              <p className="text-sm text-gray-500">
                &copy; {new Date().getFullYear()} PandaCart. All rights reserved.
              </p>
            </div>
            <Separator />
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-sm font-medium text-gray-700">Need help? Contact our support team</p>
              <a
                href="mailto:anujupadhyay2804@gmail.com"
                className="inline-flex items-center gap-2 text-sm text-green-700 hover:text-green-800 font-medium transition-colors"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                anujupadhyay2804@gmail.com
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

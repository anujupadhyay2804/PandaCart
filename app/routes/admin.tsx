import type { Route } from "./+types/admin";
import { redirect, data, Form, useFetcher, Link } from "react-router";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "~/components/ui/table";
import { Badge } from "~/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "~/components/ui/select";
import { Separator } from "~/components/ui/separator";
import { Textarea } from "~/components/ui/textarea";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Admin Dashboard - PandaCart" },
    { name: "description", content: "PandaCart admin dashboard" },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid || session.role !== "admin") return redirect("/login");

  const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
  const store = context.cloudflare.env.STORE_DO.get(storeId);
  const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
  const auth = context.cloudflare.env.AUTH_DO.get(authId);

  const stats = await store.getStats();
  const products = await store.getAllProducts();
  const orders = await store.getAllOrders();
  const categories = await store.getCategories();
  const users = await auth.getAllUsers();
  const userCount = await auth.getUserCount();

  return data({ stats: { ...stats, totalUsers: userCount }, products, orders, categories, users, session });
}

export async function action({ request, context }: Route.ActionArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid || session.role !== "admin") return redirect("/login");

  const formData = await request.formData();
  const intent = formData.get("intent");
  const storeId = context.cloudflare.env.STORE_DO.idFromName("global");
  const store = context.cloudflare.env.STORE_DO.get(storeId);

  switch (intent) {
    case "add-product": {
      await store.addProduct({
        name: formData.get("name") as string,
        description: formData.get("description") as string,
        price: parseFloat(formData.get("price") as string),
        unit: formData.get("unit") as string,
        category_id: formData.get("category_id") as string,
        image_url: formData.get("image_url") as string,
      });
      return data({ success: true, message: "Product added successfully" });
    }
    case "update-order-status": {
      await store.updateOrderStatus(
        formData.get("orderId") as string,
        formData.get("status") as string
      );
      return data({ success: true, message: "Order status updated" });
    }
    case "delete-product": {
      await store.deleteProduct(formData.get("productId") as string);
      return data({ success: true, message: "Product deleted" });
    }
    case "toggle-stock": {
      const productId = formData.get("productId") as string;
      const in_stock = parseInt(formData.get("in_stock") as string);
      await store.updateProduct(productId, { in_stock });
      return data({ success: true, message: "Stock updated" });
    }
    case "add-category": {
      const catName = formData.get("catName") as string;
      const catId = catName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      await store.addCategory({
        id: catId,
        name: catName,
        icon: formData.get("catIcon") as string,
      });
      return data({ success: true, message: "Category added" });
    }
    case "make-admin": {
      const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
      const authStub = context.cloudflare.env.AUTH_DO.get(authId);
      await authStub.makeAdmin(formData.get("userId") as string);
      return data({ success: true, message: "User promoted to admin" });
    }
    case "remove-admin": {
      const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
      const authStub = context.cloudflare.env.AUTH_DO.get(authId);
      await authStub.removeAdmin(formData.get("userId") as string);
      return data({ success: true, message: "Admin demoted to customer" });
    }
    case "logout": {
      const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
      const authStub = context.cloudflare.env.AUTH_DO.get(authId);
      const token = request.headers.get("Cookie")?.match(/pandacart_session=([^;]*)/)?.[1];
      if (token) await authStub.logout(token);
      return redirect("/login", {
        headers: { "Set-Cookie": "pandacart_session=; Path=/; Max-Age=0" },
      });
    }
    default:
      return data({ success: false, message: "Unknown action" }, { status: 400 });
  }
}

const statusColors: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-300",
  confirmed: "bg-blue-100 text-blue-800 border-blue-300",
  "out-for-delivery": "bg-purple-100 text-purple-800 border-purple-300",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
};

function OrderStatusSelect({ orderId, currentStatus }: { orderId: string; currentStatus: string }) {
  const fetcher = useFetcher();
  return (
    <Select
      defaultValue={currentStatus}
      onValueChange={(v) => fetcher.submit({ intent: "update-order-status", orderId, status: v }, { method: "post" })}
      disabled={fetcher.state !== "idle"}
    >
      <SelectTrigger className="w-[160px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="pending">Pending</SelectItem>
        <SelectItem value="confirmed">Confirmed</SelectItem>
        <SelectItem value="out-for-delivery">Out for Delivery</SelectItem>
        <SelectItem value="delivered">Delivered</SelectItem>
        <SelectItem value="cancelled">Cancelled</SelectItem>
      </SelectContent>
    </Select>
  );
}

export default function AdminDashboard({ loaderData }: Route.ComponentProps) {
  const { stats, products, orders, categories, users, session } = loaderData;
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const fetcher = useFetcher();

  const statCards = [
    { label: "Total Products", value: stats.totalProducts ?? 0, icon: "📦", color: "bg-emerald-50 text-emerald-700" },
    { label: "Total Orders", value: stats.totalOrders ?? 0, icon: "📋", color: "bg-blue-50 text-blue-700" },
    { label: "Pending Orders", value: stats.pendingOrders ?? 0, icon: "⏳", color: "bg-yellow-50 text-yellow-700" },
    { label: "Total Revenue", value: `$${Number(stats.totalRevenue ?? 0).toFixed(2)}`, icon: "💰", color: "bg-green-50 text-green-700" },
    { label: "Registered Users", value: stats.totalUsers ?? 0, icon: "👥", color: "bg-purple-50 text-purple-700" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="PandaCart" className="h-14" />
            <h1 className="text-xl font-bold text-gray-900">Admin</h1>
            <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-100">Admin</Badge>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="outline" size="sm" className="text-emerald-700 border-emerald-300 hover:bg-emerald-50">
                Shop as Customer
              </Button>
            </Link>
            <Link to="/profile">
              <Button variant="ghost" size="sm" className="text-gray-600">
                Profile
              </Button>
            </Link>
            <Form method="post">
              <input type="hidden" name="intent" value="logout" />
              <Button type="submit" variant="outline" className="text-gray-600 hover:text-red-600 hover:border-red-300">
                Logout
              </Button>
            </Form>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          {statCards.map((card) => (
            <Card key={card.label} className="border border-gray-200">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className={`h-10 w-10 rounded-lg ${card.color} flex items-center justify-center text-xl`}>
                    {card.icon}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500">{card.label}</p>
                    <p className="text-xl font-bold text-gray-900">{card.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Separator className="mb-8" />

        {/* Tabs */}
        <Tabs defaultValue="orders" className="space-y-6">
          <TabsList className="bg-white border border-gray-200 flex-wrap">
            <TabsTrigger value="orders" className="data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700">Orders</TabsTrigger>
            <TabsTrigger value="products" className="data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700">Products</TabsTrigger>
            <TabsTrigger value="add-product" className="data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700">Add Product</TabsTrigger>
            <TabsTrigger value="users" className="data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700">Users</TabsTrigger>
            <TabsTrigger value="categories" className="data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700">Categories</TabsTrigger>
          </TabsList>

          {/* Orders Tab */}
          <TabsContent value="orders">
            <Card>
              <CardHeader>
                <CardTitle>All Orders ({orders.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {orders.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No orders yet.</p>
                ) : (
                  <div className="space-y-4">
                    {orders.map((order: any) => {
                      const items = typeof order.items === "string" ? JSON.parse(order.items) : order.items || [];
                      const isExpanded = expandedOrder === order.id;
                      return (
                        <div key={order.id} className="border rounded-lg overflow-hidden">
                          <div
                            className="flex items-center justify-between p-4 bg-white cursor-pointer hover:bg-gray-50"
                            onClick={() => setExpandedOrder(isExpanded ? null : order.id)}
                          >
                            <div className="flex items-center gap-4">
                              <div>
                                <p className="font-mono text-sm font-medium">#{order.id?.substring(0, 8)}</p>
                                <p className="text-xs text-gray-500">
                                  {order.created_at ? new Date(order.created_at * 1000).toLocaleString() : "N/A"}
                                </p>
                              </div>
                              <Badge variant="outline">{items.length} item{items.length !== 1 ? "s" : ""}</Badge>
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusColors[order.status] ?? "bg-gray-100 text-gray-800 border-gray-300"}`}>
                                {order.status}
                              </span>
                            </div>
                            <div className="flex items-center gap-4">
                              <span className="font-bold text-lg">${Number(order.total ?? 0).toFixed(2)}</span>
                              <OrderStatusSelect orderId={order.id} currentStatus={order.status} />
                              <svg className={`h-5 w-5 text-gray-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                              </svg>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="border-t bg-gray-50 p-4 space-y-3">
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                                <div>
                                  <p className="font-medium text-gray-700">Customer Name</p>
                                  <p className="text-gray-600">{order.customer_name || "Not provided"}</p>
                                </div>
                                <div>
                                  <p className="font-medium text-gray-700">Phone</p>
                                  <p className="text-gray-600">{order.phone || "Not provided"}</p>
                                </div>
                                <div>
                                  <p className="font-medium text-gray-700">Payment</p>
                                  <p className="text-gray-600">💵 Cash on Delivery</p>
                                </div>
                                <div className="col-span-2">
                                  <p className="font-medium text-gray-700">Delivery Address</p>
                                  <p className="text-gray-600">{order.delivery_address || "Not provided"}</p>
                                  {order.landmark && (
                                    <p className="text-gray-400 text-xs mt-1">Landmark: {order.landmark}</p>
                                  )}
                                </div>
                                <div>
                                  <p className="font-medium text-gray-700">User ID</p>
                                  <p className="text-gray-600 font-mono text-xs">{order.user_id}</p>
                                </div>
                              </div>
                              <Separator />
                              <p className="font-medium text-gray-700 text-sm">Order Items:</p>
                              <div className="space-y-2">
                                {items.map((item: any, i: number) => (
                                  <div key={i} className="flex items-center gap-3 bg-white rounded-lg p-2">
                                    {item.image_url ? (
                                      <img src={item.image_url} alt={item.name} className="h-10 w-10 rounded object-cover" />
                                    ) : (
                                      <div className="h-10 w-10 rounded bg-emerald-50 flex items-center justify-center text-lg">🛒</div>
                                    )}
                                    <div className="flex-1">
                                      <p className="text-sm font-medium">{item.name}</p>
                                      <p className="text-xs text-gray-500">Qty: {item.quantity} x ${Number(item.price).toFixed(2)}</p>
                                    </div>
                                    <p className="text-sm font-semibold">${(item.quantity * item.price).toFixed(2)}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Products Tab */}
          <TabsContent value="products">
            <Card>
              <CardHeader>
                <CardTitle>All Products ({products.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {products.length === 0 ? (
                  <div className="text-center py-12">
                    <span className="text-5xl block mb-4">📦</span>
                    <p className="text-gray-500 mb-2">No products yet.</p>
                    <p className="text-sm text-gray-400">Go to the "Add Product" tab to add your first product.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {products.map((product: any) => {
                      const category = categories.find((c: any) => c.id === product.category_id);
                      return (
                        <div key={product.id} className="border rounded-lg overflow-hidden bg-white">
                          {/* Product Image */}
                          <div className="aspect-square bg-gray-100 relative">
                            {product.image_url ? (
                              <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-5xl bg-emerald-50">
                                {category?.icon || "📦"}
                              </div>
                            )}
                            <div className="absolute top-2 right-2 flex gap-1">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${product.in_stock ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                                {product.in_stock ? "In Stock" : "Out of Stock"}
                              </span>
                            </div>
                          </div>
                          {/* Product Info */}
                          <div className="p-4 space-y-2">
                            <h3 className="font-semibold text-gray-900">{product.name}</h3>
                            <p className="text-sm text-gray-500 line-clamp-2">{product.description}</p>
                            <div className="flex items-baseline gap-1">
                              <span className="text-xl font-bold text-emerald-700">${Number(product.price).toFixed(2)}</span>
                              <span className="text-sm text-gray-400">/ {product.unit}</span>
                            </div>
                            <p className="text-xs text-gray-400">{category?.icon} {category?.name || "Uncategorized"}</p>
                            <div className="flex gap-2 pt-2">
                              <fetcher.Form method="post" className="flex-1">
                                <input type="hidden" name="intent" value="toggle-stock" />
                                <input type="hidden" name="productId" value={product.id} />
                                <input type="hidden" name="in_stock" value={product.in_stock ? "0" : "1"} />
                                <Button type="submit" variant="outline" size="sm" className="w-full text-xs">
                                  {product.in_stock ? "Mark Out of Stock" : "Mark In Stock"}
                                </Button>
                              </fetcher.Form>
                              {deleteConfirm === product.id ? (
                                <div className="flex gap-1">
                                  <fetcher.Form method="post">
                                    <input type="hidden" name="intent" value="delete-product" />
                                    <input type="hidden" name="productId" value={product.id} />
                                    <Button type="submit" variant="destructive" size="sm" className="text-xs" onClick={() => setDeleteConfirm(null)}>Yes</Button>
                                  </fetcher.Form>
                                  <Button variant="outline" size="sm" className="text-xs" onClick={() => setDeleteConfirm(null)}>No</Button>
                                </div>
                              ) : (
                                <Button variant="outline" size="sm" className="text-xs text-red-600 border-red-200 hover:bg-red-50" onClick={() => setDeleteConfirm(product.id)}>
                                  Delete
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Add Product Tab */}
          <TabsContent value="add-product">
            <Card>
              <CardHeader>
                <CardTitle>Add New Product</CardTitle>
              </CardHeader>
              <CardContent>
                <Form method="post" className="space-y-6 max-w-2xl">
                  <input type="hidden" name="intent" value="add-product" />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="name">Product Name *</Label>
                        <Input id="name" name="name" placeholder="e.g. Organic Bananas" required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea id="description" name="description" placeholder="Brief description" rows={3} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="price">Price ($) *</Label>
                          <Input id="price" name="price" type="number" step="0.01" min="0" placeholder="0.00" required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="unit">Unit *</Label>
                          <Input id="unit" name="unit" placeholder="e.g. kg, pc, pack" required />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="category_id">Category *</Label>
                        <Select name="category_id" required>
                          <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                          <SelectContent>
                            {categories.map((cat: any) => (
                              <SelectItem key={cat.id} value={cat.id}>{cat.icon} {cat.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="image_url">Product Image URL</Label>
                        <Input
                          id="image_url"
                          name="image_url"
                          type="url"
                          placeholder="https://example.com/image.jpg"
                          onChange={(e) => setImagePreview(e.target.value)}
                        />
                      </div>
                      {/* Image Preview */}
                      <div className="aspect-square rounded-lg border-2 border-dashed border-gray-200 flex items-center justify-center overflow-hidden bg-gray-50">
                        {imagePreview ? (
                          <img
                            src={imagePreview}
                            alt="Preview"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="text-center p-4">
                            <span className="text-4xl block mb-2">🖼️</span>
                            <p className="text-sm text-gray-400">Image preview will appear here</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-8">
                    Add Product
                  </Button>
                </Form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle>Registered Users ({users.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {users.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No users registered yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Phone</TableHead>
                          <TableHead>Address</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map((user: any) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">{user.name || "—"}</TableCell>
                            <TableCell>{user.email}</TableCell>
                            <TableCell className="text-sm">{user.phone || "—"}</TableCell>
                            <TableCell className="text-sm max-w-[200px] truncate">
                              {user.address ? (
                                <span title={`${user.address}${user.landmark ? ` (${user.landmark})` : ""}`}>
                                  {user.address}
                                  {user.landmark && <span className="text-gray-400"> ({user.landmark})</span>}
                                </span>
                              ) : "—"}
                            </TableCell>
                            <TableCell>
                              <Badge className={user.role === "admin" ? "bg-emerald-100 text-emerald-800 border-emerald-300" : "bg-gray-100 text-gray-800 border-gray-300"}>
                                {user.role}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm text-gray-600">
                              {user.created_at ? new Date(user.created_at * 1000).toLocaleDateString() : "N/A"}
                            </TableCell>
                            <TableCell>
                              {user.id !== session.user_id && (
                                <fetcher.Form method="post">
                                  <input type="hidden" name="userId" value={user.id} />
                                  {user.role === "admin" ? (
                                    <>
                                      <input type="hidden" name="intent" value="remove-admin" />
                                      <Button type="submit" variant="outline" size="sm" className="text-xs text-red-600 border-red-200 hover:bg-red-50">
                                        Remove Admin
                                      </Button>
                                    </>
                                  ) : (
                                    <>
                                      <input type="hidden" name="intent" value="make-admin" />
                                      <Button type="submit" variant="outline" size="sm" className="text-xs text-emerald-600 border-emerald-200 hover:bg-emerald-50">
                                        Make Admin
                                      </Button>
                                    </>
                                  )}
                                </fetcher.Form>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Categories Tab */}
          <TabsContent value="categories">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Current Categories ({categories.length})</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {categories.map((cat: any) => (
                      <div key={cat.id} className="flex items-center gap-3 p-3 rounded-lg bg-gray-50">
                        <span className="text-2xl">{cat.icon}</span>
                        <div>
                          <p className="font-medium">{cat.name}</p>
                          <p className="text-xs text-gray-400">ID: {cat.id}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Add New Category</CardTitle>
                </CardHeader>
                <CardContent>
                  <Form method="post" className="space-y-4">
                    <input type="hidden" name="intent" value="add-category" />
                    <div className="space-y-2">
                      <Label htmlFor="catName">Category Name *</Label>
                      <Input id="catName" name="catName" placeholder="e.g. Fresh Juices" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="catIcon">Emoji Icon *</Label>
                      <Input id="catIcon" name="catIcon" placeholder="e.g. 🧃" required />
                    </div>
                    <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                      Add Category
                    </Button>
                  </Form>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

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
  const loginActivity = await auth.getLoginActivity(200);

  return data({ stats: { ...stats, totalUsers: userCount }, products, orders, categories, users, loginActivity, session });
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

[517 more lines in file. Use offset=151 to continue.]
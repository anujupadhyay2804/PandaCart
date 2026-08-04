import type { Route } from "./+types/login";
import { redirect, data, Form, useActionData, useNavigation } from "react-router";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Login | PandaCart" },
    {
      name: "description",
      content: "Sign in to PandaCart - Fresh groceries delivered to your door",
    },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const session = context.cloudflare.session;
  if (session?.valid) {
    throw redirect("/");
  }
  return {};
}

export async function action({ request, context }: Route.ActionArgs) {
  const formData = await request.formData();
  const intent = formData.get("intent") as string;
  const env = context.cloudflare.env;
  const authId = env.AUTH_DO.idFromName("global");
  const authStub = env.AUTH_DO.get(authId);

  if (intent === "email-login") {
    const email = formData.get("email") as string;
    if (!email || !email.includes("@")) {
      return data({ error: "Please enter a valid email address", intent: "email-login" }, { status: 400 });
    }
    const result = await authStub.loginWithEmail(email.trim().toLowerCase());
    if (!result.success) {
      return data({ error: result.error ?? "Login failed", intent: "email-login" }, { status: 400 });
    }
    return redirect("/", {
      headers: {
        // 30-day persistent cookie
        "Set-Cookie": `pandacart_session=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 400}`,
      },
    });
  }

  if (intent === "admin-login") {
    const password = formData.get("password") as string;
    if (!password) {
      return data({ error: "Password is required", intent: "admin-login" }, { status: 400 });
    }
    const result = await authStub.adminLogin(password);
    if (!result.success) {
      return data({ error: result.error ?? "Login failed", intent: "admin-login" }, { status: 400 });
    }
    return redirect("/admin", {
      headers: {
        "Set-Cookie": `pandacart_session=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 400}`,
      },
    });
  }

  return data({ error: "Invalid action" }, { status: 400 });
}

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  const errorForIntent = (intent: string) =>
    actionData && "error" in actionData && actionData.intent === intent
      ? actionData.error
      : null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 via-green-50 to-teal-50 px-4">
      <div className="w-full max-w-md">
        {/* Branding */}
        <div className="text-center mb-8">
          <img src="/logo.png" alt="PandaCart" className="h-28 mx-auto mb-2" />
        </div>

        <Card className="border-emerald-100 shadow-xl shadow-emerald-100/50">
          <Tabs defaultValue="customer" className="w-full">
            <CardHeader className="pb-4">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger
                  value="customer"
                  className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
                >
                  Customer
                </TabsTrigger>
                <TabsTrigger
                  value="admin"
                  className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
                >
                  Admin
                </TabsTrigger>
              </TabsList>
            </CardHeader>

            {/* Customer Email-Only Login */}
            <TabsContent value="customer">
              <CardContent className="space-y-4">
                <div className="text-center space-y-1">
                  <CardTitle className="text-lg">Welcome to PandaCart</CardTitle>
                  <CardDescription className="text-sm">
                    Enter your email to sign in or create an account instantly
                  </CardDescription>
                </div>

                {errorForIntent("email-login") && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-center">
                    <p className="text-sm text-red-600">{errorForIntent("email-login")}</p>
                  </div>
                )}

                <Form method="post" className="space-y-4">
                  <input type="hidden" name="intent" value="email-login" />

                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="you@gmail.com"
                      required
                      autoComplete="email"
                      className="focus-visible:ring-emerald-500"
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Signing in..." : "Continue with Email →"}

[67 more lines in file. Use offset=151 to continue.]
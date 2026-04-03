import type { Route } from "./+types/login";
import { redirect, data, Form, useActionData, useNavigation } from "react-router";
import { useState } from "react";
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

  if (intent === "login") {
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    if (!email || !password) {
      return data({ error: "Email and password are required", intent: "login" }, { status: 400 });
    }
    const result = await authStub.login(email, password);
    if (!result.success) {
      return data({ error: result.error ?? "Login failed", intent: "login" }, { status: 400 });
    }
    return redirect("/", {
      headers: {
        "Set-Cookie": `pandacart_session=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`,
      },
    });
  }

  if (intent === "register") {
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;
    if (!email || !password) {
      return data({ error: "Email and password are required", intent: "register" }, { status: 400 });
    }
    if (password.length < 6) {
      return data({ error: "Password must be at least 6 characters", intent: "register" }, { status: 400 });
    }
    if (password !== confirmPassword) {
      return data({ error: "Passwords do not match", intent: "register" }, { status: 400 });
    }
    const result = await authStub.register(email, password);
    if (!result.success) {
      return data({ error: result.error ?? "Registration failed", intent: "register" }, { status: 400 });
    }
    return redirect("/", {
      headers: {
        "Set-Cookie": `pandacart_session=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`,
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
        "Set-Cookie": `pandacart_session=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`,
      },
    });
  }

  return data({ error: "Invalid action" }, { status: 400 });
}

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [mode, setMode] = useState<"login" | "register">("login");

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

            {/* Customer Login/Register Tab */}
            <TabsContent value="customer">
              <CardContent className="space-y-4">
                <CardDescription className="text-center text-sm">
                  {mode === "login"
                    ? "Sign in to your account"
                    : "Create a new account"}
                </CardDescription>

                {/* Error message */}
                {(errorForIntent("login") || errorForIntent("register")) && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-center">
                    <p className="text-sm text-red-600">
                      {errorForIntent("login") || errorForIntent("register")}
                    </p>
                  </div>
                )}

                <Form method="post" className="space-y-4">
                  <input
                    type="hidden"
                    name="intent"
                    value={mode === "login" ? "login" : "register"}
                  />

                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="you@gmail.com"
                      required
                      className="focus-visible:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"}
                      required
                      minLength={mode === "register" ? 6 : undefined}
                      className="focus-visible:ring-emerald-500"
                    />
                  </div>

                  {mode === "register" && (
                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirm Password</Label>
                      <Input
                        id="confirmPassword"
                        name="confirmPassword"
                        type="password"
                        placeholder="Re-enter your password"
                        required
                        minLength={6}
                        className="focus-visible:ring-emerald-500"
                      />
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={isSubmitting}
                  >
                    {isSubmitting
                      ? mode === "login"
                        ? "Signing in..."
                        : "Creating account..."
                      : mode === "login"
                        ? "Sign In"
                        : "Create Account"}
                  </Button>
                </Form>

                <div className="text-center">
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-sm text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                    onClick={() => setMode(mode === "login" ? "register" : "login")}
                  >
                    {mode === "login"
                      ? "Don't have an account? Register"
                      : "Already have an account? Sign In"}
                  </Button>
                </div>
              </CardContent>
            </TabsContent>

            {/* Admin Login Tab */}
            <TabsContent value="admin">
              <CardContent className="space-y-4">
                <CardDescription className="text-center text-sm">
                  Access the admin dashboard
                </CardDescription>

                {errorForIntent("admin-login") && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-center">
                    <p className="text-sm text-red-600">
                      {errorForIntent("admin-login")}
                    </p>
                  </div>
                )}

                <Form method="post" className="space-y-4">
                  <input type="hidden" name="intent" value="admin-login" />
                  <div className="space-y-2">
                    <Label htmlFor="admin-username">Username</Label>
                    <Input
                      id="admin-username"
                      value="admin"
                      disabled
                      className="bg-gray-50 text-gray-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admin-password">Password</Label>
                    <Input
                      id="admin-password"
                      name="password"
                      type="password"
                      placeholder="Enter admin password"
                      required
                      className="focus-visible:ring-emerald-500"
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Signing in..." : "Login as Admin"}
                  </Button>
                </Form>
              </CardContent>
            </TabsContent>
          </Tabs>
        </Card>

        <p className="text-center text-xs text-emerald-600/50 mt-6">
          &copy; 2026 PandaCart. All rights reserved.
        </p>
      </div>
    </div>
  );
}

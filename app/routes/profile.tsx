import type { Route } from "./+types/profile";
import { redirect, data, Form, useNavigation } from "react-router";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Complete Your Profile | PandaCart" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
  const auth = context.cloudflare.env.AUTH_DO.get(authId);
  const profile = await auth.getProfile(session.user_id!);

  return data({ session, profile });
}

export async function action({ request, context }: Route.ActionArgs) {
  const session = context.cloudflare.session;
  if (!session?.valid) return redirect("/login");

  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "save-profile") {
    const name = formData.get("name") as string;
    const phone = formData.get("phone") as string;
    const address = formData.get("address") as string;
    const landmark = formData.get("landmark") as string;

    if (!name || !phone || !address) {
      return data({ error: "Name, phone and address are required" }, { status: 400 });
    }

    const authId = context.cloudflare.env.AUTH_DO.idFromName("global");
    const auth = context.cloudflare.env.AUTH_DO.get(authId);
    await auth.updateProfile(session.user_id!, { name, phone, address, landmark });

    return redirect("/");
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

  return data({ error: "Invalid action" }, { status: 400 });
}

export default function ProfilePage({ loaderData }: Route.ComponentProps) {
  const { session, profile } = loaderData;
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const isNewUser = !profile?.profile_complete;

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-green-50 to-teal-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <img src="/logo.png" alt="PandaCart" className="h-14" />
          <Form method="post">
            <input type="hidden" name="intent" value="logout" />
            <Button type="submit" variant="ghost" size="sm" className="text-gray-500 hover:text-red-600">
              Logout
            </Button>
          </Form>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-10">
        <Card className="border-emerald-100 shadow-xl shadow-emerald-100/50">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">
              {isNewUser ? "Welcome to PandaCart!" : "Edit Your Profile"}
            </CardTitle>
            <CardDescription>
              {isNewUser
                ? "Please complete your profile to start shopping"
                : "Update your delivery details"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form method="post" className="space-y-4">
              <input type="hidden" name="intent" value="save-profile" />

              <div className="space-y-2">
                <Label htmlFor="name">Full Name *</Label>
                <Input
                  id="name"
                  name="name"
                  placeholder="Enter your full name"
                  defaultValue={profile?.name as string || ""}
                  required
                  className="focus-visible:ring-emerald-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Mobile Number *</Label>
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="Enter your mobile number"
                  defaultValue={profile?.phone as string || ""}
                  required
                  className="focus-visible:ring-emerald-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Delivery Address *</Label>
                <Textarea
                  id="address"
                  name="address"
                  placeholder="Enter your full delivery address"
                  defaultValue={profile?.address as string || ""}
                  rows={3}
                  required
                  className="focus-visible:ring-emerald-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="landmark">Landmark</Label>
                <Input
                  id="landmark"
                  name="landmark"
                  placeholder="Nearby landmark (optional)"
                  defaultValue={profile?.landmark as string || ""}
                  className="focus-visible:ring-emerald-500"
                />
              </div>

              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  value={session?.email || ""}
                  disabled
                  className="bg-gray-50 text-gray-500"
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-6 text-base font-semibold"
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? "Saving..."
                  : isNewUser
                    ? "Complete Profile & Start Shopping"
                    : "Save Changes"}
              </Button>
            </Form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

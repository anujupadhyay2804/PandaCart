import { createRequestHandler } from "react-router";

export { AuthDO } from "./auth-do";
export { StoreDO } from "./store-do";
export { LocalDataProxyService } from "./data-proxy";

declare module "react-router" {
  export interface AppLoadContext {
    cloudflare: {
      env: Env;
      ctx: ExecutionContext;
      session: { valid: boolean; user_id?: string; email?: string; role?: string; name?: string; profile_complete?: boolean; phone?: string; address?: string; landmark?: string } | null;
    };
  }
}

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE
);

function getCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("Cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match?.[1];
}

export default {
  async fetch(request, env, ctx) {
    // Check for session cookie
    const sessionToken = getCookie(request, "pandacart_session");
    let session: any = null;

    // 400 days — max browsers allow; auto-renewed on every request = effectively forever
    const COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

    if (sessionToken) {
      const authId = env.AUTH_DO.idFromName("global");
      const authStub = env.AUTH_DO.get(authId);
      session = await authStub.getSession(sessionToken);
    }

    const response = await requestHandler(request, {
      cloudflare: { env, ctx, session },
    });

    // Refresh the cookie on every valid request so it never expires
    if (session?.valid && sessionToken) {
      const newCookie = `pandacart_session=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`;
      const mutable = new Response(response.body, response);
      mutable.headers.append("Set-Cookie", newCookie);
      return mutable;
    }

    return response;
  },
} satisfies ExportedHandler<Env>;

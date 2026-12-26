// A stand-in for the API gateway, for the routes that the Next.js server calls itself: sign-in,
// refresh, and sign-out. Requests from the browser are answered in support/api.ts.
import { createServer } from "node:http";

const PASSWORD = "correct-horse-battery";
const REFRESH_TTL_SECONDS = 604_800;

const tenant = {
  id: "01900000-0000-7000-8000-000000000001",
  code: "SGFRESH",
  legal_name: "Saigon Fresh Foods Joint Stock Company",
  gs1_company_prefix: "8930001",
  status: "ACTIVE",
};

function user(email) {
  const at = "2026-01-05T08:00:00Z";
  return {
    id: "01900000-0000-7000-8000-0000000000a1",
    email,
    full_name: email.startsWith("driver") ? "Tran Van Binh" : "Nguyen Van An",
    phone: null,
    role: email.startsWith("driver") ? "DRIVER" : "ADMIN",
    is_active: true,
    last_login_at: at,
    created_at: at,
    updated_at: at,
    tenant,
  };
}

let issued = 0;

function tokens(email) {
  issued += 1;
  return {
    token_type: "Bearer",
    access_token: `access-${issued}`,
    expires_in: 900,
    refresh_token: `${email}#${issued}`,
    refresh_token_expires_in: REFRESH_TTL_SECONDS,
    user: user(email),
  };
}

function problem(status, code, title) {
  return { type: "about:blank", title, status, code };
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body ? JSON.parse(body) : {};
}

const server = createServer(async (request, response) => {
  const send = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(body === undefined ? undefined : JSON.stringify(body));
  };
  const route = `${request.method} ${request.url}`;
  if (route === "GET /health") return send(200, { status: "ok" });
  if (route === "POST /api/v1/auth/login") {
    const { email, password } = await readJson(request);
    return password === PASSWORD
      ? send(200, tokens(email))
      : send(401, problem(401, "INVALID_CREDENTIALS", "Unauthorized"));
  }
  if (route === "POST /api/v1/auth/refresh") {
    const { refresh_token } = await readJson(request);
    return send(200, tokens(refresh_token.split("#")[0]));
  }
  if (route === "POST /api/v1/auth/logout") return send(204);
  return send(404, problem(404, "NOT_FOUND", "Not Found"));
});

server.listen(Number(process.env.PORT), "127.0.0.1");

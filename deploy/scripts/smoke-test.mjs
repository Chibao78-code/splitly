// End-to-end check of the Sprint 1 definition of done through the Gateway on
// this machine: HTTP->HTTPS redirect, web, API, signup, login, group, expense.
// Run it through scripts/smoke-test.ps1, which exports the local CA first.
//
// Windows and Node.js do not resolve *.localhost (browsers and curl do), so
// requests go to 127.0.0.1 with the right TLS server name and Host header.
// TLS is verified against the local CA only; nothing is added to Windows trust.
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";

const HOST = "splitly.localhost";
const ca = readFileSync(process.env.SPLITLY_CA);
const stamp = process.env.SMOKE_STAMP;
const email = `smoke-${stamp}@example.com`;
const password = "secret123";

function send(method, url, body, token) {
  const { protocol, pathname, search } = new URL(url);
  const secure = protocol === "https:";
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const headers = { host: HOST };
  if (payload) {
    headers["content-type"] = "application/json";
    headers["content-length"] = Buffer.byteLength(payload);
  }
  if (token) headers.authorization = `Bearer ${token}`;

  return new Promise((resolve) => {
    const request = (secure ? https : http).request(
      {
        host: "127.0.0.1",
        port: secure ? 443 : 80,
        method,
        path: pathname + search,
        headers,
        ...(secure ? { servername: HOST, ca } : {}),
        timeout: 15000,
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () => {
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({ status: response.statusCode, location: response.headers.location ?? "", text, json });
        });
      },
    );
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.on("error", (error) => resolve({ status: 0, location: "", text: error.code ?? error.message, json: null }));
    if (payload) request.write(payload);
    request.end();
  });
}

const results = [];
const check = (name, ok, detail) => results.push({ check: name, result: ok ? "PASS" : "FAIL", detail: String(detail) });

let r = await send("GET", `http://${HOST}/`);
check("HTTP redirects to HTTPS", r.status === 301 && r.location.startsWith(`https://${HOST}`), `${r.status} -> ${r.location}`);

r = await send("GET", `https://${HOST}/groups/123`);
check("Web (SPA route) over HTTPS", r.status === 200 && r.text.includes('id="root"'), r.status || r.text);

r = await send("GET", `https://${HOST}/api/test`);
check("API reads and writes MongoDB", r.status === 200 && r.json?.ok === true, r.status || r.text);

r = await send("POST", `https://${HOST}/api/auth/register`, { firstName: "Smoke", lastName: "Test", email, password });
check("Sign up", r.status === 201, `${r.status} ${r.json?.message ?? r.text}`);

const login = await send("POST", `https://${HOST}/api/auth/login`, { email, password });
const token = login.json?.token;
const userId = login.json?.user?.id;
check("Log in", login.status === 200 && Boolean(token), login.status || login.text);

const group = await send("POST", `https://${HOST}/api/groups`, { name: `Smoke ${stamp}`, icon: "plane", color: "#2563eb", currency: "USD" }, token);
const groupId = group.json?.group?.id;
check("Create group", group.status === 201 && Boolean(groupId), group.status || group.text);

const expense = await send(
  "POST",
  `https://${HOST}/api/expenses`,
  {
    groupId,
    paidByUserId: userId,
    title: "Smoke dinner",
    category: "food",
    amount: 30,
    splitMode: "equal",
    expenseDate: new Date().toISOString().slice(0, 10),
    participants: [{ userId, shareAmount: 30 }],
  },
  token,
);
check("Create expense (transaction)", expense.status === 201, `${expense.status} ${expense.json?.message ?? expense.text}`);

for (const { check: name, result, detail } of results) {
  console.log(`${result}  ${name.padEnd(30)} ${detail}`);
}
process.exitCode = results.some((x) => x.result === "FAIL") ? 1 : 0;

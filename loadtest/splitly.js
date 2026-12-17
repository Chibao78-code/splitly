// Load test for Splitly through the shared Gateway (Envoy), the same path a
// browser takes to https://splitly.localhost. Run it with loadtest/run.ps1 or
// scripts/scenario.ps1, which start k6 in Docker on the kind network.
//
// Profiles (PROFILE):
//   baseline  20 requests/s for 2 minutes: latency and CPU cost per request
//   steady    RATE requests/s for DURATION (default 50/s, 4m); also the soak test
//   ramp      10 -> 50 -> 250 -> 20 requests/s over 12 minutes: HPA scale-out and back
//
// Arrival-rate executors keep sending at the target rate even when the app
// slows down, like real users do. A request counts as failed when its status
// is not 2xx/3xx or it gets no answer within 10s.
import http from "k6/http";
import { Counter } from "k6/metrics";

const BASE = "https://splitly.localhost";
const PROFILE = __ENV.PROFILE || "steady";
const RATE = Number(__ENV.RATE || 50);
const DURATION = __ENV.DURATION || "4m";
const USERS = Number(__ENV.USERS || 10);
const RUN_ID = __ENV.RUN_ID || String(Date.now());
const RESULT_DIR = __ENV.RESULT_DIR || ".";
const PASSWORD = "load-test-123";

const profiles = {
  baseline: {
    executor: "constant-arrival-rate",
    rate: 20,
    timeUnit: "1s",
    duration: "2m",
    preAllocatedVUs: 20,
    maxVUs: 200,
  },
  steady: {
    executor: "constant-arrival-rate",
    rate: RATE,
    timeUnit: "1s",
    duration: DURATION,
    preAllocatedVUs: 50,
    maxVUs: 600,
  },
  ramp: {
    executor: "ramping-arrival-rate",
    startRate: 10,
    timeUnit: "1s",
    preAllocatedVUs: 50,
    maxVUs: 800,
    stages: [
      { target: 50, duration: "1m" },
      { target: 50, duration: "2m" },
      { target: 250, duration: "3m" },
      { target: 250, duration: "4m" },
      { target: 20, duration: "1m" },
      { target: 20, duration: "1m" },
    ],
  },
};

export const options = {
  // TARGET is the Envoy NodePort on the control-plane node (IP:30443). TLS
  // still uses the name splitly.localhost, verified against the local CA.
  hosts: { "splitly.localhost:443": __ENV.TARGET },
  scenarios: { load: profiles[PROFILE] },
  // Informational: a failed threshold sets exit code 99 but never stops the run.
  thresholds: {
    "http_reqs{scenario:load}": ["count>0"],
    "http_req_failed{scenario:load}": ["rate<0.001"],
    "http_req_duration{scenario:load}": ["p(95)<500", "p(99)<1000"],
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  setupTimeout: "120s",
  userAgent: "splitly-k6",
};

const unexpected = new Counter("unexpected_responses");

const json = (token) => ({
  "content-type": "application/json",
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

export function setup() {
  const users = [];
  for (let i = 0; i < USERS; i += 1) {
    const email = `k6-${RUN_ID}-${i}@example.com`;
    const register = http.post(
      `${BASE}/api/auth/register`,
      JSON.stringify({ firstName: "Load", lastName: `User ${i}`, email, password: PASSWORD }),
      { headers: json() },
    );
    if (register.status !== 201) throw new Error(`register ${email}: ${register.status} ${register.body}`);
    const login = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }), { headers: json() });
    if (login.status !== 200) throw new Error(`login ${email}: ${login.status} ${login.body}`);
    const token = login.json("token");
    const group = http.post(
      `${BASE}/api/groups`,
      JSON.stringify({ name: `k6 ${RUN_ID} ${i}`, icon: "plane", color: "#2563eb", currency: "USD" }),
      { headers: json(token) },
    );
    if (group.status !== 201) throw new Error(`group for ${email}: ${group.status} ${group.body}`);
    users.push({ email, token, groupId: group.json("group.id") });
  }
  return { users };
}

// One request per iteration, so the arrival rate is the request rate.
// Mix: mostly authenticated reads (JWT check + MongoDB), some page loads,
// single-document writes, and a few logins (bcrypt, CPU-heavy).
export default function (data) {
  const user = data.users[Math.floor(Math.random() * data.users.length)];
  const roll = Math.random() * 100;
  const params = (name, token) => ({ headers: json(token), timeout: "10s", responseType: "none", tags: { name } });
  let name;
  let res;

  if (roll < 45) {
    name = "GET /api/groups";
    res = http.get(`${BASE}/api/groups`, params(name, user.token));
  } else if (roll < 63) {
    name = "GET /api/users/me";
    res = http.get(`${BASE}/api/users/me`, params(name, user.token));
  } else if (roll < 78) {
    name = "GET /";
    res = http.get(`${BASE}/`, params(name));
  } else if (roll < 88) {
    name = "GET /api/groups/:id";
    res = http.get(`${BASE}/api/groups/${user.groupId}`, params(name, user.token));
  } else if (roll < 98) {
    name = "PATCH /api/users/me";
    res = http.patch(`${BASE}/api/users/me`, JSON.stringify({ bio: `k6 ${Date.now()}` }), params(name, user.token));
  } else {
    name = "POST /api/auth/login";
    res = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email: user.email, password: PASSWORD }), params(name));
  }

  // One JSON line per failed or slow request, for the timeline in scenario reports.
  if (res.status < 200 || res.status >= 400) {
    unexpected.add(1);
    console.warn(JSON.stringify({ t: new Date().toISOString(), name, status: res.status, error: res.error || "" }));
  } else if (res.timings.duration > 1000) {
    console.warn(JSON.stringify({ t: new Date().toISOString(), name, status: res.status, slow_ms: Math.round(res.timings.duration) }));
  }
}

function metric(data, key, stat) {
  const m = data.metrics[key];
  return m && m.values && m.values[stat] !== undefined ? m.values[stat] : null;
}

export function handleSummary(data) {
  const r = (v) => (v === null ? null : Math.round(v * 10) / 10);
  const summary = {
    profile: PROFILE,
    rate: PROFILE === "steady" ? RATE : null,
    duration: PROFILE === "steady" ? DURATION : null,
    requests: metric(data, "http_reqs{scenario:load}", "count") ?? metric(data, "http_reqs", "count"),
    failed: metric(data, "http_req_failed{scenario:load}", "passes"),
    failed_rate: metric(data, "http_req_failed{scenario:load}", "rate"),
    dropped_iterations: metric(data, "dropped_iterations", "count") ?? 0,
    latency_ms: {
      med: r(metric(data, "http_req_duration{scenario:load}", "med")),
      p95: r(metric(data, "http_req_duration{scenario:load}", "p(95)")),
      p99: r(metric(data, "http_req_duration{scenario:load}", "p(99)")),
      max: r(metric(data, "http_req_duration{scenario:load}", "max")),
    },
    max_vus: metric(data, "vus_max", "max"),
  };
  const text = `${JSON.stringify(summary, null, 2)}\n`;
  return {
    stdout: text,
    [`${RESULT_DIR}/summary.json`]: text,
    [`${RESULT_DIR}/k6-metrics.json`]: JSON.stringify(data.metrics, null, 2),
  };
}

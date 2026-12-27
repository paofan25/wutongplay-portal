const BASE = "http://127.0.0.1:3080";

async function mustOk(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
  return res;
}

async function main() {
  for (const p of ["/", "/games", "/games/ember-clock-survivor", "/play", "/forum", "/store", "/support", "/profile", "/user/admin", "/admin", "/legal/terms", "/legal/privacy", "/legal/refund"]) {
    await mustOk(p);
  }
  console.log("OK all 13 HTML routes");

  // Unauthenticated admin check
  const unauthAdm = await fetch(`${BASE}/api/admin/users`);
  if (unauthAdm.status !== 401) throw new Error(`Expected 401 for unauth admin, got ${unauthAdm.status}`);

  // Admin login
  const admPw = process.env.ADMIN_PASSWORD || "";
  if (!admPw) throw new Error("Set ADMIN_PASSWORD env var to run verify_portal.mjs");
  const admLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account: "admin", password: admPw }),
  });
  if (!admLogin.ok) throw new Error("Admin login failed");
  const admCookie = admLogin.headers.get("set-cookie").split(";")[0];

  await mustOk("/api/admin/overview", { headers: { Cookie: admCookie } });

  // Create test user via admin
  const uname = `qa_v2_${Date.now()}`;
  const createRes = await mustOk("/api/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: admCookie },
    body: JSON.stringify({ username: uname, email: `${uname}@test.local`, password: "Password123!", nickname: "QA小侦探" }),
  });
  const created = (await createRes.json()).user;

  // Mute user & verify 403 on review
  await mustOk(`/api/admin/users/${created.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: admCookie },
    body: JSON.stringify({ status: "muted" }),
  });
  const uLogin = await mustOk("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account: uname, password: "Password123!" }),
  });
  const uCookie = uLogin.headers.get("set-cookie").split(";")[0];
  const mutedRev = await fetch(`${BASE}/api/games/ember-clock-survivor/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: uCookie },
    body: JSON.stringify({ rating: 5, content: "should fail" }),
  });
  if (mutedRev.status !== 403) throw new Error(`Expected 403 for muted user, got ${mutedRev.status}`);

  // Clean up test user
  await mustOk(`/api/admin/users/${created.id}`, { method: "DELETE", headers: { Cookie: admCookie } });

  // Test image upload (1x1 transparent PNG)
  const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const upRes = await mustOk("/api/upload/image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: admCookie },
    body: JSON.stringify({ dataUrl: tinyPng, filename: "test.png" }),
  });
  const { url: imgUrl } = await upRes.json();
  await mustOk(imgUrl);

  console.log("ALL V2 VERIFICATION PASSED");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Automated regression test for per-browser isolation, stateless backend,
// and cache-busting headers. Safe to run anytime without modifying user chats.
// Usage: node scripts/test-isolation.mjs [baseUrl]
const baseUrl = (process.argv[2] || "http://127.0.0.1:3000").replace(/\/+$/, "");

let passed = 0;
let failed = 0;

function assert(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS | ${name}${detail ? ` | ${detail}` : ""}`);
  } else {
    failed += 1;
    console.error(`FAIL | ${name}${detail ? ` | ${detail}` : ""}`);
  }
}

async function run() {
  // 1. HTML serves cache-busted JS & CSS and no-cache header
  const htmlRes = await fetch(`${baseUrl}/`);
  const html = await htmlRes.text();
  assert("html_200", htmlRes.status === 200, `status=${htmlRes.status}`);
  assert(
    "html_no_cache",
    /no-cache/i.test(htmlRes.headers.get("cache-control") || ""),
    htmlRes.headers.get("cache-control") || "missing"
  );
  assert(
    "html_versioned_assets",
    html.includes("/app.js?v=") && html.includes("/styles.css?v="),
    "versioned query strings present"
  );

  // 2. Served app.js must revalidate (no-cache) and must NOT call legacy /api/chats
  const jsMatch = html.match(/src="(\/app\.js[^"]*)"/);
  const jsPath = jsMatch ? jsMatch[1] : "/app.js";
  const jsRes = await fetch(`${baseUrl}${jsPath}`);
  const js = await jsRes.text();
  assert("app_js_200", jsRes.status === 200, `path=${jsPath}`);
  assert(
    "app_js_no_cache",
    /no-cache/i.test(jsRes.headers.get("cache-control") || ""),
    jsRes.headers.get("cache-control") || "missing"
  );
  assert("app_js_no_legacy_api_chats", !js.includes("/api/chats"), "0 references");
  assert("app_js_no_old_error_string", !js.includes("Failed to load chats"), "absent");
  assert("app_js_uses_local_storage", js.includes("localStorage") && js.includes("myfirstaichatbot.chats.v1"), "client-local store active");

  // 3. Served styles.css must also revalidate (no-cache)
  const cssMatch = html.match(/href="(\/styles\.css[^"]*)"/);
  const cssPath = cssMatch ? cssMatch[1] : "/styles.css";
  const cssRes = await fetch(`${baseUrl}${cssPath}`);
  assert(
    "styles_css_no_cache",
    cssRes.status === 200 && /no-cache/i.test(cssRes.headers.get("cache-control") || ""),
    cssRes.headers.get("cache-control") || "missing"
  );

  // 4. Health confirms stateless client-local storage mode
  const hRes = await fetch(`${baseUrl}/api/health`);
  const health = await hRes.json();
  assert(
    "health_client_local",
    hRes.status === 200 && health.ok === true && health.storageMode === "client-local",
    `storageMode=${health.storageMode}`
  );

  // 5. Legacy shared /api/chats endpoints must ALL return 404
  const legacyChecks = [
    ["GET", "/api/chats"],
    ["POST", "/api/chats"],
    ["DELETE", "/api/chats"],
    ["GET", "/api/chats/00000000-0000-4000-8000-000000000000"],
  ];
  for (const [method, route] of legacyChecks) {
    const r = await fetch(`${baseUrl}${route}`, {
      method,
      ...(method === "POST" ? { headers: { "Content-Type": "application/json" }, body: "{}" } : {}),
    });
    assert(`legacy_${method}_${route.replace(/\W+/g, "_")}_404`, r.status === 404, `status=${r.status}`);
  }

  // 6. Cross-origin POST to stateless streaming route must be rejected (403)
  const xoRes = await fetch(`${baseUrl}/api/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
    body: JSON.stringify({ message: "hi" }),
  });
  assert("cross_origin_stream_403", xoRes.status === 403, `status=${xoRes.status}`);

  console.log(`\nSUMMARY: ${passed}/${passed + failed} passed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("TEST_RUNNER_ERROR:", err.message);
  process.exit(1);
});

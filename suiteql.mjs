#!/usr/bin/env node
// Run a SuiteQL query against the NetSuite REST API and return every page of results.
// Zero dependencies. Node.js 18 or newer.
//
// Environment variables:
//   NETSUITE_ACCOUNT_ID    e.g. 1234567 or 1234567_SB1 for a sandbox
//   NETSUITE_ACCESS_TOKEN  an OAuth 2.0 access token for the REST web services scope
//
// Usage:
//   node suiteql.mjs "SELECT id, tranid, trandate FROM transaction WHERE type = 'SalesOrd'"

const accountId = process.env.NETSUITE_ACCOUNT_ID;
const token = process.env.NETSUITE_ACCESS_TOKEN;
const query = process.argv[2];

if (!accountId || !token) {
  console.error("Set NETSUITE_ACCOUNT_ID and NETSUITE_ACCESS_TOKEN first.");
  process.exit(1);
}
if (!query) {
  console.error('Usage: node suiteql.mjs "SELECT ... FROM ..."');
  process.exit(1);
}

// Account IDs use a hyphen in the hostname: 1234567_SB1 becomes 1234567-sb1.
const host = accountId.toLowerCase().replace(/_/g, "-");
const base = process.env.NETSUITE_BASE_URL || `https://${host}.suitetalk.api.netsuite.com`;
const PAGE_SIZE = 1000; // NetSuite allows up to 1000 rows per page.

async function fetchPage(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "transient",
      },
      body: JSON.stringify({ q: query }),
    });

    if (res.status === 429) {
      // Concurrency limit reached. Wait and try again.
      const wait = attempt * 2000;
      console.error(`429 Too Many Requests, retrying in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 500)}`);
    }
    return res.json();
  }
  throw new Error("Gave up after repeated 429 responses.");
}

async function runSuiteQL() {
  const rows = [];
  let offset = 0;
  let total = null;

  while (true) {
    const url = `${base}/services/rest/query/v1/suiteql?limit=${PAGE_SIZE}&offset=${offset}`;
    const page = await fetchPage(url);
    for (const item of page.items || []) {
      const { links, ...fields } = item; // drop the per-row links array
      rows.push(fields);
    }
    total = page.totalResults ?? total;
    if (!page.hasMore) break;
    offset += PAGE_SIZE;
  }
  return { rows, total };
}

const { rows, total } = await runSuiteQL();
console.error(`Fetched ${rows.length} rows (NetSuite reported ${total ?? "unknown"}).`);
console.log(JSON.stringify(rows, null, 2));

# netsuite-suiteql-fetch

A small Node.js script that runs a SuiteQL query against the NetSuite REST API and returns **every** page of results as JSON. No dependencies, Node.js 18 or newer.

When an online store in the UAE is connected to NetSuite, most of the integration work comes down to reading records reliably: sales orders created from Shopify or WooCommerce, item stock levels, customers and invoices. SuiteQL is the SQL-style query language NetSuite exposes through its REST web services, and it is the easiest way to pull exactly those records. The catch is paging. One request returns at most 1,000 rows, so any sync that quietly reads only the first page will miss orders as soon as the data grows.

## What the script does

- Sends the query with `POST /services/rest/query/v1/suiteql` and the `Prefer: transient` header that NetSuite requires for SuiteQL.
- Follows `hasMore` and increases `offset` by 1,000 until the last page is read.
- Retries when NetSuite answers `429 Too Many Requests`, which happens when the account's concurrency limit is reached.
- Removes the per-row `links` array so the output is plain data.
- Prints the row count to stderr and the rows as JSON to stdout, so the output can be piped into a file or another script.

## Setup

1. In NetSuite, create an integration record with the REST web services scope and set up OAuth 2.0 for it.
2. Get an access token for a role that can run SuiteQL on the records you need. Use a role with the least access required, and keep the token out of your repository.
3. Set two environment variables:

```bash
export NETSUITE_ACCOUNT_ID="1234567"        # use 1234567_SB1 for a sandbox
export NETSUITE_ACCESS_TOKEN="..."
```

The script converts the account ID into the hostname format NetSuite expects, so `1234567_SB1` becomes `1234567-sb1.suitetalk.api.netsuite.com`.

## Usage

```bash
node suiteql.mjs "SELECT id, tranid, trandate, foreigntotal FROM transaction WHERE type = 'SalesOrd' ORDER BY trandate DESC" > sales-orders.json
```

Stock levels for a sync to a storefront:

```bash
node suiteql.mjs "SELECT item, location, quantityavailable FROM inventoryitemlocations" > stock.json
```

Always add an `ORDER BY` when you page through results. Without a stable order, rows can shift between pages and you may see duplicates or gaps.

## Example output

Tested against a local mock of the SuiteQL endpoint that returns 2,300 rows and answers the first request with `429`:

```text
429 Too Many Requests, retrying in 2s
Fetched 2300 rows (NetSuite reported 2300).
```

## Common problems

- **401 Unauthorized**: the token expired or belongs to a different account or sandbox.
- **403 Forbidden**: the role is missing SuiteQL or record permissions.
- **400 Bad Request**: a SuiteQL syntax error, or a field or record name the role cannot see. The response body names the problem.
- **Missing rows**: the query has no `ORDER BY`, or the script was changed to stop after the first page.

## Notes

- Field and record names differ between accounts once custom fields are added. Check names with a small `SELECT *` query on one record first.
- Keep sync jobs small and scheduled rather than running large queries in parallel, so you stay within the concurrency limit.

---

I connect NetSuite and other ERPs with Shopify and WooCommerce stores for businesses in Dubai and across the UAE. More about [NetSuite API integration in the UAE](https://www.munavarsahad.pro/api-integration).

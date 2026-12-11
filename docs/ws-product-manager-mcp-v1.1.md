# WS Product Manager MCP v1.1

## Baseline

Backend Contract Testing v1.0 is locked as the regression baseline for the existing `get-insert-ws-produk` Edge Function. This adapter must call that endpoint and must not write directly to the database.

## Identifier contract

- `shop_id` identifies a product returned by Shop; it is not a merchant identifier.
- New values use the original Shopify Product GID format: `gid://shopify/Product/{numeric_id}`.
- Database type is `TEXT NULL`; omitted or null identifiers are allowed.
- Existing legacy UUID values are retained unchanged and are not rewritten.
- The adapter never invents or transforms a Shop identifier.

## MCP tools

| Tool | Purpose | Write behavior |
|---|---|---|
| `open_product_manager` | Opens the interactive MCP App dashboard, initially empty | None |
| `get_existing_products` | Reads the existing catalog using backend GET | Read-only |
| `render_shop_results` | Accepts Shop candidates, compares them with existing products, and renders NEW / DUPLICATE / REVIEW | Read-only |
| `insert_ws_products` | Sends a single or bulk request (maximum 50) to the existing backend POST | Writes only after explicit user confirmation |

## Duplicate assessment

The adapter labels exact matches by `shop_id`, `link`, or normalized `brand + title` as DUPLICATE. A title similarity score of 86% or higher within the same/unspecified brand is REVIEW. These are pre-import hints; the existing backend remains authoritative at insert time.

## Input and output contracts

Every tool publishes MCP JSON Schema input and output contracts. `get_existing_products` returns `structuredContent.products`; `insert_ws_products` returns `success`, `summary`, and per-row `results`; `render_shop_results` returns candidate statuses and counts.

## UI behavior

- Opens empty; no catalog read is triggered automatically.
- Search is orchestrated by ChatGPT Shop. The UI sends the query to the conversation; the model searches Shop and calls `render_shop_results`.
- Existing Products is opt-in and supports manual refresh.
- Product candidates are selectable and capped at 50 per import.
- A separate confirmation checkbox is required before import.
- The UI refreshes the catalog after the import result.
- Product writes remain routed through `get-insert-ws-produk`.

## Inspector verification

The `MCP WS Inspector Contract` GitHub Actions workflow runs the official MCP Inspector CLI against the deployed Streamable HTTP endpoint. It verifies initialize, tools/list schema portability, UI metadata/resource read, catalog read, and read-only candidate assessment. It intentionally does not execute an insert.

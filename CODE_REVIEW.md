# Nexora code review

Prioritize Salesforce import correctness before the next bulk sync. Both the CSV upload and direct sync call `importDeals` in [lib/actions.ts](lib/actions.ts#L536). The amount parsing issue below applies only to CSV uploads.

## 1. High priority — keep deal updates within the selected vendor

[importDeals](lib/deal-import.ts#L39) scopes partner names to the selected vendor but looks up existing deals by Salesforce ID alone. The update replaces the partner ID. Importing the same opportunity for a second vendor can therefore move the first vendor's deal, including its existing notes.

Join deals to partners in the lookup and require the selected vendor ID. Allow the same external ID in separate vendors. Before deploying, compare existing assignments with the source reports because changing the lookup cannot restore earlier moves.

Test with two vendors and one shared opportunity ID. Each first import should insert one row. Repeating either import should update only that vendor's row and preserve both partners' notes.

## 2. High priority — flag ambiguous amounts before writing revenue

[parseSalesforceCsv](lib/deal-import.ts#L144) removes commas and nonnumeric characters before conversion. A quoted European amount of `1.234,56` becomes `1.23456`, and an invalid amount such as `N/A` becomes zero. Reimporting can overwrite a valid amount.

Document the accepted number format and validate grouping before conversion. Report unsupported formats by row in the existing skipped list. Test quoted `1,234.56`, ambiguous separators, malformed input, explicit zero and a missing column. Preserve existing values when the column is absent.

## 3. Medium priority — keep customer names stable on repeat imports

[The insert path](lib/deal-import.ts#L79) falls back to the deal title when customer is empty. The update writes the empty string directly. A second upload of an identical title-only report clears the displayed customer.

Preserve a populated customer when the report omits it and use the title fallback when neither source has a customer. Test two identical uploads and a partial upload after a full one.

## Verification

I ran the actual CSV parser and importer against an in-memory SQLite fixture with partner A in vendor 1 and B in vendor 2. With header `Partner,Deal,Id,Amount`, I imported `A,Renewal,123,"1.234,56"` for vendor 1 and then the equivalent B row for vendor 2. The first call inserted one deal with customer Renewal. The second updated that same row, leaving only partner B, an empty customer and value 1.23456.

Run `npm test` on Node 22.24 for baseline CSV, expiry and health scoring tests. The database reproduction above was a separate manual check. The proposed fixes remain open.

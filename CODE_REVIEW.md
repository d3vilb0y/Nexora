# Nexora code review

Prioritize Salesforce import correctness before the next bulk sync. Both the CSV upload and direct sync call `importDeals` in [lib/actions.ts](lib/actions.ts#L536). The amount parsing issue below applies only to CSV uploads.

## 1. High priority, fixed — keep deal updates within the selected vendor

The importer now matches Salesforce IDs within the selected vendor through each deal’s partner. Compare existing assignments and notes with source reports before deployment. The fix cannot restore earlier moves.

## 2. High priority — flag ambiguous amounts before writing revenue

[parseSalesforceCsv](lib/deal-import.ts#L145) removes commas and nonnumeric characters before conversion. A quoted European amount of `1.234,56` becomes `1.23456`, and an invalid amount such as `N/A` becomes zero. Reimporting can overwrite a valid amount.

Document the accepted number format and validate grouping before conversion. Report unsupported formats by row in the existing skipped list. Test quoted `1,234.56`, ambiguous separators and malformed input. The importer now preserves existing amounts when the column is absent and accepts explicit zero.

## 3. Medium priority, fixed — keep customer names stable on repeat imports

[The insert path](lib/deal-import.ts#L80) falls back to the deal title when customer is empty. Repeat imports now preserve an existing customer when the report omits it and use the title if neither source provides a customer.


## Verification

Run `npm test` on Node 22.24. The SQLite regression test checks that repeat imports of a shared opportunity ID preserve separate deals and notes for two vendors. It also covers partial uploads, title-only repeats and explicit zero. Ambiguous amount parsing remains open.

# UTQGLabel Local v1.0.1

> **Release Status**: Free local offline preview (`salesEnabled: false`, `checkoutEnabled: false`, `proUnlocked: false`). Zero server uploads, zero cookies, zero external CDNs (`CSP connect-src 'none'`).

100% browser-local, zero-upload **US NHTSA 49 CFR §575.104 (Uniform Tire Quality Grading — UTQG)** tread paper label & Figure 1 sidewall mold CAD prepress studio and **49 CFR §574.5 13-character DOT TIN** validator for passenger-car tire importers, private-brand marketers, and industrial thermal label print shops.

## Key Capabilities
- **All 5 Statutory UTQG Prepress Modalities**:
  - `tread_combined_4x6` (`4.00" x 6.00"`, US Letter 2-Up): Full industrial thermal-roll tread paper label with brand/model/size/service description, DOT TIN, Part I (`DOT QUALITY GRADES` with vector-circled Traction & Temperature), complete verbatim Figure 2 Part II, and optional vector Code 128 or EAN-13 barcode.
  - `tread_compact_4x3` (`4.00" x 3.00"`, US Letter 6-Up): Dual-column narrow-tread paper label enforcing Part II body typography at or above `5.2 pt` with zero clipping or overlap.
  - `tread_split_part1` (`4.00" x 2.50"`, US Letter 6-Up): Split Part I main tread label with vector grade circling, mandatory `"See EXPLANATION OF DOT QUALITY GRADES"` pointer, and within-1-inch placement notice.
  - `tread_split_part2` (`4.00" x 2.50"`, US Letter 6-Up): Standalone `"EXPLANATION OF DOT QUALITY GRADES"` sub-label containing the exact three-paragraph verbatim Figure 2 Part II text.
  - `sidewall_fig1_mold` (`6.00" x 2.50"`, US Letter 3-Up + 1:1 ASCII R12 DXF): Figure 1 sidewall mold engraving drawing supporting `4.0 / 5.0 / 6.5 mm` character heights (fail-closed hard-block below `3.97 mm` / `5/32"`), `single_line` or `stacked_3` layouts, and a max-section-width to shoulder datum ruler.
- **Fail-Closed eCFR Compliance & Barcode Engine**:
  - **§575.104(c)(1) 5-Exemption Hard Gate**: Automatically blocks UTQG export for deep-tread winter/snow tires, T-type/temporary spares, LT light-truck tires, limited-production tires (`§575.104(c)(2)`), and tire sizes parsing `R12` (or smaller), `LT`, or `T` prefixes.
  - **§575.104(d)(2) Grade Rules**: Enforces Treadwear positive multiples of `20` (`20..1000`, explicit round-down helper without silent export mutation), Traction (`AA | A | B | C`), and Temperature (`A | B | C`).
  - **§574.5 13-Char DOT TIN Audit**: Supports `modern_13` (mandatory 3-char Plant Code from 2025-04-13) and `legacy_2char` (historical 2-char plant-code new-tire TIN, blocks `2025-W15+`; retreaded tires use 7-char §574.5 TINs outside §575.104 UTQG scope), rejects excluded letters `G, I, O, Q, S, Z`, and validates `WW = 01..52/53` (§574.5(d) calendar week count) / `YY = 00..99`.
  - **Pure-Local Vector Barcodes**: Crisp DeviceCMYK Code 128 and strict Mod-10 EAN-13 (with explicit check-digit fix helper; never silently mutates bad digits on export).
- **Press & Mold Native Outputs (Zero Copyright / Disclaimer Inside Artwork)**:
  - **Native DeviceCMYK PDF**: Monochrome thermal (`CMYK(0,0,0,1)`) or dual-color safety red (`CMYK(0,0.92,0.88,0)`), `0` RGB, `100% Tz`, full WinAnsi `0x80–0xFF` Helvetica/Bold AFM width metrics, ISO `/TrimBox` & `/BleedBox`, and zero overlapping crop marks across 1:1 and US Letter Multi-Up sheets.
  - **Layered Vector SVG & ASCII R12 CAD DXF**: Clean vector layers with zero logos, URLs, copyright strings, or disclaimers inside exported artwork.
  - **16-Column Tire SKU Batch CSV (`/batch-csv/`)**: Strict RFC-4180 parser for all four tread-label modes (blocks `sidewall_fig1_mold` and guides to `/`, rejects dirty rating/barcode columns on `tread_split_part2`, enforces `copies` `1..24`), Multi-Up CMYK sheet export, and per-row PDF/SVG/DXF downloads.

## Local Preview & Offline Usage
Serve this directory from any local static HTTP server (no build step or external dependencies required):

```bash
npx serve .
# or
python -m http.server 8080
```

Open `http://localhost:8080/` in any desktop or mobile browser. Routes:
- `/` — Interactive 5-Mode 49 CFR §575.104 UTQG & §574.5 DOT TIN Prepress Workbench
- `/batch-csv/` — Strict 16-Column RFC-4180 Tire SKU Batch Prepress Studio
- `/cfr-575-104-utqg-guide/` — Primary-Source `49 CFR §575.104` & `§574.5` Reference Guide

## Physical Tread Label & Regulatory Disclaimer
UTQGLabel Local is an independent offline prepress and validation utility implementing public-domain **US NHTSA 49 CFR §575.104 (UTQG)** and **49 CFR §574.5 (DOT TIN)** layout and rule gates. It is **not** affiliated with, endorsed by, or approved by **NHTSA** or the **U.S. Department of Transportation**, and does **not** constitute legal or engineering advice. This tool outputs digital vector prepress files only; finished physical tread labels must be printed onto non-easily-removable adhesive tread stock and affixed perpendicular to the tire tread circumference in compliance with `49 CFR §575.104(d)(1)(i)(B)`.

## Copyright & Intellectual Property Notice
© 2026 DeepFundAI · Original Work. All Rights Reserved. Unauthorized mirroring, scraping, or redistribution is prohibited.

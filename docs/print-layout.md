# Paper layout and Cut & Punch

## Dimensions and design

Letter retains the original styles and rendering. A4 uses 210 × 297 mm with 22 mm binding and 13 mm outer/top/bottom margins. A5 uses 148 × 210 mm with 15 mm binding and 8 mm outer/top/bottom margins. Center mode divides the horizontal margin equally. Right/left page mode mirrors the binding edge.

A5 and Cut & Punch share the same logical page and typography. The original 7 pt bold uppercase title (0.14 em tracking), 7 pt date, 5.5 pt uppercase section label (0.14 em tracking), table font sizes and 11 pt checkbox size are retained *before* any adaptive content fit. On dense templates that do not fit, adaptive zoom may reduce effective sizes. A5 uses 6 mm fixed writing/checklist rows rather than Letter's 7.49 mm, 6.5 mm numbered rows instead of 8.13 mm, 5 mm routine rows instead of 6.10 mm, and 5 mm table cells instead of 6.86 mm. Flexible lines vary by template; Notes has 25 lines instead of 31 and Weekly Plan has fewer blank writing rows. The fixed sizes of some original blocks and padding are reduced to fit. The purpose is to preserve visual identity without simply scaling the entire Letter sheet.

The automated browser audit compares original Letter and current Letter text and representative computed styles for all templates, then compares native A5 and cut mode, records representative effective dimensions, zoom and text clipping flags, renders full-size PDFs and produces raster comparisons. Actual paper feed and duplex registration depend on the printer.

## Cut & Punch (loose leaves, not booklet)

Choose **A4 – 2 × A5 (Cut & Punch)**. The screen previews a single logical A5 leaf; Print / Save PDF produces A4 landscape sheets with two 148 × 210 mm leaves centered in 148.5 × 210 mm cells. The 1 mm ISO rounding difference is split between the two cells. Cutting along the optional light dashed center line produces approximately 148.5 × 210 mm halves; trim an extra 0.5 mm per half only if an exact 148 mm edge is needed. Select A4, landscape, actual size/100%, no margins, one page per sheet and no browser headers/footers. Do not enable two pages per sheet in the printer again.

For a single-sided job, the pair is F1/F2, F3/F4, etc.; an odd final position is blank. For duplex jobs, the next PDF side is B2/B1, B4/B3, etc., so physical backs correspond when flipped on the **short edge** of the landscape sheet. A queue with explicit notes/duplicate backs automatically creates a duplex job (other backs are blank); the 2-sided queue switch also creates blank backs. Multi-page templates get one back per logical leaf. On a manual duplex printer, print odd PDF pages first, reload based on a marked test sheet, then print even pages in matching sheet order. Actual feed orientation and stacking order vary; test one marked pair before a batch. Turn the Cut line checkbox off to omit the dashed line.

## Verification

Run `node tests/paper-sizes.test.cjs` for basic and side-order tests. The ISO print validation workflow additionally uses real Chromium, verifies PDF media boxes and page counts across five sizes, tests print queue and 2027 dated scenarios and rasterizes the actual PDFs. Download the `iso-print-pdfs` artifact for the PDFs, every rasterized page, side-by-side comparisons and detailed JSON/Markdown layout audit.

The visual audit also checks that divider titles remain centered like the original Letter, compares all Letter raster images pixel-for-pixel, and extracts text from physical halves of an actual duplex PDF to verify the dates and blank positions, not merely the DOM-side order.

The sidebar's weekly bundle duplex guidance changes to short-edge flip in Cut & Punch mode; normal portrait paper continues to use long-edge flip. The print queue summary reports physical A4 sheets and logical A5 leaves.

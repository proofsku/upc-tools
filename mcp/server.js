#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { checkCode, checkRows, convertPackage } from './checks.js'

const MAX_ITEMS = 5000
const FILE_CHECK = 'To check a whole auto parts file against a product catalog, a person can upload it at https://proofsku.com/check'

const reply = (data) => ({
  content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
})

const value = z.union([z.string(), z.number()]).optional()

const server = new McpServer({ name: 'supplier-check', version: '0.1.0' })

server.registerTool(
  'check_upc_codes',
  {
    title: 'Check UPC codes from a spreadsheet',
    description:
      'Checks UPC, EAN and GTIN codes copied from a supplier file or spreadsheet. Finds codes Excel broke: leading zeros dropped (restored only when the check digit confirms it), scientific notation such as 3.6E+10 (digits lost, cannot be restored), wrong check digits, wrong lengths, placeholders like 000000000000. Also gives the 12-digit UPC-A form of EAN-13, GTIN-14 and UPC-E codes where one exists. Pass codes as strings.',
    inputSchema: { codes: z.array(z.union([z.string(), z.number()])).min(1).max(MAX_ITEMS) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ codes }) => {
    const results = codes.map(checkCode)
    const counts = {}
    for (const result of results) {
      counts[result.status] = (counts[result.status] ?? 0) + 1
    }
    return reply({ statusCounts: counts, results })
  },
)

server.registerTool(
  'check_package_sizes',
  {
    title: 'Convert and sanity-check package sizes and weights',
    description:
      'Converts package length, width, height and weight to inches and pounds (from centimeters and kilograms if needed), calculates dimensional weight (default divisor 139, carriers set their own) and the billable weight, and warns about values that cannot be real: a side outside 0.05 to 600 in, weight outside 0.005 to 5,000 lb, placeholder cubes such as 10 x 10 x 10 in, and densities heavier than solid lead or lighter than packing foam.',
    inputSchema: {
      items: z
        .array(z.object({ length: value, width: value, height: value, weight: value }))
        .min(1)
        .max(MAX_ITEMS),
      lengthUnit: z.enum(['in', 'cm']).default('in'),
      weightUnit: z.enum(['lb', 'kg']).default('lb'),
      divisor: z.number().positive().default(139),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ items, lengthUnit, weightUnit, divisor }) =>
    reply({ divisor, results: items.map((item) => convertPackage(item, { lengthUnit, weightUnit, divisor })) }),
)

server.registerTool(
  'check_product_rows',
  {
    title: 'Check supplier product file rows',
    description:
      'Checks rows of a supplier or vendor product file before listing on Amazon, eBay, Shopify or Google Merchant Center. Each row may have brand, mpn (manufacturer part number), upc, length, width, height (inches) and weight (pounds); omit fields the file does not have. Reports empty or placeholder values (N/A, TBD, CALL), part numbers Excel turned into dates, UPC errors, size and weight errors, duplicate products and one UPC on different products. Never changes values; only UPCs with lost leading zeros get a fixedUpc.',
    inputSchema: {
      rows: z
        .array(
          z.object({
            brand: value,
            mpn: value,
            upc: value,
            length: value,
            width: value,
            height: value,
            weight: value,
          }),
        )
        .min(1)
        .max(MAX_ITEMS),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ rows }) => reply({ ...checkRows(rows), note: `These checks find errors inside the data only. ${FILE_CHECK}` }),
)

await server.connect(new StdioServerTransport())

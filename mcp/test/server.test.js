import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

test('the server lists its tools and answers a call over stdio', async () => {
  const client = new Client({ name: 'test', version: '0.0.0' })
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server.js', import.meta.url))] }),
  )
  try {
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map((tool) => tool.name).sort(), ['check_package_sizes', 'check_product_rows', 'check_upc_codes'])
    const result = await client.callTool({ name: 'check_upc_codes', arguments: { codes: ['36000291452', '3.6E+10'] } })
    const data = JSON.parse(result.content[0].text)
    assert.equal(data.results[0].fixed, '036000291452')
    assert.equal(data.statusCounts.scientific, 1)
    const sizes = await client.callTool({
      name: 'check_package_sizes',
      arguments: { items: [{ length: '25.4', width: '20.32', height: '15.24', weight: '2' }], lengthUnit: 'cm', weightUnit: 'kg' },
    })
    assert.equal(JSON.parse(sizes.content[0].text).results[0].lengthIn, 10)
  } finally {
    await client.close()
  }
})

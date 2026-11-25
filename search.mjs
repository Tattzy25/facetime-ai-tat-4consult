const response = await fetch('https://mcp.shop.com/', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': '2026-07-28',
    'Mcp-Method': 'tools/call',
    'Mcp-Name': 'search_catalog',
  },
  body: JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'search_catalog',
      arguments: {
        catalog: {
          query: 'rain jacket',
          context: { address_country: 'CA', currency: 'CAD' },
          filters: { price: { max: 8000 } },
          pagination: { limit: 5 },
        },
      },
      _meta: {
        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
        'io.modelcontextprotocol/clientInfo': { name: 'my-app', version: '1.0.0' },
        'io.modelcontextprotocol/clientCapabilities': {},
      },
    },
  }),
});
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const { result, error } = await response.json();
if (error) throw new Error(error.message);
if (result?.isError) {
  const text = result.content?.filter((part) => part.type === 'text').map((part) => part.text).join('\n');
  throw new Error(text || 'Search failed');
}
const document = result?.structuredContent;
if (!Array.isArray(document?.products)) throw new Error('Search returned no products document');
for (const message of document.messages ?? []) {
  if (message.type === 'warning') console.warn(message.content);
}

// Prices are integers in the currency's minor units: 6400 in CAD is 64.00.
const money = ({ amount, currency }) => {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency });
  return format.format(amount / 10 ** format.resolvedOptions().maximumFractionDigits);
};

for (const product of document.products) {
  const [variant] = product.variants;
  console.log(`${product.title}: ${money(variant.price)} from ${variant.seller.name}`);
}

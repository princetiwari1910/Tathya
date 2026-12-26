export type Lang = 'curl' | 'python' | 'javascript';

export const SNIPPETS: Record<Lang, { label: string; code: string }> = {
  curl: {
    label: 'curl',
    code: `curl -s -H "X-API-Key: YOUR_API_KEY" \\
  http://127.0.0.1:8000/v1/risk/ethereum/0x2222222222222222222222222222222222222222`,
  },
  python: {
    label: 'Python (requests)',
    code: `import requests

resp = requests.get(
    "http://127.0.0.1:8000/v1/risk/ethereum/0x2222222222222222222222222222222222222222",
    headers={"X-API-Key": "YOUR_API_KEY"},
)
print(resp.json())`,
  },
  javascript: {
    label: 'JavaScript (fetch)',
    code: `const res = await fetch(
  "http://127.0.0.1:8000/v1/risk/ethereum/0x2222222222222222222222222222222222222222",
  { headers: { "X-API-Key": "YOUR_API_KEY" } }
);
const data = await res.json();`,
  },
};

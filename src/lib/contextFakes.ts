import type {
  ContextBreakdown_Serialize as ContextBreakdown,
  ContextCategory_Serialize as ContextCategory,
  ContextUse_Serialize as ContextUse,
} from './bindings'

export const category = (name: string, tokens: number, kind: string): ContextCategory => ({ name, tokens, kind })

export const breakdown = (more: Partial<ContextBreakdown> = {}): ContextBreakdown => ({
  conversation: '5b2e7c1a-0d4f-4e8b-9a61-2f3c8d7e1b90',
  total_tokens: 251_853,
  max_tokens: 1_000_000,
  percent: 25,
  categories: [
    category('System prompt', 2_681, 'used'),
    category('MCP tools (deferred)', 199_872, 'deferred'),
    category('System tools (deferred)', 18_967, 'deferred'),
    category('Messages', 206_247, 'used'),
    category('Autocompact buffer', 33_000, 'buffer'),
    category('Free space', 715_147, 'free'),
  ],
  memory_files: [
    { path: '/home/ana/code/web-shop/CLAUDE.md', tokens: 25 },
    { path: '/home/ana/code/web-shop/AGENTS.md', tokens: 8_476 },
  ],
  mcp_servers: [{ name: 'github', tools: 3, loaded: 0, tokens: 0 }],
  ...more,
})

export const contextUse = (more: Partial<ContextUse> = {}): ContextUse => ({
  title: 'Claude Code',
  model: 'Opus 5.5',
  percent: 25,
  compacted: false,
  age: 5,
  breakdown: breakdown(),
  notice: null,
  error: null,
  ...more,
})

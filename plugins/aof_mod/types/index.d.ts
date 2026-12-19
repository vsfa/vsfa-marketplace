export type ActionRow = { time: string; category: string; text: string }
export type LedgerRow = { id: string; status: string; name: string; memory: string }

declare module 'claude-code' {
  interface PluginState {
    'aof-mod': {
      rows: Shaped<LedgerRow[]>
      actions: Shaped<ActionRow[]>
      selected: Shaped<string>
      detail: Shaped<string>
      error: Shaped<string>
    }
  }
}

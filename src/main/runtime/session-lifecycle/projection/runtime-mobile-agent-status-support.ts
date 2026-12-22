import type { AgentStatusIpcPayload } from '../../../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { AgentMainAgentStatus } from '../../../../shared/agent-status/lifecycle/main-agent-status'
import { agentLaunchExitFailure } from '../../../../shared/agent-status/lifecycle/agent-launch-exit-failure'
import type { RuntimeMobileSessionTerminalTab } from '../../../../shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts'
import type {
  RuntimeLeafRecord,
  RuntimePtyWorktreeRecord
} from '../../terminal/records/runtime-terminal-state-records'

export type RuntimeMobileAgentStatusHost = {
  getPaneKey(tab: RuntimeMobileSessionTerminalTab): string
  getLeaf(tab: RuntimeMobileSessionTerminalTab): RuntimeLeafRecord | null
  getTrackedTitle(ptyId: string | null): string | null
  /** Wall clock of the PTY's latest live OSC title; seeded restore titles leave it unset. */
  getPtyTitleObservedAtEpochMs?(ptyId: string | null): number | null
  /** When main started the PTY's current process; null when it attached to a running one. */
  getPtyProcessStartedAtEpochMs?(ptyId: string): number | null
}

export function newestHookRow(
  rows: readonly AgentStatusIpcPayload[]
): AgentStatusIpcPayload | null {
  return rows.reduce<AgentStatusIpcPayload | null>(
    (newest, row) => (!newest || row.receivedAt > newest.receivedAt ? row : newest),
    null
  )
}

/** A launch that exits before any real agent report (e.g. command not found) failed, it did not finish. */
export function mobileLaunchExitFailure(
  pty: RuntimePtyWorktreeRecord | null,
  state: 'working' | 'blocked' | 'waiting' | 'done',
  evidenceAt: number,
  hookRows: readonly AgentStatusIpcPayload[]
): AgentMainAgentStatus | null {
  if (
    state !== 'done' ||
    hookRows.some((row) => row.providerSessionOnly !== true && row.observation?.origin !== 'launch')
  ) {
    return null
  }
  return agentLaunchExitFailure(
    pty?.lastExitCode,
    pty?.lastAgentStatusStartedAtEpochMs ?? evidenceAt
  )
}

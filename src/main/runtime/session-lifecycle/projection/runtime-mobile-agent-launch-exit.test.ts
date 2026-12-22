// A launched agent whose CLI never started (command not found, exit 127) must report a failed
// launch rather than a clean Done, matching the live process evidence the PTY already carries.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import type { RuntimePtyWorktreeRecord } from '../../terminal/records/runtime-terminal-state-records'
import type { RuntimeMobileSessionTerminalTab } from '../../../../shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts'
import { buildRuntimeMobileAgentStatus } from './runtime-mobile-agent-status-builder'
import { renewRuntimeMobileAgentStatusFromPtyTitle } from './runtime-mobile-agent-status-projection'

const PANE_KEY = 'tab-1:leaf-1'
const NOW = 1_800_000_000_000

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the derivation reads only these status, title, and exit fields.
const basePty = {
  ptyId: 'pty-1',
  incarnationId: null,
  worktreeId: 'wt-1',
  title: 'Codex',
  titleUpdatedAt: NOW - 500,
  titleObservedAtEpochMs: NOW - 500,
  lastOscTitle: 'Codex',
  lastOscTitleAt: NOW - 500,
  lastOscTitleEpochMs: NOW - 500,
  lastAgentStatus: 'idle',
  lastAgentStatusStartedAtEpochMs: NOW - 500,
  launchAgent: 'codex',
  foregroundAgent: null,
  lastExitCode: 127
} as unknown as RuntimePtyWorktreeRecord

function ptyWith(overrides: Record<string, unknown>): RuntimePtyWorktreeRecord {
  return { ...basePty, ...overrides }
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the builder reads only these tab fields.
const tab = {
  type: 'terminal',
  id: 'tab-1::leaf-1',
  parentTabId: 'tab-1',
  leafId: 'leaf-1',
  title: 'Codex',
  launchAgent: 'codex'
} as unknown as RuntimeMobileSessionTerminalTab

const host = {
  getPaneKey: () => PANE_KEY,
  getLeaf: () => null,
  getTrackedTitle: () => null
}

function build(pty: RuntimePtyWorktreeRecord = basePty): AgentStatusEntry | undefined {
  const result = buildRuntimeMobileAgentStatus(pty, tab, 'handle-1', null, () => [], host)
  return 'agentStatus' in result ? result.agentStatus : undefined
}

function rendererDoneStatus(): AgentStatusEntry {
  return {
    state: 'done',
    prompt: '',
    agentType: 'codex',
    paneKey: PANE_KEY,
    updatedAt: NOW - 1_000,
    stateStartedAt: NOW - 1_000,
    stateHistory: [],
    sessionBoundary: true
  }
}

describe('agent launch exit failure', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('reports a failed launch when a command-not-found exit has no working evidence', () => {
    const status = build()
    expect(status).toMatchObject({
      state: 'done',
      agentType: 'codex',
      mainAgent: {
        state: 'done',
        outcome: 'failure',
        failure: { error: 'command_not_found', message: 'Agent command not found (exit 127).' }
      }
    })
    expect(status?.sessionBoundary).toBeUndefined()
  })

  it('keeps a clean exit and a user interrupt as ordinary completion', () => {
    for (const exitCode of [0, 130]) {
      const status = build(ptyWith({ lastExitCode: exitCode }))
      expect(status?.state).toBe('done')
      expect(status?.mainAgent).toBeUndefined()
    }
  })

  it('does not override a working agent with an earlier exit status', () => {
    const status = build(ptyWith({ lastAgentStatus: 'working', lastExitCode: 1 }))
    expect(status?.state).toBe('working')
    expect(status?.mainAgent).toBeUndefined()
  })

  it('marks an existing renderer placeholder done as failed on the same exit', () => {
    const renewed = renewRuntimeMobileAgentStatusFromPtyTitle(rendererDoneStatus(), basePty)
    expect(renewed).toMatchObject({
      state: 'done',
      mainAgent: { state: 'done', outcome: 'failure', failure: { error: 'command_not_found' } }
    })
    expect(renewed?.sessionBoundary).toBeUndefined()
  })

  it('preserves a real completed turn verdict over the process exit code', () => {
    const completed: AgentStatusEntry = {
      ...rendererDoneStatus(),
      sessionBoundary: undefined,
      turnEndedAt: NOW - 2_000,
      lastAssistantMessage: 'Done.'
    }
    const renewed = renewRuntimeMobileAgentStatusFromPtyTitle(completed, basePty)
    expect(renewed?.mainAgent).toBeUndefined()
    expect(renewed?.turnEndedAt).toBe(NOW - 2_000)
  })

  it('does not mark a stale real hook completion failed on a later exit', () => {
    const staleDone = {
      state: 'done' as const,
      prompt: 'fix it',
      agentType: 'codex',
      paneKey: PANE_KEY,
      connectionId: null,
      receivedAt: NOW - 31 * 60_000,
      stateStartedAt: NOW - 31 * 60_000,
      observation: {
        origin: 'hook' as const,
        authorityId: 'hook',
        incarnation: 0,
        revision: 1,
        observedAt: NOW - 31 * 60_000
      }
    }
    const result = buildRuntimeMobileAgentStatus(
      basePty,
      tab,
      'handle-1',
      null,
      () => [staleDone],
      host
    )
    const status = 'agentStatus' in result ? result.agentStatus : undefined
    expect(status?.state).toBe('done')
    expect(status?.mainAgent).toBeUndefined()
  })
})

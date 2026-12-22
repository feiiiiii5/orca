import { isUserQuitExitStatus } from '../../terminal/shell/user-quit-exit-status'
import type { AgentStatusEntry } from '../contracts/agent-status-types'
import type { AgentMainAgentStatus, AgentTurnFailure } from './main-agent-status'

/** Exit statuses shells use when the command could not be started (POSIX sh/bash/zsh). */
const COMMAND_NOT_EXECUTABLE_EXIT_CODE = 126
const COMMAND_NOT_FOUND_EXIT_CODE = 127

/**
 * A launched agent whose process exited before doing real work should read as failed, not done.
 * Negative codes are provider replay/signal sentinels, not the command's own status.
 */
export function agentLaunchExitFailure(
  exitCode: number | null | undefined,
  stateStartedAt: number
): AgentMainAgentStatus | null {
  if (exitCode === null || exitCode === undefined || isUserQuitExitStatus(exitCode)) {
    return null
  }
  if (!Number.isSafeInteger(exitCode) || exitCode < 0) {
    return null
  }
  const failure: AgentTurnFailure =
    exitCode === COMMAND_NOT_FOUND_EXIT_CODE
      ? { error: 'command_not_found', message: 'Agent command not found (exit 127).' }
      : exitCode === COMMAND_NOT_EXECUTABLE_EXIT_CODE
        ? {
            error: 'command_not_executable',
            message: 'Agent command could not be executed (exit 126).'
          }
        : { error: 'process_exited', message: `Agent process exited with code ${exitCode}.` }
  return { state: 'done', outcome: 'failure', failure, stateStartedAt }
}

/** Shared by mobile and renderer-synced paths: a launch placeholder that exited non-zero is a failure. */
export function withAgentLaunchExitFailure(
  status: AgentStatusEntry,
  exitCode: number | null | undefined
): AgentStatusEntry {
  if (
    status.state !== 'done' ||
    status.prompt.trim() !== '' ||
    status.mainAgent !== undefined ||
    status.turnEndedAt !== undefined ||
    status.lastAssistantMessage !== undefined ||
    status.interrupted === true
  ) {
    return status
  }
  const failure = agentLaunchExitFailure(exitCode, status.stateStartedAt)
  if (!failure) {
    return status
  }
  const { sessionBoundary: _sessionBoundary, ...rest } = status
  return { ...rest, mainAgent: failure }
}

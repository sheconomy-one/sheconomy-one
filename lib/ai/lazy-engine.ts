/**
 * Deferred entry points for the SHErpa engine. The engine pulls in every
 * product domain, so loading it up front stalls the assistant sheet.
 */

const engine = () => import('~/lib/ai/engine')

export const prepareSherpaTurn: typeof import('~/lib/ai/engine').prepareSherpaTurn = async (
  ...args
) => (await engine()).prepareSherpaTurn(...args)

export const resumeSherpaWorkflow: typeof import('~/lib/ai/engine').resumeSherpaWorkflow = async () =>
  (await engine()).resumeSherpaWorkflow()

export const cancelSherpaTurn: typeof import('~/lib/ai/engine').cancelSherpaTurn = async (
  ...args
) => (await engine()).cancelSherpaTurn(...args)

export const editSherpaTurnPreview: typeof import('~/lib/ai/engine').editSherpaTurnPreview = async (
  ...args
) => (await engine()).editSherpaTurnPreview(...args)

export const confirmAndExecuteSherpaWorkflow: typeof import('~/lib/ai/execute').confirmAndExecuteSherpaWorkflow =
  async (...args) => (await import('~/lib/ai/execute')).confirmAndExecuteSherpaWorkflow(...args)

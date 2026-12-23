import {
  ActionConfirmationRequiredError,
  type ActionConfirmationAuthorizer,
  type ActionPlatform,
  type ActionRegistry,
} from './action-registry';

export async function dispatchRegisteredAction(
  registry: ActionRegistry,
  actionId: string,
  platform: ActionPlatform,
  onError: (message: string) => void,
  authorizeConfirmation?: ActionConfirmationAuthorizer,
): Promise<boolean> {
  try {
    await registry.execute(actionId, platform, authorizeConfirmation);
    return true;
  } catch (cause) {
    // Declining a confirmation is a choice, not a failure to report.
    if (cause instanceof ActionConfirmationRequiredError) return false;
    onError(cause instanceof Error ? cause.message : String(cause));
    return false;
  }
}

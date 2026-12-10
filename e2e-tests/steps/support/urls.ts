import type { StackConnection } from '../../setup/stack/types.js';

export const landingUrl = (stack: StackConnection) => `${stack.baseUrl}/v2`;
export const frontUrl = (stack: StackConnection, priority: string) =>
	`${landingUrl(stack)}/${encodeURIComponent(priority)}`;
export const editorialFrontUrl = (stack: StackConnection) =>
	frontUrl(stack, 'editorial');
